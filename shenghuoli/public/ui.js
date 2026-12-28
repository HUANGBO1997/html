'use strict'
const $ = (s) => document.querySelector(s)
const $$ = (s) => Array.from(document.querySelectorAll(s))
const escapeTable = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => escapeTable[c])
const offline = document.documentElement.dataset.mode === 'demo'
const previewing =
  new URLSearchParams(location.search).get('preview') === '1' && !document.documentElement.dataset.origin
const isGallery = document.documentElement.dataset.mode === 'gallery' || previewing
const base = document.documentElement.dataset.origin || ''
const storagePrefix = previewing
  ? 'daily-life.preview.'
  : offline
    ? 'daily-life.demo.'
    : 'daily-life.v1.'
const memory = new Map()
const storage = {
  read(k, fallback) {
    try {
      const value = localStorage.getItem(storagePrefix + k)
      if (value != null) return JSON.parse(value)
    } catch {}
    return memory.has(k) ? memory.get(k) : fallback
  },
  set(k, v) {
    memory.set(k, v)
    try {
      localStorage.setItem(storagePrefix + k, JSON.stringify(v))
      return true
    } catch {
      return false
    }
  },
  drop(k) {
    memory.delete(k)
    try {
      localStorage.removeItem(storagePrefix + k)
    } catch {}
  }
}
function unique(bytes = 16) {
  return Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (b) =>
    b.toString(16).padStart(2, '0')
  ).join('')
}
async function call(path, options = {}) {
  const { body, key, visitor, binary } = options
  const headers = { Accept: 'application/json' }
  if (key) headers['X-Shop-Manager'] = key
  if (visitor) headers['X-Shop-Visitor'] = visitor
  if (body) headers['Content-Type'] = binary ? 'image/jpeg' : 'application/json'
  const controller = new AbortController()
  const id = setTimeout(() => controller.abort(), binary ? 35000 : 16000)
  try {
    const resp = await fetch(base + path, {
      cache: 'no-store',
      headers,
      method: body ? 'POST' : 'GET',
      body: body ? (binary ? body : JSON.stringify(body)) : undefined,
      signal: controller.signal
    })
    let result
    try {
      result = await resp.json()
    } catch {
      throw new Error('服务未返回数据，请检查网址和网络')
    }
    if (!resp.ok) throw Object.assign(new Error(result.error || '暂时无法处理'), { status: resp.status })
    return result
  } catch (e) {
    if (e.name === 'AbortError' || e instanceof TypeError) throw new Error('网络连接不畅，请稍后重试')
    throw e
  } finally {
    clearTimeout(id)
  }
}
const glyph = {
  home: 'M3 10l9-7 9 7v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2ZM9 14q3 4 6 0',
  menu: 'M3 20V5q4-2 9 0 5-2 9 0v15q-4-2-9 0-5-2-9 0Zm9 0V5M6 9h3m6 0h3M6 13h3m6 0h3',
  orders:
    'M8 4H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-2M8 3q0-1 1-1h6q1 0 1 1v3H8Zm0 8h8m-8 5h5',
  mine: 'M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM4 21a8 7 0 0 1 16 0Z',
  bag: 'M4 8h16l1 11q0 2-2 2H5q-2 0-2-2ZM8 10V7a4 4 0 0 1 8 0v3M10 15q2 2 4 0',
  pin: 'M12 22S4 15 4 10a8 8 0 0 1 16 0q0 5-8 12ZM15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
  clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 7v5l3 2',
  heart: 'M12 21C-8 8 6 -1 12 7c6-8 20 1 0 14Z',
  heartFill: 'M12 21C-8 8 6 -1 12 7c6-8 20 1 0 14Z',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-2 5 6 6',
  plus: 'M5 12h14M12 5v14',
  minus: 'M5 12h14',
  close: 'M5 5l14 14M5 19 19 5',
  store: 'M4 12v9h16v-9M3 11V9l2-5h14l2 5v2q-3 3-6 0-3 3-6 0-3 3-6 0Zm7 10v-5h4v5',
  phone: 'M4 5q3-3 5-1l1 4-2 3q2 4 6 5l3-2 4 2q2 4-3 5Q8 21 3 9Z',
  check: 'M4 12l5 5L20 6',
  refresh: 'M20 6v5h-5M4 18v-5h5M20 11a8 8 0 0 0-15-3M4 13a8 8 0 0 0 15 3',
  leaf: 'M4 20C1 3 17 8 21 3c1 12-3 16-12 15M3 22Q7 16 15 11',
  edit: 'M14 5l5 5M4 15 16 3q1-1 2 0l3 3q1 1 0 2L9 20l-6 1ZM14 21h7',
  trash: 'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7',
  copy: 'M8 8h13v13H8zM5 16H3V3h13v2',
  chat: 'M21 11a9 8 0 1 0-16 5L4 21l5-2q12 2 12-8M8 10h8m-8 4h5',
  info: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 11v6m0-10v.5',
  settings:
    'M4 6h5m4 0h7M4 12h10m4 0h2M4 18h2m4 0h10M13 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0Zm5 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0Zm-8 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z',
  tag: 'M3 4v8l9 9 9-9-9-9H4q-1 0-1 1ZM9 8a1 1 0 1 1-2 0 1 1 0 1 1 2 0Z',
  qr: 'M3 3h6v6H3zM15 3h6v6h-6zM3 15h6v6H3zM15 15v3h3v3m3-6v1m0 5h.1M14 21h.1',
  list: 'M4 5h3v3H4zM4 11h3v3H4zM4 17h3v3H4zM11 6h10m-10 6h10m-10 6h10',
  camera: 'M2 8h5l2-3h6l2 3h5v12H2ZM16 14a4 4 0 1 1-8 0 4 4 0 1 1 8 0Z',
  eye: 'M2 12Q12-4 22 12 12 28 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
  grid: 'M3 3h7v7H3ZM14 3h7v7h-7ZM3 14h7v7H3ZM14 14h7v7h-7Z',
  save: 'M4 3h12l5 5v13H3V3ZM8 3v6h7V3M8 21v-8h8v8',
  lock: 'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3m-4 4v3',
  star: 'M12 2l3 7 7 .5-5.5 5 1.5 7-6-4-6 4 1.5-7-5.5-5L9 9Z'
}
function icon(k, n = 20) {
  return `<svg width="${n}" height="${n}" viewBox="0 0 24 24" fill="${k === 'heartFill' ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${glyph[k] || glyph.info}"/></svg>`
}
function logo() {
  return '<span class="logo" role="img" aria-label="生活里 in daily life"></span>'
}
function art(p, cls = '') {
  const a = p.art || 's2',
    n = Number(a[1]),
    cols = a[0] === 'm' ? 3 : 2
  const src =
    typeof p.image === 'string' && /^\/media\/[a-f0-9]{32}$/.test(p.image) ? base + p.image : ''
  return `<span class="art ${cls} ${cols === 3 ? 'menu-pic' : 'shelf-pic'}" style="--x:${((n % cols) / (cols - 1)) * 100}%;--y:${(Math.floor(n / cols) / (cols - 1)) * 100}%">${src ? `<img alt="" src="${esc(src)}">` : ''}</span>`
}
function chip(t) {
  return `<span class="chip ${esc(t.tone)}">${esc(t.name)}</span>`
}
function picture(i) {
  return `<span aria-hidden="true" class="mode-art mode-${i}"></span>`
}
let toastId
function toast(message) {
  const el = $('#toast')
  el.textContent = message
  el.hidden = false
  clearTimeout(toastId)
  toastId = setTimeout(() => (el.hidden = true), 3000)
}
function modal(title, body, wide = false) {
  const dlg = $('#sheet')
  if ($('#shade').hidden) modal.last = document.activeElement
  $('#page').setAttribute('inert', '')
  $('#shade').hidden = false
  document.body.classList.add('has-modal')
  dlg.className = wide ? 'wide' : ''
  dlg.innerHTML = `<div class="dialog-head flex apart"><h2 id="sheet-title">${esc(title)}</h2><button class="icon-btn" type="button" data-act="close" aria-label="关闭">${icon('close')}</button></div>${body}`
  dlg.scrollTop = 0
  dlg.focus({ preventScroll: true })
}
function closeSheet() {
  const dlg = $('#sheet')
  if ($('#shade').hidden) return
  $('#shade').hidden = true
  dlg.replaceChildren()
  document.body.classList.remove('has-modal')
  $('#page').removeAttribute('inert')
  if (modal.last?.isConnected) modal.last.focus({ preventScroll: true })
}
function dismiss() {
  if (modal.guard && !modal.guard()) return
  modal.guard = null
  closeSheet()
}
$('#shade').addEventListener('click', (e) => {
  if (e.target === $('#shade') || e.target.closest('[data-act="close"]')) dismiss()
})
document.addEventListener('keydown', (e) => {
  if ($('#shade').hidden) return
  if (e.key === 'Escape') {
    dismiss()
    return
  }
  if (e.key !== 'Tab') return
  const list = $$('#sheet :is(button,input,textarea,select,a[href]):not([disabled])').filter(
    (b) => b.offsetWidth
  )
  if (!list.length) return
  if (e.shiftKey && (document.activeElement === list[0] || document.activeElement === $('#sheet'))) {
    e.preventDefault()
    list[list.length - 1].focus()
  } else if (!e.shiftKey && document.activeElement === list[list.length - 1]) {
    e.preventDefault()
    list[0].focus()
  }
})
async function copy(value) {
  try {
    await navigator.clipboard.writeText(value)
    toast('已复制')
  } catch {
    const el = document.createElement('textarea')
    el.value = value
    $('#shade').hidden ? document.body.append(el) : $('#sheet').append(el)
    el.select()
    const done = document.execCommand('copy')
    el.remove()
    if (done) toast('已复制')
    else window.prompt('请长按复制', value)
  }
}
function errorPage(message) {
  return `<section class="empty"><span class="logo"></span><p>${esc(message)}</p><button class="button" data-act="retry">重新加载</button></section>`
}
function noteError(error) {
  toast(error.message || '操作未完成，请重试')
}
function button(label, act, cls = 'button', attrs = '') {
  return `<button class="${cls}" type="button" data-act="${act}" ${attrs}>${label}</button>`
}
function tagsOf(p, shop) {
  return shop.tags
    .filter((t) => t.visible && (p.tags || []).includes(t.id))
    .map(chip)
    .join('')
}
function activeModes(d) {
  return d.modes.map((v, i) => (v ? i : -1)).filter((i) => i >= 0)
}
function offlineCatalog() {
  const draft = storage.read('catalog', null)
  if (draft) return draft
  const data = JSON.parse(JSON.stringify(window.demoCatalog))
  data.ordering = true
  data.showHours = true
  data.deliveryFee = 0
  data.address = '社区一层 · 演示地址'
  data.wechat = '仅为演示'
  for (const p of data.products) {
    p.visible = true
    if (p.samplePrice) p.price = p.samplePrice
  }
  return { data, revision: 0 }
}
function tickets() {
  return storage.read('orders', [])
}
function ticketInfo(o, r, manage = false) {
  const ask = o.kind === 'ask'
  return `<div class="block">
  <div class="flex apart"><b>${esc(ask ? o.interest : r.modes[o.mode])}</b><span class="chip green">${r.status(o)}</span></div>
  ${ask ? '' : o.items.map((p) => `<div class="orderrow flex">${art(p)}<div class="grow"><b>${esc(p.name)}</b><small>${esc(p.option)} × ${p.qty}</small></div><span>${r.currency(p.cents)}</span></div>`).join('')}
  ${!ask && o.mode === 2 ? `<div class="flex apart"><span>配送费</span><span>${r.currency(o.fee)}</span></div>` : ''}
  ${ask ? '' : `<div class="flex apart total"><span>线下结算</span><strong>${r.total(o)}</strong></div>`}
  </div><div class="block facts">
  <p>单号 <b>#${esc(o.id.slice(-8).toUpperCase())}</b></p>
  <p>提交时间　${r.format(o.created)}</p>
  ${ask ? '' : `<p>${o.mode === 2 ? '期望送达' : '取餐时间'}　${esc(o.time)}</p>`}
  ${o.table ? `<p>桌号　${esc(o.table)}</p>` : ''}
  <p>${esc(o.name || '联系电话')}　${manage ? `<a class="phone" href="tel:${esc(o.phone)}">${esc(o.phone)}</a>` : esc(o.phone)}</p>
  ${o.address ? `<p>配送地址　${esc(o.address)}</p>` : ''}
  ${o.note ? `<p>备注　${esc(o.note)}</p>` : ''}
 </div>`
}
