# 公開と更新の手順

## GitHub Pagesの有効化

リポジトリの公開とWebサイトの配信は別々に管理します。サイト配信の承認後にのみ、Settings → Pages → Deploy from a branch → main → /(root) → Save を選択します。Actions の完了後に表示された URL を確認します。

[GitHub Pages 公式手順](https://docs.github.com/ja/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

## 変更ごとに

- mainから作業ブランチを作る。index.html の db は種族、xp・sh は育成費用、recipes は料理、rates は確率等、fams はアメの系統。仕様変更時は参照日・根拠と版番号を更新する。保存形式変更時は既存の保存内容を読み込めるか確認する。
- Node.js 20以上で `node check.cjs` を実行。簡易DOMで初期状態、図鑑の一括評価、登録、復元、削除を検査する。数値の正解や実際の描画は別に確認する。
- PCとスマホ幅で空の初回画面、手動登録と編集、TXT再読込、CSV・TSV、在庫、編成、削除のキャンセルと確定、再読込を仮データで確認する。
- git diff と git diff --cached を確認し、レビュー後にmainへマージする。公開後はmainの更新が配信対象になる。配信後に再確認し、不具合は該当の変更をRevertして再配信する。個人情報の混入はRevertだけでは履歴に残るため、直ちに公開を停止し履歴と配布先も確認する。
