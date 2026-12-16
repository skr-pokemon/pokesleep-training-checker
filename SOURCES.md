# 参考資料と権利表記

2026年12月15日整理。リンクは計算の根拠や互換形式を確認するための資料です。全数値の独立検証は行っていません。

## 個体・料理・育成・イベント

「厳選・育成」の図鑑順は [nitoyon 氏の公開データ](https://github.com/nitoyon/pokesleep-tool/blob/main/src/data/pokemons.ts) の IngredientNames と PokemonTypes の順を参考にしています。きのみは対応タイプの順です。ゲーム内の並びとの一致は未確認です。

エナジー順の食材20種の基礎値は [PokemonRp.ts](https://github.com/nitoyon/pokesleep-tool/blob/main/src/util/PokemonRp.ts) と [Serebii.net の食材一覧](https://www.serebii.net/pokemonsleep/ingredients.shtml) を照合しました。きのみは既存の berryBase（Lv.1）を使用します。

ポケモンスリープ攻略・検証Wiki、Pokémon Sleep 公式ニュース、「個体値計算機 for ポケモンスリープ」の個体データ形式、RaenonX を参照先として記載しています。

- [料理](https://wikiwiki.jp/poke_sleep/料理/レシピの一覧)
- [ホリデー](https://www.pokemonsleep.net/news/343734363633303739343630373332393334/)
- [ミニ](https://www.pokemonsleep.net/news/343537333139333632323032363937373335/)
- [種族別推定値](https://wikiwiki.jp/poke_sleep/ポケモンの一覧/食材確率・スキル発動確率の推定値一覧)
- [かたまり換算](https://wikiwiki.jp/poke_sleep/リサーチランク/ゆめのかたまりの交換レート)
- [おてブ](https://wikiwiki.jp/poke_sleep/メインスキル/おてつだいブースト)
- [nitoyon 氏の公開形式](https://github.com/nitoyon/pokesleep-tool/blob/main/src/util/PokemonIv.ts)
- [ポケモンの一覧](https://wikiwiki.jp/poke_sleep/ポケモンの一覧)
- [育成/進化/進化区分](https://wikiwiki.jp/poke_sleep/育成/進化/進化区分)（進化に必要なアメ数の区分。2026年12月16日確認）
- [Game8 進化の方法と条件](https://game8.jp/pokemonsleep/542477)（進化先ごとの必要アメ数と進化可能レベルの一覧。2026年12月16日に全119エッジ照合）
- [育成/レベル](https://wikiwiki.jp/poke_sleep/育成/レベル)
- [育成/経験値タイプ](https://wikiwiki.jp/poke_sleep/育成/経験値タイプ)
- [メインスキル](https://wikiwiki.jp/poke_sleep/メインスキル)
- [どうぐ/サブスキルのたね](https://wikiwiki.jp/poke_sleep/どうぐ/サブスキルのたね)
- [RaenonX](https://pks.raenonx.cc/ja/stats/base-rates)

## 推定値と権利について

食材確率・スキル発動確率は、[RaenonXポケスリ攻略ツール（SP研究チーム）](https://pks.raenonx.cc/ja/stats/base-rates) の研究に基づく数値を掲載した[ポケモンスリープ攻略・検証Wikiの推定値一覧](https://wikiwiki.jp/poke_sleep/ポケモンの一覧/食材確率・スキル発動確率の推定値一覧) を参照しています。公式発表値ではありません。データ収集・検証に携わった皆様に感謝します。

[RaenonXの出典明記について](https://pks.raenonx.cc/ja/docs/view/site/credits) に従い、画面とREADMEにも出典を記載しています。第三者のデータについて包括的な再配布許諾を示すものではありません。

[Pokémon Sleep 公式サイト利用規約](https://www.pokemonsleep.net/rules/) ・ [WIKIWIKI 利用規約](https://wikiwiki.jp/pp/policies)

## 個体値計算機 for ポケモンスリープ（nitoyon 氏）

[ツール本体](https://nitoyon.github.io/pokesleep-tool/iv/index.ja.html) ・ [公開ソースコード（pokesleep-tool）](https://github.com/nitoyon/pokesleep-tool)

個体データの互換処理に関する参考実装のライセンスを以下に掲示します。アプリ全体や第三者のデータにこのライセンスを適用するものではありません。本プロジェクト独自部分の配布ライセンスは未設定です。

[原文](https://github.com/nitoyon/pokesleep-tool/blob/main/LICENSE.md)

MIT License

Copyright (c) 2023-2026 nitoyon

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

## フォームの識別

同名のハロウィン個体の表示には [nitoyon 氏の種族データの arrival](https://github.com/nitoyon/pokesleep-tool/blob/59b08da54e29bcda9f877be31dc832a4618bdc1a/src/data/pokemon.json) の年と [フォーム番号](https://github.com/nitoyon/pokesleep-tool/blob/59b08da54e29bcda9f877be31dc832a4618bdc1a/src/util/PokemonIv.ts) を参照。登場年は識別表示専用で、評価の加点には使いません。

## ひらめきのたねと個別食材

- [Pokémon Sleep 公式のお知らせ](https://www.pokemonsleep.net/news/333832393732393736363935333435313533/)で、初期の解放枠が種族によって異なること、ひらめきのたねによる解放・変更の仕組みを確認。
- ミュウとダークライの候補、枠別個数、並びは nitoyon 氏「個体値計算機 for ポケモンスリープ」の [pokemon.json の mythIng](https://github.com/nitoyon/pokesleep-tool/blob/59b08da54e29bcda9f877be31dc832a4618bdc1a/src/data/pokemon.json) を日本語名に変換して special-food.js に収録。上記の MIT ライセンス表記を適用。
- [PokemonIv.ts の形式](https://github.com/nitoyon/pokesleep-tool/blob/59b08da54e29bcda9f877be31dc832a4618bdc1a/src/util/PokemonIv.ts#L1035-L1050)に合わせ、各枠を 0（未解放・不明）から 8 までの値として保存。食材の期待値では対象レベルまでの入力済みの枠を均等に扱う。たね使用時の抽選確率は推定しない。
