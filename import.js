function table(txt, sep) {
  let out = [],
    row = [],
    s = '',
    quote = false
  for (let i = 0; i <= txt.length; i++) {
    let c = txt[i] ?? '\n'
    if (c === '"') {
      if (quote && txt[i + 1] === '"') {
        s += '"'
        i++
      } else quote = !quote
    } else if (!quote && (c === sep || c === '\n')) {
      row.push(s.trim())
      s = ''
      if (c === '\n') {
        out.push(row)
        row = []
      }
    } else s += c
  }
  if (quote) throw Error('引用符を確認してください')
  return out
}
const normalizeSpecies = (s) =>
  s
    .normalize('NFKC')
    .replace(/[ 　]/g, '')
    .replace('だましゅ', 'だま')
    .replace('のすがた', '')
    .replace('ギガサイズ', 'ギガだま')
function convert(row, header, index, choices, pending) {
  const get = (k) => row[header.indexOf(k)] || ''
  const nm = normalizeSpecies(get('ポケモン'))
  const keys = dex5.filter((k) => normalizeSpecies(db[k][0]) === nm)
  if (!keys.length) throw Error(nm)
  let key = keys[0]
  if (keys.length > 1) {
    const tag = get('フォーム') || get('form')
    const variants = { Halloween: 1, Halloween2: 12 }
    key =
      choices[index] ??
      keys.find((k) => String(k >> 12) === tag || variants[tag] === k >> 12 || String(formYear[k]) === tag)
    if (!keys.includes(key)) {
      pending.push({ index, keys, nick: get('ニックネーム') })
      return null
    }
  }
  const id = key % 4096,
    f = key >> 12
  let L = +get('レベル'),
    S = +get('スキルレベル'),
    N = names.indexOf(get('せいかく')),
    mint = +get('まっしろミント'),
    ss = levels.map((l) => (get('Lv' + l) ? fullSubs.indexOf(get('Lv' + l)) : 31)),
    my = !!SpecialFood.get(id)
  let pat = my
    ? 0
    : ['AAA', 'AAB', 'AAC', 'ABA', 'ABB', 'ABC'].indexOf(
        [1, 2, 3].map((j) => 'ABC'[db[key].slice(3, 6).indexOf(get('食材' + j))] || '?').join(''),
      )
  if (
    N < 0 ||
    ss.includes(-1) ||
    pat < 0 ||
    L < 1 ||
    L > 70 ||
    S < 1 ||
    S > 8 ||
    ![L, S].every(Number.isInteger)
  )
    throw Error(nm)
  let ribbon = [200, 500, 1000, 2000].filter((h) => h <= +get('一緒に眠った時間')).length
  let w = [
    1 + 16 * id,
    f + 64 * L + 8192 * pat,
    4 * (S - 1) + 64 * N + 2048 * ss[0],
    ss[1] + 32 * ss[2] + 1024 * ss[3] + 32768 * mint,
    ss[4] + 32 * ribbon,
    my ? SpecialFood.fromNames(id,[1,2,3].map(i=>get('食材'+i))) : 0,
  ]
  return (
    btoa(String.fromCharCode(...w.flatMap((v) => [v & 255, v >> 8]).slice(0, my ? 12 : 9))) +
    '@' +
    get('ニックネーム').replace(/[\r\n]+/g, ' ')
  )
}
function unpack(txt, evo, ext = '', choices = {}, keepForms = [], limits = []) {
  const pending = []
  let rows = [],
    bad = [],
    first = txt.split('\n')[0],
    sep =
      ext === 'txt'
        ? null
        : ext === 'csv'
          ? ','
          : ext === 'tsv'
            ? '\t'
            : !/^[a-zA-Z0-9+\/-]{12,16}@/.test(first) && first.includes('ポケモン')
              ? first.includes('\t')
                ? '\t'
                : ','
              : null
  let lines = sep ? table(txt, sep) : txt.split(/\r?\n/).map((x) => [x])
  lines.forEach((row, i) => {
    if ((sep && !i) || !row.join('').trim()) return
    try {
      let code = sep ? convert(row, lines[0], i, choices, pending) : row[0]
      if (code === null) return
      let p = parse(code, i, evo && keepForms[i] !== true, limits[i])
      p.keepForm = keepForms[i] === true && evolutionTargets.has(p.id + 4096 * p.f)
      p.source = code.trim()
      if (p.steps) p.current = parse(code, i, false, limits[i])
      rows.push(p)
    } catch (e) {
      bad.push(i + 1)
    }
  })
  return { rows, bad, pending }
}
