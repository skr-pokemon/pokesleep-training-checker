// パラメーターのうち個体や在庫に依存しない値。既存の厳選方針・編成はボックスと一緒に保存する。
const settingGroups = {
  field: 'field ex weight mainB sub1 sub2',
  cooking: 'pot plus camp meal',
  training: 'evo',
  spending: 'use mode days rateS rateM rateL usePile',
  team: 'compareSlot horizon goldPlan',
  daily: 'energy gather noDay night noNight buff capInv pity',
  weights: 'qualityW quickW stackW varieties limitFood weakW',
}
const settingIds = Object.values(settingGroups).join(' ').split(' ')
function settingValues() {
  return Object.fromEntries(settingIds.map(id => {
    const node = $(id)
    return [id,node.type === 'checkbox' ? node.checked : node.value]
  }))
}
function validSetting(id,value) {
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
    if ($(id).type === 'checkbox') $(id).checked = values[id]
    else $(id).value = values[id]
  }
  updateControls()
}
function updateControls() {
  $('boostDays').hidden = $('mode').value === '1'
  $('exOptions').hidden = $('ex').value === '0'
}
function saveSettings() {
  const values = settingValues()
  for (const id of settingIds) if (validSetting(id,values[id])) lastSettings[id] = values[id]
  try {
    localStorage.setItem(settingsKey,JSON.stringify({version:1,values:lastSettings}))
    $('settingsError').textContent = ''
    return true
  } catch {
    $('settingsError').textContent = '設定をブラウザに保存できません。'
    return false
  }
}
function initSettings() {
  try {
    const data = JSON.parse(localStorage.getItem(settingsKey))
    if (data?.version === 1 && data.values) applySettings(data.values)
  } catch {
    $('settingsError').textContent = '保存した設定を読み込めませんでした。'
  }
  updateControls()
  Object.assign(lastSettings,settingValues())
  const panel = $('paramsPanel')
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
  const saved = saveSettings()
  if (full || group === 'team') persist5()
  if (full) $('resetMessage').textContent = saved && !$('storeMsg').textContent ?
    '設定と編成を初期化しました。' : '初期化した内容を保存できませんでした。'
}
