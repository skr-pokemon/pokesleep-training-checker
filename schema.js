// 保存・移行データのスキーマ検証と移行表（#35）。
// storage.js が「書き込み側の整合」（ロールバック）を担うのに対し、
// ここでは「何が正しいデータか」の定義だけを持つ。DOMや保存先には触れず、
// 種族・食材などのカタログは呼び出し側が引数で渡す純粋関数にする。
// #36（復元の画面原子性）と #4（完全バックアップ）はこの入口を再利用する。
//
// 版の上げ方：既存の読み手が意味を取り違える変更のときだけ版を上げる。
// 任意項目の追加では版を上げず、下の移行表に「項目なし＝○○」を1行足す。
// 未知の将来版は検証を通さない（保持して上書きしない扱いは呼び出し側）。

const schemaRecord = v => !!v && typeof v === 'object' && !Array.isArray(v)
const schemaMatches = (v, keys) => schemaRecord(v) &&
  Object.keys(v).length === keys.length && keys.every(k => Object.hasOwn(v, k))
const schemaCount = v => Number.isSafeInteger(v) && v >= 0
// 版の状態。'current' は現行版、'unknown' は将来版（数値だが現行と違う）、
// それ以外は形式自体が不正。未知版を不正と区別するのは、保持して
// 上書きしない扱い（PR2）に使うため。
function schemaVersionState(data, current) {
  if (!schemaRecord(data) || !Number.isSafeInteger(data.version)) return 'invalid'
  return data.version === current ? 'current' : 'unknown'
}

// パラメーター設定項目の仕様表。型・列挙値・範囲・刻み・既定値は
// index.html の入力欄と一致させる（ずれは check.cjs で照合する）。
// optionsFrom は種族データ由来で実行時に決まる列挙値で、
// カタログ（{options:{field:[...], mainB:[...]}}) として受け取る。
// 空欄・0・未設定の意味が項目ごとに違う点に注意：
//   boostCap '' は未設定（設定枠そのまま）、0 は上限0（ブースト不使用）。
//   capInv 0 は無制限。ゆめのかけら（shards）は設定項目ではなく資源側で、
//   空欄＝無制限、0＝予算なし。
// 島の週割り振り（#13）。島の定義は species.js の fieldDefs が正で、
// ここでは入力欄の仕様だけを島ごとに組み立てる。schema.js 単体で
// 読む試験用に、定義が無い場合は識別子の一覧で代替する。
// 週数は月4週のうち何週行くかで、合計が4でなくても重みは比率で
// 正規化する。全て0は従来の均等評価と同じ中立扱い。刻みは検証上
// 0.01（従来のEX比率からの変換で0.04刻みになるため）で、
// 入力欄の操作刻みは0.5週。
const schemaFieldDefs = typeof fieldDefs !== 'undefined' ? fieldDefs : [
  { id: 'wakakusa', ex: false }, { id: 'cyan', ex: false },
  { id: 'taupe', ex: false }, { id: 'snowdrop', ex: false },
  { id: 'lapis', ex: false }, { id: 'old-gold', ex: false },
  { id: 'amber', ex: false }, { id: 'wakakusa-ex', ex: true },
  { id: 'cyan-ex', ex: true, mainBerries: true },
]
const fieldPlanIds = schemaFieldDefs.flatMap(def => [
  'weeks-' + def.id,
  ...(def.ex ? ['main', 'sub1', 'sub2'].map(k => 'fav-' + def.id + '-' + k)
    : []),
])
const settingSpecs = {
  ...Object.fromEntries(schemaFieldDefs.flatMap(def => [
    ['weeks-' + def.id,
      { type: 'number', min: 0, max: 4, step: 0.01, default: '0' }],
    ...(def.ex ? ['main', 'sub1', 'sub2'].map(k => [
      'fav-' + def.id + '-' + k,
      { type: 'select', default: '',
        optionsFrom: k === 'main' && def.mainBerries
          ? 'mainBerry-' + def.id : 'berry' },
    ]) : []),
  ])),
  pot: { type: 'number', min: 1, step: 1, default: '30' },
  plus: { type: 'number', min: 0, step: 1, default: '0' },
  camp: { type: 'checkbox', default: false },
  meal: { type: 'select', options: ['-1', '0', '1', '2'], default: '-1' },
  evo: { type: 'checkbox', default: true },
  use: { type: 'select', options: ['0', '1', '2'], default: '0' },
  mode: { type: 'select', options: ['1', '4', '5'], default: '1' },
  days: { type: 'number', min: 1, max: 7, step: 1, default: '7' },
  rateS: { type: 'number', min: 0, step: 1, default: '4018' },
  rateM: { type: 'number', min: 0, step: 1, default: '24108' },
  rateL: { type: 'number', min: 0, step: 1, default: '100450' },
  usePile: { type: 'checkbox', default: false },
  strictShards: { type: 'checkbox', default: true },
  // 配分案のブースト使用上限。保存値は ''（未設定＝設定枠）か
  // 0〜3500の整数文字列。数値入力欄には実効値を表示するため、
  // 画面の値とは別に parameters.js の boostCapValue で持つ。
  boostCap: { type: 'boostCap', default: '' },
  compareSlot: { type: 'select', options: ['', '1', '2', '3', '4', '5'], default: '' },
  horizon: { type: 'select', options: ['goal', 'short'], default: 'goal' },
  goldPlan: { type: 'checkbox', default: false },
  energy: { type: 'select', options: ['.45', '.52', '.58', '.66', '1'], default: '.45' },
  gather: { type: 'number', min: 0.25, max: 24, step: 0.25, default: '2' },
  noDay: { type: 'checkbox', default: false },
  night: { type: 'number', min: 0.25, max: 24, step: 0.25, default: '8' },
  noNight: { type: 'checkbox', default: false },
  buff: { type: 'number', min: 0, max: 4, step: 1, default: '0' },
  capInv: { type: 'number', min: 0, max: 120, step: 1, default: '0' },
  pity: { type: 'select', options: ['144000', '142000', '0'], default: '144000' },
  qualityW: { type: 'number', min: 0, max: 100, step: 1, default: '57' },
  quickW: { type: 'number', min: 0, max: 100, step: 1, default: '30' },
  stackW: { type: 'number', min: 0, max: 100, step: 1, default: '35' },
  varieties: { type: 'number', min: 1, max: 5, step: 1, default: '3' },
  limitFood: { type: 'number', min: 0, max: 100, step: 1, default: '49' },
  weakW: { type: 'number', min: 0, max: 100, step: 1, default: '63' },
}
const settingSpecIds = Object.keys(settingSpecs)
// 従来のフィールド指定（#13で廃止）。既存保存・旧設定JSON・
// 旧完全バックアップの読み込み検証と、週割り振りへの変換だけに使う。
// 新しい書き出しには現れない。
const legacySettingSpecs = {
  field: { type: 'select', optionsFrom: 'field', default: '-1' },
  ex: { type: 'select', options: ['0', '1', '2'], default: '0' },
  weight: { type: 'number', min: 0, max: 100, step: 1, default: '50' },
  mainB: { type: 'select', optionsFrom: 'berry', default: '' },
  sub1: { type: 'select', optionsFrom: 'berry', default: '' },
  sub2: { type: 'select', optionsFrom: 'berry', default: '' },
}
const legacySettingIds = Object.keys(legacySettingSpecs)

// 設定項目の移行表。後から追加した項目は、旧形式（項目なし）を
// ここに書いた値として読み込む。項目を追加するときは仕様表に1行と
// ここに1行を足すだけで、検証・復元側に個別の例外は書かない。
const settingMigrations = [
  // v0.13.0 追加。項目なしは既定オン。
  { id: 'strictShards', absent: true },
  // v0.14.0 追加。項目なしは未設定（設定枠そのまま）。
  { id: 'boostCap', absent: '' },
]
const optionalSettingIds = settingMigrations.map(m => m.id)

// 旧形式の設定値を現行形式へ寄せる。項目なしの任意項目を補い、
// 従来のフィールド指定は週割り振りへ決定的に変換する（#13）。
// 既にある現行項目の値は変えない。入力は書き換えず新しい
// オブジェクトを返す。
// 変換規則：EX比率 weight% の分をEX島へ、残りを通常側へ割り振る。
// 通常側は重視フィールドがあればその島、均等ならワカクサ通常
// （週替わり好物の中立な島）。EXなし・均等は全て0（中立）で、
// 従来の順位をそのまま再現する。好物3種はEX島の指定へ引き継ぐ。
function migrateSettingValues(values) {
  if (!schemaRecord(values)) return values
  const migrated = { ...values }
  if (legacySettingIds.some(id => Object.hasOwn(migrated, id))) {
    const focus = Number.isInteger(+migrated.field) &&
      +migrated.field >= -1 && +migrated.field < 6 ? +migrated.field : -1
    const ex = ['1', '2'].includes(migrated.ex) ? +migrated.ex : 0
    const weight = Number.isFinite(+migrated.weight)
      ? Math.min(100, Math.max(0, +migrated.weight)) : 50
    const weeks = w => String(Math.round(w * 100) / 100)
    for (const def of schemaFieldDefs) {
      migrated['weeks-' + def.id] = '0'
      if (def.ex)
        for (const k of ['main', 'sub1', 'sub2'])
          migrated['fav-' + def.id + '-' + k] = ''
    }
    if (ex) {
      const exDef = schemaFieldDefs.filter(def => def.ex)[ex - 1]
      const exWeeks = weight / 25
      migrated['weeks-' + exDef.id] = weeks(exWeeks)
      const normalId = focus < 0 ? 'wakakusa'
        : schemaFieldDefs[focus + 1].id
      migrated['weeks-' + normalId] = weeks(4 - exWeeks)
      const fav = [migrated.mainB, migrated.sub1, migrated.sub2]
      ;['main', 'sub1', 'sub2'].forEach((k, i) => {
        migrated['fav-' + exDef.id + '-' + k] =
          typeof fav[i] === 'string' ? fav[i] : ''
      })
    } else if (focus >= 0) {
      migrated['weeks-' + schemaFieldDefs[focus + 1].id] = '4'
    }
    for (const id of legacySettingIds) delete migrated[id]
  }
  for (const id of fieldPlanIds)
    if (!Object.hasOwn(migrated, id)) migrated[id] = settingSpecs[id].default
  for (const { id, absent } of settingMigrations)
    if (!Object.hasOwn(migrated, id)) migrated[id] = absent
  return migrated
}

function validSettingValue(id, value, catalog) {
  const spec = settingSpecs[id] || legacySettingSpecs[id]
  if (!spec) return false
  if (spec.type === 'checkbox') return typeof value === 'boolean'
  if (typeof value !== 'string') return false
  if (spec.type === 'boostCap')
    return value === '' ||
      (/^(?:0|[1-9][0-9]*)$/.test(value) && +value <= 3500)
  if (spec.type === 'select') {
    const options = spec.options || catalog?.options?.[spec.optionsFrom]
    return Array.isArray(options) && options.includes(value)
  }
  // number：符号なしの十進表記だけを受け付け、範囲と刻みを見る。
  if (!/^(?:[0-9]+|[0-9]*[.][0-9]+)$/.test(value) ||
      !Number.isFinite(+value) || +value > Number.MAX_SAFE_INTEGER) return false
  return +value >= spec.min &&
    (spec.max === undefined || +value <= spec.max) &&
    Number.isInteger((+value - spec.min) / (spec.step || 1))
}

// 設定値一式の検証。必須項目がそろい、余分な項目が無く、全項目が
// 仕様に合うこと。任意項目（移行表にあるもの）は項目なしでもよい。
// フィールド指定は現行の週割り振りか、従来項目一式（旧形式）の
// どちらか一方だけを受け付け、混在は拒否する。旧形式は
// migrateSettingValues で週割り振りへ変換してから適用する。
function validSettingValues(values, catalog) {
  if (!schemaRecord(values)) return false
  const keys = Object.keys(values)
  const legacy = legacySettingIds.some(id => Object.hasOwn(values, id))
  const current = fieldPlanIds.some(id => Object.hasOwn(values, id))
  if (legacy === current) return false
  const required = legacy
    ? [...legacySettingIds,
       ...settingSpecIds.filter(id => !fieldPlanIds.includes(id))]
    : settingSpecIds
  return keys.every(id =>
      settingSpecIds.includes(id) || legacySettingIds.includes(id)) &&
    required.every(id =>
      optionalSettingIds.includes(id) || Object.hasOwn(values, id)) &&
    keys.every(id => validSettingValue(id, values[id], catalog))
}

// ブラウザ保存の設定 {version:1, values}。起動時は項目単位の退避を
// するため、ここでは「適用してよい形か」だけを見る。未知版・不正形式は
// 保持して上書きしない扱い（呼び出し側）のため状態を区別して返す。
function settingsDataState(data) {
  const state = schemaVersionState(data, 1)
  if (state !== 'current') return state
  return schemaRecord(data.values) ? 'current' : 'invalid'
}
function validSettingsData(data) {
  return settingsDataState(data) === 'current'
}

// フィールド解放状況 {version:1, unlocked}。キー不在（未設定）と
// 未解放は呼び出し側で区別する。穴のある値は検証を通し、
// normalizeFieldUnlockData で累積形に寄せる（現行互換）。
function fieldUnlockDataState(data, fieldIds) {
  const state = schemaVersionState(data, 1)
  if (state !== 'current') return state
  return Object.keys(data).length === 2 && Array.isArray(data.unlocked) &&
    data.unlocked.every(id => fieldIds.includes(id)) &&
    new Set(data.unlocked).size === data.unlocked.length ? 'current' : 'invalid'
}
function validFieldUnlockData(data, fieldIds) {
  return fieldUnlockDataState(data, fieldIds) === 'current'
}
// 通常フィールドは解放順序が固定なので累積にし、シアンEXは
// シアン以前の解放を前提とする。
function normalizeFieldUnlockData(unlocked, fieldIds, normalIds) {
  const set = new Set(unlocked)
  let furthest = Math.max(0, ...normalIds.map((id, i) => set.has(id) ? i : 0))
  if (set.has('cyan-ex')) furthest = Math.max(furthest, normalIds.indexOf('cyan'))
  return fieldIds.filter((id, i) =>
    i < normalIds.length ? i <= furthest : set.has(id))
}

// 厳選方針 {berry:[...], food:[...]} と編成の役割5枠の検証。
// 設定移行JSONと完全バックアップの parameters セクションで共用する。
function validPoliciesData(policies, catalog) {
  if (!schemaMatches(policies, Object.keys(catalog.policies))) return false
  for (const [type, { fields, options }] of Object.entries(catalog.policies)) {
    const values = policies[type]
    if (!Array.isArray(values) || values.length !== fields.length ||
        !fields.every((id, i) => options[id].includes(values[i]))) return false
  }
  return true
}
function validRolesData(roles, catalog) {
  return Array.isArray(roles) && roles.length === catalog.roleCount &&
    roles.every(role => catalog.roleOptions.includes(role))
}

// 設定移行JSON {format, version:1, values, policies, roles,
// fields?, resources?, exportedAt?, appVersion?}。
// 不正・未知版は全体拒否。catalog は呼び出し側が用意する：
// {options, policies:{種別:{fields, options:{項目:[値...]}}},
//  roleOptions, roleCount, fieldIds, stockIds, itemKeys, shardsId}
// 資源 counts の shardsId だけ空欄（無制限）を許し、items の
// null は不明（未入力）、0 は0個で確認済みとして区別する。
function validTransferData(data, catalog) {
  const allowed = ['format', 'version', 'exportedAt', 'appVersion',
    'values', 'policies', 'roles', 'fields', 'resources']
  if (!schemaRecord(data) ||
      !Object.keys(data).every(k => allowed.includes(k)) ||
      data.format !== 'sleep-checker-settings' || data.version !== 1 ||
      ('exportedAt' in data && typeof data.exportedAt !== 'string') ||
      ('appVersion' in data && typeof data.appVersion !== 'string') ||
      !validSettingValues(data.values, catalog) ||
      !schemaMatches(data.policies, Object.keys(catalog.policies)))
    return false
  if (!validPoliciesData(data.policies, catalog)) return false
  if (!validRolesData(data.roles, catalog)) return false
  if (Object.hasOwn(data, 'fields') &&
      !validFieldUnlockData(data.fields, catalog.fieldIds)) return false
  if (!Object.hasOwn(data, 'resources')) return true
  return validResourceData(data.resources, catalog)
}

// 資源 {counts, items, confirmedCounts}。counts の shardsId だけ
// 空欄（無制限）を許し、0 は予算なし。items の null は不明（未入力）、
// 0 は0個で確認済み。legacy では counts の後ろの欠落と
// confirmedCounts の項目なしを旧形式として許す（欠落分は 0 / 未確認
// として読み込む）。
// items のキー欠落は現行形式でも許す。新種族の追加でアメ系統が増えると
// 在庫キーが増えるため、追加前の版で保存・書き出したデータには
// 新キーが無く、それを不正形式にすると既存データが読めなくなる
// （#141 で実際に発生）。欠落キーは未入力（null）として読み込む
// （適用側は全経路で欠落を null に寄せる）。未知キーと不正値は
// 従来どおり拒否するので、将来版の未知キーを黙って落とすことはない。
function validResourceData(r, catalog, legacy = false) {
  if (!schemaRecord(r)) return false
  const keys = legacy ? ['counts', 'items', 'confirmedCounts'] : null
  if (legacy
    ? !Object.keys(r).every(k => keys.includes(k)) ||
      !Object.hasOwn(r, 'counts') || !Object.hasOwn(r, 'items')
    : !schemaMatches(r, ['counts', 'items', 'confirmedCounts'])) return false
  if (!Array.isArray(r.counts) ||
      (legacy ? r.counts.length > catalog.stockIds.length
        : r.counts.length !== catalog.stockIds.length) ||
      !r.counts.every((v, i) => schemaCount(v) ||
        (catalog.stockIds[i] === catalog.shardsId && v === ''))) return false
  if (!legacy || Object.hasOwn(r, 'confirmedCounts')) {
    if (!Array.isArray(r.confirmedCounts) ||
        !r.confirmedCounts.every(k => catalog.stockIds.includes(k)) ||
        new Set(r.confirmedCounts).size !== r.confirmedCounts.length) return false
  }
  if (!schemaRecord(r.items)) return false
  const itemKeys = Object.keys(r.items)
  return itemKeys.every(k => catalog.itemKeys.includes(k)) &&
    itemKeys.every(k => r.items[k] === null || schemaCount(r.items[k]))
}

// 本体レコード。現行版（version:1）は
// {version, box, team, foodPicks, keepForms, levelLimits, policies,
//  berryPolicyVersion, counts, confirmedCounts, items} の全項目がそろう形。
// 版なしは旧形式として読み込む。旧形式では team / foodPicks / keepForms /
// levelLimits / policies / berryPolicyVersion / confirmedCounts の項目なし、
// counts の後ろの欠落、items の一部キー欠落、policies の代わりの
// foodLine、berry 方針の旧5項目を許す（移行表は migrateRecordData）。
// 項目があるのに型違い・長さ不一致・範囲外・余分なキーの場合は、
// 旧形式でも不正として扱い、黙って既定値に落とさない。
// berryPolicyVersion は部分版で、全体の版とは別に残す。
// catalog は呼び出し側が用意する：
// {policies, roleOptions, roleCount, stockIds, itemKeys, shardsId,
//  pickOptions, validBoxLine, defaultPolicies, oldBerryPolicy, defaultTeam}
const recordKeys = ['version', 'box', 'team', 'foodPicks', 'keepForms',
  'levelLimits', 'policies', 'berryPolicyVersion', 'counts',
  'confirmedCounts', 'items']
const legacyRecordKeys = [...recordKeys.slice(1), 'foodLine']
function validPolicyValues(values, spec, legacyLengths = []) {
  return Array.isArray(values) &&
    (values.length === spec.fields.length || legacyLengths.includes(values.length)) &&
    values.every((v, i) => spec.options[spec.fields[i]].includes(v))
}
function recordDataState(data, catalog) {
  if (!schemaRecord(data)) return 'invalid'
  if (Object.hasOwn(data, 'version')) {
    if (!Number.isSafeInteger(data.version) || data.version < 1) return 'invalid'
    if (data.version !== 1) return 'unknown'
  }
  const legacy = !Object.hasOwn(data, 'version')
  const keys = Object.keys(data)
  if (!keys.every(k => (legacy ? legacyRecordKeys : recordKeys).includes(k)) ||
      (legacy
        ? !['box', 'counts', 'items'].every(k => Object.hasOwn(data, k))
        : !schemaMatches(data, recordKeys))) return 'invalid'
  const box = data.box
  if (!Array.isArray(box) ||
      !box.every(line => typeof line === 'string' && catalog.validBoxLine(line)))
    return 'invalid'
  const perBox = (values, valid) => Array.isArray(values) &&
    values.length === box.length && values.every(valid)
  if (Object.hasOwn(data, 'team')) {
    if (!Array.isArray(data.team) || data.team.length !== catalog.roleCount ||
        !data.team.every(slot => schemaMatches(slot, ['role', 'index']) &&
          catalog.roleOptions.includes(slot.role) &&
          Number.isSafeInteger(slot.index) &&
          slot.index >= -1 && slot.index < box.length)) return 'invalid'
  } else if (!legacy) return 'invalid'
  if (Object.hasOwn(data, 'foodPicks')) {
    // null は指定なし。きのみ・食材の名前はカタログで照合する。
    if (!perBox(data.foodPicks,
      v => v === null || catalog.pickOptions.includes(v))) return 'invalid'
  } else if (!legacy) return 'invalid'
  if (Object.hasOwn(data, 'keepForms')) {
    if (!perBox(data.keepForms, v => typeof v === 'boolean')) return 'invalid'
  } else if (!legacy) return 'invalid'
  if (Object.hasOwn(data, 'levelLimits')) {
    // null は上限なし、'current' は現在Lv止め、数値は上限Lv。
    if (!perBox(data.levelLimits, v => v === null || v === 'current' ||
      (Number.isSafeInteger(v) && v >= 1 && v <= 70))) return 'invalid'
  } else if (!legacy) return 'invalid'
  if (Object.hasOwn(data, 'policies')) {
    if (!schemaMatches(data.policies, Object.keys(catalog.policies)) ||
        !validPolicyValues(data.policies.berry, catalog.policies.berry,
          legacy ? [5] : []) ||
        !validPolicyValues(data.policies.food, catalog.policies.food))
      return 'invalid'
  } else if (!legacy) return 'invalid'
  if (Object.hasOwn(data, 'foodLine')) {
    // policies が無い旧形式だけの項目。食材方針の第1条件として読む。
    if (!legacy || Object.hasOwn(data, 'policies') ||
        !catalog.policies.food.options[catalog.policies.food.fields[0]]
          .includes(Number(data.foodLine))) return 'invalid'
  }
  if (Object.hasOwn(data, 'berryPolicyVersion')) {
    if (!Number.isSafeInteger(data.berryPolicyVersion) ||
        data.berryPolicyVersion < 1) return 'invalid'
    if (data.berryPolicyVersion !== 2) return 'unknown'
  } else if (!legacy) return 'invalid'
  const resources = { counts: data.counts, items: data.items }
  if (Object.hasOwn(data, 'confirmedCounts'))
    resources.confirmedCounts = data.confirmedCounts
  if (!validResourceData(resources, catalog, legacy)) return 'invalid'
  return legacy ? 'legacy' : 'current'
}
function validRecordData(data, catalog) {
  return ['current', 'legacy'].includes(recordDataState(data, catalog))
}

// 旧形式の本体レコードを現行形式へ寄せる移行表。欠落項目は
// 指定なし・既定値として補い、既にある値（空欄・0・null を含む）は
// 変えない。入力は書き換えず新しいオブジェクトを返す。
// 旧標準のきのみ方針（berryPolicyVersion なしで旧標準と完全一致）は
// 現行の標準へ移行する（従来の restoreBerryPolicy と同じ扱い）。
function migrateRecordData(data, catalog) {
  const box = data.box
  const berry = data.policies?.berry
  const oldBerry = !data.berryPolicyVersion && Array.isArray(berry) &&
    [5, 8].includes(berry.length) &&
    berry.every((n, i) => n === catalog.oldBerryPolicy[i])
  return {
    version: 1,
    box: [...box],
    team: data.team
      ? data.team.map(slot => ({ ...slot }))
      : catalog.defaultTeam.map(slot => ({ ...slot })),
    foodPicks: data.foodPicks ? [...data.foodPicks] : box.map(() => null),
    keepForms: data.keepForms ? [...data.keepForms] : box.map(() => false),
    levelLimits: data.levelLimits ? [...data.levelLimits] : box.map(() => null),
    policies: {
      berry: oldBerry ? [...catalog.defaultPolicies.berry]
        : berry ? (berry.length === 5 ? [...berry, 0, 3, 50] : [...berry])
        : [...catalog.defaultPolicies.berry],
      food: data.policies?.food ? [...data.policies.food]
        : Object.hasOwn(data, 'foodLine')
          ? [Number(data.foodLine), 0, 0, 0, 70]
          : [...catalog.defaultPolicies.food],
    },
    berryPolicyVersion: 2,
    counts: catalog.stockIds.map((_, i) => data.counts[i] ?? 0),
    confirmedCounts: [...(data.confirmedCounts ?? [])],
    items: Object.fromEntries(catalog.itemKeys.map(k =>
      [k, data.items[k] ?? null])),
  }
}

// 完全バックアップ {format:'sleep-checker-backup', version:1,
// exportedAt?, appVersion?, box?, parameters?, fields?, resources?,
// sort?}（#4）。書き出しUIのチェック項目と1対1のセクション型で、
// 含まれるセクションだけを読み込み時に置き換え、含まれない
// セクションは現在値を保持する。全セクション
// そろったものが完全バックアップ。少なくとも1セクションは必要。
//   box        {box, team, foodPicks, keepForms, levelLimits}
//              個体・個体別指定・編成（team は役割と個体index）
//   parameters {values, policies, roles}
//              パラメーター・厳選方針・編成の役割
//   fields     解放状況データか未設定を表す null（キー削除で未設定へ）
//   resources  {counts, confirmedCounts, items} 育成資源・アメ在庫
//   sort       {key, dirs} 並び順・方向
// box と parameters が両方あるときは、team の役割と roles が
// 一致すること（どちらを正とするか曖昧にしない）。box だけの
// 読み込みでは team の役割は使わず、現在の役割を保持する。
// 個体情報を含まない設定共有（parameters＋任意で fields /
// resources、sort なし）は従来の設定移行JSONで書き出すため、
// この形式には現れない。お知らせ既読・スクショドラフト・旧キーは
// 含めない。catalog は本体・設定・解放状況の検証カタログに
// sortOptions を足したもの。
function validBoxSection(section, catalog) {
  if (!schemaMatches(section,
      ['box', 'team', 'foodPicks', 'keepForms', 'levelLimits']))
    return false
  const box = section.box
  if (!Array.isArray(box) ||
      !box.every(line => typeof line === 'string' && catalog.validBoxLine(line)))
    return false
  const perBox = (values, valid) => Array.isArray(values) &&
    values.length === box.length && values.every(valid)
  return Array.isArray(section.team) &&
    section.team.length === catalog.roleCount &&
    section.team.every(slot => schemaMatches(slot, ['role', 'index']) &&
      catalog.roleOptions.includes(slot.role) &&
      Number.isSafeInteger(slot.index) &&
      slot.index >= -1 && slot.index < box.length) &&
    perBox(section.foodPicks,
      v => v === null || catalog.pickOptions.includes(v)) &&
    perBox(section.keepForms, v => typeof v === 'boolean') &&
    perBox(section.levelLimits, v => v === null || v === 'current' ||
      (Number.isSafeInteger(v) && v >= 1 && v <= 70))
}
function validBackupData(data, catalog) {
  const sections = ['box', 'parameters', 'fields', 'resources', 'sort']
  const allowed = ['format', 'version', 'exportedAt', 'appVersion', ...sections]
  if (!schemaRecord(data) ||
      !Object.keys(data).every(k => allowed.includes(k)) ||
      data.format !== 'sleep-checker-backup' || data.version !== 1 ||
      ('exportedAt' in data && typeof data.exportedAt !== 'string') ||
      ('appVersion' in data && typeof data.appVersion !== 'string') ||
      !sections.some(k => Object.hasOwn(data, k)))
    return false
  if (Object.hasOwn(data, 'box') && !validBoxSection(data.box, catalog))
    return false
  if (Object.hasOwn(data, 'parameters')) {
    const parameters = data.parameters
    if (!schemaMatches(parameters, ['values', 'policies', 'roles']) ||
        !validSettingValues(parameters.values, catalog) ||
        !validPoliciesData(parameters.policies, catalog) ||
        !validRolesData(parameters.roles, catalog)) return false
    if (Object.hasOwn(data, 'box') &&
        !parameters.roles.every((role, i) => role === data.box.team[i].role))
      return false
  }
  if (Object.hasOwn(data, 'fields') &&
      !(data.fields === null ||
        validFieldUnlockData(data.fields, catalog.fieldIds))) return false
  if (Object.hasOwn(data, 'resources') &&
      !validResourceData(data.resources, catalog)) return false
  if (!Object.hasOwn(data, 'sort')) return true
  const sort = data.sort
  return schemaMatches(sort, ['key', 'dirs']) &&
    catalog.sortOptions.includes(sort.key) &&
    schemaRecord(sort.dirs) &&
    Object.keys(sort.dirs).every(k => catalog.sortOptions.includes(k)) &&
    Object.values(sort.dirs).every(v => v === 'asc' || v === 'desc')
}
