// ファイルを枠外に落としても、ブラウザが画像を開いて入力内容を失わないようにする。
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
  input.onchange = () => {
    const files = Array.from(input.files)
    input.value = ''
    accept(files)
  }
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
