// 端末のフォントで辞書を描き、文字領域の濃淡分布を比較する。
// 一般の文章を認識するOCRではなく、数字・性格・スキルなどの欄ごとに照合する。
const StatusReader = (() => {
  const cache = new Map()
  // 文字の薄い未解放枠では、暗い側の5%点と背景の中央値の中間で分ける。
  function skillThreshold(data) {
    const counts = new Uint32Array(256)
    for (let i=1; i<data.length; i+=4) counts[data[i]]++
    function percentile(p) {
      let remaining = p*data.length/4
      for (let g=0; g<256; g++) if ((remaining -= counts[g]) <= 0) return g
      return 255
    }
    return Math.min(218, (percentile(.05)+percentile(.5))/2)
  }
  function mask(ctx, rect, green = false, skill = false) {
    const [x,y,w,h] = rect
    const data = ctx.getImageData(x,y,w,h).data
    let blue = 0, gold = 0
    const threshold = skill ? skillThreshold(data) : 194
    const bits = new Uint8Array(w*h), cols = new Uint16Array(w)
    for (let i = 0; i < bits.length; i++) {
      const r = data[4*i], g = data[4*i+1], b = data[4*i+2]
      if (skill && g > 205) {
        if (b > 235 && b-r >= 10 && g-r >= 5) blue++
        if (r > 237 && r-b >= 24 && g-b >= 10) gold++
      }
      // 未解放欄の淡い茶色・青灰色も含める。背景や枠は明るい。
      if (green ? g > 140 && g-r > 62 && g-b > 32 : g < threshold && (skill || (r < 220 && b < 228))) {
        bits[i] = 1
        cols[i%w]++
      }
    }
    // 白・色が薄い場合は限定しない。色のある背景が過半数の時だけ使う。
    const group = blue > bits.length/2 ? 'blue' : gold > bits.length/2 ? 'gold' : null
    return {bits, cols, w, h, group}
  }

  function descriptor(m, from = 0, to = m.w, digit = false) {
    let x0 = to, x1 = -1, y0 = m.h, y1 = -1
    for (let y = 0; y < m.h; y++) for (let x = from; x < to; x++) {
      if (!m.bits[y*m.w+x]) continue
      x0 = Math.min(x0,x); x1 = Math.max(x1,x)
      y0 = Math.min(y0,y); y1 = Math.max(y1,y)
    }
    const w = x1-x0+1, h = y1-y0+1
    if (w < 2 || h < 5) return null
    const nx = digit ? 10 : 64, ny = 12
    const a = new Float32Array(nx*ny)
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      if (!m.bits[y*m.w+x]) continue
      const u = (x-x0+.5)*nx/w-.5, v = (y-y0+.5)*ny/h-.5
      for (let j = Math.floor(v); j <= v+1; j++)
        for (let i = Math.floor(u); i <= u+1; i++)
          if (i>=0 && i<nx && j>=0 && j<ny)
            a[j*nx+i] += (1-Math.abs(i-u))*(1-Math.abs(j-v))
    }
    const avg = a.reduce((s,v)=>s+v,0)/a.length
    const norm = Math.sqrt(a.reduce((s,v)=>s+(v-avg)**2,0)) || 1
    return {a:a.map(v=>(v-avg)/norm), aspect:w/h, height:h}
  }

  function templates(text, digit) {
    if (cache.has(text)) return cache.get(text)
    const canvas = document.createElement('canvas')
    canvas.width = digit ? 60 : Math.max(480,40*text.length+8)
    canvas.height = 60
    const c = canvas.getContext('2d', {willReadFrequently:true})
    const forms = []
    for (const font of ['bold 32px sans-serif','900 36px system-ui','700 28px Arial','bold 30px Verdana','800 32px "Noto Sans CJK JP", sans-serif']) {
      c.fillStyle = 'white'
      c.fillRect(0,0,canvas.width,60)
      c.fillStyle = '#333'
      c.font = font
      c.fillText(text,4,43)
      const m = mask(c,[0,0,canvas.width,60])
      const ref = descriptor(m,0,m.w,digit)
      if (ref) forms.push(ref)
    }
    canvas.width = 0
    cache.set(text, forms)
    return forms
  }
  function match(f, words, digit = false) {
    if (!f) return null
    const scores = words.map(text => {
      let score = -1
      for (const ref of templates(text,digit)) {
        const diff = Math.abs(Math.log(ref.aspect/f.aspect))
        if (diff > .52) continue
        let sim = 0
        for (let i=0; i<f.a.length; i++) sim += f.a[i]*ref.a[i]
        score = Math.max(score,sim-.25*diff)
      }
      return {text,score}
    }).sort((a,b)=>b.score-a.score)
    const {text,score} = scores[0], gap = score-scores[1].score
    if (score < (digit ? .35 : .22)) return null
    return {text, score, review:score < .52 || gap < .045}
  }
  // 縮小で隣り合う数字がつながった場合、細い「1」などを等分で切らない。
  // 両側の字形が数字に近く、境界をまたぐ緑の画素が少ない位置を選ぶ。
  function splitLevel(m,x,w,height) {
    const minWidth = Math.ceil(height*.30)
    let best = null
    for (let cut=x+minWidth; cut<=x+w-minWidth; cut++) {
      const left=descriptor(m,x,cut,true), right=descriptor(m,cut,x+w,true)
      if (!left || !right || Math.min(left.height,right.height)<height*.75) continue
      const a=match(left,levelDigits,true), b=match(right,levelDigits,true)
      if (!a || !b) continue
      let joined=0
      for (let y=0;y<m.h;y++) {
        const i=y*m.w+cut
        if (m.bits[i-1] && m.bits[i]) joined++
      }
      const score=a.score+b.score-joined/height
      if (!best || score>best.score) best={score,text:a.text+b.text,review:true}
    }
    return best
  }
  const levelDigits=Array.from('0123456789')
  function level(m) {
    // Lv. の末尾の点より後の、十分な高さの文字だけを読む。
    const runs = StatusLayout.runs(m.cols,1)
    if (!runs.length) return null
    const result = []
    for (const [x,w] of runs) {
      if (x-runs[0][0] < .29*m.w) continue
      const f = descriptor(m,x,x+w,true)
      if (!result.length && (!f || f.height < m.h*.38)) continue
      if (!f || f.height < m.h*.55) return null

      const count = f.aspect > 1.1 ? Math.round(f.aspect/.8) : 1
      if (count > 3) return null
      if (count === 2) {
        const pair=splitLevel(m,x,w,f.height)
        if (!pair) return null
        result.push(pair)
        continue
      }
      for (let i=0; i<count; i++) {
        const part = descriptor(m,x+Math.round(i*w/count),x+Math.round((i+1)*w/count),true)
        const d = match(part,levelDigits,true)
        if (!d) return null
        if (count > 1) d.review = true
        result.push(d)
      }
    }
    const text = result.map(d=>d.text).join('')
    if (!/^(?:[1-9][0-9]?|100)$/.test(text)) return null
    return {text, review:result.some(d=>d.review)}
  }
  function readSkill(m) {
    // app.js の tint5 と同じ fullSubs の並び。色は文字認識の補助に限定する。
    const f = descriptor(m)
    const all = match(f,fullSubs)
    if (!m.group || !all) return all
    const pool = m.group === 'blue' ? fullSubs.slice(7,13) : fullSubs.slice(0,7)
    if (pool.includes(all.text)) return all
    // 背景と最上位の文字候補が矛盾したら、弱い代替候補を採用しない。
    const alternative = match(f,pool)
    if (!alternative || alternative.score < .32 || all.score-alternative.score > .10) return null
    return {...alternative,review:true}
  }
  // 黒～灰色の数字だけを抽出し、カード枠やオレンジの SP 表記を除外。
  function readNumber(ctx,rect,key) {
    const [x,y,w,h] = rect
    const data = ctx.getImageData(x,y,w,h).data
    const bits = new Uint8Array(w*h), cols = new Uint16Array(w)
    const m = {w,h,bits,cols}
    for (let i=0; i<bits.length; i++) {
      const r=data[i*4], g=data[i*4+1], b=data[i*4+2]
      if (Math.max(r,g,b)<161 && Math.max(r,g,b)-Math.min(r,g,b)<45) {
        bits[i]=1
        cols[i%w]++
      }
    }
    let runs = StatusLayout.runs(cols,1)
    if (!runs.length) return null
    if (key==='mainLevel') {
      // Lv. の右端の1桁だけを対象にする。数字の欠落時に L を採用しない。
      const [last] = runs.at(-1)
      if (runs.length<2 || last<w*.56 || last>w*.84) return null
      runs = runs.slice(-1)
    }
    if (key==='capacity') {
      // 末尾の「個」は数字より背が高い。偏と旁が離れる場合も一緒に除外。
      const end = runs.at(-1).reduce((a,b)=>a+b)
      const unit = descriptor(m,Math.max(0,end-Math.round(.60*h)),end,true)
      if (!unit || unit.height<h*.55) return null
      const boundary = end-Math.round(unit.height*.96)
      runs = runs.filter(([start])=>start<boundary-h*.10)
        .map(([start,len])=>[start,Math.min(len,boundary-start)])
    }
    let text='', review=false, comma=-1
    for (const [start,len] of runs) {
      const shape = descriptor(m,start,start+len,true)
      if (key==='sp' && (!shape || shape.height<h*.34)) {
        if (!text || comma!==-1) return null
        comma=text.length
        continue
      }
      if (!shape || shape.height<h*.35 || shape.height>h*.78 || start===0 || start+len===w) return null
      const n = shape.aspect>1.1 ? Math.round(shape.aspect/.79) : 1
      if (n>3) return null
      for (let j=0; j<n; j++) {
        const part=descriptor(m,start+Math.round(len*j/n),start+Math.round(len*(j+1)/n),true)
        const hit=match(part,Array.from('0123456789'),true)
        if (!hit) return null
        text+=hit.text
        review ||= hit.review || n>1
      }
    }
    if (comma>=0 && text.length-comma!==3) return null
    if (!/^[1-9]\d*$/.test(text)) return null
    return {text,review}
  }
  // 任意の文章用ではなく、短い名前・略称の候補を端末フォントで生成する。
  const alphabet = Array.from(new Set(
    'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789' +
    '勇敢冷静慎重臆病真面目素直無邪気元気頑張陽食材速確率睡眠強大成功回復持数補正無上下金銀種飴夢欠片効率優先育成用朝昼夜週末' +
    Array.from({length:86},(_,i)=>String.fromCharCode(0x3041+i,0x30a1+i)).join('')
  ))
  function nickname(ctx,rect) {
    const m = mask(ctx,rect)
    // 左端に残った緑のレベル表記を除外する。
    const pixels = ctx.getImageData(...rect).data
    for (let i=0;i<m.bits.length;i++) {
      if (m.bits[i] && pixels[4*i+1]-pixels[4*i]>40) {
        m.bits[i]=0
        m.cols[i%m.w]--
      }
    }
    const runs = StatusLayout.runs(m.cols,1)
    if (!runs.length || runs.length>30) return ''
    // 文字の分離した偏・旁は結合も試す。接触した英字は等幅分割も比較する。
    const best = [{score:0,text:''}]
    for (let i=0;i<runs.length;i++) {
      if (!best[i]) continue
      const x = runs[i][0]
      for (let j=i;j<Math.min(runs.length,i+4);j++) {
        const end = runs[j][0]+runs[j][1], w=end-x
        if (j>i && w>m.h*.79) break
        // 長音符は文字の高さが小さく、通常の字形比較に向かない。
        if (i===j && w>m.h*.35 && w<m.h*.72) {
          const band = []
          for (let y=0;y<m.h;y++)
            if (m.bits.subarray(y*m.w+x,y*m.w+end).includes(1)) band.push(y)
          if (band[0]>m.h*.32 && band.at(-1)<m.h*.68 && band.length<m.h*.19)
            best[i+1]={text:best[i].text+'ー',score:best[i].score+w*.9}
        }
        const n = Math.max(1,Math.round(w/(m.h*.46)))
        for (const count of new Set([1,n])) {
          if (count>12 || w/count>m.h*.79) continue
          let text='', score=0
          for (let k=0;k<count;k++) {
            const f = descriptor(m,x+Math.round(w*k/count),x+Math.round(w*(k+1)/count),true)
            const hit = f && f.height>=m.h*.24 && match(f,alphabet,true)
            if (!hit || hit.score<.46) {text='';break}
            score+=hit.score*w/count
            text+=hit.text
          }
          if (!text) continue
          score+=best[i].score
          if (!best[j+1] || score>best[j+1].score)
            best[j+1]={text:best[i].text+text,score}
        }
      }
    }
    return best[runs.length]?.text || ''
  }
  // 時間・分・秒を順に照合。先頭がカードに隠れた場合や単位欠落は採用しない。
  function readDuration(ctx,rect) {
    if (!rect) return null
    const m=mask(ctx,rect)
    const runs=StatusLayout.runs(m.cols,1)
    if (!runs.length || runs[0][0]>.065*m.w || runs.length>26) return null
    const alphabet=Array.from('0123456789時間分秒')
    const paths=[{text:'',score:0,review:false}]
    for (let i=0;i<runs.length;i++) {
      const path=paths[i]
      if (!path) continue
      const x=runs[i][0]
      for (let j=i;j<Math.min(i+4,runs.length);j++) {
        const end=runs[j][0]+runs[j][1]
        if (end-x>m.h*.93) break
        const f=descriptor(m,x,end,true)
        if (!f || f.height<m.h*.38 || f.height>m.h*.84) continue
        const hit=match(f,alphabet,true)
        if (!hit) continue
        const text=path.text+hit.text
        const review=path.review || hit.review
        const parsed=text.match(/^(?:([1-9])時間)?([0-5]?\d)分([0-5]?\d)秒$/)
        if (parsed) {
          const [,hours='0',minutes,seconds]=parsed
          return {parts:[+hours,+minutes,+seconds],review}
        }
        if (!/^(?:\d時間)?\d{0,2}(?:分\d{0,2})?$|^\d時$/.test(text)) continue
        const score=path.score+(end-x)*hit.score
        if (!paths[j+1] || score>paths[j+1].score) paths[j+1]={text,score,review}
      }
    }
    return null
  }
  function scan(ctx) {
    const layout = StatusLayout.locate(ctx)
    if (!layout) return null
    const fields = [layout.level,layout.nature,...layout.skills].map((rect,i) => {
      let hit = null, group = null
      if (rect) {
        const m = mask(ctx,rect,i===0,i>=2)
        group = m.group
        // 未解放バッジが切り抜き上端に入る場合に除く。
        if (i>=2) m.bits.fill(0,0,Math.round(m.h*.105)*m.w)
        hit = i===0 ? level(m) : i===1 ? match(descriptor(m),names) : readSkill(m)
      }
      return {rect, group, text:hit?.text || '', review:!hit || hit.review}
    })
    for (const f of fields.slice(2))
      if (fields.slice(2).some(g=>g!==f && g.text===f.text)) f.review = true
    const reference = []
    const main = layout.mainName && match(descriptor(mask(ctx,layout.mainName)),SpeciesCandidates.skills)
    const evidence = {duration:readDuration(ctx,layout.duration), timeRect:layout.duration, main, nameRect:layout.mainName, capacityRect:layout.capacity}
    for (const [key,label,max] of [
      ['mainLevel','メインスキルレベル',8],
      ['sp','SP',99999],
      ['capacity','最大所持数',999]
    ]) {
      const rect = layout[key]
      const hit = rect && readNumber(ctx,rect,key)
      const text = hit && Number(hit.text)<=max ? hit.text : ''
      if (key==='capacity') evidence.capacity = text ? hit : null
      if (key==='mainLevel') fields.push({rect,label,max,text,review:!text || hit.review})
      else reference.push(label+' '+(text || '未検出'))
    }
    const rect = layout.nickname
    fields.push({label:'ニックネーム',optional:true,rect,text:rect ? nickname(ctx,rect) : '',review:true})
    return {fraction:layout.fraction,fields,reference,evidence,food:layout.food}
  }
  return {scan}
})()
