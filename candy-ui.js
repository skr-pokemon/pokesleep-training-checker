// 表示順だけを変更し、保存・CSV・入力IDに使うitemKeysは固定する。
const candyDex = new Map()
for (const [id, [name]] of Object.entries(db)) {
  const number = Number(id) % 4096
  if (!candyDex.has(name)) candyDex.set(name, number)
  const key = family(number)
  if (key && !candyDex.has(key)) candyDex.set(key, number)
}
const specialCandies = ['ばんのうS', 'ばんのうM', 'ばんのうL',
  ...berryDex.flatMap(berry => {
    const type = types[berries.indexOf(berry)]
    return [type + 'S', type + 'M']
  })]
function candyName(key) {
  const name = CandyReader.label(key)
  return name === key ? key : name + '（' + key + '）'
}
function updateCandyTools(manual = false) {
  $('fillZero').disabled = !itemKeys.some(k => inventory[k] == null)
  $('stockEmpty').hidden = true
  if (!$('csvPanel').hidden) return
  const other = $('otherTab').getAttribute('aria-pressed') === 'true'
  const group = other ? specialCandies : families
  const total = group.length
  const unknown = group.filter(k => inventory[k] == null).length
  const zero = group.filter(k => inventory[k] === 0).length
  const done = total - unknown
  $('stockTotal').textContent = done + ' / ' + total + '種類 入力済み'
  $('stockPercent').textContent = Math.round(done / total * 100) + '%'
  $('stockBar').max = total
  $('stockBar').value = done
  $('stockBreakdown').textContent = '所持あり ' + (done - zero) + '　未所持 ' + zero + '　不明 ' + unknown
  const only = $('unknownOnly').checked
  $('stockEmpty').hidden = !only || unknown > 0
  itemKeys.forEach((key, i) => {
    $('inv' + i).parentElement.hidden = !group.includes(key) || (only && inventory[key] != null)
  })
  // 手入力のたびにDOMを並べ替えると次の欄からフォーカスが外れる。
  if (manual) return
  const sort = $('sortCandy').value
  const keys = other ? specialCandies : [...families].sort((a, b) => {
    const x = CandyReader.label(a), y = CandyReader.label(b)
    if (sort === 'kana') return x.localeCompare(y, 'ja')
    if (sort === 'asc' || sort === 'desc') {
      const diff = Number(inventory[a] == null) - Number(inventory[b] == null)
      if (diff) return diff
      if (inventory[a] !== inventory[b])
        return (inventory[a] - inventory[b]) * (sort === 'asc' ? 1 : -1)
    }
    return candyDex.get(x) - candyDex.get(y) || x.localeCompare(y, 'ja')
  })
  $('stockRows').append(...keys.map(k => $('inv' + itemKeys.indexOf(k)).parentElement))
}
$('sortCandy').onchange = $('unknownOnly').onchange = () => updateCandyTools()

function stockTab(tab) {
  const other = tab === 'other',
    csv = tab === 'csv'
  $('stockProgress').hidden = $('stockTools').hidden = $('manualHint').hidden = $('stockRows').hidden = csv
  $('csvPanel').hidden = !csv
  $('sortCandyLabel').hidden = other || csv
  for (const id of ['pokemon', 'other', 'csv']) $(id + 'Tab').setAttribute('aria-pressed', id === tab)
  updateCandyTools()
}

;(() => {
  const dialog = $('zeroDialog')
  const groups = [[$('zeroPokemon'), families], [$('zeroOther'), specialCandies]]
  const missing = keys => keys.filter(k => inventory[k] == null)
  const selected = () => groups.flatMap(([box, keys]) => box.checked ? missing(keys) : [])
  function summary() {
    const count = selected().length
    $('zeroApply').disabled = !count
    $('zeroApply').textContent = count + '件を0個にする'
  }
  $('fillZero').onclick = () => {
    const active = $('pokemonTab').getAttribute('aria-pressed') === 'true' ? families : specialCandies
    for (const [box, keys] of groups) {
      const count = missing(keys).length
      box.nextElementSibling.textContent = count + '件'
      box.disabled = !count
      box.checked = !!count && keys === active
    }
    summary()
    dialog.showModal()
  }
  dialog.onchange = summary
  $('zeroApply').onclick = () => {
    const keys = selected()
    if (!keys.length) return
    updateStock(keys.map(k => [k, 0]))
    dialog.close()
    $('scanMsg').textContent = keys.length + '件を0個にしました。' + $('storeMsg').textContent
    $('stock').scrollTop = 0
  }
})()

;(() => {
  const review = $('candyReview'),
    list = $('scanList'),
    msg = $('scanMsg'),
    apply = $('scanApply')
  let entries = [],
    job = 0
  const names = [...families].sort((a, b) =>
    CandyReader.label(a).localeCompare(CandyReader.label(b), 'ja'),
  )
  const field = (key) => $('inv' + itemKeys.indexOf(key))
  function update() {
    let selected = 0,
      problems = 0
    for (const e of entries) {
      const { key, count, check, info, row } = e
      const k = key.value
      const repeated = k && entries.some((x) => x !== e && x.key.value === k)
      const duplicate = repeated && entries.some((x) => x !== e && x.key.value === k && x.check.checked)
      const issue = !k
        ? '名前を選択'
        : !/^\d{1,6}$/.test(count.value)
          ? '個数を入力'
          : repeated
            ? '重複・1件だけ選択'
            : e.uncertain
              ? '名前を確認'
              : ''
      check.disabled = !k || !/^\d{1,6}$/.test(count.value) || !!duplicate
      if (check.disabled) check.checked = false
      const warn = issue && !check.checked
      row.classList.toggle('needsCheck', !!warn)
      // 個数の手入力だけ薄赤、選択・確認で済むものは薄黄（#114）。
      row.classList.toggle('choice', !!warn && issue !== '個数を入力')
      const label = issue === '個数を入力' ? '要入力' :
        issue === '名前を確認' ? '要確認' : '要選択'
      info.textContent =
        (warn ? label + '：' + issue : check.checked ? '取込対象' : '対象外') +
        (k ? '　現在 ' + (field(k).value || '不明') : '')
      if (warn) problems++
      if (check.checked) selected++
    }
    $('scanStats').textContent =
      entries.length + '件を検出　要確認 ' + problems + '件　対象外の在庫は変更しません。'
    apply.textContent = selected + '件を在庫に反映'
    apply.disabled = !selected
  }
  function add(result, other) {
    const row = document.createElement('div')
    row.className = 'scanRow'
    row.innerHTML =
      '<input type="checkbox" aria-label="取り込む"><div></div><span class="scanName"><span></span><select aria-label="アメの種類"></select></span><input type="text" inputmode="numeric" maxlength="6" placeholder="不明" aria-label="所持数"><small></small>'
    const [check, crop, name, count, info] = row.children
    const [mark, key] = name.children
    crop.append(result.clip)
    key.add(new Option('名前を選択', ''))
    for (const k of other ? specialCandies : names) {
      key.add(new Option(candyName(k), k))
    }
    key.value = result.key
    mark.innerHTML = candyDot(key.value)
    count.value = result.count
    const e = { row, check, key, count, info, uncertain: result.uncertain }
    check.checked = !!(key.value && count.value && !e.uncertain)
    entries.push(e)
    key.onchange = () => {
      mark.innerHTML = candyDot(key.value)
      e.uncertain = false
      check.checked = !!count.value
      update()
    }
    count.oninput = () => {
      check.checked = !e.uncertain
      update()
    }
    check.onchange = update
    list.append(row)
  }
  review.onclose = () => {
    list.replaceChildren()
    entries = []
  }
  apply.onclick = () => {
    update()
    const chosen = entries.filter((e) => e.check.checked)
    if (!chosen.length) return
    updateStock(chosen.map(({ key, count }) => [key.value, Number(count.value)]))
    const pokemon = chosen.filter(e => families.includes(e.key.value)).length
    if (!pokemon || pokemon === chosen.length || !$('csvPanel').hidden)
      stockTab(pokemon ? 'pokemon' : 'other')
    review.close()
    msg.textContent = chosen.length + '件を反映しました。' + $('storeMsg').textContent
    $('stock').scrollTop = 0
  }
  for (const id of ['pokemonTab', 'otherTab', 'csvTab'])
    $(id).addEventListener('click', () => {
      stockSession++
    })
  $('stock').addEventListener('close', () => {
    job++
  })
  imageInput($('candyImages'), $('scanPanel'), msg, async files => {
    const id = ++job
    const results = []
    let failed = 0
    for (const [i, file] of files.entries()) {
      msg.textContent = '読み取り中… ' + (i + 1) + ' / ' + files.length + ' 枚'
      try {
        const rows = await CandyReader.read(file)
        if (!rows.length) failed++
        results.push(...rows)
      } catch {
        failed++
      }
      if (id !== job || !$('stock').open) return
    }
    msg.textContent = failed
      ? failed + '枚を読み取れませんでした。「ポケモンのアメ」か「どうぐ」の画面を切り抜かずにお試しください。'
      : ''
    if (!results.length) return
    for (const r of results) add(r, r.other)
    const seen = new Set()
    for (const e of entries) {
      if (!e.key.value) continue
      if (seen.has(e.key.value)) {
        for (const x of entries.filter((x) => x.key.value === e.key.value)) {
          x.check.checked = false
        }
      }
      seen.add(e.key.value)
    }
    $('scanNotice').textContent = msg.textContent
    update()
    // 初回だけ要確認を上に集め、修正中は位置を固定する。
    list.replaceChildren(...[...list.children].sort((a,b) =>
      Number(b.classList.contains('needsCheck')) - Number(a.classList.contains('needsCheck'))))
    review.showModal()
    review.scrollTop = 0
  })
})()
