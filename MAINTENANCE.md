# 公開と更新の手順

## GitHub Pagesの有効化

リポジトリの公開とWebサイトの配信は別々に管理します。サイト配信の承認後にのみ、Settings → Pages → Deploy from a branch → main → /(root) → Save を選択します。Actions の完了後に表示された URL を確認します。

[GitHub Pages 公式手順](https://docs.github.com/ja/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

## 変更ごとに

- mainから作業ブランチを作る。下表の対象ファイルを更新する。仕様変更時は参照日・根拠と版番号を更新する。保存形式変更時は既存の保存内容を読み込めるか確認する。
- Node.js 20以上で `node check.cjs` を実行。簡易DOMで初期状態、図鑑の一括評価、登録、復元、削除を検査する。基準版 2e5f4e2 の257件を通常・ワカクサEX・シアンEXで比較し、採点・時間補正・育成費用の差を検出する。意図した変更でも、差の根拠を確認してから期待値を更新する。ゲーム内の数値の正しさは別途検証する。
- PCとスマホ幅で空の初回画面、手動登録と編集、TXT再読込、CSV・TSV、在庫、編成、削除のキャンセルと確定、再読込を仮データで確認する。
- git diff と git diff --cached を確認し、レビュー後にmainへマージする。公開後はmainの更新が配信対象になる。配信後に再確認し、不具合は該当の変更をRevertして再配信する。個人情報の混入はRevertだけでは履歴に残るため、直ちに公開を停止し履歴と配布先も確認する。

## ファイル構成

|ファイル|役割|
|---|---|
|index.html / style.css|画面構造とレスポンシブ表示|
|species.js|種族・進化系統・フォーム・性格・サブスキル|
|rates.js|非公式の確率推定値と食材個数など。出典は SOURCES.md を参照|
|game-data.js / recipes.js|育成費用、きのみ、ブースト、料理|
|scoring.js|個体の復号・素質、育成費用計算、日産、編成、独自の優先度評価|
|import.js|TXT・CSV・TSV の変換、同名候補の判定|
|box-record.js|本体とスクショ登録で共有する保存先と個体情報の読み取り|
|app.js|入力設定、表示、編成操作、保存・移行|
|check.cjs / check_ui.py|Node.js 回帰テストと任意の Chromium 操作試験|

ローカルでも開けるよう、通常の script タグでデータ、計算、変換、画面の順に読み込む。ファイル追加時は .gitignore の許可リストも更新する。実行時に外部サービスやビルドは不要。

ブラウザ操作試験は Python 3、Playwright、Chromium を用意した開発環境で `python3 check_ui.py` を実行する。一時的なローカル配信と空のブラウザプロファイルを使い、390px と 1440px の両方で操作する。実機試験は別途行う。
