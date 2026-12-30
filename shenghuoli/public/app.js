'use strict'
;(() => {
  if (location.hostname.endsWith('.github.io') && !isGallery && !offline) {
    location.replace('../')
    return
  }
  const s = {
    shop: null,
    rev: -1,
    route: 'home',
    mode: storage.read('mode', 0),
    bag: storage.read('bag', []),
    likes: storage.read('likes', []),
    addresses: storage.read('addresses', []),
    history: false,
    filter: 'all',
    cat: 'all',
    tag: '',
    search: '',
    draft: {},
    ask: {},
    orders: [],
    orderId: '',
    lastRoute: 'home',
    editing: false
  }
  let r,
    working = false
  const current = () => r.quote(s.bag, s.mode)
  const modeText = ['店里坐坐，慢慢享用', '提前选好，到店带走', '邻里好物，送到家门']
  const modeTitle = ['到店享用', '到店自提', '社区配送']
  const navItems = () => [
    ['home', '首页'],
    ['menu', isGallery || !s.shop.ordering ? '菜单' : '点单'],
    ...(!isGallery && s.shop.showOrderTab !== false ? [['orders', '订单']] : []),
    ...(s.shop.showMineTab !== false ? [['mine', '我的']] : [])
  ]
  const sprig = `<svg class="sprig" viewBox="0 0 34 30" aria-hidden="true"><path d="M4 26C6 10 21 13 29 2c4 18-7 24-18 20" fill="#8fae5b"/><path d="M3 28Q13 19 23 13M5 20Q-1 15 2 7Q12 8 10 16" stroke="#446a36" stroke-width="2" fill="#afc976" stroke-linecap="round"/></svg>`
  const userToken = () => {
    let key = storage.read('visitor', '')
    if (!key) key = unique(32)
    if (!storage.set('visitor', key)) throw Error('请允许浏览器保存订单标识后再试')
    return key
  }
  function apply(data, rev) {
    s.shop = data
    s.rev = rev
    r = rulesFor(data, offline)
    if (!Number.isInteger(s.mode) || !s.shop.modes[s.mode]) s.mode = activeModes(s.shop)[0]
    if (!Array.isArray(s.bag)) s.bag = []
    if (!Array.isArray(s.likes)) s.likes = []
    if (!Array.isArray(s.addresses)) s.addresses = []
    if (isGallery) s.bag = []
    if (s.cat !== 'food' && !data.categories.some((c) => c.id === s.cat)) s.cat = 'all'
    if (!data.tags.some((t) => t.id === s.tag)) s.tag = ''
    s.likes = s.likes.filter((id) => r.find(id))
    const keep = s.bag.filter((l) => {
      if (!l || !Number.isInteger(l.qty) || l.qty < 1 || l.qty > 99) return false
      const p = r.find(l.id)
      return p && !p.ask && (p.options || []).concat(p.options?.length ? [] : ['']).includes(l.option)
    })
    try {
      r.quote(keep, s.mode)
    } catch {
      keep.length = 0
    }
    if (keep.length < s.bag.length) {
      toast('部分商品或规格已下架，已移出购物袋')
      s.bag = keep
      storage.set('bag', keep)
    }
  }
  function galleryStatus(connected) {
    const banner = $('#gallery-status')
    if (!banner || !isGallery) return
    banner.hidden = connected
    const caption = banner.querySelector('span')
    if (caption && !connected) caption.textContent = '展示菜单 · 供应及价格请向门店确认'
  }
  async function sync(first = false) {
    if (sync.busy || working) return
    sync.busy = true
    try {
      const result = offline ? offlineCatalog() : await call('/api/catalog?since=' + s.rev)
      if (result.data && result.revision !== s.rev) {
        const data = offline ? storefront(result.data) : result.data
        if (
          !first &&
          (!$('#shade').hidden ||
            document.activeElement?.matches('input,textarea,select') ||
            s.route === 'checkout')
        ) {
          if (!s.changed) {
            toast('菜单已更新，下单前请刷新确认')
            s.changed = true
          }
          return
        }
        apply(data, result.revision)
        s.changed = false
        if (!first) render()
      }
      if (result.revision === s.rev) galleryStatus(true)
    } catch (e) {
      galleryStatus(false)
      if (first) throw e
    } finally {
      sync.busy = false
    }
  }
  function head() {
    const nav = navItems()
      .map(
        ([key, title]) =>
          `<button type="button" data-go="${key}" class="${key === s.route ? 'active' : ''}" ${key === s.route ? 'aria-current="page"' : ''}>${icon(key, 23)}<span>${title}</span></button>`
      )
      .join('')
    const q = current()
    $('#top').innerHTML = `<div class="top-inner shell flex apart">
   <a class="brand" href="#home" data-go="home" aria-label="生活里首页">${logo()}</a>
   <nav class="desktop-nav flex" aria-label="主菜单">${nav}</nav>
   <div class="flex top-tools">
    <button type="button" class="location flex" data-go="shop">${icon('pin', 18)}<span>${esc(s.shop.branch)}</span><i class="caret"></i></button>
    ${isGallery ? button(icon('heart', 21), 'likes', 'icon-btn bag', 'aria-label="我的收藏"') : button(icon('bag', 23) + (q.count ? `<b>${q.count}</b>` : ''), 'bag', 'icon-btn bag', 'aria-label="打开购物袋"')}
   </div></div>`
    $('#tabs').innerHTML = nav
    $('#tabs').hidden = ['checkout', 'detail'].includes(s.route)
    renderBar()
  }
  function renderBar() {
    const q = current()
    const show = !isGallery && q.count > 0 && ['menu', 'favorites'].includes(s.route)
    $('#cartbar').innerHTML = show
      ? `<div class="float-cart flex apart">
  <button class="flex grow" data-act="bag"><span class="bag-count">${icon('bag', 22)}<b>${q.count}</b></span>
   <span class="cart-total"><strong>${q.pending ? (q.known ? '已标价 ' + r.currency(q.known) : '门店确认') : r.currency(q.known)}</strong>
   <small>${modeTitle[s.mode]}${q.pending && q.known ? ' · 另有待确认项' : ''}</small></span></button>
   ${button(s.shop.ordering ? '去下单' : '查看清单', 'checkout', 'button light')}</div>`
      : ''
    $('#page').classList.toggle('with-cart', !!show)
  }
  function heart(p) {
    const on = s.likes.includes(p.id)
    return button(
      icon(on ? 'heartFill' : 'heart', 19),
      'like',
      'icon-btn like ' + (on ? 'liked' : ''),
      `data-id="${p.id}" aria-label="${on ? '取消收藏' : '收藏'}${esc(p.name)}" aria-pressed="${on}"`
    )
  }
  function sign(post) {
    return `<div class="section-title flex apart"><h2>${post}${sprig}</h2>`
  }
  function hero() {
    const d = s.shop
    return `<div class="hero">
   <div class="hero-text">
    <h1><span class="${d.headline.length > 6 ? 'long' : ''}">${esc(d.headline)}</span><span class="accent ${d.subhead.length > 6 ? 'long' : ''}">${esc(d.subhead)}<svg viewBox="0 0 205 14" preserveAspectRatio="none" aria-hidden="true"><path d="M3 11Q100 -3 200 6Q185 7 157 11" stroke="#e9aa36" stroke-width="5" fill="none" stroke-linecap="round"/></svg></span></h1>
    <p>${esc(d.tagline)}</p>
    <button type="button" class="button" data-go="menu">${icon('menu', 18)}${isGallery || !d.ordering ? '看看菜单' : '现在点单'}</button>
   </div>
 </div>`
  }
  function cards() {
    const ids = activeModes(s.shop)
    return `<div class="modes" style="--modes:${ids.length}">${ids.map((i) => `<button class="mode-tile tile-${i}" type="button" data-act="mode" data-index="${i}">${picture(i)}<span><strong>${modeTitle[i]}</strong><small>${modeText[i]}</small></span></button>`).join('')}</div>`
  }
  function home() {
    const d = s.shop,
      picks = r.products.filter((p) => p.featured).slice(0, 4)
    return `<div class="home shell">
  ${hero()}${cards()}
  ${
    d.showSections && d.sections.length
      ? `<section class="chapter">
    ${sign('店里有什么？')}<button class="more-link" data-go="menu">全部菜单</button></div>
    <div class="stories">${d.sections
      .map(
        (v, i) => `<article class="story">
      <button class="story-img" data-act="shelf" data-id="${v.id}" aria-label="查看${esc(v.name)}">${art(v)}</button>
      <div class="story-copy"><h3>${esc(v.name)}</h3><p>${esc(v.description)}</p>
      <button class="story-link" data-act="shelf" data-id="${v.id}">${v.id === 'atomy' ? '看看居家好物' : v.id === 'snack' ? '看看小吃和饮品' : '看看牛奶美食'}</button></div>
     </article>`
      )
      .join('')}</div>
   </section>`
      : ''
  }
   ${d.showFeatured && picks.length ? `<section class="chapter">${sign('今日推荐')}<button class="more-link" data-go="menu">逛逛菜单</button></div><div class="picks">${picks.map((p) => product(p, true)).join('')}</div></section>` : ''}
   <footer><a href="#shop" data-go="shop" class="flex">${icon('store')} 生活里 · ${esc(d.branch)}</a>
    <span>${esc(d.tagline)}</span>${d.showHours ? `<span>营业时间　${hours()}</span>` : ''}
    <small>图片为示意，商品以门店当天供应为准</small>${offline ? '<small>本机演示 · 价格与图片仅为样例</small>' : ''}</footer>
 </div>`
  }
  function hours() {
    return r.pad(s.shop.open) + ':00 – ' + r.pad(s.shop.close) + ':00'
  }
  function choice() {
    return `<div class="switch flex">${activeModes(s.shop)
      .map((i) =>
        button(
          modeTitle[i],
          'setmode',
          s.mode === i ? 'active' : '',
          `data-index="${i}" aria-pressed="${s.mode === i}"`
        )
      )
      .join('')}</div>`
  }
  function stepper(key, n, action = 'adjust') {
    return `<div class="stepper flex">
 ${button(icon('minus', 16), action, 'minus', `data-delta="-1" data-index="${key}" aria-label="减少一件"`)}
 <b>${n}</b>${button(icon('plus', 17), action, 'add', `data-delta="1" data-index="${key}" aria-label="增加一件"`)}</div>`
  }
  function price(p) {
    return p.ask ? '到店了解' : p.price == null ? '门店确认' : r.currency(Math.round(p.price * 100))
  }
  function product(p, small = false) {
    const index = s.bag.findIndex((a) => a.id === p.id)
    const attr = `data-id="${p.id}"`
    let action = ''
    if (!isGallery) {
      if (p.sold) action = '<small>已售罄</small>'
      else if (p.ask) action = button('咨询', 'ask', 'tiny', attr)
      else if (!small && !p.options?.length && index >= 0) action = stepper(index, s.bag[index].qty)
      else if (!small && p.options?.length) action = button('选规格', 'product', 'tiny', attr)
      else
        action = button(
          icon('plus', 18),
          p.options?.length ? 'product' : 'quick',
          'add',
          attr + ` aria-label="选择${esc(p.name)}"`
        )
    }
    return `<article class="product ${small ? 'pick' : ''} ${p.sold ? 'sold' : ''}">
  <button type="button" class="product-img" data-act="product" ${attr} aria-label="查看${esc(p.name)}">${art(p)}${p.sold ? '<span>今日售罄</span>' : ''}</button>
  <div class="product-info">
    <div class="flex apart"><button class="product-title" data-act="product" ${attr}>${esc(p.name)}</button>${heart(p)}</div>
    ${small ? '' : `<p>${esc(p.desc)}</p><div class="chips">${tagsOf(p, s.shop)}</div>`}
    <div class="flex apart price-row"><b class="price ${p.ask || p.price == null ? 'pending' : ''}">${price(p)}</b>${action}</div>
  </div></article>`
  }
  function menu() {
    const cats = [
      { id: 'all', name: '全部' },
      ...(s.cat === 'food' ? [{ id: 'food', name: '小吃与饮品' }] : []),
      ...s.shop.categories
    ]
    const tags = s.shop.tags.filter((t) => r.products.some((p) => p.tags.includes(t.id)))
    return `<div class="shell menu-page">
   <div class="menu-heading flex apart"><h1>店里菜单</h1>${choice()}</div>
   <div class="search-row flex">
    <label class="search flex grow">${icon('search', 19)}<input type="search" id="search" value="${esc(s.search)}" placeholder="搜商品、口味或标签" aria-label="搜索菜单"></label>
    <button type="button" class="icon-btn fav-link" data-go="favorites" aria-label="我的收藏">${icon('heart')}</button>
   </div>
   <div class="category-row scroll-x" aria-label="商品分类">${cats.map((c) => button(esc(c.name), 'cat', s.cat === c.id ? 'active' : '', `data-id="${c.id}" aria-pressed="${s.cat === c.id}"`)).join('')}</div>
   ${tags.length ? `<div class="tags scroll-x flex">${tags.map((t) => button('# ' + esc(t.name), 'tag', s.tag === t.id ? 'selected' : '', `data-id="${t.id}" aria-pressed="${s.tag === t.id}"`)).join('')}</div>` : ''}
   <div id="results">${results()}</div>
   <div class="disclaimer">图片仅供参考，口味、规格和价格以门店确认为准。${isGallery ? '' : s.shop.ordering ? '提交后线下结算。' : '可将购物袋整理成清单，交给店主确认。'}</div>
  </div>`
  }
  function results() {
    const key = s.search.trim().toLowerCase()
    const list = r.products.filter(
      (p) =>
        (s.cat === 'all' ||
          s.cat === p.group ||
          (s.cat === 'food' && ['snack', 'drink'].includes(p.group))) &&
        (!s.tag || p.tags.includes(s.tag)) &&
        [
          p.name,
          p.desc,
          ...(p.options || []),
          s.shop.categories.find((c) => c.id === p.group)?.name,
          ...s.shop.tags.filter((t) => p.tags.includes(t.id)).map((t) => t.name)
        ]
          .join(' ')
          .toLowerCase()
          .includes(key)
    )
    const sec = s.shop.sections.find(
      (a) => a.id === s.cat || (a.id === 'snack' && ['drink', 'food'].includes(s.cat))
    )
    const intro = sec ? `<div class="category-blurb">${esc(sec.description)}</div>` : ''
    if (!list.length)
      return (
        intro +
        empty('还没有匹配的商品', '换个关键词或看看其他分类。', button('查看全部', 'resetFilter'))
      )
    return intro + `<div class="grid-products">${list.map((p) => product(p)).join('')}</div>`
  }
  function empty(title, desc, act = '') {
    return `<div class="empty">${picture(1)}<h2>${esc(title)}</h2><p>${esc(desc)}</p>${act}</div>`
  }
  function menuBtn() {
    return '<button class="button" data-go="menu">逛逛菜单</button>'
  }
  function productSheet(id) {
    const p = r.find(id)
    if (!p) return
    s.pick = { id, option: p.options?.[0] || '', qty: 1 }
    modal(
      '商品详情',
      `<div class="product-sheet">
   <div class="flex intro">${art(p)}<div class="grow"><div class="flex apart"><h3>${esc(p.name)}</h3>${heart(p)}</div>
    <div class="chips">${tagsOf(p, s.shop)}</div><p>${esc(p.desc)}</p><b class="price">${price(p)}</b>${p.ask || p.price == null ? '' : `<small> / ${esc(p.unit)}</small>`}
    </div></div>
   ${p.options?.length ? `<div class="options flex">${p.options.map((x, i) => button(esc(x), 'spec', i === 0 ? 'active' : '', `data-index="${i}"`)).join('')}</div>` : ''}
   ${isGallery || p.ask || p.sold ? '' : `<div class="flex apart qty">数量${stepper(0, 1, 'quantity')}</div>`}
   <div class="muted hint">图片仅供参考，商品与价格以门店确认为准。</div>
   ${p.sold ? '<div class="notice">今日已售罄</div>' : isGallery ? '<button class="button full" data-go="shop">了解门店</button>' : p.ask ? button('咨询店主', 'ask', 'button full', `data-id="${p.id}"`) : button('加入购物袋', 'addPick', 'button full')}
  </div>`
    )
  }
  function bagSheet() {
    const q = current()
    if (!q.count) {
      modal('购物袋', empty('购物袋还是空的', '看看店里新鲜做了什么。', menuBtn()))
      return
    }
    modal(
      '购物袋',
      `<div class="bag-body">${choice()}<div class="flex apart bag-title"><b>已选 ${q.count} 件</b>${button('清空', 'emptyBag', 'subtle')}</div>
 ${q.items.map((p, i) => `<div class="orderrow flex">${art(p)}<div class="grow"><b>${esc(p.name)}</b><small>${esc(p.option)} ${r.find(p.id).sold ? '已售罄' : r.currency(p.cents)}</small></div>${stepper(i, p.qty)}</div>`).join('')}
 ${amount(q)}${button(s.shop.ordering ? '确认选择' : '整理选购清单', 'checkout', 'button full')}</div>`
    )
  }
  function amount(q) {
    return `${q.mode === 2 ? `<div class="flex apart cargo">社区配送费<span>${q.fee === 0 ? '免配送费' : r.currency(q.fee)}</span></div>` : ''}<div class="flex apart total"><span>共 ${q.count} 件</span><strong>${r.total(q)}</strong></div>`
  }
  function field(k, label, placeholder, value = '', attrs = '') {
    return `<label class="field"><span>${label}</span><input name="${k}" value="${esc(value)}" placeholder="${esc(placeholder)}" ${attrs}></label>`
  }
  function contacts(partial = false) {
    return `<div class="contact-tools">
 ${s.shop.phone ? `<a href="tel:${esc(s.shop.phone)}" class="button outline">${icon('phone', 18)} 拨打门店电话</a>` : ''}
 ${s.shop.wechat ? button(icon('chat') + ' 复制微信号', 'wechat', 'button outline') : ''}
 ${!partial && !s.shop.wechat && !s.shop.phone ? '<p class="muted">可到店看实物，向店主出示选购清单。</p>' : ''}</div>`
  }
  function privacy() {
    return `<label class="agree"><input type="checkbox" name="consent" required><span>我同意门店为联系和交付处理本次提交的信息</span></label><details><summary>信息使用说明</summary><p>仅在提交时发送称呼、手机、所选内容和备注。配送需要详细地址，咨询只需联系电话和咨询内容。门店授权人员可查看处理，查询或删除请联系门店。此浏览器保存查询凭据、收藏及主动保存的地址，请勿在共用设备上使用。</p></details>`
  }
  function summary() {
    const q = current()
    return [
      '生活里 · ' + modeTitle[q.mode],
      ...q.items.map((p) => p.name + (p.option ? '（' + p.option + '）' : '') + ' × ' + p.qty),
      r.total(q),
      '请帮我确认供应和费用，谢谢。'
    ].join('\n')
  }
  function checkout() {
    const q = current(),
      d = s.draft,
      open = s.shop.ordering
    if (!q.count) return empty('还没有选择商品', '选好喜欢的商品再来。', menuBtn())
    const slots = r.slots()
    const unavailable = q.items.some((p) => r.find(p.id).sold)
    return `<div class="shell narrow"><div class="flex apart heading"><h1>${open ? '确认订单' : '选购清单'}</h1>${button('修改清单', 'bag', 'text-btn')}</div>
 ${offline ? '<div class="notice">本机演示，请使用测试资料。提交不会发给门店。</div>' : ''}
 ${!open ? '<div class="notice">门店暂未开启在线接单。可复制清单发给店主，或到店出示。</div>' : ''}
 <form id="checkout-form">
 <div class="block"><div class="flex apart"><h2>${modeTitle[q.mode]}</h2>${open && s.addresses.length ? button('常用地址', 'chooseAddress', 'text-btn') : ''}</div>
 <p class="muted">${q.mode === 2 ? '配送范围 · ' + esc(s.shop.area) : esc(s.shop.address || '生活里 · ' + s.shop.branch)}</p>
 ${
   open
     ? `${field('name', '联系人', '怎么称呼您', d.name, 'autocomplete="name" required maxlength="24"')}
 ${field('phone', '手机号', '11 位手机号码', d.phone, 'inputmode="tel" type="tel" autocomplete="tel" required maxlength="20"')}
 ${q.mode === 2 ? field('address', '配送地址', '小区、楼栋、门牌号', d.address, 'required maxlength="120" autocomplete="street-address"') : ''}
 ${q.mode === 0 ? field('table', '桌号', '选填，到店可告知店员', d.table, 'maxlength="12"') : ''}
 <label class="field"><span>${q.mode === 2 ? '期望送达' : '取餐时间'}</span><select name="time">${slots.map((t) => `<option value="${t}" ${t === d.time ? 'selected' : ''}>${r.slotLabel(t)}</option>`).join('')}</select></label>
 ${field('note', '备注', '口味、偏好等（选填）', d.note, 'maxlength="180"')}`
     : ''
 }
 </div>
 <div class="block">
 ${q.items.map((p) => `<div class="orderrow flex">${art(p)}<div class="grow"><b>${esc(p.name)}</b><small>${esc(p.option)} × ${p.qty}</small></div>${r.find(p.id).sold ? '已售罄' : r.currency(p.cents)}</div>`).join('')}
 ${amount(q)}</div>
 ${unavailable ? '<div class="notice">清单中有售罄商品，请移除后再继续。</div>' : ''}
 ${open ? `${privacy()}<p class="muted">提交后由店员确认，费用线下结算。</p><button class="button full" type="submit" ${unavailable ? 'disabled' : ''}>${offline ? '提交演示订单' : '提交订单'}</button>` : button('复制选购清单', 'copyList', 'button full') + contacts()}
 </form>
 <button class="quiet full" type="button" data-go="menu">继续挑选</button></div>`
  }

  function shopPage() {
    const d = s.shop
    return `<div class="shell narrow"><div class="shop-image" role="img" aria-label="生活里社区店招牌"></div>
 <div class="block"><h1>生活里 · ${esc(d.branch)}</h1>
  <p class="muted">${esc(d.tagline)}</p>
  ${d.showHours ? `<div class="info-line">${icon('clock')}营业时间　${hours()}</div>` : ''}
  ${d.address ? `<div class="info-line">${icon('pin')}<span class="grow">${esc(d.address)}</span>${button('复制', 'copyAddress', 'text-btn')}</div>` : ''}
  ${d.modes[2] ? `<div class="info-line">${icon('store')}配送范围　${esc(d.area)}</div>` : ''}
  ${d.phone ? `<div class="info-line">${icon('phone')}<a href="tel:${esc(d.phone)}">${esc(d.phone)}</a></div>` : ''}
  ${d.wechat ? `<div class="info-line">${icon('chat')}微信号　${esc(d.wechat)} ${button('复制', 'wechat', 'text-btn')}</div>` : ''}
 </div>
 <div class="block">${d.sections.length ? '<h2>店里有什么？</h2>' : ''}${d.sections.map((sec) => `<h3>${esc(sec.name)}</h3><p>${esc(sec.description)}</p>`).join('')}
 <div class="contact-tools">${menuBtn()}<button class="button outline" data-go="mine">个人中心</button></div></div></div>`
  }
  function mine() {
    const links = [
      ['heart', '我的收藏', 'favorites'],
      ...(!isGallery
        ? [
            ['orders', '我的订单与咨询', 'orders'],
            ['pin', '常用地址', 'addresses']
          ]
        : []),
      ['store', '门店信息', 'shop']
    ]
    return `<div class="shell narrow"><div class="member">
  <span class="brand-avatar">${logo()}</span><h1>我的生活里</h1><p>${esc(s.shop.tagline)}</p>
 </div>
 <div class="block member-stats flex apart">
   <button data-go="favorites"><strong>${s.likes.length}</strong>收藏</button>
   ${isGallery ? menuBtn() : `<button data-act="bag"><strong>${current().count}</strong>购物袋</button><button data-go="addresses"><strong>${s.addresses.length}</strong>常用地址</button>`}
 </div><div class="block tools">
 ${links.map(([key, label, page]) => `<button data-go="${page}">${icon(key)}${label}</button>`).join('')}
 <button data-act="reset">${icon('trash')}${isGallery ? '清除本机收藏' : '清除本机偏好和地址'}</button>
 </div>
 <p class="disclaimer">${isGallery ? '收藏只保存在当前浏览器中。' : '收藏、地址和购物袋仅记录在当前浏览器中。订单请用下单时的浏览器查看。'}</p>
 ${offline ? '<div class="notice">本机演示 · 提交仅保存在此浏览器</div><button class="button full" data-act="demoDesk">模拟店员接单</button>' : ''}
 </div>`
  }
  function addressList(choose = false) {
    return `<div class="addr-list">${!s.addresses.length ? '<div class="muted">尚未保存地址</div>' : ''}
 ${s.addresses
   .map(
     (a, i) => `<div class="block">
  <button data-act="${choose ? 'useAddress' : 'editAddress'}" data-index="${i}" class="addr-head">
  <b>${esc(a.name)}　${esc(a.phone)}</b> ${i === 0 ? '<span class="chip green">默认</span>' : ''}<p>${esc(a.address)}</p></button>
  <div class="flex addr-actions">${
    choose
      ? button('使用此地址', 'useAddress', 'text-btn', `data-index="${i}"`)
      : `${i ? button('设为默认', 'firstAddress', 'text-btn', `data-index="${i}"`) : ''}
  ${button('编辑', 'editAddress', 'text-btn', `data-index="${i}"`)}${button('删除', 'removeAddress', 'subtle', `data-index="${i}"`)}`
  }</div>
 </div>`
   )
   .join('')}
 ${button('新增地址', 'editAddress', 'button full', 'data-index="-1"')}</div>`
  }
  function addressForm(i) {
    const a = s.addresses[i] || {}
    modal(
      i < 0 ? '新增地址' : '编辑地址',
      `<form id="address-form" data-index="${i}">
  ${field('name', '联系人', '称呼', a.name, 'required maxlength="24"')}
  ${field('phone', '手机号', '11 位手机号', a.phone, 'type="tel" maxlength="20" required')}
  ${field('address', '地址', '小区、楼栋、门牌号', a.address, 'required maxlength="120"')}
  <p class="muted">仅保存在此浏览器，请勿在共用设备保存。</p>
  <button class="button full">保存地址</button></form>`
    )
  }
  function inquiry(p) {
    s.ask = { interest: p.name, id: unique() }
    modal(
      '咨询店主',
      `<div class="flex intro">${art(p)}<div><h3>${esc(p.name)}</h3><p>欢迎到店看实物，也可以联系店主了解。</p></div></div>
 ${contacts(true)}
 ${
   s.shop.ordering
     ? `<form id="ask-form">
  ${field('phone', '联系电话', '方便店主联系您', '', 'required maxlength="20" type="tel"')}
  <label class="field"><span>想了解</span><textarea name="note" rows="2" maxlength="180" placeholder="选填，想了解的商品、规格等"></textarea></label>
  ${privacy()}<button class="button full">${offline ? '提交演示咨询' : '请店主联系我'}</button></form>`
     : button('复制咨询内容', 'copyAsk', 'button full') +
       '<button data-go="shop" class="quiet full">查看门店信息</button>'
 }`
    )
  }
  function listView() {
    const past = s.history
    const items = s.orders.filter(
      (o) =>
        o.stage >= 3 === past &&
        (s.filter === 'all' || (s.filter === 'ask' ? o.kind === 'ask' : String(o.mode) === s.filter))
    )
    return `<div class="shell narrow"><div class="heading flex apart"><h1>${s.desk ? '模拟店员接单' : '我的订单'}</h1>${button(icon('refresh', 16) + ' 刷新', 'reloadOrders', 'text-btn')}</div>
  ${offline ? '<div class="notice">本机演示 · 不会发送到门店</div>' : ''}
  <div class="seg flex">${['当前订单', '历史订单'].map((v, i) => button(v, 'history', i === Number(past) ? 'active' : '', `data-index="${i}"`)).join('')}</div>
  <div class="scroll-x tags flex">${['全部', ...modeTitle, '咨询']
    .map((v, i) => {
      const id = ['all', '0', '1', '2', 'ask'][i]
      return button(v, 'filter', id === s.filter ? 'selected' : '', `data-id="${id}"`)
    })
    .join('')}</div>
  <div id="records">
   ${
     s.err
       ? errorPage(s.err)
       : items.length
         ? items
             .map(
               (o) => `<button class="block ticket" data-act="detail" data-id="${o.id}">
     <span class="flex apart"><b>${o.kind === 'ask' ? '好物咨询' : modeTitle[o.mode]} · #${o.id.slice(-8).toUpperCase()}</b><span class="chip green">${r.status(o)}</span></span>
     <span class="flex orderrow">${o.kind === 'ask' ? icon('chat', 24) : art(o.items[0])}<span class="grow">${esc(o.interest || o.items?.[0]?.name)}${o.count ? ' 等 ' + o.count + ' 件' : ''}<small>${r.format(o.created)}</small></span>
     ${o.kind === 'ask' ? '' : `<b>${o.pending ? '待确认' : r.currency(o.known)}</b>`}</span></button>`
             )
             .join('')
         : empty('暂无' + (past ? '历史' : '当前') + '订单', '去看看今天的手作和好物。', menuBtn())
   }
   ${s.more ? button('加载更多', 'moreOrders', 'quiet full') : ''}
  </div></div>`
  }
  async function loadOrders(append = false, silent = false) {
    const task = (s.seq || 0) + 1
    s.seq = task
    try {
      const prev = append ? s.orders : []
      let data
      if (offline) data = { items: tickets() }
      else if (!storage.read('visitor', '')) data = { items: [] }
      else
        data = await call(
          '/api/orders?offset=' + prev.length + '&view=' + (s.history ? 'past' : 'active'),
          { visitor: userToken() }
        )
      if (s.seq !== task || s.route !== 'orders') return
      s.err = ''
      s.orders = prev.concat(data.items.filter((x) => !prev.some((y) => y.id === x.id)))
      s.more = data.more
    } catch (e) {
      if (s.seq !== task || s.route !== 'orders') return
      if (!silent) s.err = e.message
    }
    render()
  }
  async function detail(id) {
    if (!id) return go('orders', true)
    try {
      const o = offline
        ? tickets().find((o) => o.id === id)
        : (await call('/api/orders?id=' + encodeURIComponent(id), { visitor: userToken() })).items[0]
      if (s.route !== 'detail' || s.orderId !== id) return
      if (!o) throw new Error('请使用原下单浏览器查看订单')
      s.order = o
      s.detailErr = ''
    } catch (e) {
      if (s.route !== 'detail' || s.orderId !== id) return
      s.detailErr = e.message
    }
    render()
  }
  function detailView() {
    if (s.detailErr) return errorPage(s.detailErr)
    const o = s.order
    if (!o) return '<div class="loader">正在获取订单…</div>'
    return `<div class="shell narrow">
   <div class="heading flex apart"><h1>${o.kind === 'ask' ? '咨询详情' : '订单详情'}</h1>${button(icon('refresh', 16) + ' 刷新', 'reloadOrders', 'text-btn')}</div>
   ${offline ? '<div class="notice">本机演示 · 订单仅在本机保存</div>' : ''}
   <div class="status-panel flex apart"><div><h2>${r.status(o)}</h2><p>${o.stage === 0 ? '已提交，请留意店主回复。' : o.stage === 4 ? '已取消。' : '更新时间　' + r.format(o.updated)}</p></div>${icon(o.stage === 0 ? 'clock' : 'orders', 37)}</div>
   ${ticketInfo(o, r, s.desk)}
   <div class="actions">
    ${o.stage === 0 || (s.desk && o.stage < 3) ? button(o.kind === 'ask' ? '取消咨询' : '取消订单', 'cancel', 'button outline') : ''}
    ${s.desk && o.stage < 3 ? button(r.action(o), 'next') : ''}
    ${!s.desk && o.stage >= 3 && o.kind !== 'ask' ? button('再来一单', 'repeat', 'button outline') : ''}
    ${button('返回列表', 'ordersBack')}</div>${contacts(true)}
 </div>`
  }
  function render() {
    const d = s.shop
    if (!d) return
    head()
    let view = ''
    switch (s.route) {
      case 'home':
        view = home()
        break
      case 'menu':
        view = menu()
        break
      case 'mine':
        view = mine()
        break
      case 'shop':
        view = shopPage()
        break
      case 'favorites':
        view = `<div class="shell"><h1 class="heading">我的收藏</h1>${s.likes.length ? `<div class="grid-products">${s.likes.map((id) => product(r.find(id))).join('')}</div>` : empty('还没有收藏', '在菜单里点爱心，留下喜欢的好物。', menuBtn())}</div>`
        break
      case 'addresses':
        view = `<div class="shell narrow"><h1 class="heading">常用地址</h1>${addressList()}</div>`
        break
      case 'checkout':
        view = checkout()
        break
      case 'orders':
        view = listView()
        break
      case 'detail':
        view = detailView()
        break
    }
    $('#content').innerHTML =
      (previewing ? '<div class="shell notice">草稿预览 · 仅供查看，尚未发布</div>' : '') + view
    document.title =
      s.route === 'home'
        ? '生活里 · ' + d.tagline
        : ($('#content h1')?.textContent || '社区店') + ' · 生活里'
  }
  function readRoute() {
    const [path, id] = location.hash.slice(1).split('/')
    const valid = [
      'home',
      'menu',
      'shop',
      'favorites',
      'mine',
      ...(isGallery ? [] : ['checkout', 'orders', 'detail', 'addresses'])
    ]
    s.route = valid.includes(path) ? path : 'home'
    if (s.route === 'detail') {
      s.orderId = id
      s.order = null
      s.detailErr = ''
    }
    if (s.route === 'checkout') {
      if (!s.draft.id) s.draft = { id: unique() }
      if (s.mode === 2 && !s.draft.address && s.addresses.length) Object.assign(s.draft, s.addresses[0])
    }
    closeSheet()
    render()
    window.scrollTo(0, 0)
    if (s.route === 'orders') loadOrders()
    if (s.route === 'detail') detail(id)
  }
  function go(target, replace = false) {
    if (target === 'menu' && s.route !== 'menu') {
      s.search = ''
      s.tag = ''
      s.cat = 'all'
    }
    if (target === 'orders' && !offline) s.desk = false
    if (location.hash !== '#' + target)
      history[replace ? 'replaceState' : 'pushState'](null, '', '#' + target)
    readRoute()
  }
  function updateBag(bag) {
    r.quote(bag, s.mode)
    s.bag = bag
    storage.set('bag', bag)
  }
  function add(id, option = '', qty = 1) {
    const p = r.find(id)
    if (!p || p.sold) throw Error('商品不可选')
    const lines = s.bag.map((x) => ({ ...x })),
      line = lines.find((x) => x.id === id && x.option === option)
    if (line) line.qty += qty
    else lines.push({ id, option, qty })
    updateBag(lines)
    closeSheet()
    render()
    toast('已加入购物袋')
  }
  function saveDraft() {
    const form = $('#checkout-form')
    if (form && s.shop.ordering) s.draft = { ...s.draft, ...Object.fromEntries(new FormData(form)) }
  }
  function persistAddresses() {
    storage.set('addresses', s.addresses)
  }
  async function submit(body) {
    const data = { ...body, revision: s.rev }
    const o = r.build(data)
    let id = body.id
    if (offline) {
      const list = tickets()
      if (!list.some((t) => t.id === id)) storage.set('orders', [{ ...o, id }, ...list])
    } else {
      try {
        const order = await call('/api/orders', { body: data, visitor: userToken() })
        id = order.id
      } catch (e) {
        if (e.status === 409) {
          const now = await call('/api/catalog')
          apply(now.data, now.revision)
          s.changed = false
          closeSheet()
          render()
        }
        throw e
      }
    }
    if (body.kind !== 'ask') {
      updateBag([])
      s.draft = {}
    }
    s.desk = false
    s.history = false
    s.filter = 'all'
    go('detail/' + id, true)
    toast(offline ? '演示已提交' : body.kind === 'ask' ? '咨询已提交' : '订单已提交')
  }
  async function transition(cancel) {
    const o = s.order
    const to = cancel ? 4 : o.kind === 'ask' && o.stage === 1 ? 3 : o.stage + 1
    if (!confirm(cancel ? '确认取消这条记录吗？' : '确认更新状态吗？')) return
    if (offline) {
      const list = tickets()
      storage.set(
        'orders',
        list.map((x) => (x.id === o.id ? r.advance(x, o.stage, to, s.desk) : x))
      )
    } else await call('/api/change', { visitor: userToken(), body: { id: o.id, from: o.stage, to } })
    await detail(o.id)
  }
  async function handleClick(b) {
    const act = b.dataset.act,
      id = b.dataset.id,
      i = Number(b.dataset.index),
      delta = Number(b.dataset.delta)
    if (act === 'close') return
    const wasBag = !!$('.bag-body')
    if (b.dataset.go) {
      s.desk = false
      if (b.dataset.go === 'orders') {
        s.history = false
        s.filter = 'all'
      }
      return go(b.dataset.go)
    }
    switch (act) {
      case 'mode':
        s.mode = i
        storage.set('mode', i)
        s.cat = 'all'
        s.search = ''
        s.tag = ''
        go('menu')
        break
      case 'setmode':
        saveDraft()
        s.mode = i
        storage.set('mode', i)
        render()
        if (wasBag) bagSheet()
        break
      case 'shelf':
        go('menu')
        s.cat =
          id === 'snack' && s.shop.categories.some((x) => x.id === 'drink')
            ? 'food'
            : s.shop.categories.some((x) => x.id === id)
              ? id
              : 'all'
        s.search = ''
        s.tag = ''
        render()
        break
      case 'cat':
        s.cat = id
        s.search = ''
        s.tag = ''
        render()
        $('.category-row .active')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
        break
      case 'tag':
        s.tag = s.tag === id ? '' : id
        render()
        $('.tags .selected')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
        break
      case 'resetFilter':
        s.cat = 'all'
        s.search = ''
        s.tag = ''
        render()
        break
      case 'spec':
        s.pick.option = r.find(s.pick.id).options[i]
        $$('.options button').forEach((el, j) => el.classList.toggle('active', j === i))
        break
      case 'likes':
        go('favorites')
        break
      case 'like':
        s.likes = s.likes.includes(id) ? s.likes.filter((x) => x !== id) : [id, ...s.likes]
        storage.set('likes', s.likes)
        render()
        if ($('.product-sheet')) $('.product-sheet .like').outerHTML = heart(r.find(id))
        toast(s.likes.includes(id) ? '已收藏' : '已取消收藏')
        break
      case 'product':
        productSheet(id)
        break
      case 'quantity':
        s.pick.qty = Math.max(1, Math.min(s.pick.qty + delta, 99))
        $('.qty b').textContent = s.pick.qty
        break
      case 'quick':
        add(id)
        break
      case 'addPick':
        add(s.pick.id, s.pick.option, s.pick.qty)
        break
      case 'bag':
        saveDraft()
        bagSheet()
        break
      case 'emptyBag':
        if (confirm('清空购物袋中的商品吗？')) {
          updateBag([])
          closeSheet()
          render()
        }
        break
      case 'adjust': {
        const lines = s.bag.map((x) => ({ ...x }))
        lines[i].qty += delta
        updateBag(lines.filter((x) => x.qty > 0))
        const scroll = $('#sheet').scrollTop
        render()
        if (wasBag) {
          if (s.bag.length) {
            bagSheet()
            $('#sheet').scrollTop = scroll
          } else closeSheet()
        }
        break
      }
      case 'checkout':
        if (s.changed) {
          const cur = await call('/api/catalog')
          apply(cur.data, cur.revision)
          s.changed = false
          toast('菜单有更新，请核对清单')
        }
        go('checkout')
        break
      case 'wechat':
        await copy(s.shop.wechat)
        break
      case 'copyAddress':
        await copy(s.shop.address)
        break
      case 'copyList':
        await copy(summary())
        break
      case 'ask':
        inquiry(r.find(id))
        break
      case 'copyAsk':
        await copy('你好，想了解一下生活里的「' + s.ask.interest + '」' + '，方便介绍一下吗？')
        break
      case 'chooseAddress':
        saveDraft()
        modal('选择常用地址', addressList(true))
        break
      case 'editAddress':
        addressForm(i)
        break
      case 'useAddress':
        Object.assign(s.draft, s.addresses[i])
        closeSheet()
        render()
        break
      case 'firstAddress':
        s.addresses.unshift(s.addresses.splice(i, 1)[0])
        persistAddresses()
        render()
        break
      case 'removeAddress':
        if (confirm('从本机删除这条地址？')) {
          s.addresses.splice(i, 1)
          persistAddresses()
          render()
        }
        break
      case 'reset':
        if (
          confirm(
            isGallery ? '清除当前浏览器的全部收藏？' : '清除收藏、地址和购物袋？已提交的记录不受影响。'
          )
        ) {
          s.likes = []
          s.addresses = []
          s.draft = {}
          updateBag([])
          storage.drop('likes')
          storage.drop('addresses')
          render()
          toast('已清除')
        }
        break
      case 'demoDesk':
        if (offline) {
          s.desk = true
          s.history = false
          s.filter = 'all'
          go('orders')
        }
        break
      case 'history':
        s.history = !!i
        s.filter = 'all'
        s.orders = []
        await loadOrders()
        break
      case 'filter':
        s.filter = id
        render()
        break
      case 'reloadOrders':
        if (s.route === 'detail') await detail(s.orderId)
        else await loadOrders()
        break
      case 'moreOrders':
        await loadOrders(true)
        break
      case 'detail':
        go('detail/' + id)
        break
      case 'ordersBack':
        s.history = s.order?.stage >= 3
        s.filter = 'all'
        go('orders', true)
        break
      case 'next':
      case 'cancel':
        await transition(act === 'cancel')
        break
      case 'repeat': {
        if (s.bag.length && !confirm('用原订单替换当前购物袋？价格按当前菜单计算。')) return
        const o = s.order
        if (o.items.some((a) => !r.find(a.id) || r.find(a.id).sold))
          throw Error('部分商品已下架或售罄，请重新选择')
        updateBag(o.items.map(({ id, qty, option }) => ({ id, qty, option })))
        if (s.shop.modes[o.mode]) {
          s.mode = o.mode
          storage.set('mode', s.mode)
        }
        go('menu')
        bagSheet()
        break
      }
      case 'retry':
        location.reload()
        break
    }
  }
  document.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-act],[data-go]')
    if (!b) return
    e.preventDefault()
    if (working) return
    try {
      await handleClick(b)
    } catch (err) {
      noteError(err)
    }
  })
  document.addEventListener('input', (e) => {
    if (e.target.id === 'search') {
      s.search = e.target.value
      $('#results').innerHTML = results()
    }
    if (e.target.form?.id === 'checkout-form') saveDraft()
  })
  document.addEventListener('submit', async (e) => {
    e.preventDefault()
    if (working) return
    const form = e.target,
      fields = Object.fromEntries(new FormData(form))
    working = true
    const btn = form.querySelector('button:not([type]),button[type="submit"]')
    if (btn) btn.disabled = true
    try {
      if (form.id === 'address-form') {
        const a = r.address(fields, true),
          i = Number(form.dataset.index)
        if (i < 0) s.addresses.unshift(a)
        else s.addresses[i] = a
        persistAddresses()
        if (s.route === 'checkout') Object.assign(s.draft, a)
        closeSheet()
        render()
        toast('地址已保存')
      } else if (form.id === 'checkout-form') {
        const q = current()
        saveDraft()
        await submit({
          ...fields,
          id: s.draft.id,
          mode: s.mode,
          lines: s.bag,
          kind: 'order',
          known: q.known,
          pending: q.pending,
          consent: !!fields.consent
        })
      } else if (form.id === 'ask-form') {
        await submit({ ...fields, ...s.ask, kind: 'ask', consent: !!fields.consent })
      }
    } catch (err) {
      noteError(err)
    } finally {
      working = false
      if (btn) btn.disabled = false
    }
  })
  window.addEventListener('popstate', () => {
    if (s.shop) readRoute()
  })
  function poll() {
    if (document.hidden || working || !s.shop || !$('#shade').hidden) return
    if (s.route === 'orders' && s.orders.length <= 50) loadOrders(false, true)
    else if (s.route === 'detail') detail(s.orderId)
    else sync()
  }
  async function boot() {
    try {
      if (previewing) {
        const preview = JSON.parse(sessionStorage.getItem('life.preview') || 'null')
        if (!preview) throw Error('预览已失效，请从管理后台重新打开')
        apply(preview, 0)
        readRoute()
        return
      }
      const firstMenu = isGallery && $('#gallery-catalog')
      if (firstMenu) {
        // 不等待跨域请求。展示版先读内嵌菜单，能联系门店时再更新。
        apply(JSON.parse(firstMenu.textContent), 0)
        readRoute()
        sync()
      } else {
        await sync(true)
        readRoute()
      }
      if (!offline) setInterval(poll, 30000)
      document.addEventListener('visibilitychange', poll)
    } catch (e) {
      $('#content').innerHTML = isGallery && $('#backup') ? $('#backup').innerHTML : errorPage(e.message)
    }
  }
  boot()
})()
