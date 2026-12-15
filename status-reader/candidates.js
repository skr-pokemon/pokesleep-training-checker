// 種族・フォームを同順位で照合する。未読の有効枠には残る各サイズを最大1回許容。
const SpeciesCandidates = (() => {
  const skills = [...new Set(dex5.map(k=>db[k][6]))].sort((a,b)=>a.localeCompare(b,'ja'))
  const inventory = new Map([['最大所持数アップS',6],['最大所持数アップM',12],['最大所持数アップL',18]])
  const ribbons = [0,1,3,6,8]

  // ステータス表示用。チームのおてつだいボーナス・げんき・キャンプは含めない。
  function seconds(key, level, nature, active, ribbon) {
    const left = remaining[db[key][0]] || 0
    const speed = ['さみしがり','いじっぱり','やんちゃ','ゆうかん'].includes(nature) ? .9 :
      ['ずぶとい','おくびょう','おだやか','ひかえめ'].includes(nature) ? 1.075 : 1
    const rest = ribbon>=4 ? [1,.88,.75][left] : ribbon>=2 ? [1,.95,.89][left] : 1
    const sub = 1 - (active.includes('おてつだいスピードS') ? .07 : 0)
                  - (active.includes('おてつだいスピードM') ? .14 : 0)
    const factor = (501-level)/500 * speed * rest * sub
    return db[key][7] * Math.floor(factor*10000+1e-8)/10000
  }

  function find(skill,capacity,level,subs,time,nature) {
    if (!skill || !Number.isInteger(capacity) || capacity<1) return {reason:'メインスキル名と最大所持数の両方が必要です。'}
    if (!Number.isInteger(level) || level<1 || level>100) return {reason:'個体のレベルを確認してください。'}
    const active = levels.flatMap((l,i)=>level>=l ? [subs[i] || ''] : [])
    const known = active.filter(Boolean)
    if (new Set(known).size!==known.length) return {reason:'解放済みのサブスキルが重複しています。'}
    const bonus = known.reduce((sum,s)=>sum+(inventory.get(s)||0),0)
    const missing = active.length-known.length
    const available = [...inventory].filter(([s])=>!known.includes(s))
    const increments = new Set()
    function add(index,slots,total) {
      for (const n of ribbons) increments.add(total+n)
      if (slots) for (let i=index;i<available.length;i++) add(i+1,slots-1,total+available[i][1])
    }
    add(0,missing,bonus)
    const keys = dex5.filter(k=>db[k][6]===skill &&
      (baseCapacity[k]==null || increments.has(capacity-baseCapacity[k])))
    const result = {keys,missing,bonus,before:keys.length}
    if (!time || !keys.length) return result
    if (!names.includes(nature) || missing)
      return {...result, skipped:'性格または解放済みの枠が未検出のため、時間は未使用です。'}
    // 同じ候補の所持数と速度でリボン段階が矛盾しないようにする。
    const filtered = keys.filter(k=>baseCapacity[k]==null || ribbons.some((extra,i)=>
      baseCapacity[k]+bonus+extra===capacity &&
      [nature,'すなお'].some(n=>Math.abs(seconds(k,level,n,active,i)-time)<=1)))
    if (!filtered.length)
      return {...result, skipped:'時間が一致しないため元の候補を表示します。'}
    return {...result,keys:filtered,used:true}
  }
  return {skills,find,seconds}
})()
