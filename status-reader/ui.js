const file = document.getElementById('file')
const message = document.getElementById('message')
const results = document.getElementById('results')
const rows = document.getElementById('rows')
const food = document.getElementById('food')
let serial = 0
function reset() {
  serial++
  file.value = ''
  results.hidden = true
  rows.replaceChildren()
  food.replaceChildren()
  chosen.value=''
  ribbon.selectedIndex=0
  mint.checked=false
  keepForm.checked=pick.checked=false
  requirements.replaceChildren()
  registration.textContent=''
  duplicate.hidden=true
  handoff.textContent='ボックスに追加'
  document.getElementById('basis').open=false
  slots.replaceChildren()
  myth.hidden=true
  handoff.disabled=true
  choiceNote.textContent=draftError.textContent=''
  panel.hidden=true
  clockInputs.forEach(input=>{input.value='';input.oninput=null})
  noTime.onclick=null
  capacityInput.oninput=noCapacity.onclick=null
  capacityInput.value=''
  timeCrop.width=0
  timeStatus.textContent=''
  rows.oninput=skillName.onchange=null
  evidence.replaceChildren()
  matches.replaceChildren()
  summaryText.textContent=condition.textContent=skillName.value=""
  document.getElementById('extra').open = false
  document.getElementById('reference').textContent = ''
  message.textContent = ''
}
document.getElementById('clear').onclick = reset

function row(ctx,field,i) {
  const label = document.createElement('label')
  const title = document.createElement('span')
  title.className = 'line'
  const name = field.label || (i===0 ? 'ポケモンのレベル' : i===1 ? 'せいかく' : 'サブスキル Lv.'+levels[i-2])
  const color = field.group === 'blue' ? '水色' : field.group === 'gold' ? '金色' : ''
  title.textContent = name + (color ? '（'+color+'）' : '')
  const state = document.createElement('small')
  title.append(state)
  const crop = document.createElement('canvas')
  if (field.rect) {
    const [,,w,h] = field.rect
    crop.width = w; crop.height = h
    crop.getContext('2d').drawImage(ctx.canvas,...field.rect,0,0,w,h)
  }
  const numeric = i===0 || field.max
  const input = document.createElement(numeric || field.optional ? 'input':'select')
  input.setAttribute('aria-label',name)
  if (field.optional) {
    input.type = 'text'
    input.maxLength = 40
    input.placeholder = '任意・空欄でもOK'
    input.autocomplete = 'off'
  } else if (numeric) {
    input.type = 'number'; input.inputMode = 'numeric'
    input.min = 1; input.max = field.max || 70; input.placeholder = name+'を入力'
  } else {
    input.add(new Option('選択してください',''))
    for (const word of i===1 ? names : fullSubs) input.add(new Option(word,word))
  }
  input.value = field.text
  function mark(edited) {
    if (field.optional && !input.value) {
      label.classList.remove('attention')
      state.textContent = '任意'
      return
    }
    const missing = !input.value || !input.validity.valid
    label.classList.toggle('attention',missing || (!edited && field.review))
    state.textContent = missing ? (edited ? '要入力' : '未検出') :
      edited ? '修正済み' : field.review ? '要確認' : '読み取り候補'
  }
  mark(false)
  input.oninput = () => mark(true)
  label.append(title,crop,input)
  if (field.optional) rows.prepend(label)
  else rows.append(label)
}

imageInput(file, file.parentElement, message, async ([imageFile]) => {
  reset()
  const id = serial
  message.textContent = '画像を読み取っています…'
  const url = URL.createObjectURL(imageFile)
  const canvas = document.createElement('canvas')
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    if (id !== serial) return
    const scale = Math.min(1,1500/img.width,3400/img.height)
    canvas.width = Math.round(img.width*scale); canvas.height = Math.round(img.height*scale)
    const ctx = canvas.getContext('2d',{willReadFrequently:true})
    ctx.drawImage(img,0,0,canvas.width,canvas.height)
    const result = StatusReader.scan(ctx)
    if (!result) {
      message.textContent = '2本の見出しを検出できません。両方が見える縦向きのスクショを選び直してください。'
      return
    }
    document.getElementById('layout').textContent =
      (result.fraction < .82 ? '余白の広い配置（iPad相当）' : '全幅に近い配置（iPhone相当）') +
      ' · 見出し幅 '+Math.round(result.fraction*100)+'%'
    showFood(Ingredients.scan(ctx,result.food))
    result.fields.forEach((field,i)=>row(ctx,field,i))
    showCandidates(ctx,result.evidence)
    document.getElementById('reference').textContent = result.reference.join(' ／ ')
    message.textContent = ''
    results.hidden = false
  } catch {
    message.textContent = '画像を処理できませんでした。PNGまたはJPEGで試してください。'
  } finally {
    URL.revokeObjectURL(url)
    canvas.width = 0
  }
})

function showFood(result) {
  const header = document.createElement('div')
  header.className='line'
  const label=document.createElement('label')
  label.htmlFor='pattern'
  label.textContent='食材構成'
  const state=document.createElement('small')
  state.textContent=result.value ? '要確認' : '要選択'
  header.append(label,state)
  const icons=document.createElement('div')
  icons.className='icons'
  result.slots.forEach(({canvas},i)=>{
    const tile=document.createElement('figure')
    const caption=document.createElement('figcaption')
    caption.textContent='Lv.'+[1,30,60][i]
    tile.append(canvas,caption)
    icons.append(tile)
  })
  const select=document.createElement('select')
  select.id='pattern'
  select.add(new Option('食材構成を選択',''))
  for (const p of result.patterns) select.add(new Option(p,p))
  select.value=result.value
  const note=document.createElement('small')
  note.textContent=result.note
  select.onchange=()=>{
    state.textContent=select.value ? '手動選択' : '要選択'
    note.textContent=select.value ? '選択した構成を登録画面に引き継ぎます。' : result.note
  }
  const normal=document.createElement('div')
  normal.id='regular'
  normal.append(select,note)
  if (result.thirdUnknown) {
    const hint=document.createElement('small')
    hint.id='thirdFoodHint'
    normal.append(hint)
  }
  food.append(header,icons,normal)
}

const panel=document.getElementById('speciesPanel')
const skillName=document.getElementById('skillName')
const evidence=document.getElementById('evidence')
const summaryText=document.getElementById('summary')
const matches=document.getElementById('matches')
const condition=document.getElementById('condition')
skillName.add(new Option('未検出・選択してください',''))
for (const skill of SpeciesCandidates.skills) skillName.add(new Option(skill,skill))

const clockInputs=Array.from(document.querySelectorAll('#duration input'))
const timeCrop=document.getElementById('timeCrop')
const noTime=document.getElementById('noTime')
const capacityInput=document.getElementById('capacityInput')
const noCapacity=document.getElementById('noCapacity')
const timeStatus=document.getElementById('timeStatus')

function showCandidates(ctx,{main,nameRect,capacity,capacityRect,duration,timeRect}) {
  timeCrop.hidden=!timeRect
  if (timeRect) {
    timeCrop.width=timeRect[2]; timeCrop.height=timeRect[3]
    timeCrop.getContext('2d').drawImage(ctx.canvas,...timeRect,0,0,timeCrop.width,timeCrop.height)
  }
  let checkCapacity=capacity?.review
  capacityInput.value=capacity?.text || ''
  capacityInput.oninput=()=>{checkCapacity=false;refresh()}
  noCapacity.onclick=()=>{
    capacityInput.value=''
    checkCapacity=false
    refresh()
  }
  let checkTime=duration?.review
  clockInputs.forEach((input,i)=>{
    input.value=duration?.parts[i] ?? ''
    input.oninput=()=>{checkTime=false;refresh()}
  })
  noTime.onclick=()=>{
    clockInputs.forEach(input=>input.value='')
    refresh()
  }
  const nature=rows.querySelector('select')
  panel.hidden=false
  for (const rect of [nameRect,capacityRect]) {
    if (!rect) continue
    const crop=document.createElement('canvas')
    crop.width=rect[2]; crop.height=rect[3]
    crop.getContext('2d').drawImage(ctx.canvas,...rect,0,0,crop.width,crop.height)
    evidence.append(crop)
  }
  skillName.value=main?.text || ''
  let checkName=main?.review
  const level=rows.querySelector('input[type=number]')
  const subs=Array.from(rows.querySelectorAll('select')).slice(1)
  function refresh() {
    const [h,m,s]=clockInputs.map(el=>el.valueAsNumber)
    const time=clockInputs.every(el=>el.validity.valid && el.value!=='') ? h*3600+m*60+s : 0
    const count=capacityInput.validity.valid ? capacityInput.valueAsNumber : NaN
    const current=SpeciesCandidates.find(skillName.value,count,
      level.valueAsNumber,subs.map(s=>s.value),time,nature.value)
    timeStatus.textContent=current.skipped || (current.used ?
      (checkTime?'要確認・':'')+'時間で照合　'+current.before+'件 → '+current.keys.length+'件' :
      time ? '候補がないため時間は未使用です。' : '時間は未使用です。入力する場合は0時間も記入してください。')
    matches.replaceChildren()
    displayCandidates(current.keys || [])
    condition.textContent=capacityInput.validity.valid ? '' : '所持数は1〜999の整数で入力してください。'

    if (current.reason) {
      summaryText.textContent=current.reason
      return
    }
    const {keys,missing,bonus}=current
    const uncertain=current.skipped || (current.used && (checkTime || nature.closest('label').classList.contains('attention'))) ||
      checkName || checkCapacity || missing ||
      [level,...subs.slice(0,levels.filter(l=>l<=level.valueAsNumber).length)]
        .some(el=>el.closest('label').classList.contains('attention'))
    if (current.hasCapacity) condition.textContent+='最大所持数 '+count+'個 ／ 解放済みの所持数補正 +'+bonus+
      (missing ? '（未検出 '+missing+'枠を考慮）' : '')+' ／ リボン全段階を考慮'
    if (!keys.length) summaryText.textContent='一致なし。スキル名・所持数・個体レベルとサブスキルを確認してください。'
    else if (!current.hasCapacity) {
      summaryText.textContent='「'+skillName.value+'」'+(current.used ? 'とおてつだい時間' : 'のみ')+
        'で照合（候補 '+keys.length+'件）。'+(current.skipped || '最大所持数は「推定の根拠」で入力できます。')
    }
    else if (keys.length===1 && !uncertain && baseCapacity[keys[0]]!=null)
      summaryText.textContent='推定候補　'+formLabel(keys[0])
    else {
      summaryText.textContent='未確定（候補 '+keys.length+'件）'+(uncertain ? '　読み取り内容を確認してください。' : '')
    }
  }
  rows.oninput=e=>{ if (!e.target.matches('input[type=text]')) refresh() }
  skillName.onchange=()=>{checkName=false;refresh()}
  refresh()
}

const chosen=document.getElementById('chosen')
const myth=document.getElementById('myth')
const slots=document.getElementById('slots')
const handoff=document.getElementById('handoff')
const draftError=document.getElementById('draftError')
const choiceNote=document.getElementById('choiceNote')
for (const k of [...dex5].sort((a,b)=>formLabel(a).localeCompare(formLabel(b),'ja')))
  chosen.add(new Option(formLabel(k),String(k)))

function markChoice() {
  let matched=false
  for (const button of matches.children) {
    const selected=button.value===chosen.value
    button.setAttribute('aria-pressed',String(selected))
    matched ||= selected
  }
  choiceNote.textContent=!chosen.value ? '候補が1件でも、選択してから進んでください。' :
    matched ? '選択中　'+formLabel(chosen.value) : '候補外の種族を選択しています。'
  updateRegistration()
}
const filterNames=document.getElementById('filterNames')
const filterEmpty=document.getElementById('filterEmpty')
filterNames.oninput=()=>{
  const kana=text=>text.normalize('NFKC').replace(/[ぁ-ゖ]/g,c=>String.fromCharCode(c.charCodeAt(0)+96))
  const word=kana(filterNames.value.trim())
  for (const button of matches.children) button.hidden=!kana(button.textContent).includes(word)
  filterEmpty.hidden=!!matches.querySelector('button:not([hidden])')
  matches.scrollTop=0
}
function displayCandidates(keys) {
  filterNames.hidden=keys.length<=8
  filterNames.value=''
  filterEmpty.hidden=true
  matches.scrollTop=0
  for (const k of [...keys].sort((a,b)=>formLabel(a).localeCompare(formLabel(b),'ja'))) {
    const button=document.createElement('button')
    button.textContent=formLabel(k)
    button.value=String(k)
    button.onclick=()=>{
      if (chosen.value===button.value) return
      chosen.value=button.value
      selectSpecies()
    }
    matches.append(button)
  }
  markChoice()
}
function selectSpecies() {
  const key=Number(chosen.value)
  const special=SpecialFood.get(key)
  myth.hidden=!special
  document.getElementById('regular').hidden=!!special
  food.querySelector('.line').hidden=!!special
  slots.replaceChildren()
  if (special) SpecialFood.controls(slots,key,[0,0,0])
  const pattern=document.getElementById('pattern')
  for (const option of pattern.options) {
    option.disabled=!!key && db[key][5]==='―' && option.value.includes('C')
    // 種族が決まったら食材名を併記し、未確定・特殊構成では前の種族の食材名を残さない。
    option.textContent=!option.value ? '食材構成を選択' :
      key && !special ? patternLabel(key,option.value) : option.value
  }
  if (pattern.selectedOptions[0]?.disabled) {
    pattern.value=''
    pattern.onchange()
  }
  const hint=document.getElementById('thirdFoodHint')
  if (hint) {
    hint.textContent=''
    if (key && !special) {
      const [b,c]=db[key].slice(4,6)
      hint.textContent='Lv.60の食材を確認してください。AAB は'+b+(c==='―' ? 'です。' : '、AAC は'+c+'です。')
    }
  }
  draftError.textContent=''
  markChoice()
}
const ribbon=document.getElementById('ribbon')
const mint=document.getElementById('mint')
const keepForm=document.getElementById('keepForm')
const pick=document.getElementById('pick')
const registration=document.getElementById('registration')
const duplicate=document.getElementById('duplicate')
const target=new URL('../',location.href)
const [boxKey,oldKey]=storageKeys(target.pathname)
let existing=[]
function loadExisting() {
  try {
    const data=JSON.parse(localStorage.getItem(boxKey) ?? localStorage.getItem(oldKey))
    existing=(data?.box || []).map(recordHeader)
  } catch {
    existing=null
  }
}
const requirements=document.getElementById('requirements')
function updateRegistration() {
  const foodInput=document.getElementById('pattern')
  if (!foodInput) return
  const key=Number(chosen.value)
  const special=SpecialFood.get(key)
  const [levelInput,skillInput]=rows.querySelectorAll('input[type=number]')
  const level=levelInput.valueAsNumber, skill=skillInput.valueAsNumber
  const [natureInput,...subInputs]=rows.querySelectorAll('select')
  const nature=natureInput.value, subs=subInputs.map(el=>el.value)
  const nick=rows.querySelector('input[type=text]').value.trim()
  const pattern=foodInput.value
  registration.textContent=key ? [formLabel(key),level ? 'Lv.'+level : '',nick].filter(Boolean).join('　') : ''
  duplicate.hidden=!existing?.some(p=>p.id+4096*p.f===key && p.L===level && p.nick===nick)

  const issues=[]
  if (!dex5.includes(key)) issues.push(['ポケモンの種類',chosen])
  if (!special && (!pattern || foodInput.selectedOptions[0]?.disabled))
    issues.push(['食材構成',foodInput])
  if (!Number.isInteger(level) || level<1 || level>70) issues.push(['レベル（1〜70）',levelInput])
  if (!nature) issues.push(['せいかく',natureInput])
  subs.forEach((value,i)=>{
    if (value && subs.indexOf(value)!==i)
      issues.push(['サブスキル Lv.'+levels[i]+'（重複）',subInputs[i]])
  })
  if (!Number.isInteger(skill) || skill<1 || skill>8)
    issues.push(['メインスキルレベル（1〜8）',skillInput])
  handoff.disabled=issues.length>0 || !existing
  requirements.classList.toggle('ready',!handoff.disabled)
  requirements.replaceChildren(issues.length ? '入力・修正が必要な項目（'+issues.length+'件）' : '')
  for (const [name,input] of issues) {
    const link=document.createElement('button')
    link.type='button'
    link.textContent=name
    link.onclick=()=>{
      input.focus({preventScroll:true})
      input.scrollIntoView({block:'center'})
    }
    requirements.append(link)
  }
  if (!existing) requirements.append('ボックスを読み込めません。ブラウザの保存設定やデータを確認してください。')
  if (handoff.disabled) return
  requirements.textContent='必須項目がそろいました。'
  return {key,level,skill,nature,subs,pattern:special?null:pattern,
    ribbon:ribbon.selectedIndex,mint:mint.checked,
    keepForm:keepForm.checked,pick:pick.checked,
    items:special?SpecialFood.read(slots):null,nick:rows.querySelector('input[type=text]').value}
}
loadExisting()
window.addEventListener('storage',()=>{loadExisting();updateRegistration()})
results.addEventListener('input',event=>{
  draftError.textContent=''
  // 種族と数値・スキルの編集時は候補の更新に伴って再判定される。
  if (event.target.matches('input[type=text]') && rows.contains(event.target)) updateRegistration()
})
food.addEventListener('change',updateRegistration)
chosen.onchange=selectSpecies
handoff.onclick=()=>{
  const draft=updateRegistration()
  if (!draft) return
  const token=Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('')
  draft.token=token
  try {
    sessionStorage.setItem('reader:'+target.pathname,JSON.stringify(draft))
    target.hash='reader-'+token
    location.replace(target.href)
    handoff.disabled=true
    handoff.textContent='登録中…'
  } catch {
    draftError.textContent='一時保存できませんでした。ブラウザのストレージ設定をご確認ください。'
  }
}
