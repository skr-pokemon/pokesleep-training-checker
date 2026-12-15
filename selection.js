// 厳選方針は利用者の目安。各条件の達成数を育成点に加算しない。
const policyNames = ['ゆるめ','標準','こだわり','理想個体']
const policies = {
  berry: {
    fields: ['berryCount','berryBonus','berryNature','berrySpeed','berryDeadline'],
    presets: [[70,0,0,0,70],[50,0,1,0,70],[50,50,1,0,70],[25,50,2,0,70]],
  },
  food: {
    fields: ['foodLine','foodBonus','foodNature','foodSpeed','foodDeadline'],
    presets: [[75,0,0,0,70],[85,0,0,0,70],[95,0,1,0,70],[100,50,1,0,70]],
  },
}
function policyOptions(id) {
  if (id === 'foodLine') return Array.from({length:36},(_,i)=>[75+i,(75+i)+'%'])
  if (id.endsWith('Nature')) return [[0,'不問'],[1,'下降補正を除外'],[2,'上昇補正のみ']]
  if (id.endsWith('Speed')) return [[0,'不問'],[1,'SまたはM'],[2,'M必須'],[3,'SとMの両方']]
  const options = [10,25,50,70].map(n=>[n,'Lv.'+n+'まで'])
  return id.endsWith('Bonus') ? [[0,'不問'],...options] : options
}
function readPolicies() {
  return Object.fromEntries(Object.entries(policies).map(([type,{fields}]) =>
    [type,fields.map(id=>Number($(id).value))]))
}
function syncPolicy(type) {
  const {presets,fields} = policies[type]
  const index = presets.findIndex(values=>values.every((n,i)=>n===Number($(fields[i]).value)))
  $(type+'Preset').value = String(index)
  $(type+'Deadline').disabled = !Number($(type+'Speed').value)
  const labels = fields.map(id=>policyOptions(id).find(([n])=>n===Number($(id).value))?.[1])
  $(type+'Summary').textContent = (type==='berry' ? 'きのみの数S '+labels[0] : '供給力 '+labels[0]+'以上') +
    (labels[1]==='不問' ? '' : ' ・ おてボ '+labels[1]) +
    (labels[2]==='不問' ? '' : ' ・ '+(type==='berry'?'速度':'食材確率')+labels[2]) +
    (labels[3]==='不問' ? '' : ' ・ おてスピ '+labels[3]+' '+labels[4])
}
function setPolicy(type,values) {
  const {fields,presets} = policies[type]
  const valid = Array.isArray(values) && fields.every((id,i)=>policyOptions(id).some(([n])=>n===values[i]))
  fields.forEach((id,i)=>$(id).value=String((valid ? values : presets[1])[i]))
  syncPolicy(type)
}
function initPolicies() {
  const options = list => list.map(([n,label])=>'<option value="'+n+'">'+label+'</option>').join('')
  for (const [type,{fields,presets}] of Object.entries(policies)) {
    const select = $(type+'Preset')
    select.innerHTML = options(policyNames.map((name,i)=>[i,name])) + '<option value="-1" disabled>カスタム</option>'
    select.onchange = () => { setPolicy(type,presets[Number(select.value)]); refresh(); persist5() }
    for (const id of fields) {
      $(id).innerHTML = options(policyOptions(id))
      $(id).onchange = () => { syncPolicy(type); refresh(); persist5() }
    }
    $(type+'Reset').onclick = () => { setPolicy(type,presets[1]); refresh(); persist5() }
    setPolicy(type,presets[1])
  }
}

function checkSelection(p,rule,ratio,ss=p.ss) {
  const [first,bonus,nature,speed,deadline] = rule
  const checks = []
  const add = (label,ok) => checks.push({label,ok})
  function skill(j,by) {
    const level = levels[ss.indexOf(j)]
    add(fullSubs[j]+'（Lv.'+by+'まで）・'+(level?'Lv.'+level:'未所持'),level<=by)
  }
  if (p.berry) skill(0,first)
  else add('供給力 '+first+'%以上 ・ '+dec(ratio)+'%',ratio>=first)
  if (bonus) skill(3,bonus)
  if (nature) {
    const t = p.T
    const raised = p.berry ? t>=13 && t<=16 : t>=21
    const lowered = (p.berry ? [5,9,17,21] : [6,11,14,19]).includes(t)
    add((p.berry?'速度':'食材確率')+(nature===1?'下降を除外':'上昇必須')+' ・ '+
      (p.mint?'ミント適用':names[p.N])+'（'+(raised?'上昇':lowered?'下降':'無補正')+'）',
      nature===1 ? !lowered : raised)
  }
  if (speed===1) {
    const l = Math.min(...[7,13].map(j=>levels[ss.indexOf(j)] || Infinity))
    add('おてスピSまたはM（Lv.'+deadline+'まで）・'+(isFinite(l)?'Lv.'+l:'未所持'),l<=deadline)
  } else if (speed) {
    skill(7,deadline)
    if (speed===3) skill(13,deadline)
  }
  return checks
}

function selectionResult(p,rule,ratio=p.foodRatio) {
  const checks = checkSelection(p,rule,ratio)
  const met = checks.filter(c=>c.ok).length
  const result = {checks,met,qualified:met===checks.length,upgrade:[]}
  if (result.qualified) return result
  // 速度・食材確率の強化だけが対象。未解放枠を含め同じ強化先があれば不可。
  const slots = p.ss.flatMap((j,i) =>
    (j===13 || (!p.berry && j===14)) && levels[i]<=70 && !p.ss.includes(up[j]) ? [i] : [])
  const paths = slots.map(i=>[i])
  if (slots.length===2) paths.push(slots)
  for (const path of paths) {
    const ss = p.ss.map((j,i)=>path.includes(i)?up[j]:j)
    const key = p.berry ? '' : mainIngredient(p)
    const next = p.berry ? 0 : 100 * standardYield({...p,active:l=>ss.filter((_,i)=>levels[i]<=l)})[key]/foodStandards[key].amount
    if (checkSelection(p,rule,next,ss).every(c=>c.ok)) {
      result.upgrade = path.map(i=>fullSubs[ss[i]]+'（Lv.'+levels[i]+'枠）')
      break
    }
  }
  return result
}
