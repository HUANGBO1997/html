export function rulesFor(shop, demo = false) {
  const modes = ['到店享用', '到店自提', '社区配送']
  const products = shop.products
    .filter((p) => p.visible && shop.categories.some((c) => c.visible && c.id === p.group))
    .map((p) => ({
      ...p,
      price: p.price == null && demo && p.samplePrice != null ? p.samplePrice : p.price
    }))
  const find = (id) => products.find((p) => p.id === id)
  const pad = (n) => String(n).padStart(2, '0')
  const format = (ts) => new Date(ts + 28800000).toISOString().slice(0, 16).replace('T', ' ')
  const day = (ts) => format(ts).slice(0, 10)
  const nowDay = (ts) => Math.floor((ts + 28800000) / 86400000) * 86400000 - 28800000
  const business = (ts) =>
    ts >= nowDay(ts) + shop.open * 3600000 && ts < nowDay(ts) + shop.close * 3600000
  const currency = (cents) => (cents === null ? '门店确认' : '¥' + Number((cents / 100).toFixed(2)))
  function check(ok, message, status = 400) {
    if (!ok) {
      const e = new Error(message)
      e.status = status
      throw e
    }
  }
  function text(value, max, label, required = false) {
    const s = typeof value === 'string' ? value.trim() : ''
    check(!required || s, '请填写' + label)
    check(s.length <= max, label + '过长')
    return s
  }
  function phone(raw) {
    const value = text(raw, 20, '手机号', true).replace(/[ -]/g, '')
    check(/^1[3-9]\d{9}$/.test(value), '请填写正确的 11 位手机号')
    return value
  }
  function address(raw, delivery) {
    const name = text(raw.name, 24, '联系人', true)
    const mobile = phone(raw.phone)
    const location = delivery ? text(raw.address, 120, '配送地址', true) : ''
    check(!delivery || location.length >= 4, '请写明小区、楼栋和门牌号')
    return { name, phone: mobile, address: location }
  }
  function slots(ts = Date.now()) {
    const first = nowDay(ts),
      list = []
    if (business(ts) && ts <= first + shop.close * 3600000 - 900000) list.push('尽快安排')
    for (let d = 0; d < 3; d++) {
      for (let h = shop.open * 2; h < shop.close * 2; h++) {
        const t = first + d * 86400000 + h * 1800000
        if (t >= ts + 900000) list.push(format(t))
      }
    }
    return list
  }
  function slotLabel(s, ts = Date.now()) {
    if (s === '尽快安排') return s
    const days = [day(ts), day(ts + 86400000), day(ts + 172800000)]
    const i = days.indexOf(s.slice(0, 10))
    return i < 0
      ? s
      : ['今天', '明天', '后天'][i] + '  ' + s.slice(5).replace('-', '月').replace(' ', '日  ')
  }
  function quote(lines, mode) {
    check(Number.isInteger(mode) && modes[mode], '请选择取餐方式')
    check(Array.isArray(lines) && lines.length <= 60, '请重新选择商品')
    const seen = new Set()
    let count = 0,
      known = 0,
      pending = 0
    const items = lines.map((line) => {
      const p = find(line && line.id)
      check(
        p && !p.ask && (p.options?.length ? p.options : ['']).includes(line.option),
        '商品或规格有调整，请重新选择'
      )
      const key = p.id + ':' + line.option
      check(
        !seen.has(key) && Number.isInteger(line.qty) && line.qty > 0 && line.qty <= 99,
        '每种规格限选 1 至 99 件'
      )
      seen.add(key)
      const cents = p.price == null ? null : Math.round(p.price * 100) * line.qty
      count += line.qty
      if (cents == null) pending++
      else known += cents
      return {
        id: p.id,
        name: p.name,
        art: p.art,
        image: p.image || '',
        option: line.option,
        qty: line.qty,
        cents
      }
    })
    const fee =
      mode === 2 && count ? (shop.deliveryFee == null ? null : Math.round(shop.deliveryFee * 100)) : 0
    if (fee === null) pending++
    known += fee || 0
    return { mode, items, count, fee, known, pending }
  }
  function total(q) {
    return q.pending
      ? q.known
        ? '已标价 ' + currency(q.known) + '，另有待确认项'
        : '价格待门店确认'
      : currency(q.known)
  }
  function build(body, unavailable = [], ts = Date.now()) {
    check(body.consent === true, '请先阅读并同意信息使用说明')
    const base = { created: ts, updated: ts, stage: 0, note: text(body.note, 180, '备注') }
    check(shop.ordering, '本店暂未开启在线接单', 409)
    if (body.kind === 'ask') {
      check(
        products.some((p) => p.ask && !p.sold && p.name === body.interest),
        '请选择咨询品类'
      )
      return { ...base, kind: 'ask', interest: body.interest, phone: phone(body.phone) }
    }
    check(shop.modes[body.mode], '取餐方式已调整', 409)
    const q = quote(body.lines, body.mode)
    check(q.count > 0, '请先选择商品')
    const missing = q.items.find((p) => unavailable.includes(p.id) || find(p.id).sold)
    check(!missing, missing && missing.name + '已售罄，请调整购物袋', 409)
    check(body.known === q.known && body.pending === q.pending, '商品价格有变，请刷新后重新确认', 409)
    const info = address(body, q.mode === 2)
    check(slots(ts).includes(body.time), '该时段已过，请重新选择时间', 409)
    return {
      ...base,
      ...q,
      ...info,
      kind: 'order',
      time: body.time,
      table: q.mode === 0 ? text(body.table, 12, '桌号') : ''
    }
  }
  function status(o) {
    if (o.kind === 'ask') return ['待联系', '跟进中', '', '已回复', '已取消'][o.stage]
    return ['待接单', '备餐中', ['待上桌', '待取餐', '配送中'][o.mode], '已完成', '已取消'][o.stage]
  }
  function action(o) {
    if (o.kind === 'ask') return ['开始跟进', '标记已回复'][o.stage]
    return ['确认接单', o.mode === 2 ? '开始配送' : '备餐完成', '确认完成'][o.stage]
  }
  function advance(o, from, to, staff, ts = Date.now()) {
    check(o.stage === from && from < 3, '状态已更新，请刷新后再试', 409)
    const next = o.kind === 'ask' && from === 1 ? 3 : from + 1
    check(staff ? to === next || to === 4 : from === 0 && to === 4, '当前无法执行此操作', 403)
    return { ...o, stage: to, updated: ts }
  }
  return {
    modes,
    products,
    find,
    format,
    day,
    business,
    pad,
    currency,
    check,
    address,
    slots,
    slotLabel,
    quote,
    total,
    build,
    status,
    action,
    advance
  }
}
// 菜单字段白名单。限制数量、单价、标签和照片引用。
export function cleanCatalog(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data))
    throw Object.assign(new Error('未收到完整菜单'), { status: 400 })
  const fail = (message) => {
    throw Object.assign(new Error(message), { status: 400 })
  }
  const str = (v, max, req = false) => {
    if (typeof v !== 'string' || v.trim().length > max || (req && !v.trim()))
      fail('请检查必填项和文字长度')
    return v.trim()
  }
  const cash = (v) =>
    v === null
      ? null
      : typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 99999
        ? Math.round(v * 100) / 100
        : fail('金额格式不正确')
  const list = (arr, n, fn) => {
    if (!Array.isArray(arr) || arr.length > n) fail('条目数量超出限制')
    const used = new Set()
    return arr.map((x) => {
      if (!x || typeof x.id !== 'string' || !/^[A-Za-z0-9_-]{1,40}$/.test(x.id) || used.has(x.id))
        fail('条目标识重复或无效')
      used.add(x.id)
      return { id: x.id, name: str(x.name, 48, true), visible: !!x.visible, ...fn(x) }
    })
  }
  const cats = list(data.categories, 30, () => ({}))
  const tags = list(data.tags, 40, (x) => ({
    tone: ['green', 'gold', 'blue', 'rose'].includes(x.tone) ? x.tone : 'green'
  }))
  if (cats.some((x) => ['food', 'all'].includes(x.id))) fail('分类标识不可使用保留名称')
  if (!cats.length) fail('请至少保留一个分类')
  for (const entries of [cats, tags])
    if (new Set(entries.map((x) => x.name)).size !== entries.length) fail('同类名称不可重复')
  const art = (x) => (/^(m[0-8]|s[0-3])$/.test(x.art) && typeof x.art === 'string' ? x.art : 's2')
  const img = (x) =>
    typeof x.image === 'string' && /^\/media\/[a-f0-9]{32}$/.test(x.image) ? x.image : ''
  const products = list(data.products, 250, (x) => {
    if (!cats.some((c) => c.id === x.group)) fail('商品分类不存在')
    if (!Array.isArray(x.options) || x.options.length > 15) fail('规格最多 15 项')
    const options = x.options.map((v) => str(v, 25, true))
    if (new Set(options).size !== options.length) fail('规格不能重复')
    return {
      group: x.group,
      desc: str(x.desc || '', 180),
      unit: str(x.unit || '份', 10, true),
      price: cash(x.price),
      art: art(x),
      image: img(x),
      options,
      featured: !!x.featured,
      sold: !!x.sold,
      ask: !!x.ask,
      tags: tags.filter((t) => Array.isArray(x.tags) && x.tags.includes(t.id)).map((t) => t.id)
    }
  })
  const sections = list(data.sections, 10, (x) => ({
    short: str(x.short || x.name, 48),
    art: art(x),
    image: img(x),
    description: str(x.description, 360, true)
  }))
  const open = data.open,
    close = data.close
  if (!Number.isInteger(open) || !Number.isInteger(close) || open < 0 || open >= close || close > 24)
    fail('请检查营业时间')
  const modes = [0, 1, 2].map((i) => !!data.modes?.[i])
  if (!modes.some(Boolean)) fail('请至少开启一种取餐方式')
  const phone = str(data.phone, 24)
  if (phone && !/^[0-9() +\-]{6,24}$/.test(phone)) fail('门店电话格式不正确')
  const wechat = str(data.wechat, 48)
  if (data.ordering && !phone && !wechat) fail('开启接单前，请留门店电话或微信号')
  if (data.ordering && (typeof data.address !== 'string' || !data.address.trim()))
    fail('开启接单前，请填写门店地址')
  return {
    name: '生活里',
    branch: str(data.branch, 25, true),
    address: str(data.address, 140),
    phone,
    wechat,
    open,
    close,
    showHours: !!data.showHours,
    tagline: str(data.tagline, 48),
    headline: str(data.headline, 12, true),
    subhead: str(data.subhead, 12, true),
    area: str(data.area, 70, true),
    deliveryFee: cash(data.deliveryFee),
    modes,
    showOrderTab: data.showOrderTab !== false,
    showMineTab: data.showMineTab !== false,
    showTags: data.showTags !== false,
    showFeatured: !!data.showFeatured,
    showSections: !!data.showSections,
    ordering: !!data.ordering,
    products,
    tags,
    categories: cats,
    sections
  }
}
export function storefront(data) {
  const categories = data.categories.filter((x) => x.visible)
  const tags = data.showTags === false ? [] : data.tags.filter((x) => x.visible)
  const products = data.products
    .filter((x) => x.visible && categories.some((c) => c.id === x.group))
    .map((x) => ({ ...x, tags: x.tags.filter((k) => tags.some((t) => t.id === k)) }))
  return {
    ...data,
    categories,
    tags,
    products,
    sections: data.showSections
      ? data.sections.filter(
          (x) =>
            x.visible &&
            (x.id === 'snack'
              ? categories.some((c) => ['snack', 'drink'].includes(c.id))
              : categories.some((c) => c.id === x.id))
        )
      : []
  }
}
