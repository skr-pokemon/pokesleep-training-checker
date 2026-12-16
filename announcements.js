// 新しい順。date と expires は日本時間の YYYY-MM-DD。過去分は一覧のみ。
const announcements = [
  {
    id: 'v0.13.0', category: 'アップデート',
    title: 'ゆめのかけら予算を超えたらブーストを打ち切るようになりました',
    summary: '育成資源に「かけら予算を超えたらブーストを打ち切る」を追加し、初期値はオンです。',
    details: [
      'パラメーターの育成資源に「かけら予算を超えたらブーストを打ち切る」チェックを追加しました。初期値はオンで、累計のゆめのかけらが予算（所持数と、含める設定ならゆめのかたまりの全交換分）に到達した時点でアメブーストを止め、以降は通常育成で計算します。資源配分案、個体詳細のコスト表と予算内推奨、短期点に反映されます。長期点は変わりません。',
      '初期値がオンのため、ゆめのかけらに上限を設定してブーストを使っている場合は、短期点・順位・配分案が従来と変わる場合があります。オフにすれば従来どおり、ゆめのかけら不足時も指定したブーストを先に使います。',
      'ゆめのかけらが空欄（無制限）の場合はオンでも従来と変わりません。0（予算なし）の場合はブーストを使わず通常育成のコスト表になります。',
      'なお、ゆめのかけらが惜しい場合は、予算到達までブーストしてから通常育成に切り替えるより、最初からブーストしない方が到達Lvが伸びる場合があります。アメの節約とかけらの節約のどちらを優先するかで使い分けてください。',
    ],
  },
  {
    id: 'v0.12.0', category: 'アップデート',
    title: '進化に必要なアメを育成コストに含めるようになりました',
    summary: '進化前個体の必要アメに、残りの進化分を加算します。',
    details: [
      '最終進化形で評価する個体は、到達Lvまでのアメ累計に、そのLvで進化可能になる進化分を含めて計算します（例：2進化個体は1回目の進化可能レベルで40個、2回目で合計120個。レベル条件のない進化は全行に含みます）。資源配分案、個体詳細のコスト表（「うち進化 ○個」と表示）、予算内推奨、短期点に反映されます。長期点は変わりません。',
      '個体詳細の育成表では、「解放・節目」の欄に進化可能になるレベルも併記します（例：「ポッタイシへ進化可能（アメ40個）」）。サブスキルの解放などと重なるレベルでは複数行で表示します。既に進化可能な場合は表の上の注記に表示します。',
      '「進化させない」指定の個体や、パラメーターの「一本道は最終進化で比較」をオフにした場合、最終進化形、分岐進化の個体には加算されません。',
      '進化アイテム・つながりのヒモ・睡眠時間などの条件は含みません。ゆめのかけらとブーストの必要数も変わりません。',
      'この変更により、進化前個体の短期点と順位が下がる場合があります。',
    ],
  },
  {
    id: 'v0.11.0', category: 'アップデート',
    title: 'フィールドの解放状況を保存できるようになりました',
    summary: 'パラメーターの「フィールド」に解放状況のチェック欄を追加しました。',
    details: [
      '通常フィールドとEXフィールドを分けて、解放済みのフィールドにチェックできます。通常フィールドは解放順にまとめてチェックでき、例えばラピスをチェックするとシアン〜ラピスまで自動で入ります（外すとそれ以降も外れます）。「全て解放」ボタンもあります。ワカクサは常時解放として固定です。',
      '解放状況はこのブラウザに保存され、設定JSONの書き出し・読み込みにも含まれます。パラメーターの初期化では消えません。',
      '現在の評価には影響しません。今後の機能（よく行くフィールドの選択など）で使うための保存です。',
    ],
  },
  {
    id: 'v0.10.0', category: 'アップデート',
    title: 'ボックスを図鑑番号・レベル・名前で並べ替えられるようになりました',
    summary: 'ボックスの並び順に「図鑑番号順」「レベル順」「名前順」を追加しました。',
    details: [
      '図鑑番号順は現在の姿の番号順で、フォーム違いは通常の姿の直後に並びます。名前順はニックネームがあればニックネーム、なければ種族名の五十音順です。',
      '並び順の隣の矢印ボタンで昇順／降順を切り替えられます。方向は並び順の種類ごとに覚えます。',
      '選んだ並び順と方向はこのブラウザに保存され、ページを開き直してもそのまま表示されます。設定JSONには含まれません。',
    ],
  },
  {
    id: 'v0.9.1', category: 'アップデート',
    title: 'アメの画像をまとめて取り込めるようになりました',
    summary: '「ポケモンのアメ」と「どうぐ」を自動判定し、確認が必要な行を先頭に表示します。',
    details: [
      'iPadなどでバッグの左右に余白がある場合も、一覧の幅に合わせて読み取ります。上部のタブを含めた画像を選んでください。',
      'ポケモンのアメは図鑑番号・名前・所持数で並べ替えられます。タイプアメはきのみと同じタイプ順です。',
      'アメの名前と、ボックス・個体詳細の個体名に系統ごとの2色の丸を添えました。タブごとに入力状況を確認でき、「不明のみ」で未入力のアメを絞り込めます。',
      '取り込み後に「不明を0個にする」で、選んだ種類の空欄だけを在庫なしにできます。',
    ],
  },
  {
    id: 'v0.9.0', category: 'アップデート',
    title: '個体ごとに育成上限を設定できるようになりました',
    summary: '個体の編集画面で「現在Lv」「Lv.29」「Lv.59」を選ぶか、好きなレベルを指定できます。',
    details: [
      '上限に達すると、レベル育成の優先度は0点になります。スキルのたねは引き続き評価します。上限はこのブラウザに保存され、ボックスのTXTや設定JSONには含まれません。',
      '食材ときのみの名前に、見分けやすいよう2色の丸を添えました。',
      '「厳選・育成」で食材やきのみを図鑑順・五十音順・エナジー順に並べ替えられます。育成状況と厳選状況を組み合わせて絞り込めます。',
      '「現在の供給力と上位料理」では、食材を1日の供給量順にも並べ替えられます。',
    ],
  },
  {
    id: 'v0.8.0', category: 'アップデート',
    title: '鍋の容量や編成を自動保存するようになりました',
    summary: 'ページを開き直しても、前回のパラメーターと編成を引き継ぎます。',
    details: [
      'いいキャンプチケットやアメブーストの設定も週をまたいで残ります。使わない週は「パラメーター」で変更してください。',
      '「設定」→「設定の保存・読み込み」で、設定をJSONファイルやクリップボードで移せます。育成資源とアメ在庫は任意で含められます。ポケモンは別途「ボックス管理・読込」でTXT保存してください。',
      '「設定」→「データ管理」で、ポケモンのアメ、ばんのうアメ・タイプアメ、スキルのたね、ゆめのかけら、ゆめのかたまりを個別に初期化できます。',
      'フィールドや進化の設定を整理しました。PCでは設定・ボックス・アメ在庫のファイルをドラッグ＆ドロップでき、保存ファイル名には日時が付きます。',
    ],
  },
  {
    id: 'v0.7.0', category: 'アップデート', important: true,
    title: '食材得意の評価方法を改善しました',
    summary: '育成順位が変わる場合があります。',
    details: [
      '食材得意は、主食材を将来どれだけ集められるか、今の料理に足りない材料をどれだけ補えるかで評価します。',
      '総合点はすべての個体で長期の評価を重視し、初期設定を短期30%・長期70%に変更しました。',
      '「厳選・育成」で食材・きのみごとの担当を比較できます。「パラメーター」で厳選条件を調整し、個体ごとに厳選終了を指定できます。',
      '進化先が一つの系統は最終進化の姿で評価します。今の姿で育てる場合は個体編集で「進化させない」を選んでください。',
      '今後のお知らせや過去の更新履歴は、画面上部のベルから確認できます。',
    ],
  },
  { id: 'v0.6.0', archive: true, title: 'ボックスを個体と総合点の2列に整理し、順位の理由と指標の説明を追加しました。' },
  { id: 'v0.5.0', archive: true, title: 'スクショからの個体登録、画像のドラッグ＆ドロップ、ミュウとダークライの食材指定に対応しました。' },
  { id: 'v0.4.0', archive: true, title: 'ボックスとパラメーターをタブに分け、右下の追加ボタンと育成資源の入力率を表示しました。' },
  { id: 'v0.3.0', archive: true, title: 'アメ在庫の画像読み取りと自動保存、設定からのデータの選択削除に対応しました。' },
  { id: 'v0.2.0〜0.2.4', archive: true, title: 'ボックスの保存・削除と同名フォームの読み込みを改善しました。ホーム画面への追加に対応し、アイコンやお問い合わせ先を整えました。' },
  { id: 'v0.1.0', archive: true, title: '手持ちの育成優先度を比較するチェッカーを作成しました。' },
]

function initAnnouncements() {
  const today = new Date(Date.now() + 9 * 3600000).toISOString().slice(0,10)
  const items = announcements.filter(a => (!a.date || a.date <= today) && (!a.expires || today <= a.expires))
  const key = store5 + ':news'
  const bell = $('newsBell'), banner = $('newsBanner'), dialog = $('newsDialog')
  // 保存データがある旧版ユーザーには、導入時のお知らせも届ける。
  let seen = new Set(items.map(a => a.id))
  try {
    const saved = JSON.parse(localStorage.getItem(key))
    if (Array.isArray(saved)) seen = new Set(saved)
    else if (localStorage.getItem(store5) || (legacyKey && localStorage.getItem(legacyKey))) seen.clear()
  } catch { /* 保存不可のときも一覧は閲覧できる。 */ }

  function syncNews() {
    const unread = items.filter(a => !a.archive && !seen.has(a.id))
    bell.setAttribute('aria-label', unread.length ? 'お知らせ（未読あり）' : 'お知らせ')
    bell.classList.toggle('unread', unread.length > 0)
    const lead = unread.find(a => a.important)
    banner.hidden = !lead
    if (lead) {
      $('newsTitle').textContent = lead.title
      $('newsSummary').textContent = lead.summary || ''
      $('newsDismiss').onclick = () => {
        seen.add(lead.id)
        syncNews()
        bell.focus({preventScroll:true})
      }
    }
    try { localStorage.setItem(key, JSON.stringify([...seen])) } catch { /* このページ内だけで保持 */ }
  }

  function openNews(first) {
    const list = $('newsList')
    list.replaceChildren()
    const ordered = first ? [first,...items.filter(a => a !== first)] : items
    for (const a of ordered) {
      const article = document.createElement('article')
      const add = (tag,text) => {
        const el = document.createElement(tag)
        el.textContent = text
        article.append(el)
      }
      if (!a.archive && !seen.has(a.id)) add('span','新着')
      add('small',[a.category || '更新履歴',a.id,a.date].filter(Boolean).join('　'))
      add(a.archive ? 'p' : 'h3',a.title)
      if (a.summary) add('p',a.summary)
      for (const detail of a.details || []) add('p',detail)
      list.append(article)
      seen.add(a.id)
    }
    dialog.showModal()
    list.scrollTop = 0
    syncNews()
  }
  bell.onclick = () => openNews()
  $('newsMore').onclick = () => openNews(items.find(a => a.important && !seen.has(a.id)))
  dialog.onclose = () => bell.focus({preventScroll:true})
  syncNews()
}
initAnnouncements()
