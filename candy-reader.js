// 日本語版バッグ専用。左右の余白を除いた幅を1000に揃え、各列の「のアメ」を基準に行を探す。
// 辞書は端末のフォントから作る。ゲーム画像・ユーザーの学習用画像は不要。
const CandyReader = (() => {
  const aliases = { ルカリオ: 'リオル', バリヤード: 'マネネ' }
  const label = (key) => ({ リオル: 'ルカリオ', マネネ: 'バリヤード' })[key] || key
  function canvas(w, h) {
    const el = document.createElement('canvas')
    el.width = w
    el.height = h
    return el.getContext('2d', { willReadFrequently: true })
  }
  function mask(ctx, brown = false) {
    const { width: w, height: h } = ctx.canvas
    const data = ctx.getImageData(0, 0, w, h).data
    const bits = new Uint8Array(w * h)
    for (let i = 0; i < bits.length; i++) {
      const r = data[4 * i],
        g = data[4 * i + 1],
        b = data[4 * i + 2]
      bits[i] = brown
        ? r > g + 22 && r > b + 32 && g < 138 && b < 121 && r < 200
        : g < 156 && Math.max(r, g, b) - Math.min(r, g, b) < 32
    }
    return { bits, w, h }
  }
  // 連続するインクの範囲を列方向または行方向に抽出する。
  function bands(m, x, y, width, height, vertical = false, min = 1) {
    const runs = []
    let start = -1
    const n = vertical ? width : height
    for (let i = 0; i <= n; i++) {
      let ink = 0
      if (i < n)
        for (let j = 0; j < (vertical ? height : width); j++) {
          ink += m.bits[(y + (vertical ? j : i)) * m.w + x + (vertical ? i : j)] || 0
        }
      if (ink >= min) {
        if (start < 0) start = i
      } else if (start >= 0) {
        runs.push([start + (vertical ? x : y), i - start])
        start = -1
      }
    }
    return runs
  }
  // 余白を除外し、文字の濃淡を小さな格子に集約してフォントの太さを正規化。
  function feature(m, x, y, w, h, digit = false) {
    const rows = bands(m, x, y, w, h),
      cols = bands(m, x, y, w, h, true)
    if (!rows.length) return null
    x = cols[0][0]
    y = rows[0][0]
    w = cols.at(-1)[0] + cols.at(-1)[1] - x
    h = rows.at(-1)[0] + rows.at(-1)[1] - y
    const colsN = digit ? 10 : 56,
      rowsN = 12
    const a = new Float32Array(colsN * rowsN)
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        if (!m.bits[(y + j) * m.w + x + i]) continue
        const u = ((i + 0.5) * colsN) / w - 0.5,
          v = ((j + 0.5) * rowsN) / h - 0.5
        for (let b = Math.floor(v); b <= v + 1; b++)
          for (let c = Math.floor(u); c <= u + 1; c++)
            if (b >= 0 && c >= 0 && b < rowsN && c < colsN)
              a[b * colsN + c] += (1 - Math.abs(u - c)) * (1 - Math.abs(v - b))
      }
    const mean = a.reduce((t, v) => t + v, 0) / a.length
    const norm = Math.sqrt(a.reduce((t, v) => t + (v - mean) ** 2, 0)) || 1
    return { w, h, a: a.map((v) => (v - mean) / norm) }
  }
  function glyph(text, font, digit) {
    const c = canvas(280, 60)
    c.fillStyle = '#fff'
    c.fillRect(0, 0, 280, 60)
    c.fillStyle = '#333'
    c.font = font
    c.fillText(text, 5, 44)
    return feature(mask(c), 0, 0, 280, 60, digit)
  }
  let words, digits
  function prepare() {
    if (words) return
    words = [...families, ...Object.keys(aliases), 'のアメ'].map((text) => ({
      text,
      forms: ['700 24px sans-serif', '900 32px sans-serif', '600 28px system-ui'].map((f) =>
        glyph(text, f, false),
      ),
    }))
    digits = Array.from('0123456789', (text) => ({
      text,
      forms: ['Arial', 'Verdana', 'system-ui', 'DejaVu Sans', 'sans-serif'].map((f) =>
        glyph(text, 'bold 28px ' + f, true),
      ),
    }))
  }
  function match(f, dict) {
    let score = -1,
      second = -1,
      text = ''
    for (const entry of dict) {
      let best = -1
      for (const ref of entry.forms) {
        let s = 0
        for (let i = 0; i < f.a.length; i++) s += f.a[i] * ref.a[i]
        best = Math.max(best, s)
      }
      if (best > score) {
        second = score
        score = best
        text = entry.text
      } else second = Math.max(second, best)
    }
    return { text, score, gap: score - second }
  }
  function quantity(m, x, base, bounds) {
    if (base < 24 || base - 19 < bounds.start || base + 19 >= bounds.end) return ''
    const parts = bands(m, x, base - 19, 108, 38, true, 2)
    // 先頭の x と桁区切りも検査。隠れた数字を少ない桁数として扱わない。
    if (parts.length < 2 || parts.length > 7) return ''
    const shapes = parts.map(([l, w]) => feature(m, l, base - 19, w, 38, true))
    const prefix = shapes.shift()
    if (prefix.h < 8 || prefix.h > 18 || prefix.w > 17) return ''
    let number = ''
    for (const f of shapes) {
      if (f.h < 9 && f.w <= 7) {
        number += ','
        continue
      }
      if (f.h < 12 || f.h > 24 || f.w > 20 || f.w < 5) return ''
      const r = match(f, digits)
      if (r.score < 0.45 || r.gap < 0.025) return ''
      number += r.text
    }
    return /^(?:[1-9]\d{0,2}(?:,\d{3})?|0)$/.test(number) ? number.replace(',', '') : ''
  }
  // 「どうぐ」の見出しを名称・共通部分・サイズに分けて照合。
  // 右側の説明文には交換個数もあるので、所持数は左のバッジに限定する。
  let itemWords
  function prepareItems() {
    const dict = (texts, digit = false) =>
      texts.map((text) => ({
        text,
        forms: ['700 38px sans-serif', '900 37px system-ui', '700 36px Arial'].map((font) =>
          glyph(text, font, digit),
        ),
      }))
    const names = dict(['ばんのう', ...types]),
      sizes = dict(['S', 'M', 'L'], true)
    const endings = dict(['アメ', 'タイプのアメ'])
    return { names, sizes, endings }
  }
  function scanItems(c, gray, brown, bounds) {
    const rows = []
    itemWords ??= prepareItems()
    const { names, sizes, endings } = itemWords
    for (const [top, h] of bands(gray, 295, 0, 550, gray.h, false, 6)) {
      if (h < 27 || h > 43) continue
      const cols = bands(gray, 295, top, 550, h, true, 1)
      if (!cols.length) continue
      const start = cols[0][0],
        [last, sizeWidth] = cols.at(-1)
      if (start < 300 || start > 334 || last - start < 197 || sizeWidth < 12 || sizeWidth > 38) continue
      const size = match(feature(gray, last, top, sizeWidth, h, true), sizes)
      const units = Math.round((last - start) / 38)
      const universal = units === 6
      if (!universal && (units < 8 || units > 11)) continue
      // 末尾の英字の左余白で境界がぶれるので、文字数と実際の空白を併用。
      const length = units - (universal ? 2 : 6)
      const target = start + Math.round(((last - start) * length) / units)
      const split =
        cols
          .map(([x]) => x)
          .filter((x) => Math.abs(x - target) <= 10)
          .sort((a, b) => Math.abs(a - target) - Math.abs(b - target))[0] ?? target
      const prefix = feature(gray, start, top, split - start, h)
      const end = feature(gray, split, top, last - split, h)
      if (!prefix || !end) continue
      const suffix = match(end, universal ? endings.slice(0, 1) : endings.slice(1))
      if (suffix.score < 0.23 || size.score < 0.3) continue
      const name = match(
        prefix,
        universal ? names.slice(0, 1) : names.slice(1).filter((n) => n.text.length === length),
      )
      const candidate = name.text + size.text
      const key = name.score > 0.22 && itemKeys.includes(candidate) ? candidate : ''
      const base = top + Math.round(h / 2) + (universal ? 119 : 139)
      const count = quantity(brown, 148, base, bounds)
      const clip = canvas(440, 180)
      clip.fillStyle = 'white'
      clip.fillRect(0, 0, 440, 180)
      clip.drawImage(c.canvas, 300, top - 5, 440, 52, 0, 8, 440, 52)
      clip.drawImage(c.canvas, 145, base - 24, 112, 48, 108, 66, 224, 96)
      rows.push({
        key,
        count,
        top,
        clip: clip.canvas,
        uncertain: name.score < 0.38 || name.gap < 0.05 || size.score < 0.52 || size.gap < 0.08,
      })
    }
    return rows
  }
  // 幅1000の縮小画像からバッグの表示範囲を推定する。端末名や解像度には依存しない。
  // 選択タブの下線は基準幅の約31%、一覧の区切り線は約90〜91%。
  function bagLayout(ctx) {
    const h = ctx.canvas.height
    const pixels = ctx.getImageData(0,0,1000,h).data
    const rules = []
    let tab = null, bottom = h
    for (let y=0; y<h; y++) {
      let orange = 0, gray = 0
      for (let x=0; x<=1000; x++) {
        const i = (y*1000+x)*4
        const r = pixels[i], g = pixels[i+1], b = pixels[i+2]
        if (x<1000 && r>220 && g>135 && g<216 && b<120 && r-g>26) orange++
        else {
          const center = x-orange/2
          if (y>h*0.65 && orange>480 && Math.abs(center-500)<40) {
            bottom = y
            break
          }
          if (y<h*0.38 && orange>=155 && orange<=320) {
            const width = orange/0.31
            // 選択中の下線は左から「食材」「どうぐ」「ポケモンのアメ」。
            const slot = Math.round((center - 500) / (width * 0.306))
            if (Math.abs(slot) <= 1 && Math.abs(center - 500 - slot*width*0.306)<16 &&
                (!tab || width>tab.width)) tab = {width, y, slot}
          }
          orange = 0
        }
        if (x<1000 && g>=220 && g<=248 && Math.abs(r-g)<6 && Math.abs(b-g)<6) gray++
        else {
          if (gray>=450 && gray<=930 && Math.abs(x-gray/2-500)<20) {
            const last = rules.at(-1)
            if (!last || y-last.y>8) rules.push({length:gray,y})
            else last.length = Math.max(last.length,gray)
          }
          gray = 0
        }
      }
      if (bottom<h) break
    }
    // 複数行で一致する区切り線を優先。下線が欠けても読み取り可能。
    const lengths = rules.filter(r=>r.y>(tab?.y ?? 0)+10).map(r=>r.length).sort((a,b)=>a-b)
    const median = lengths[Math.floor(lengths.length/2)]
    const repeated = lengths.filter(n=>Math.abs(n-median)<=6).length>=2
    const measured = repeated ? median/(tab ? (tab.slot === 0 ? 0.912 : 0.902) : 0.907) : tab?.width
    // 余白が小さいスマホは従来の座標を維持する。
    const width = measured && measured<970 && measured>=500 ? measured : 1000
    return {width, slot:tab?.slot, top:tab ? tab.y+6 : 0, bottom}
  }

  function scan(image) {
    prepare()
    const ratio = image.naturalHeight / image.naturalWidth
    const height = Math.round(1000*ratio)
    if (height < 100 || height > 5000) throw Error('画像の縦横比を確認してください')
    const preview = canvas(1000,height)
    preview.fillStyle = 'white'
    preview.fillRect(0,0,1000,height)
    preview.drawImage(image,0,0,1000,height)
    const {width,top,bottom,slot} = bagLayout(preview)
    if (slot === -1) return []
    const h = Math.round(height*1000/width)
    if (h>5000) throw Error('画像の縦横比を確認してください')
    let c = preview
    if (width<1000) {
      // 縮小済みの文字を引き伸ばさず、元の解像度から直接描き直す。
      const w = image.naturalWidth*width/1000
      c = canvas(1000,h)
      c.fillStyle = 'white'
      c.fillRect(0,0,1000,h)
      c.drawImage(image,(image.naturalWidth-w)/2,0,w,image.naturalHeight,0,0,1000,h)
    }
    c.fillStyle = 'white'
    const bounds = {start: Math.ceil(top*h/height), end: Math.floor(bottom*h/height)}
    c.fillRect(0,0,1000,bounds.start)
    c.fillRect(0,bounds.end,1000,h)
    const gray = mask(c),
      brown = mask(c, true)
    // タブが見切れたときだけ両方の文字配置を検査。両方に一致した画像は保留。
    const items = slot === 1 ? [] : scanItems(c, gray, brown, bounds)
    if (slot === 0 || items.length) {
      if (slot == null && scanPokemon(c, gray, brown, bounds).length) return []
      return items.map(row => ({ ...row, other: true }))
    }
    return scanPokemon(c, gray, brown, bounds)
  }
  function scanPokemon(c, gray, brown, bounds) {
    const h = gray.h, rows = []
    for (const center of [148, 379, 610, 842]) {
      const lines = bands(gray, center - 79, 0, 158, h, false, 4)
      for (const [top, len] of lines) {
        if (len < 13 || len > 27 || top < 34) continue
        const suffix = feature(gray, center - 43, top, 86, len)
        if (!suffix || suffix.w < 52 || suffix.w > 82 || match(suffix, words.slice(-1)).score < 0.24)
          continue
        const name = feature(gray, center - 79, top - 34, 158, 32)
        if (!name || name.h < 10 || name.w < 25) continue
        const r = match(name, words.slice(0, -1))
        const key = r.score > 0.23 ? aliases[r.text] || r.text : ''
        const count = quantity(brown, center, top - 79, bounds)
        const clip = canvas(196, 133)
        clip.drawImage(c.canvas, center - 80, top - 103, 196, 133, 0, 0, 196, 133)
        rows.push({ other: false, key, count, top, center, clip: clip.canvas, uncertain: r.score < 0.36 || r.gap < 0.045 })
      }
    }
    return rows.sort((a, b) => Math.abs(a.top - b.top) < 8 ? a.center - b.center : a.top - b.top)
  }
  async function read(file) {
    const url = URL.createObjectURL(file)
    try {
      const image = new Image()
      image.src = url
      await image.decode()
      return scan(image)
    } finally {
      URL.revokeObjectURL(url)
    }
  }
  return { read, label }
})()
