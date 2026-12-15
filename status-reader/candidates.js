// 種族・フォームを同順位で照合する。未読の有効枠には残る各サイズを最大1回許容。
const SpeciesCandidates = (() => {
  const skills = [...new Set(dex5.map(k=>db[k][6]))].sort((a,b)=>a.localeCompare(b,'ja'))
  const inventory = new Map([['最大所持数アップS',6],['最大所持数アップM',12],['最大所持数アップL',18]])
  const ribbons = [0,1,3,6,8]

  function find(skill,capacity,level,subs) {
    if (!skill || !Number.isInteger(capacity) || capacity<1) return {reason:'メインスキル名と最大所持数の両方が必要です。'}
    if (!Number.isInteger(level) || level<1 || level>100) return {reason:'個体のレベルを確認してください。'}
    const active = levels.flatMap((l,i)=>level>=l ? [subs[i] || ''] : [])
    const known = active.filter(Boolean)
    if (new Set(known).size!==known.length) return {reason:'解放済みのサブスキルが重複しています。'}
    const bonus = known.reduce((sum,s)=>sum+(inventory.get(s)||0),0)
    const missing = active.length-known.length
    const remaining = [...inventory].filter(([s])=>!known.includes(s))
    const increments = new Set()
    function add(index,slots,total) {
      for (const n of ribbons) increments.add(total+n)
      if (slots) for (let i=index;i<remaining.length;i++) add(i+1,slots-1,total+remaining[i][1])
    }
    add(0,missing,bonus)
    const keys = dex5.filter(k=>db[k][6]===skill &&
      (baseCapacity[k]==null || increments.has(capacity-baseCapacity[k])))
    return {keys,missing,bonus}
  }
  return {skills,find}
})()
