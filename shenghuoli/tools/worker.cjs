/** Export a standalone Worker with D1, R2, and static ASSETS.
 * The portable distribution needs no Site ID, platform SDK or production secrets.
 */
const fs = require('node:fs')
const path = require('node:path')
const cp = require('node:child_process')
const root = path.resolve(__dirname, '..')
const output = path.join(root, 'dist')
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8')
cp.execFileSync(process.execPath, [path.join(__dirname, 'build.cjs')])
fs.mkdirSync(path.join(output, 'assets'), { recursive: true })
for (const name of fs.readdirSync(path.join(root, 'public'))) {
  if (!name.endsWith('.html')) {
    fs.cpSync(path.join(root, 'public', name), path.join(output, 'assets', name), { recursive: true })
  }
}
for (const name of ['api.mjs','domain.mjs','schema.sql']) {
  fs.copyFileSync(path.join(root,'server',name),path.join(output,name))
}
const main = read('server/entry.mjs')
  .replace(/^import seed from .+$/m, () => 'const seed = '+read('server/catalog.json'))
  .replace(/^import home from .+$/m, () => 'const home = '+JSON.stringify(read('public/index.html')))
  .replace(/^import admin from .+$/m, () => 'const admin = '+JSON.stringify(read('public/admin.html')))
if(main.includes('.html?raw') || main.includes("from './catalog.json'")) throw Error('请检查入口文件的导入方式')
fs.writeFileSync(path.join(output, 'worker.mjs'), main + `
export default {
  fetch(request, env) {
    return dispatch(request,env) || env.ASSETS.fetch(request)
  }
}
`)
const manifest = {
  name:'shenghuoli-store',
  main:'worker.mjs',
  compatibility_date:'2026-05-15',
  assets:{directory:'./assets',binding:'ASSETS',run_worker_first:true},
  d1_databases:[{binding:'DB',database_name:'shenghuoli-db',database_id:'REPLACE_WITH_YOUR_DATABASE_ID'}],
  r2_buckets:[{binding:'BUCKET',bucket_name:'shenghuoli-photos'}]
}
fs.writeFileSync(path.join(output, 'wrangler.example.json'), JSON.stringify(manifest,null,2)+'\n')
console.log('已生成 dist/，其中不包含运行口令和任何线上记录。')
