import { rulesFor, cleanCatalog, storefront } from './domain.mjs'

// 仅公开上架中的商品。所有写操作必须在服务器验证，不能依赖管理页上是否显示按钮。
const response = (payload, status = 200, headers = {}) =>
  Response.json(payload, {
    status,
    headers: {
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...headers
    }
  })
function reject(message, status = 400) {
  throw Object.assign(new Error(message), { status })
}
function allowed(req, env) {
  const key = env.SHOP_MANAGER_KEY
  const received = req.headers.get('X-Shop-Manager') || ''
  if (!key || key.length < 22 || received.length !== key.length) return false
  let diff = 0
  for (let i = 0; i < key.length; i++) diff |= key.charCodeAt(i) ^ received.charCodeAt(i)
  return diff === 0
}
function visitor(req) {
  const owner = req.headers.get('X-Shop-Visitor') || ''
  if (!/^[a-f0-9]{64}$/.test(owner)) reject('请使用下单时的浏览器查看', 401)
  return owner
}
async function jsonBody(req) {
  if (!(req.headers.get('content-type') || '').includes('application/json')) reject('请使用 JSON 提交')
  if (Number(req.headers.get('content-length')) > 350000) reject('内容太长', 413)
  const raw = await req.text()
  if (raw.length > 320000) reject('内容太长', 413)
  try {
    const obj = JSON.parse(raw)
    if (obj && typeof obj === 'object' && !Array.isArray(obj)) return obj
  } catch {}
  reject('提交内容不完整')
}
async function photo(req, bucket) {
  const type = req.headers.get('content-type')
  if (!['image/jpeg', 'image/webp', 'image/png'].includes(type)) reject('请上传 JPG、PNG 或 WebP')
  if (Number(req.headers.get('content-length')) > 1400000) reject('图片需小于 1.4MB')
  const buf = await req.arrayBuffer(),
    b = new Uint8Array(buf)
  if (b.length < 12 || b.length > 1400000) reject('图片大小不合适')
  const png = b[0] === 137 && b[1] === 80 && b[2] === 78 && b[3] === 71
  const jpg = b[0] === 255 && b[1] === 216 && b[2] === 255
  const webp =
    String.fromCharCode(...b.slice(8, 12)) === 'WEBP' && String.fromCharCode(...b.slice(0, 4)) === 'RIFF'
  if (type !== (png ? 'image/png' : jpg ? 'image/jpeg' : webp ? 'image/webp' : ''))
    reject('图片格式不匹配')
  const key = crypto.randomUUID().replaceAll('-', '')
  await bucket.put(key, buf, { httpMetadata: { contentType: type } })
  return response({ image: '/media/' + key })
}
async function catalog(db, seed) {
  const row = await db.prepare('SELECT body,revision FROM catalog WHERE id=1').first()
  return row
    ? { data: JSON.parse(row.body), revision: row.revision }
    : { data: cleanCatalog(seed), revision: 0 }
}
const publicHeaders = { 'Access-Control-Allow-Origin': '*' }
export async function api(req, env, seed) {
  try {
    const url = new URL(req.url),
      route = url.pathname
    const { DB: db, BUCKET: bucket } = env
    if (/^\/media\/[0-9a-f]{32}$/.test(route) && req.method === 'GET') {
      const obj = await bucket.get(route.slice(7))
      if (!obj) reject('图片不存在', 404)
      return new Response(obj.body, {
        headers: {
          ...publicHeaders,
          'Content-Type': obj.httpMetadata.contentType,
          'Cache-Control': 'public, max-age=31536000, immutable',
          'X-Content-Type-Options': 'nosniff'
        }
      })
    }
    const staff = route.startsWith('/api/manage/')
    if (staff && !allowed(req, env)) reject('管理口令不正确或已失效', 401)
    if (req.method === 'GET' && (route === '/api/catalog' || route === '/api/manage/catalog')) {
      const { data, revision } = await catalog(db, seed)
      if (!staff && url.searchParams.get('since') === String(revision))
        return response({ revision }, 200, publicHeaders)
      return response(
        { data: staff ? data : storefront(data), revision },
        200,
        staff ? {} : publicHeaders
      )
    }
    if (req.method === 'GET' && ['/api/orders', '/api/manage/orders'].includes(route)) {
      const owner = staff ? '' : visitor(req)
      const id = url.searchParams.get('id')
      const offset = Math.max(0, Math.min(100000, parseInt(url.searchParams.get('offset') || '0') || 0))
      let sql = 'SELECT body FROM tickets WHERE 1=1',
        params = []
      if (!staff) {
        sql += ' AND owner=?'
        params.push(owner)
      }
      if (id) {
        sql += ' AND id=?'
        params.push(id)
      }
      if (url.searchParams.get('view') === 'active') sql += ' AND stage<3'
      if (url.searchParams.get('view') === 'past') sql += ' AND stage>=3'
      sql += ' ORDER BY created DESC LIMIT 51 OFFSET ?'
      const result = await db
        .prepare(sql)
        .bind(...params, offset)
        .all()
      return response({
        items: result.results.slice(0, 50).map((x) => JSON.parse(x.body)),
        more: result.results.length > 50
      })
    }
    if (req.method !== 'POST') reject('此操作不可用', 405)
    if (route === '/api/manage/photo') return await photo(req, bucket)
    const body = await jsonBody(req)
    if (route === '/api/manage/catalog') {
      const data = cleanCatalog(body.data)
      if (!Number.isSafeInteger(body.revision) || body.revision < 0) reject('版本号不正确')
      const saved =
        body.revision === 0
          ? await db
              .prepare(
                'INSERT INTO catalog(id,revision,body,updated) VALUES(1,1,?,?) ON CONFLICT(id) DO NOTHING'
              )
              .bind(JSON.stringify(data), Date.now())
              .run()
          : await db
              .prepare(
                'UPDATE catalog SET revision=revision+1,body=?,updated=? WHERE id=1 AND revision=?'
              )
              .bind(JSON.stringify(data), Date.now(), body.revision)
              .run()
      if (!saved.meta.changes) reject('另一台设备已发布修改，请先导出草稿，再读取最新版。', 409)
      return response({ data, revision: body.revision + 1 })
    }
    const { data, revision } = await catalog(db, seed)
    const rules = rulesFor(storefront(data))
    if (!/^[a-f0-9]{32}$/.test(body.id) || typeof body.id !== 'string') reject('单号无效')
    if (route === '/api/orders') {
      const owner = visitor(req)
      const prior = await db
        .prepare('SELECT body FROM tickets WHERE id=? AND owner=?')
        .bind(body.id, owner)
        .first()
      if (prior) return response(JSON.parse(prior.body))
      if (body.revision !== revision) reject('菜单有更新，请重新核对清单', 409)
      const order = { ...rules.build(body), id: body.id }
      // 同一个浏览器短时间内限制重复写入。同一单号重复提交只记一单。
      const res = await db
        .prepare(
          'INSERT INTO tickets(id,owner,body,stage,created,updated) SELECT ?,?,?,0,?,? WHERE (SELECT count(*) FROM tickets WHERE owner=? AND created>?)<10 AND COALESCE((SELECT revision FROM catalog WHERE id=1),0)=? ON CONFLICT(id) DO NOTHING'
        )
        .bind(
          body.id,
          owner,
          JSON.stringify(order),
          order.created,
          order.updated,
          owner,
          Date.now() - 300000,
          revision
        )
        .run()
      if (!res.meta.changes) {
        const existing = await db
          .prepare('SELECT body FROM tickets WHERE id=? AND owner=?')
          .bind(body.id, owner)
          .first()
        if (existing) return response(JSON.parse(existing.body))
        reject('提交过于频繁或菜单已更新，请稍后刷新', 409)
      }
      return response(order)
    }
    if (route === '/api/change' || route === '/api/manage/change') {
      const row = await db.prepare('SELECT body,owner FROM tickets WHERE id=?').bind(body.id).first()
      if (!row || (!staff && row.owner !== visitor(req))) reject('未找到订单', 404)
      const changed = rules.advance(JSON.parse(row.body), body.from, body.to, staff)
      const res = await db
        .prepare('UPDATE tickets SET body=?,stage=?,updated=? WHERE id=? AND stage=?')
        .bind(JSON.stringify(changed), changed.stage, changed.updated, changed.id, body.from)
        .run()
      if (!res.meta.changes) reject('订单已更新，请刷新', 409)
      return response(changed)
    }
    reject('未找到该接口', 404)
  } catch (e) {
    if (e.status >= 400 && e.status < 500) return response({ error: e.message }, e.status)
    return response({ error: '暂时无法连接门店，请稍后重试' }, 503)
  }
}
