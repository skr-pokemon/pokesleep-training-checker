# GitHub Actionsで既存テストを自動実行する（導入記録）

## 依頼の範囲

v0.9.1（ea2f05b）の既存テスト5本を、PRで再現可能にした。PR #21で導入し、2026-12-16に両ジョブの成功を確認した。最初に [AGENTS.md](AGENTS.md) と [保守手順](MAINTENANCE.md) を読み、最新mainの差分と既存ワークフローを確認する。引き継ぎPRが未マージの場合は、その資料を参照し、競合しそうな .gitignore を調整する。

作業ブランチ例は ci/regression-tests。追加候補は .github/workflows/tests.yml と .gitignore の許可行。親の !/.github/、!/.github/workflows/ とファイルの !/.github/workflows/tests.yml が有効か git check-ignore と git ls-files で確認する。アプリ、配信設定、保護ルールの変更、必須チェック化は対象外。

## 再現手順と確認済みの基準

リポジトリ直下で実行。今回のローカル環境は Node.js 24.22.3、Python 3.12.14、Playwright 1.62.0、システムの Chromium 156、Noto Sans CJK JP。5本を個別に実行し、すべて終了コード0。以下はローカルの結果。GitHubホストランナーでも同じ5本の成功を確認した（PR #21、run 49754475347）。

| コマンド | 主な検査 |
|---|---|
| `node check.cjs` | 257種・フォーム、在庫148項目、採点と保存の回帰 |
| `python3 check_ui.py` | 390・1440px、個体登録、編集、削除、表示、アメ在庫 |
| `python3 check_parameters.py` | 設定・旧データ、初期化、コピー、JSON復元、D&D |
| `python3 check_candy.py` | 合成したバッグ画像24パターン |
| `python3 status-reader/check.py` | 合成個体画像、候補推定、修正、直接登録・取消 |

- Nodeは追加パッケージ不要。ブラウザ試験はPython版Playwrightを使用。実画像、非公開ファイル、APIキー、事前の本番起動は不要。
- UbuntuランナーでPython 3.12とNode 24を指定する案。利用可能なPlaywrightの版を確認して固定し、同じPythonで `python3 -m playwright install --with-deps chromium` を実行。fonts-noto-cjk を導入し `fc-match "Noto Sans CJK JP"` で日本語フォントを確認する。
- 4本とも which("chromium") を executable_path に渡す。PATHに実行不能なsnap用ラッパー等があると同梱ブラウザより優先される。起動失敗時は解決先と実行可否を調べる。必要ならCIだけPlaywrightの同梱版を選び、既存のローカル実行を維持する。
- ブラウザ試験はまず順番に実行する。テストごとに独立したステップとし、各終了コードをそのまま判定する。日本語OCRやクリップボードが失敗したらブラウザ・フォント・権限を確認する。採点差分や時間切れを期待値変更や無条件リトライで隠さない。

## ワークフローの方針

- main向け pull_request と mainへの push で実行。必要なら workflow_dispatch を追加。必須化を想定しパスによる実行除外を避ける。安定したジョブ名の案は regression-node と regression-browser。各ジョブに時間上限を設ける。
- permissions は contents: read。checkout の persist-credentials は false。外部Actionの出典を確認してコミットSHAで固定する。pull_request_target、秘密情報、公開処理、個体情報のログや画像のアップロードは不要。
- Pagesの自動配信は独立している。push後の失敗では配信を止められない。PRで成功したチェック名を記録し、必須化は所有者に別途提案する。

## 完了条件

- [x] 作業PRで全5本の実行、所要時間、チェック名、結果URLを提示する。
- [x] 作業ブランチ上で意図的な失敗が赤になることを確かめ、検証用変更を戻した最終コミットですべて成功させる。失敗のままマージしない。
- [x] Pagesの配信経路と既存のテスト期待値を変更していない。認識辞書へのNoto Sans CJK JP追加のみ、所有者の承認を得て行った。
- [x] MAINTENANCE.md に確定した環境・実行方法を反映し、本資料の未導入表記を更新する。問題があれば最小の再現手順をPRに残す。

## 導入時の問題と対処

- 合成画像のレベル数字が汎用 `sans-serif` 指定で、環境により「61」が「60」や「63」と読まれた。数字をNoto Sans CJK JPで明示し、「1」は四角形ではなく実字形で描くようにした。
- ニックネーム「アーボ」が「アーポ」と読まれたため、認識辞書にNoto Sans CJK JPの字形を追加した。
- CIではPlaywright同梱Chromiumを使い、汎用フォント名の解決先もNoto Sans CJK JPにそろえた。
- 読み取り完了待ちが不十分で、結果を見る前に判定していた。完了を待つようにし、登録確認の前には画面を再読み込みする。
- 失敗時の詳細は、注釈（annotation）に出力して確認できるようにした。
