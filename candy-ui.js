function stockTab(tab) {
  const other = tab === 'other',
    csv = tab === 'csv'
  $('scanPanel').hidden = $('manualHint').hidden = $('stockRows').hidden = csv
  $('csvPanel').hidden = !csv
  $('scanMsg').textContent = ''
  $('scanHint').textContent = other
    ? 'バッグの「どうぐ」で、アメの名前と左の所持数が見える画像を選んでください。複数枚選べます。'
    : '「ポケモンのアメ」の4列が見える画像を選んでください。複数枚選べます。'
  for (const id of ['pokemon', 'other', 'csv']) $(id + 'Tab').setAttribute('aria-pressed', id === tab)
  itemKeys.forEach((key, i) => {
    const row = $('inv' + i).parentElement
    row.hidden = other === families.includes(key)
    if (!other) {
      const name = CandyReader.label(key)
      row.firstChild.textContent = name === key ? key : name + '（' + key + '）'
    }
  })
}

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
      info.textContent =
        (warn ? issue : check.checked ? '取込対象' : '対象外') +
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
      '<input type="checkbox" aria-label="取り込む"><div></div><select aria-label="アメの種類"></select><input type="text" inputmode="numeric" maxlength="6" placeholder="不明" aria-label="所持数"><small></small>'
    const [check, crop, key, count, info] = row.children
    crop.append(result.clip)
    key.add(new Option('名前を選択', ''))
    for (const k of other ? itemKeys.filter((k) => !families.includes(k)) : names) {
      const n = CandyReader.label(k)
      key.add(new Option(n === k ? n : n + '（' + k + '）', k))
    }
    key.value = result.key
    count.value = result.count
    const e = { row, check, key, count, info, uncertain: result.uncertain }
    check.checked = !!(key.value && count.value && !e.uncertain)
    entries.push(e)
    key.onchange = () => {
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
    review.close()
    msg.textContent = chosen.length + '件を反映しました。' + $('storeMsg').textContent
    $('stock').scrollTop = 0
  }
  for (const id of ['pokemonTab', 'otherTab', 'csvTab'])
    $(id).addEventListener('click', () => {
      job++
      stockSession++
    })
  $('stock').addEventListener('close', () => {
    job++
  })
  $('candyImages').onchange = async (event) => {
    const files = Array.from(event.target.files)
    event.target.value = ''
    if (!files.length) return
    const other = $('otherTab').getAttribute('aria-pressed') === 'true'
    const id = ++job
    const results = []
    let failed = 0
    for (const [i, file] of files.entries()) {
      msg.textContent = '読み取り中… ' + (i + 1) + ' / ' + files.length + ' 枚'
      try {
        const rows = await CandyReader.read(file, other)
        if (!rows.length) failed++
        results.push(...rows)
      } catch {
        failed++
      }
      if (id !== job || !$('stock').open) return
    }
    msg.textContent = failed
      ? failed +
        '枚を読み取れませんでした。バッグの' +
        (other ? '「どうぐ」' : '「ポケモンのアメ」') +
        '画面を切り抜かずにお試しください。'
      : ''
    if (!results.length) return
    for (const r of results) add(r, other)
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
    review.showModal()
    review.scrollTop = 0
  }
})()
