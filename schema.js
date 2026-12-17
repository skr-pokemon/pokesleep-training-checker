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
const settingSpecs = {
  field: { type: 'select', optionsFrom: 'field', default: '-1' },
  ex: { type: 'select', options: ['0', '1', '2'], default: '0' },
  weight: { type: 'number', min: 0, max: 100, step: 1, default: '50' },
  mainB: { type: 'select', optionsFrom: 'berry', default: '' },
  sub1: { type: 'select', optionsFrom: 'berry', default: '' },
  sub2: { type: 'select', optionsFrom: 'berry', default: '' },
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

// 旧形式の設定値を現行形式へ寄せる。項目なしの任意項目だけを補い、
// 既にある値は変えない。入力は書き換えず新しいオブジェクトを返す。
function migrateSettingValues(values) {
  if (!schemaRecord(values)) return values
  const migrated = { ...values }
  for (const { id, absent } of settingMigrations)
    if (!Object.hasOwn(migrated, id)) migrated[id] = absent
  return migrated
}

function validSettingValue(id, value, catalog) {
  const spec = settingSpecs[id]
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
function validSettingValues(values, catalog) {
  if (!schemaRecord(values)) return false
  const keys = Object.keys(values)
  return keys.every(id => settingSpecIds.includes(id)) &&
    settingSpecIds.every(id =>
      optionalSettingIds.includes(id) || Object.hasOwn(values, id)) &&
    keys.every(id => validSettingValue(id, values[id], catalog))
}

// ブラウザ保存の設定 {version:1, values}。起動時は項目単位の退避を
// するため、ここでは「適用してよい形か」だけを見る。
function validSettingsData(data) {
  return schemaVersionState(data, 1) === 'current' && schemaRecord(data.values)
}

// フィールド解放状況 {version:1, unlocked}。キー不在（未設定）と
// 未解放は呼び出し側で区別する。穴のある値は検証を通し、
// normalizeFieldUnlockData で累積形に寄せる（現行互換）。
function validFieldUnlockData(data, fieldIds) {
  return schemaRecord(data) && Object.keys(data).length === 2 &&
    data.version === 1 && Array.isArray(data.unlocked) &&
    data.unlocked.every(id => fieldIds.includes(id)) &&
    new Set(data.unlocked).size === data.unlocked.length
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
  for (const [type, { fields, options }] of Object.entries(catalog.policies)) {
    const values = data.policies[type]
    if (!Array.isArray(values) || values.length !== fields.length ||
        !fields.every((id, i) => options[id].includes(values[i]))) return false
  }
  if (!Array.isArray(data.roles) || data.roles.length !== catalog.roleCount ||
      !data.roles.every(role => catalog.roleOptions.includes(role))) return false
  if (Object.hasOwn(data, 'fields') &&
      !validFieldUnlockData(data.fields, catalog.fieldIds)) return false
  if (!Object.hasOwn(data, 'resources')) return true
  const r = data.resources
  return schemaMatches(r, ['counts', 'items', 'confirmedCounts']) &&
    Array.isArray(r.counts) && r.counts.length === catalog.stockIds.length &&
    r.counts.every((v, i) => schemaCount(v) ||
      (catalog.stockIds[i] === catalog.shardsId && v === '')) &&
    Array.isArray(r.confirmedCounts) &&
    r.confirmedCounts.every(k => catalog.stockIds.includes(k)) &&
    new Set(r.confirmedCounts).size === r.confirmedCounts.length &&
    schemaMatches(r.items, catalog.itemKeys) &&
    catalog.itemKeys.every(k => r.items[k] === null || schemaCount(r.items[k]))
}
