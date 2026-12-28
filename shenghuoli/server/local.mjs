// 独立本机预览，Node 22.13+。正式托管见 Worker 入口和部署说明。
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'
import { api } from './api.mjs'
const root = fileURLToPath(new URL('../', import.meta.url))
const dbDir = path.resolve(process.env.DATA_DIR || path.join(root, '.local'))
fs.mkdirSync(dbDir, { recursive: true })
const sqlite = new DatabaseSync(path.join(dbDir, 'store.sqlite'))
if (!sqlite.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='catalog'").get()) {
  sqlite.exec('BEGIN;' + fs.readFileSync(path.join(root, 'server/schema.sql'), 'utf8') + 'COMMIT;')
}
const DB = {
  prepare(sql) {
    const q = sqlite.prepare(sql)
    function bound(...args) {
      return {
        first: () => q.get(...args),
        all: () => ({ results: q.all(...args) }),
        run: () => ({ meta: q.run(...args) })
      }
    }
    return { ...bound(), bind: bound }
  }
}
const BUCKET = {
  put(k, b, opt) {
    fs.writeFileSync(path.join(dbDir, k), Buffer.from(b))
    fs.writeFileSync(path.join(dbDir, k + '.json'), JSON.stringify(opt))
  },
  get(k) {
    const f = path.join(dbDir, k)
    return fs.existsSync(f)
      ? { body: fs.readFileSync(f), ...JSON.parse(fs.readFileSync(f + '.json')) }
      : null
  }
}
const secret = process.env.SHOP_MANAGER_KEY || ''
const seed = JSON.parse(fs.readFileSync(path.join(root, 'server/catalog.json'), 'utf8'))
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.txt': 'text/plain; charset=utf-8'
}
http
  .createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost')
      if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/media/')) {
        const chunks = []
        let size = 0
        for await (const chunk of req) {
          size += chunk.length
          if (size > 1500000) {
            res.writeHead(413)
            return res.end()
          }
          chunks.push(chunk)
        }
        const request = new Request(url, {
          method: req.method,
          headers: req.headers,
          body: chunks.length ? Buffer.concat(chunks) : undefined
        })
        const result = await api(request, { DB, BUCKET, SHOP_MANAGER_KEY: secret }, seed)
        res.writeHead(result.status, Object.fromEntries(result.headers))
        return res.end(Buffer.from(await result.arrayBuffer()))
      }
      const pathname =
        url.pathname === '/'
          ? '/index.html'
          : /^\/admin\/?$/.test(url.pathname)
            ? '/admin.html'
            : url.pathname
      if (!/^\/(assets\/)?[a-zA-Z0-9_-]+\.(png|webp|jpg|js|html|css|txt)$/.test(pathname)) {
        res.writeHead(404)
        return res.end()
      }
      const file = path.join(root, 'public', pathname)
      if (!fs.existsSync(file)) {
        res.writeHead(404)
        return res.end()
      }
      const ext = path.extname(file)
      res.writeHead(200, { 'Content-Type': types[ext], 'Cache-Control': 'no-store' })
      return res.end(
        ext === '.html'
          ? fs.readFileSync(file, 'utf8').replace('<head>', '<head><base href="/">')
          : fs.readFileSync(file)
      )
    } catch {
      res.writeHead(500)
      res.end('Local preview error')
    }
  })
  .listen(Number(process.env.PORT || 8086), '127.0.0.1', function () {
    console.log('http://127.0.0.1:' + this.address().port)
    if (secret.length < 22) console.log('未设置 SHOP_MANAGER_KEY（至少 22 位），后台写入已禁用。')
  })
