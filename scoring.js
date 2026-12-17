// ブラウザの描画に依存しない計算処理。cfg と opt は画面設定の読み取り時に更新する。
let opt
const inventory = Object.fromEntries(
  [...families, 'ばんのうS', 'ばんのうM', 'ばんのうL', ...types.flatMap((t) => [t + 'S', t + 'M'])].map(
    (k) => [k, null],
  ),
)
let cfg,
  foodList = [...new Set(recipes.flatMap((x) => Object.keys(x[4])))],
  summary
// 個体の復号と素質評価。配点はチェッカー独自のもの。
const cap = (s) =>
  /かけら|はどうだん|オールマイティー/.test(s)
    ? 8
    : /げんき|つきのひかり|ジュース|ほっぺ|いやし|みかづき|チャンス|ブースト|バースト|ばけのかわ|りゅうせい|サイコ/.test(
          s,
        )
      ? 6
      : 7
const role = (s) =>
  /オールS|ジュース|みかづき/.test(s)
    ? '全体回復'
    : /バースト|ばけのかわ|りゅうせい|サイコ/.test(s)
      ? 'きのみ技'
      : /エナジー|たくわえる|ナイトメア/.test(s)
        ? '直接火力'
        : /パワー|マイナス|マジカル/.test(s)
          ? '鍋'
          : /エール|ほっぺ|いやし/.test(s)
            ? '単体回復'
            : /ゲットS|プラス|プレゼント/.test(s) && !s.includes('かけら')
              ? '食材補助'
              : s
// メインスキルの対応状況（#53）。level は対応／部分評価／未対応。
// 部分評価・未対応は個体詳細に note を出し、tag のものは一覧にもタグを出す。
// モデル化したらこの表を更新するだけで表示が追随する。採点には使わない。
const skillStatus = {
  '食材ゲットS': { level: '対応' },
  'ビルドアップ': { level: '対応' },
  '料理チャンスS': { level: '対応' },
  '料理パワーアップS': { level: '対応' },
  'エナジーチャージS': { level: '対応', note: 'ランダム分は×1.25で近似しています' },
  'エナジーチャージM': { level: '対応' },
  'きのみバースト': { level: '対応' },
  'ばけのかわ': { level: '部分評価', tag: true, note: '通常分のみ計算し、大成功の上振れは含めていません' },
  'ナイトメア': { level: '部分評価', tag: true, legend: true, note: '直接エナジーのみ計算し、げんき低下のデメリットは含めていません' },
  'げんきオールS': { level: '部分評価', note: '全体回復の標準換算で計算し、スキルごとの固有差は含めていません' },
  'きのみジュース': { level: '部分評価', note: '全体回復の標準換算で計算し、スキルごとの固有差は含めていません' },
  'みかづきのいのり': { level: '部分評価', tag: true, legend: true, note: '全体回復の標準換算で計算し、スキルごとの固有差は含めていません' },
  'マイナス': { level: '部分評価', note: '鍋の標準換算で計算し、スキルごとの固有差は含めていません' },
  'マジカルフレイム': { level: '部分評価', note: '鍋の標準換算で計算し、スキルごとの固有差は含めていません' },
  '食材セレクトS': { level: '部分評価', note: 'スキルで獲得する分は日量に含めていません' },
  'りゅうせいぐん': { level: '部分評価', tag: true, legend: true, note: '編成比較でのみ計算し、単体の日量には含めていません' },
  'おてつだいブースト': { level: '部分評価', tag: true, legend: true, note: '編成比較と不足点でのみ評価し、単体の日量には含めていません' },
  'サイコブレイク': { level: '未対応', tag: true, legend: true },
  'オールマイティー': { level: '未対応', tag: true, legend: true },
  'はどうだん': { level: '未対応', tag: true },
  'いやしのはどう': { level: '未対応', tag: true, legend: true },
  'たくわえる': { level: '未対応' },
  'げんきチャージS': { level: '未対応' },
  'げんきエールS': { level: '未対応' },
  'つきのひかり': { level: '未対応' },
  'ほっぺすりすり': { level: '未対応' },
  'おてつだいサポートS': { level: '未対応' },
  'おてつだいカバーS': { level: '未対応' },
  'プラス': { level: '未対応' },
  'ゆびをふる': { level: '未対応' },
  'きょううん': { level: '未対応' },
  'ゆめのかけらゲットS': { level: '未対応' },
  'かいりきバサミ': { level: '未対応' },
  'へんしん': { level: '未対応' },
  'ものまね': { level: '未対応' },
  'プレゼント': { level: '未対応' },
}
const score = (x) => Math.max(0, Math.min(100, Math.round(x)))
// null は制限なし。current は睡眠でレベルが上がった後も追加投資を止める。
function parse(line, i, evo, limit = null) {
  let {a,w,id,f,L,nick} = recordHeader(line),
    S = ((w(4) >> 2) & 15) + 1,
    N = (w(4) >> 6) & 31,
    mint = w(6) >> 15,
    T = mint ? 0 : N,
    ss = [w(4) >> 11, w(6) & 31, (w(6) >> 5) & 31, (w(6) >> 10) & 31, w(8) & 31],
    pat = ['AAA', 'AAB', 'AAC', 'ABA', 'ABB', 'ABC'][w(2) >> 13],
    my = !!SpecialFood.get(id)
  let orig = db[id + 4096 * f]
  if (
    !orig ||
    S < 1 ||
    (w(0) & 15) != 1 ||
    !pat ||
    !names[N] ||
    ss.some((j) => !subs[j]) ||
    L < 1 ||
    L > 70 ||
    S > 8 ||
    my != (a.length === 12)
  )
    throw Error()
  const levelLimit = limit === 'current' || (Number.isInteger(limit) && limit >= 1 && limit <= 70) ? limit : null
  const ceiling = levelLimit === 'current' ? L : Math.max(L, levelLimit ?? 70)
  const specialSlots = my ? SpecialFood.unpack(id,w(10)) : null
  const specialItems = specialSlots?.map(n=>SpecialFood.get(id).items[n-1])
  const evolution = evo ? evolutionTargets.get(id + 4096 * f) : null
  const steps = evolution?.steps || 0
  const evoCandy = evolution?.candy || 0
  const evoSteps = evolution?.evo || []
  let [name, d, b, A, B, C, s, t] = evolution ? db[evolution.final] : orig
  let food = d === '食材',
    berry = d === 'きのみ',
    r = role(s),
    power = berry || d === 'オール' || r === 'きのみ技',
    target = ceiling < 30 ? A : ceiling < 60 ? (pat[1] === 'B' ? B : A) : pat === 'ABB' ? B : A,
    good = ['AAA', 'ABB'].includes(pat),
    field = fields.findIndex((g) => g.split(' ').includes(b.slice(0, -2))),
    type = my
      ? 3
      : [150, 243, 244, 245, 380, 381, 488].includes(id)
        ? 2
        : [147, 148, 149, 246, 247, 248, 371, 372, 373].includes(id)
          ? 1
          : 0
  let boost = [9, 10, 11, 12].includes(T) ? 1 : [8, 16, 20, 24].includes(T) ? 2 : 0
  let costs = { [L]: [0, 0] },
    rest = 0,
    c = 0,
    h = 0
  for (let l = L + 1; l <= ceiling; l++) {
    let unit = (l <= 25 ? [40, 47, 33] : l <= 30 ? [35, 41, 29] : [25, 30, 21])[boost],
      need = xp[l][type] - rest,
      k = Math.ceil(need / unit)
    rest = k * unit - need
    c += k
    h += k * sh[l]
    costs[l] = [c, h]
  }
  let nature =
    (T >= 13 && T <= 16 ? 10 : [5, 9, 17, 21].includes(T) ? -10 : 0) +
    (food
      ? T >= 21
        ? 13
        : [6, 11, 14, 19].includes(T)
          ? -13
          : 0
      : berry
        ? 0
        : T >= 17 && T <= 20
          ? 13
          : [7, 12, 15, 23].includes(T)
            ? -13
            : 0)
  let wt = (j) =>
    [
      berry ? 29 : power ? 18 : food ? 1 : 7,
      1,
      1,
      15,
      0,
      2,
      2,
      13,
      food ? 24 : 0,
      food ? 7 : 3,
      food ? 5 : 2,
      1,
      food || berry ? 2 : 24,
      7,
      food ? 12 : 0,
      1,
      food || berry ? 1 : 12,
    ][j] || 0
  let active = (l) => ss.filter((j, k) => levels[k] <= l),
    quality = (l) =>
      score(39 + nature + Math.min(10, (3000 - t) / 140) + active(l).reduce((v, j) => v + wt(j), 0))
  let max = cap(s),
    future = ss.reduce(
      (v, j, k) => v + (levels[k] > L && levels[k] <= ceiling ? (j === 5 ? 2 : j === 11 ? 1 : 0) : 0),
      0,
    )
  return {
    i,
    id,
    f,
    T,
    boost,
    L,
    S,
    N,
    ss,
    pat: my ? '特殊' : pat,
    nick,
    orig: formLabel(id + 4096 * f),
    name,
    d,
    b,
    s,
    t,
    r,
    food,
    berry,
    power,
    target,
    good,
    field,
    type,
    costs,
    active,
    wt,
    quality,
    levelLimit, ceiling,
    q: quality(ceiling),
    now: quality(L),
    max,
    steps,
    evoCandy,
    evoSteps,
    future,
    need: Math.max(0, max - S - steps - future),
    mint,
    specialSlots, specialItems,
    ings: my ? specialItems.map(entry=>entry?.[0] || '未解放・不明').join(' / ') : [...pat].map((k) => ({ A, B, C })[k]).join(' / '),
    ribbon: (w(8) >> 5) & 7,
  }
}
const demandFor = (r) =>
  /全体回復|きのみ技|鍋|料理チャンス|ビルドアップ|直接火力|ブースト/.test(r)
    ? 1
    : /かけら|サポート|単体回復|カバー/.test(r)
      ? 0.69
      : 0.82
// アメ累計 c には、その到達Lvで進化可能になる残り進化分（evo）を含む。
// レベル条件のない進化（レベル0）は全行に含む。進化消費にはブーストも
// ゆめのかけらも効かないため、boosted と h はレベル上げ分だけで計算する。
// かけら予算厳守（cfg.strict）がオンで予算が有限なら、累計かけらが予算を
// 超える分はブーストを打ち切り（Lvの途中でも部分的に）、通常アメで続ける。
// budget は配分案で個体ごとの残りかけらを渡す。オフ時は従来と完全一致する。
function pricing(p, limit = cfg.limit, budget = cfg.shards) {
  let c = 0,
    h = 0,
    rest = 0,
    used = 0,
    a = []
  for (let l = p.L + 1; l <= p.ceiling; l++) {
    let unit = (l <= 25 ? [40, 47, 33] : l <= 30 ? [35, 41, 29] : [25, 30, 21])[p.boost],
      req = xp[l][p.type] - rest,
      b = Math.min(Math.max(0, limit - used), Math.ceil(req / (unit * 2)))
    if (cfg.strict && Number.isFinite(budget)) {
      // ブースト1個増やすとかけらは単調に増える（multi は4か5）ため、
      // 予算内に収まる最大の b まで減らす。通常分だけでも超える場合は0。
      const cost = (k) => (Math.max(0, Math.ceil(req / unit) - 2 * k) + k * cfg.multi) * sh[l]
      while (b > 0 && h + cost(b) > budget) b--
    }
    let n = Math.max(0, Math.ceil(req / unit) - 2 * b)
    rest = (n + 2 * b) * unit - req
    c += n + b
    used += b
    h += (n + b * cfg.multi) * sh[l]
    const evo = (p.evoSteps || []).reduce((sum, [level, candy]) => sum + (level <= l ? candy : 0), 0)
    a.push({ l, c: c + evo, evo, h, boosted: used })
  }
  return a
}
// Expected recoverable triggers with a one- or two-trigger queue per interval.
function expected(n, p, slots) {
  let bin = (k) =>
    1 - (1 - p) ** k + (slots === 2 && k > 1 ? 1 - (1 - p) ** k - k * p * (1 - p) ** (k - 1) : 0)
  let a = Math.floor(n)
  return bin(a) + (bin(a + 1) - bin(a)) * (n - a)
}
const natureTime = t => t >= 13 && t <= 16 ? 0.9 : [5, 9, 17, 21].includes(t) ? 1.075 : 1
const speedTime = (has, bonuses) =>
  Math.max(0.65, 1 - 0.14 * has(7) - 0.07 * has(13) - 0.05 * Math.min(5, bonuses))
// 島シナリオ（#13）。cfg.scenarios は週割り振りから作る
// {def, weight, fav} の列で、重みの合計は1。fav は好物きのみの
// 配列で、ワカクサ通常（週替わり好物）と好物未指定・不正なEXは
// null / 空として中立に扱う。
const scenarioFav = (scenario, p) =>
  !!scenario.fav?.includes(p.b)
function scenarioTime(scenario, p) {
  if (!scenario.def.ex || !scenario.fav?.length) return 1
  const i = scenario.fav.indexOf(p.b)
  return i === 0 ? scenario.def.time.main
    : i > 0 ? scenario.def.time.sub : scenario.def.time.other
}
function daily(p, l, hb = 0, bonus = 0, standardFood = false) {
  let [fi, sk, counts, bn, random] = rates[p.name],
    a = p.active(l),
    has = (j) => Number(a.includes(j)),
    t = p.T
  let time =
    (p.t *
      (1 - 0.002 * (l - 1)) *
      natureTime(t) *
      speedTime(has, hb + has(3)) *
      (standardFood ? 1 : opt.energy)) /
    (!standardFood && opt.cb ? 1.2 : 1)
  let left = remaining[p.name] || 0
  if (left && p.ribbon >= 2) time *= left === 1 ? (p.ribbon >= 4 ? 0.88 : 0.95) : p.ribbon >= 4 ? 0.75 : 0.89
  let fp =
    (fi / 100) *
    (1 + 0.18 * has(14) + 0.36 * has(8)) *
    (t >= 21 ? 1.2 : [6, 11, 14, 19].includes(t) ? 0.8 : 1)
  let m = l >= 60 ? 3 : l >= 30 ? 2 : 1,
    food = {},
    avg = 0
  if (p.specialItems) {
    const unlocked = p.specialItems.slice(0,m).filter(Boolean).length
    p.specialItems.slice(0,m).forEach((entry,i)=>{
      if (!entry) return
      const q = entry[i+1]/unlocked
      food[entry[0]] = (food[entry[0]] || 0) + q
      avg += q
    })
  } else
    for (let j = 0; j < m; j++) {
      let pos = 'ABC'.indexOf(p.pat[j]),
        key = p.ings.split(' / ')[j],
        q = (counts[pos]?.[j - pos] || 0) / m
      food[key] = (food[key] || 0) + q
      avg += q
    }
  // 厳選比較専用。げんき・回収間隔・キャンプ・島補正に左右されない通常供給量。
  if (standardFood) {
    for (const k in food) food[k] *= 86400 * fp / time
    return food
  }
  let sp =
    (sk / 100) *
    (1 + 0.18 * has(16) + 0.36 * has(12)) *
    (t >= 17 && t <= 20 ? 1.2 : [7, 12, 15, 23].includes(t) ? 0.8 : 1)
  let skill = p.d === 'スキル' || p.d === 'オール',
    pity = opt.pity ? (skill ? Math.ceil(opt.pity / p.t) : 78) : 0
  let eff = pity ? sp / (1 - (1 - sp) ** (pity + 1)) : sp
  let per = bn + has(0),
    unit = berryBase[p.b],
    energy = Math.round(Math.max(unit + l - 1, unit * 1.025 ** (l - 1)))
  let lv = Math.min(
    p.max,
    p.S +
      p.steps +
      p.ss.reduce(
        (n, j, i) => n + (levels[i] > p.L && levels[i] <= l ? (j === 5 ? 2 : j === 11 ? 1 : 0) : 0),
        0,
      ) +
      bonus,
  )
  let helps = 0,
    triggers = 0,
    eligible = 0,
    be = 0,
    berriesCount = 0
  for (const scenario of cfg.scenarios) {
    let weight = scenario.weight
    if (!weight) continue
    let seconds = time * scenarioTime(scenario, p),
      fav = scenarioFav(scenario, p)
    let windows = (hours, every) => {
      let full = Math.floor(hours / every),
        rem = hours - full * every
      for (let [h, times] of [
        [every, full],
        [rem, 1],
      ]) {
        if (h <= 0 || times === 0) continue
        let n = (h * 3600) / seconds,
          k = opt.cap ? Math.min(n, opt.cap / ((1 - fp) * per + fp * avg)) : n,
          w = weight * times
        helps += w * n
        eligible += w * k
        triggers += w * expected(k, eff, skill ? 2 : 1)
        berriesCount += w * (n - k * fp) * per
        be += w * (n - k * fp) * per * energy * (fav ? 2 : 1)
      }
    }
    if (opt.noDay && opt.noNight) windows(24, 24)
    else {
      windows(15.5, opt.noDay ? 15.5 : opt.gather)
      windows(8.5, opt.noNight ? 8.5 : opt.night)
    }
  }
  for (let k in food) food[k] *= eligible * fp
  let ingr = eligible * fp * avg,
    heal = 0,
    chance = 0,
    pot = 0,
    direct = 0,
    magnet = 0,
    burst = 0,
    allies = 0,
    j = lv - 1
  if (p.s === '食材ゲットS' || p.s === 'ビルドアップ') magnet = [6, 8, 11, 14, 17, 21, 24][j] * triggers
  if (p.s === 'ビルドアップ') chance = [1, 2, 2, 3, 3, 4, 5][j] * triggers
  if (p.s === '料理チャンスS') chance = [4, 5, 6, 7, 8, 10][j] * triggers
  if (p.r === '鍋') pot = [7, 10, 12, 17, 22, 27, 31][j] * triggers
  if (p.r === '全体回復') heal = [5, 7, 9, 11.4, 15, 18][j] * triggers
  if (p.s === 'エナジーチャージM' || p.s === 'ナイトメア')
    direct = [880, 1251, 1726, 2383, 3290, 4546, 6858][j] * triggers
  if (p.s === 'エナジーチャージS')
    direct = [400, 569, 785, 1083, 1496, 2066, 3212][j] * triggers * (random ? 1.25 : 1)
  if (p.s === 'ばけのかわ' || p.s === 'きのみバースト') {
    burst = (p.s === 'ばけのかわ' ? [8, 10, 15, 17, 19, 21] : [11, 14, 21, 24, 27, 30])[j] * triggers
    allies = [1, 2, 2, 3, 4, 5][j] * triggers
  }
  let value = energy * (1 + cfg.scenarios.reduce(
    (sum, scenario) => sum + (scenarioFav(scenario, p) ? scenario.weight : 0),
    0))
  return {
    p,
    l,
    lv,
    fp,
    sp,
    eff,
    helps,
    eligible,
    triggers,
    food,
    ingr,
    be,
    berriesCount,
    magnet,
    heal,
    chance,
    pot,
    direct,
    burst,
    allies,
    value,
    per,
  }
}
function supply(p, l) {
  return daily(p, l, opt.bb).food[p.target] || 0
}
function teamEval(line) {
  let hb = line.filter((x) => x && x.p.active(x.l).includes(3)).length
  let d = line.map((x) => (x ? daily(x.p, x.l, hb - Number(x.p.active(x.l).includes(3)), x.gold) : null))
  let total = { energy: 0, food: 0, heal: 0, chance: 0, pot: 0, boost: 0, items: {} }
  for (let v of d.filter(Boolean)) {
    let p = v.p,
      same = new Set(d.filter((x) => x && x.p.b === p.b).map((x) => x.p.name)).size
    if (p.s === 'りゅうせいぐん') {
      let own = [
        [12, 14, 18, 18, 20],
        [21, 24, 29, 30, 33],
        [29, 29, 35, 37, 41],
        [38, 39, 42, 45, 49],
        [43, 44, 48, 49, 53],
        [48, 50, 55, 55, 58],
      ]
      v.burst = own[v.lv - 1][same - 1] * v.triggers
      v.allies =
        [
          [1, 1, 1, 2, 2],
          [1, 1, 1, 2, 2],
          [1, 2, 2, 3, 3],
          [1, 2, 3, 4, 4],
          [2, 3, 4, 5, 5],
          [3, 4, 4, 5, 5],
        ][v.lv - 1][same - 1] * v.triggers
    }
    if (p.r === 'おてつだいブースト') total.boost += boosts[v.lv - 1][same - 1] * v.triggers
    total.energy +=
      v.be + v.direct + v.burst * v.value + v.allies * d.reduce((s, x) => s + (x && x !== v ? x.value : 0), 0)
    total.food += v.ingr + v.magnet
    total.heal += v.heal
    total.chance += v.chance
    total.pot += v.pot
    for (let [k, c] of Object.entries(v.food)) total.items[k] = (total.items[k] || 0) + c
  }
  for (let x of d.filter(Boolean)) {
    total.energy += total.boost * x.value * x.per * (1 - x.fp)
    total.food += (total.boost * x.ingr) / Math.max(0.01, x.eligible)
    for (let [k, c] of Object.entries(x.food))
      total.items[k] += (total.boost * c) / Math.max(0.01, x.eligible)
  }
  return { d, total }
}
// EX分だけの時間補正の加重平均。EX割り振りが無ければ1。
// 従来の単一EX指定では従来の補正値と一致する。
function fieldTime(p) {
  if (!cfg.exWeight) return 1
  return cfg.scenarios.reduce((sum, scenario) =>
    sum + (scenario.def.ex
      ? scenario.weight * scenarioTime(scenario, p) : 0), 0) / cfg.exWeight
}
function compatible(p, r) {
  const slots = p.ceiling < 30 ? 1 : p.ceiling < 60 ? 2 : 3
  const canGather = p.food || !!p.specialItems?.slice(0,slots).some(Boolean)
  if (r.startsWith('食材・')) return canGather && p.ings.split(' / ').slice(0,slots).includes(r.slice(3))
  return (
    r === '自由' ||
    (r === 'きのみ' && (p.power || (p.d === 'スキル' && p.active(p.ceiling).includes(0)))) ||
    (r === '食材' && canGather) ||
    (r === '大成功' && /ビルドアップ|料理チャンス/.test(p.r)) ||
    (r === '食材補助' && /ビルドアップ|食材補助/.test(p.r)) ||
    (r === 'おてブ' && p.r === 'おてつだいブースト') ||
    r === p.r
  )
}
function roleValue(v, r) {
  if (r.startsWith('食材・')) return v.food[r.slice(3)] || 0
  return (
    {
      食材: v.ingr,
      全体回復: v.heal,
      鍋: v.pot,
      大成功: v.chance,
      おてブ: v.triggers * (boosts[v.lv - 1]?.[opt.types - 1] || 0),
      食材補助: v.magnet,
    }[r] ?? v.be + v.direct + (v.burst + 4 * v.allies) * v.value
  )
}
function metric(r) {
  return r.startsWith('食材・')
    ? r.slice(3)
    : { 食材: 'food', 全体回復: 'heal', 鍋: 'pot', 大成功: 'chance', おてブ: 'boost', 食材補助: 'food' }[r] ||
        'energy'
}
const metrics = {
  energy: '実＋対応技のエナジー',
  food: '食材合計',
  heal: '全体回復 / 1匹',
  pot: '鍋増加枠',
  chance: '大成功加算pt',
  boost: '追加手伝い / 1匹',
}
const getMetric = (total, k) => total[k] ?? total.items[k] ?? 0
const specialIDs = new Set([150, 151, 243, 244, 245, 380, 381, 488, 491])
function clash(id, line) {
  return (
    specialIDs.has(id) &&
    line.some(
      (t) =>
        t && specialIDs.has(t.p.id) && !((id === 380 && t.p.id === 381) || (id === 381 && t.p.id === 380)),
    )
  )
}
// 手持ち全体の需要と競合から育成・金種・銀種の優先度を求める。
function setup(a) {
  let menu = [0, 1, 2].flatMap((i) =>
      cfg.meal < 0 || cfg.meal === i ? recipes.filter((x) => x[0] === i && x[2] <= cfg.pot).slice(0, 3) : [],
    ),
    usage = {},
    ready = {}
  for (let [, t, , , ings] of menu) for (let [k, v] of Object.entries(ings)) usage[k] = (usage[k] || 0) + v
  let high = Math.max(1, ...Object.values(usage))
  for (let x of a) {
    x.fam = family(x.id)
    x.kind = types[berries.indexOf(x.b)]
    x.have = inventory[x.fam]
    x.unit = inventory[x.kind + 'S'] * 4 || 0
    x.unit += (inventory[x.kind + 'M'] || 0) * 25
    x.univ = inventory.ばんのうS * 3 + inventory.ばんのうM * 20 + inventory.ばんのうL * 100
    x.total = x.have == null ? null : x.have + (cfg.use >= 1 ? x.unit : 0) + (cfg.use >= 2 ? x.univ : 0)
    x.time = fieldTime(x)
    x.production = x.food ? supply(x, Math.min(60,x.ceiling)) : 0
    if (x.food && x.good && x.L >= 60 && x.now >= opt.goal) (ready[x.target] ??= []).push(x)
  }
  summary = { menu, ready, usage, high, coverage: foodList.filter((k) => ready[k]).length / foodList.length }
}
function rank(all, g, z) {
  setup(all)
  for (let p of all) {
    let { food, berry, power, r, q, L, ss, good, S, need } = p
    let rivals = all.filter((x) => x !== p),
      e = cfg.exWeight
    // fit はシナリオ加重平均。通常島では好物かどうかで、
    // EX島では時間補正の逆数で評価する。ワカクサ通常は中立。
    let fit = cfg.scenarios.reduce((sum, scenario) => sum +
      scenario.weight * (scenario.def.ex
        ? 1 / scenarioTime(scenario, p)
        : !scenario.fav ? 1
        : scenarioFav(scenario, p) ? (power ? 1.14 : 1.02)
        : power ? 0.79 : 1), 0)
    let baseReady = (summary.ready[p.target] || []).filter((x) => x !== p),
      old = Math.max(0, ...baseReady.map((x) => x.production))
    let better = old ? Math.max(0, Math.min(1, (p.production / old - 1) * 3)) : 0
    let extra = Number(p.active(Math.min(60,p.ceiling)).includes(3) && !baseReady.some((x) => x.active(x.L).includes(3)))
    let variety = Number(!baseReady.some((x) => x.b === p.b))
    let use = (summary.usage[p.target] || 0) / summary.high
    let random = /ビルドアップ|食材補助|食材セレクト|きょううん|かいりきバサミ/.test(r)
    let filled = summary.coverage,
      discount = random ? 1 - filled * (r === 'ビルドアップ' ? (opt.weak * 34) / 63 : opt.weak) : 1
    let peers = [],
      gap,
      why,
      impact = 1
    if (food) {
      peers = rivals.filter((x) => x.food && x.target === p.target && x.good).sort((a, b) => b.L - a.L)
      gap = old
        ? 12 + 24 * better + 11 * extra + 14 * variety * e
        : 100 - Math.min(25, peers.filter((x) => x.q >= q).length * 12)
      impact =
        (good ? 1 : 0.23) *
        (old ? 0.27 + 0.24 * better + 0.1 * extra + 0.13 * variety * e : L >= 60 ? 0.24 : 0.91) *
        (0.84 + 0.16 * use)
      why =
        (good ? '' : '非定型 / ') +
        p.target +
        (old
          ? ' 担当あり・供給指数比 ' +
            Math.round((100 * p.production) / old) +
            '%' +
            (extra ? ' / おてボ追加' : '') +
            (variety ? ' / 別きのみ' : '')
          : L >= 60
            ? ' 自身が担当候補'
            : ' 担当不足') +
        ' ・ 上位料理の使用数 ' +
        (summary.usage[p.target] || 0)
    } else if (power) {
      let strength = (x) => Math.min(1, (x.L / 63) ** 2) * (0.35 + (0.65 * x.now) / 100) * (x.berry ? 1 : 0.6)
      peers = rivals
        .filter(
          (x) =>
            (x.power || (!x.food && x.active(x.L).includes(0))) &&
            (x.field === p.field || x.b === p.b || (cfg.favUnion.includes(p.b) && cfg.favUnion.includes(x.b))),
        )
        .sort((a, b) => strength(b) - strength(a))
      let same = peers.filter((x) => x.b === p.b),
        pressure = peers.reduce(
          (s, x) =>
            s +
            strength(x) *
              (x.b === p.b
                ? 1
                : (1 - e) * 0.36 * Number(x.field === p.field) +
                  e * 0.16 * Number(cfg.favUnion.includes(x.b) && cfg.favUnion.includes(p.b))),
          0,
        )
      gap = 100 / (1 + pressure * 1.65)
      let missing = !same.some((x) => x.berry && x.L >= 60)
      p.missingBerry = missing
      impact = (missing ? 1.12 : 0.74) * (L >= 65 ? 0.82 : 1)
      why = p.b + ' ・ ' + (missing ? '他のLv60以上のきのみ担当なし' : '同じ実の主力あり')
    } else {
      let goal = /鍋|料理チャンス/.test(r) ? 2 : 1
      peers = rivals
        .filter((x) => !x.berry && !x.food && x.r === r)
        .sort((a, b) => b.S - a.S || b.now - a.now)
      let filled = (x) => Math.min(1, (x.S / x.max) ** 2 * (0.55 + x.now / 120) * Math.min(1, x.L / 40))
      let count = peers.reduce((v, x) => v + filled(x) * (r === '全体回復' && x.b !== p.b ? 1 - e : 1), 0)
      gap = 100 * Math.max(0.08, 1 - count / goal)
      let stronger = peers
        .filter((x) => x.q > q + 3 || (x.q >= q && x.S > S))
        .filter((x) => r !== '全体回復' || x.b === p.b || e < 0.3)
      impact = (stronger.length >= goal ? 0.66 : 1) * (0.52 + (0.48 * gap) / 100) * discount * demandFor(r)
      why =
        r +
        ' ・ 目安' +
        goal +
        '匹' +
        (r === '全体回復' ? '（EXではタイプ別）' : '') +
        (random ? ' / 食材担当による補正 ×' + discount.toFixed(2) : '') +
        (r === 'ビルドアップ' ? '（大成功分を維持）' : '')
    }
    if (r === 'おてつだいブースト') {
      let ready = (x) => Math.min(1, (x.S / x.max) ** 1.5 * (0.42 + (0.58 * x.now) / 100)),
        lack = (xs) => 100 * (1 - Math.max(0, ...xs.map(ready)))
      let bank = lack(peers),
        field = lack(peers.filter((x) => x.b === p.b)),
        w = opt.stack
      p.boostInfo = { bank, field }
      gap = w * bank + (1 - w) * field
      let output = boosts[p.max - 1][opt.types - 1] / boosts[p.max - 1][4]
      impact =
        w * (0.32 + (0.68 * bank) / 100) + (1 - w) * (0.53 + (0.47 * field) / 100) * (0.65 + 0.35 * output)
      why =
        'おてブ貯めは全タイプの育成済み個体と比較。現地は' +
        p.kind +
        'タイプを比較し、' +
        opt.types +
        '種で評価'
    }
    p.why = why
    p.gap = score(gap)
    p.peers = peers.slice(0, 4)
    let base = (opt.quality * q + (1 - opt.quality) * p.gap) * fit,
      choices = pricing(p),
      target = power
        ? 70
        : food
          ? 60
          : Math.max(L, ...levels.filter((l, i) => l <= p.ceiling && [3, 7, 12, 13, 16, 5, 11].includes(ss[i])))
    if (food && [3, 7, 8, 14].includes(ss[3])) target = 70
    p.goal = Math.min(p.ceiling, Math.max(L, target))
    p.choices = choices
    for (let x of choices) {
      let l = x.l,
        unlock = ss.reduce((n, j, k) => n + (levels[k] > L && levels[k] <= l ? p.wt(j) : 0), 0)
      x.gain =
        (l - L) * (power ? 1.1 : r === '直接火力' ? 0.48 : 0.21) +
        unlock * 1.55 +
        (food ? (L < 30 && l >= 30 ? 20 : 0) + (L < 60 && l >= 60 ? 40 : 0) : 0)
      x.value = x.gain / (1 + x.c / 850 + x.h / 1100000)
    }
    let best = (a) => a.reduce((x, y) => (!x || x.value < y.value ? y : x), null)
    p.free = best(choices)
    p.afford = choices.filter((x) => x.h <= cfg.shards && x.c <= (p.total ?? Infinity))
    p.best = best(p.afford)
    p.end = choices.find((x) => x.l === p.goal)
    p.short = p.best
      ? score((0.73 * base + Math.min(30, p.best.value * 1.2)) * impact * (p.best.gain < 7 ? 0.42 : 1))
      : 0
    p.long = score(base * impact * (p.goal === L ? (L === p.ceiling ? 0 : 0.24) : 1))
    p.lv = score(opt.quick * p.short + (1 - opt.quick) * p.long)
    p.gold =
      need && g
        ? score(
            (0.76 * base + 22) * impact * (food || berry ? 0.31 : 1) * (1 - 0.5 * Math.max(0, 1 - g / need)),
          )
        : 0
    let opts = (ss) =>
      ss.flatMap((j, k) => (levels[k] <= L && up[j] != null && !ss.includes(up[j]) ? [k] : []))
    p.opts = opts(ss).map((k) => subs[ss[k]] + ' → ' + subs[up[ss[k]]])
    let worth = (j) =>
      berry
        ? { 10: 2, 11: need ? 6 : 0, 13: 100, 14: 0, 15: 3, 16: 7 }[j]
        : {
            10: food ? 18 : 14,
            11: need ? (food ? 15 : 60) : 0,
            13: 80,
            14: food ? 100 : 4,
            15: food ? 37 : 20,
            16: food ? 15 : 100,
          }[j]
    let odds = (arr, n) => {
      let idx = opts(arr)
      return !idx.length || !n
        ? 0
        : idx.reduce(
            (v, k) =>
              v +
              (worth(arr[k]) >= 60
                ? 1
                : odds(
                    arr.map((j, i) => (i === k ? up[j] : j)),
                    n - 1,
                  )),
            0,
          ) / idx.length
    }
    p.odds = odds(ss, Math.min(8, z))
    let weights = opts(ss).map((k) => worth(ss[k])),
      av = weights.reduce((s, n) => s + n, 0) / (weights.length || 1)
    let silverFactor =
      z && weights.length
        ? Math.min(1, impact) * (0.69 + (0.31 * Math.min(z, 5)) / 5) * Math.min(1, Math.max(...weights) / 45)
        : 0
    p.silver = score((av * 0.49 + 35 * p.odds + 0.16 * base) * silverFactor)
    p.detail = {
      weights,
      av,
      silverFactor,
      base,
      fit,
      impact,
      eff: p.best ? Math.min(30, p.best.value * 1.2) : 0,
      low: p.best ? (p.best.gain < 7 ? 0.42 : 1) : 0,
      end: p.goal === L ? (L === p.ceiling ? 0 : 0.24) : 1,
      goldType: food || berry ? 0.31 : 1,
      goldBudget: need ? 1 - 0.5 * Math.max(0, 1 - g / need) : 0,
    }
  }
  return all
}
