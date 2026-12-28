/* 为 GitHub Pages 生成只读的项目展示入口。实际管理和提交统一使用正式站的同源接口。 */
const path = require('node:path')
const fs = require('node:fs')
const root = path.resolve(__dirname, '..')
const origin = process.env.STORE_ORIGIN || 'https://shenghuoli-daily.thoughtfuldandelion2.chatgpt.site'
if (!/^https:\/\/[a-z0-9.-]+(?::\d+)?$/i.test(origin)) throw Error('请设置不带尾斜线的 HTTPS 根域名')
const src = fs.readFileSync(path.join(root, 'public/index.html'), 'utf8')
const links = `<div class="contact-tools">
  <a href="${origin}/" class="button">打开顾客网站</a><button type="button" class="button outline" data-act="retry">重新连接</button>
  </div>`
const intro=`<div class="shell home showcase">
  <div class="top-inner flex apart"><span class="logo" aria-label="生活里"></span><span>生活里 · 社区店</span></div>
  <div class="hero"><div class="hero-text"><h1><span>你好，邻居！</span><span>常来坐坐</span></h1>
  <p>健康好物 · 手工小吃 · 常来坐坐</p>
  <a href="${origin}/" class="button">打开顾客网站</a></div></div>
  <section class="chapter"><div class="section-title"><h2>店里有什么？</h2></div>
  <div class="block"><h3>澳洲味道系列</h3><p>澳洲草饲奶粉、手工酸奶和奶棒，给家人一份简单的好味道。</p>
  <h3>手工小吃与手工饮品</h3><p>路过带一份，或来店里坐坐，尝尝新鲜做的点心和饮品。</p>
  <h3>艾多美大众精品</h3><p>到店看看我们精选的居家好物。</p></div>
  <div id="connection" role="status">正在同步门店菜单…</div></section>
</div>`
const home = src
  .replace('data-mode="online"',`data-mode="gallery" data-origin="${origin}"`)
  .replace(/(src|href)="(?!https?:)/g,'$1="public/')
  .replace(/(<main [^>]+>)[\s\S]*?<\/main>/,(_,tag)=>tag+intro+'</main>')
  .replace('<script src="public/app.js">','<template id="backup">'+intro.replace('正在同步门店菜单…','当前网络未能同步实时菜单。以上为店铺介绍，供应情况请在顾客网站确认。'+links)+'</template>\n <script src="public/app.js">')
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
