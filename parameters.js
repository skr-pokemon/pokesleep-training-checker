// パラメーターのうち個体や在庫に依存しない値。既存の厳選方針・編成はボックスと一緒に保存する。
const settingGroups = {
  field: 'field ex weight mainB sub1 sub2',
  cooking: 'pot plus camp meal',
  training: 'evo',
  spending: 'use mode days rateS rateM rateL usePile strictShards boostCap',
  team: 'compareSlot horizon goldPlan',
  daily: 'energy gather noDay night noNight buff capInv pity',
  weights: 'qualityW quickW stackW varieties limitFood weakW',
}
const settingIds = Object.values(settingGroups).join(' ').split(' ')
// 配分案のブースト使用上限。未設定（null）は設定枠そのままを意味し、
// 数値入力欄には実効値を表示するため、保存値はこの変数で持つ。
// 設定した値は保存され、リロードしても保持される。「設定枠に戻す」で未設定に戻る。
let boostCapValue = null
// refresh() の draw() が配分案表示を消すため、種類・日数の変更前に
// 表示済みだったかを保持し、変更後に即再計算する。
let planWasShown = false
function boostFrame() {
  const mode = +$('mode').value
  const days = Math.min(7, Math.max(1, Math.floor(+$('days').value) || 1))
  return days * (mode === 5 ? 500 : mode === 4 ? 50 : 0)
}
function boostCap() {
  const frame = boostFrame()
  return boostCapValue === null ? frame : Math.min(boostCapValue, frame)
}
function syncBoostCap() {
  const frame = boostFrame()
  // 設定枠が減ったら保存値を丸める。枠0（使用しない）の間は保存値を残し、
  // 再び使う設定に戻したときに復元する。
  if (frame && boostCapValue !== null && boostCapValue > frame) boostCapValue = frame
  const cap = boostCap(), input = $('boostCap'), range = $('boostCapRange')
  if (!input || !range) return
  input.value = cap
  input.max = frame
  input.disabled = !frame
  const step = +$('mode').value === 5 ? 50 : 10
  // 数値入力の1個単位の値をスライダー位置にも正確に反映する。
  range.step = cap % step ? 1 : step
  range.max = frame
  range.value = cap
  range.disabled = !frame
  $('boostCapReset').disabled = !frame || boostCapValue === null
}
function setBoostCap(value) {
  boostCapValue = value === null ? null :
    Math.min(Math.max(0, value), boostFrame())
  syncBoostCap()
  saveSettings()
  if ($('plan').innerHTML) allocate()
}
function settingValues() {
  return Object.fromEntries(settingIds.map(id => {
    if (id === 'boostCap')
      return [id, boostCapValue === null ? '' : String(boostCapValue)]
    const node = $(id)
    return [id,node.type === 'checkbox' ? node.checked : node.value]
  }))
}
function validSetting(id,value) {
  // 空欄は未設定（設定枠そのまま）。0〜3500の整数文字列だけを受け付ける。
  if (id === 'boostCap')
    return value === '' ||
      (typeof value === 'string' && /^(?:0|[1-9][0-9]*)$/.test(value) && +value <= 3500)
  const node = $(id)
  if (node.type === 'checkbox') return typeof value === 'boolean'
  if (typeof value !== 'string') return false
  if (node.options) return Array.from(node.options).some(o => o.value === value)
  if (node.type !== 'number') return true
  if (!/^(?:[0-9]+|[0-9]*[.][0-9]+)$/.test(value) || !Number.isFinite(+value) || +value > Number.MAX_SAFE_INTEGER) return false
  const step = Number(node.step || 1)
  return +value >= Number(node.min) && (!node.max || +value <= +node.max) &&
    Number.isInteger((+value - Number(node.min))/step)
}
function applySettings(values,ids = settingIds) {
  for (const id of ids) {
    if (!validSetting(id,values[id])) continue
    if (id === 'boostCap')
      boostCapValue = values[id] === '' ? null : +values[id]
    else if ($(id).type === 'checkbox') $(id).checked = values[id]
    else $(id).value = values[id]
  }
  updateControls()
}
// ボックス上部のクイック切替（#61案B）。種類・日数は全体設定として
// パラメーターの育成資源と同じ保存項目 mode / days を読み書きし、
// 保存項目は増やさない。使用上限のような配分固有の調整は配分案内に置く。
function syncBoostQuick() {
  const mode = $('modeQuick'), days = $('daysQuick')
  if (!mode || !days) return
  mode.value = $('mode').value
  days.value = String(Math.min(7, Math.max(1, Math.floor(+$('days').value) || 1)))
  // 「使用しない」の間は日数を無効化する。値は保持し、再び使う設定に
  // 戻すと復元する（ブースト使用上限と同じ流儀）。
  days.disabled = $('mode').value === '1'
}
function updateControls() {
  $('boostDays').hidden = $('mode').value === '1'
  $('exOptions').hidden = $('ex').value === '0'
  syncBoostCap()
  syncBoostQuick()
}
// 設定の保存文字列。複数キー更新（復元・初期化・削除）では
// storageCommit に渡すため、書き込みと分けて組み立てる。
function settingsPayload() {
  const values = settingValues()
  for (const id of settingIds) if (validSetting(id,values[id])) lastSettings[id] = values[id]
  return JSON.stringify({version:1,values:lastSettings})
}
function saveSettings() {
  if (storageWrite(settingsKey,settingsPayload())) {
    $('settingsError').textContent = ''
    return true
  }
  $('settingsError').textContent = '設定をブラウザに保存できません。'
  return false
}
function initSettings() {
  initFieldUnlock()
  const cancelTransfer = textFileInput('transferFile','transferMsg',loadTransfer,() => {
    $('transferText').value = ''
  })
  $('transferText').addEventListener('input',cancelTransfer)
  $('settings').addEventListener('close',cancelTransfer)
  try {
    const read = storageRead(settingsKey)
    if (!read.ok) throw new Error()
    const data = JSON.parse(read.value)
    if (data?.version === 1 && data.values) applySettings(data.values)
  } catch {
    $('settingsError').textContent = '保存した設定を読み込めませんでした。'
  }
  updateControls()
  Object.assign(lastSettings,settingValues())
  const panel = $('paramsPanel')
  panel.addEventListener('input',e => {
    if (e.target.id === 'mode' || e.target.id === 'days')
      planWasShown = planWasShown || !!$('plan').innerHTML
  }, true)
  panel.addEventListener('input',e => {
    if (settingIds.includes(e.target.id)) {
      updateControls()
      saveSettings()
    }
  })
  panel.addEventListener('change',e => {
    const id = e.target.id
    if (!settingIds.includes(id)) return
    if (!validSetting(id,settingValues()[id])) {
      applySettings(lastSettings,[id])
      refresh()
    }
    saveSettings()
    // 種類・日数の変更で実効上限が変わったら、表示済みの配分案も更新する。
    if ((id === 'mode' || id === 'days') && (planWasShown || $('plan').innerHTML))
      allocate()
    planWasShown = false
  })
  $('boostCap').addEventListener('input',e => {
    const value = e.target.value
    if (!/^(?:0|[1-9][0-9]*)$/.test(value)) return
    setBoostCap(+value)
  })
  $('boostCap').addEventListener('change',() => syncBoostCap())
  $('boostCapRange').addEventListener('input',e => {
    const step = +$('mode').value === 5 ? 50 : 10
    setBoostCap(Math.round(+e.target.value / step) * step)
  })
  $('boostCapReset').addEventListener('click',() => setBoostCap(null))
  // クイック切替は既存のパラメーター変更と同じ経路を通す（保存・再計算・
  // 表示済み配分案の即再計算・使用上限の丸め／維持・スライダー刻み）。
  for (const [quick,target] of [['modeQuick','mode'],['daysQuick','days']])
    $(quick).addEventListener('change',e => {
      const shown = !!$('plan').innerHTML
      $(target).value = e.target.value
      updateControls()
      saveSettings()
      refresh()
      if (shown) allocate()
    })
}
function teamSettings(skip = null) {
  const order = all.filter(p => p.i !== skip).sort((a,b) => a.i-b.i)
  return roleDefaults.map((_,i) => ({
    role: chosenRole(i), index: order.indexOf(member(i)),
  }))
}
function resetParameters(group) {
  const full = !group
  if (full && !confirm('全パラメーター・厳選方針と編成を初期化しますか？ボックス、個体別の指定、所持数は残ります。')) return
  applySettings(defaultSettings,full ? settingIds : settingGroups[group].split(' '))
  if (full) {
    for (const type of ['berry','food']) setPolicy(type,policies[type].presets[1])
  }
  if (full || group === 'team') started = false
  refresh()
  // 編成も含む初期化は設定と本体をまとめて更新し、途中失敗時は戻す。
  const result = (full || group === 'team') ?
    storageCommit([[settingsKey,settingsPayload()],[store5,recordPayload()]]) :
    (saveSettings() ? 'ok' : 'rolled-back')
  if (full || group === 'team')
    $('settingsError').textContent = $('storeMsg').textContent = result === 'ok' ? '' :
      '初期化した内容をブラウザに保存できませんでした。'
  if ((full || group === 'spending') && $('plan').innerHTML) allocate()
  if (full) $('resetMessage').textContent = result === 'ok' ?
    '設定と編成を初期化しました。' :
    result === 'rollback-failed' ?
      '画面では初期化しましたが、保存状態が中途半端な可能性があります。再読み込み前にTXT／設定JSONで控えてください。' :
      '画面では初期化しましたが、ブラウザに保存できませんでした。保存済みデータは初期化前の状態に戻しました。再読み込みすると初期化前の状態に戻ります。'
}

// フィールドの解放状況。評価には使わず、今後の機能の土台として保存する。
// 未設定（null）と未解放を区別し、パラメーター初期化では消さない。
// 通常フィールドは解放順序が固定なので累積で持ち、穴のある保存値は正規化する。
// EXは個別。ただしシアンEXはシアン以前の解放を前提とする。
const fieldUnlockIds = ['wakakusa','cyan','taupe','snowdrop','lapis','old-gold','amber','wakakusa-ex','cyan-ex']
const normalFieldIds = fieldUnlockIds.slice(0, 7)
let fieldUnlocked = null
function normalizeFieldUnlock(unlocked) {
  const set = new Set(unlocked)
  let furthest = Math.max(0, ...normalFieldIds.map((id, i) => set.has(id) ? i : 0))
  if (set.has('cyan-ex')) furthest = Math.max(furthest, normalFieldIds.indexOf('cyan'))
  return fieldUnlockIds.filter((id, i) =>
    i < normalFieldIds.length ? i <= furthest : set.has(id))
}
function validFieldUnlock(data) {
  return !!data && typeof data === 'object' && !Array.isArray(data) &&
    Object.keys(data).length === 2 && data.version === 1 &&
    Array.isArray(data.unlocked) &&
    data.unlocked.every(id => fieldUnlockIds.includes(id)) &&
    new Set(data.unlocked).size === data.unlocked.length
}
function fieldUnlockData() {
  return fieldUnlocked &&
    {version:1, unlocked:fieldUnlockIds.filter(id => fieldUnlocked.includes(id))}
}
function renderFieldUnlock() {
  for (const box of document.querySelectorAll('.fieldUnlockBox'))
    box.checked = !!fieldUnlocked?.includes(box.value)
  $('fieldUnlockState').textContent = fieldUnlocked
    ? '解放済み ' + fieldUnlockData().unlocked.length + ' / ' + fieldUnlockIds.length +
      ' フィールド（ワカクサ含む）'
    : '未設定です。チェックすると解放状況として保存されます。'
}
function fieldUnlockPayload() {
  return JSON.stringify(fieldUnlockData())
}
function saveFieldUnlock() {
  if (storageWrite(store5 + ':fields', fieldUnlockPayload())) return true
  $('fieldUnlockState').textContent = '解放状況をブラウザに保存できません。'
  return false
}
// 画面への反映だけ。複数キー更新（設定JSON復元）では保存を storageCommit に任せる。
function setFieldUnlock(data) {
  fieldUnlocked = normalizeFieldUnlock(data.unlocked)
  renderFieldUnlock()
}
function applyFieldUnlock(data) {
  setFieldUnlock(data)
  return saveFieldUnlock()
}
function initFieldUnlock() {
  let normalized = false
  try {
    const data = JSON.parse(storageRead(store5 + ':fields').value)
    if (validFieldUnlock(data)) {
      fieldUnlocked = normalizeFieldUnlock(data.unlocked)
      normalized = JSON.stringify(fieldUnlockData().unlocked) !==
        JSON.stringify(fieldUnlockIds.filter(id => data.unlocked.includes(id)))
    }
  } catch {}
  renderFieldUnlock()
  if (normalized) saveFieldUnlock()
  for (const box of document.querySelectorAll('.fieldUnlockBox'))
    box.addEventListener('change', () => {
      const set = new Set(fieldUnlocked ?? ['wakakusa'])
      const index = normalFieldIds.indexOf(box.value)
      if (index >= 0) {
        if (box.checked) normalFieldIds.slice(0, index + 1).forEach(id => set.add(id))
        else {
          normalFieldIds.slice(index).forEach(id => set.delete(id))
          if (index <= normalFieldIds.indexOf('cyan')) set.delete('cyan-ex')
        }
      } else if (box.checked) {
        set.add(box.value)
        if (box.value === 'cyan-ex')
          normalFieldIds.slice(0, normalFieldIds.indexOf('cyan') + 1)
            .forEach(id => set.add(id))
      } else set.delete(box.value)
      fieldUnlocked = normalizeFieldUnlock([...set])
      renderFieldUnlock()
      saveFieldUnlock()
    })
  $('allFieldsUnlocked').addEventListener('click', () => {
    fieldUnlocked = [...fieldUnlockIds]
    renderFieldUnlock()
    saveFieldUnlock()
  })
}

// 外部保存は許可した項目だけを組み立てる。ボックスのレコードや個体の番号は含めない。
function localTimestamp(date) {
  const pad = n => String(n).padStart(2,'0')
  const day = [date.getFullYear(),date.getMonth()+1,date.getDate()].map(pad).join('-')
  const time = [date.getHours(),date.getMinutes(),date.getSeconds()].map(pad).join(':')
  const offset = -date.getTimezoneOffset(), mins = Math.abs(offset)
  const zone = (offset >= 0 ? '+' : '-') + pad(Math.floor(mins/60)) + ':' + pad(mins%60)
  return day + 'T' + time + zone
}
function datedFile(title,ext,date = new Date()) {
  const stamp = localTimestamp(date).slice(0,19).replace(/[-:]/g,'').replace('T','_')
  return title + '_' + stamp + '.' + ext
}
function exportSettings(date = new Date()) {
  const data = {
    format:'sleep-checker-settings', version:1,
    exportedAt:localTimestamp(date), appVersion:$('appVersion').textContent,
    values:settingValues(), policies:readPolicies(),
    roles:roleDefaults.map((_,i) => chosenRole(i)),
  }
  if (fieldUnlocked) data.fields = fieldUnlockData()
  if ($('includeResources').checked) data.resources = resourceSnapshot()
  return data
}
function resourceSnapshot() {
  return {
    counts:stock5.map(k => k === 'shards' && $(k).value === '' ? '' : num(k)),
    confirmedCounts:[...confirmedCounts],
    items:inventory,
  }
}
function validTransfer(data) {
  const record = v => v && typeof v === 'object' && !Array.isArray(v)
  const matches = (v,keys) => record(v) && Object.keys(v).length === keys.length &&
    keys.every(k => Object.hasOwn(v,k))
  const count = v => Number.isSafeInteger(v) && v >= 0
  // strictShards は v0.13.0、boostCap は v0.14.0 で追加。旧形式（項目なし）は
  // strictShards は既定オン、boostCap は未設定（設定枠そのまま）として受け付ける。
  const valueIds = settingIds.filter(id =>
    !['strictShards','boostCap'].includes(id) ||
    (record(data?.values) && Object.hasOwn(data.values,id)))
  if (data?.format !== 'sleep-checker-settings' || data.version !== 1 ||
      !matches(data.values,valueIds) || !valueIds.every(id => validSetting(id,data.values[id])) ||
      !matches(data.policies,Object.keys(policies))) return false
  for (const [type,{fields}] of Object.entries(policies)) {
    const values = data.policies[type]
    if (!Array.isArray(values) || values.length !== fields.length ||
        !fields.every((id,i) => policyOptions(id).some(([n]) => n === values[i]))) return false
  }
  const options = [...roles,...foodList.map(k=>'食材・'+k)]
  if (!Array.isArray(data.roles) || data.roles.length !== roleDefaults.length ||
      !data.roles.every(role => options.includes(role))) return false
  if (Object.hasOwn(data,'fields') && !validFieldUnlock(data.fields)) return false
  if (!Object.hasOwn(data,'resources')) return true
  const r = data.resources
  return matches(r,['counts','items','confirmedCounts']) &&
    Array.isArray(r.counts) && r.counts.length === stock5.length &&
    r.counts.every((v,i) => count(v) || (stock5[i] === 'shards' && v === '')) &&
    Array.isArray(r.confirmedCounts) && r.confirmedCounts.every(k => stock5.includes(k)) &&
    matches(r.items,itemKeys) && itemKeys.every(k => r.items[k] === null || count(r.items[k]))
}
async function writeTransfer(copy) {
  const now = new Date(), data = exportSettings(now), msg = $('transferMsg')
  if (!validTransfer(data)) {
    msg.textContent = '設定値と所持数を確認してください。書き出せませんでした。'
    return
  }
  const text = JSON.stringify(data)
  if (copy) {
    try {
      await navigator.clipboard.writeText(text)
      msg.textContent = 'コピーしました。'
    } catch {
      $('transferText').value = text
      $('transferText').select()
      msg.textContent = '自動コピーできませんでした。選択した文字列をコピーしてください。'
    }
  } else {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([text],{type:'application/json'}))
    a.download = datedFile(data.resources ? 'SleepSettings_Resources' : 'SleepSettings','json',now)
    a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),5000)
    msg.textContent = '保存を開始しました。'
  }
}
async function loadTransfer(file,active) {
  if (file.size > 500000) throw new Error()
  const text = await file.text()
  if (!active()) return
  $('transferText').value = text
  $('transferMsg').textContent = 'ファイルを読み込みました。まだ設定は変わっていません。'
}
function transferSummary(data) {
  const date = typeof data.exportedAt === 'string' ? new Date(data.exportedAt) : null
  const time = date && Number.isFinite(date.getTime()) ? date.toLocaleString('ja-JP') : '不明'
  const version = typeof data.appVersion === 'string' && /^\d{1,5}\.\d{1,5}\.\d{1,5}$/.test(data.appVersion)
    ? 'v' + data.appVersion : '不明'
  return '保存日時（端末時間）　' + time + '\n保存時のバージョン　' + version + '\n\n'
}
function restoreTransfer() {
  const msg = $('transferMsg')
  let data
  try {
    data = JSON.parse($('transferText').value)
    if (!validTransfer(data)) throw new Error()
  } catch {
    msg.textContent = '形式や設定値が正しくありません。変更はありません。'
    return
  }
  const r = data.resources
  const note = (r ? '育成資源' + stock5.length + '項目とアメ在庫' + itemKeys.length +
    '項目も、不明・空欄を含めて上書きします。' : '育成資源とアメ在庫は変更しません。') +
    (data.fields ? 'フィールドの解放状況も上書きします。' : 'フィールドの解放状況は変更しません。')
  if (!confirm(transferSummary(data) + '設定' + Object.keys(data.values).length + '項目、厳選方針2種、編成の役割5枠を復元しますか？\n' +
    note + '\nボックスと個体別の指定は残ります。役割に合わない編成枠は自動選出に戻ります。')) {
    msg.textContent = '復元をキャンセルしました。'
    return
  }
  applySettings(data.values)
  if (!Object.hasOwn(data.values,'strictShards')) $('strictShards').checked = true
  if (!Object.hasOwn(data.values,'boostCap')) boostCapValue = null
  syncBoostCap()
  for (const type of Object.keys(policies)) setPolicy(type,data.policies[type])
  data.roles.forEach((role,i) => $('role'+i).value = role)
  if (r) {
    restoreResources(r)
    $('stockRows').replaceChildren()
  }
  if (data.fields) setFieldUnlock(data.fields)
  refresh()
  if ($('plan').innerHTML) allocate()
  // 解放状況・本体・設定をまとめて更新し、途中失敗時は保存済みデータを
  // 復元前の状態に戻す。画面まで戻す原子性は #36 で扱う。
  const entries = []
  if (data.fields) entries.push([store5 + ':fields',fieldUnlockPayload()])
  entries.push([store5,recordPayload()],[settingsKey,settingsPayload()])
  const result = storageCommit(entries)
  if (result === 'ok') {
    $('settingsError').textContent = $('storeMsg').textContent = ''
    renderFieldUnlock()
    msg.textContent = '復元しました。'
  } else if (result === 'rollback-failed') {
    msg.textContent = '画面に反映しましたが、保存状態が中途半端な可能性があります。再読み込み前にTXT／設定JSONで控えてください。'
  } else {
    msg.textContent = '画面に反映しましたが、ブラウザに保存できませんでした。保存済みデータは復元前の状態に戻しました。再読み込みすると復元前の状態に戻ります。'
  }
}
