import test, { before, after } from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { fileURLToPath } from 'node:url'
import { cleanCatalog, storefront, rulesFor } from '../server/domain.mjs'

const shop = cleanCatalog(JSON.parse(readFileSync(new URL('../server/catalog.json', import.meta.url), 'utf8')))
const key = randomBytes(24).toString('hex')
const auth = { 'X-Shop-Manager': key }
const guest = () => ({ 'X-Shop-Visitor': randomBytes(32).toString('hex') })
const temp = mkdtempSync(path.join(tmpdir(), 'shenghuoli-test-'))
let child, root
before(async () => {
  child = spawn(process.execPath, [fileURLToPath(new URL('../server/local.mjs', import.meta.url))], {
    env: { ...process.env, PORT: '0', DATA_DIR: temp, SHOP_MANAGER_KEY: key },
    stdio: ['ignore', 'pipe', 'inherit']
  })
  root = String((await Promise.race([
    once(child.stdout, 'data'),
    once(child,'exit').then(()=>{ throw Error('测试服务未启动') })
  ]))[0]).trim()
  assert.match(root,/^http:\/\/127\.0\.0\.1:\d+/)
})
after(async () => {
  if (child && child.exitCode === null) {
    const exit = once(child,'exit')
    child.kill()
    await exit
  }
  rmSync(temp,{recursive:true,force:true,maxRetries:4,retryDelay:100})
})
async function request(url, headers={}, body=null, status=200) {
  const res = await fetch(root + url, {
    method:body?'POST':'GET',
    headers:{...headers,...(body?{'Content-Type':'application/json'}:{})},
    body:body?JSON.stringify(body):undefined
  })
  const obj = await res.json()
  assert.equal(res.status,status,obj?.error || url)
  return obj
}
test('顾客界面和后台入口均有独立页面', async () => {
  const home = await (await fetch(root + '/')).text()
  const admin = await (await fetch(root + '/admin/')).text()
  assert.match(home,/src="app.js"/)
  assert.match(admin,/src="admin.js"/)
  assert(!home.includes(key) && !admin.includes(key))
})
test('公开接口隐藏不可见商品、标签和分类', () => {
  const copy=structuredClone(shop)
  copy.categories.find(c=>c.id==='milk').visible=false
  copy.tags[0].visible=false
  const live=storefront(copy)
  assert(!live.products.some(p=>p.group==='milk'||!p.visible))
  assert(!live.sections.some(x=>x.id==='milk'))
  assert(!live.products.some(p=>p.tags.includes(copy.tags[0].id)))
  assert(!live.tags.some(t=>t.id===copy.tags[0].id))
  assert(!JSON.stringify(live).includes('samplePrice'))
  copy.showTags=false
  assert.equal(storefront(copy).tags.length,0)
  assert(storefront(copy).products.every(p=>!p.tags.length))
})
test('校验营业、价格与展示项', () => {
  assert.throws(()=>cleanCatalog({...shop,ordering:true,address:'',phone:'',wechat:''}))
  assert.throws(()=>cleanCatalog({...shop,modes:[false,false,false]}))
  assert.throws(()=>cleanCatalog({...shop,open:16,close:15}))
  assert.throws(()=>cleanCatalog({...shop,tags:[shop.tags[0],shop.tags[0]]}))
  assert.throws(()=>cleanCatalog({...shop,products:[{...shop.products[0],price:-1}]}))
  assert.equal(cleanCatalog({...shop,products:[{...shop.products[0],image:'https://other.invalid'}]}).products[0].image,'')
})
test('报价支持规格、无规格、待确认金额和不同时段', () => {
  const r=rulesFor(shop)
  const quote=r.quote([{id:'powder',qty:1,option:''},{id:'plain',qty:2,option:'原味'}],2)
  assert.equal(quote.count,3)
  assert.equal(quote.pending,3)
  assert.equal(quote.known,0)
  assert.throws(()=>r.quote([{id:'plain',qty:0,option:'原味'}],0))
  assert.throws(()=>r.quote([{id:'plain',qty:1,option:'下架规格'}],0))
  assert(!r.slots(Date.parse('2026-08-05T13:10:00Z')).includes('尽快安排'))
  assert(r.slots(Date.parse('2026-08-05T04:00:00Z')).includes('尽快安排'))
})
test('未授权读取、写入、上传均被拒绝', async () => {
 await request('/api/manage/catalog',{},null,401)
 await request('/api/manage/catalog',guest(),{data:shop,revision:0},401)
 await request('/api/manage/orders',{},null,401)
 await request('/api/manage/change',{}, {id:'x'},401)
 await request('/api/manage/photo',{}, {image:''},401)
 await request('/api/orders',{},null,401)
 await request('/api/orders',guest(),{id:randomBytes(16).toString('hex'),consent:true,revision:0},409)
})
test('上传图片按内容验证，存储后可独立读取', async () => {
 const type='image/png'
 const image=readFileSync(new URL('../public/assets/brand.png', import.meta.url))
 const send=body=>fetch(root+'/api/manage/photo',{method:'POST',headers:{...auth,'Content-Type':type},body})
 assert.equal((await send('invalid-image')).status,400)
 const {image:route}=await (await send(image)).json()
 assert.match(route,/^\/media\/[a-f0-9]{32}$/)
 const res=await fetch(root+route)
 assert.equal(res.headers.get('content-type'),type)
 assert.deepEqual(Buffer.from(await res.arrayBuffer()),image)
})
test('发布后同步，旧草稿不能覆盖新版本，订单按访客隔离', async () => {
 const initial=await request('/api/manage/catalog',auth)
 const data=structuredClone(initial.data)
 data.products.find(p=>p.id==='plain').price=9.95
 data.ordering=true
 data.address='测试门店'
 data.wechat='test'
 data.deliveryFee=2
 data.tags[0].name='测试标签'
 const {revision}=await request('/api/manage/catalog',auth,{data,revision:initial.revision})
 await request('/api/manage/catalog',auth,initial,409)
 const live=await request('/api/catalog')
 assert.equal(live.revision,revision)
 assert.equal(live.data.tags[0].name,'测试标签')
 assert.deepEqual(await request('/api/catalog?since='+revision),{revision})
 const r=rulesFor(live.data)
 const user=guest(),other=guest()
 const body = {
  id:randomBytes(16).toString('hex'),kind:'order',revision,mode:2,consent:true,
  lines:[{id:'plain',qty:2,option:'原味'}],time:r.slots()[1],
  name:'测试',phone:'13000000000',address:'模拟地点一号',pending:0,known:2190
 }
 await request('/api/orders',user,{...body,known:1},409)
 await request('/api/orders',user,{...body,revision:0},409)
 await request('/api/orders',user,{...body,consent:false},400)
 const o=await request('/api/orders',user,body)
 assert.equal(o.known,2190)
 assert.deepEqual(await request('/api/orders',user,body),o)
 assert.equal((await request('/api/orders',user)).items.length,1)
 assert.equal((await request('/api/orders?id='+o.id,other)).items.length,0)
 await request('/api/change',other,{id:o.id,from:0,to:4},404)
 await request('/api/change',user,{id:o.id,from:0,to:1},403)
 for(const from of [0,1,2])await request('/api/manage/change',auth,{id:o.id,from,to:from+1})
 assert.equal((await request('/api/orders?view=past',user)).items[0].stage,3)
 assert.equal((await request('/api/manage/orders?view=active',auth)).items.length,0)
 const ask={id:randomBytes(16).toString('hex'),kind:'ask',phone:'13000000000',interest:data.products.find(p=>p.ask).name,consent:true,revision}
 await request('/api/orders',user,ask)
 await request('/api/change',user,{id:ask.id,from:0,to:4})
 await request('/api/manage/change',auth,{id:ask.id,from:0,to:1},409)
})
