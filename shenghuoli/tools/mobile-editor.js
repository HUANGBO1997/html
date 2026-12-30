'use strict'
// 公共页面只编辑浏览器中的副本。写入仓库由 GitHub 自己验证权限。
;(() => {
const one=(s,r=document)=>r.querySelector(s)
const many=(s,r=document)=>Array.from(r.querySelectorAll(s))
const base=JSON.parse(one('#source').textContent)
const parse=s=>new DOMParser().parseFromString(s,'text/html')
const artNames={m0:'酸奶',s0:'奶粉',s1:'奶棒',s2:'点心',m1:'草莓',m2:'燕麦',m3:'蛋挞',m4:'芝士',m5:'大福',m6:'柠檬茶',m7:'拿铁',m8:'坚果',s3:'居家好物'}
const tones={green:'青叶绿',gold:'麦穗黄',rose:'蜜桃粉',blue:'晴空蓝'}
const has=(obj,key)=>Object.prototype.hasOwnProperty.call(obj,key)
const text=(v,len=48)=>String(v??'').trim().slice(0,len)
const esc=v=>String(v??'').replace(/[<>"&']/g,c=>({'<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;','&':'&amp;'}[c]))
const key='shenghuoli.mobile.draft.v1'
const copy=v=>JSON.parse(JSON.stringify(v))
const validId=v=>typeof v==='string' && /^[a-zA-Z0-9_-]{1,64}$/.test(v)
const unique=()=> 'x'+Date.now().toString(36)+Math.random().toString(36).slice(2,6)
const file=v=>URL.createObjectURL(new Blob([v],{type:'text/html;charset=utf-8'}))
const sprite=id=>{const n=Number(id[1]),k=id[0]==='s'?2:3
return 'background-position:'+(n%k)/(k-1)*100+'% '+Math.floor(n/k)/(k-1)*100+'%'}
function art(node) {
 const k=node.classList.contains('shelf')?2:3
 const [x,y]=node.style.backgroundPosition.split(/\s+/).map(v=>Math.round(parseFloat(v)*(k-1)/100))
 return (k===2?'s':'m')+(x+k*y)
}
const model=() => parse(base)
// 只读取模板中内嵌的图集，不复制联网素材和用户输入的 CSS。
for(const name of ['brand','dish','shelf']){
 const rule=base.split('.'+name+'{')[1]?.split('}')[0]||''
 const match=rule.match(/url\(data:image\/(?:webp|png|jpeg);base64,[0-9a-zA-Z+/=]+\)/)
 if(match)document.documentElement.style.setProperty('--'+name,match[0])
}
function normalize(d){
 if(!d||!Array.isArray(d.categories)||!Array.isArray(d.tags)||!Array.isArray(d.products))throw Error('没有找到可用的菜单配置。')
 const list=(arr,max)=>{
  const ids=new Set()
  if(arr.length>max)throw Error('菜单内容太多，请先精简。')
  return arr.map(x=>{
   if(!x||!validId(x.id)||ids.has(x.id))throw Error('配置中有无效或重复的编号。')
   ids.add(x.id)
   return {id:x.id,name:text(x.name),visible:x.visible!==false}
  })
 }
 const categories=list(d.categories,40)
 if(!categories.length||categories.some(c=>['all','food'].includes(c.id)))throw Error('分类配置无效。')
 const tags=list(d.tags,60).map((t,i)=>({...t,tone:has(tones,d.tags[i].tone)?d.tags[i].tone:'green'}))
 const products=list(d.products,250).map((v,i)=>{
  const p=d.products[i]
  if(!categories.some(c=>c.id===p.group))throw Error('有商品缺少匹配的分类。')
  const note=p.sold?'今日售罄':p.ask?'到店了解':typeof p.price==='number'&&p.price>=0?'¥'+p.price+(p.unit?' / '+text(p.unit,10):''):'价格由门店确认'
  return {...v,group:p.group,art:has(artNames,p.art)?p.art:'m0',desc:text(p.desc,180),note:text(p.note,28)||note,
    tags:tags.filter(t=>Array.isArray(p.tags)&&p.tags.includes(t.id)).map(t=>t.id)}
 })
 if(!products.length)throw Error('未找到商品。')
 return {categories,tags,products,showTags:d.showTags!==false}
}
function readPublic(html){
 const doc=parse(html)
 const categories=many('.cats [data-g]',doc).filter(n=>!['all','food'].includes(n.dataset.g)).map(n=>({id:n.dataset.g,name:n.textContent}))
 const tags=many('.chips [data-t]',doc).map(n=>({id:n.dataset.t,name:n.textContent.replace(/^#\s*/,''),
  tone:many('.product small',doc).find(t=>t.textContent===n.textContent.replace(/^#\s*/,''))?.className||'green'}))
 const products=many('#products article.product',doc).map(n=>({
  id:n.dataset.id,group:n.dataset.cat,tags:n.dataset.tags.split(' '),art:art(one('.photo',n)),
  name:one('h3',n).textContent,desc:one('p',n).textContent,note:one('.bottom',n).textContent
 }))
 return normalize({categories,tags,products})
}
let store=readPublic(base),current=copy(store),tab='products',active='',dirty=false,changed=false,timer,downloadURL,focusBefore
const selected=()=>store.products.filter(p=>p.visible&&store.categories.some(c=>c.id===p.group&&c.visible))
const visibleTags=products=>store.showTags?store.tags.filter(t=>t.visible&&products.some(p=>p.tags.includes(t.id))):[]
function alertUser(msg){
 const n=one('#msg')
 clearTimeout(timer);n.textContent=msg;n.hidden=false
 timer=setTimeout(()=>n.hidden=true,4100)
}
function stats(){
 const items=selected(),tags=visibleTags(items)
 one('#count').innerHTML='<strong>'+items.length+'</strong> 件展示　'+tags.length+' 个标签'
}
function touch(){changed=dirty=true;stats();one('#state').textContent='改动尚未保存。保存草稿后仍需单独发布。'}
const options=(o,v)=>Object.entries(o).map(([k,s])=>`<option value="${esc(k)}" ${v===k?'selected':''}>${esc(s)}</option>`).join('')
function toggle(x,kind,i) {
 return `<label class="check switch"><input type="checkbox" data-kind="${kind}" data-at="${i}" data-key="visible" aria-label="展示${esc(x.name)}" ${x.visible?'checked':''}><span>${x.visible?'展示':'隐藏'}</span></label>`
}
function field(k,i,f,value,label,n=48,cls=''){
 return `<label class="${cls}">${label}<input data-at="${i}" data-kind="${k}" data-key="${f}" maxlength="${n}" value="${esc(value)}"></label>`
}
function order(k,i){
 return `<div class="tools sort"><button data-move="-1" data-kind="${k}" data-at="${i}" ${i===0?'disabled':''}>上移</button><button data-move="1" data-kind="${k}" data-at="${i}" ${i===store[k].length-1?'disabled':''}>下移</button></div>`
}
function item(p,i){
 const category=store.categories.find(c=>c.id===p.group)
 const expanded=p.id===active
 const key='data-kind="products" data-at="'+i+'"'
 const tags=store.tags.map(t=>`<label class="check"><input type="checkbox" ${key} data-key="link" value="${t.id}" ${p.tags.includes(t.id)?'checked':''}>${esc(t.name)}${!t.visible?'（隐藏）':''}</label>`).join('')
 return `<article class="entry ${p.visible&&category.visible?'':'off'}" id="item-${p.id}">
 <div class="head"><button class="title" data-open="${p.id}" aria-expanded="${expanded}"><i class="photo ${p.art[0]==='s'?'shelf':'dish'}" style="${sprite(p.art)}"></i>
 <span><span class="name">${esc(p.name)||'未命名商品'}</span><b class="chev"> ›</b><small>${esc(category.name)} · ${category.visible?esc(p.note):'分类已隐藏'}</small></span></button>${toggle(p,'products',i)}</div>
 ${expanded?`<div class="grid">
 ${field('products',i,'name',p.name,'商品名称',48,'long')}
 <label>分类<select ${key} data-key="group">${options(Object.fromEntries(store.categories.map(c=>[c.id,c.name])),p.group)}</select></label>
 ${field('products',i,'note',p.note,'价格或说明',28,'long')}
 <label>示意图<select ${key} data-key="art">${options(artNames,p.art)}</select></label>
 <label class="wide">商品介绍<textarea ${key} data-key="desc" rows="2" maxlength="180">${esc(p.desc)}</textarea></label>
 <div class="wide"><strong>商品标签</strong><div class="taglist">${tags||'可在「分类与标签」新增标签。'}</div></div></div>
 <div class="line">${order('products',i)}<button data-do="done">完成编辑</button></div>`:''}
 </article>`
}
function categoriesAndTags(){
 const rows=(k,label)=>store[k].map((x,i)=>`<article class="entry ${x.visible?'':'off'}"><div class="head">
 <div style="flex:1;min-width:0">${field(k,i,'name',x.name,label+' '+(i+1),32)}</div>${toggle(x,k,i)}</div>
 <div class="line">${order(k,i)}${k==='tags'?`<label>标签色<select data-key="tone" data-at="${i}" data-kind="tags">${options(tones,x.tone)}</select></label>`:''}</div>
 </article>`).join('')
 return `<div class="line"><h2>商品分类</h2><button data-do="category">＋ 新分类</button></div>
 <p class="hint">隐藏分类时，该分类下的商品也会一起隐藏。</p>${rows('categories','分类名称')}
 <div class="line"><h2>商品标签</h2><button data-do="tag">＋ 新标签</button></div>
 <label class="check"><input id="showtags" type="checkbox" ${store.showTags?'checked':''}>在菜单中显示标签</label>
 <p class="muted">只有关联到可见商品的标签才会出现在顾客页。</p>${rows('tags','标签名称')}`
}
function resources(){
 return `<section class="panel"><h2>本机草稿</h2><p class="hint">可保存暂时隐藏的商品、分类和标签。草稿只在这个浏览器中保存，换设备请下载备份。</p>
 <div class="tools"><button data-do="restore">恢复本机草稿</button><button data-do="backup">下载草稿备份</button></div></section>
 <section class="panel"><h2>用配置文件编辑</h2><p class="hint">接受本页的草稿备份或原站「导出配置」的 JSON。读取商品、分类、标签和内置示意图，忽略实拍、规格细项及店铺联系方式。请逐项核实后再发布。</p>
 <div class="tools"><label class="import">导入配置<input type="file" accept=".json,application/json" id="import" hidden></label>
 <button data-do="reset">恢复打开时的菜单</button></div>
 <p class="hint">本机草稿和配置文件可能包含隐藏商品，请勿把它们上传至公开仓库。</p></section>`
}
function render(){
 stats()
 many('[data-tab]').forEach(el=>el.setAttribute('aria-pressed',String(tab===el.dataset.tab)))
 one('#tools').hidden=tab!=='products'
 const q=one('#query').value.trim().toLowerCase()
 if(tab==='products')one('#list').innerHTML=store.products.map((p,i)=>p.name.toLowerCase().includes(q)?item(p,i):'').join('')||'<div class="panel">没有符合条件的商品。</div>'
 else one('#list').innerHTML=tab==='tags'?categoriesAndTags():resources()
}
// 从受信的内置模板生成自包含 HTML。商品与标签只写入文本和受限属性，不插入原始配置。
function build(){
 const products=selected(),tags=visibleTags(products)
 const categories=store.categories.filter(c=>c.visible&&products.some(p=>p.group===c.id))
 if(!products.length)throw Error('请至少保留一件可见商品，检查分类开关。')
 if([...products,...tags,...categories].some(x=>!x.name.trim()))throw Error('请先补全展示中的商品、分类和标签名称。')
 const doc=model(),ref=s=>one(s,doc),seed=ref('.product')
 const list=ref('#products'),chips=ref('.chips'),cats=ref('.cats')
 list.textContent=chips.textContent=''
 const button=(key,id,v)=>{const n=doc.createElement('button');n.dataset[key]=id;n.textContent=v;return n}
 many('.cats button',doc).filter(x=>!['food','all'].includes(x.dataset.g)).forEach(x=>x.remove())
 for(const c of categories)cats.append(button('g',c.id,c.name.trim()))
 for(const t of tags)chips.append(button('t',t.id,'# '+t.name.trim()))
 chips.hidden=!tags.length
 for(const p of products){
  const card=seed.cloneNode(true),q=s=>one(s,card),labels=tags.filter(t=>p.tags.includes(t.id))
  card.dataset.id=p.id;card.dataset.cat=p.group;card.dataset.tags=labels.map(t=>t.id).join(' ')
  q('.photo').className='photo '+(p.art[0]==='s'?'shelf':'dish')
  q('.photo').setAttribute('style',sprite(p.art))
  q('h3').textContent=p.name.trim();q('p').textContent=p.desc.trim()
  q('.bottom').textContent=p.note.trim()||'价格由门店确认'
  const heart=q('.heart')
  heart.dataset.like=p.id;heart.setAttribute('aria-label','收藏'+p.name.trim())
  many('small',card).forEach(el=>el.remove())
  for(const t of labels){
   const n=doc.createElement('small');n.className=t.tone;n.textContent=t.name.trim()
   heart.parentNode.insertBefore(n,heart)
  }
  list.append(card)
 }
 const details=many('#sheet h3',doc)
 many('#front .story',doc).forEach((card,i)=>{
  const g=one('[data-g]',card).dataset.g
  if(products.some(p=>g==='food'?['snack','drink'].includes(p.group):p.group===g))return
  card.remove()
  if(details[i]){details[i].nextElementSibling?.remove();details[i].remove()}
 })
 if(!ref('#front .story'))ref('#front .line')?.remove()
 return '<!doctype html>\n'+doc.documentElement.outerHTML
}
function hide(){
 one('#dialog').hidden=true;one('#inside').replaceChildren()
 document.body.style.overflow=''
 if(downloadURL){URL.revokeObjectURL(downloadURL);downloadURL=null}
 if(focusBefore?.isConnected)focusBefore.focus({preventScroll:true})
}
function modal(title,inner){
 clearTimeout(timer);one('#msg').hidden=true
 focusBefore=document.activeElement
 one('#dialogtitle').textContent=title;one('#inside').innerHTML=inner
 one('#dialog').hidden=false;document.body.style.overflow='hidden'
 one('#dialog section').scrollTop=0;one('[data-do=close]').focus()
}
function preview(){
 const html=build()
 modal('手机菜单预览','<iframe title="顾客预览" sandbox="allow-scripts"></iframe>')
 one('#inside iframe').srcdoc=html
}
function publication(){
 const html=build()
 downloadURL=file(html)
 modal('更新绿底二维码里的菜单',`<p class="muted">本次导出共有 ${selected().length} 件展示商品。下载后请先在浏览器中核对。</p>
 <ol class="steps"><li><strong>保存顾客页</strong><br><a id="publicfile" class="btn primary" download="index.html">下载 index.html</a><br>若文件被自动改名，请恢复为 <code>index.html</code>。只发布这个文件。</li>
 <li><strong>在 GitHub 提交</strong><br>由仓库管理员上传到 <code>master</code> 分支的 <code>shenghuoli/mobile/</code>，核对只有顾客页被更新，再点「Commit changes」。<br>
 <a class="btn" href="https://github.com/HUANGBO1997/html/upload/master/shenghuoli/mobile" target="_blank" rel="noopener noreferrer">打开 GitHub 上传页 ↗</a><br>
 <span class="muted">没有仓库写入权限时，请把核对过的 HTML 文件交给管理员。微信不支持下载时请用系统浏览器。</span></li>
 <li><strong>复核线上效果</strong><br>等 GitHub Pages 部署完成，<a href="https://huangbo1997.github.io/html/shenghuoli/mobile/" target="_blank" rel="noopener noreferrer">打开顾客页</a> 并刷新。原绿底二维码可以继续用。</li></ol>
 <p class="note">草稿不会自动发布。公开文件不包含隐藏商品卡片。首页介绍沿用原品牌文案，请核对是否仍适用。</p>`)
 one('#publicfile').href=downloadURL
}
function importData(d){
 if(dirty&&!confirm('这会替换未保存的编辑内容，继续吗？'))return
 store=normalize(d);tab='products';active='';one('#query').value='';touch();render();alertUser('已读取，尚未发布。')
}
function add(kind){
 const label={tags:'标签',categories:'分类',products:'商品'}[kind]
 const limit={tags:60,categories:40,products:250}[kind]
 if(store[kind].length>=limit)throw Error(label+'数量已达上限。')
 const name=text(prompt('请输入新'+label+'名称'),kind==='products'?48:32)
 if(!name)return
 const x={id:unique(),name,visible:true}
 if(kind==='products'){
   Object.assign(x,{desc:'',note:'价格由门店确认',art:'m0',group:(store.categories.find(c=>c.visible)||store.categories[0]).id,tags:[]})
   active=x.id;one('#query').value=''
 }else if(kind==='tags')x.tone='green'
 store[kind].unshift(x);touch();render()
 const target=kind==='products'?one('#item-'+x.id):one('[data-kind='+kind+'][data-key=name]')
 target?.scrollIntoView?.({block:'center'})
}
function act(b){
 const a=b.dataset
 if(a.tab){tab=a.tab;active='';return render()}
 if(a.open){active=active===a.open?'':a.open;return render()}
 if(a.move){
  const arr=store[a.kind],i=Number(a.at),j=i+Number(a.move)
  if(j<0||j>=arr.length)return
  const temp=arr[i];arr[i]=arr[j];arr[j]=temp;touch();return render()
 }
 switch(a.do){
  case 'new':return add('products')
  case 'tag':return add('tags')
  case 'category':return add('categories')
  case 'done':active='';return render()
  case 'preview':return preview()
  case 'export':return publication()
  case 'close':return hide()
  case 'draft':
    try{localStorage.setItem(key,JSON.stringify(normalize(store)))}catch{throw Error('无法保存到浏览器，请在「草稿与导入」下载备份。')}
    dirty=false;one('#state').textContent='已保存到这个浏览器。下次请在「草稿与导入」中恢复，线上尚未更新。'
    return alertUser('本机草稿已保存')
  case 'restore':{
    const d=localStorage.getItem(key)
    if(!d)throw Error('这个浏览器中没有草稿。')
    return importData(JSON.parse(d))
  }
  case 'reset':return importData(current)
  case 'backup':{
    const blob=new Blob([JSON.stringify({format:'shl-mobile-v1',data:normalize(store)},null,2)],{type:'application/json'})
    const l=document.createElement('a')
    l.href=URL.createObjectURL(blob);l.download='生活里-菜单草稿-请勿公开.json'
    document.body.append(l);l.click();l.remove();setTimeout(()=>URL.revokeObjectURL(l.href),30000)
    return
  }
 }
}
document.addEventListener('click',e=>{
 if(e.target===one('#dialog'))return hide()
 const b=e.target.closest('button')
 if(!b)return
 try{act(b)}catch(err){alertUser(err.message||'请检查菜单内容。')}
})
document.addEventListener('input',e=>{
 const n=e.target
 if(n.id==='query')return render()
 if(!n.dataset.key||!['text','textarea'].includes(n.type))return
 const {kind,at,key}=n.dataset
 store[kind][Number(at)][key]=n.value
 if(kind==='products'&&key==='name')one('.name',n.closest('article')).textContent=n.value||'未命名商品'
 touch()
})
document.addEventListener('change',async e=>{
 const n=e.target
 if(n.id==='import'&&n.files?.length){
  try{
   if(n.files[0].size>1000000)throw Error('文件过大，请选择菜单配置文件。')
   const pack=JSON.parse(await n.files[0].text())
   if(!['shl-mobile-v1','daily-life-v1'].includes(pack?.format))throw Error('请选择生活里的菜单草稿或后台导出的 JSON。')
   importData(pack.data)
  }catch(err){alertUser(err instanceof SyntaxError?'文件内容无效，请选择 JSON 配置。':err.message)}
  n.value='';return
 }
 if(n.id==='showtags'){store.showTags=n.checked;return touch()}
 if(!n.dataset.key||!['checkbox','select-one'].includes(n.type))return
 const {kind,at,key}=n.dataset,item=store[kind][Number(at)]
 if(key==='link')item.tags=n.checked?[...new Set([...item.tags,n.value])]:item.tags.filter(x=>x!==n.value)
 else item[key]=n.type==='checkbox'?n.checked:n.value
 touch();render()
})
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!one('#dialog').hidden)hide()})
window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue=''}})
async function load(){
 render()
 if(!/^https?:$/.test(location.protocol)){
  one('#state').textContent='离线编辑 · 已载入随包菜单，发布前请核对线上版本。';return
 }
 const ctr=new AbortController(),clock=setTimeout(()=>ctr.abort(),7000)
 try{
  const res=await fetch('../mobile/index.html',{cache:'no-store',credentials:'omit',redirect:'error',signal:ctr.signal})
  if(!res.ok)throw Error()
  const s=await res.text()
  if(s.length>1400000)throw Error()
  current=readPublic(s)
  if(changed)return
  store=copy(current);active='';render()
  one('#state').textContent='已读取公开菜单。可在「草稿与导入」找回隐藏项。'
 }catch{
  if(!changed){one('#state').textContent='没有读到线上菜单，当前使用内置版本。请先核对再发布。';one('#state').className='note'}
 }finally{clearTimeout(clock)}
}
load()
})()
