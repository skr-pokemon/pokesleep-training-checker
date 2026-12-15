// 座標系は「詳細ステータス」帯の左上を原点、帯の全幅を1とする。
// 縦スクロールと固定表示の個体カードは独立して動く。
const StatusLayout = (() => {
  function runs(values, threshold) {
    const result = []
    let start = -1
    for (let i = 0; i <= values.length; i++) {
      if (values[i] >= threshold) {
        if (start < 0) start = i
      } else if (start >= 0) {
        result.push([start, i - start])
        start = -1
      }
    }
    return result
  }

  function locate(ctx) {
    const {width: w, height: h} = ctx.canvas
    const data = ctx.getImageData(0, 0, w, h).data
    const green = new Uint8Array(w * h), rows = new Uint16Array(h)
    for (let i = 0; i < green.length; i++) {
      const r = data[4*i], g = data[4*i+1], b = data[4*i+2]
      if (g > 143 && g-r > 65 && g-b > 32 && b > 48) {
        green[i] = 1
        rows[Math.floor(i / w)]++
      }
    }
    const bands = []
    for (const [top, height] of runs(rows, w * .38)) {
      if (height < w * .024 || height > w * .085) continue
      const cols = new Uint16Array(w)
      for (let y = top; y < top + height; y++)
        for (let x = 0; x < w; x++) cols[x] += green[y*w+x]
      const edges = runs(cols, height * .32)
      if (!edges.length) continue
      const left = edges[0][0], width = edges.at(-1)[0] + edges.at(-1)[1] - left
      if (width > w * .5 && height / width > .044 && height / width < .078)
        bands.push({left, top, width})
    }
    // 見出し間はスキル説明の行数で可変。詳細側から逆算すると行数に依存しない。
    let heading, detail
    for (const b of bands) {
      heading = bands.find(a =>
        Math.abs(a.left-b.left) < w*.03 && Math.abs(a.width-b.width) < w*.05 &&
        b.top-a.top > b.width*.92 && b.top-a.top < b.width*1.27)
      if (heading) {
        detail = b
        break
      }
    }
    if (!detail) return null
    const {left, top, width} = detail
    function box(cx, cy, bw, bh) {
      const x = Math.round(left+(cx-bw/2)*width), y = Math.round(top+(cy-bh/2)*width)
      const rw = Math.round(bw*width), rh = Math.round(bh*width)
      if (x < 0 || x+rw > w || y < 0 || y+rh > h) return null
      return [x,y,rw,rh]
    }
    // 名札の緑の Lv. を探す。SP・メインスキルLv・鍵の解放Lvは除外。
    const start = Math.round(left + .172*width)
    const end = Math.round(left + .29*width)
    const streaks = new Uint16Array(Math.min(top, Math.round(h*.38)))
    for (let y = 0; y < streaks.length; y++)
      for (let x = start; x < end; x++) streaks[y] += green[y*w+x]
    let level = null
    for (const [y, height] of runs(streaks, width*.002)) {
      if (height < width*.013 || height > width*.031) continue
      const cols = new Uint16Array(end-start)
      for (let j = y; j < y+height; j++)
        for (let i = start; i < end; i++) cols[i-start] += green[j*w+i]
      const letters = runs(cols, 1)
      if (letters.length < 2 || Math.abs(start+letters[0][0]-left-.187*width) > .013*width) continue
      level = [start, y-2, end-start, height+4]
      break
    }
    // 詳細見出しと最下段の間隔は一定でない。各枠の中央付近で
    // 文字列の縦位置を探し、鍵や枠線の影響を避けるため5枠の中央値を使う。
    // ゴローニャの例では見出しの左端175、幅953、右列の中心896。
    // 右端の青い枠線を除くため、右列だけ左右の余白を広く取る。
    const centers = Array.from({length:5}, (_,i) =>
      [i%2 ? .757 : .253, -.520 + Math.floor(i/2)*.175])
    const offsets = []
    for (const [cx,cy] of centers) {
      const strip = box(cx,cy,.134,.112)
      if (!strip) continue
      const [x,y,sw,sh] = strip
      const ink = new Uint16Array(sh)
      for (let j=0; j<sh; j++) {
        for (let i=0; i<sw; i++) {
          const g = data[4*((y+j)*w+x+i)+1]
          if (g < 207) ink[j]++
        }
        if (ink[j] > sw*.93) ink[j] = 0
      }
      const lines = runs(ink,sw*.035).filter(([,length]) =>
        length > width*.016 && length < width*.041)
      if (lines.length === 1) {
        const [start,length] = lines[0]
        offsets.push((start + length/2 - sh/2)/width)
      }
    }
    offsets.sort((a,b)=>a-b)
    const dy = offsets.length >= 3 ? offsets[Math.floor(offsets.length/2)] : 0
    // SP は固定カード、最大所持数とスキルLvはスクロールする見出しが基準。
    const anchor = (heading.top-top)/width
    const card = level && (level[1]+level[3]/2-top)/width
    return {
      food: {left, width, y:heading.top-.479*width},
      mainName: box(.542,anchor+.204,.638,.055),
      mainLevel: box(.918,anchor+.204,.099,.055),
      nickname: level && box(.431,card,.296,.051),
      sp: level && box(.402,card-.064,.254,.059),
      duration: box(.630,anchor-.299,.414,.058),
      capacity: box(.507,anchor-.160,.166,.057),
      fraction: width / w, level,
      nature: box(.253,.206,.33,.055),
      skills: centers.map(([cx,cy],i) => box(cx,cy+dy,i%2 ? .402 : .423,.058))
    }
  }
  return {locate, runs}
})()
