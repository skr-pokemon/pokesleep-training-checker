// パラメーターのうち個体や在庫に依存しない値。既存の厳選方針・編成はボックスと一緒に保存する。
const settingGroups = {
  // 島の週割り振りとEX島の好物指定（#13）。島の定義は
  // species.js の fieldDefs が正で、入力欄は index.html に同じ
  // 識別子で置く（ずれは check.cjs で照合する）。
  field: fieldDefs.flatMap(def => [fieldWeekId(def.id),
    ...(def.ex ? fieldFavIds(def.id) : [])]).join(' '),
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
// 検証の定義は schema.js の仕様表・移行表に集約する（#35）。
// 種族データ由来の列挙値だけ、ここでカタログとして渡す。
function settingCatalog() {
  const options = {
    // field / berry は従来項目（旧形式）の検証用。
    field:['-1',...groups.map((_,i) => String(i))],
    berry:['',...berries],
  }
  // シアンEXのメイン候補はシアンの好物3種だけ（#13）。
  for (const def of fieldDefs)
    if (def.mainBerries) options['mainBerry-' + def.id] = ['',...def.mainBerries]
  return {options}
}
function validSetting(id,value) {
  return validSettingValue(id,value,settingCatalog())
}
function policyCatalog() {
  return Object.fromEntries(Object.entries(policies).map(([type,{fields}]) =>
    [type,{fields,options:Object.fromEntries(fields.map(id =>
      [id,policyOptions(id).map(([n]) => n)]))}]))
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
  updateFieldPlan()
  syncBoostCap()
  syncBoostQuick()
}
// 週割り振りの合計表示、EX好物欄の出し分け、未解放の島への
// 警告（#13）。未解放でも割り振りは可能で、警告だけ出す。
// 解放状況が未設定なら警告しない。割り振り自体は勝手に変えない。
function fieldPlanWeeks() {
  return fieldDefs.map(def => {
    const value = +$(fieldWeekId(def.id)).value
    return Number.isFinite(value) ? Math.min(4, Math.max(0, value)) : 0
  })
}
function updateFieldPlan() {
  const weeks = fieldPlanWeeks()
  const total = weeks.reduce((sum, w) => sum + w, 0)
  const totalNode = $('fieldPlanTotal')
  if (totalNode)
    totalNode.textContent = total
      ? '合計 ' + (Math.round(total * 100) / 100) + ' 週' +
        (Math.abs(total - 4) < 0.005 ? '' : '（4週でなくても比率で評価します）')
      : '未割り振りです。全ての島を均等に評価します。'
  for (const [i, def] of fieldDefs.entries()) {
    if (!def.ex) continue
    const node = $('favOptions-' + def.id)
    if (node) node.hidden = !(weeks[i] > 0)
    for (const id of fieldFavIds(def.id)) {
      const mark = $(id + 'Mark')
      if (mark) mark.innerHTML = itemDot($(id).value)
    }
  }
  const warnNode = $('fieldPlanWarn')
  if (warnNode) {
    const locked = fieldUnlocked
      ? fieldDefs.filter((def, i) =>
          weeks[i] > 0 && !fieldUnlocked.includes(def.id))
      : []
    warnNode.textContent = locked.length
      ? '未解放の島に割り振っています：' +
        locked.map(def => def.name).join('、') +
        '。将来行く前提の評価として、そのまま計算します。'
      : ''
  }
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
  $('settingsError').textContent = storageProtected(settingsKey)
    ? '保持中の設定データがあるため、設定は保存されていません。画面上部の案内を確認してください。'
    : '設定をブラウザに保存できません。'
  return false
}
// 未知版・不正な必須データの保持案内（#35 PR2）。保持中は保存値を
// 上書きせず、控えのファイル保存と、明示的な破棄による上書き許可を出す。
function protectStorageData(kind,label,reason,rawByKey) {
  const entry = {kind,label,reason,keys:Object.keys(rawByKey),raw:rawByKey}
  for (const key of entry.keys) storageProtect(key,entry)
  renderProtectedNotice()
  return entry
}
function renderProtectedNotice() {
  const notice = $('protectedNotice')
  if (!notice) return
  const entries = [...new Set(storageProtectedEntries())]
  notice.hidden = !entries.length
  notice.replaceChildren()
  for (const entry of entries) {
    const text = document.createElement('p')
    text.textContent = (entry.reason === 'unknown'
      ? '新しい形式の' + entry.label + 'が保存されています。このバージョンでは読み込めないため、上書きせず保持しています。'
      : '読み込めない' + entry.label + 'が保存されています。上書きせず保持しています。') +
      '画面の変更はこのデータには保存されません。新しいバージョンで開くか、控えを保存してから破棄してください。'
    const save = document.createElement('button')
    save.type = 'button'
    save.id = 'protectedExport-' + entry.kind
    save.textContent = '保持中のデータをファイルに保存'
    save.onclick = () => exportProtectedData(entry)
    const discard = document.createElement('button')
    discard.type = 'button'
    discard.id = 'protectedDiscard-' + entry.kind
    discard.textContent = '破棄して上書きを許可'
    discard.onclick = () => discardProtectedData(entry)
    notice.append(text,save,discard)
  }
}
function exportProtectedData(entry) {
  const data = Object.fromEntries(Object.entries(entry.raw).map(([key,raw]) => {
    try { return [key,JSON.parse(raw)] } catch { return [key,raw] }
  }))
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob(
    [JSON.stringify({label:entry.label,data},null,2)],
    {type:'application/json;charset=utf-8'}))
  link.download = datedFile('ProtectedData','json')
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href),5000)
}
function discardProtectedData(entry) {
  if (!confirm('保持中の' + entry.label + 'を破棄し、現在の画面の内容で上書きを許可しますか？\nこの操作は取り消せません。')) return
  for (const key of entry.keys) storageUnprotect(key)
  if (entry.kind === 'record') {
    // 旧キー側を保持していた場合は、破棄とあわせて旧キーを消す。
    if (legacyKey && entry.keys.includes(legacyKey)) storageRemove(legacyKey)
    persist5()
  } else if (entry.kind === 'settings') saveSettings()
  else if (fieldUnlocked) saveFieldUnlock()
  else {
    storageRemove(store5 + ':fields')
    renderFieldUnlock()
  }
  renderProtectedNotice()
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
    if (read.value !== null) {
      let data = null, state = 'invalid'
      try {
        data = JSON.parse(read.value)
        state = settingsDataState(data)
      } catch {}
      if (state === 'current')
        // 旧形式（追加項目なし）は移行表で補ってから項目単位で適用する。
        applySettings(migrateSettingValues(data.values))
      else {
        // 未知版・不正形式は上書きせず保持する。
        protectStorageData('settings','パラメーター設定',state,
          {[settingsKey]:read.value})
        $('settingsError').textContent = '保存した設定を読み込めませんでした。保持中のため上書きしません。'
      }
    }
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
// 画面と保存の原子性（#36）。複数キー更新の保存側ロールバック（#34）と
// 検証・移行表（#35）の上で、適用前の画面状態を控え、保存失敗・反映例外
// では控えを再適用して画面も操作前に戻す。控え範囲は操作ごとに scope で
// 指定できる共通ヘルパーとし、完全バックアップ（#4）でも再利用できる形にする。
// settingsPayload() の lastSettings 更新副作用は分離せず、控え・戻しの対象に含める。
function captureScreenState(scope = {}) {
  const ids = scope.settings ?? settingIds
  return {
    settingIds: ids,
    // 入力途中の空欄・不正値もそのまま戻せるよう、検証を通さず生値を控える。
    settings: Object.fromEntries(ids.map(id => [id,
      id === 'boostCap' ? (boostCapValue === null ? '' : String(boostCapValue)) :
      $(id).type === 'checkbox' ? $(id).checked : $(id).value])),
    lastSettings: {...lastSettings},
    boostCapValue,
    planWasShown,
    policies: scope.policies ? readPolicies() : null,
    roles: scope.roles ? roleDefaults.map((_,i) => $('role'+i)?.value ?? '') : null,
    who: scope.roles ? roleDefaults.map((_,i) => $('who'+i)?.value ?? '') : null,
    started,
    resources: scope.resources ? {
      counts: stock5.map(id => $(id).value),
      confirmedCounts: [...confirmedCounts],
      items: {...inventory},
      stockRows: $('stockRows').innerHTML,
    } : null,
    hasFields: !!scope.fields,
    fields: scope.fields && fieldUnlocked ? [...fieldUnlocked] : null,
    // ボックス本体（#4）。復元前の個体行と個体別指定・編成を控え、
    // 失敗時は readBox の既存経路で読み直して画面を戻す。
    box: scope.box ? {
      raw, label, picks:picks5(), keepForms:keepForms5(),
      limits:levelLimits5(), team:teamSettings(),
    } : null,
    sort: scope.sort ? {key:$('sort').value, dirs:{...sortDirs}} : null,
    planShown: !!$('plan').innerHTML,
  }
}
function restoreScreenSnapshot(snapshot) {
  for (const id of snapshot.settingIds) {
    if (id === 'boostCap') continue
    const node = $(id)
    if (node.type === 'checkbox') node.checked = snapshot.settings[id]
    else node.value = snapshot.settings[id]
  }
  boostCapValue = snapshot.boostCapValue
  for (const id of Object.keys(lastSettings)) delete lastSettings[id]
  Object.assign(lastSettings,snapshot.lastSettings)
  planWasShown = snapshot.planWasShown
  if (snapshot.policies)
    for (const type of Object.keys(policies)) setPolicy(type,snapshot.policies[type])
  if (snapshot.roles) {
    snapshot.roles.forEach((role,i) => { if ($('role'+i)) $('role'+i).value = role })
    snapshot.who.forEach((who,i) => { if ($('who'+i)) $('who'+i).value = who })
  }
  // 編成枠のDOMが無い状態では started を戻すと枠が作られなくなるため、
  // 枠がある場合だけ開始済みとして個体指定を保持する。
  started = snapshot.started && !!$('role0')
  if (snapshot.resources) {
    stock5.forEach((id,i) => $(id).value = snapshot.resources.counts[i])
    confirmedCounts.clear()
    for (const id of snapshot.resources.confirmedCounts) confirmedCounts.add(id)
    for (const key of itemKeys) inventory[key] = snapshot.resources.items[key] ?? null
    $('stockRows').innerHTML = snapshot.resources.stockRows
  }
  if (snapshot.hasFields) {
    fieldUnlocked = snapshot.fields ? [...snapshot.fields] : null
    renderFieldUnlock()
  }
  if (snapshot.sort) {
    $('sort').value = snapshot.sort.key
    sortDirs = {...snapshot.sort.dirs}
  }
  updateControls()
  if (snapshot.box) {
    // 設定・方針・資源を戻したうえで個体行を読み直す。編成枠の
    // 役割と個体指定は控えた team から復元される。
    const box = snapshot.box
    if (!readBox(box.raw, box.label || 'マイボックス', 'txt', true,
        box.picks, box.keepForms, box.team, box.limits))
      throw new Error('box restore failed')
  }
  refresh()
  if (snapshot.planShown) try { allocate() } catch {}
}
// 控えてから適用し、保存まで確定したら成功。保存失敗・反映例外では
// 画面を控えに戻す。戻り値は storageCommit と同じ3値に、適用例外の
// 'apply-failed'（保存には触れていない）を加えたもの。
function runAtomicUpdate(scope,apply,commit,reallocate = false) {
  const snapshot = captureScreenState(scope)
  let result
  try {
    apply()
    result = commit()
  } catch {
    result = 'apply-failed'
  }
  if (result !== 'ok') {
    try {
      restoreScreenSnapshot(snapshot)
    } catch {
      return 'rollback-failed'
    }
    return result
  }
  if (reallocate && snapshot.planShown) try { allocate() } catch {}
  return result
}
// 書き込み先キーのいずれかが保持中（#35）なら、操作を始める前に止める。
// 書き込み先でない保持は素通りさせる。
function hasProtectedWrite(keys) {
  return keys.some(key => storageProtected(key))
}
function resetParameters(group) {
  const full = !group
  const ids = full ? settingIds : settingGroups[group].split(' ')
  const keys = (full || group === 'team') ? [settingsKey,store5] : [settingsKey]
  if (hasProtectedWrite(keys)) {
    const text = '保持中のデータがあるため、初期化を開始できません。画面上部の案内を確認してください。'
    $('settingsError').textContent = text
    if (full) $('resetMessage').textContent = text
    return
  }
  if (full && !confirm('全パラメーター・厳選方針と編成を初期化しますか？ボックス、個体別の指定、所持数は残ります。')) return
  // 編成も含む初期化は設定と本体をまとめて更新する。保存失敗・反映例外では
  // 保存済みデータ（#34）に加えて画面も初期化前に戻す（#36）。
  const result = runAtomicUpdate(
    {settings:ids,policies:full,roles:true},
    () => {
      applySettings(defaultSettings,ids)
      if (full) {
        for (const type of ['berry','food']) setPolicy(type,policies[type].presets[1])
      }
      if (full || group === 'team') started = false
      refresh()
    },
    () => (full || group === 'team') ?
      storageCommit([[settingsKey,settingsPayload()],[store5,recordPayload()]]) :
      (saveSettings() ? 'ok' : 'rolled-back'),
    full || group === 'spending')
  if (result === 'ok') {
    if (full || group === 'team')
      $('settingsError').textContent = $('storeMsg').textContent = ''
    if (full) $('resetMessage').textContent = '設定と編成を初期化しました。'
    return
  }
  const text = result === 'rollback-failed' ?
    '保存状態が中途半端な可能性があります。画面は初期化前の状態に戻しました。再読み込み前に完全バックアップ／設定JSONで控えてください。' :
    result === 'apply-failed' ?
      '初期化できませんでした。画面と保存済みデータは初期化前の状態に戻しました。' :
      '初期化した内容をブラウザに保存できませんでした。保存済みデータは初期化前の状態に戻し、画面も初期化前の状態に戻しました。'
  $('settingsError').textContent = text
  if (full || group === 'team') $('storeMsg').textContent = text
  if (full) $('resetMessage').textContent = text
}

// フィールドの解放状況。週割り振りの未解放警告にだけ使い、評価の重みには使わない。
// 未設定（null）と未解放を区別し、パラメーター初期化では消さない。
// 通常フィールドは解放順序が固定なので累積で持ち、穴のある保存値は正規化する。
// EXは個別。ただしシアンEXはシアン以前の解放を前提とする。
const fieldUnlockIds = fieldDefs.map(def => def.id)
const normalFieldIds = fieldUnlockIds.slice(0, 7)
let fieldUnlocked = null
function normalizeFieldUnlock(unlocked) {
  return normalizeFieldUnlockData(unlocked,fieldUnlockIds,normalFieldIds)
}
function validFieldUnlock(data) {
  return validFieldUnlockData(data,fieldUnlockIds)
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
  updateFieldPlan()
}
function fieldUnlockPayload() {
  return JSON.stringify(fieldUnlockData())
}
function saveFieldUnlock() {
  if (storageWrite(store5 + ':fields', fieldUnlockPayload())) {
    renderFieldUnlock()
    return true
  }
  $('fieldUnlockState').textContent = storageProtected(store5 + ':fields')
    ? '保持中の解放状況があるため、解放状況は保存されていません。画面上部の案内を確認してください。'
    : '解放状況をブラウザに保存できません。'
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
  const read = storageRead(store5 + ':fields')
  if (read.ok && read.value !== null) {
    let data = null, state = 'invalid'
    try {
      data = JSON.parse(read.value)
      state = fieldUnlockDataState(data,fieldUnlockIds)
    } catch {}
    if (state === 'current') {
      fieldUnlocked = normalizeFieldUnlock(data.unlocked)
      normalized = JSON.stringify(fieldUnlockData().unlocked) !==
        JSON.stringify(fieldUnlockIds.filter(id => data.unlocked.includes(id)))
    } else
      // 未知版・不正形式は上書きせず保持する。未設定とは区別する。
      protectStorageData('fields','フィールド解放状況',state,
        {[store5 + ':fields']:read.value})
  }
  renderFieldUnlock()
  if (storageProtected(store5 + ':fields'))
    $('fieldUnlockState').textContent =
      '読み込めない解放状況を保持中です。上書きしません。'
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
// 書き出し（#4）。設定ダイアログで含める内容を選び、初期値は
// 全選択。選択は保存せず、開くたび全選択に戻す（うっかり欠けた
// バックアップを防ぐ）。形式は選択で決まる：
// - 全選択：完全バックアップ（sleep-checker-backup、全セクション）
// - ボックスなし・パラメーターあり・並び順なし：従来の設定共有
//   JSON（sleep-checker-settings。個体情報を含まず読み込み互換）
// - それ以外：選んだセクションだけのバックアップ（部分選択。
//   読み込み時は含まれない内容を現在値のまま保持する）
// 個体情報（ボックス）を含む選択はファイルのみで、コピーは無効。
const exportChoiceIds = {
  box:'exportBox', parameters:'exportParameters', fields:'exportFields',
  resources:'exportResources', sort:'exportSort',
}
function exportSelection() {
  return Object.fromEntries(Object.entries(exportChoiceIds)
    .map(([key,id]) => [key, !!$(id).checked]))
}
function exportSettings(date = new Date(),
    selection = {fields:true, resources:false}) {
  const data = {
    format:'sleep-checker-settings', version:1,
    exportedAt:localTimestamp(date), appVersion:$('appVersion').textContent,
    values:settingValues(), policies:readPolicies(),
    roles:roleDefaults.map((_,i) => chosenRole(i)),
  }
  if (selection.fields && fieldUnlocked) data.fields = fieldUnlockData()
  if (selection.resources) data.resources = resourceSnapshot()
  return data
}
function backupCatalog() {
  return {
    ...settingCatalog(),
    ...recordCatalog(),
    fieldIds:fieldUnlockIds,
    sortOptions:[...$('sort').options].map(o => o.value),
  }
}
function validBackup(data) {
  return validBackupData(data,backupCatalog())
}
const fullExportSelection = {box:true, parameters:true, fields:true,
  resources:true, sort:true}
function exportBackup(date = new Date(), selection = fullExportSelection) {
  const record = JSON.parse(recordPayload())
  const data = {
    format:'sleep-checker-backup', version:1,
    exportedAt:localTimestamp(date), appVersion:$('appVersion').textContent,
  }
  if (selection.box) data.box = {
    box:record.box, team:record.team, foodPicks:record.foodPicks,
    keepForms:record.keepForms, levelLimits:record.levelLimits,
  }
  if (selection.parameters) data.parameters = {
    values:settingValues(), policies:record.policies,
    roles:record.team.map(slot => slot.role),
  }
  if (selection.fields) data.fields = fieldUnlockData() || null
  if (selection.resources) data.resources = {
    counts:record.counts, confirmedCounts:record.confirmedCounts,
    items:record.items,
  }
  if (selection.sort)
    data.sort = {key:$('sort').value, dirs:{...sortDirs}}
  return data
}
function exportData(date = new Date(), selection = exportSelection()) {
  return !selection.box && selection.parameters && !selection.sort
    ? exportSettings(date,selection)
    : exportBackup(date,selection)
}
function updateExportUI() {
  const selection = exportSelection()
  const any = Object.values(selection).some(Boolean)
  const full = Object.values(selection).every(Boolean)
  $('exportSave').disabled = !any
  $('exportCopy').disabled = !any || selection.box
  $('exportNote').textContent = !any
    ? '書き出す内容を1つ以上選んでください。'
    : full
      ? 'すべて含む完全バックアップとして保存します。個体情報を含むため、コピーはできません。共有には使わないでください。'
      : selection.box
        ? '選んだ内容だけのバックアップとして保存します。個体情報を含むため、コピーはできません。'
        : !selection.parameters || selection.sort
          ? '個体情報を含まない、選んだ内容だけのバックアップとして保存・コピーできます。'
          : '個体情報を含まない設定共有用JSONとして保存・コピーできます。'
}
function resourceSnapshot() {
  return {
    counts:stock5.map(k => k === 'shards' && $(k).value === '' ? '' : num(k)),
    confirmedCounts:[...confirmedCounts],
    items:inventory,
  }
}
function validTransfer(data) {
  return validTransferData(data,{
    ...settingCatalog(),
    policies:policyCatalog(),
    roleOptions:[...roles,...foodList.map(k=>'食材・'+k)],
    roleCount:roleDefaults.length,
    fieldIds:fieldUnlockIds,
    stockIds:stock5,
    itemKeys,
    shardsId:'shards',
  })
}
async function writeExport(copy) {
  const selection = exportSelection(), msg = $('exportMsg')
  if (!Object.values(selection).some(Boolean) || (copy && selection.box))
    return
  const now = new Date(), data = exportData(now,selection)
  const valid = data.format === 'sleep-checker-backup'
    ? validBackup(data) : validTransfer(data)
  if (!valid) {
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
    a.download = datedFile(data.format === 'sleep-checker-backup'
      ? 'SleepBackup'
      : data.resources ? 'SleepSettings_Resources' : 'SleepSettings',
      'json',now)
    a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),5000)
    msg.textContent = Object.values(selection).every(Boolean)
      ? '完全バックアップの保存を開始しました。'
      : '保存を開始しました。'
  }
}
async function loadTransfer(file,active) {
  // 完全バックアップはボックス分が増える。個体行は1匹あたり
  // 数十バイト程度で、数千匹でも1MBに届かないため、上限は
  // 余裕を持って5MBとする（設定共有JSONも同じ読み込み口）。
  if (file.size > 5000000) throw new Error()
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
// 読み込み口の統一（#4 PR2）。完全バックアップと設定共有JSONを
// format で判別して振り分ける。旧形式（ボックスTXT・CSV・TSV、
// アメ在庫CSV・TSV）は形式も確認の粒度も違うため現行導線のまま
// 残し、ここに入れられた場合は案内だけ出す。
function restoreTransfer() {
  const msg = $('transferMsg')
  let data
  try {
    data = JSON.parse($('transferText').value)
  } catch {
    msg.textContent = 'JSONとして読み込めません。変更はありません。旧形式のボックス（TXT・CSV・TSV）は「ボックス管理・読込」から、アメ在庫（CSV・TSV）は「アメ在庫」から読み込んでください。'
    return
  }
  if (data?.format === 'sleep-checker-backup') {
    if (Number.isSafeInteger(data.version) && data.version !== 1) {
      msg.textContent = '新しい形式のバックアップです。このバージョンでは読み込めません。変更はありません。'
      return
    }
    if (!validBackup(data)) {
      msg.textContent = 'バックアップの形式や値が正しくありません。変更はありません。'
      return
    }
    restoreBackup(data)
    return
  }
  if (data?.format === 'sleep-checker-settings' &&
      Number.isSafeInteger(data.version) && data.version !== 1) {
    msg.textContent = '新しい形式の設定JSONです。このバージョンでは読み込めません。変更はありません。'
    return
  }
  if (!validTransfer(data)) {
    msg.textContent = '形式や設定値が正しくありません。変更はありません。完全バックアップと設定共有用JSONを読み込めます。'
    return
  }
  const r = data.resources
  // 書き込み先が保持中なら、確認ダイアログの前に止める（#36）。
  // 解放状況がJSONに無い場合の保持中解放状況は書き込み先でないため素通りする。
  const keys = [store5,settingsKey]
  if (data.fields) keys.push(store5 + ':fields')
  if (hasProtectedWrite(keys)) {
    msg.textContent = '保持中のデータがあるため、復元を開始できません。画面上部の案内を確認してください。'
    return
  }
  const note = (r ? '育成資源' + stock5.length + '項目とアメ在庫' + itemKeys.length +
    '項目も、不明・空欄を含めて上書きします。' : '育成資源とアメ在庫は変更しません。') +
    (data.fields ? 'フィールドの解放状況も上書きします。' : 'フィールドの解放状況は変更しません。')
  if (!confirm(transferSummary(data) + '設定' + Object.keys(data.values).length + '項目、厳選方針2種、編成の役割5枠を復元しますか？\n' +
    note + '\nボックスと個体別の指定は残ります。役割に合わない編成枠は自動選出に戻ります。')) {
    msg.textContent = '復元をキャンセルしました。'
    return
  }
  // 旧形式（追加項目なし）の補完は移行表に任せ、正規化まで終えてから適用する。
  const values = migrateSettingValues(data.values)
  // 解放状況・本体・設定をまとめて更新し、途中失敗・反映例外では
  // 保存済みデータ（#34）に加えて画面も復元前に戻す（#36）。
  const result = runAtomicUpdate(
    {settings:settingIds,policies:true,roles:true,resources:!!r,fields:!!data.fields},
    () => {
      applySettings(values)
      syncBoostCap()
      for (const type of Object.keys(policies)) setPolicy(type,data.policies[type])
      data.roles.forEach((role,i) => $('role'+i).value = role)
      if (r) {
        restoreResources(r)
        $('stockRows').replaceChildren()
      }
      if (data.fields) setFieldUnlock(data.fields)
      refresh()
    },
    () => {
      const entries = []
      if (data.fields) entries.push([store5 + ':fields',fieldUnlockPayload()])
      entries.push([store5,recordPayload()],[settingsKey,settingsPayload()])
      return storageCommit(entries)
    },
    true)
  if (result === 'ok') {
    $('settingsError').textContent = $('storeMsg').textContent = ''
    renderFieldUnlock()
    msg.textContent = '復元しました。'
  } else if (result === 'rollback-failed') {
    msg.textContent = '保存状態が中途半端な可能性があります。画面は復元前の状態に戻しました。再読み込み前に完全バックアップ／設定JSONで控えてください。'
  } else if (result === 'apply-failed') {
    msg.textContent = '復元できませんでした。画面と保存済みデータは復元前の状態に戻しました。'
  } else {
    msg.textContent = 'ブラウザに保存できませんでした。保存済みデータは復元前の状態に戻し、画面も復元前の状態に戻しました。'
  }
}

// 完全バックアップの復元（#4 PR2）。含まれるセクションだけを
// 置き換え、含まれないセクションは現在値を保持する。追加・マージは
// しない（個体の同一性判定ができないため）。検証・正規化を先に
// 終え、書き込み先が保持中なら確認の前に止める。画面スナップ
// ショット（ボックス本体含む）を控えてから適用し、保存は
// storageCommit で一括する。保存失敗・反映例外・容量不足では
// 画面と保存の両方を復元前に戻し、成功表示は全成功時のみ。
const backupSectionNames = {
  box:'ボックス・個体別の指定・編成',
  parameters:'パラメーター・厳選方針・編成の役割',
  fields:'フィールド解放状況',
  resources:'育成資源・アメ在庫',
  sort:'ボックスの並び順',
}
function restoreBackup(data) {
  const msg = $('transferMsg')
  const sections = Object.keys(backupSectionNames)
    .filter(key => Object.hasOwn(data, key))
  const has = key => sections.includes(key)
  // 書き込み先キー。並び順は低重要度だが、失敗時に画面と保存を
  // そろえるため同じ一括更新に含める。
  const keys = []
  if (has('box') || has('parameters') || has('resources')) keys.push(store5)
  if (has('parameters')) keys.push(settingsKey)
  if (has('fields')) keys.push(store5 + ':fields')
  if (has('sort')) keys.push(store5 + ':sort', store5 + ':sortDirs')
  if (hasProtectedWrite(keys)) {
    msg.textContent = '保持中のデータがあるため、復元を開始できません。画面上部の案内を確認してください。'
    return
  }
  const kept = Object.keys(backupSectionNames).filter(key => !has(key))
  const lines = [transferSummary(data).trimEnd(),
    sections.length === Object.keys(backupSectionNames).length
      ? '完全バックアップを復元しますか？現在の内容はすべて置き換わります。'
      : 'バックアップを復元しますか？含まれる内容だけを置き換えます。',
    '上書きする内容：' + sections.map(key => backupSectionNames[key]).join('、')]
  if (has('box')) {
    const box = data.box
    const count = values => values.filter(Boolean).length
    lines.push('個体数　現在 ' + all.length + ' 匹 → 復元後 ' +
      box.box.length + ' 匹（厳選終了・食材指定 ' +
      count(box.foodPicks) + ' 件、進化させない指定 ' +
      count(box.keepForms) + ' 件、育成上限 ' +
      count(box.levelLimits) + ' 件、編成の個体指定 ' +
      box.team.filter(slot => slot.index >= 0).length + ' 枠）')
    if (!has('parameters'))
      lines.push('編成の役割は現在のまま保持し、個体指定だけを復元します。')
  }
  if (has('fields'))
    lines.push(data.fields === null
      ? 'フィールド解放状況は未設定に戻ります。'
      : 'フィールド解放状況は保存時点の内容に置き換わります。')
  if (kept.length)
    lines.push('保持する内容：' +
      kept.map(key => backupSectionNames[key]).join('、'))
  if (!confirm(lines.join('\n'))) {
    msg.textContent = '復元をキャンセルしました。'
    return
  }
  // 旧形式（追加項目なし）の補完は移行表に任せ、正規化まで終えてから適用する。
  const values = has('parameters') ? migrateSettingValues(data.parameters.values) : null
  const result = runAtomicUpdate(
    {settings:has('parameters') ? settingIds : [],
      policies:has('parameters'), roles:has('parameters') || has('box'),
      resources:has('resources'), fields:has('fields'),
      box:has('box'), sort:has('sort')},
    () => {
      if (has('parameters')) {
        applySettings(values)
        syncBoostCap()
        for (const type of Object.keys(policies))
          setPolicy(type, data.parameters.policies[type])
        data.parameters.roles.forEach((role, i) => $('role' + i).value = role)
      }
      if (has('resources')) {
        restoreResources(data.resources)
        $('stockRows').replaceChildren()
      }
      if (has('fields')) {
        if (data.fields === null) {
          fieldUnlocked = null
          renderFieldUnlock()
        } else setFieldUnlock(data.fields)
      }
      if (has('sort')) {
        $('sort').value = data.sort.key
        sortDirs = {...data.sort.dirs}
      }
      if (has('box')) {
        // parameters が無い場合は現在の役割を保持し、個体指定だけ使う。
        const slots = data.box.team.map((slot, i) => ({
          role: has('parameters') ? slot.role : chosenRole(i),
          index: slot.index,
        }))
        const restored = readBox(data.box.box.join('\n'), 'マイボックス',
          'txt', true, data.box.foodPicks, data.box.keepForms, slots,
          data.box.levelLimits)
        if (!restored || all.length !== data.box.box.length)
          throw new Error('box restore failed')
      } else refresh()
    },
    () => {
      const entries = []
      if (has('box') || has('parameters') || has('resources'))
        entries.push([store5, recordPayload()])
      if (has('parameters')) entries.push([settingsKey, settingsPayload()])
      if (has('fields'))
        entries.push([store5 + ':fields',
          data.fields === null ? null : fieldUnlockPayload()])
      if (has('sort'))
        entries.push([store5 + ':sort', data.sort.key],
          [store5 + ':sortDirs', JSON.stringify(data.sort.dirs)])
      return storageCommit(entries)
    },
    true)
  if (result === 'ok') {
    $('settingsError').textContent = $('storeMsg').textContent = ''
    renderFieldUnlock()
    msg.textContent = '復元しました。'
  } else if (result === 'rollback-failed') {
    msg.textContent = '保存状態が中途半端な可能性があります。画面は復元前の状態に戻しました。再読み込み前に完全バックアップで控えてください。'
  } else if (result === 'apply-failed') {
    msg.textContent = '復元できませんでした。画面と保存済みデータは復元前の状態に戻しました。'
  } else {
    msg.textContent = 'ブラウザに保存できませんでした。保存済みデータは復元前の状態に戻し、画面も復元前の状態に戻しました。'
  }
}
