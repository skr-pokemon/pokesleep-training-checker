// ID 11 試算。日量は daily() の通常おてつだい分。以下の基準と配点は独自の仮定。
const foodBenchmarks = Object.fromEntries(foodList.map(k =>
  [k, 3 * Math.max(...recipes.map(r => r[4][k] || 0))]))
const totalOrder = (a,b) => b.lv - a.lv || b.q - a.q || a.i - b.i

function mainIngredient(p) {
  const [a,b,c] = p.ings.split(' / ')
  if (p.pat === 'ABC') return c
  return b === c ? b : a
}

// 各食材で食材確率アップM＋S・おてつだいスピードM、無補正の最良日量を基準にする。
const standardYield = p => daily(p,70,0,0,true)
const foodStandards = {}
for (const [name,d,,a,b,c,,t] of Object.values(db)) {
  if (d !== '食材' || !rates[name]) continue
  for (const [pat,items] of [['AAA',[a,a,a]],['ABB',[a,b,b]],['ABC',[a,b,c]]]) {
    const key = items[2]
    if (!foodBenchmarks[key]) continue
    const amount = standardYield({name,t,T:0,pat,ings:items.join(' / '),active:()=>[8,14,7]})[key]
    if (amount > (foodStandards[key]?.amount || 0)) foodStandards[key] = {amount,name,pat}
  }
}

function foodOwners(candidates,rule) {
  const owners = {}
  for (const p of candidates) {
    const key = mainIngredient(p)
    if (!foodStandards[key]) continue
    const ratio = 100 * standardYield(p)[key] / foodStandards[key].amount
    const manual = p.pick === key
    const current = p.today.food[key] || 0
    p.foodRatio = ratio
    p.selection = selectionResult(p,rule)
    const qualified = manual || p.selection.qualified
    const prev = owners[key]
    const stronger = !prev || ratio > prev.ratio || (ratio === prev.ratio && current > prev.current)
    if (!prev || manual || (!prev.manual && (qualified !== prev.qualified ? qualified : stronger)))
      owners[key] = {p,ratio,current,manual,qualified}
  }
  return owners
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
  opt.quick = opt.trialQuick
  for (const p of rows) p.lv = score(opt.quick*p.short + (1-opt.quick)*p.long)
  const rule = readPolicies().food
  const line = rule[0]
  const owners = foodOwners(candidates,rule)
  for (const p of candidates) {
    const key = mainIngredient(p)
    const ref = foodBenchmarks[key]
    const owner = owners[key]
    if (!ref || !owner) continue
    const other = owner.qualified && owner.p !== p
    const factor = !other ? 1 : family(owner.p.id) === family(p.id) ? 0.4 : 0.65
    const covered = {...fixed}
    for (const k of foodList)
      covered[k] = (covered[k] || 0) + (sources[k].find(x=>x !== p)?.today.food[k] || 0)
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
    // 需要の上限で頭打ちにせず、基準に近い優秀な個体同士にも差を残す。
    const ratio = p.foodRatio
    const quality = score(ratio <= 90 ? ratio : 100 - 10*Math.exp((90-ratio)/10))
    const support = p.active(70).includes(3) ? 5 : 0
    const potential = opt.quality * quality + (1-opt.quality) * gap
    // すでに発揮している能力には追加投資しない。比較相手の量は gap だけに反映。
    let goal = p.L, peak = base
    for (const x of p.choices) {
      const after = daily(p,x.l,opt.bb).food
      const n = after[key] || 0
      x.supply = n
      if (n > peak) peak = n
      const meal = mealGain(menu,covered,start,after)
      const gain = Math.max(0,n-base) / ref
      // 今の上位料理に使い道がない場合も、主食材の伸びは評価する。
      const loss = Math.max(0,base-n) / ref
      x.gain = factor * Math.min(100,100 * Math.max(0,0.4 * gain + 0.6 * meal.gain - loss))
      x.value = x.gain / (1 + x.c/850 + x.h/1100000)
      if (score(x.value) === 0) x.value = 0
      x.meal = meal
    }
    // 最大日量の95%に届く最初の地点。微増だけなら維持。
    if (base < peak * 0.95) goal = p.choices.find(x => x.supply >= peak * 0.95).l
    const growth = goal <= p.L || future <= base ? 0 :
      p.L < 60 && goal >= 60 ? 1 : Math.min(1,(1-base/future) / 0.35)
    const best = list => list.reduce((a,x) => x.value > (a?.value || 0) ? x : a,null)
    p.best = best(p.afford)
    p.free = best(p.choices)
    p.goal = goal
    p.end = p.choices.find(x => x.l === goal)
    p.short = score(p.best?.value || 0)
    p.long = score(Math.min(100,potential + support) * growth * factor)
    p.lv = score(opt.quick*p.short + (1-opt.quick)*p.long)
    p.target = key
    p.q = quality
    p.now = ability(now)
    p.gap = gap
    p.peers = peers.slice(0,4)
    p.supply = {factor,support,line,now,base,future,mid:at(60),ref,rival,others,quality,growth,potential,
      fixed:fixed[key] || 0,peak, goalAmount:p.end?.supply ?? base}
    p.why = key + 'の推定日量 ' + now.toFixed(1) + ' → Lv.70で' + future.toFixed(1) + '個'
  }
  rows.slice().sort(totalOrder).forEach((p,i) => { p.supplyRank = i+1 })
  return {sources,fixed,owners,line}
}
