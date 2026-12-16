// 厳選方針は利用者の目安。各条件の達成数を育成点に加算しない。
const policyNames = ['ゆるめ','標準','こだわり','理想個体']
const policies = {
  berry: {
    fields: ['berryCount','berryBonus','berryNature','berrySpeed','berryDeadline','allowFast','fastSkills','fastBy'],
    presets: [[70,0,0,0,70],[50,0,3,0,70],[50,50,1,0,70],[25,50,2,0,70]].map(rule=>[...rule,0,3,50]),
  },
  food: {
    fields: ['foodLine','foodBonus','foodNature','foodSpeed','foodDeadline'],
    presets: [[75,0,0,0,70],[85,0,0,0,70],[95,0,1,0,70],[100,50,1,0,70]],
  },
}
function policyOptions(id) {
  if (id === 'allowFast') return [[0,'無効'],[1,'有効']]
  if (id === 'fastSkills') return [[3,'おてスピS・M両方'],[2,'おてスピMのみでも可']]
  if (id === 'fastBy') return [25,50,70].map(n=>[n,'Lv.'+n+'まで'])
  if (id === 'foodLine') return Array.from({length:36},(_,i)=>[75+i,(75+i)+'%'])
  if (id.endsWith('Nature')) {
    const options = [[0,'不問'],[1,'下降補正を除外'],[2,'上昇補正のみ']]
    if (id==='berryNature') options.push([3,'下降でもおてスピSかMで可'],[4,'下降でもおてスピMで可'])
    return options
  }
  if (id.endsWith('Speed')) return [[0,'不問'],[1,'SまたはM'],[2,'M必須'],[3,'SとMの両方']]
  const options = [10,25,50,70].map(n=>[n,'Lv.'+n+'まで'])
  return id.endsWith('Bonus') ? [[0,'不問'],...options] : options
}
function policyValue(id) {
  return Number(id==='allowFast' ? $(id).checked : $(id).value)
}
function readPolicies() {
  return Object.fromEntries(Object.entries(policies).map(([type,{fields}]) =>
    [type,fields.map(policyValue)]))
}
function syncPolicy(type) {
  const {presets,fields} = policies[type]
  if (type==='berry') {
    const toggle = $('allowFast')
    toggle.disabled = !policyValue('berryBonus')
    if (toggle.disabled) toggle.checked = false
    if (!toggle.checked) {
      $('fastSkills').value='3'
      $('fastBy').value='50'
    }
    $('fastHint').hidden = !toggle.disabled
    $('fastSettings').hidden = !toggle.checked
    // 3枠すべてをLv.25までに指定する組み合わせを避ける。
    const both = policyValue('fastSkills')===3 && policyValue('berryCount')<=25
    const early = $('fastBy').querySelector?.('[value="25"]')
    if (early) early.disabled = both
    if (both && policyValue('fastBy')===25) $('fastBy').value='50'
  }
  const index = presets.findIndex(values=>values.every((n,i)=>n===policyValue(fields[i])))
  $(type+'Preset').value = String(index)
  const offset = type==='berry' && policyValue('berryNature')>=3
  $(type+'Deadline').disabled = !offset && !policyValue(type+'Speed')
  if (type==='berry') {
    $('offsetHint').hidden = !offset
    $('speedScope').textContent = offset ? 'おてスピ（全性格で必須にする条件）' : 'おてつだいスピード'
  }
  const labels = fields.map(id=>policyOptions(id).find(([n])=>n===policyValue(id))?.[1])
  $(type+'Summary').textContent = (type==='berry' ? 'きのみの数S '+labels[0] : '供給力 '+labels[0]+'以上') +
    (labels[1]==='不問' ? '' : ' ・ おてボ '+labels[1]) +
    (labels[2]==='不問' ? '' : ' ・ '+(type==='berry'?'速度':'食材確率')+labels[2]) +
    (offset && labels[3]==='不問' ? '（'+labels[4]+'）' : '') +
    (labels[3]==='不問' ? '' : ' ・ おてスピ '+labels[3]+' '+labels[4]) +
    (type==='berry' && $('allowFast').checked ? ' ／ おてボの代わりに速度上昇性格＋'+labels[6]+'（'+labels[7]+'）も可' : '')
}
function restoreBerryPolicy(saved) {
  const values = saved.policies?.berry
  // 旧標準と完全一致するときだけ移行。更新後に選び直した「下降補正を除外」は保持する。
  const old = [50,0,1,0,70,0,3,50]
  const useDefault = !saved.berryPolicyVersion && Array.isArray(values) &&
    [5,8].includes(values.length) && values.every((n,i)=>n===old[i])
  setPolicy('berry',useDefault ? policies.berry.presets[1] : values)
}
function setPolicy(type,values) {
  const {fields,presets} = policies[type]
  if (type==='berry' && Array.isArray(values) && values.length===5) values = [...values,0,3,50]
  const valid = Array.isArray(values) && fields.every((id,i)=>policyOptions(id).some(([n])=>n===values[i]))
  fields.forEach((id,i)=>{
    const value = (valid ? values : presets[1])[i]
    if (id==='allowFast') $(id).checked = !!value
    else $(id).value = String(value)
  })
  syncPolicy(type)
}
function initPolicies() {
  const options = list => list.map(([n,label])=>'<option value="'+n+'">'+label+'</option>').join('')
  for (const [type,{fields,presets}] of Object.entries(policies)) {
    const select = $(type+'Preset')
    select.innerHTML = options(policyNames.map((name,i)=>[i,name])) + '<option value="-1" disabled>カスタム</option>'
    select.onchange = () => { setPolicy(type,presets[Number(select.value)]); refresh(); persist5() }
    for (const id of fields) {
      if (id!=='allowFast') {
        const list = policyOptions(id)
        if (id==='berryNature') list.find(([n])=>n===presets[1][2])[1] += '（標準）'
        $(id).innerHTML = options(list)
      }
      $(id).onchange = () => { syncPolicy(type); refresh(); persist5() }
    }
    $(type+'Reset').onclick = () => { setPolicy(type,presets[1]); refresh(); persist5() }
    setPolicy(type,presets[1])
  }
}

function checkSelection(p,rule,ratio,ss=p.ss) {
  const [first,bonus,nature,speed,deadline,allowFast,fastSkills,fastBy] = rule
  const ceiling = p.ceiling ?? 70
  const checks = []
  const add = (label,ok) => checks.push({label,ok})
  function skill(j,by) {
    const level = levels[ss.indexOf(j)]
    add(fullSubs[j]+'（Lv.'+by+'まで）・'+(level?'Lv.'+level+(level>ceiling?'（上限外）':''):'未所持'),level<=Math.min(by,ceiling))
  }
  if (p.berry) skill(0,first)
  else add('供給力 '+first+'%以上 ・ '+dec(ratio)+'%',ratio>=first)
  if (bonus && p.berry && allowFast) {
    // 代替できるのはおてボだけ。共通条件と銀種強化後の判定も同じ経路を使う。
    const by = j => levels[ss.indexOf(j)]
    const hasBonus = by(3)<=Math.min(bonus,ceiling)
    const raised = p.T>=13 && p.T<=16
    const needed = fastSkills===3 ? [13,7] : [7]
    const fast = raised && needed.every(j=>by(j)<=Math.min(fastBy,ceiling))
    const details = needed.map(j=>(j===13?'S':'M')+(by(j)?' Lv.'+by(j):'未所持')).join('・')
    checks.push({
      ok:hasBonus || fast,
      route:hasBonus ? 'おてボ型' : fast ? '速度特化型' : '',
      label:hasBonus ? 'おてつだいボーナス Lv.'+by(3) :
        'おてボ（Lv.'+bonus+'まで）または速度特化（Lv.'+fastBy+'まで）',
      note:hasBonus ? '' : (raised?'速度上昇性格':'速度上昇性格が必要')+' ・ おてスピ'+details,
    })
  } else if (bonus) skill(3,bonus)
  if (nature) {
    const t = p.T
    const raised = p.berry ? natureTime(t)<1 : t>=21
    const lowered = p.berry ? natureTime(t)>1 : [6,11,14,19].includes(t)
    const actual = (p.mint?'ミント適用':names[p.N])+'（'+(raised?'上昇':lowered?'下降':'無補正')+'）'
    if (p.berry && nature>=3 && lowered) {
      // おてボや外部補正は除き、指定期限までに解放する自身の速度スキルだけを見る。
      const by = j => levels[ss.indexOf(j)]
      const has = j => Number(by(j)<=Math.min(deadline,ceiling))
      const skills = [13,7].filter(j=>by(j)).map(j=>
        (j===13?'S':'M')+' Lv.'+by(j)+(by(j)>ceiling?'（上限外）':by(j)>deadline?'（期限後）':by(j)>p.L?'（未解放）':''))
      const delta = (natureTime(t)*speedTime(has,0)-1)*100
      checks.push({
        ok:!!(has(7) || (nature===3 && has(13))),
        label:actual+' ・ Lv.'+deadline+'までにおてスピ'+(nature===3?'SかM':'M')+'が必要',
        note:'おてスピ'+(skills.join('・') || '未所持')+'。期限時のおてつだい時間は無補正比で約'+
          (Math.round(Math.abs(delta)*100+1e-8)/100).toFixed(2)+'%'+(delta<0?'短縮':'増加')+'（おてボ除外）',
      })
    } else {
      add((p.berry?'速度':'食材確率')+(nature===2?'上昇必須':'下降を除外')+' ・ '+actual,
        nature===2 ? raised : !lowered)
    }
  }
  if (speed===1) {
    const l = Math.min(...[7,13].map(j=>levels[ss.indexOf(j)] || Infinity))
    add('おてスピSまたはM（Lv.'+deadline+'まで）・'+(isFinite(l)?'Lv.'+l:'未所持'),l<=Math.min(deadline,ceiling))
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
  if (result.qualified) {
    result.route = checks.find(c=>c.route)?.route || (p.berry && rule[1] ? 'おてボ型' : '')
    return result
  }
  // 速度・食材確率の強化だけが対象。未解放枠を含め同じ強化先があれば不可。
  const slots = p.ss.flatMap((j,i) =>
    (j===13 || (!p.berry && j===14)) && levels[i]<=(p.ceiling ?? 70) && !p.ss.includes(up[j]) ? [i] : [])
  const paths = slots.map(i=>[i])
  if (slots.length===2) paths.push(slots)
  for (const path of paths) {
    const ss = p.ss.map((j,i)=>path.includes(i)?up[j]:j)
    const key = p.berry ? '' : mainIngredient(p)
    const next = p.berry ? 0 : 100 * standardYield({...p,active:l=>ss.filter((_,i)=>levels[i]<=l)})[key]/foodStandards[key].amount
    const after = checkSelection(p,rule,next,ss)
    if (after.every(c=>c.ok)) {
      result.upgradeRoute = after.find(c=>c.route)?.route
      result.upgrade = path.map(i=>fullSubs[ss[i]]+'（Lv.'+levels[i]+'枠）')
      break
    }
  }
  return result
}
