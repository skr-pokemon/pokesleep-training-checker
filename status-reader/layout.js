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
    const detail = bands.find(b => bands.some(a =>
      Math.abs(a.left-b.left) < w*.03 && Math.abs(a.width-b.width) < w*.05 &&
      b.top-a.top > b.width*.92 && b.top-a.top < b.width*1.27))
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
    return {
      fraction: width / w, level,
      nature: box(.253,.206,.33,.055),
      skills: Array.from({length:5}, (_,i) =>
        box(i%2 ? .774 : .253, -.520 + Math.floor(i/2)*.175, .423, .058))
    }
  }
  return {locate, runs}
})()
