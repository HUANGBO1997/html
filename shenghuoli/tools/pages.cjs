/* 为 GitHub Pages 生成只读的项目展示入口。实际管理和提交统一使用正式站的同源接口。 */
const path = require('node:path')
const fs = require('node:fs')
const root = path.resolve(__dirname, '..')
const origin = process.env.STORE_ORIGIN || 'https://shenghuoli-daily.thoughtfuldandelion2.chatgpt.site'
if (!/^https:\/\/[a-z0-9.-]+(?::\d+)?$/i.test(origin)) throw Error('请设置不带尾斜线的 HTTPS 根域名')
const src = fs.readFileSync(path.join(root, 'public/index.html'), 'utf8')
// 将公开种子菜单内嵌到只读入口。断网、超时或接口返回拦截页时仍可查看和筛选。
const { cleanCatalog, storefront } = require('../server/domain.mjs')
const fallback = storefront(cleanCatalog(JSON.parse(fs.readFileSync(path.join(root,'server/catalog.json'),'utf8'))))
fallback.ordering = false
fallback.showOrderTab = false
fallback.phone = fallback.wechat = fallback.address = ''
for (const p of [...fallback.products,...fallback.sections]) p.image = ''
const asText = s => String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const catalog = JSON.stringify(fallback).replaceAll('<','\\u003c')
const cards = fallback.categories.map(c => {
  const items = fallback.products.filter(p => p.group === c.id)
  if (!items.length) return ''
  return '<h3>' + asText(c.name) + '</h3><p>' + items.map(p=>asText(p.name)).join('、') + '</p>'
}).join('')
const intro = '<div class="shell home showcase">' +
  '<div class="top-inner flex apart"><span class="logo" aria-label="生活里"></span><span>生活里 · '+asText(fallback.branch)+'</span></div>' +
  '<div class="hero"><div class="hero-text"><h1><span>'+asText(fallback.headline)+'</span><span>'+asText(fallback.subhead)+'</span></h1>' +
  '<p>'+asText(fallback.tagline)+'</p><a href="./mobile/" class="button">看看菜单</a></div></div>' +
  '<section class="chapter"><div class="section-title"><h2>店里有什么？</h2></div><div class="block">'+cards+'</div></section></div>'
const banner = '<div id="gallery-status" role="status" style="padding:7px 9px;background:#eaf1e3;color:#345741;text-align:center;font-size:12px;line-height:1.6">' +
  '<span>展示菜单 · 供应及价格请向门店确认</span>　<a href="./mobile/" style="color:#075239;text-decoration:underline">轻量版</a></div>'

const support = '<script type="application/json" id="gallery-catalog">'+catalog+'</script><template id="backup">'+intro+'</template>'
const home = src
  .replace('data-mode="online"',`data-mode="gallery" data-origin="${origin}"`)
  .replace(/(src|href)="(?!https?:)/g,'$1="public/')
  .replace(/(<main [^>]+>)[\s\S]*?<\/main>/,(_,tag)=>tag+intro+'</main>')
  .replace('<header id="top">',banner+'<header id="top">')
  .replace('<script src="public/app.js"></script>',()=>support+'\n <script src="public/app.js?v=2"></script>')
  .replace('<title>', '<title>项目展示 · ')
const redirect=`<!doctype html>
<html lang="zh-CN"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><meta name="referrer" content="no-referrer">
<meta http-equiv="refresh" content="0;url=${origin}/admin">
<title>生活里 · 店主入口</title><link rel="stylesheet" href="../public/app.css">
</head><body><main class="empty"><span class="logo"></span><h1>生活里店铺管理</h1>
<p>即将打开店铺管理网站。请核对地址后再输入口令。</p>
<a class="button" href="${origin}/admin" rel="noreferrer">进入管理后台</a>
<p class="muted">${origin}/admin</p>
</main></body></html>`
fs.mkdirSync(path.join(root,'admin'),{recursive:true})
fs.writeFileSync(path.join(root,'index.html'),home)
fs.writeFileSync(path.join(root,'admin/index.html'),redirect)
