'use strict'
;(() => {
  // GitHub Pages 只提供入口，任何情况下都不在这里接收口令。
  if (location.hostname.endsWith('.github.io') && !offline) {
    location.replace('../admin/')
    return
  }
  const panels = [
    ['products', 'menu', '商品菜单'],
    ['categories', 'list', '菜单分类'],
    ['tags', 'tag', '商品标签'],
    ['sections', 'home', '首页展示'],
    ['orders', 'orders', '订单与咨询'],
    ['shop', 'settings', '门店设置'],
    ['share', 'qr', '分享门店']
  ]
  const names = { products: '商品', categories: '分类', tags: '标签', sections: '栏目' }
  const tones = { green: '青叶绿', gold: '麦穗黄', rose: '蜜桃粉', blue: '晴空蓝' }
  const images = [
    ['m0', '酸奶'],
    ['s0', '奶粉'],
    ['s1', '奶棒'],
    ['m1', '草莓'],
    ['m2', '燕麦'],
    ['m3', '蛋挞'],
    ['m4', '芝士'],
    ['m5', '大福'],
    ['m6', '柠檬茶'],
    ['m7', '拿铁'],
    ['s2', '点心'],
    ['s3', '居家'],
    ['m8', '坚果']
  ]
  const remote = offline
    ? 'index.html'
    : new URL('/', location.origin === 'null' ? location.href : location.origin).href
  let key = '',
    saved = null,
    data = null,
    rev = 0,
    page = 'products',
    dirty = false,
    query = '',
    filter = '',
    visibility = '',
    busy = false
  let orders = [],
    orderKind = 'active',
    more = false,
    currentOrder = null,
    editing = null
  const adminCall = (url, body, binary = false) => call('/api/manage/' + url, { key, body, binary })
  const catName = (id) => data.categories.find((c) => c.id === id)?.name || '未分类'
  const onPage = () => panels.find((p) => p[0] === page)[2]
  function gate(msg = '') {
    key = ''
    data = null
    saved = null
    orders = []
    dirty = false
    currentOrder = null
    editing = null
    closeSheet()
    $('#content').innerHTML = `<div class="login-view"><div class="login">
   <div class="login-art"><span class="brand-avatar">${logo()}</span></div>
   <form id="login-form" method="post" action="/admin">
    <div class="flex apart"><h1>店铺管理</h1>${icon('lock', 21)}</div>
    <p class="muted">${offline ? '仅供本机试用，修改不会发布至线上。' : '仅限生活里店主及授权管理员使用。'}</p>
    ${
      offline
        ? ''
        : `<label for="access">管理口令</label><div class="input-wrap flex"><input id="access" type="password" name="access" autocomplete="current-password" placeholder="请输入管理口令" maxlength="100" required>
    ${button(icon('eye'), 'reveal', 'icon-btn', 'aria-label="显示或隐藏口令"')}</div>`
    }
    <p id="login-error" role="alert">${esc(msg)}</p>
    <button type="submit" class="button full">${offline ? '进入演示后台' : '进入管理后台'}</button>
    <a class="quiet full" href="${esc(remote)}">返回顾客网站</a>
   </form></div></div>`
  }
  function accept(res) {
    data = res.data
    rev = res.revision
    saved = JSON.stringify(data)
    dirty = false
  }
  function showDirty() {
    dirty = JSON.stringify(data) !== saved
    if ($('#publish')) $('#publish').disabled = !dirty || busy
    if ($('#saved'))
      $('#saved').textContent = dirty
        ? '有未发布的修改'
        : rev
          ? '已发布 · 第 ' + rev + ' 版'
          : '初始版本'
    if ($('#saved')) $('#saved').classList.toggle('changed', dirty)
    if ($('#reset')) $('#reset').hidden = !dirty
  }
  function warning() {
    if (busy) return false
    return !dirty || confirm('有未发布的修改。确定放弃并重新读取吗？')
  }
  function label(caption, control, full = false) {
    return `<label class="control ${full ? 'span-2' : ''}"><span>${esc(caption)}</span>${control}</label>`
  }
  function input(k, caption, v, attrs = '', full = false) {
    return label(caption, `<input name="${k}" value="${esc(v)}" ${attrs}>`, full)
  }
  function select(k, list, v) {
    return `<select name="${k}">${list.map(([id, t]) => `<option value="${esc(id)}" ${String(v) === String(id) ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>`
  }
  function check(k, caption, on, value = '1') {
    return `<label class="tick"><input type="checkbox" name="${k}" value="${esc(value)}" ${on ? 'checked' : ''}>${caption}</label>`
  }
  function toggle(id, on, caption) {
    return `<button type="button" role="switch" aria-label="${esc(caption)}" aria-checked="${on}" data-act="toggle" data-id="${id}" class="toggle"><span></span></button>`
  }
  function rows() {
    const list = data[page],
      kw = query.trim().toLowerCase()
    const showing = list.filter(
      (p) =>
        (!kw ||
          [
            p.name,
            p.desc || p.description,
            catName(p.group),
            ...(p.tags || []).map((id) => data.tags.find((t) => t.id === id)?.name)
          ]
            .join(' ')
            .toLowerCase()
            .includes(kw)) &&
        (!filter || p.group === filter) &&
        (!visibility ||
          (visibility === 'shown' && p.visible) ||
          (visibility === 'hidden' && !p.visible) ||
          (visibility === 'sold' && p.sold))
    )
    const items = page === 'products'
    return `<div class="table">
  <div class="table-title item-line ${items ? 'extended' : ''}"><span>${names[page]} · 共 ${showing.length} 项</span>${items ? '<span>价格</span><span>供应</span>' : ''}<span>展示</span><span>排序</span><span>操作</span></div>
  ${
    showing
      .map((p) => {
        const i = list.indexOf(p),
          id = `data-id="${p.id}"`
        const seen =
          page === 'tags'
            ? data.products.filter((a) => a.tags.includes(p.id)).length
            : page === 'categories'
              ? data.products.filter((a) => a.group === p.id).length
              : 0
        const detail = items
          ? `<small>${esc(catName(p.group))}${data.categories.find((c) => c.id === p.group)?.visible ? '' : ' · 分类已隐藏'}${p.featured ? ' · 首页推荐' : ''}</small>
     <span class="chips">${tagsOf(p, data)}</span>`
          : page === 'sections'
            ? `<small>${esc(p.description)}</small>`
            : `<small>关联 ${seen} 件商品</small>`
        return `<div class="item-line ${items ? 'extended' : ''} ${p.visible ? '' : 'faded'}">
     <button type="button" class="row-name flex" data-act="edit" ${id}>${items || page === 'sections' ? art(p) : ''}
       <span class="grow">${page === 'tags' ? chip(p) : `<b>${esc(p.name)}</b>`}${detail}</span>
     </button>
     ${
       items
         ? `<span class="row-price">${p.ask ? '仅咨询' : p.price == null ? '门店确认' : '¥' + p.price}</span>
     <button data-act="sale" ${id} class="sale ${p.sold ? 'out' : ''}">${p.sold ? '已售罄' : '有货'}</button>`
         : ''
     }
     <div class="row-toggle">${toggle(p.id, p.visible, '展示' + p.name)}</div>
     <div class="row-rank flex">${button('上移', 'up', 'op', id + (i === 0 ? ' disabled' : ''))}${button('下移', 'down', 'op', id + (i === list.length - 1 ? ' disabled' : ''))}</div>
     <div class="row-actions flex">${button(icon('edit', 17) + ' 编辑', 'edit', 'text-btn', id)}
     ${page === 'sections' ? '' : button(icon('trash', 18), 'delete', 'icon-btn', id + ' aria-label="删除' + esc(p.name) + '"')}</div>
    </div>`
      })
      .join('') || '<div class="zero">没有符合条件的条目</div>'
  }
 </div>`
  }
  function panel() {
    const isProducts = page === 'products'
    const live = storefront(data)
    const metric = isProducts
      ? `<div class="metrics">
   <div>${icon('menu', 22)}<span>全部商品</span><strong>${data.products.length}</strong></div>
   <div>${icon('eye', 22)}<span>前台展示</span><strong>${live.products.length}</strong></div>
   <div>${icon('tag', 22)}<span>展示标签</span><strong>${live.tags.length}</strong></div>
 </div>`
      : ''
    const hint = {
      categories: '隐藏分类后，该分类中的所有商品会一起隐藏。删除前请先将商品移到其他分类。',
      tags:
        (data.showTags === false ? '全部标签已在「首页展示」中关闭。' : '') +
        '可调整标签文字、颜色、顺序和展示状态。在「商品菜单」中编辑商品，为它选择标签。',
      sections:
        '修改首页招呼语、导航、栏目介绍与配图。隐藏分类时，对应介绍也会隐藏。在「商品菜单」里勾选首页推荐，按商品顺序展示前四件。'
    }
    return `${metric}${hint[page] ? `<p class="panel-note">${hint[page]}</p>` : ''}
 ${
   page === 'sections'
     ? `<div class="block edit-grid settings" id="front-settings">
  ${input('headline', '首页第一行', data.headline, 'maxlength="12" required')}${input('subhead', '首页第二行', data.subhead, 'maxlength="12" required')}
  ${input('tagline', '品牌标语', data.tagline, 'maxlength="48"', true)}
  <div class="checks span-2">${check('showSections', '显示「店里有什么？」', data.showSections)}
  ${check('showFeatured', '显示「今日推荐」', data.showFeatured)}</div>
  <div class="span-2"><b>导航和菜单</b><div class="checks">
   ${check('showTags', '展示商品标签和筛选栏', data.showTags !== false)}
   ${check('showOrderTab', '显示「订单」导航', data.showOrderTab !== false)}
   ${check('showMineTab', '显示「我的」导航', data.showMineTab !== false)}
  </div><small>隐藏导航不影响历史订单，顾客仍可从门店信息页打开个人中心。</small></div>
  <div class="span-2"><b>服务入口</b><div class="checks">${['到店享用', '到店自提', '社区配送'].map((n, i) => check('mode' + i, n, data.modes[i])).join('')}</div></div></div>`
     : ''
 }
 <div class="block data-card">
  <div class="listing-head flex apart"><div class="filter-bar flex">
    <label class="search flex">${icon('search', 18)}<input id="search" type="search" placeholder="搜索${names[page]}" aria-label="搜索${names[page]}" value="${esc(query)}"></label>
    ${
      isProducts
        ? select('category', [['', '全部分类'], ...data.categories.map((x) => [x.id, x.name])], filter) +
          select(
            'visibility',
            [
              ['', '全部状态'],
              ['shown', '已开启'],
              ['hidden', '已隐藏'],
              ['sold', '已售罄']
            ],
            visibility
          )
        : ''
    }
   </div>
   ${page === 'sections' ? '' : button(icon('plus', 18) + '新增' + names[page], 'new', 'button small-button')}
  </div>
  <div id="rows">${rows()}</div>
 </div>`
  }
  function shopSettings() {
    return `<div class="block settings edit-grid">
 <h2 class="span-2">门店资料</h2>
 ${input('branch', '门店简称', data.branch, 'maxlength="25" required')}
 ${input('phone', '门店电话', data.phone, 'type="tel" maxlength="24"')}
 ${input('wechat', '店主微信号', data.wechat, 'maxlength="48"')}
 ${input('address', '门店地址', data.address, 'maxlength="140"')}
 <p class="muted span-2">以上资料会在顾客端公开，请填写用于经营的联系方式。</p>
 <h2 class="span-2">取餐与配送</h2>
 ${input('open', '开始营业（小时）', data.open, 'type="number" min="0" max="23" step="1"')}
 ${input('close', '结束营业（小时）', data.close, 'type="number" min="1" max="24" step="1"')}
 ${input('area', '配送范围', data.area, 'maxlength="70"')}
 ${input('deliveryFee', '配送费（元）', data.deliveryFee, 'type="number" step="0.01" min="0" placeholder="留空由门店确认，填 0 免配送费"')}
 <div class="span-2 checks">${check('showHours', '公开营业时间', data.showHours)}${check('ordering', '开启在线接单和咨询', data.ordering)}</div>
 <p class="muted span-2">关闭时可浏览菜单、整理选购清单和联系店主。开启前请核对实际商品、图片、配送范围、营业时间及联系方式，确保有人及时处理。所有费用线下结算。</p>
 </div>
 <div class="block backup"><h2>数据备份</h2><p class="muted">下载当前菜单、标签和门店资料，不包含顾客订单和管理口令。</p><div class="flex">${button('导出配置', 'export', 'button outline')}<label class="button outline">导入配置<input type="file" id="restore" accept=".json,application/json" hidden></label></div></div>`
  }
  // 只有当前门店的正式站使用配套的展示入口，其他自托管站点沿用自己的域名。
  const paired = location.hostname === 'shenghuoli-daily.thoughtfuldandelion2.chatgpt.site'
  const pagesBase = 'https://huangbo1997.github.io/html/shenghuoli/'
  const sharePages = [
    ...(paired ? [
      { name: '手机展示', url: pagesBase + 'mobile/', file: '微信手机菜单',
        note: '独立菜单，支持分类、标签和收藏。只展示发布到 GitHub 的版本，后台改动不会自动同步。' },
      { name: '同步展示', url: pagesBase, file: '同步展示',
        note: '先显示内置菜单，能连接实时网站时同步最新商品和标签。连接失败时保留展示版，不接单。' }
    ] : []),
    { name: '实时网站', url: remote, file: '实时网站',
      note: paired ? '使用门店原站，部分网络会遇到 Cloudflare 拦截。请先用顾客的手机测试。' : '显示门店发布的最新菜单，请先用手机测试再分享。' }
  ]
  let shareIndex = 0
  function share() {
    if (offline) return '<p class="notice">本机演示不生成网络二维码。请在正式网址使用此功能。</p>'
    const target = sharePages[shareIndex]
    const qr = qrcode(0, 'M')
    qr.addData(target.url)
    qr.make()
    const tabs = paired ? '<div role="group" aria-label="选择顾客入口" style="display:flex;flex-wrap:wrap;gap:6px;justify-content:center;margin:18px auto 10px">' +
      sharePages.map((item, i) => button(item.name, 'share-type', 'button small-button' + (i === shareIndex ? '' : ' outline'),
        'data-index="' + i + '" aria-pressed="' + (i === shareIndex) + '" style="padding:10px 11px;font-size:14px"')).join('') + '</div>' : ''
    return '<div class="block share-card" style="padding:26px clamp(12px,3vw,34px)">' +
      logo() + '<h2>扫码逛逛生活里</h2>' + tabs +
      '<p class="muted" style="margin:12px 0;line-height:1.7" role="status">' + esc(target.note) + '</p>' +
      '<div class="qrcode" aria-label="' + esc(target.name) + '二维码">' + qr.createSvgTag(6,24) + '</div>' +
      '<a class="muted" style="display:block;overflow-wrap:anywhere;font-size:14px" href="' + esc(target.url) + '" target="_blank" rel="noopener noreferrer">' + esc(target.url) + '</a>' +
      '<div class="flex">' + button('复制顾客链接','copy','button outline') + button('下载二维码','qr') + '</div></div>'
  }
  function salePanel() {
    const rules = rulesFor(data)
    const rows = orders
      .map(
        (o) => `<button class="ticket block" data-act="order" data-id="${o.id}">
   <span class="flex apart"><b>${esc(o.interest || rules.modes[o.mode])} · #${o.id.slice(-8).toUpperCase()}</b><span class="chip green">${rules.status(o)}</span></span>
   <span class="orderrow flex">${o.kind === 'ask' ? icon('chat', 26) : art(o.items[0])}
    <span class="grow">${esc(o.items?.map((p) => p.name + ' × ' + p.qty).join('、') || o.note || '咨询商品')}<small>${rules.format(o.created)}${o.time ? ' · ' + esc(o.time) : ''}</small></span>
    <span>${o.kind === 'ask' ? '' : rules.total(o)}</span>
   </span></button>`
      )
      .join('')
    return `<div class="ticket-filters flex apart"><div class="seg flex">${button('待处理', 'active', orderKind === 'active' ? 'active' : '')}${button('历史记录', 'past', orderKind === 'past' ? 'active' : '')}</div>
  ${button(icon('refresh', 17) + '刷新', 'load', 'text-btn')}</div>
  <div id="tickets">${rows || '<div class="empty block">' + picture(1) + '<h2>暂无记录</h2><p>页面打开时每 20 秒刷新一次</p></div>'}
  ${more ? button('加载更多', 'more', 'quiet full') : ''}</div>`
  }
  function render() {
    if (!data) return
    $('#content').innerHTML = `<div class="admin-frame">
   <aside><a href="${esc(remote)}" class="admin-brand flex" target="_blank" rel="noopener">${logo()}<span>店铺管理</span></a>
   <nav class="manage-tabs" aria-label="管理菜单">${panels.map(([id, ic, title]) => button(icon(ic, 19) + esc(title), 'panel', page === id ? 'active' : '', `data-id="${id}"`)).join('')}</nav>
   <div class="aside-foot">${button(icon('lock', 18) + '退出管理', 'logout', 'quiet')}</div>
   </aside>
   <section class="admin-work">
   <div class="admin-top flex apart">
    <div class="admin-title"><h1>${onPage()}</h1><small id="saved"></small></div>
    <div class="admin-actions flex">
     ${button('放弃修改', 'reset', 'subtle', 'id="reset" hidden')}
     ${button(icon('eye', 17) + '预览', 'preview', 'button outline small-button')}
     ${button(icon('save', 17) + (offline ? '保存演示' : '发布修改'), 'publish', 'button small-button', 'id="publish"')}
    </div>
   </div>
   <div class="work-body">
   ${offline ? '<div class="notice">演示版仅保存到当前浏览器，不会更改线上菜单。</div>' : ''}
   ${page === 'shop' ? shopSettings() : page === 'orders' ? salePanel() : page === 'share' ? share() : panel()}
   <div class="bottom-links flex apart"><a href="${esc(remote)}" target="_blank" rel="noopener">访问顾客网站</a>
    <div class="flex">${button('导出配置', 'export', 'subtle')}${button('读取最新版', 'refresh', 'subtle')}${button('退出', 'logout', 'subtle mobile-only')}</div></div>
   </div></section>
 </div>`
    showDirty()
    const el = $('.manage-tabs .active')
    if (el) el.parentNode.scrollLeft = el.offsetLeft - (el.parentNode.clientWidth - el.offsetWidth) / 2
  }
  function editor(id) {
    const isNew = !id
    const p = isNew
      ? {
          id: 'a' + unique(6),
          name: '',
          visible: true,
          unit: '份',
          options: [],
          tags: [],
          tone: 'green',
          art: 'm0',
          group: filter || data.categories[0].id
        }
      : data[page].find((x) => x.id === id)
    if (!p) return
    editing = { isNew, p: { ...p } }
    const fromMenu = page === 'products'
    const group = fromMenu
      ? label(
          '菜单分类',
          select(
            'group',
            data.categories.map((c) => [c.id, c.name]),
            p.group
          )
        )
      : ''
    const photo =
      fromMenu || page === 'sections'
        ? `<div class="span-2 image-box flex">
  <div id="art-preview">${art(p)}</div>
  <div class="grow"><div class="flex">
   ${label('内置图片', select('art', images, p.art))}
   ${offline ? '' : `<label class="button outline small-button">${icon('camera', 16)} 选实拍图<input type="file" id="upload" accept="image/*" hidden></label>`}</div>
   <small id="upload-note">${p.image ? '已使用实拍，切换内置图片可替换。' : '图片会自适应裁切，建议使用方图。'}</small></div>
 </div>`
        : ''
    const tags = `<div class="control span-2"><span>商品标签</span>
  <div class="checks">${data.tags.map((t) => check('tag', chip(t) + (t.visible ? '' : '（隐藏）'), p.tags?.includes(t.id), t.id)).join('') || '<small>请先在商品标签中添加</small>'}</div></div>`
    modal(
      (isNew ? '新增' : '编辑') + names[page],
      `<form id="edit-form"><div class="edit-grid">
  ${photo}
  ${input('name', names[page] + '名称', p.name, 'required maxlength="48"', page === 'sections' || page === 'categories')}
  ${group}
  ${
    fromMenu
      ? `${input('price', '单价（元）', p.price, 'type="number" inputmode="decimal" min="0" max="99999" step="0.01" placeholder="留空显示门店确认"')}
    ${input('unit', '单位', p.unit, 'required maxlength="10"')}
    ${input('desc', '商品介绍', p.desc, 'maxlength="180" placeholder="简短描述商品口味、规格等"', true)}
    ${input('options', '可选规格（用逗号分隔）', p.options.join('，'), 'placeholder="例如 正常冰，少冰，去冰"', true)}
    ${tags}`
      : page === 'tags'
        ? label('标签颜色', select('tone', Object.entries(tones), p.tone))
        : page === 'sections'
          ? label(
              '栏目文案',
              `<textarea rows="5" maxlength="360" name="description" required>${esc(p.description)}</textarea>`,
              true
            )
          : ''
  }
  <div class="checks span-2">${check('visible', '前台展示', p.visible)}
   ${fromMenu ? check('featured', '首页推荐', p.featured) + check('sold', '暂时售罄', p.sold) + check('ask', '仅供咨询', p.ask) : ''}</div>
 </div>
 <div class="edit-footer flex">${button('取消', 'close', 'quiet')}<button type="submit" class="button">保存到草稿</button></div>
 </form>`,
      true
    )
    modal.guard = () => !busy
  }
  function saveItem(form) {
    const f = new FormData(form)
    const v = { ...editing.p, name: f.get('name').trim(), visible: f.has('visible') }
    if (!v.name) throw Error('请填写名称')
    if (page === 'products') {
      Object.assign(v, {
        group: f.get('group'),
        desc: f.get('desc').trim(),
        unit: f.get('unit').trim(),
        price: f.get('price') === '' ? null : Number(f.get('price')),
        tags: f.getAll('tag'),
        options: f
          .get('options')
          .split(/[,，、]/)
          .map((x) => x.trim())
          .filter(Boolean),
        featured: f.has('featured'),
        sold: f.has('sold'),
        ask: f.has('ask')
      })
    }
    if (page === 'sections') v.description = f.get('description')
    if (page === 'tags') v.tone = f.get('tone')
    if (page === 'products' && (!v.unit || (v.price != null && v.price < 0)))
      throw Error('请检查售价和单位')
    const list = editing.isNew ? [...data[page], v] : data[page].map((x) => (x.id === v.id ? v : x))
    // 字段修改途中允许先保存商品，发布时再统一检查门店设置。
    const checked = cleanCatalog({
      ...JSON.parse(saved),
      products: data.products,
      categories: data.categories,
      sections: data.sections,
      tags: data.tags,
      [page]: list,
      ordering: false
    })
    data[page] = checked[page]
    query = ''
    filter = ''
    visibility = ''
    modal.guard = null
    closeSheet()
    render()
    toast('已保存到草稿，发布后生效')
  }
  async function upload(file) {
    if (!file || busy) return
    if (!file.type.startsWith('image/') || file.size > 18 * 1024 * 1024)
      throw Error('请选择 18MB 以内的照片')
    busy = true
    const msg = $('#upload-note')
    msg.textContent = '正在处理照片…'
    const form = $('#edit-form')
    form.querySelector('button[type="submit"]').disabled = true
    try {
      const img = new Image()
      const url = URL.createObjectURL(file)
      try {
        img.src = url
        await img.decode()
      } finally {
        URL.revokeObjectURL(url)
      }
      const scale = Math.min(1, 1280 / Math.max(img.width, img.height))
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(img.width * scale))
      canvas.height = Math.max(1, Math.round(img.height * scale))
      const ctx = canvas.getContext('2d')
      ctx.fillStyle = 'white'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
      const blob = await new Promise((done) => canvas.toBlob(done, 'image/jpeg', 0.87))
      if (!blob || blob.size > 1400000) throw Error('图片太大，请选择较小的照片')
      const result = await adminCall('photo', blob, true)
      editing.p.image = result.image
      $('#art-preview').innerHTML = art(editing.p)
      msg.textContent = '照片已上传，保存草稿后请发布。'
    } catch (e) {
      msg.textContent = '上传未完成，请重试。'
      throw e
    } finally {
      busy = false
      form.querySelector('button[type="submit"]').disabled = false
    }
  }

  let fetching = 0
  function download(url, name) {
    const a = document.createElement('a')
    a.href = url
    a.download = name
    document.body.append(a)
    a.click()
    a.remove()
  }
  function exportData() {
    const doc = new Blob([JSON.stringify({ format: 'daily-life-v1', data, revision: rev }, null, 2)], {
      type: 'application/json'
    })
    const url = URL.createObjectURL(doc)
    download(url, '生活里-菜单-v' + rev + '.json')
    setTimeout(() => URL.revokeObjectURL(url), 5000)
  }
  async function restore(file) {
    if (!file) return
    if (file.size > 900000) throw Error('配置文件过大')
    let parsed
    try {
      parsed = JSON.parse(await file.text())
    } catch {
      throw Error('配置文件格式不正确')
    }
    if (parsed?.format !== 'daily-life-v1' || !parsed?.data) throw Error('请选择生活里导出的配置文件')
    const next = cleanCatalog(parsed.data)
    if (confirm('导入将替换当前草稿，原有修改会丢失。确定继续吗？')) {
      data = next
      render()
      toast('已导入草稿，核对后请发布')
    }
  }
  function clearFilters() {
    query = ''
    filter = ''
    visibility = ''
  }
  async function readCatalog() {
    const result = offline ? offlineCatalog() : await adminCall('catalog')
    accept(result)
    clearFilters()
    render()
    if (page === 'orders') await loadOrders()
  }
  async function publish() {
    if (!dirty || busy) return
    const draft = cleanCatalog(data)
    if (
      draft.ordering &&
      !JSON.parse(saved).ordering &&
      !offline &&
      !confirm(
        '开启接单后，顾客可提交订单及联系方式。请确认门店资料与营业时间无误，并及时处理顾客订单。'
      )
    )
      return
    busy = true
    showDirty()
    $('#publish').textContent = '保存中…'
    const work = $('.work-body')
    work.setAttribute('inert', '')
    try {
      const result = offline
        ? { data: draft, revision: rev + 1 }
        : await adminCall('catalog', { data: draft, revision: rev })
      if (offline && !storage.set('catalog', result)) throw Error('请允许浏览器保存本机数据')
      accept(result)
      toast(offline ? '已保存到此浏览器' : '已发布，顾客刷新即可看到')
    } finally {
      busy = false
      render()
    }
  }
  function preview() {
    const draft = storefront(cleanCatalog(data))
    const target = offline ? 'index.html?preview=1' : remote + '?preview=1'
    let w
    try {
      w = window.open('about:blank', '_blank')
      if (!w) throw Error('请允许弹出窗口以预览')
      w.sessionStorage.setItem('life.preview', JSON.stringify(draft))
      w.opener = null
      w.location.replace(target)
    } catch (err) {
      if (w) w.close()
      throw err
    }
  }
  function removeItem(id) {
    const obj = data[page].find((p) => p.id === id)
    if (!obj || page === 'sections') return
    if (page === 'categories') {
      if (data.categories.length < 2) throw Error('请至少保留一个分类')
      if (data.products.some((p) => p.group === id)) throw Error('分类下还有商品，请先移动这些商品')
    }
    if (
      !confirm(
        '确定删除「' + obj.name + '」吗？' + (page === 'tags' ? '相关商品上的此标签也会移除。' : '')
      )
    )
      return
    if (page === 'tags') for (const p of data.products) p.tags = p.tags.filter((k) => k !== id)
    data[page] = data[page].filter((p) => p.id !== id)
    render()
  }
  async function loadOrders(append = false, silent = false) {
    const turn = ++fetching,
      kind = orderKind
    const n = append ? orders.length : 0
    let next
    if (offline) {
      const list = tickets().filter((o) => (kind === 'active' ? o.stage < 3 : o.stage >= 3))
      next = { items: list.slice(n, n + 50), more: list.length > n + 50 }
    } else next = await adminCall('orders?view=' + kind + '&offset=' + n)
    if (turn !== fetching || !data || page !== 'orders' || kind !== orderKind) return
    if (silent && (busy || !$('#shade').hidden)) return
    orders = append
      ? [...orders, ...next.items.filter((x) => !orders.some((o) => o.id === x.id))]
      : next.items
    more = next.more
    if (silent && $('#tickets')) {
      const node = document.createElement('div')
      node.innerHTML = salePanel()
      $('#tickets').replaceWith(node.querySelector('#tickets'))
    } else render()
  }
  function orderDetail(id) {
    const o = orders.find((x) => x.id === id)
    if (!o) return
    currentOrder = o
    const rules = rulesFor(data)
    modal(
      o.kind === 'ask' ? '咨询详情' : '订单详情',
      ticketInfo(o, rules, true) +
        (o.stage < 3
          ? `<div class="edit-footer flex">${button('取消' + (o.kind === 'ask' ? '咨询' : '订单'), 'cancel', 'quiet')}${button(rules.action(o), 'next')}</div>`
          : '')
    )
    modal.guard = () => !busy
  }
  async function updateOrder(cancel) {
    const o = currentOrder
    if (!o || busy) return
    if (cancel && !confirm('确认取消这条记录？该操作无法撤销。')) return
    const from = o.stage,
      to = cancel ? 4 : o.kind === 'ask' && from === 1 ? 3 : from + 1
    busy = true
    try {
      if (offline)
        storage.set(
          'orders',
          tickets().map((x) => (x.id === o.id ? rulesFor(data).advance(x, from, to, true) : x))
        )
      else await adminCall('change', { id: o.id, from, to })
      closeSheet()
      modal.guard = null
      currentOrder = null
      toast('状态已更新')
      await loadOrders()
    } finally {
      busy = false
    }
  }
  async function action(btn) {
    const { act, id } = btn.dataset
    if (busy) return
    if (act === 'reveal') {
      const input = $('#access')
      input.type = input.type === 'password' ? 'text' : 'password'
      return
    }
    if (!data) return
    switch (act) {
      case 'logout':
        if (warning()) {
          gate()
          page = 'products'
          orderKind = 'active'
          rev = 0
        }
        return
      case 'preview':
        preview()
        return
      case 'publish':
        await publish()
        return
      case 'panel':
        page = id
        clearFilters()
        render()
        window.scrollTo(0, 0)
        if (page === 'orders') await loadOrders()
        return
      case 'refresh':
        if (warning()) {
          await readCatalog()
          toast('已读取最新版')
        }
        return
      case 'reset':
        if (warning()) {
          data = JSON.parse(saved)
          clearFilters()
          render()
          toast('已放弃未发布修改')
        }
        return
      case 'edit':
        editor(id)
        return
      case 'new':
        editor()
        return
      case 'toggle':
      case 'sale':
      case 'up':
      case 'down': {
        const list = data[page]
        const i = list.findIndex((x) => x.id === id)
        if (i < 0) return
        if (act === 'toggle') list[i].visible = !list[i].visible
        else if (act === 'sale') list[i].sold = !list[i].sold
        else {
          const j = act === 'up' ? i - 1 : i + 1
          if (j >= 0 && j < list.length) [list[i], list[j]] = [list[j], list[i]]
        }
        render()
        const changed = $(`[data-act="${act}"][data-id="${id}"]`)
        if (changed) {
          changed.focus({ preventScroll: true })
          changed.scrollIntoView({ block: 'nearest', inline: 'nearest' })
        }
        return
      }
      case 'delete':
        removeItem(id)
        return
      case 'export':
        exportData()
        return
      case 'share-type': {
        const next = Number(btn.dataset.index)
        if (!Number.isInteger(next) || !sharePages[next] || offline) return
        shareIndex = next
        render()
        const active = document.querySelector('[data-act="share-type"][aria-pressed="true"]')
        if (active) active.focus({ preventScroll: true })
        return
      }
      case 'copy':
        await copy(sharePages[shareIndex].url)
        return
      case 'qr': {
        const qr = qrcode(0, 'M')
        qr.addData(sharePages[shareIndex].url)
        qr.make()
        const cells = qr.getModuleCount(),
          edge = (cells + 8) * 20
        const c = document.createElement('canvas')
        c.width = c.height = edge
        const ctx = c.getContext('2d')
        ctx.fillStyle = '#fff'
        ctx.fillRect(0, 0, edge, edge)
        ctx.fillStyle = '#093c2d'
        for (let y = 0; y < cells; y++)
          for (let x = 0; x < cells; x++)
            if (qr.isDark(y, x)) ctx.fillRect((x + 4) * 20, (y + 4) * 20, 20, 20)
        download(c.toDataURL('image/png'), '生活里-' + sharePages[shareIndex].file + '码.png')
        return
      }
      case 'active':
      case 'past':
        orderKind = act
        orders = []
        more = false
        render()
        await loadOrders()
        return
      case 'load':
        await loadOrders()
        toast('已刷新')
        return
      case 'more':
        await loadOrders(true)
        return
      case 'order':
        orderDetail(id)
        return
      case 'next':
      case 'cancel':
        await updateOrder(act === 'cancel')
        return
    }
  }
  document.addEventListener('submit', async (e) => {
    e.preventDefault()
    if (busy) return
    const form = e.target
    if (form.id === 'login-form') {
      busy = true
      const submit = form.querySelector('[type="submit"]')
      submit.disabled = true
      key = offline ? '' : form.elements.access.value.trim()
      try {
        await readCatalog()
      } catch (err) {
        gate(err.message)
      } finally {
        busy = false
        submit.disabled = false
      }
    } else if (form.id === 'edit-form') {
      try {
        saveItem(form)
      } catch (err) {
        noteError(err)
      }
    }
  })
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-act]')
    if (btn) action(btn).catch(noteError)
  })
  function settingsEvent(el) {
    if (!data || busy || !el.closest('.settings') || !el.name) return
    const value =
      el.type === 'checkbox'
        ? el.checked
        : el.type === 'number'
          ? el.value === ''
            ? null
            : Number(el.value)
          : el.value
    if (/^mode[012]$/.test(el.name)) data.modes[Number(el.name.slice(-1))] = value
    else data[el.name] = value
    showDirty()
  }
  document.addEventListener('input', (e) => {
    const el = e.target
    if (el.id === 'search') {
      query = el.value
      $('#rows').innerHTML = rows()
    }
    settingsEvent(el)
  })
  document.addEventListener('change', (e) => {
    const el = e.target
    if (!data || busy) return
    if (el.id === 'upload') {
      upload(el.files[0]).catch(noteError)
      el.value = ''
    } else if (el.id === 'restore') {
      restore(el.files[0]).catch(noteError)
      el.value = ''
    } else if (el.name === 'category' || el.name === 'visibility') {
      if (el.name === 'category') filter = el.value
      else visibility = el.value
      $('#rows').innerHTML = rows()
    } else if (el.name === 'art') {
      editing.p.art = el.value
      editing.p.image = ''
      $('#art-preview').innerHTML = art(editing.p)
      $('#upload-note').textContent = '将使用内置图片。'
    } else settingsEvent(el)
  })
  window.addEventListener('beforeunload', (e) => {
    if (dirty || busy) {
      e.preventDefault()
      e.returnValue = ''
    }
  })
  setInterval(() => {
    if (
      data &&
      page === 'orders' &&
      !document.hidden &&
      $('#shade').hidden &&
      !busy &&
      orders.length <= 50
    )
      loadOrders(false, true).catch(noteError)
  }, 20000)
  gate()
})()
