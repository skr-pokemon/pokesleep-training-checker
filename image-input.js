// ファイルを枠外に落としても、ブラウザがファイルを開いて入力内容を失わないようにする。
for (const type of ['dragover', 'drop']) {
  document.addEventListener(type, event => {
    if (event.dataTransfer?.types.includes('Files')) event.preventDefault()
  })
}

function imageInput(input, zone, error, read) {
  function accept(files) {
    if (!files.length) return
    if (!input.multiple && files.length > 1) {
      error.textContent = 'ポケモンのスクショは1枚ずつ選んでください。'
      return
    }
    if (files.some(file => !file.type.startsWith('image/') &&
        (file.type || !/\.(png|jpe?g|webp|heic|heif)$/i.test(file.name)))) {
      error.textContent = '画像ファイルだけを選んでください。'
      return
    }
    error.textContent = ''
    read(files)
  }
  bindFileInput(input, zone, accept)
}

// ファイル選択とドロップは、同じ検証と確認手順を通す。
function bindFileInput(input, zone, accept) {
  input.onchange = () => {
    const files = Array.from(input.files)
    input.value = ''
    accept(files)
  }
  bindDropZone(zone, accept)
}

// ドロップだけの受け口（空ボックス案内など）も同じ検証を通す。
function bindDropZone(zone, accept) {
  zone.addEventListener('dragover', event => {
    if (!event.dataTransfer.types.includes('Files')) return
    event.preventDefault()
    event.dataTransfer.dropEffect = 'copy'
    zone.classList.add('dragging')
  })
  zone.addEventListener('dragleave', event => {
    if (!zone.contains(event.relatedTarget)) zone.classList.remove('dragging')
  })
  zone.addEventListener('drop', event => {
    zone.classList.remove('dragging')
    event.preventDefault()
    accept(Array.from(event.dataTransfer.files))
  })
}

function textFileInput(id, messageId, read, clear) {
  const input = $(id), message = $(messageId)
  const extensions = input.accept.split(',').filter(ext => ext.startsWith('.'))
  let request = 0
  const cancel = () => { request++ }
  const accept = async files => {
    if (!files.length) return
    const current = ++request
    clear?.()
    if (files.length !== 1 || !extensions.some(ext => files[0].name.toLowerCase().endsWith(ext))) {
      message.textContent = extensions.join(' / ') + ' のファイルを1つ選んでください。'
      return
    }
    message.textContent = '読み込み中…'
    try {
      await read(files[0], () => current === request)
    } catch {
      if (current === request) message.textContent = 'ファイルを読み込めませんでした。形式を確認してください。'
    }
  }
  bindFileInput(input, $(id+'Drop'), accept)
  cancel.accept = accept
  return cancel
}
