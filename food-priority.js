// ID 11 試算。日量は daily() の通常おてつだい分。以下の基準と配点は独自の仮定。
const foodBenchmarks = Object.fromEntries(foodList.map(k =>
  [k, 3 * Math.max(...recipes.map(r => r[4][k] || 0))]))
const totalOrder = (a,b) => b.lv - a.lv || b.q - a.q || a.i - b.i

function mainIngredient(p) {
  const [a,b,c] = p.ings.split(' / ')
  if (p.pat === 'ABC') return c
  return b === c ? b : a
}

// 同じ鍋・同じ料理で複数の不足を同時に埋める。別の献立の需要は足さない。
function mealGain(menu, fixed, before, after) {
  let best = { gain: 0, dish: '', items: [] }
  for (const [,dish,,,needs] of menu) {
    let gain = 0
    const items = []
    for (const [k,amount] of Object.entries(needs)) {
      const need = 3 * amount
      const left = Math.max(0, need - (fixed[k] || 0))
      const diff = Math.min(left,after[k] || 0) - Math.min(left,before[k] || 0)
      gain += diff / need
      if (diff > 0) items.push(k)
    }
    if (gain > best.gain) best = {gain,dish,items}
  }
  return best
}

function evaluateSupply(rows, pins, menu) {
  const candidates = rows.filter(p => p.food)
  const fixed = {}
  const sources = Object.fromEntries(foodList.map(k => [k,[]]))
  // 指定したきのみ担当だけを固定。自動編成は不足を先取りしない。
  for (const p of rows) {
    const pinnedBerry = pins.some(t => t?.p.i === p.i) && (p.current || p).berry
    for (const [k,n] of Object.entries(p.today.food)) {
      if (pinnedBerry) fixed[k] = (fixed[k] || 0) + n
      if (p.food && n > 0) sources[k].push(p)
    }
  }
  for (const [k,list] of Object.entries(sources))
    list.sort((a,b) => b.today.food[k] - a.today.food[k])

  rows.slice().sort(totalOrder).forEach((p,i) => {
    p.previous = {rank:i+1,lv:p.lv,short:p.short,long:p.long}
  })
  for (const p of candidates) {
    const key = mainIngredient(p)
    const ref = foodBenchmarks[key]
    if (!ref) continue
    const peers = sources[key].filter(x => x !== p)
    const rival = peers[0]?.today.food[key] || 0
    const others = (fixed[key] || 0) + rival
    const now = p.today.food[key] || 0
    // 現在の姿と進化想定の差をレベル投資の成果にしない。
    const start = p.steps ? daily(p,p.L,opt.bb).food : p.today.food
    const base = start[key] || 0
    const at = l => daily(p,l,opt.bb).food[key] || 0
    const future = at(70)
    const ability = n => score(100 * n / ref)
    const gap = score(100 * (1 - others / ref))
    const quality = ability(future)
    const potential = opt.quality * quality + (1-opt.quality) * gap
    // すでに発揮している能力には追加投資しない。比較相手の量は gap だけに反映。
    let goal = p.L, peak = base
    for (const x of p.choices) {
      const after = daily(p,x.l,opt.bb).food
      const n = after[key] || 0
      x.supply = n
      if (n > peak) peak = n
      const meal = mealGain(menu,fixed,start,after)
      const gain = Math.max(0,n-base) / ref
      // 今の上位料理に使い道がない場合も、主食材の伸びは評価する。
      x.gain = Math.min(100,100 * (0.4 * gain + 0.6 * meal.gain))
      x.value = x.gain / (1 + x.c/850 + x.h/1100000)
      if (score(x.value) === 0) x.value = 0
      x.meal = meal
    }
    // 最大日量の95%に届く最初の地点。微増だけなら維持。
    if (base < peak * 0.95) goal = p.choices.find(x => x.supply >= peak * 0.95).l
    const growth = goal > p.L && future > 0 ? Math.min(1, Math.max(0,1-base/future) / 0.35) : 0
    const best = list => list.reduce((a,x) => x.value > (a?.value || 0) ? x : a,null)
    p.best = best(p.afford)
    p.free = best(p.choices)
    p.goal = goal
    p.end = p.choices.find(x => x.l === goal)
    p.short = score(p.best?.value || 0)
    p.long = score(potential * growth)
    p.lv = score(opt.quick*p.short + (1-opt.quick)*p.long)
    p.target = key
    p.q = quality
    p.now = ability(now)
    p.gap = gap
    p.peers = peers.slice(0,4)
    p.supply = {now,base,future,mid:at(60),ref,rival,others,quality,growth,potential,
      fixed:fixed[key] || 0,peak, goalAmount:p.end?.supply ?? base}
    p.why = key + 'の推定日量 ' + now.toFixed(1) + ' → Lv.70で' + future.toFixed(1) + '個'
  }
  rows.slice().sort(totalOrder).forEach((p,i) => { p.supplyRank = i+1 })
  return {sources,fixed}
}
