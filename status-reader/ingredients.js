// 同じ画面の3つの食材を相互比較する。食材名・個数・ニックネームは使わない。
const Ingredients = (() => {
  const patterns = ['AAA','AAB','AAC','ABA','ABB','ABC']
  const size = 32
  function crop(ctx,{left,width,y},index) {
    const side = Math.round(width*.128)
    const x = Math.round(left+width*(.495+.184*index)-side/2)
    const top = Math.round(y-side/2)
    const canvas = document.createElement('canvas')
    canvas.width=canvas.height=side
    const c=canvas.getContext('2d')
    c.drawImage(ctx.canvas,-x,-top)
    const small=document.createElement('canvas')
    small.width=small.height=size
    const g=small.getContext('2d')
    g.imageSmoothingQuality='high'
    g.drawImage(canvas,0,0,size,size)
    const pixels=g.getImageData(0,0,size,size).data
    // 縮小するとJPEGの細い枠線が背景に溶けるため、元の解像度で探す。
    // 個体カードの下辺は先頭枠の左端から横に延びる。赤い食材の誤検出を避ける。
    let first=4
    if (!index) {
      const source=c.getImageData(0,0,side,side).data
      for (let row=0;row<side;row++) {
        let red=0
        for (let i=0;i<side;i++) {
          const k=4*(row*side+i)
          const r=source[k], g=source[k+1], b=source[k+2]
          if (r>=195 && r-g>55 && g>=90 && g-b>=5 && g-b<55) red++
          if (i===Math.floor(side*.1) && red<side*.06) break
        }
        if (red>side*.78) first=Math.max(first,Math.ceil((row+1)*size/side)+1)
      }
    }
    // 上の鍵と下の個数表示を除き、薄黄色の背景からの色差を比較する。
    const vector=new Float32Array(pixels.length)
    for (let j=first;j<size-5;j++) for (let i=2;i<size-2;i++) {
      const k=4*(j*size+i)
      if (pixels[k+3]<245) continue
      vector[k]=Math.max(0,248-pixels[k])
      vector[k+1]=Math.max(0,246-pixels[k+1])
      vector[k+2]=Math.max(0,217-pixels[k+2])
      vector[k+3]=1
    }
    return {canvas,vector,partial:top<0 || first>4}
  }

  function compare(a,b) {
    // 色の濃さに左右されにくいコサイン類似度。位置の丸め誤差を許容する。
    let best=-1, shape=null
    for (let dy=-1;dy<=1;dy++) for (let dx=-1;dx<=1;dx++) {
      let aa=0,bb=0,ab=0,shared=0
      let edgeA=0,edgeB=0,cross=0
      const shift=4*(dy*size+dx)
      for (let k=0;k<a.vector.length;k+=4) {
        if (!a.vector[k+3] || !b.vector[k+shift+3]) continue
        shared++
        for (let c=0;c<3;c++) {
          const u=a.vector[k+c], v=b.vector[k+shift+c]
          // 隣り合う画素の差で輪郭を比較。隠れた部分との境界は含めない。
          for (const step of [4,4*size]) {
            if (!a.vector[k+step+3] || !b.vector[k+shift+step+3]) continue
            const du=u-a.vector[k+c+step], dv=v-b.vector[k+shift+c+step]
            edgeA+=du*du; edgeB+=dv*dv; cross+=du*dv
          }
          aa+=u*u; bb+=v*v; ab+=u*v
        }
      }
      if (shared<240 || Math.min(aa,bb)<=shared*110) continue
      best=Math.max(best,ab/Math.sqrt(aa*bb))
      if (Math.min(edgeA,edgeB)>shared*75)
        shape=Math.max(shape ?? -1,cross/Math.sqrt(edgeA*edgeB))
    }
    // 近い色でも輪郭が明確に違う場合は別食材。輪郭が弱い場合は保留する。
    if (best>.77 && best<.92) {
      if (shape!==null && shape<.45) return false
      if (best<.87 || shape===null || shape<.65) return null
    }
    if (best<0) return null
    return best>=.87
  }

  function scan(ctx,area) {
    const slots=[0,1,2].map(i=>crop(ctx,area,i))
    const pairs=[[0,1],[0,2],[1,2]]
    const equal=pairs.map(([a,b])=>compare(slots[a],slots[b]))
    const candidates=patterns.filter(p=>pairs.every(([a,b],i)=>
      equal[i]===null || (p[a]===p[b])===equal[i]))
    const partial=slots.some(s=>s.partial)
    const value=candidates.length===1 && !equal.includes(null) ? candidates[0] : ''
    const thirdUnknown=candidates.length===2 && candidates.includes('AAC') && candidates.includes('AAB')
    let note
    if (value) note='画像内の形と色から推定しました。'
    else if (thirdUnknown)
      note='候補は AAB と AAC です。3枠目がBかCか、種族の食材一覧で確認してください。'
    else if (candidates.length && candidates.length<patterns.length)
      note='候補は '+candidates.join(' / ')+' です。'
    else note='食材を判別できません。画像を確認して選択してください。'
    if (partial) note='画像の一部が隠れています。'+note
    return {slots,value,note,patterns,thirdUnknown}
  }
  return {scan}
})()
