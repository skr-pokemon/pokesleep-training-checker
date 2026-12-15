// nitoyon 氏 pokesleep-tool の mythIng 順（MIT、出典と許諾は SOURCES.md）。
// [食材名, Lv.1, Lv.30, Lv.60]。個数0はその枠で選択不可。順序はTXT互換に必要。
const SpecialFood = (() => {
  const catalog = {
    151: { initial: [2,3,0], items: [
      ['ふといながねぎ',2,3,4], ['とくせんエッグ',2,4,6], ['げきからハーブ',2,4,5],
      ['マメミート',2,4,7], ['ピュアなオイル',2,4,6], ['おいしいシッポ',0,0,2],
      ['ワカクサ大豆',2,5,7], ['つやつやアボカド',2,3,4],
    ]},
    491: { initial: [3,0,0], items: [
      ['とくせんリンゴ',2,5,7], ['げきからハーブ',2,3,5], ['マメミート',2,4,6],
      ['モーモーミルク',2,4,6], ['あまいミツ',2,4,6], ['ワカクサ大豆',2,4,6],
      ['ワカクサコーン',2,3,4], ['めざましコーヒー',2,3,4],
    ]},
  }
  const get = key => catalog[key % 4096]
  const slots = [1,30,60]
  function pack(key, values) {
    const {items} = get(key)
    return slots.reduce((code,_,i)=>{
      const n = values[i]
      if (!Number.isInteger(n) || (n!==0 && !items[n-1]?.[i+1])) throw Error('食材の枠を確認してください')
      return code+n*(items.length+1)**i
    },0)
  }
  function unpack(key,code) {
    const {items} = get(key)
    const n = items.length+1
    const values = slots.map((_,i)=>Math.floor(code/n**i)%n)
    if (pack(key,values)!==code) throw Error('特殊食材のコードが不正です')
    return values
  }
  function fromNames(key,words) {
    const {items} = get(key)
    return pack(key,words.map(word=>{
      if (!word || ['―','-','未解放','不明','未定','unknown'].includes(word)) return 0
      const index = items.findIndex(item=>item[0]===word)
      if (index<0) throw Error('食材名を確認してください')
      return index+1
    }))
  }
  function controls(root,key,values=get(key).initial) {
    const {items} = get(key)
    const labels=slots.map((lv,i)=>{
      const label=document.createElement('label')
      label.textContent='Lv.'+lv+' '
      const select=document.createElement('select')
      select.setAttribute('aria-label','食材 Lv.'+lv)
      select.add(new Option('未解放・不明','0'))
      items.forEach((entry,j)=>{
        if (entry[i+1]) select.add(new Option(entry[0]+' ×'+entry[i+1],String(j+1)))
      })
      select.value=String(values[i])
      label.append(select)
      return label
    })
    root.replaceChildren(...labels)
  }
  const read = root => Array.from(root.querySelectorAll('select'),s=>Number(s.value))
  return {get,pack,unpack,fromNames,controls,read}
})()
