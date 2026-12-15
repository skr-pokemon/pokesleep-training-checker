function storageKeys(path) {
  const base = 'pokesleep-public-v1:' + path.replace(/\/index\.html$/, '/')
  return [base, base.endsWith('/') ? base + 'index.html' : null]
}

// 本体とスクショ登録で同じ形式の個体情報を参照する。
function recordHeader(line) {
  let [code, ...n] = line.trim().split('@')
  if (!/^[a-zA-Z0-9+/-]{12}([a-zA-Z0-9+/-]{4})?$/.test(code)) throw Error()
  let a = atob(code.replaceAll('-', '/')),
    w = (j) => a.charCodeAt(j) + 256 * (a.charCodeAt(j + 1) || 0),
    id = w(0) >> 4,
    f = w(2) & 63,
    L = (w(2) >> 6) & 127
  return {a,w,id,f,L,nick:n.join('@')}
}
