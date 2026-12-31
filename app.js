const roles = ['きのみ', '食材', '全体回復', '鍋', '大成功', 'おてブ', '直接火力', '食材補助', '自由']
let team = [],
  bench,
  refs = {},
  started = false
const dec = (n, d = 1) => (Number.isFinite(n) ? n.toFixed(d) : '―'),
  sign = (n) => (n > 0 ? '+' : '') + dec(n),
  clamp = (x, l, h) => Math.max(l, Math.min(h, x))
function optPeriods() {
  $('gather').disabled = $('noDay').checked
  $('night').disabled = $('noNight').checked
}
function tune() {
  optPeriods()

  const read = (k, def, a = 0, b = 100) => ($(k).value === '' ? def : clamp(+$(k).value, a, b))
  opt = {
    noDay: $('noDay').checked,
    noNight: $('noNight').checked,
    quality: read('qualityW', 57) / 100,
    quick: read('quickW',30) / 100,
    stack: read('stackW', 35) / 100,
    types: read('varieties', 3, 1, 5) | 0,
    weak: read('weakW', 63) / 100,
    goal: read('limitFood', 49),
    gather: read('gather', 2, 0.25, 24),
    night: read('night', 8, 0.25, 24),
    energy: read('energy', 0.45, 0.45, 1),
    pity: read('pity', 144000, 0, 144000),
    cb: $('camp').checked,
    bb: read('buff', 0, 0, 4) | 0,
    gold: $('goldPlan').checked,
    level: $('horizon').value,
    cap: read('capInv', 0, 0, 120),
  }
  let pile = num('pieceS') * num('rateS') + num('pieceM') * num('rateM') + num('pieceL') * num('rateL')
  if ($('usePile').checked) cfg.shards += pile
  $('pileText').textContent =
    '全交換 ＋' + fmt(pile) + '　／　使用可能 ' + (isFinite(cfg.shards) ? fmt(cfg.shards) : '無制限')
}
const roleDefaults = [0, 0, 1, 1, 2],
  nicks = (p) => (p.nick ? name(p) + '・' : '') + p.orig + ' Lv.' + p.L
const chosenRole = (i) => $('role' + i).value || roles[roleDefaults[i]]
const member = (i) => all.find((x) => String(x.i) === $('who' + i).value)
const present = (x) => x.current || x
const dexOrder = (a, b) => a.id - b.id || b.L - a.L || a.i - b.i
function primary(p) {
  if (p.berry || p.power) return 'きのみ'
  if (p.food) return '食材'
  return (
    ['全体回復', 'おてブ', '大成功', '鍋', '直接火力', '食材補助', 'きのみ'].find((r) => compatible(p, r)) ||
    '自由'
  )
}
function setRole(i) {
  let x = member(i)
  if (x && !compatible(present(x), chosenRole(i))) $('who' + i).value = ''
  refresh()
  persist5()
}
function setMember(i) {
  let x = member(i),
    role = chosenRole(i)
  if (x && (role === '自由' || !compatible(present(x), role))) $('role' + i).value = primary(present(x))
  refresh()
  persist5()
}
function fromAll(i) {
  $('role' + i).value = '自由'
  refresh()
  persist5()
  $('who' + i).focus()
}
function populate(reset, slots) {
  let rr = [...roles, ...foodList.map((k) => '食材・' + k)]
  if (!started) {
    $('slotUI').innerHTML = roleDefaults
      .map(
        (n, i) =>
          '<div><b>' +
          (i + 1) +
          '</b> <select aria-label="' +
          (i + 1) +
          '枠目の役割" id="role' +
          i +
          '" onchange="setRole(' +
          i +
          ')">' +
          rr
            .map(
              (x, j) =>
                '<option value="' +
                x +
                '" ' +
                (n === j ? 'selected' : '') +
                '>' +
                (x === '自由' ? '自由（全員）' : x) +
                '</option>',
            )
            .join('') +
          '</select> <select aria-label="' +
          (i + 1) +
          '枠目の個体" id="who' +
          i +
          '" onchange="setMember(' +
          i +
          ')"></select><button type="button" onclick="fromAll(' +
          i +
          ')">全員から選ぶ</button><span id="actual' +
          i +
          '"></span></div>',
      )
      .join('')
    started = true
    reset = true
  }
  if (slots) slots.forEach((slot,i) => {
    if (rr.includes(slot?.role)) $('role'+i).value = slot.role
  })
  let used = new Set(),
    rs = roleDefaults.map((n, i) => chosenRole(i)),
    dex = all.slice().sort(dexOrder)
  team = Array(5).fill(null)
  for (let p of all) {
    let x = present(p)
    x.time = fieldTime(x)
    p.today = daily(x, x.L, opt.bb)
  }
  const put = (p, i) => {
    if (!p || used.has(p.i) || clash(p.id, team) || !compatible(present(p), rs[i])) return
    used.add(p.i)
    team[i] = { p: present(p), l: p.L, gold: 0 }
  }
  if (slots) slots.forEach((slot,i) => put(all.find(p => p.i === slot?.index),i))
  else if (!reset) for (let i = 0; i < 5; i++) put(member(i), i)
  let pinned = team.slice()
  for (let i = 0; i < 5; i++) {
    let r = rs[i],
      node = $('who' + i),
      pin = pinned[i],
      others = pinned.filter((t, j) => j !== i && t)
    let available = dex.filter(
      (x) => compatible(present(x), r) && !others.some((t) => t.p.i === x.i) && !clash(x.id, others),
    )
    let options =
      '<option value="">自動（' +
      available.length +
      '匹から）</option>' +
      available
        .map(
          (x) =>
            '<option value="' + x.i + '">No.' + String(x.id).padStart(4, '0') + '　' + nicks(x) + '</option>',
        )
        .join('')
    if (node._options !== options) {
      node.innerHTML = options
      node._options = options
    }
    node.value = pin ? String(pin.p.i) : ''
    if (!pin)
      put(
        available
          .filter((x) => !used.has(x.i) && !clash(x.id, team))
          .sort((a, b) => roleValue(b.today, r) - roleValue(a.today, r) || dexOrder(a, b))[0],
        i,
      )
    $('actual' + i).innerHTML = pin
      ? '<span class="tag">指定</span>'
      : team[i]
        ? '自動 → ' + nicks(team[i].p)
        : '候補なし'
  }
  $('specialNote').textContent =
    '特別枠　' +
    (team
      .filter((t) => t && specialIDs.has(t.p.id))
      .map((t) => t.p.orig)
      .join(' ＋ ') || '未使用') +
    '　／　特別なポケモンは1匹まで。ラティアスとラティオスのみ同時に編成できます。'
  summary.supply = evaluateSupply(all,pinned,summary.menu)
  bench = teamEval(team)
  let illegal = team.some((t, i) => t && clash(t.p.id, team.slice(0, i))),
    missing = illegal || team.some((t) => !t)
  $('baseline').textContent = illegal
    ? '特別なポケモンの重複を解消してください。'
    : missing
      ? '空き枠があります。5匹を選ぶと比較できます。'
      : Object.entries(metrics)
          .map(([k, n]) => n + ' ' + dec(bench.total[k]))
          .join(' ／ ')
  for (let p of all) {
    p.cmp = null
    p.delta = -Infinity
    if (missing) continue
    let l = opt.level === 'short' ? p.best?.l || p.L : p.goal
    let gold = opt.gold ? Math.min(num('g'), p.need) : 0
    let own = team.findIndex((t) => t.p.i === p.i)
    for (let j = 0; j < 5; j++) {
      let r = rs[j]
      let chosen = $('compareSlot').value
      if (chosen && j + 1 !== +chosen) continue
      if (own >= 0 ? j !== own : !compatible(p, r)) continue
      if (
        clash(
          p.id,
          team.filter((t, k) => k !== j),
        )
      )
        continue
      let compare = (x) => teamEval(team.map((t, k) => (k === j ? x : t)))
      let before = own === j ? bench : compare({ p: p.current || p, l: p.L, gold: 0 }),
        after = compare({ p, l, gold })
      let k = metric(r),
        v0 = getMetric(bench.total, k),
        v1 = getMetric(before.total, k),
        v2 = getMetric(after.total, k)
      let pct = v0 > 0 ? (100 * (v2 - v0)) / v0 : null,
        gain = v2 - v0
      let value = pct ?? (gain > 0 ? 1000 : 0)
      if (!p.cmp || value > p.delta) {
        p.delta = value
        p.cmp = { r, k, j, v0, v1, v2, before, after, l, gold, pct }
      }
    }
  }
}
function compareText(p) {
  let x = p.cmp
  if (!x) return '対象外'
  return (
    (x.pct == null ? sign(x.v2 - x.v0) : sign(x.pct) + '%') + '<small>' + x.r + '枠 ' + (x.j + 1) + '</small>'
  )
}
function teamSummary(p) {
  if (!p.cmp) return '<span class="compareEmpty">比較できる同役割の枠がありません。5枠の空き・役割・伝説の競合を確認してください。</span>'
  const {v0,v1,v2,k,j,r} = p.cmp
  const delta = n => n === 0 ? '±0.0' : sign(n)
  const step = (label,value) => '<span>' + label + '<b>' + dec(value) + '</b></span>'
  const change = (label,n) => '<span class="change">' + label + '<b>' + delta(n) + '</b></span>'
  return '<span class="teamMetric">' + r + '枠 ' + (j + 1) + '　' + nicks(team[j].p) + ' ／ ' + (metrics[k] || k) + '</span>' +
    '<span class="teamFlow">' + step('現編成',v0) + change('入替だけの差',v1-v0) +
    step('入替後（現在）',v1) + change('育成による差',v2-v1) + step('育成後',v2) + '</span>' +
    '<strong>現編成との差 ' + delta(v2-v0) + '　' + (v2 >= v0 ? '届く' : '届かない') + '</strong>'
}
function teamDetails(p) {
  const x = p.cmp
  if (!x) return '<p>パラメーターの編成設定を確認してください。</p>'
  return (
    '<p>他の4匹を固定。' + p.name + ' Lv.' + x.l + '、メインスキルのたね＋' + x.gold + '個で試算。' +
    (opt.level === 'short' ? '予算内の効率Lv' : '長期目標・資源制約なし') +
    '。</p><div class="scroll"><table><tr><th>1日あたり</th><th>現編成</th><th>入替後</th><th>育成後</th><th>現編成比</th></tr>' +
    [...Object.keys(metrics), ...foodList]
      .filter((c) => metrics[c] || Math.abs(getMetric(x.after.total, c) - getMetric(bench.total, c)) > 0.05)
      .map((c) => {
        let n = [bench, x.before, x.after].map((b) => getMetric(b.total, c))
        return (
          '<tr><td>' +
          (metrics[c] || itemLabel(c)) +
          '</td>' +
          n.map((y) => '<td>' + dec(y) + '</td>').join('') +
          '<td>' +
          sign(n[2] - n[0]) +
          '</td></tr>'
        )
      })
      .join('') +
    '</table></div>'
  )
}
function paceDetails(p, x) {
  const v = p.today
  let stats = [
    ['手伝い回数', 'helps'],
    ['きのみ個数', 'berriesCount'],
    ['通常食材数', 'ingr'],
    ['回収できる発動回数', 'triggers'],
    ['スキルのランダム食材', 'magnet'],
  ]
  return (
    '<p>基礎確率（推定）　食材 ' +
    rates[v.p.name][0] +
    '% ／ スキル ' +
    rates[v.p.name][1] +
    '%　外部おてボ ' +
    opt.bb +
    '匹</p><small>食材確率・スキル発動確率の出典（非公式推定値）　<a href="https://pks.raenonx.cc/ja/stats/base-rates" target="_blank" rel="noopener noreferrer">RaenonX（SP研究チーム）↗</a> ／ <a href="https://wikiwiki.jp/poke_sleep/ポケモンの一覧/食材確率・スキル発動確率の推定値一覧" target="_blank" rel="noopener noreferrer">ポケモンスリープ攻略・検証Wiki↗</a></small><div class="scroll"><table><tr><th>指標</th><th>現在 Lv.' +
    v.l +
    '</th><th>目標 Lv.' +
    x.l +
    '</th><th>他ツールの現在値</th><th>差</th></tr>' +
    ['fp', 'sp']
      .map(
        (k, i) =>
          '<tr><td>' +
          (i ? '補正後スキル' : '補正後食材') +
          '</td><td>' +
          dec(v[k] * 100, 2) +
          '%</td><td>' +
          dec(x[k] * 100, 2) +
          '%</td><td colspan="2">天井補正前</td></tr>',
      )
      .join('') +
    stats
      .map(
        ([title, k]) =>
          '<tr><td>' +
          title +
          '</td><td>' +
          dec(v[k], 2) +
          '</td><td>' +
          dec(x[k], 2) +
          '</td><td><input type="number" step="any" min="0" aria-label="' +
          title +
          "比較\" oninput=\"this.parentNode.nextElementSibling.textContent=this.value===''?'―':sign(" +
          v[k] +
          '-Number(this.value))"></td><td>―</td></tr>',
      )
      .join('') +
    '</table></div><p>目標時の通常食材　' +
    (Object.entries(x.food)
      .map(([k, n]) => k + ' ' + dec(n))
      .join(' ／ ') || '特殊枠は未計算') +
    '</p><small>他ツールとの比較はこの画面内のみ。差は本ツールの現在値から入力値を引いたもの。チーム表は実際の5枠のおてボ数で再計算します。</small>'
  )
}
function silverDelta(p) {
  if (!p.opts.length) return ''
  let x = p.current || p,
    ref = p.today
  return (
    '<div class="scroll"><table><tr><th>サブスキルのたね1個の結果</th><th>実エナジー差</th><th>通常食材差</th><th>発動差</th></tr>' +
    p.ss
      .flatMap((j, k) => {
        if (levels[k] > p.L || up[j] == null || p.ss.includes(up[j])) return []
        let v = daily(
          { ...x, active: (l) => x.active(l).map((s, i) => (i === k ? up[s] : s)) },
          p.L,
          opt.bb,
          j === 11 ? 1 : 0,
        )
        return [
          '<tr><td>' +
            subs[j] +
            ' → ' +
            subs[up[j]] +
            '</td><td>' +
            sign(v.be - ref.be) +
            '</td><td>' +
            sign(v.ingr - ref.ingr) +
            '</td><td>' +
            dec(v.triggers - ref.triggers, 2) +
            '</td></tr>',
        ]
      })
      .join('') +
    '</table></div><small>現種・現在Lvでの1日差。SLv上昇による1回の効果増や所持数の個体差はこの表の対象外です。</small>'
  )
}
// 採点済みの条件だけで理由を説明する。表示用に絞った一覧からは再判定しない。
function supplyReason(p) {
  const s = p.supply
  const peer = p.peers[0]
  const rival = peer ? 'ほかの食材得意では' + peer.orig + 'が1日' + dec(s.rival) + '個を集めます。'
    : 'ほかに現在この食材を集める食材得意はいません。'
  const meal = p.best?.meal
  const short = meal?.dish ? '短期は「' + meal.dish + '」の' + meal.items.join('・') + 'を補えます。' : ''
  const loss = p.best && p.best.supply < s.base
    ? 'ただしLv.' + p.best.l + 'では' + p.target + 'が1日約' + dec(s.base - p.best.supply) + '個減ります。' : ''
  return '主食材は' + p.target + '。' + rival +
    (s.fixed ? '指定したきのみ担当の分も1日' + dec(s.fixed) + '個見込んでいます。' : '') +
    (s.future < s.base ? 'Lv.'+p.ceiling+'では今のレベルより主食材が減ります。' :
      p.goal === p.L ? '今のレベルで主食材の供給がピークの95%以上です。' :
      'Lv.' + p.goal + 'で主食材の供給がピークの95%に届きます。') + short + loss
}

function atLimit(p) {
  return p.levelLimit != null && p.L >= p.ceiling
}
function limitText(p) {
  return p.levelLimit == null ? '' : atLimit(p) ? '上限到達' : '上限Lv.' + p.ceiling
}
function limitBadge(p) {
  return p.levelLimit == null ? '' : '<span class="roleBadge limitBadge">' + limitText(p) + '</span>'
}
// #54：目標到達の状態判定を共通化する。配分案は従来どおり長期目標到達を
// 除外し、一覧・優先候補・詳細の表示も同じ判定でそろえる。採点は変えない。
function trainingState(p) {
  if (atLimit(p)) return 'limit'
  if (p.L >= 70 || (p.supply && foodDone(p)) || p.goal === p.L) return 'goalDone'
  return 'training'
}
const goalDone = p => trainingState(p) === 'goalDone'
const allocationExcluded = p => trainingState(p) !== 'training'
function goalTag(p) {
  return goalDone(p)
    ? '<span class="goalTag" title="長期目標Lv.' + p.goal + 'に到達済みです。レベル育成の配分案の対象外です">目標達成</span>' : ''
}
// 次の目標・予算内推奨として見せる到達先は長期目標で止める。
// 目標超過分は効率Lv・コスト表で「参考」として別に示す。
function cappedChoice(p, list) {
  return (list || []).filter(x => x.l <= p.goal && (!p.supply || x.value > 0))
    .reduce((a, x) => (!a || x.value > a.value ? x : a), null)
}
// #53：部分評価・未対応のメインスキルを個体詳細と一覧で明示する。
// 総合点の土台には固有効果の大きさが入っていないため、
// 「順位に未反映」とは断定せず、期待値に含めていない範囲を示す。
function skillNote(p) {
  const st = skillStatus[p.s]
  if (!st || st.level === '対応') return ''
  const label = st.level === '未対応' ? '効果未計上' : '部分評価'
  const body = st.level === '未対応'
    ? '「' + p.s + '」の固有効果は期待値に含めていません。' +
      (p.r !== p.s
        ? '役割（' + p.r + '）としての不足・競合のみで評価しています。'
        : '同じスキルを持つ個体との不足・競合のみで評価しています。')
    : '「' + p.s + '」は' + st.note + '。'
  return '<p class="note skillNote"><b>' + label + '</b>　' + body +
    (st.legend ? '編成条件で効果が大きく変わるため、単体評価は目安です。' : '') + '</p>'
}
function skillTag(p) {
  const st = skillStatus[p.s]
  if (!st || !st.tag) return ''
  const label = st.level === '未対応' ? '効果未計上' : '部分評価'
  return '<span class="skillTag" title="メインスキル「' + p.s + '」は' + label + 'です。詳しくは個体詳細を確認してください">' + label + '</span>'
}
function foodDone(p) {
  // 低い上限を設定しただけで育成完了にしない。
  if (p.ceiling < 70 && (p.L < 60 || p.supply.now < (daily(p,70,opt.bb).food[p.target] || 0)*0.95)) return false
  return !p.steps && p.goal === p.L && p.supply.now > 0 && p.supply.now >= p.supply.peak * 0.95
}
function firstIngredientWarning(p) {
  if (!p.food || p.L >= 60 || !p.pat.startsWith('AB')) return ''
  // 評価上の主食材は育成上限や構成で変わるため、第1枠の名前を使う。
  const first = p.ings.split(' / ')[0]
  const timing = p.L < 30 ? 'Lv.30で第1食材が減ります' : '現在、第1食材が減っています'
  const later = p.pat === 'ABA'
    ? 'Lv.60で第3枠も同じ食材になり、手に入る量が回復します。'
    : 'Lv.60では第1食材が選ばれる割合がさらに下がり、3分の1になります。'
  return '<p class="foodWarning"><b>' + timing + '</b><br>' +
    'Lv.30〜59は食材2種類が半々で選ばれるため、同じ条件なら' + esc(first) +
    'の量はLv.29の約半分です。' + later + '</p>'
}

function supplyPanel(p) {
  const s = p.supply
  const owner = summary.supply.owners[p.target]
  const stat = (title,n) => '<span>' + title + '<strong>' + dec(n) + '</strong></span>'
  return '<section class="supplyPanel"><b>' + itemLabel(p.target) + 'の推定個数／日</b>' +
    '<div>' + stat('現在',s.now) + (s.mid == null ? '' : stat('Lv.60',s.mid)) + stat('Lv.'+p.ceiling,s.future) + '</div>' +
    firstIngredientWarning(p) +
    (owner.p === p ? '' : '<small>評価上の担当　' + nicks(owner.p) + '</small>') +
    '<small>この個体は基準の' + dec(p.foodRatio) + '%（ライン ' + s.line + '%）' +
    (s.factor < 1 ? '。担当がいるため育成点を' + Math.round(s.factor*100) + '%に調整。' : '') + '</small>' +
    selectionPanel(p) +
    (owner.manual && owner.p !== p ? '<small>チェックすると今の手動指定を変更します。</small>' : '') +
    '</section>'
}

function potComparison(key) {
  const base = num('pot'), boost = num('plus')
  const conditions = [
    ['通常',base], ['拡張',base+boost],
    ['キャンプ',Math.ceil(base*1.5)], ['併用',Math.ceil((base+boost)*1.5)]
  ]
  return '<details><summary>鍋の条件別に' + itemLabel(key) + 'の使い道を見る</summary>' +
    '<p>各ジャンル上位3品から、主食材を最も多く使う1品を表示。各条件は別々の試算です。' +
    (boost ? '' : '「パラメーター」で拡張数を指定できます。') +
    '</p>' + conditions.map(([label,size]) => {
      const dish = [0,1,2].flatMap(i => cfg.meal < 0 || cfg.meal === i
        ? recipes.filter(r => r[0] === i && r[2] <= size).slice(0,3) : [])
        .filter(r => r[4][key]).sort((a,b) => b[4][key]-a[4][key])[0]
      return '<p><b>' + label + '（' + size + '）</b><br>' +
        (dish ? dish[1] + '・1食' + dish[4][key] + '個' : '上位に該当料理なし') + '</p>'
    }).join('') + '</details>'
}

function supplyBreakdown(p) {
  const s = p.supply
  return scoreBars(p) + '<p class="note">総合 ＝ 短期 × ' + dec(opt.quick,2) +
    ' ＋ 長期 × ' + dec(1-opt.quick,2) + '<br>供給力の比較基準は' + foodStandards[p.target].name + '（' + foodStandards[p.target].pat +
    '）。代替不足の需要は1日' + s.ref +
    '個（収録料理での最多使用量 × 3）。他の食材得意1匹と指定きのみ担当の合計は' +
    dec(s.others) + '個／日。<br>長期 ＝（供給力 × ' + dec(opt.quality,2) +
    ' ＋ 代替不足 × ' + dec(1-opt.quality,2) + ' ＋ おてつだいボーナスの仲間分 ' + s.support + '、上限100）× 残りの伸び ' + dec(s.growth,2) +
    ' × 担当による調整 ' + dec(s.factor,2) +
    '。同じ姿のLv.' + p.L + 'で' + dec(s.base) + '個、Lv.' + p.ceiling + 'で' + dec(s.future) +
    '個。<br>短期は主食材の伸びと、今の鍋で作れる上位料理の材料を補う効果を育成費用で調整。' +
    'メインスキルのたね・サブスキルのたねの優先度は別に計算します。</p>' +
    potComparison(p.target) +
    p.opts.map((x,i) => scoreBar(x,p.detail.weights[i],'#798ca9')).join('') + silverDelta(p)
}

// 一覧専用。順位計算上の担当や手動指定は変えず、同じ役割の複数個体を残す。
function roleGroups(rows, berry) {
  const groups = new Map((berry ? berries : foodList).map(k => [k,[]]))
  for (const p of rows) {
    if (berry ? !p.berry : !p.supply) continue
    const key = berry ? p.b : p.target
    const now = berry ? p.today.berriesCount : p.supply.now
    const future = berry ? daily(p,p.ceiling,opt.bb).berriesCount : p.supply.future
    const done = berry ? p.L >= 70 && !p.steps : foodDone(p)
    const ready = done || (!p.steps && p.L >= 60 && now > 0)
    const {qualified,upgrade} = p.selection
    const manual = p.pick === key
    groups.get(key)?.push({p,now,future,done,ready,qualified,manual,upgrade})
  }
  for (const list of groups.values()) {
    list.sort((a,b) => b.ready-a.ready || (a.ready ? b.now-a.now : b.future-a.future) || a.p.i-b.p.i)
    const covered = list.some(x => x.ready || x.manual)
    const bestFuture = list.reduce((best,x) => !best || x.future > best.future ? x : best,null)
    for (const x of list) {
      x.training = x.done ? '育成完了' : x.ready ? '育成済み' : '育成途中'
      x.status = x.manual ? '厳選終了（手動）' : x.qualified ?
        (x.ready ? '厳選条件達成' : covered ? '追加候補' : '厳選終了候補') :
        x.upgrade.length ? 'サブスキルのたねで達成可能' : '条件未達'
      x.primary = x.ready || x.manual || x.qualified || x.upgrade.length || x === bestFuture || x === list[0]
    }
  }
  return groups
}

function selectionPanel(p) {
  const {checks,met,upgrade,route,upgradeRoute} = p.selection
  const id = p.berry ? 'berryPick' : 'foodPick'
  const type = route || (p.food ? p.pat + '型' : '')
  return '<section class="selectionCheck"><details><summary>厳選条件' + (type?'（'+type+'）':'') +
    ' ' + met + '/' + checks.length + '達成</summary>' +
    checks.map(c=>'<small class="' + (c.ok?'pass':'miss') + '">' + (c.ok?'✓ ':'× ') + c.label + '</small>' +
      (c.note ? '<small>' + c.note + '</small>' : '')).join('') +
    (upgrade.length ? '<p>サブスキルのたねで達成可能' + (upgradeRoute?'（'+upgradeRoute+'）':'') + '　' + upgrade.join('、') +
      '</p><small>対象枠の解放後に強化できます。サブスキルのたねの在庫や抽選結果は考慮していません。</small>' : '') +
    '</details><label><input type="checkbox" id="' + id + '" onchange="chooseRole(' + p.i + ',this.checked)"' +
    (p.pick?' checked':'') + '>この個体で厳選終了</label>' +
    (p.berry && p.pick ? '<small>同じきのみで複数匹を指定できます。</small>' : '') + '</section>'
}
function roleRow(x,berry) {
  const {p,now,future,status,ready,manual} = x
  const {rank, total} = overallRank(p)
  const species = p.steps ? p.orig + '（進化後 ' + p.name + '）' : p.orig
  const bfs = levels[p.ss.indexOf(0)]
  const info = berry ? (bfs ? 'きのみの数S Lv.'+bfs : 'きのみの数Sなし') : p.pat + ' ・ ' + itemLabel(p.b)
  return '<tr><td><span class="roleBadge' + (ready ? ' ready' : '') + '">' + x.training +
    '</span> ' + limitBadge(p) + ' <span class="roleBadge' + (manual || x.qualified ? ' ready' : ' pending') + '">' + status +
    '</span>' + (p.selection.route ? '<small class="routeLabel">'+p.selection.route+'</small>' : '') +
    '<button onclick="show(' + p.i + ')">' + name(p) + ' <span>Lv.' + p.L + '</span> ' +
    '<span class="roleRank">総合' + rank + '位／' + total + '匹中</span></button>' +
    '<small>' + (p.nick || p.steps ? species + '<br>' : '') + info + '</small></td>' +
    '<td>' + (berry && p.current && p.current.b !== p.b ? '<small>'+p.current.b+'</small>' : '') + dec(now) + '</td><td>' + dec(future) + '<small>Lv.' + p.ceiling + '</small></td></tr>'
}

// 表示専用。計算で使う食材・きのみの配列は並べ替えない。
const foodDex = 'ふといながねぎ あじわいキノコ とくせんエッグ ほっこりポテト とくせんリンゴ げきからハーブ マメミート モーモーミルク あまいミツ ピュアなオイル あったかジンジャー あんみんトマト リラックスカカオ おいしいシッポ ワカクサ大豆 ワカクサコーン めざましコーヒー ずっしりカボチャ つやつやアボカド ひとくちナッツ'.split(' ')
const berryDex = 'ノーマル ほのお みず でんき くさ こおり かくとう どく じめん ひこう エスパー むし いわ ゴースト ドラゴン あく はがね フェアリー'.split(' ').map(t=>berries[types.indexOf(t)])
function itemOrder(berry,sort) {
  const dex = berry ? berryDex : foodDex
  const energy = berry ? berryBase : ingredientBase
  const order = key => dex.includes(key) ? dex.indexOf(key) : dex.length
  const kana = new Intl.Collator('ja')
  return (a,b) => {
    if (sort === 'kana') return kana.compare(a,b)
    const diff = sort === 'asc' ? energy[a]-energy[b] : sort === 'desc' ? energy[b]-energy[a] : 0
    return diff || order(a)-order(b) || kana.compare(a,b)
  }
}
function visibleRoles(groups,berry,sort,filters) {
  const compare = itemOrder(berry,sort)
  const training = filters.filter(v=>['empty','trained','untrained'].includes(v))
  const selection = filters.filter(v=>['open','selected'].includes(v))
  return [...groups].filter(([,list])=>{
    const stage = !list.length ? 'empty' : list.some(x=>x.ready) ? 'trained' : 'untrained'
    const status = list.some(x=>x.manual || x.qualified) ? 'selected' : 'open'
    return (!training.length || training.includes(stage)) && (!selection.length || selection.includes(status))
  }).sort(([a],[b])=>compare(a,b))
}
function renderRoles(berry) {
  $('roleFood').setAttribute('aria-pressed',String(!berry))
  $('roleBerry').setAttribute('aria-pressed',String(berry))
  $('mealReport').hidden = berry || !all.length
  $('roleGuide').textContent = berry
    ? 'パラメーターで設定したきのみ得意の厳選条件を使います。Lv.60から育成済み、Lv.70で育成完了が目安です。'
    : '食材得意を主食材で分類します。Lv.60から育成済み、供給量がピークの95%に達したら育成完了が目安です。厳選条件を満たす個体は、担当がいれば追加候補として表示します。'
  const sort = $('roleSort').value
  const byEnergy = sort === 'asc' || sort === 'desc'
  const energyLabel = key => byEnergy ? '<small class="unitEnergy">1個 ' + (berry ? berryBase : ingredientBase)[key] + '</small>' : ''
  $('sortNote').hidden = !byEnergy
  $('sortNote').textContent = berry ? 'Lv.1のきのみ1個のエナジーで比較します（好み補正なし）。' : '料理に使う前の食材1個のエナジーで比較します。'
  const target = $('roleList')
  if (!all.length) {
    target.innerHTML = '<p>ボックスにポケモンを登録すると担当を確認できます。</p>'
    return
  }
  const groups = roleGroups(all,berry)
  const missing = [], tables = []
  const trained = [...groups.values()].filter(list=>list.some(x=>x.ready)).length
  const visible = visibleRoles(groups,berry,sort,roleFilters().map(input=>input.value))
  for (const [key,list] of visible) {
    if (!list.length) { missing.push(key); continue }
    const shown = list.filter(x=>x.primary || $('roleAll').checked)
    const title = key + (berry ? '（' + types[berries.indexOf(key)] + '）' : '')
    tables.push('<table aria-label="' + title + '"><thead><tr><th scope="col">' + itemLabel(key) +
      (berry ? '<span class="berryType">（' + types[berries.indexOf(key)] + '）</span>' : '') + energyLabel(key) +
      '</th><th scope="col">現在</th><th scope="col">育成後</th></tr></thead><tbody>' +
      shown.map(x=>roleRow(x,berry)).join('') + '</tbody></table>')
  }
  target.innerHTML = '<p class="roleCount">育成済み・完了　<b>' + trained + ' / ' + groups.size + ' 種</b>　表示 ' + visible.length + ' 種</p>' +
    (visible.length ? '' : '<p>該当する担当はありません。</p>') +
    '<div class="roleTables">' + tables.join('') + '</div>' +
    (missing.length ? '<div class="roleMissing"><b>担当なし（' + missing.length + '種）</b><ul>' +
      missing.map(key=>'<li>'+itemLabel(key)+energyLabel(key)+'</li>').join('') + '</ul></div>' : '')
}

// 表示順だけを変更し、スコア計算や担当一覧の順序は維持する。
function supplyRows({sources,fixed},sort) {
  const compare = itemOrder(false,sort)
  const direction = sort === 'least' ? 1 : sort === 'most' ? -1 : 0
  return foodList.map(key=>{
    const first = sources[key][0]
    const amount = first?.today.food[key] ?? 0
    const pinned = fixed[key] ?? 0
    return {key,first,amount,pinned,total:amount+pinned}
  }).sort((a,b)=>direction*(a.total-b.total) || compare(a.key,b.key))
}
function supplyReport() {
  const select = all.filter(p => present(p).s.includes('食材セレクト')).map(nicks)
  const sort = $('supplySort').value
  const byEnergy = sort === 'asc' || sort === 'desc'
  $('foods').innerHTML = '<p>供給量は、その食材を最も多く集める食材得意1匹と、手動指定したきのみ担当の推定日量の合計です（個／日）。</p>' +
    (byEnergy ? '<p>エナジーは料理に使う前の食材1個分です。</p>' : '') +
    '<div class="scroll"><table><tr><th>食材</th><th>食材得意<wbr>の首位</th><th>指定<wbr>きのみ</th></tr>' +
    supplyRows(summary.supply,sort).map(({key,first,amount,pinned,total})=>{
      const detail = byEnergy ? 'エナジー ' + ingredientBase[key] : '合計 ' + dec(total)
      return '<tr><td>' + itemLabel(key) + '<small class="unitEnergy">' + detail + '</small></td><td>' +
        (first ? name(first) + '<small>' + dec(amount) + '</small>' : '―') +
        '</td><td>' + dec(pinned) + '</td></tr>'
    }).join('') + '</table></div><p>鍋 ' + cfg.pot + ' の上位料理　' +
    (summary.menu.map(r=>r[1]).join(' ／ ') || '該当なし') + '</p>' +
    (select.length ? '<p>食材セレクトの候補　' + select.join(' ／ ') +
      '<br>スキルで獲得する分は日量に含めていません。</p>' : '')
}

// #92：理由チップは総合点そのものではなく、採点済みの部品
// （代替不足・短期・長期・適性・目標／上限・予算）から生成する。
// 重み（短期／長期の比重）が変わっても部品は再利用できる。
// 低得点の理由区分（目標達成／上限到達／役割充足／資源不足）を
// 先に判定し、「育成目標達成」は肯定的に表示する。
function reasonChips(p) {
  const chips = []
  // 同じ評価軸からは最大1個だけ採用する。強い表現を満たす軸では
  // 弱い表現（「やや〜」等）を重ねて出さない。
  const axes = new Set()
  const add = (label, kind, axis) => {
    if (chips.length < 3 && !axes.has(axis)) {
      axes.add(axis)
      chips.push({label, kind})
    }
  }
  const state = trainingState(p)
  if (state === 'limit') add('指定上限に到達', 'done', 'goal')
  else if (state === 'goalDone') add('育成目標達成', 'good', 'goal')
  // 育成目標を達成した個体に資源不足や短期の伸びを付けると未完了・
  // 配分候補のように読めるため、到達時はそれらを出さない。
  if (state === 'training' && p.L < p.ceiling && !(p.afford || []).length)
    add('資源不足で今は上げられない', 'warn', 'budget')
  if (p.gap >= 70) add('役割が手薄', 'good', 'gap')
  else if (p.gap <= 25) add('同じ役割が充足', 'warn', 'gap')
  if (state === 'training' && p.short >= 70) add('今の資源で伸びやすい', 'good', 'short')
  if (p.long >= 70) add('長期で伸びる', 'good', 'long')
  if (p.q >= 80) add(p.supply ? '供給力が高い' : '適性が高い', 'good', 'q')
  // 部品が中程度でも理由が読めるよう、しきい値を下げて補う。
  // すでに理由が出ている軸は補わない（add の軸判定で防ぐ）。
  if (chips.length < 3) {
    if (p.gap >= 55) add('役割はやや手薄', 'good', 'gap')
    else if (p.gap <= 40) add('同じ役割がやや充足', 'warn', 'gap')
    if (state === 'training' && p.short >= 55) add('短期でも伸びる', 'good', 'short')
    else if (state === 'training' && p.short <= 25 && p.long > p.short) add('短期は控えめ', 'warn', 'short')
    if (p.long >= 55) add('長期の伸びが見込める', 'good', 'long')
    if (p.q >= 65) add(p.supply ? '供給力は高め' : '適性は高め', 'good', 'q')
  }
  if (chips.length < 2)
    add(p.long >= p.short ? '長期寄りの評価' : '短期寄りの評価', 'info', 'weight')
  return chips
}
function reasonChipsHTML(p) {
  const chips = reasonChips(p)
  if (!chips.length) return ''
  return '<p class="reasonChips" aria-label="この順位の主な理由">' +
    chips.map(c => '<span class="reasonChip ' + c.kind + '">' + c.label + '</span>').join('') + '</p>'
}
// 全体順位は手持ち全体（絞り込み前）での総合順。同点は同順位。
function overallRank(p) {
  return {rank: 1 + all.filter(x => x.lv > p.lv).length, total: all.length}
}
function scoreHead(p) {
  const {rank, total} = overallRank(p)
  const state = trainingState(p)
  const note = state === 'goalDone'
    ? '<small class="allocationNote">長期目標に到達済みのため、配分案の対象外です</small>'
    : state === 'limit'
      ? '<small class="allocationNote">指定上限に到達済みのため、配分案の対象外です</small>' : ''
  return '<p class="overallRank">総合順位 <b>' + rank + '位</b>／' + total + '匹中' +
    '<small>短期' + Math.round(opt.quick * 100) + '%・長期' +
    Math.round((1 - opt.quick) * 100) + '%の相対評価</small>' + note + '</p>' +
    reasonChipsHTML(p)
}
function rankReason(p) {
  if (atLimit(p)) return '設定した育成上限に達しました。レベル育成の配分対象外で、レベル育成は0点です。スキルのたねは引き続き評価します。'
  const prefix = goalDone(p)
    ? '長期目標Lv.' + p.goal + 'に到達済みです。レベル育成の配分対象ではなく、現在の役割を維持する参考評価です。' +
      '点数が残っていても、目標到達済みのため新規のレベル配分からは除外されます。たね投資とは別軸です。'
    : ''
  if (p.L >= 70) return prefix + 'レベル上限に達しているため、レベル育成の優先度は0点です。'
  if (p.supply) return prefix + supplyReason(p)
  if (p.food) return prefix + '主食材の供給量を算出できません。食材構成を確認してください。'
  if (p.power) {
    return prefix + (p.missingBerry
      ? p.kind + 'タイプで、きのみが得意なLv.60以上の仲間がほかにいないため、育成の優先度が上がっています。'
      : p.b + 'を集めるLv.60以上のきのみ得意がほかにいるため、育成の優先度は控えめです。')
  }
  const roleName = '「' + p.r + '」'
  if (!p.peers.length) return prefix + roleName + 'の担当候補は、この個体だけです。'
  if (p.boostInfo) return prefix + '「おてつだいブースト」は、事前に貯める場合と' + p.kind + 'タイプの仲間と使う場合の両方で評価しています。'
  return prefix + roleName + 'を担える仲間がほかにもいます。仲間のレベルやスキルが育つほど、この個体の優先度は下がります。'
}
function scoreBar(label, value, color) {
  return '<div class="scale"><span>' + label +
    '</span><div><div style="width:' + clamp(value,0,100) + '%;background:' +
    color + '"></div></div><b>' + dec(value,0) + '</b></div>'
}
function rankGraph(p) {
  const budget = trainingState(p) === 'training' && p.L < p.ceiling && !p.afford.length && opt.quick > 0
    ? '<small>今の予算ではレベルを上げられないため、短期は0点です。</small>' : ''
  return '<h3>なぜこの順位？</h3><p class="reason">' + rankReason(p) + budget + '</p>'
}
function scoreBars(p) {
  const quality = p.supply ? '供給力' : '個体適性'
  const help = [[quality, p.supply ? 18 : 11], ['代替不足',10], ['短期',5], ['長期',6], ['総合',3]]
  return scoreBar(quality,p.q,'#197964') +
    scoreBar('代替不足',p.gap,'#197964') +
    scoreBar('短期',p.short,'#457bb8') +
    scoreBar('長期',p.long,'#457bb8') +
    scoreBar('総合',p.lv,'#197964') +
    '<details class="scoreHelp"><summary>各スコアの見方</summary>' +
    help.map(([label,i])=>'<p><b>' + label + '</b>　' + tips[i] + '</p>').join('') + '</details>'
}
function breakdown(p) {
  if (p.supply) return supplyBreakdown(p)
  let d = p.detail
  return (
    scoreBars(p) + '<p>' +
    p.why +
    '。' +
    (p.peers.length
      ? '比較相手は ' +
        p.peers
          .slice(0, 3)
          .map((x) => nicks(x))
          .join('、') +
        '。'
      : '同じ基準の競合なし。') +
    '</p>' +
    '<p class="note">総合 ' +
    p.lv +
    ' ＝ 短期 ' +
    p.short +
    ' × ' +
    dec(opt.quick, 2) +
    ' ＋ 長期 ' +
    p.long +
    ' × ' +
    dec(1 - opt.quick, 2) +
    '（丸め）<br>基準点 ' +
    dec(d.base) +
    ' ＝（適性 ' +
    p.q +
    ' × ' +
    dec(opt.quality, 2) +
    ' ＋ 不足 ' +
    p.gap +
    ' × ' +
    dec(1 - opt.quality, 2) +
    '）× 島補正 ' +
    dec(d.fit, 3) +
    '<br>役割補正 ×' +
    dec(d.impact, 3) +
    '　' +
    (p.best ? '短期効率の加点 ＋' + dec(d.eff) : '予算内のレベル上昇なし') +
    '</p>' +
    '<details><summary>式とたねの内訳</summary><p>短期 ＝ （基準点 × 0.73 ＋ 効率加点）× 役割補正 × ' +
    dec(d.low, 2) +
    '（成長が小さい時は減点）。長期 ＝ 基準点 × 役割補正 × ' +
    dec(d.end, 2) +
    '（目標到達で減点）。各点は0～100に丸めます。</p><p>メインスキルのたね ' +
    p.gold +
    '点 ＝ ' +
    (p.need && num('g')
      ? '（基準点 × 0.76 ＋ 22）× 役割補正 × 得意係数 ' +
        dec(d.goldType, 2) +
        ' × 在庫係数 ' +
        dec(d.goldBudget, 2)
      : p.need
        ? '在庫なし'
        : '目標達成見込み') +
    '</p><p>サブスキルのたね ' +
    p.silver +
    '点　' +
    (p.opts.length
      ? '候補平均 ' +
        dec(d.av) +
        ' × 0.49 ＋ 当たり確率 × 35 ＋ 基準点 × 0.16 に、役割・在庫・候補価値の補正 ×' +
        dec(d.silverFactor, 3) +
        ' を適用。60以上を当たりと仮定。'
      : '今は使用不可') +
    '</p></details>' +
    '<p><b>サブスキルのたねの抽選候補と価値</b></p>' +
    (p.opts.map((x, i) => scoreBar(x, d.weights[i], '#798ca9')).join('') || '対象なし') +
    silverDelta(p) +
    (p.berry
      ? '<p>きのみ得意は速度を優先。所持数やスキレベが増えても、通常のきのみ回収速度は上がりません。</p>'
      : '') +
    (p.boostInfo
      ? '<p class="note">おてブ貯めの不足 ' +
        dec(p.boostInfo.bank, 0) +
        ' ／ オンフィールドの不足 ' +
        dec(p.boostInfo.field, 0) +
        '<br>同タイプ' +
        opt.types +
        '種の想定で、現在のSLvなら1匹あたり1回＋' +
        boosts[p.S - 1][opt.types - 1] +
        '回。編成比較では実際の種数に切り替えます。</p>'
      : '')
  )
}
const $ = (id) => document.getElementById(id),
  esc = (x) => String(x).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;'),
  num = (id) => Math.max(0, Math.floor(+$(id).value || 0)),
  fmt = (x) => x.toLocaleString('ja-JP')
let raw = '',
  label = '',
  all = [],
  view = [],
  budgets = {},
  keys = ['lv', 'gold', 'silver'],
  titles = ['総合', 'メイン種', 'サブ種'],
  colors = ['#168579', '#c38a19', '#6285bd']
let name = (p) => esc(p.nick || p.orig),
  familyName = (p) => '<span class="familyName">' + candyDot(p.fam) + '<span>' + name(p) + '</span></span>',
  dest = (p) => p.orig + (p.steps ? ' → ' + p.name : p.keepForm ? '（進化なし）' : ''),
  job = (p) => (p.food ? p.target : p.berry ? p.b : p.r)
let ext = '',
  currentExt = ''
function settings() {
  // 島の週割り振り（#13）を採点シナリオへ一般化する。各シナリオは
  // 重み（割り振り比率）・好物集合・時間補正を持ち、fit・日量・
  // 競合はこの加重平均で計算する。未割り振りはワカクサ通常
  // （週替わり好物の中立な島）だけのシナリオとして扱い、
  // 従来の均等評価と一致させる。
  const weeks = fieldPlanWeeks()
  const total = weeks.reduce((sum, w) => sum + w, 0)
  const warnings = []
  // 重複・候補外の警告は、設定した好物選択欄の直下にも出す（見落とし防止）。
  for (const def of fieldDefs.filter(def => def.ex)) {
    const node = $('favWarn-' + def.id)
    if (node) node.textContent = ''
  }
  const scenarios = total
    ? fieldDefs.flatMap((def, i) => {
        if (!(weeks[i] > 0)) return []
        let fav = def.berries || null
        if (def.ex) {
          // 未指定・部分指定の欄は抽選の条件付き期待値で評価する
          // （#13 PR2）。重複・候補外の指定だけは未指定として扱い、
          // その旨を知らせる。保存値は書き換えない。
          const values = fieldFavIds(def.id).map(id => $(id).value)
          const favDist = exFavDistribution(def, values)
          if (favDist.invalid) {
            const warning = def.name +
              'の好物指定に重複または候補外があるため、その欄は' +
              '未指定として抽選の期待値で評価します。'
            warnings.push(warning)
            const node = $('favWarn-' + def.id)
            if (node) node.textContent = warning
          }
          return [{ def, weight: weeks[i] / total,
            fav: favDist.specified, favDist }]
        }
        return [{ def, weight: weeks[i] / total, fav }]
      })
    : [{ def: fieldDefs[0], weight: 1, fav: null }]
  const multi = num('mode')
  const favUnion = [...new Set(scenarios.flatMap(x =>
      x.def.ex && x.fav ? x.fav : []))]
  const favExpected = scenarios.some(x => x.def.ex && !x.favDist?.complete)
  cfg = {
    scenarios,
    // EX分だけの重みと好物の和集合。競合など従来EX比率で
    // 表していた補正の一般化に使う。
    exWeight: scenarios.reduce((sum, x) => sum + (x.def.ex ? x.weight : 0), 0),
    favUnion,
    // EX好物に未確定の欄があり、抽選期待値で評価しているか。
    favExpected,
    // 条件表示の補足。期待値が効いているときだけ付け、3種確定時は付けない。
    favNote: favExpected
      ? favUnion.length ? '（好物指定・未指定分は抽選期待値）' : '（好物は抽選期待値）'
      : favUnion.length ? '（好物指定）' : '',
    planText: total
      ? fieldDefs.flatMap((def, i) => weeks[i] > 0
          ? [def.name + (Math.round(weeks[i] * 100) / 100) + '週'] : [])
          .join('・')
      : '未割り振り（均等）',
    warn: warnings.join(' '),
    multi,
    limit: Math.min(7, Math.max(1, num('days'))) * (multi === 5 ? 500 : multi === 4 ? 50 : 0),
    use: num('use'),
    shards: $('shards').value === '' ? Infinity : num('shards'),
    strict: $('strictShards').checked,
    meal: +$('meal').value,
    pot: Math.ceil((num('pot') + num('plus')) * ($('camp').checked ? 1.5 : 1)),
  }
  syncBoostCap()
  syncBoostQuick()
}
// EX島の好物選択肢。シアンEXのメインはシアンの好物3種だけ
// （fieldDefs の mainBerries が正）。
for (const def of fieldDefs.filter(def => def.ex)) {
  fieldFavIds(def.id).forEach((id, i) => {
    $(id).add(new Option(i ? 'サブ' + i : 'メイン未指定', ''))
    const options = i === 0 && def.mainBerries ? def.mainBerries : berries
    options.forEach(b => $(id).add(new Option(
      b + ' / ' + types[berries.indexOf(b)], b)))
  })
}
async function decodeFile(f) {
  let buf = await f.arrayBuffer()
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buf)
  } catch {
    return new TextDecoder('shift_jis').decode(buf)
  }
}
const cancelBoxFile = textFileInput('file','err',async (file,active) => {
  const text = await decodeFile(file)
  if (!active()) return
  ext = file.name.split('.').pop().toLowerCase()
  $('paste').value = text
  $('err').textContent = ''
}, () => {
  $('paste').value = ext = ''
  $('formChoices').replaceChildren()
})
// 閉じた直後にドロップで開き直した場合、遅れて届くcloseで読み込みを止めない。
$('importer').addEventListener('close', () => { if (!$('importer').open) cancelBoxFile() })
// 空ボックス案内へのドロップも、ボックス管理・読込と同じ検証・確認手順を通す。
bindDropZone($('emptyBox'), files => {
  if (!files.length) return
  if (!$('importer').open) $('importer').showModal()
  cancelBoxFile.accept(files)
})
$('paste').oninput = () => {
  cancelBoxFile()
  $('err').textContent = ext = ''
  $('formChoices').replaceChildren()
}
function readBox(txt, title, format = title === '入力データ' ? ext : currentExt, internal = false, picks = [], keepForms = [], slots = null, limits = []) {
  let rows, bad, pending
  const choices = {}
  if (!internal)
    for (const el of document.querySelectorAll('#formChoices select'))
      choices[el.dataset.row] = Number(el.value)
  try {
    ;({ rows, bad, pending } = unpack(txt, $('evo').checked, format, choices, keepForms, limits))
  } catch (e) {
    $('err').textContent = e.message
    return
  }
  if (pending.length) {
    const area = $('formChoices')
    for (const { index, keys, nick } of pending) {
      if (area.querySelector('[data-row="' + index + '"]')) continue
      const label = document.createElement('label'),
        select = document.createElement('select')
      label.textContent = index + 1 + '行目 ' + nick + ' '
      select.dataset.row = index
      select.add(new Option(db[keys[0]][0] + ' の版を選択', ''))
      for (const key of keys) select.add(new Option(formLabel(key), key))
      label.append(select)
      area.append(label)
    }
    $('err').textContent =
      '同名の個体があります。各行の版を選び、もう一度読み込んでください。判別できない場合はTXTをご利用ください。'
    Array.from(area.querySelectorAll('select'))
      .find((el) => !el.value)
      ?.focus()
    return false
  }
  if (!rows.length && !(internal && txt === '')) {
    $('err').textContent = '読み込めません。「個体値計算機 for ポケモンスリープ」から書き出した TXT・CSV・TSV、または本チェッカーで保存した個体の TXT を選んでください。'
    return
  }
  if (
    title === '入力データ' &&
    !internal &&
    all.length &&
    !confirm('現在の' + all.length + '匹を入力データで置き換えますか？')
  )
    return false
  if (
    title === '入力データ' &&
    !internal &&
    bad.length &&
    !confirm(bad.length + '行を読み込めません。正常な' + rows.length + '匹のみで置き換えますか？')
  )
    return false
  // 再評価でも選択したフォームを維持するため、取り込み後はTXT形式を正本とする。
  if (!internal) {
    txt = rows.map((p) => p.source).join('\n')
    rows.forEach((p, i) => {
      p.i = i
      if (p.current) p.current.i = i
    })
    format = 'txt'
  }
  currentExt = format
  settings()
  tune()
  let changed = txt !== raw
  if (txt !== raw) {
    budgets = {}
    appliedFilter = emptyFilter()
    syncFilterInputs()
  }
  raw = txt
  label = title
  if (!bad.length) rows.forEach((p,i) => {
    if (picks[i] === pickKey(p) && picks[i]) p.pick = picks[i]
    else if (p.berry && berries.includes(picks[i])) p.pick = p.b
  })
  all = rank(rows, num('g'), num('z'))
  const berryRule = readPolicies().berry
  for (const p of all) if (p.berry) p.selection = selectionResult(p,berryRule)
  populate(changed || !internal, !bad.length && Array.isArray(slots) && slots.length === 5 ? slots : null)
  updateCoverage()
  $('results').hidden = !all.length
  $('emptyBox').hidden = !!all.length
  // ブーストの種類・日数は右のクイック切替に統合し、条件表示では重複させない。
  $('boxConditions').textContent = cfg.warn || ('メイン種 ' + num('g') + '　サブ種 ' + num('z') + '　鍋 ' + cfg.pot + '　島 ' + cfg.planText + (cfg.favExpected ? cfg.favNote : '') + ($('camp').checked ? '　キャンプ中' : ''))
  $('stats').textContent = title + '　' + all.length + ' 匹'
  $('status').textContent = bad.length ? '未対応・不正な行を除外 → ' + bad.join(', ') + ' 行目' : ''
  $('err').textContent = ''
  report()
  $('importer').close()
  draw()
  return true
}
// id は現在の姿の図鑑番号、f はフォーム番号。フォーム違いは通常の姿の直後に置く。
const dexCompare = (a, b) => a.id - b.id || a.f - b.f
// 並び順は表示設定として別キーに保存する。設定JSONやパラメーター初期化には含めない。
// 方向は並び順の種類ごとに覚える。既定は評価系とレベル順が降順、図鑑番号・名前・登録順が昇順。
const sortDefaultDir = (k) => (['i', 'dex', 'name'].includes(k) ? 'asc' : 'desc')
let sortDirs = {}
const sortDir = (k = $('sort').value) => sortDirs[k] || sortDefaultDir(k)
function saveSort() {
  // 低重要度のため単一キー書き込みだけ通し、失敗は無言で画面内保持。
  storageWrite(store5 + ':sort', $('sort').value)
  storageWrite(store5 + ':sortDirs', JSON.stringify(sortDirs))
}
function restoreSort() {
  try {
    const saved = storageRead(store5 + ':sort').value
    const values = [...$('sort').options].map((o) => o.value)
    if (saved && values.includes(saved)) $('sort').value = saved
    const dirs = JSON.parse(storageRead(store5 + ':sortDirs').value)
    if (dirs && typeof dirs === 'object')
      for (const k of values) if (dirs[k] === 'asc' || dirs[k] === 'desc') sortDirs[k] = dirs[k]
  } catch {}
}
function toggleSortDir() {
  const k = $('sort').value
  sortDirs[k] = sortDir(k) === 'asc' ? 'desc' : 'asc'
  saveSort()
  draw()
}
function updateSortDirButton() {
  const button = $('sortDir')
  if (!button) return
  const dir = sortDir()
  button.textContent = dir === 'asc' ? '▲' : '▼'
  const label = '昇順／降順の切り替え（現在：' + (dir === 'asc' ? '昇順' : '降順') + '）'
  button.setAttribute('aria-label', label)
  button.title = label
}

// 検索・絞り込み（#72）。適用済み条件と、ダイアログ内の仮編集を分ける。
// タイプは評価時の姿（進化想定先。「進化させない」は今の姿）の
// きのみから決まる。採点や登録種は書き換えない。
const evalType = (p) => types[berries.indexOf(p.b)]
const emptyFilter = () => ({ q: '', types: new Set(), d: '' })
let appliedFilter = emptyFilter(), draftFilter = emptyFilter()
const matchesFilter = (p, f) =>
  (!f.d || p.d === f.d) &&
  (!f.types.size || f.types.has(evalType(p))) &&
  [p.nick, p.orig, dest(p), p.s, p.b, job(p), p.ings, p.pat, names[p.N], ...p.ss.map((j) => subs[j])]
    .join(' ').toLowerCase().includes(f.q.trim().toLowerCase())
const filterActive = (f = appliedFilter) => !!(f.q.trim() || f.types.size || f.d)
function syncFilterInputs() {
  $('q').value = appliedFilter.q
  $('d').value = appliedFilter.d
}
function updateExportList() {
  const k = $('sort').value
  const label = $('sort').selectedOptions?.[0]?.textContent || ''
  const scoreSort = ['lv','short','long','gold','silver','delta','gap','q','level'].includes(k)
  const dirText = scoreSort
    ? (sortDir(k) === 'desc' ? '高い順' : '低い順')
    : (sortDir(k) === 'asc' ? '昇順' : '降順')
  $('exportCount').textContent = view.length + '匹'
  $("exportSortLabel").textContent = label + '・' + dirText
  $('exportCsv').disabled = $('exportTsv').disabled = !view.length
  $('exportListNote').textContent = view.length ? '' :
    '絞り込み結果が0匹のため出力できません。条件を変えてください。'
}
function draw() {
  $('plan').textContent = ''
  updateSortDirButton()
  let k = $('sort').value
  // 既定方向と逆なら、同順位の並びも含めてちょうど逆順にする。
  const dirFactor = sortDir(k) === sortDefaultDir(k) ? 1 : -1
  view = all
    .filter((p) => matchesFilter(p, appliedFilter))
    .sort(
      (a, b) =>
        dirFactor *
        (k === 'i'
          ? a.i - b.i
          : k === 'dex'
            ? dexCompare(a, b) || b.L - a.L || a.i - b.i
            : k === 'level'
              ? b.L - a.L || dexCompare(a, b) || a.i - b.i
              : k === 'name'
                ? (a.nick || a.orig).localeCompare(b.nick || b.orig, 'ja') ||
                  dexCompare(a, b) ||
                  b.L - a.L ||
                  a.i - b.i
                : b[k] - a[k] || b.q - a.q || a.i - b.i),
    )
  $('count').textContent = view.length + '匹'
  $('weightNote').textContent = '総合は短期' + Math.round(opt.quick * 100) + '%・長期' + Math.round((1 - opt.quick) * 100) + '%'
  $('filterState').textContent = filterActive() ? '絞り込み中' : ''
  $('openFilter').classList.toggle('active', filterActive())
  updateExportList()
  $('cards').innerHTML = keys
    .map((key, i) => {
      // 総合の優先候補は配分判断用なので目標・上限到達を外す。
      // メイン種・サブ種はレベル育成と別軸のため従来どおり残す。
      const pool = key === 'lv' ? view.filter(x => !allocationExcluded(x)) : view
      let p = pool.reduce((a, b) => (!a || b[key] > a[key] ? b : a), null)
      // 補足は表示中の全員が目標・上限到達のときだけ付ける。
      // 育成途中の個体が0点で候補なしの場合に、到達済みのみと誤表示しない。
      const onlyDone = key === 'lv' && view.length > 0 && pool.length === 0
      return (
        '<article style="--c:' +
        colors[i] +
        '"><small>' +
        titles[i] +
        ' 優先候補</small>' +
        (p && p[key]
          ? '<b>' +
            name(p) +
            '　' +
            p[key] +
            ' 点</b>' +
            p.orig +
            ' ・ Lv.' +
            p.L +
            '　<button onclick="show(' +
            p.i +
            ')">詳細</button>'
          : '<b>対象なし</b>' + (onlyDone ? '<small>目標・上限到達済みのみ</small>' : '')) +
        '</article>'
      )
    })
    .join('')
  const compact = !$('allColumns').checked
  const metric = {short:'短期',long:'長期',gold:'メイン種',silver:'サブ種',gap:'代替不足',q:'適性',delta:'編成差'}[k]
  const scoreSort = ['lv','short','long','gold','silver','delta','gap','q'].includes(k)
  const ranks = new Map()
  if (scoreSort) {
    let rank = 0, prev = null
    ;[...view].sort((a, b) => b[k] - a[k]).forEach((p, i) => {
      if (p[k] !== prev) { rank = i + 1; prev = p[k] }
      ranks.set(p.i, rank)
    })
  }
  $('head').innerHTML =
    '<tr>' +
    (compact ? (scoreSort ? '<th class="colRank">順位</th>' : '') +
      col('個体',0,'i',k) +
      '<th class="colSpecies">ポケモン</th><th class="colLevel">レベル</th>' +
      '<th class="colSpec">とくい</th>' + col('総合',3,'lv',k) +
      (metric ? '<th class="colMetric">' + metric + '</th>' : '') : [
      '個体 / 進化想定',
      '現在',
      '役割',
      '総合',
      '編成差',
      '短期 / 効率Lv',
      '長期 / 目標Lv',
      '系統アメ / 到達Lv',
      'メイン種',
      'サブ種',
      '代替不足',
      '適性',
    ]
      .map((title, i) => {
        let key = ['i', '', '', 'lv', 'delta', 'short', 'long', '', 'gold', 'silver', 'gap', 'q'][i]
        return col(title, i, key, k)
      })
      .join('')) +
    '</tr>'
  $('list').innerHTML = view
    .map((p) => {
      let bar = (i) =>
        '<td><b>' + p[keys[i]] + '</b>' +
        '<i style="--w:' + p[keys[i]] + '%;--c:' + colors[i] + '"></i></td>'
      if (compact) {
        const extra = metric ? '<td class="colMetric">' + (k === 'delta' ? compareText(p) : p[k]) + '</td>' : ''
        const species = p.nick ? dest(p) : p.steps ? '→ ' + p.name : p.keepForm ? '進化なし' : ''
        return '<tr data-i="' + p.i + '" onclick="show(' + p.i + ')">' +
          (scoreSort ? '<td class="colRank">' + ranks.get(p.i) + '</td>' : '') +
          '<td class="colMon"><button>' + familyName(p) +
          '</button><small><span class="subStats">Lv.<span class="subLevel">' + p.L + '</span>' +
          '<span class="subSpec">・' + p.d + '</span></span>' +
          (species ? '<span class="subInfo">・' + species + '</span>' : '') +
          (limitText(p) ? '<span class="subInfo">・' + limitText(p) + '</span>' : '') +
          goalTag(p) + skillTag(p) + '</small></td>' +
          '<td class="colSpecies">' + dest(p) + limitBadge(p) + goalTag(p) + skillTag(p) + '</td>' +
          '<td class="colLevel">Lv.' + p.L + '</td>' +
          '<td class="colSpec"><span class="specBadge">' + p.d + '</span></td>' +
          bar(0).replace('<td>', '<td class="colTotal">') + extra + '</tr>'
      }
      return (
        '<tr data-i="' +
        p.i +
        '" onclick="show(' +
        p.i +
        ')"><td><button>' +
        familyName(p) +
        '</button><small>' +
        dest(p) + limitBadge(p) + goalTag(p) + skillTag(p) +
        '</small></td><td>Lv.' +
        p.L +
        '<small>SLv.' +
        p.S +
        '</small></td><td>' +
        itemLabel(job(p)) +
        '<small>' +
        p.d +
        ' ・ ' +
        p.pat +
        '</small></td>' +
        bar(0) +
        '<td>' +
        compareText(p) +
        '</td><td>' +
        p.short +
        ' 点<small>' +
        (allocationExcluded(p) ? '維持' :
          cappedChoice(p, p.afford) ? 'Lv.' + cappedChoice(p, p.afford).l + ' / ' + fmt(cappedChoice(p, p.afford).c) + '個' : '維持') +
        '</small></td><td>' +
        p.long +
        ' 点<small>Lv.' +
        p.goal +
        '</small></td><td>' +
        (p.have ?? '不明') +
        '<small>→ Lv.' +
        (p.afford.at(-1)?.l || p.L) +
        '</small></td>' +
        bar(1) +
        bar(2) +
        '<td>' +
        p.gap +
        '</td><td>' +
        p.q +
        '</td></tr>'
      )
    })
    .join('')
  const wrap = document.querySelector('.wrap')
  wrap.classList.toggle('compact',compact)
  wrap.scrollLeft = wrap.scrollTop = 0
}
function sortBy(k) {
  // 選択中の列ヘッダーを押したら方向を切り替え、別の列ならその種類の記憶済み／既定方向で並べる。
  if ($('sort').value === k) return toggleSortDir()
  $('sort').value = k
  saveSort()
  draw()
}
// 4項目の開閉だけをブラウザで共有。保存できない場合もこの画面内では保持する。
const detailKeys = ['scores','team','daily','costs']
function readDetailSections() {
  try {
    const saved = JSON.parse(storageRead(detailStorageKey).value)
    if (Array.isArray(saved) && saved.every(key => detailKeys.includes(key))) return new Set(saved)
  } catch {}
  return new Set()
}
$('info').addEventListener('toggle', e => {
  const key = e.target.dataset.section
  if (!detailKeys.includes(key) || e.target.open === openSections.has(key)) return
  if (e.target.open) openSections.add(key)
  else openSections.delete(key)
  storageWrite(detailStorageKey, JSON.stringify([...openSections]))
}, true)

function calculationSection(key, title, axis, body, preview = '') {
  return '<details class="calculation" data-section="' + key + '"' + (openSections.has(key) ? ' open' : '') +
    '><summary>' + title + '<small>' + axis + '</small>' + preview + '</summary>' + body + '</details>'
}
function calculations(p) {
  const now = '現在の姿　' + p.orig + ' Lv.' + p.L
  const axis = level => now + ' → 育成目標の姿　' + p.name + ' Lv.' + level
  const future = daily(p, p.goal, opt.bb, opt.gold ? Math.min(num('g'), p.need) : 0)
  const [label,field] = p.food ? ['通常食材数','ingr'] : p.berry ? ['きのみ個数','berriesCount'] : ['回収できる発動回数','triggers']
  return calculationSection('scores','スコア・たね内訳',now + ' → 評価時　' + p.name + ' Lv.' + p.ceiling,scoreDetails(p)) +
    calculationSection('team','編成比較',p.cmp ? axis(p.cmp.l) : now,teamDetails(p),teamSummary(p)) +
    calculationSection('daily','1日期待値',axis(p.goal),paceDetails(p,future),
      '<strong>' + label + '　' + dec(p.today[field],2) + ' → ' + dec(future[field],2) + '</strong>') +
    calculationSection('costs','レベル別コスト表',axis(p.goal),costDetails(p))
}
function show(i, full = false) {
  const p = all.find(x => x.i === i)
  if (!p) return
  editIndex = i
  $('info').dataset.full = String(full)
  $('info').innerHTML = overview(p) + (full ? calculations(p) :
    '<button class="wide" onclick="show(' + i + ',true)">詳しい計算を見る</button>') + externalTools(p)
  if (full && p.choices.length) calc(i)
  if (!$('detail').open) {
    $('detail').showModal()
    $('detail').scrollTop = 0
  }
}
function scoreDetails(p) {
  return '<p>' + dest(p) + ' ・ ' + itemLabel(p.b) + ' ／ ' + groups[p.field] + ' ・ 基準' + p.t +
    '秒</p><p>' + p.ings.split(' / ').map(itemLabel).join(' / ') + '</p><p>' +
    p.ss.map((j,k) => '<span class="' + (levels[k] <= p.L ? 'tag' : 'muted') + '">' +
      levels[k] + ' ' + subs[j] + '</span>').join('　') +
    '</p><p class="note">' + (p.supply ? '供給力 ' : '適性 ') +
    p.now +
    ' → ' +
    p.q +
    '（Lv.' + p.ceiling + '）　代替不足 ' +
    p.gap +
    '<br>' +
    p.why +
    '<br>EX時間 ×' +
    dec(p.time, 3) +
    '　短期 ' +
    p.short +
    ' 点 ／ 長期 ' +
    p.long +
    ' 点<br>競合例　' +
    (p.peers
      .slice(0, 4)
      .map((x) => name(x) + ' Lv.' + x.L)
      .join('、') || 'なし') +

    '</p>' +
    '<p><b>メインスキルのたね ' +
    p.gold +
    ' 点</b>　' +
    p.s +
    ' ' +
    p.S +
    ' / ' +
    p.max +
    '　進化＋' +
    p.steps +
    '、今後のサブ＋' +
    p.future +
    ' を見込み、残り <strong>' +
    p.need +
    ' 個</strong>' +
    (p.alt ? '<br>同じ役割の比較候補　' + name(p.alt) + '（' + p.alt.name + '）' : '') +
    '</p><p><b>サブスキルのたね ' +
    p.silver +
    ' 点</b>　' +
    (p.opts.join('、') || '現在の対象なし') +
    '</p>' +
    (p.opts.length
      ? '<small>各候補が等確率と仮定。手持ち内で下記の候補価値60以上を1回以上引く確率 ' +
        Math.round(p.odds * 100) +
        '%。</small>'
      : '') +
    breakdown(p) + evolutions(p)
}
function costDetails(p) {
  const i = p.i
  return '<h3>長期 Lv.' +
    p.goal +
    '　' +
    (trainingState(p) === 'goalDone' ? '維持（達成済み）' :
      trainingState(p) === 'limit' ? '維持（指定上限到達）' :
      p.end
      ? fmt(p.end.c) + '個' + (p.end.evo ? '（うち進化 ' + p.end.evo + '個）' : '') + ' / ゆめのかけら ' + fmt(p.end.h)
      : '維持') +
    '</h3><p>' +
    candyDot(p.fam) + p.fam +
    ' ' +
    (p.have ?? '不明') +
    '個 ＋ ' +
    p.kind +
    '換算 ' +
    p.unit +
    '個 ＋ ばんのう換算 ' +
    p.univ +
    '個</p>' +
    (p.free
      ? '<p>' + (p.free.l > p.goal
          ? '参考：効率最高 Lv.' + p.free.l + '（長期目標を超えるため通常の配分対象外）'
          : '予算無制限で効率最高 Lv.' + p.free.l) +
        '　長期目標への不足 ' +
        (p.total == null ? '不明' : Math.max(0, (p.end?.c || 0) - p.total) + '個') +
        '</p>'
      : '') +
    (p.best && p.best.l > p.goal
      ? '<p class="note">短期点には長期目標を超える育成の効率も含みます。配分案では長期目標までで止めます。</p>' : '') +
    (p.choices.length
      ? '<label>この個体に使えるアメ <input type="number" min="0" id="candy" placeholder="無制限" value="' +
        (budgets[i] ?? p.total ?? '') +
        '" oninput="calc(' +
        i +
        ')"> 個</label><div id="budget"></div><small>経験値タイプ ' +
        [600, 900, 1080, 1320][p.type] +
        ' ／ 現在Lv内のEXPは0。' +
        (p.evoCandy
          ? 'アメ累計の進化分（最大' + p.evoCandy + '個）は進化可能レベル到達行から加算します（レベル条件のない進化は全行に含みます）。進化アイテム・つながりのヒモ・睡眠時間等の条件は別途必要です。' +
            (p.evoSteps || [])
              .filter(([level]) => level > 0 && level <= p.L)
              .map(([, candy, next]) => db[next][0] + 'へは既に進化可能です（アメ' + candy + '個）。')
              .join('')
          : '進化分のアメはありません。') +
        '</small><div style="max-height:32vh;overflow:auto"><table class="costTable"><thead><tr><th>到達Lv</th><th>アメ累計</th><th>うちブースト</th><th>ゆめのかけら累計</th><th>解放・節目</th></tr></thead><tbody id="cost"></tbody></table></div>'
      : '')
}
function calc(i) {
  let p = all.find((x) => x.i === i),
    c = $('candy').value === '' ? Infinity : num('candy')
  budgets[i] = isFinite(c) ? c : ''
  let ok = p.choices.filter((x) => x.c <= c && x.h <= cfg.shards),
    best = allocationExcluded(p) ? null : cappedChoice(p, ok)
  $('budget').innerHTML = allocationExcluded(p)
    ? (trainingState(p) === 'limit'
        ? '指定上限到達のため、予算内推奨は現在のレベルを維持です'
        : '長期目標到達済みのため、予算内推奨は現在のレベルを維持です')
    : best
    ? '到達上限 Lv.' +
      ok.at(-1).l +
      '　<strong>予算内推奨 Lv.' +
      best.l +
      ' ／ ' +
      fmt(best.c) +
      '個</strong>'
    : ok.length ? '予算内で短期の推奨先なし' : '次のLvまでアメ不足 ' +
      Math.max(0, p.choices[0].c - c) +
      '個 ／ ゆめのかけら不足 ' +
      Math.max(0, p.choices[0].h - cfg.shards)
  $('cost').innerHTML = p.choices
    .map((x) => {
      // 解放・節目：サブスキル解放・食材枠と、そのLvで可能になる進化を併記する。
      // 重なる場合はセル内で複数行にする。
      let notes = []
      let sub = subs[p.ss[levels.indexOf(x.l)]]
      if (sub) notes.push(sub)
      else if ([30, 60].includes(x.l)) notes.push('食材枠')
      if (x.l === p.goal && trainingState(p) === 'training') notes.push('長期目標')
      if (x.l > p.goal) notes.push('目標超過（参考）')
      for (let [level, candy, next] of p.evoSteps || [])
        if (level === x.l) notes.push(db[next][0] + 'へ進化可能（アメ' + candy + '個）')
      return (
        '<tr class="' +
        (x === best ? 'tag' : x.l > p.goal ? 'goalOver' : x.c > c ? 'muted' : '') +
        '"><td>' +
        x.l +
        (x === best ? ' ★' : '') +
        '</td><td>' +
        fmt(x.c) +
        '</td><td>' +
        x.boosted +
        '</td><td>' +
        fmt(x.h) +
        '</td><td>' +
        (notes.join('<br>') || '―') +
        '</td></tr>'
      )
    })
    .join('')
}

function report() {
  $('meta').textContent =
    cfg.warn ||
    '鍋 ' +
      cfg.pot +
      '　／　島 ' +
      cfg.planText +
      cfg.favNote +
      '　／　ブースト枠 ' +
      cfg.limit +
      ' 個' +
      (cfg.limit ? '（EXP ×2・ゆめのかけら ×' + cfg.multi + '）' : '') +
      '　／　ばんのう換算 ' +
      fmt(inventory.ばんのうS * 3 + inventory.ばんのうM * 20 + inventory.ばんのうL * 100) +
      ' 個'
  if (!$('rolesPanel').hidden) renderRoles(roleBerryMode)
  supplyReport()
}
function evolutions(p) {
  if (p.f || ![133, 280, 281, 79].includes(p.id)) return ''
  let old = summary,
    options = (p.id === 133 ? [134, 135, 136, 196, 197, 470, 471, 700] : p.id === 79 ? [80, 199] : [282, 475])
      .map((id) => {
        let v = [
          1 + 16 * id,
          p.L * 64 + 8192 * ['AAA', 'AAB', 'AAC', 'ABA', 'ABB', 'ABC'].indexOf(p.pat),
          4 * (Math.min(cap(db[id][6]), p.S + (p.id === 280 ? 2 : 1)) - 1) + 64 * p.N + 2048 * p.ss[0],
          p.ss[1] + 32 * p.ss[2] + 1024 * p.ss[3] + 32768 * p.mint,
          p.ss[4],
        ]
        let x = parse(
          btoa(String.fromCharCode(...v.flatMap((t) => [t & 255, t >> 8]).slice(0, 9))),
          p.i,
          false, p.levelLimit,
        )
        rank([...all.filter((y) => y !== p).map((y) => ({ ...y })), x], num('g'), num('z'))
        return {
          x,
          value: score(
            0.55 * x.gap +
              0.45 * x.q +
              40 * (1 / x.time - 1) * cfg.exWeight -
              (x.r === '食材補助' ? summary.coverage * 25 : 0),
          ),
        }
      })
      .sort((a, b) => b.value - a.value)
  summary = old
  return (
    '<p class="note">進化候補（不足55%・適性45%にEXと食材補正、性別・進化条件は要確認）<br>' +
    options.map(({ x, value }) => x.name + ' ' + value + '点 / ' + x.r).join('<br>') +
    '</p>'
  )
}
function allocate() {
  let bank = { ...inventory },
    cap = boostCap(),
    limit = cap,
    h = cfg.shards,
    used = 0,
    done = new Set(),
    list = []
  for (let p of view) {
    if (done.has(p.fam) || p.have == null || p.goal <= p.L || !p.lv) continue
    let keys = cfg.use
      ? [...[p.kind + 'S', p.kind + 'M'], ...(cfg.use === 2 ? ['ばんのうS', 'ばんのうM', 'ばんのうL'] : [])]
      : []
    let sizes = [4, 25, 3, 20, 100],
      cash = p.have + keys.reduce((s, k, i) => s + (bank[k] || 0) * sizes[i], 0)
    let x = pricing(p, limit, h)
      .filter((x) => x.l <= p.goal && x.c <= cash && x.h <= h)
      .at(-1)
    if (!x) continue
    let left = x.c - p.have,
      spend = []
    keys.forEach((k, i) => {
      if (left <= 0 || !bank[k]) return
      let n = Math.min(bank[k], Math.ceil(left / sizes[i]))
      bank[k] -= n
      left -= n * sizes[i]
      spend.push(k + '×' + n)
    })
    done.add(p.fam)
    h -= x.h
    used += x.h
    limit -= x.boosted
    list.push(
      '<tr><td>' +
        name(p) +
        '</td><td>' +
        p.L +
        ' → ' +
        x.l +
        '</td><td>' +
        fmt(x.c) +
        (x.evo ? '<br><small>うち進化 ' + x.evo + '</small>' : '') +
        '</td><td>' +
        x.boosted +
        '</td><td>' +
        fmt(x.h) +
        '</td><td>' +
        spend.join(' / ') +
        '</td></tr>',
    )
  }
  $('plan').innerHTML =
    '<p>' +
    list.length +
    '匹 ／ 使用したゆめのかけら ' +
    fmt(used) +
    ' ／ ブースト使用上限 ' +
    cap +
    '個（設定枠 ' +
    cfg.limit +
    '個）／ ブースト残り ' +
    limit +
    '個（在庫は変更しません）</p>' +
    (cap !== cfg.limit
      ? '<p class="note">個体詳細・短期点は設定枠前提です。かけら予算厳守がオンの場合は、使用上限とかけら予算のどちらかに先に達した時点でブーストが止まります。</p>'
      : '') +
    '<table><tr><th>個体</th><th>Lv</th><th>総アメ</th><th>ブースト</th><th>ゆめのかけら</th><th>変換</th></tr>' +
    list.join('') +
    '</table>'
}
function download(a, title, tsv = false) {
  let link = document.createElement('a')
  link.href = URL.createObjectURL(
    new Blob(
      [
        '\ufeff' +
          a
            .map((row) =>
              row
                .map(
                  (x) =>
                    '"' +
                    String(x ?? '')
                      .replace(/^\s*[=+@-]/, "'$&")
                      .replaceAll('"', '""') +
                    '"',
                )
                .join(tsv ? '\t' : ','),
            )
            .join('\r\n'),
      ],
      { type: 'text/plain' },
    ),
  )
  link.download = datedFile(title,tsv ? 'tsv' : 'csv')
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}
function save(tsv = false) {
  download(
    [
      [
        '登録名',
        '種',
        'Lv',
        '評価種',
        '役割',
        '型',
        '総合',
        '短期',
        '効率Lv',
        '長期',
        '目標Lv',
        '目標アメ',
        '目標までのゆめのかけら',
        '系統在庫',
        '到達Lv',
        '金種点',
        '金種残り',
        '銀種点',
        '抽選候補',
        '代替不足',
        '適性（育成上限時・食材得意は供給力）',
        '根拠',
        '通常食材/日',
        '発動/日',
        '比較役割',
        '基準',
        '入替時',
        '育成後',
        '指標',
      ],
      ...view.map((p) => [
        p.nick,
        p.orig,
        p.L,
        p.name,
        job(p),
        p.pat,
        p.lv,
        p.short,
        p.best?.l || p.L,
        p.long,
        p.goal,
        p.end?.c || 0,
        p.end?.h || 0,
        p.have,
        p.afford.at(-1)?.l || p.L,
        p.gold,
        p.need,
        p.silver,
        p.opts.join(' / '),
        p.gap,
        p.q,
        p.why,
        dec(p.today.ingr, 2),
        dec(p.today.triggers, 2),
        p.cmp?.r,
        p.cmp?.v0,
        p.cmp?.v1,
        p.cmp?.v2,
        p.cmp?.k,
      ]),
    ],
    '育成優先度',
    tsv,
  )
}
let itemKeys = Object.keys(inventory)
function openStock() {
  $('unknownOnly').checked = false
  $('stockRows').innerHTML = itemKeys
    .map(
      (k, i) =>
        '<label class="' +
        (inventory[k] == null ? 'warn' : '') +
        '">' +
        '<span class="candyName">' + candyDot(k) + esc(candyName(k)) + '</span>' +
        '<input id="inv' +
        i +
        '" type="number" min="0" placeholder="不明" value="' +
        (inventory[k] ?? '') +
        '"></label>',
    )
    .join('')
  $('stockMsg').textContent = $('scanMsg').textContent = $('stockFile').value = ''
  $('manualStatus').textContent = '手入力は自動保存。'
  stockTab('pokemon')
  $('stock').showModal()
  $('stock').scrollTop = 0
}
function updateStock(changes, manual = false) {
  for (const [key, value] of changes) {
    inventory[key] = value
    const input = $('inv' + itemKeys.indexOf(key))
    input.value = value ?? ''
    input.parentElement.classList.toggle('warn', value === null)
  }
  updateCandyTools(manual)
  refresh()
  persist5()
}
$('stockRows').onchange = (event) => {
  const input = event.target
  const key = itemKeys[Number(input.id.slice(3))]
  if (!input.validity.valid || !Number.isSafeInteger(Number(input.value))) {
    input.value = inventory[key] ?? ''
    $('manualStatus').textContent = '0以上の整数を入力してください。変更を取り消しました。'
    return
  }
  updateStock([[key, input.value === '' ? null : Number(input.value)]], true)
  $('manualStatus').textContent = $('storeMsg').textContent || '保存しました。'
}
let stockSession = 0
$('stock').addEventListener('close', () => stockSession++)
textFileInput('stockFile','stockMsg',async (f,active) => {
  const session = ++stockSession
  const msg = $('stockMsg')
  const changes = new Map()
  let skipped = 0
  try {
    const rows = table(await decodeFile(f), /tsv$/i.test(f.name) ? '\t' : ',')
    if (!active() || session !== stockSession || !$('stock').open || $('csvPanel').hidden) return
    for (const [k, v] of rows) {
      if (!k || k === '系統') continue
      if (itemKeys.includes(k) && v != null && /^\d*$/.test(v) && Number.isSafeInteger(Number(v)))
        changes.set(k, v === '' ? null : Number(v))
      else skipped++
    }
  } catch {
    if (!active() || session !== stockSession) return
    msg.textContent = '読み込めません。ファイルの形式を確認してください。'
    return
  }
  if (!changes.size) {
    msg.textContent = '読み込める在庫がありません。'
    return
  }
  const report = changes.size + '件を上書きしますか？' + (skipped ? '（対象外 ' + skipped + '行）' : '')
  if (!confirm(report)) {
    msg.textContent = '読み込みをキャンセルしました。'
    return
  }
  updateStock(changes)
  msg.textContent = $('storeMsg').textContent || changes.size + '件を保存しました。'
})
function refresh() {
  budgets = {}
  readBox(raw, label, currentExt, true, picks5(), keepForms5(), null, levelLimits5())
}
$('allColumns').oninput = draw
const typeOrder = 'ノーマル ほのお みず でんき くさ こおり かくとう どく じめん ひこう エスパー むし いわ ゴースト ドラゴン あく はがね フェアリー'.split(' ')
function renderFilterDraft() {
  $('q').value = draftFilter.q
  for (const button of document.querySelectorAll('#typeFilters button')) {
    const on = draftFilter.types.has(button.dataset.type)
    button.setAttribute('aria-pressed', on)
    button.textContent = (on ? '✓ ' : '') + button.dataset.type
  }
  for (const button of document.querySelectorAll('#specialtyFilters button')) {
    const on = draftFilter.d === button.dataset.d
    button.setAttribute('aria-pressed', on)
    button.textContent = (on ? '✓ ' : '') + button.dataset.d
  }
  $('filterApply').textContent =
    all.filter((p) => matchesFilter(p, draftFilter)).length + '匹を表示'
}
$('typeFilters').innerHTML = typeOrder.map((t) =>
  '<button type="button" data-type="' + t + '" aria-pressed="false">' + t + '</button>').join('')
for (const button of document.querySelectorAll('#typeFilters button'))
  button.onclick = () => {
    const t = button.dataset.type
    draftFilter.types.has(t) ? draftFilter.types.delete(t) : draftFilter.types.add(t)
    renderFilterDraft()
  }
$('specialtyFilters').innerHTML = ['きのみ', '食材', 'スキル', 'オール'].map((d) =>
  '<button type="button" data-d="' + d + '" aria-pressed="false">' + d + '</button>').join('')
for (const button of document.querySelectorAll('#specialtyFilters button'))
  button.onclick = () => {
    const d = button.dataset.d
    draftFilter.d = draftFilter.d === d ? '' : d
    renderFilterDraft()
  }
$('q').oninput = () => { draftFilter.q = $('q').value; renderFilterDraft() }
$('openFilter').onclick = () => {
  draftFilter = { q: appliedFilter.q, types: new Set(appliedFilter.types), d: appliedFilter.d }
  renderFilterDraft()
  $('filterDialog').showModal()
  $('q').focus()
}
$('filterDialogClose').onclick = () => $('filterDialog').close()
$('filterDialog').onclick = (e) => {
  // 背景（領域外）クリックは×・Escと同じくキャンセルとして閉じる。
  // 仮編集は適用されず、次に開いたときに適用済み条件から作り直される。
  const r = e.currentTarget.getBoundingClientRect()
  if (e.target === e.currentTarget &&
      (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom))
    e.currentTarget.close()
}
$("boxFilterClear").onclick = () => { draftFilter = emptyFilter(); renderFilterDraft() }
$('filterApply').onclick = () => {
  appliedFilter = { q: draftFilter.q, types: new Set(draftFilter.types), d: draftFilter.d }
  syncFilterInputs()
  $('filterDialog').close()
  draw()
  $('openFilter').focus()
}
$('filterDialog').addEventListener('close', () => syncFilterInputs())
$('sort').oninput = () => {
  saveSort()
  draw()
}
initPolicies()
for (let k of [
  'g',
  'z',
  ...settingGroups.field.split(' '),
  'evo',
  'pot',
  'plus',
  'camp',
  'meal',
  'mode',
  'days',
  'shards',
  'strictShards',
  'use',
])
  $(k).oninput = refresh

const tips = [
  '上段はニックネームまたは種名です。進化を想定する場合は下段に進化先を表示します。名前を押すと詳細が開きます。',
  '登録時のポケモンのレベルとメインスキルレベルです。',
  '育成で期待する主な働きです。食材型や担当きのみも確認できます。',
  '短期と長期の育成優先度を合成した100点満点の目安です。初期値は短期30%・長期70%です。',
  '他の4匹を固定して育成後の候補を入れたときの変化率。役割ごとに指標が違います。基準値が0なら実数差です。',
  '今の予算で効率よく育てられるほど高い点です。レベルを上げられないときは0点です。未入力の資源は無制限として計算します。',
  '資源の制限を外した場合の育成目標と優先度です。今すぐ上げる必要はありません。',
  '上段は進化系統で共有するアメ。下段は選択中の資源と予算で、この1匹だけに使ったときの到達レベルです。',
  'メインスキルのたねの優先度です。手持ち数、進化やサブスキルによる上昇を考慮します。',
  'サブスキルのたねの優先度です。今強化できる候補と当たりやすさを評価します。',
  '高いほど、同じ役割を任せられる育成済みの仲間が少ないと評価しています。',
  '育成上限（指定なしはLv.70）での評価です。食材得意は主食材の供給力、それ以外は性格・サブスキル・速度から見た適性です。育成費用は含みません。',
  '手動指定を先に確保し、自動枠は上から順に埋めます。他の指定枠と同じ個体や同時に編成できない特別なポケモンは候補から外れます。自動枠は再選出されます。',
  'きのみ系はきのみ得意、オール、きのみ技、または育成上限までにきのみの数Sがあるスキル得意です。複数の役割がある場合は役割を後から変更できます。',
  '回収なしの時間帯は途中でタップせず終了時にまとめて回収します。両方ともなしなら24時間の最後に1回です。所持上限0は無制限のため、主にスキルのストックに影響します。',
  '月4週のうちどの島に何週行くかを割り振ると、その比率で好物・おてつだい時間・競合を加重します。EX島では好物3種も指定できます（シアンEXのメインはシアンの好物3種だけ）。未割り振りなら全ての島を均等に評価します。',
  '鍋に入る料理のうち、基礎エナジー上位3品をジャンル別に選び、必要数から需要を計算します。',
  '各行は1匹だけに使った試算です。複数匹で共有する場合は配分案をご覧ください。',
  '育成上限時に1日に集める主食材を、食材別の基準と比較。90%を超える部分は100点に近づくほど緩やかに加点します。',
]
function hint(i, label='') {
  return (
    '<button type="button" class="hint" data-help="' +
    i +
    '" aria-label="' + (label ? label+'の説明' : '説明を表示') + '" aria-expanded="false">?</button>'
  )
}
let anchor = null,
  pinnedHelp = false,
  helpTop = 0
function closeHelp() {
  if (anchor) {
    anchor.setAttribute('aria-expanded', 'false')
    anchor.removeAttribute('aria-describedby')
  }
  anchor = null
  pinnedHelp = false
  $('bubble').hidden = true
}
function showHelp(btn, sticky = false) {
  if (!btn) return
  closeHelp()
  let pop = $('bubble')
  const host = btn.closest('dialog') || document.body
  if (pop.parentElement !== host) host.append(pop)
  anchor = btn
  pinnedHelp = sticky
  btn.setAttribute('aria-expanded', 'true')
  btn.setAttribute('aria-describedby', 'bubble')
  pop.textContent = tips[Number(btn.dataset.help)]
  pop.hidden = false
  let r = btn.getBoundingClientRect(),
    w = pop.offsetWidth,
    h = pop.offsetHeight
  helpTop = r.top
  pop.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px'
  pop.style.top = Math.max(8, r.bottom + h + 14 <= innerHeight ? r.bottom + 7 : r.top - h - 7) + 'px'
}
function wireHelp() {
  document.addEventListener('pointerover', (e) => {
    let b = e.target.closest('[data-help]')
    if (!pinnedHelp && b && e.pointerType === 'mouse')
      showHelp(b)
  })
  document.addEventListener('pointerout', (e) => {
    let b = e.target.closest('.hint')
    if (!pinnedHelp && b && !b.contains(e.relatedTarget)) closeHelp()
  })
  document.addEventListener('focusin', (e) => {
    if (e.target.matches('.hint') && !pinnedHelp) showHelp(e.target)
  })
  document.addEventListener('focusout', (e) => {
    if (e.target === anchor) closeHelp()
  })
  document.addEventListener('click', (e) => {
    let b = e.target.closest('.hint')
    if (!b || (b === anchor && pinnedHelp)) closeHelp()
    else showHelp(b, true)
  })
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && anchor) {
      e.preventDefault()
      closeHelp()
    }
  })
  // ボタンへ移動した直後に遅れて届くスクロール通知では説明を閉じない。
  document.addEventListener('scroll', () => {
    if (anchor && anchor.getBoundingClientRect().top !== helpTop) closeHelp()
  }, true)
  window.addEventListener('resize', closeHelp)
}
let roleBerryMode = false
$('roleFood').onclick = () => renderRoles(roleBerryMode = false)
$('roleBerry').onclick = () => renderRoles(roleBerryMode = true)
$('supplySort').onchange = supplyReport
$('roleSort').onchange = $('roleAll').onchange = () => renderRoles(roleBerryMode)
function roleFilters() {
  return [...document.querySelectorAll('#filterMenu input:checked')]
}
function toggleFilters(open) {
  $('filterMenu').hidden = !open
  $('filterToggle').setAttribute('aria-expanded',String(open))
}
function refreshFilters() {
  const labels = roleFilters().map(input=>input.parentElement.textContent.trim())
  const text = labels.join('、') || 'すべて'
  $('filterToggle').textContent = labels.length > 1 ? labels.length + '件選択中' : text
  $('filterToggle').setAttribute('aria-label','絞り込み ' + text)
  renderRoles(roleBerryMode)
}
$('filterMenu').onchange = refreshFilters
$('filterToggle').onclick = () => toggleFilters($('filterMenu').hidden)
$("filterClear").onclick = () => {
  for (const input of roleFilters()) input.checked = false
  refreshFilters()
}
$('filterClose').onclick = () => {
  toggleFilters(false)
  $('filterToggle').focus()
}
$('roleFilter').onkeydown = e => {
  if (e.key === 'Escape' && !$('filterMenu').hidden) $('filterClose').click()
}
function dismissFilters(e) {
  if (!$('filterMenu').hidden && !$('roleFilter').contains(e.target)) toggleFilters(false)
}
document.addEventListener('click',dismissFilters)
document.addEventListener('focusin',dismissFilters)

// #72：スマホ幅ではヘッダーの導線をメニューに格納する（広い画面では常時横並び）。
let shareMsgTimer = null
function clearShareMsg() {
  clearTimeout(shareMsgTimer)
  shareMsgTimer = null
  $('shareMsg').hidden = true
  $('shareMsg').classList.remove('success')
  $('shareMsgText').textContent = ''
  $('shareMsgClose').hidden = true
}
function showShareMsg(text, success) {
  clearShareMsg()
  $('shareMsgText').textContent = text
  $('shareMsg').classList.toggle('success', success)
  $('shareMsgClose').hidden = success
  $('shareMsg').hidden = false
  // 成功通知は短時間で自動消去し、失敗時はURLを手動コピーできるよう残す。
  if (success) shareMsgTimer = setTimeout(clearShareMsg, 2500)
}
$('shareMsgClose').onclick = clearShareMsg
function closeHeaderMenu() {
  $('headerMenu').classList.remove('open')
  $('headerMenuToggle').setAttribute('aria-expanded','false')
  clearShareMsg()
}
$('openAbout').onclick = () => {
  const dialog = $('about')
  closeHeaderMenu()
  if ($('headerMenuToggle').offsetWidth) $('headerMenuToggle').focus()
  dialog.querySelector('details').open = false
  dialog.showModal()
  dialog.scrollTop = 0
}
$('headerMenuToggle').onclick = () => {
  const open = !$('headerMenu').classList.contains('open')
  $('headerMenu').classList.toggle('open',open)
  $('headerMenuToggle').setAttribute('aria-expanded',String(open))
  if (!open) clearShareMsg()
}
function dismissHeaderMenu(e) {
  if ($('headerMenu').classList.contains('open') &&
      !e.target.closest('.headerOps')) closeHeaderMenu()
}
document.addEventListener('click',dismissHeaderMenu)
document.addEventListener('focusin',dismissHeaderMenu)
document.addEventListener('keydown',e => {
  if (e.key === 'Escape' && $('headerMenu').classList.contains('open')) {
    closeHeaderMenu()
    $('headerMenuToggle').focus()
  }
})
// #87：ツールのURLと定型文だけを共有する。個体情報・ボックスデータは含めない。
async function shareTool() {
  const url = location.protocol.startsWith('http')
    ? location.origin + location.pathname
    : 'https://skr-pokemon.github.io/pokesleep-training-checker/'
  const title = 'ポケスリ育成推奨チェッカー'
  const text = '手持ちと育成資源から、次に誰をどこまで育てるかを評価する非公式ツール'
  clearShareMsg()
  if (navigator.share) {
    try {
      await navigator.share({title,text,url})
      closeHeaderMenu()
      return
    } catch (e) {
      if (e && e.name === 'AbortError') return
      // 共有シートを開けない環境ではコピーへフォールバックする。
    }
  }
  try {
    await navigator.clipboard.writeText(text + '\n' + url)
    showShareMsg('共有用URLをコピーしました', true)
  } catch {
    showShareMsg('コピーできませんでした。URL：' + url, false)
  }
}

const pageTabs = [$('boxTab'), $('rolesTab'), $('paramsTab')]
// 最後に開いていたタブは表示状態として別キーに保存し、次回起動時に復元する（#122）。
// 並び順・お知らせ既読と同じ低重要度で、保存失敗は無言で画面内保持。
// 完全バックアップには含めない（端末ごとの表示状態のため）。
const pageTabIds = { boxTab: 'box', rolesTab: 'roles', paramsTab: 'params' }
function selectPage(tab, { focus = true, save = true } = {}) {
  closeHelp()
  const wasSticky = $('pageTabs').getBoundingClientRect().top <= 0
  for (const button of pageTabs) {
    const selected = button === tab
    button.tabIndex = selected ? 0 : -1
    button.setAttribute('aria-selected', String(selected))
    $(button.getAttribute('aria-controls')).hidden = !selected
  }
  if (tab === $('rolesTab')) renderRoles(roleBerryMode)
  if (save) storageWrite(store5 + ':tab', pageTabIds[tab.id])
  if (focus) tab.focus({ preventScroll: true })
  if (wasSticky) window.scrollTo(0, 0)
}
// 起動時に最後のタブを復元する。保存値が無い・未知の値は既定のボックスタブ。
// ボックスが空のときは追加・読み込みの案内を見せるためボックスタブを優先し、
// 保存済みのタブは上書きしない。
function restorePageTab() {
  if (!all.length) return
  const saved = storageRead(store5 + ':tab').value
  const tab = pageTabs.find((button) => pageTabIds[button.id] === saved)
  if (tab && tab !== $('boxTab')) selectPage(tab, { focus: false, save: false })
}
for (const tab of pageTabs) {
  tab.onclick = () => selectPage(tab)
  tab.onkeydown = (event) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
    event.preventDefault()
    const index = event.key === 'Home' ? 0 : event.key === 'End' ? pageTabs.length-1 :
      (pageTabs.indexOf(tab) + (event.key === 'ArrowRight' ? 1 : -1) + pageTabs.length) % pageTabs.length
    selectPage(pageTabs[index])
  }
}
$('backToBox').onclick = () => selectPage($('boxTab'))
function col(title, i, key, k) {
  let sorted = k === key
  return (
    '<th data-info="' +
    i +
    '" ' +
    (key ? 'aria-sort="' + (sorted ? (sortDir(k) === 'asc' ? 'ascending' : 'descending') : 'none') + '"' : '') +
    '>' +
    (key
      ? '<button class="sortButton" data-k="' +
        key +
        '" onclick="sortBy(this.dataset.k)">' +
        title +
        (sorted ? (sortDir(k) === 'asc' ? ' ▲' : ' ▼') : '') +
        '</button>'
      : title) +
    ' ' +
    hint(i) +
    '</th>'
  )
}
// #117：Wikiの種族ページ名は原則として種族名そのままだが、表記が異なる姿と
// サイズ別ページのないバケッチャ／パンプジンは対応表・基本ページへ寄せる。
// 対応が不明な種族名はWikiトップへフォールバックする。
const wikiPageNames = {
  'ロコン(アローラ)': 'ロコン(アローラのすがた)',
  'キュウコン(アローラ)': 'キュウコン(アローラのすがた)',
  'ウパー(パルデア)': 'ウパー(パルデアのすがた)',
  'ガーディ(ヒスイ)': 'ガーディ(ヒスイのすがた)',
  'ウインディ(ヒスイ)': 'ウインディ(ヒスイのすがた)',
  'ストリンダー(ハイ)': 'ストリンダー(ハイなすがた)',
  'ストリンダー(ロー)': 'ストリンダー(ローなすがた)',
}
function wikiSpeciesUrl(name) {
  const known = Object.values(db).some(row => row[0] === name)
  if (!known) return 'https://wikiwiki.jp/poke_sleep/'
  const size = /^(バケッチャ|パンプジン)\(.+\)$/.exec(name)
  const page = wikiPageNames[name] || (size ? size[1] : name)
  // encodeURIComponent は括弧を残すため、WikiのURL表記に合わせて %28 / %29 に揃える。
  const encoded = encodeURIComponent(page).replace(/\(/g, '%28').replace(/\)/g, '%29')
  return 'https://wikiwiki.jp/poke_sleep/' + encoded
}
// #78：育成候補を絞った後に目的別の外部ツールへ案内する。通常リンクのみで、
// Wikiリンクには種族名だけが含まれ、ニックネーム・育成情報・ボックス・在庫は渡さない。
// #77の詳細再編でも末尾の独立セクションとして維持する。
function externalTools(p) {
  const wikiUrl = wikiSpeciesUrl(p.orig)
  const wikiPageLabel = wikiUrl === 'https://wikiwiki.jp/poke_sleep/' ? 'トップページ' : 'この種族のページ'
  const wikiNote = wikiUrl === 'https://wikiwiki.jp/poke_sleep/'
    ? '仕様や検証情報を確認する'
    : '表示中のポケモンの種族ページで仕様や検証情報を確認する'
  return '<details class="externalTools"><summary>他のツールでも見てみる</summary>' +
    '<p>本ツールは、手持ち全体と限られた資源から「次に誰を、どこまで育てるか」の判断材料を示します。' +
    '個体の性能や実際の編成は、目的に合う外部ツールでも確認できます。</p>' +
    '<p>リンク先は本ツールと提携しているものではなく、計算条件や評価の重み付けが異なるため、' +
    '結果が一致しないことがあります。Wikiへのリンクには種族名だけが含まれ、' +
    'ニックネーム・育成情報・ボックス・在庫は含まれません（通常のリンクです）。</p>' +
    '<ul>' +
    '<li><a href="' + wikiUrl + '" target="_blank" rel="noopener noreferrer">' +
    'ポケモンスリープ攻略・検証 Wiki（' + wikiPageLabel + '）↗</a> — ' + wikiNote + '</li>' +
    '<li><a href="https://nitoyon.github.io/pokesleep-tool/iv/index.ja.html" target="_blank" rel="noopener noreferrer">' +
    '個体値計算機 for ポケモンスリープ（nitoyon）（トップページ）↗</a> — 個体の性能や、条件を変えた期待値を確認する</li>' +
    '<li><a href="https://pks.raenonx.cc/ja" target="_blank" rel="noopener noreferrer">' +
    'RaenonXポケスリ攻略ツール（トップページ）↗</a> — チーム分析や生産性比較、パーセンタイルで確認する（一部有料機能あり）</li>' +
    '</ul></details>'
}
function overview(p) {
  const current = present(p)
  const unlocked = levels.filter(l => l <= p.L).length
  const profile = '<div class="profile"><h2>' + familyName(p) + '　Lv.' + p.L + '</h2>' +
    (p.nick ? p.orig + ' ・ ' : '') + current.d + '得意 ・ ' + p.pat + ' ・ ' + names[p.N] +
    (p.mint ? '（ミント）' : '') + '<br>' + current.s + ' Lv.' + p.S +
    ' ・ サブ解放 ' + unlocked + '/' + levels.length + '</div>'
  const entry = p.berry || p.supply
    ? roleGroups(all,p.berry).get(p.berry ? p.b : p.target).find(x => x.p === p) : null
  const next = cappedChoice(p,p.afford)
  const action = goalDone(p) ? '現在のレベルを維持（長期目標達成済み）' :
    atLimit(p) ? '現在のレベルを維持（指定上限到達）' :
    next ? '予算内推奨 Lv.' + next.l + ' ／ ' + candyDot(p.fam) + 'アメ ' + fmt(next.c) +
      '個・ゆめのかけら ' + fmt(next.h) : '今は現在のレベルを維持'
  return profile + '<div class="verdict">' + scoreHead(p) + rankGraph(p) +
    '<div class="nextAction"><b>推奨行動　' + action + '</b>' +
    (entry ? '<div>' + entry.training + ' ・ ' + entry.status + '</div>' : '') +
    '<div>総合 ' + p.lv + '点 ・ 長期目標 Lv.' + p.goal + ' ' + limitBadge(p) + '</div>' +
    (p.steps ? '<div>' + dest(p) + ' ・ ' + itemLabel(job(p)) + '</div>' : '') + '</div>' +
    skillNote(p) + '</div>' +
    (p.supply ? supplyPanel(p) : p.berry ? selectionPanel(p) : '')
}

wireHelp()
$('detail').addEventListener('close',closeHelp)
function resetSlots() {
  resetParameters('team')
}
const adv = { qualityW: 57, quickW: 30, stackW: 35, varieties: 3, limitFood: 49, weakW: 63 }
function resetWeights() {
  resetParameters('weights')
}
for (let id of [
  ...Object.keys(adv),
  'horizon',
  'goldPlan',
  'pieceS',
  'pieceM',
  'pieceL',
  'rateS',
  'rateM',
  'rateL',
  'usePile',
  'energy',
  'night',
  'gather',
  'noDay',
  'noNight',
  'capInv',
  'buff',
  'pity',
])
  $(id).oninput = refresh
let editIndex = null,
  monDraft,
  whichPick
function natureInfo(n) {
  if (n < 5) return '補正なし'
  let stats = ['おてつだいスピード', 'げんき回復', '食材', 'メインスキル', 'EXP']
  let down = [
    [5, 9, 17, 21],
    [10, 13, 18, 22],
    [6, 11, 14, 19],
    [7, 12, 15, 23],
    [8, 16, 20, 24],
  ].findIndex((g) => g.includes(n))
  return '↑ ' + stats[[1, 4, 0, 3, 2][Math.floor((n - 5) / 4)]] + '　↓ ' + stats[down]
}
function tint5(j) {
  return j < 7 ? 'tGold' : j < 13 ? 'tBlue' : 'tWhite'
}
function editMon(i = null) {
  let p = all.find((x) => x.i === i)
  monDraft = {
    i,
    key: p ? p.id + 4096 * p.f : 0,
    N: p?.N ?? 0,
    ss: p ? [...p.ss] : Array(5).fill(31),
    source: p?.source,
    keepForm: !!p?.keepForm,
    levelLimit: p?.levelLimit ?? null,
    pick: p?.pick || null,
  }
  $('deleteBtn').hidden = !p
  $('mTitle').textContent = p ? '個体を編集' : '手動登録'
  $('mSubmit').textContent = p ? '変更を保存' : 'ボックスに追加'
  $('mNick').value = p?.nick || ''
  $('mLv').value = p?.L || 1
  initLevelLimit()
  $('mMint').checked = !!p?.mint
  $('mRb').selectedIndex = p?.ribbon || 0
  $('mErr').textContent = ''
  renderSpecies(p?.S, p?.pat, p?.specialSlots)
  renderTraits()
  $('detail').close()
  $('manual').showModal()
  $('manual').scrollTop = 0
  if (!p) pick(-2)
}
function renderSpecies(sl = 1, pat = 'AAA', values) {
  let d = db[monDraft.key],
    special = SpecialFood.get(monDraft.key)
  $('normalFood').hidden = !!special
  $('specialFood').hidden = !special
  $('specialSlots').replaceChildren()
  if (special) {
    SpecialFood.controls($('specialSlots'),monDraft.key,values)
    for (const select of $('specialSlots').querySelectorAll('select')) {
      const mark = document.createElement('span')
      select.before(mark)
      select.onchange = () => { mark.innerHTML = itemDot(special.items[Number(select.value)-1]?.[0]) }
      select.onchange()
    }
  }
  $('mSpecies').innerHTML = d
    ? esc(formLabel(monDraft.key)) + '　｜　' + d[1] + '得意 ・ ' + itemLabel(d[2])
    : 'ポケモンを選択'
  $('mSkill').textContent = d ? d[6] : 'メインスキル'
  $('mSl').innerHTML = Array.from(
    { length: d ? Math.max(sl, cap(d[6])) : 1 },
    (_, i) => '<option value="' + (i + 1) + '">Lv.' + (i + 1) + '</option>',
  ).join('')
  $('mSl').value = String(sl)
  $('mFood').disabled = !d || special
  $('mFood').innerHTML = !d
    ? ''
    : special
      ? '<option>枠ごとに選択</option>'
      : patterns5
          .map((v, j) =>
            v.includes('C') && d[5] === '―'
              ? ''
              : '<option value="' + j + '">' + patternLabel(monDraft.key, v) + '</option>',
          )
          .join('')
  $('mFood').value = String(Math.max(0, patterns5.indexOf(pat)))
  renderDraftPick()
}
function pickKey(p) {
  return p.food ? mainIngredient(p) : p.berry ? p.b : null
}
function renderDraftPick() {
  const target = evolutionTargets.get(monDraft.key)
  $('mKeepRow').hidden = !target
  $('mKeep').checked = !!monDraft.keepForm
  if (target) {
    const d = db[monDraft.keepForm || !$('evo').checked ? monDraft.key : target.final]
    $('mKeepNote').innerHTML = '評価対象　' + esc(d[0]) + ' ・ ' + itemLabel(d[2]) +
      (!$('evo').checked ? '（全体設定で進化をオフにしています）' : '')
  }
  // レベル入力の途中でも、評価と同じ進化先・主食材で判定する。
  const p = monDraft.key && !SpecialFood.get(monDraft.key)
    ? parse(encode5(validDraftLevel()), 0, $('evo').checked && !monDraft.keepForm, monDraft.levelLimit) : null
  $('mFoodMarks').innerHTML = p ? p.ings.split(' / ').map(itemDot).join('') : ''
  const key = p && pickKey(p)
  if (p?.berry && berries.includes(monDraft.pick)) monDraft.pick = key
  $('mPickRow').hidden = !key
  $('mPick').checked = !!key && monDraft.pick === key
  if (!key) return
  const other = p.food && all.find(x=>x.i !== monDraft.i && x.pick === key)
  $('mPickNote').textContent = key + ' ・ ' + (p.berry
    ? '同じきのみで複数匹を指定できます。'
    : other ? 'チェックして保存すると、' + (other.nick || other.orig) + ' Lv.' + other.L + ' の指定を解除します。'
    : '主食材ごとに1匹を指定できます。')
  $('mPick').onchange = () => { monDraft.pick = $('mPick').checked ? key : null }
}
$('mKeep').onchange = () => {
  monDraft.keepForm = $('mKeep').checked
  renderDraftPick()
}
$('mFood').onchange = renderDraftPick

function validDraftLevel() {
  const l = Number($('mLv').value)
  return Number.isInteger(l) && l >= 1 && l <= 70 ? l : 1
}
const limitChoices = {limitCurrent:'current',limit29:29,limit59:59,limitNone:null}
function updateLevelLimit() {
  const level = validDraftLevel()
  const limit = monDraft.levelLimit
  $('mLimit').min = level
  for (const [id,value] of Object.entries(limitChoices)) {
    $(id).disabled = typeof value === 'number' && value < level
    $(id).setAttribute('aria-pressed', String(value === limit))
  }
  $('limitNote').textContent = limit === 'current' ? '現在のレベルに合わせて上限も変わります。たねの評価は続けます。'
    : limit == null ? 'Lv.70まで評価します。上限はこのブラウザに保存します。'
    : limit < level || limit > 70 || !Number.isInteger(limit) ? 'Lv.' + level + '〜70の整数で指定してください。'
    : 'Lv.' + limit + 'までの食材・サブスキルで評価します。到達後もたねを評価します。'
}
function initLevelLimit() {
  monDraft.levelLimit ??= null
  $('mLimit').value = typeof monDraft.levelLimit === 'number' ? monDraft.levelLimit : ''
  updateLevelLimit()
}
for (const [id,value] of Object.entries(limitChoices)) {
  $(id).onclick = () => {
    monDraft.levelLimit = value
    initLevelLimit()
    renderDraftPick()
  }
}
$('mLimit').oninput = () => {
  monDraft.levelLimit = $('mLimit').value === '' ? null : Number($('mLimit').value)
  updateLevelLimit()
  renderDraftPick()
}
$('mLv').oninput = () => {
  updateLevelLimit()
  renderDraftPick()
}
function renderTraits() {
  $('mNature').innerHTML =
    names[monDraft.N] +
    '<small>' +
    ($('mMint').checked ? 'ミント使用・補正なし' : natureInfo(monDraft.N)) +
    '</small>'
  $('mSubs').innerHTML = monDraft.ss
    .map(
      (j, i) =>
        '<button class="' +
        tint5(j) +
        '" type="button" onclick="pick(' +
        i +
        ')"><span>Lv.' +
        levels[i] +
        '</span>' +
        (fullSubs[j] || '＋ 選択') +
        '</button>',
    )
    .join('')
}
function pick(i) {
  whichPick = i
  $('pickTitle').textContent =
    i === -2 ? 'ポケモン選択 ・ 図鑑順' : i === -1 ? 'せいかくを選択' : 'Lv.' + levels[i] + ' のサブスキル'
  $('mFind').value = ''
  $('mFind').placeholder = i === -2 ? '名前・図鑑番号・得意・スキルで検索' : '名前や効果で検索'
  listChoices()
  $('picker').showModal()
  $('mFind').focus()
}
function kana5(v) {
  return v
    .normalize('NFKC')
    .toUpperCase()
    .replace(/[ぁ-ゖ]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 96))
    .replace(/\s/g, '')
}
function listChoices() {
  let i = whichPick,
    q = kana5($('mFind').value),
    now = i === -2 ? monDraft.key : i === -1 ? monDraft.N : monDraft.ss[i]
  let keys = i === -2 ? dex5 : i === -1 ? names.map((_, j) => j) : [31, ...fullSubs.map((_, j) => j)]
  let lastHead = -1
  $('mChoices').innerHTML =
    keys
      .map((j) => {
        let d = db[j],
          title = i === -2 ? formLabel(j) : i === -1 ? names[j] : fullSubs[j] || '未定に戻す',
          used = i >= 0 && j !== 31 && j !== now && monDraft.ss.includes(j)
        let sub =
          i === -2
            ? 'No.' + String(j % 4096).padStart(4, '0') + ' ・ ' + d[1]
            : i === -1
              ? natureInfo(j)
              : used
                ? 'Lv.' + levels[monDraft.ss.indexOf(j)] + ' で選択済み'
                : ''
        if (!kana5(title + sub + (i === -2 ? d[6] + d[2] : i >= 0 ? subs[j] : '')).includes(q)) return ''
        let head = ''
        if (i === -1) {
          let g = j < 5 ? 0 : 1 + Math.floor((j - 5) / 4)
          if (g !== lastHead) {
            lastHead = g
            head =
              '<div class="pickHead">' +
              ['補正なし', 'げんき回復量↑', 'EXP↑', 'おてスピ↑', 'スキル確率↑', '食材確率↑'][g] +
              '</div>'
          }
        }
        return (
          head +
          '<button type="button" class="' +
          (i >= 0 ? tint5(j) : '') +
          '" aria-pressed="' +
          (j === now) +
          '" ' +
          (used ? 'disabled' : '') +
          ' onclick="choose5(' +
          j +
          ')">' +
          title +
          '<small>' +
          sub +
          '</small></button>'
        )
      })
      .join('') || '候補がありません'
  $('mChoices').scrollTop = 0
}
function choose5(j) {
  if (whichPick === -2) {
    if (j !== monDraft.key) {
      if (family(j % 4096) !== family(monDraft.key % 4096)) monDraft.pick = null
      monDraft.keepForm = false
      monDraft.key = j
      monDraft.source = null
      renderSpecies()
    }
  } else if (whichPick === -1) monDraft.N = j
  else monDraft.ss[whichPick] = j
  $('picker').close()
  renderTraits()
  $('mErr').textContent = ''
}
function encode5(level = num('mLv')) {
  let { key, N, ss, source } = monDraft,
    id = key % 4096,
    my = !!SpecialFood.get(id),
    old = source ? atob(source.split('@')[0].replaceAll('-', '/')) : ''
  let w = [
    1 + 16 * id,
    (key >> 12) + 64 * level + 8192 * (my ? old.charCodeAt(3) >> 5 : num('mFood')),
    (old.charCodeAt(4) & 3) + 4 * (num('mSl') - 1) + 64 * N + 2048 * ss[0],
    ss[1] + 32 * ss[2] + 1024 * ss[3] + 32768 * Number($('mMint').checked),
    ss[4] + 32 * $('mRb').selectedIndex,
  ]
  const packed = my ? SpecialFood.pack(key,SpecialFood.read($('specialSlots'))) : 0
  let data =
    String.fromCharCode(...w.flatMap((v) => [v & 255, v >> 8]).slice(0, 9)) +
    (my ? String.fromCharCode(old.charCodeAt(9)||0, packed & 255, packed >> 8) : '')
  return (
    btoa(data).replaceAll('/', '-') +
    '@' +
    $('mNick')
      .value.trim()
      .replace(/[\r\n]/g, ' ')
  )
}
function levelLimits5(skip = null) {
  return all.filter(p => p.i !== skip).sort((a,b) => a.i-b.i).map(p => p.levelLimit)
}
function keepForms5(skip = null) {
  return all.filter(p => p.i !== skip).sort((a,b) => a.i-b.i).map(p => !!p.keepForm)
}
function picks5(skip = null) {
  return all.filter(p => p.i !== skip).sort((a,b) => a.i-b.i).map(p => p.pick || null)
}
function chooseRole(i,checked) {
  const p = all.find(x=>x.i === i)
  if (!p?.selection) return
  if (p.berry) {
    if (checked) p.pick = p.b
    else delete p.pick
  } else {
    for (const x of all) if (x.pick === p.target) delete x.pick
    if (checked) p.pick = p.target
  }
  const full = $('info').dataset.full === 'true'
  refresh()
  persist5()
  show(i,full)
  $(p.berry?'berryPick':'foodPick').focus({preventScroll:true})
}
function records5() {
  return [...all].sort((a, b) => a.i - b.i).map((p) => p.source)
}
// 個体コードには食材の特殊枠・ミント・リボンも含まれる。手動指定は新規扱い。
function duplicateMon(i) {
  const p = all.find(x => x.i === i)
  if (!p) return
  const codes = records5()
  const suffix = 'のコピー'
  const base = (p.nick || p.orig).slice(0, $('mNick').maxLength - suffix.length)
  const nick = base.replace(/[\uD800-\uDBFF]$/, '') + suffix
  codes.push(p.source.split('@')[0] + '@' + nick)
  if (!readBox(codes.join('\n'), 'マイボックス', 'txt', true,
      [...picks5(), null], [...keepForms5(), false], teamSettings(), [...levelLimits5(), p.levelLimit])) return
  persist5()
  $('status').textContent = nick + ' を追加しました。'
  editMon(codes.length - 1)
}
function deleteMon(i) {
  const p = all.find((x) => x.i === i)
  if (
    !p ||
    !confirm(
      (p.nick ? p.nick + '・' : '') +
        p.orig +
        ' Lv.' +
        p.L +
        ' を1匹削除しますか？\n在庫は残ります。編成は再計算されます。',
    )
  )
    return
  const codes = all
    .filter((x) => x.i !== i)
    .sort((a, b) => a.i - b.i)
    .map((x) => x.source)
  if (!readBox(codes.join('\n'), 'マイボックス', 'txt', true, picks5(i), keepForms5(i), teamSettings(i), levelLimits5(i))) return
  $('manual').close()
  $('detail').close()
  $('info').replaceChildren()
  editIndex = null
  $('status').textContent = p.orig + ' を削除しました。残り ' + all.length + ' 匹'
  persist5()
}
function saveMon() {
  if (!monDraft.key) {
    $('mErr').textContent = 'ポケモンを選択してください。'
    return
  }
  if (typeof monDraft.levelLimit === 'number' && (!Number.isInteger(monDraft.levelLimit) ||
      monDraft.levelLimit < num('mLv') || monDraft.levelLimit > 70)) {
    $('mErr').textContent = '育成上限は現在のレベルから70までの整数で指定してください。'
    return
  }
  let code = encode5(), draft
  try {
    draft = parse(code, 0, $('evo').checked && !monDraft.keepForm, monDraft.levelLimit)
  } catch {
    $('mErr').textContent = 'レベル・スキル・食材を確認してください。'
    return
  }
  let codes = records5(),
    pos = [...all].sort((a, b) => a.i - b.i).findIndex((p) => p.i === monDraft.i)
  codes[pos < 0 ? codes.length : pos] = code
  const picks = picks5()
  const index = pos < 0 ? codes.length-1 : pos
  const limits = levelLimits5()
  limits[index] = draft.levelLimit
  const keepForms = keepForms5()
  keepForms[index] = !!monDraft.keepForm
  const key = pickKey(draft)
  // 保存確定まで元のボックスや別個体の指定には触れない。
  picks[index] = key && monDraft.pick === key ? key : null
  if (draft.food && picks[index])
    picks.forEach((value,i) => { if (i !== index && value === key) picks[i] = null })
  if (readBox(codes.join('\n'), 'マイボックス', 'txt', true, picks, keepForms, teamSettings(), limits)) {
    $('manual').close()
    $('status').textContent =
      (monDraft.i === null ? '追加しました　' : '更新しました　') +
      (draft.nick ? draft.nick + '（' + db[monDraft.key][0] + '）' : db[monDraft.key][0])
    persist5()
    return true
  }
}

// 初期表示の 0 と、手持ちが 0 だと確認した項目を区別する。
const confirmedCounts = new Set()
const resourceNames = ['メイン種', 'サブ種', 'ゆめのかけら', 'ゆめのかたまりS', 'ゆめのかたまりM', 'ゆめのかたまりL']
function activeCounts() {
  return $('usePile').checked ? stock5 : stock5.slice(0, 3)
}
function updateCoverage() {
  const counts = activeCounts()
  const candy = new Set()
  for (const p of all) {
    candy.add(p.fam)
    if (cfg.use >= 1) {
      candy.add(p.kind + 'S')
      candy.add(p.kind + 'M')
    }
  }
  if (cfg.use === 2) for (const size of 'SML') candy.add('ばんのう' + size)
  const missing = []
  const zeros = []
  for (const id of counts) {
    const input = $(id)
    const name = resourceNames[stock5.indexOf(id)]
    if (!input.value || !input.validity.valid || (num(id) === 0 && !confirmedCounts.has(id))) {
      missing.push(name)
      if (input.value === '0') zeros.push(name)
    }
  }
  $('confirmZeros').hidden = !zeros.length
  $('confirmZeros').textContent = zeros.join('・') + 'を0個で確認'
  for (const key of candy) {
    if (inventory[key] == null) missing.push(key + (key.endsWith('S') || key.endsWith('M') || key.endsWith('L') ? '' : 'のアメ'))
  }
  const total = counts.length + candy.size
  const done = total - missing.length
  $('coverageValue').textContent = missing.length
    ? total + '項目中' + done + '項目を確認済み'
    : '全' + total + '項目を確認済み'
  $('missingResources').textContent = missing.length ? '未入力・未確認　' + missing.join('、') : '対象の資源はすべて確認済みです。'
  // 全項目確認済み（100%）のときは表示自体を隠し、未入力・未確認があるときだけ知らせる（#72）。
  // 資源の確認・変更はパラメーターの育成資源とアメ在庫から従来どおり行える。
  $('coverage').hidden = !missing.length
}
$('reviewResources').onclick = () => {
  selectPage($('paramsTab'))
  $('resources').scrollIntoView()
  $('resourceStock').focus({ preventScroll: true })
}
$('confirmZeros').onclick = () => {
  for (const id of activeCounts()) if ($(id).value === '0') confirmedCounts.add(id)
  updateCoverage()
  persist5()
}
const stock5 = ['g', 'z', 'shards', 'pieceS', 'pieceM', 'pieceL']
const [store5, legacyKey] = storageKeys(location.pathname)
const detailStorageKey = store5 + ':detailSections'
const openSections = readDetailSections()
let legacyRecord = null
function exportLegacy(json = false) {
  const body = json ? legacyRecord : JSON.parse(legacyRecord).box.join('\n')
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([body], { type: 'text/plain;charset=utf-8' }))
  link.download = json ? datedFile('LegacyStockAndBox','json') : datedFile('LegacyBox','txt')
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 5000)
}
// 本体レコードの保存文字列。複数キー更新（復元・初期化・削除）では
// storageCommit に渡すため、書き込みと分けて組み立てる。
function recordPayload() {
  return JSON.stringify({
    version: 1,
    box: records5(),
    team: teamSettings(),
    foodPicks: picks5(),
    keepForms: keepForms5(),
    levelLimits: levelLimits5(),
    policies: readPolicies(),
    berryPolicyVersion: 2,
    ...resourceSnapshot(),
  })
}
function persist5() {
  if (storageWrite(store5, recordPayload())) {
    $('storeMsg').textContent = ''
    return true
  }
  $('storeMsg').textContent = storageProtected(store5)
    ? '保持中のボックスデータがあるため、変更は保存されていません。画面上部の案内を確認してください。'
    : 'ブラウザに保存できません。変更や削除は今回のみ有効です。必要なら設定から完全バックアップを保存してください。'
  return false
}
function restoreResources(saved) {
  confirmedCounts.clear()
  for (const id of stock5) if (Array.isArray(saved.confirmedCounts) && saved.confirmedCounts.includes(id)) confirmedCounts.add(id)
  for (let k of itemKeys) inventory[k] = saved.items[k] ?? null
  stock5.forEach((id, i) => ($(id).value = saved.counts[i] ?? 0))
}
// 本体レコード検証のカタログ。検証・移行の定義は schema.js（#35）。
function recordCatalog() {
  return {
    policies: policyCatalog(),
    roleOptions: [...roles, ...foodList.map(k => '食材・' + k)],
    roleCount: roleDefaults.length,
    stockIds: stock5,
    itemKeys,
    shardsId: 'shards',
    pickOptions: [...berries, ...foodList],
    validBoxLine: line => {
      try { recordHeader(line); return true } catch { return false }
    },
    defaultPolicies: {
      berry: policies.berry.presets[1],
      food: policies.food.presets[1],
    },
    oldBerryPolicy: [50, 0, 1, 0, 70, 0, 3, 50],
    defaultTeam: roleDefaults.map(n => ({ role: roles[n], index: -1 })),
  }
}
function boot5() {
  // 再読み込みのたびに保持判定をやり直す（試験での再実行も含む）。
  storageUnprotect(store5)
  if (legacyKey) storageUnprotect(legacyKey)
  renderProtectedNotice()
  $('storeMsg').textContent = ''
  let saved = null, raw = null, fromLegacy = false, state = 'empty'
  try {
    const currentRead = storageRead(store5)
    const oldRead = legacyKey ? storageRead(legacyKey) : { ok: true, value: null }
    if (!currentRead.ok || !oldRead.ok) throw new Error()
    const current = currentRead.value, old = oldRead.value
    raw = current ?? old
    fromLegacy = current === null && old !== null
    legacyRecord = current !== null && old && current !== old ? old : null
    $('legacyNotice').hidden = !legacyRecord
    if (raw !== null) {
      try {
        saved = JSON.parse(raw)
        state = recordDataState(saved, recordCatalog())
      } catch {
        state = 'invalid'
      }
    }
    if (state === 'current' || state === 'legacy') {
      if (current !== null && current === old && legacyKey && !storageRemove(legacyKey))
        $('storeMsg').textContent = '旧データの控えを削除できませんでした。データ自体は読み込めています。'
      if (fromLegacy) {
        // 新しいキーへの書き込みと旧キーの削除をまとめて行い、途中失敗時は
        // 旧キーだけが残る（更新前）状態に戻す。移行した内容はそのまま写し、
        // 版1の形への書き換えは次回保存で行う。
        if (storageCommit([[store5, old], [legacyKey, null]]) !== 'ok')
          $('storeMsg').textContent = '旧データを開きました。保存先の移行に失敗したため、完全バックアップで控えてください。'
      }
    } else if (state !== 'empty') {
      // 未知版・不正な本体は上書きせず保持する。旧キー側が本体の場合は
      // 新キーへの書き込みで影に隠れないよう、両キーを保持する。
      const rawByKey = fromLegacy
        ? { [store5]: raw, [legacyKey]: raw }
        : { [store5]: raw }
      if (!fromLegacy && legacyKey && current === old) rawByKey[legacyKey] = raw
      protectStorageData('record', 'ボックスデータ', state, rawByKey)
      $('storeMsg').textContent = state === 'unknown'
        ? '新しい形式の保存データがあります。上書きせず保持しています。'
        : '保存データを読み込めませんでした。上書きせず保持しています。'
    }
  } catch {
    $('storeMsg').textContent = '保存データを参照できません。初期データで開きました。'
    state = 'empty'
  }
  confirmedCounts.clear()
  if (state === 'current' || state === 'legacy') {
    // 旧形式は移行表で現行形式へ寄せてから画面へ反映する。
    const record = migrateRecordData(saved, recordCatalog())
    restoreResources(record)
    setPolicy('berry', record.policies.berry)
    setPolicy('food', record.policies.food)
    const restored = readBox(record.box.join('\n'), 'マイボックス', 'txt', true,
      record.foodPicks, record.keepForms, record.team, record.levelLimits)
    if (!restored || all.length !== record.box.length) {
      // 個体行の解釈に失敗した分を次回保存で消さないよう保持する。
      const rawByKey = { [store5]: raw }
      if (legacyKey && storageRead(legacyKey).value === raw)
        rawByKey[legacyKey] = raw
      protectStorageData('record', 'ボックスデータ', 'invalid', rawByKey)
      $('storeMsg').textContent = '保存データの復元に失敗しました。上書きせず保持しています。'
      return false
    }
    return !$('storeMsg').textContent
  }
  readBox('', 'マイボックス', 'txt', true)
  return state === 'empty' && !$('storeMsg').textContent
}
function import5() {
  let txt = $('paste').value
  if (readBox(txt, '入力データ', ext)) {
    if ($('boxPanel').hidden) selectPage($('boxTab'))
    persist5()
    $('formChoices').replaceChildren()
    $('paste').value = $('file').value = ''
    ext = ''
  }
}
const deleteGroups = {
  wipeBoxData: '手持ちポケモン・編成',
  wipeCandy: 'ポケモンのアメ',
  wipeSpecialCandy: 'ばんのうアメ・タイプアメ',
  wipeSeeds: 'メインスキルのたね・サブスキルのたね',
  wipeShards: 'ゆめのかけら',
  wipePieces: 'ゆめのかたまり',
}
function selectedGroups() {
  return Object.keys(deleteGroups).filter(id => $(id).checked)
}
function openSettings() {
  $('listExport').open = true
  updateExportList()
  $('transfer').open = true
  $('parameterReset').open = false
  $('dataManagement').open = false
  for (const id of Object.values(exportChoiceIds)) $(id).checked = true
  updateExportUI()
  $('exportMsg').textContent = ''
  $('transferMsg').textContent = $('transferText').value = $('transferFile').value = ''
  for (const id of Object.keys(deleteGroups)) $(id).checked = false
  $('resetMessage').textContent = ''
  $('deleteData').disabled = true
  $('deleteMsg').textContent = ''
  $('settings').showModal()
}
$('settings').onchange = () => {
  $('deleteData').disabled = !selectedGroups().length
  $('deleteMsg').textContent = ''
}
function deleteSelected() {
  const ids = selectedGroups()
  const names = ids.map(id => deleteGroups[id]).join('、')
  if (!ids.length || !confirm(names + 'を初期化しますか？\nこの操作は取り消せません。')) return
  if (ids.includes('wipeCandy') || ids.includes('wipeSpecialCandy')) {
    for (const k of itemKeys) {
      if (ids.includes(families.includes(k) ? 'wipeCandy' : 'wipeSpecialCandy')) inventory[k] = null
    }
    $('stockRows').replaceChildren()
    $('stockMsg').textContent = $('stockFile').value = ''
  }
  const counts = {wipeSeeds:['g','z'], wipeShards:['shards'], wipePieces:['pieceS','pieceM','pieceL']}
  for (const group of ids) {
    for (const id of counts[group] || []) {
      confirmedCounts.delete(id)
      $(id).value = 0
    }
  }
  let result
  if ($('wipeBoxData').checked) {
    clearBox()
    // 設定と本体をまとめて更新し、途中失敗時は保存済みデータを戻す。
    result = storageCommit([[settingsKey, settingsPayload()], [store5, recordPayload()]])
    $('settingsError').textContent = $('storeMsg').textContent = result === 'ok' ? '' :
      '初期化した内容をブラウザに保存できませんでした。'
  } else {
    refresh()
    result = persist5() ? 'ok' : 'rolled-back'
  }
  for (const id of ids) $(id).checked = false
  $('deleteData').disabled = true
  $('deleteMsg').textContent = result === 'ok' ? names + 'を初期化しました。' :
    result === 'rollback-failed' ?
      '画面では初期化しましたが、保存状態が中途半端な可能性があります。再読み込み前に完全バックアップ／設定JSONで控えてください。' :
      '画面では初期化しましたが、ブラウザに保存できませんでした。保存済みデータは初期化前の状態に戻しました。再読み込みすると初期化前の状態に戻ります。'
}
function clearBox() {
  budgets = {}
  $('formChoices').replaceChildren()
  $('paste').value = $('file').value = ''
  ext = ''
  $('info').innerHTML = ''
  monDraft = null
  editIndex = null
  started = false
  $('compareSlot').value = ''
  readBox('', 'マイボックス', 'txt', true)
}
for (const id of stock5) {
  $(id).addEventListener('input', () => {
    if ($(id).value !== '' && $(id).validity.valid) confirmedCounts.add(id)
    else confirmedCounts.delete(id)
    updateCoverage()
  })
  $(id).addEventListener('change', persist5)
}
const settingsKey = store5 + ':parameters'
const defaultSettings = settingValues(), lastSettings = {...defaultSettings}
initSettings()
restoreSort()
const boxRestored = boot5()
// スクショ登録からの遷移時は結果表示のあるボックスタブを優先し、タブ復元はしない。
if (!/^#reader-[a-f0-9]{32}$/.test(location.hash)) restorePageTab()

// 登録ボタンからの同一タブの要求だけを一度消費する。再読み込みでは再登録しない。
function receiveReaderEntry() {
  const token = /^#reader-([a-f0-9]{32})$/.exec(location.hash)?.[1]
  if (!token) return
  const storageKey='reader:'+location.pathname
  history.replaceState(null,'',location.pathname+location.search)
  try {
    const draft=JSON.parse(sessionStorage.getItem(storageKey))
    if (!draft || draft.token!==token) return
    sessionStorage.removeItem(storageKey)
    if (!boxRestored) {
      $('status').textContent='保存済みのボックスを正常に復元できなかったため、追加を中止しました。'
      return
    }
    const {key,level,skill,nature,subs,pattern,items,nick,mint,ribbon,keepForm=false,pick=false}=draft
    const special=SpecialFood.get(key)
    if (!dex5.includes(key) || !names.includes(nature) || typeof nick!=='string' ||
        typeof mint!=='boolean' ||
        typeof keepForm!=='boolean' || typeof pick!=='boolean' || !Number.isInteger(ribbon) || ribbon<0 || ribbon>4 ||
        !Number.isInteger(level) || level<1 || level>70 ||
        !Number.isInteger(skill) || skill<1 || skill>8 ||
        !Array.isArray(subs) || subs.length!==5 || subs.some(s=>s!=='' && !fullSubs.includes(s)) ||
        new Set(subs.filter(Boolean)).size!==subs.filter(Boolean).length) throw Error()
    if (special) {
      if (!Array.isArray(items) || items.length!==3) throw Error()
      SpecialFood.pack(key,items)
    } else if (!patterns5.includes(pattern) || (db[key][5]==='―' && pattern.includes('C'))) throw Error()
    monDraft={i:null,key,N:names.indexOf(nature),ss:subs.map(s=>s?fullSubs.indexOf(s):31),keepForm}
    $('mNick').value=nick.slice(0,40)
    $('mLv').value=level
    initLevelLimit()
    $('mMint').checked=mint
    $('mRb').selectedIndex=ribbon
    renderSpecies(skill,pattern,items)
    if (pick) monDraft.pick=pickKey(parse(encode5(), 0, $('evo').checked && !keepForm, monDraft.levelLimit))
    if (!saveMon()) throw Error()
  } catch {
    $('status').textContent='スクショから登録できませんでした。ボックスをご確認ください。'
  }
}
receiveReaderEntry()
