// ブラウザ保存の共通入口（#34）。保存キー名と保存形式は従来どおりで、
// ここでは読み書きの成功・失敗の返し方と、複数キー更新のロールバックだけを
// 統一する。スキーマ検証は #35、復元時の画面の原子性は #36 の担当。
// 保存キーの一覧と重要度は MAINTENANCE.md の「保存キー一覧」を参照。
//
// 必須データ（本体・設定・フィールド解放状況）はこのアダプタ経由で書き、
// 失敗時は呼び出し側が表示する。低重要度（並び順・方向、お知らせ既読）は
// 単一キー書き込みだけ通し、失敗は無言で画面内保持とする。
// sessionStorage のスクショ登録ドラフトは対象外（トークン方式を維持）。
//
// 未知の将来版・検証に落ちた必須データは、保存値を上書きせず保持する
// （#35 PR2）。保持中のキーへの書き込み・削除はここで止め、利用者が
// 明示的に破棄を選んだときだけ storageUnprotect で解除する。
// 保持の判定（スキーマ検証）と表示は呼び出し側の担当。
const protectedStorage = new Map()
function storageProtect(key, entry) {
  protectedStorage.set(key, entry)
}
function storageUnprotect(key) {
  protectedStorage.delete(key)
}
function storageProtected(key) {
  return protectedStorage.get(key) || null
}
function storageProtectedEntries() {
  return [...protectedStorage.values()]
}

// 読み取り。成功時は {ok:true, value}（value はキー不在なら null）、
// localStorage 自体が使えない場合は {ok:false, value:null}。
function storageRead(key) {
  try {
    return { ok: true, value: localStorage.getItem(key) }
  } catch {
    return { ok: false, value: null }
  }
}

// 単一キーの書き込み・削除。成功したら true、失敗したら false。
function storageWrite(key, value) {
  if (protectedStorage.has(key)) return false
  try {
    localStorage.setItem(key, value)
    return true
  } catch {
    return false
  }
}
function storageRemove(key) {
  if (protectedStorage.has(key)) return false
  try {
    localStorage.removeItem(key)
    return true
  } catch {
    return false
  }
}

// 複数キー更新。entries は [キー, 新値] の配列（新値 null は削除）で、
// 同じキーが複数ある場合は最後の値を採用する。実行前に全キーの現値
// （キー不在を含む）をメモリ上に控え、順に適用する。途中失敗時は
// 適用済み分を逆順に旧値へ戻す（不在だったキーは削除）。
// 戻り値は 'ok'（全成功）／'rolled-back'（失敗したが保存状態は更新前に
// 戻った）／'rollback-failed'（戻し切れず保存状態が中途半端な可能性）。
// 新しい保存キーは作らない（キー追加自体が失敗要因になるため）。
function storageCommit(entries) {
  const plan = [...new Map(entries)]
  // 保持中のキーを含む更新は何も書かずに失敗として返す。
  if (plan.some(([key]) => protectedStorage.has(key))) return 'rolled-back'
  const before = new Map()
  for (const [key] of plan) {
    const read = storageRead(key)
    // 現値を控えられない場合は何も書かずに失敗として返す。
    // 保存状態は更新前のままなのでロールバック完了扱い。
    if (!read.ok) return 'rolled-back'
    before.set(key, read.value)
  }
  const applied = []
  for (const [key, value] of plan) {
    const done = value === null ? storageRemove(key) : storageWrite(key, value)
    if (done) {
      applied.push(key)
      continue
    }
    let restored = true
    for (const key of applied.reverse()) {
      const old = before.get(key)
      const done = old === null ? storageRemove(key) : storageWrite(key, old)
      if (!done) restored = false
    }
    return restored ? 'rolled-back' : 'rollback-failed'
  }
  return 'ok'
}
