// 生成浏览器共用规则和可直接双击的演示网页。无需额外依赖。
const fs = require('node:fs'),
  path = require('node:path')
const root = path.resolve(__dirname, '..')
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8')
const domain = read('server/domain.mjs').replace(/^export function /gm, 'function ')
fs.writeFileSync(path.join(root, 'public/domain.js'), domain)
const inline = (file) => {
  const mime = { '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' }[path.extname(file)]
  return (
    'data:' + mime + ';base64,' + fs.readFileSync(path.join(root, 'public', file)).toString('base64')
  )
}
if (process.argv.includes('--demo')) {
  const out = path.join(root, 'demo')
  fs.mkdirSync(out, { recursive: true })
  const script = (code) => '<script>' + code.replace(/<\/script/gi, '<\\/script') + '</script>'
  for (const page of ['index', 'admin']) {
    const file = read('public/' + page + '.html')
      .replace('data-mode="online"', 'data-mode="demo"')
      .replace(/href="assets\/brand.png"/g, () => `href="${inline('assets/brand.png')}"`)
      .replace(
        /<link rel="stylesheet" href="([^"]+)">/g,
        (_, name) =>
          '<style>' +
          read('public/' + name).replace(
            /url\(['"]?(assets\/[a-z-]+\.\w+)['"]?\)/g,
            (_, ref) => 'url(' + inline(ref) + ')'
          ) +
          '</style>'
      )
      .replace(
        /<script src="([^"]+)"><\/script>/g,
        (_, name) =>
          (name === 'domain.js' ? script('window.demoCatalog=' + read('server/catalog.json')) : '') +
          script(read('public/' + name))
      )
    fs.writeFileSync(path.join(out, page + '.html'), file)
  }
}
