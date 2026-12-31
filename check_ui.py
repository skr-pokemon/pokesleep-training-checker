"""390px・1440pxでフォーム選択、編集、削除、保存先移行を検査。"""

from functools import partial
import os
import json
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from shutil import which
from threading import Thread
from urllib.parse import urljoin
from playwright.sync_api import sync_playwright

def open_calculation(p, key):
    section = p.locator(f'#info details[data-section="{key}"]')
    if not section.evaluate("el => el.open"):
        section.locator(":scope > summary").click()


def check_detail_sections(p):
    # #77：個体を切り替えても開閉を維持し、バックアップや個体の手動指定とは分離する。
    rows = ["ポケモン,レベル,スキルレベル,せいかく,食材1,食材2,食材3",
            "バクフーン,30,3,てれや,あったかジンジャー,げきからハーブ,ピュアなオイル",
            "フシギバナ,70,1,てれや,あまいミツ,あんみんトマト,ほっこりポテト"]
    p.evaluate("localStorage.clear()")
    p.reload()
    p.set_viewport_size(dict(width=375, height=667))
    p.evaluate("csv => { readBox(csv, 'TEST', 'csv'); persist5() }", "\n".join(rows))
    sections = p.locator('#info .calculation')
    for i in (0, 1):
        p.locator(f'#list tr[data-i="{i}"] button').click()
        assert p.is_visible(".profile") and p.is_visible(".reason") and p.is_visible(".overallRank")
        assert p.evaluate("""detail.scrollTop === 0 && detail.scrollWidth <= detail.clientWidth &&
            document.querySelector('.nextAction').getBoundingClientRect().bottom <= detail.getBoundingClientRect().bottom""")
        p.get_by_text("詳しい計算を見る", exact=True).click()
        assert sections.count() == 4
        if i == 0:
            assert not p.locator('#info .calculation[open]').count()
            before = p.evaluate("exportBackup(new Date(0))")
            for key in ("scores", "team", "daily", "costs"):
                open_calculation(p, key)
            p.wait_for_function("openSections.size === 4")
            assert p.evaluate("exportBackup(new Date(0))") == before
            assert p.evaluate("detail.scrollWidth <= detail.clientWidth")
        else:
            assert p.locator('#info .calculation[open]').count() == 4
            p.click('[data-section=team] > summary')
            p.wait_for_function("!openSections.has('team')")
        p.click("#x")
    p.reload()
    p.evaluate("show(0,true)")
    assert sections.evaluate_all("els => els.map(e=>e.open)") == [True, False, True, True]
    p.click("#editBtn")
    p.fill("#mNick", "架空")
    p.fill("#mLimit", "59")
    p.select_option("#mRb", index=2)
    p.check("#mPick")
    p.click("#mSubmit")
    p.evaluate("show(0)")
    p.click("#copyBtn")
    assert p.is_visible("#manual") and p.input_value("#mNick") == "架空のコピー"
    assert not p.is_checked("#mPick")
    assert p.evaluate("""() => {
        const [orig,,copy] = all
        return !!orig.pick && !copy.pick && copy.levelLimit === 59 &&
            copy.source.split('@')[0] === orig.source.split('@')[0]
    }""")
    assert p.locator("#manual > :last-child").get_attribute("id") == "deleteBtn"
    p.fill("#mNick", "未保存")
    messages = []
    def confirm_delete(dialog):
        messages.append(dialog.message)
        dialog.accept()
    p.once("dialog", confirm_delete)
    p.click("#deleteBtn")
    assert "架空のコピー" in messages[0] and "バクフーン" in messages[0] and "未保存" not in messages[0]
    p.reload()
    assert p.evaluate("all.length === 2 && all[0].nick === '架空' && !!all[0].pick")
    p.evaluate("localStorage.setItem(detailStorageKey, JSON.stringify(['scores','unknown']))")
    p.reload()
    p.evaluate("show(0,true)")
    assert not p.locator('#info .calculation[open]').count()


def check_first_ingredient_warning(p):
    # 第1食材は同じでも、評価上の主食材は構成によって変わる。
    cases = [(29, "ABA"), (30, "ABB"), (59, "ABC"), (60, "ABA"),
             (29, "AAA"), (30, "AAB"), (59, "AAC")]
    foods = dict(A="ワカクサコーン", B="マメミート", C="とくせんエッグ")
    rows = ["ポケモン,レベル,スキルレベル,せいかく,食材1,食材2,食材3"]
    for level, pattern in cases:
        rows.append(f"キテルグマ,{level},1,てれや," + ",".join(foods[k] for k in pattern))
    rows.append("ポッチャマ,29,1,てれや,とくせんエッグ,ふといながねぎ,あまいミツ")
    p.evaluate("csv => readBox(csv, 'TEST', 'csv')", "\n".join(rows))
    assert p.evaluate("all.length") == len(rows) - 1
    for i in range(len(rows) - 1):
        p.locator(f'#list tr[data-i="{i}"] button').click()
        warning = p.locator("#info .supplyPanel .foodWarning")
        if i < 3:
            assert warning.is_visible()
            text = warning.inner_text()
            assert "ワカクサコーンの量はLv.29の約半分" in text
            assert ("Lv.30で" if i == 0 else "現在、") in text
            assert ("回復します" if i == 0 else "3分の1") in text
            assert warning.evaluate("el => el.scrollWidth <= el.clientWidth")
        else:
            assert warning.count() == 0
        p.keyboard.press("Escape")


def check_skill_coverage(p, w):
    # #53：未対応・部分評価の明示。ミュウツー（効果未計上・一覧タグあり）、
    # ミミッキュ（部分評価・一覧タグあり）、フシギバナ（対応・注記なし）、
    # ラッタ（効果未計上だが一覧タグなし）の架空データで確認する。
    rows = ["ポケモン,レベル,スキルレベル,せいかく,食材1,食材2,食材3",
            "ミュウツー,30,1,てれや,ワカクサ大豆,ワカクサコーン,ほっこりポテト",
            "ミミッキュ,30,1,てれや,とくせんリンゴ,めざましコーヒー,あじわいキノコ",
            "フシギバナ,30,1,てれや,あまいミツ,あんみんトマト,ほっこりポテト",
            "ラッタ,30,1,てれや,とくせんリンゴ,ワカクサ大豆,マメミート"]
    p.evaluate("csv => readBox(csv, 'TEST', 'csv')", "\n".join(rows))
    assert p.evaluate("all.length") == 4
    tags = p.evaluate("""all.map(x => {
        const tr = document.querySelector('#list tr[data-i="' + x.i + '"]')
        return [...tr.querySelectorAll('.skillTag')].filter(el => el.offsetParent !== null).map(el => el.textContent)
    })""")
    assert tags == [["効果未計上"], ["部分評価"], [], []], tags
    assert p.evaluate("document.documentElement.scrollWidth") <= w
    notes = ["効果未計上", "部分評価", None, "効果未計上"]
    for i, label in enumerate(notes):
        p.locator(f'#list tr[data-i="{i}"] button').click()
        note = p.locator("#info .skillNote")
        if label is None:
            assert note.count() == 0
        else:
            assert note.is_visible() and label in note.inner_text()
        p.get_by_text("詳しい計算を見る", exact=True).click()
        note = p.locator("#info .skillNote")
        if label is None:
            assert note.count() == 0
        else:
            assert note.is_visible() and label in note.inner_text()
            if i == 0:
                assert "単体評価は目安です" in note.inner_text()
            if i == 1:
                assert "大成功の上振れは含めていません" in note.inner_text()
        assert p.evaluate("document.documentElement.scrollWidth") <= w
        p.click("#x")


def check_score_guide(p, w):
    # #92：全体順位・理由チップ・重み小表示・点数解釈ガイド。
    # Lv.70（育成目標達成）とLv.30の架空データで確認する。
    rows = ["ポケモン,レベル,スキルレベル,せいかく,食材1,食材2,食材3",
            "フシギバナ,70,1,てれや,あまいミツ,あんみんトマト,ほっこりポテト",
            "ミュウツー,30,1,てれや,ワカクサ大豆,ワカクサコーン,ほっこりポテト"]
    p.evaluate("csv => readBox(csv, 'TEST', 'csv')", "\n".join(rows))
    assert p.evaluate("all.length") == 2
    assert p.inner_text("#weightNote") == "総合は短期30%・長期70%"
    # 重みを変えると小表示も追随する（#95 で重みが人ごとに変わる前提）。
    p.evaluate("$('quickW').value = '50'; refresh()")
    assert p.inner_text("#weightNote") == "総合は短期50%・長期50%"
    p.evaluate("$('quickW').value = '30'; refresh()")
    assert p.inner_text("#weightNote") == "総合は短期30%・長期70%"
    assert p.evaluate("document.documentElement.scrollWidth") <= w
    for i in range(2):
        p.locator(f'#list tr[data-i="{i}"] button').click()
        rank = p.locator("#info .overallRank")
        assert rank.is_visible() and "位" in rank.inner_text()
        assert "／2匹中" in rank.inner_text()
        assert "短期30%・長期70%" in rank.inner_text()
        chips = p.locator("#info .reasonChip")
        assert 1 <= chips.count() <= 3
        assert all(chips.nth(j).is_visible() for j in range(chips.count()))
        if i == 0:
            chip_text = p.inner_text("#info .reasonChips")
            assert "育成目標達成" in chip_text
            # 目標達成時に資源不足は出さず、強弱表現も重ねない。
            assert "資源不足" not in chip_text
            assert not ("役割が手薄" in chip_text and "役割はやや手薄" in chip_text)
            assert not ("同じ役割が充足" in chip_text and "同じ役割がやや充足" in chip_text)
        # 詳しい計算でも上部に順位と理由が出る。
        p.get_by_text("詳しい計算を見る", exact=True).click()
        assert p.locator("#info .overallRank").is_visible()
        assert 1 <= p.locator("#info .reasonChip").count() <= 3
        assert p.evaluate("document.documentElement.scrollWidth") <= w
        p.click("#x")
    guide = p.evaluate("""() => {
        const d = [...document.querySelectorAll('details')]
            .find(el => el.querySelector('summary')?.textContent.includes('点数の見方'))
        d.open = true
        return d.textContent
    }""")
    assert "相対評価" in guide and "一律の基準はなく" in guide
    assert "順位どおりに育てる必要はなく" in guide
    assert p.evaluate("document.documentElement.scrollWidth") <= w

def check_external_tools(p, w):
    # #78：個体詳細末尾の「他のツールでも見てみる」（直上の「詳しい計算を見る」と意味を分ける見出し）。初期は閉、開くと文言と3リンク。
    # #117：Wikiリンクは表示中個体の種族ページへ直リンクし、URLに含まれるのは種族名だけであることを確認する。
    rows = ["ポケモン,レベル,スキルレベル,せいかく,食材1,食材2,食材3",
            "フシギバナ,30,1,てれや,あまいミツ,あんみんトマト,ほっこりポテト"]
    p.evaluate("csv => readBox(csv, 'TEST', 'csv')", "\n".join(rows))
    assert p.evaluate("all.length") == 1
    p.locator('#list tr[data-i="0"] button').click()
    section = p.locator("#info .externalTools")
    assert section.count() == 1
    assert section.locator("summary").inner_text() == "他のツールでも見てみる"
    assert not section.evaluate("el => el.open")
    assert not section.locator("a").first.is_visible()
    section.locator("summary").click()
    assert section.evaluate("el => el.open")
    text = section.inner_text()
    assert "提携しているものではなく" in text
    assert "結果が一致しないことがあります" in text
    assert "Wikiへのリンクには種族名だけが含まれ" in text
    assert "ニックネーム・育成情報・ボックス・在庫は含まれません" in text
    assert "おすすめ" not in text
    links = section.evaluate("""el => [...el.querySelectorAll('a')].map(a =>
        ({href: a.href, target: a.target, rel: a.rel, text: a.textContent}))""")
    assert [link["href"] for link in links] == [
        "https://wikiwiki.jp/poke_sleep/%E3%83%95%E3%82%B7%E3%82%AE%E3%83%90%E3%83%8A",
        "https://nitoyon.github.io/pokesleep-tool/iv/index.ja.html",
        "https://pks.raenonx.cc/ja",
    ], links
    assert all(link["target"] == "_blank" and "noopener" in link["rel"] for link in links)
    assert [link["text"] for link in links] == [
        "ポケモンスリープ攻略・検証 Wiki（この種族のページ）↗",
        "個体値計算機 for ポケモンスリープ（nitoyon）（トップページ）↗",
        "RaenonXポケスリ攻略ツール（トップページ）↗",
    ], links
    fallback = p.evaluate("""() => {
        const box = document.createElement('div')
        box.innerHTML = externalTools({orig: '存在しないポケモン'})
        const a = box.querySelector('a')
        return {href: a.href, text: a.textContent}
    }""")
    assert fallback == {"href": "https://wikiwiki.jp/poke_sleep/",
                        "text": "ポケモンスリープ攻略・検証 Wiki（トップページ）↗"}, fallback
    assert "条件を変えた期待値を確認する" in text
    assert "チーム分析や生産性比較、パーセンタイルで確認する（一部有料機能あり）" in text
    assert "表示中のポケモンの種族ページで仕様や検証情報を確認する" in text
    # #117：全種族分の生成URLが通常規則・例外表・基本ページ化のいずれかに収まり、
    # 未知の種族名はWikiトップへフォールバックすることを、外部アクセスなしで確認する。
    wiki = p.evaluate("""() => {
        const names = [...new Set(Object.values(db).map(row => row[0]))]
        const urls = Object.fromEntries(names.map(name => [name, wikiSpeciesUrl(name)]))
        return {names, urls, unknown: wikiSpeciesUrl('存在しないポケモン'), empty: wikiSpeciesUrl('')}
    }""")
    exceptions = {
        "ロコン(アローラ)": "ロコン(アローラのすがた)",
        "キュウコン(アローラ)": "キュウコン(アローラのすがた)",
        "ウパー(パルデア)": "ウパー(パルデアのすがた)",
        "ガーディ(ヒスイ)": "ガーディ(ヒスイのすがた)",
        "ウインディ(ヒスイ)": "ウインディ(ヒスイのすがた)",
        "ストリンダー(ハイ)": "ストリンダー(ハイなすがた)",
        "ストリンダー(ロー)": "ストリンダー(ローなすがた)",
    }
    from urllib.parse import quote
    for name in wiki["names"]:
        if name in exceptions:
            page = exceptions[name]
        elif name.startswith(("バケッチャ(", "パンプジン(")):
            page = name.split("(", 1)[0]
        else:
            page = name
        expected = "https://wikiwiki.jp/poke_sleep/" + quote(page, safe="")
        assert wiki["urls"][name] == expected, (name, wiki["urls"][name], expected)
    assert wiki["unknown"] == "https://wikiwiki.jp/poke_sleep/"
    assert wiki["empty"] == "https://wikiwiki.jp/poke_sleep/"
    assert p.evaluate("document.documentElement.scrollWidth") <= w
    p.click("#x")


def check_role_ranks(p, w):
    # #121：担当内の並びや絞り込みにかかわらず、同点を含めて個体詳細と同じ全体順位。
    rows = ["ポケモン,レベル,スキルレベル,せいかく,食材1,食材2,食材3",
            "フシギバナ,70,1,てれや,あまいミツ,あんみんトマト,ほっこりポテト",
            "バクフーン,70,1,てれや,あったかジンジャー,げきからハーブ,ピュアなオイル",
            "ミュウツー,30,1,てれや,ワカクサ大豆,ワカクサコーン,ほっこりポテト"]
    p.evaluate("csv => readBox(csv, 'TEST', 'csv')", "\n".join(rows))
    p.evaluate("$('shards').value = ''; refresh()")
    p.click("#rolesTab")
    for tab in ("roleFood", "roleBerry"):
        p.click("#" + tab)
        label = p.locator("#roleList .roleRank").first
        assert label.is_visible() and label.inner_text() == "総合2位／3匹中"
        p.check("#roleAll")
        p.click("#filterToggle")
        p.check("#filterMenu input[value=trained]")
        p.keyboard.press("Escape")
        assert label.inner_text() == "総合2位／3匹中"
        assert p.evaluate("document.documentElement.scrollWidth") <= w
        label.click()
        assert "総合順位 2位／3匹中" in p.inner_text("#info .overallRank")
        p.click("#x")
        p.click("#filterToggle")
        p.click("#filterClear")
        p.keyboard.press("Escape")
        p.uncheck("#roleAll")
    p.click("#roleFood")
    p.click("#boxTab")


def check_compact_levels(p, w):
    # #159 同じ一覧で桁数・ニックネーム・進化設定が異なってもLvと得意の位置を揃える。
    names = ["", "ミルキー", "あいうえおか", "ABCDEFGHIJKL", "W" * 12, "あいうABCDEF", "W" * 40]
    rows = ["ポケモン,レベル,スキルレベル,せいかく,食材1,食材2,食材3,ニックネーム"]
    for i, nick in enumerate(names):
        species = "フシギダネ" if i in (2, 3, 5) else "フシギバナ"
        rows.append(f"{species},{9 if i % 2 == 0 else 60},1,てれや,あまいミツ,あんみんトマト,ほっこりポテト,{nick}")
    rows.append("ミュウツー,60,1,てれや,ワカクサ大豆,ワカクサコーン,ほっこりポテト,")
    p.evaluate("""csv => {
        $('evo').checked = true
        $('allColumns').checked = false
        // CSVでは0行目がヘッダー。3行目に上限、4行目に進化なしを指定。
        readBox(csv, 'TEST', 'csv', false, [], [false,false,false,false,true], null, [null,null,null,29])
    }""", "\n".join(rows))
    assert p.evaluate("all.map(x => x.nick)") == names + [""]
    for width in (320, 375, 390):
        p.set_viewport_size(dict(width=width, height=900))
        for sort in ("lv", "short", "name"):
            p.select_option("#sort", sort)
            layout = p.locator("#list .colMon").evaluate_all("""cells => cells.map(cell => {
                const rect = s => cell.querySelector(s).getBoundingClientRect()
                const lv = rect('.subLevel'), spec = rect('.subSpec')
                return [lv.left, spec.left, Math.abs(lv.top - spec.top),
                        cell.scrollWidth <= cell.clientWidth, rect('button').height]
            })""")
            assert len({tuple(row[:2]) for row in layout}) == 1, (width, sort, layout)
            assert all(row[2] <= 2 and row[3] for row in layout), (width, sort, layout)
            assert p.evaluate("document.documentElement.scrollWidth") <= width
            if sort == "lv":
                # ゲーム内の長さの名前は総合順で1行、既存の40文字名は折り返す。
                assert sum(row[4] >= 30 for row in layout) == 1, layout
                assert p.locator('#list tr[data-i="6"] button').inner_text() == names[6]
                text = p.inner_text("#list")
                for label in ("フシギダネ → フシギバナ", "進化なし", "上限Lv.29", "目標達成", "効果未計上"):
                    assert label in text, (label, text)
    p.set_viewport_size(dict(width=1440, height=900))
    assert not p.locator("#list .subStats").first.is_visible()
    for col in ("colLevel", "colSpecies", "colSpec"):
        assert p.locator("#list ." + col).first.is_visible()
    p.set_viewport_size(dict(width=w, height=900))


def check_goal_display(p, w):
    # #54：目標到達タグ・優先候補除外・概要と詳しい計算の整合。
    rows = ["ポケモン,レベル,スキルレベル,せいかく,食材1,食材2,食材3",
            "プクリン,50,5,てれや,あまいミツ,ピュアなオイル,リラックスカカオ",
            "プクリン,32,5,てれや,あまいミツ,ピュアなオイル,リラックスカカオ",
            "キテルグマ,60,1,てれや,ワカクサコーン,マメミート,とくせんエッグ",
            "フシギバナ,70,1,てれや,あまいミツ,あんみんトマト,ほっこりポテト",
            "ミュウツー,30,1,てれや,ワカクサ大豆,ワカクサコーン,ほっこりポテト"]
    p.evaluate("csv => readBox(csv, 'TEST', 'csv')", "\n".join(rows))
    p.evaluate("$('shards').value = ''; refresh()")
    assert p.evaluate("all.map(x => trainingState(x))") == ["goalDone"] * 4 + ["training"]
    tags = p.evaluate("""all.map(x => {
        const tr = document.querySelector('#list tr[data-i="' + x.i + '"]')
        return [...tr.querySelectorAll('.goalTag')].filter(el => el.offsetParent !== null).map(el => el.textContent)
    })""")
    assert tags == [["目標達成"]] * 4 + [[]], tags
    assert p.evaluate("document.documentElement.scrollWidth") <= w
    # 総合の優先候補は育成途中の個体だけから選ぶ。
    cards = p.evaluate("document.querySelector('#cards').textContent")
    assert "総合 優先候補ミュウツー" in cards, cards
    # 全員が目標到達なら対象なしと補足する（点数が残る個体でも候補にしない）。
    p.evaluate("csv => readBox(csv, 'TEST', 'csv')", "\n".join(rows[:3]))
    p.evaluate("$('shards').value = ''; refresh()")
    cards = p.evaluate("document.querySelector('#cards').textContent")
    assert "総合 優先候補対象なし目標・上限到達済みのみ" in cards, cards
    # 到達済みと育成途中の0点個体が混在する場合は、到達済みのみと誤表示しない。
    p.evaluate("csv => readBox(csv, 'TEST', 'csv')", "\n".join(rows))
    p.evaluate("$('shards').value = '0'; $('quickW').value = '100'; refresh()")
    assert p.evaluate("all.map(x => trainingState(x))") == ["goalDone"] * 4 + ["training"]
    assert p.evaluate("all[4].lv") == 0
    cards = p.evaluate("document.querySelector('#cards').textContent")
    assert "総合 優先候補対象なし" in cards, cards
    assert "目標・上限到達済みのみ" not in cards, cards
    p.evaluate("csv => readBox(csv, 'TEST', 'csv')", "\n".join(rows[:3]))
    p.evaluate("$('shards').value = ''; $('quickW').value = '30'; refresh()")
    # 概要・詳しい計算：維持表示、説明文、参考表示、コスト表の区別。
    p.locator('#list tr[data-i="0"] button').click()
    info = p.inner_text("#info")
    assert "長期目標に到達済みのため、配分案の対象外です" in info
    assert "現在のレベルを維持（長期目標達成済み）" in info
    assert "長期目標Lv.50に到達済みです" in info
    assert "たね投資とは別軸です" in info
    assert "今の予算ではレベルを上げられない" not in info
    assert "資源不足で今は上げられない" not in info
    p.get_by_text("詳しい計算を見る", exact=True).click()
    open_calculation(p, "costs")
    info = p.inner_text("#info")
    assert "長期 Lv.50　維持（達成済み）" in info
    assert "参考：効率最高 Lv.63（長期目標を超えるため通常の配分対象外）" in info
    assert "短期点には長期目標を超える育成の効率も含みます" in info
    assert "長期目標到達済みのため、予算内推奨は現在のレベルを維持です" in info
    assert p.locator("#info .costTable tr.goalOver").count() > 0
    assert "目標超過（参考）" in info
    assert p.evaluate("document.documentElement.scrollWidth") <= w
    p.click("#x")
    # 配分案と点数ガイドの説明。
    allocation = p.evaluate("document.querySelector('#allocation').textContent")
    assert "長期目標に到達済みの個体、指定上限到達の個体、総合0点の個体、アメ在庫が不明な個体は配分対象外です" in allocation
    guide = p.evaluate("""() => {
        const d = [...document.querySelectorAll('details')]
            .find(el => el.querySelector('summary')?.textContent.includes('点数の見方'))
        return d.textContent
    }""")
    assert "その点数は維持・参考評価であり、配分案では対象外です" in guide


def check_ui_consistency(p, w):
    # #113：閉じる操作は×＋aria-label「閉じる」・44px、追加と絞り込み適用は緑、
    # 外部リンクは全件↗＋新規タブ、折りたたみ見出しは44px以上。
    closes = p.evaluate("""() => [...document.querySelectorAll('.dialogClose')].map(b =>
        ({text: b.textContent.trim(), label: b.getAttribute('aria-label'),
          dialog: b.closest('dialog')?.id}))""")
    assert len(closes) == 9, closes
    assert all(c["text"] == "×" and c["label"] == "閉じる" for c in closes), closes
    for c in closes:
        p.evaluate("id => document.getElementById(id).showModal()", c["dialog"])
        box = p.locator(f"#{c['dialog']} .dialogClose").bounding_box()
        assert box["width"] >= 44 and box["height"] >= 44, (c, box)
        if c["dialog"] == "detail":
            # ×は編集・複製から離れて右端にある。
            assert not p.locator("#detail #deleteBtn").count()
            copy_box = p.locator("#copyBtn").bounding_box()
            assert box["x"] > copy_box["x"] + copy_box["width"], (box, copy_box)
        p.evaluate("id => document.getElementById(id).close()", c["dialog"])
    # 「戻る」「キャンセル」は意味が違うため例外として残す。
    assert p.inner_text("#picker .dialogBack") == "戻る"
    green = "rgb(22, 118, 100)"
    assert p.evaluate("getComputedStyle(document.getElementById('addMon')).backgroundColor") == green
    p.click("#openFilter")
    assert p.evaluate("getComputedStyle(document.getElementById('filterApply')).backgroundColor") == green
    p.keyboard.press("Escape")
    links = p.evaluate("""() => [...document.querySelectorAll('a[href^="https://"]')].map(a =>
        ({href: a.href, target: a.target, rel: a.rel, text: a.textContent.trim()}))""")
    assert links and all(link["target"] == "_blank" and "noopener" in link["rel"]
                         and "↗" in link["text"] for link in links), links
    heights = p.evaluate("""() => [...document.querySelectorAll('summary')]
        .filter(el => el.offsetParent !== null).map(el => el.getBoundingClientRect().height)""")
    assert heights and min(heights) >= 44, heights
    assert p.evaluate("document.documentElement.scrollWidth") <= w


def open_header_item(p, text):
    # スマホ幅ではヘッダーの導線がメニュー内にあるため、先に開く。
    if p.is_visible("#headerMenuToggle") and not p.is_visible("#headerMenu"):
        p.click("#headerMenuToggle")
    p.locator("#headerMenu").get_by_text(text, exact=True).click()


def check_about(p, w):
    # #79 初回案内は空ボックス内だけ。開閉や出典の展開で保存状態を変えない。
    assert "非公式のファンツールです。データはこの端末のブラウザ内にだけ保存されます" in p.inner_text("#emptyBox")
    assert not p.is_visible("#about")
    saved = p.evaluate("JSON.stringify(localStorage)")
    open_header_item(p, "このツールについて")
    assert p.is_visible("#about")
    assert "制作者：即ラ（アイコンも自作）" in p.inner_text("#about")
    assert p.locator("#about .aboutContacts a").evaluate_all("links => links.map(a => a.href)") == [
        "https://misskey.io/channels/auvuoxz97dkp1heq",
        "https://github.com/skr-pokemon/pokesleep-training-checker/issues",
    ]
    assert not p.locator("#about details").evaluate("d => d.open")
    p.click("#about summary")
    assert "ソフトウェア・ライセンス" in p.inner_text("#about")
    assert p.locator("#about").evaluate("d => d.scrollWidth <= d.clientWidth && d.offsetWidth <= innerWidth")
    assert p.evaluate("document.documentElement.scrollWidth") <= w
    p.get_by_role("dialog", name="このツールについて").get_by_role("button", name="閉じる").click()
    assert not p.is_visible("#about")
    open_header_item(p, "このツールについて")
    assert p.locator("#about").evaluate("d => d.scrollTop === 0 && !d.querySelector('details').open")
    p.keyboard.press("Escape")
    assert not p.is_visible("#about")
    assert p.evaluate("JSON.stringify(localStorage)") == saved


def check_header_menu_share(p, w):
    # #72：スマホ幅はヘッダー1行（タイトル・ベル・メニュー）、導線はメニュー内。
    # 広い画面は従来の横並びで、共有ボタンも直接見える。
    assert p.is_visible("#newsBell")
    header = p.evaluate("""() => {
        const r = sel => document.querySelector(sel).getBoundingClientRect()
        const main = r('header main'), title = r('header h1'), bell = r('#newsBell')
        return {height: main.height, titleY: title.y, bellY: bell.y,
                scrollWidth: document.documentElement.scrollWidth}
    }""")
    assert header["scrollWidth"] <= w
    if w <= 720:
        assert header["height"] <= 70, header
        assert abs(header["titleY"] - header["bellY"]) <= 16, header
        assert p.is_visible("#headerMenuToggle")
        assert not p.is_visible("#headerMenu")
        assert p.get_attribute("#headerMenuToggle", "aria-expanded") == "false"
        p.click("#headerMenuToggle")
        assert p.is_visible("#headerMenu")
        assert p.get_attribute("#headerMenuToggle", "aria-expanded") == "true"
        for text in ("アメ在庫", "ボックス管理・読込", "設定", "共有"):
            assert p.locator("#headerMenu").get_by_text(text, exact=True).is_visible()
        # Escで閉じてメニューボタンへフォーカスが戻る。
        p.keyboard.press("Escape")
        assert not p.is_visible("#headerMenu")
        assert p.evaluate("document.activeElement.id") == "headerMenuToggle"
        # 外側クリックでも閉じる。
        p.click("#headerMenuToggle")
        assert p.is_visible("#headerMenu")
        p.click("header h1")
        assert not p.is_visible("#headerMenu")
        # メニューからアメ在庫が開き、メニューは閉じる。
        open_header_item(p, "アメ在庫")
        assert p.is_visible("#stock") and not p.is_visible("#headerMenu")
        p.keyboard.press("Escape")
        p.wait_for_function("!document.querySelector('#stock').open")
    else:
        assert not p.is_visible("#headerMenuToggle")
        for text in ("アメ在庫", "ボックス管理・読込", "設定", "共有"):
            assert p.locator("#headerMenu").get_by_text(text, exact=True).is_visible()
    # #87：共有はURLと定型文だけ。まずWeb Share API経路を差し替えて確認する。
    p.evaluate("""() => {
        window.__shared = null
        Object.defineProperty(navigator, 'share', {configurable: true,
            value: async data => { window.__shared = data }})
    }""")
    open_header_item(p, "共有")
    p.wait_for_function("window.__shared !== null")
    shared = p.evaluate("window.__shared")
    assert set(shared) == {"title", "text", "url"}, shared
    assert shared["url"].startswith("http://127.0.0.1:"), shared
    assert "ポッチャマ" not in shared["text"] + shared["url"]
    # 非対応環境ではクリップボードへコピーして完了表示を出す。
    p.evaluate("""() => {
        window.__copied = null
        Object.defineProperty(navigator, 'share', {configurable: true, value: undefined})
        Object.defineProperty(navigator, 'clipboard', {configurable: true,
            value: {writeText: async text => { window.__copied = text }}})
    }""")
    open_header_item(p, "共有")
    p.wait_for_function("window.__copied !== null")
    copied = p.evaluate("window.__copied")
    assert "http://127.0.0.1:" in copied and "ポッチャマ" not in copied, copied
    assert p.is_visible("#shareMsg")
    assert "コピーしました" in p.inner_text("#shareMsg")
    # 成功通知は背後の操作を妨げず、自動で消える（連続共有でタイマーは張り直す）。
    assert p.evaluate(
        "getComputedStyle(document.querySelector('#shareMsg')).pointerEvents"
    ) == "none"
    assert not p.is_visible("#shareMsgClose")
    if w <= 720:
        # メニューを閉じると通知も消え、再展開しても残らない。
        p.keyboard.press("Escape")
        assert not p.is_visible("#shareMsg")
        p.click("#headerMenuToggle")
        assert p.is_visible("#headerMenu") and not p.is_visible("#shareMsg")
    else:
        p.wait_for_timeout(1500)
        open_header_item(p, "共有")
        p.wait_for_timeout(1500)
        assert p.is_visible("#shareMsg")
        p.wait_for_function("document.querySelector('#shareMsg').hidden")
    # コピー失敗時はURLそのものを表示する。
    p.evaluate("""() => {
        Object.defineProperty(navigator, 'clipboard', {configurable: true,
            value: {writeText: async () => { throw new Error('denied') }}})
    }""")
    open_header_item(p, "共有")
    p.wait_for_function("document.querySelector('#shareMsg').textContent.includes('URL：')")
    assert "http://127.0.0.1:" in p.inner_text("#shareMsg")
    # 失敗表示は自動で消えず、×ボタンで閉じられる。
    p.wait_for_timeout(2800)
    assert p.is_visible("#shareMsg") and p.is_visible("#shareMsgClose")
    p.click("#shareMsgClose")
    assert not p.is_visible("#shareMsg")
    if w <= 720 and p.is_visible("#headerMenu"):
        p.keyboard.press("Escape")
    # 721〜820pxでも共有ボタンが折り返されず、横スクロールも出ない。
    if w > 720:
        for width in (721, 740, 768, 820):
            p.set_viewport_size(dict(width=width, height=900))
            layout = p.evaluate("""() => {
                const items = [...document.querySelectorAll(
                    '#headerMenu .headerMenuItem, #newsBell')]
                const ys = items.map(el => {
                    const r = el.getBoundingClientRect()
                    return r.y + r.height / 2
                })
                return {spread: Math.max(...ys) - Math.min(...ys),
                        scrollWidth: document.documentElement.scrollWidth,
                        toggle: getComputedStyle(
                            document.querySelector('#headerMenuToggle')).display}
            }""")
            assert layout["spread"] <= 2, (width, layout)
            assert layout["scrollWidth"] <= width, (width, layout)
            assert layout["toggle"] == "none", (width, layout)
        p.set_viewport_size(dict(width=w, height=900))


handler = partial(
    SimpleHTTPRequestHandler, directory=str(Path(__file__).resolve().parent)
)
with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server, sync_playwright() as pw:
    Thread(target=server.serve_forever, daemon=True).start()
    b = pw.chromium.launch_persistent_context("", executable_path=None if os.getenv("CI") else which("chromium"))
    for w in (390, 1440):
        p = b.new_page()
        p.set_viewport_size(dict(width=w, height=900))
        p.set_default_timeout(7000)
        errors = []
        p.on("pageerror", lambda e: errors.append(str(e)))
        url = f"http://127.0.0.1:{server.server_port}/"
        p.goto(url)
        if w == 390:
            session = p.context.new_cdp_session(p)
            manifest = session.send("Page.getAppManifest")
            assert not manifest["errors"], manifest["errors"]
            assert manifest["url"] == urljoin(url, "manifest.webmanifest")
            apple = p.locator('link[rel="apple-touch-icon"]').get_attribute("href")
            favicon = p.locator('link[rel="icon"]').get_attribute("href")
            icons = json.loads(manifest["data"])["icons"]
            assert any(icon.get("purpose") == "maskable" for icon in icons)
            images = [(apple, 180), (favicon, 1000)]
            images.extend((icon["src"], int(icon["sizes"].split("x")[0])) for icon in icons)
            for src, size in images:
                assert p.evaluate("""async ([src, size]) => {
                    const icon = new Image()
                    icon.src = src
                    await icon.decode()
                    return icon.naturalWidth === size && icon.naturalHeight === size
                }""", [src, size]), src
            issues = session.send("Page.getInstallabilityErrors")["installabilityErrors"]
            assert not issues, issues
            session.detach()
        assert p.evaluate("document.documentElement.scrollWidth") <= w
        # 初期状態は総合順・降順。
        assert p.input_value("#sort") == "lv" and p.inner_text("#sortDir") == "▼"
        assert p.input_value("#berryPreset") == "1"
        assert p.input_value("#berryNature") == "3"
        assert p.input_value("#berryDeadline") == "70"
        check_about(p, w)
        check_header_menu_share(p, w)
        # #72: 空ボックスでは追加・読み込みの案内を出し、導線が開く。
        assert p.is_visible("#emptyBox")
        p.click("#emptyBox button.primary")
        # #139: 広い画面は中央、スマホは全幅の下部シート。
        box = p.locator("#addMethod").bounding_box()
        height = p.viewport_size["height"]
        if w <= 720:
            assert box["x"] == 0 and box["width"] == w, box
            assert abs(box["y"] + box["height"] - height) <= 1, box
        else:
            assert box["width"] == 440, box
            assert abs(box["x"] + box["width"] / 2 - w / 2) <= 1, box
            assert abs(box["y"] + box["height"] / 2 - height / 2) <= 1, box
        p.click("#addMethod .dialogClose")
        assert p.is_hidden("#addMethod")
        p.get_by_text("保存済みデータを読み込む", exact=True).click()
        assert p.is_visible("#importer")
        p.keyboard.press("Escape")
        p.wait_for_function("!document.querySelector('#importer').open")
        # #72: 空ボックス案内へのドロップも同じ検証を通す。不正ファイルでは既存データ（空）を保持する。
        def drop_on_empty_box(name, text):
            p.evaluate("""([name, text]) => {
                const dt = new DataTransfer()
                dt.items.add(new File([text], name, {type: 'text/plain'}))
                const event = new Event('drop', {bubbles: true, cancelable: true})
                Object.defineProperty(event, 'dataTransfer', {value: dt})
                $('emptyBox').dispatchEvent(event)
            }""", [name, text])
        drop_on_empty_box("backup.json", "{}")
        assert p.is_visible("#importer")
        assert "ファイルを1つ選んでください" in p.inner_text("#err")
        assert p.evaluate("all.length") == 0 and p.is_visible("#emptyBox")
        p.keyboard.press("Escape")
        p.wait_for_function("!document.querySelector('#importer').open")
        drop_on_empty_box("box.csv", "ポケモン,レベル,スキルレベル,せいかく,食材1,食材2,食材3\nポッチャマ,15,1,さみしがり,とくせんエッグ,とくせんエッグ,あまいミツ")
        assert p.is_visible("#importer")
        p.wait_for_function("document.querySelector('#paste').value.includes('ポッチャマ')")
        p.click("#importer button.primary")
        assert not p.is_visible("#emptyBox")
        assert p.evaluate("[all[0].name,all[0].kind,all[0].current.b]") == ["エンペルト","はがね","オレンのみ"]
        for keep in (True, False):
            p.locator('#list button').first.click()
            p.click("#editBtn")
            assert p.is_checked("#mKeep") != keep
            p.check("#mPick")
            p.locator("#mKeep").set_checked(keep)
            berry = "オレンのみ" if keep else "ベリブのみ"
            assert berry in p.inner_text("#mKeepNote")
            p.click("#mSubmit")
            p.reload()
            assert p.evaluate("[all[0].keepForm,all[0].b,all[0].pick]") == [keep,berry,berry]
            assert p.evaluate("roleGroups(all,true).get(all[0].b).length") == 1
        # #28 進化分アメの内訳表示。ポッチャマLv.15は1回目（Lv.12）到達済みで、
        # 2回目（Lv.27）から合計120個になる。
        assert p.evaluate("all[0].evoCandy") == 120
        assert p.evaluate("[all[0].choices.find(x=>x.l===26).evo,all[0].choices.find(x=>x.l===27).evo]") == [40, 120]
        p.locator('#list button').first.click()
        p.get_by_text("詳しい計算を見る", exact=True).click()
        open_calculation(p, "costs")
        info = p.inner_text("#info")
        assert "うち進化 120個" in info and "進化分（最大120個）は進化可能レベル到達行から加算します" in info
        assert "進化アイテム・つながりのヒモ・睡眠時間等の条件は別途必要です" in info
        # 育成表の「解放・節目」に進化可能レベルを併記する。ポッチャマLv.15は
        # 1回目（Lv.12）到達済みのため注記に出し、2回目（Lv.27）の行に併記する。
        assert "ポッタイシへは既に進化可能です（アメ40個）" in info
        cells = dict(p.evaluate(
            "[...document.querySelectorAll('#cost tr')].map(tr=>[tr.cells[0].textContent.replace(' ★',''),tr.cells[4].innerHTML])"
        ))
        assert cells["27"] == "エンペルトへ進化可能（アメ80個）", cells["27"]
        assert not any("ポッタイシへ進化可能" in v for v in cells.values())
        # 表がダイアログ幅に収まり、横スクロールを起こさない。
        assert p.evaluate("document.documentElement.scrollWidth") <= w
        assert p.evaluate(
            "(()=>{const t=document.querySelector('#cost').closest('table');return t.scrollWidth<=t.parentElement.clientWidth})()"
        )
        p.click("#x")
        p.evaluate("inventory[all[0].fam]=1000; document.getElementById('shards').value=''; refresh(); allocate()")
        assert "うち進化 120" in p.text_content("#plan")
        # #29 かけら予算厳守は既定オン。ポッチャマLv.15・ミニアメブースト7日・
        # 予算30,000では到達Lvがオンで28、オフで27になる。配分案も予算内。
        assert p.is_checked("#strictShards")
        p.evaluate("()=>{$('mode').value='4';$('days').value='7';$('shards').value='30000';refresh()}")
        assert p.evaluate("all[0].choices.filter(x=>x.h<=30000).at(-1).l") == 28
        p.evaluate("allocate()")
        plan = p.text_content("#plan")
        assert "15 → 28" in plan, plan
        p.evaluate("$('strictShards').click()")
        assert not p.is_checked("#strictShards")
        assert p.evaluate("all[0].choices.filter(x=>x.h<=30000).at(-1).l") == 27
        p.evaluate("()=>{$('strictShards').click();$('mode').value='1';$('shards').value='';refresh()}")
        assert p.is_checked("#strictShards")
        assert p.evaluate("document.documentElement.scrollWidth") <= w
        # #14 ブースト使用上限：未設定は設定枠そのままで従来一致。上限0では
        # 全個体ブースト0で通常育成の値になり、上限を絞ると後順位が減る。
        open_header_item(p, "ボックス管理・読込")
        p.once("dialog", lambda d: d.accept())
        p.fill("#paste", "ポケモン,レベル,スキルレベル,せいかく,食材1,食材2,食材3\nポッチャマ,15,1,さみしがり,とくせんエッグ,とくせんエッグ,あまいミツ\nフシギダネ,15,1,てれや,あまいミツ,あんみんトマト,ほっこりポテト")
        p.click("#importer button.primary")
        p.evaluate("()=>{all.forEach(x=>inventory[x.fam]=1000);$('mode').value='4';$('days').value='7';$('shards').value='';refresh()}")
        p.click("#allocation summary")
        assert p.input_value("#boostCap") == "350" and p.input_value("#boostCapRange") == "350"
        assert p.is_disabled("#boostCapReset")
        assert "配分案だけに適用し、自動保存" in p.inner_text("#allocation")
        assert "個体詳細と短期点には種類と日数" in p.inner_text("#allocation")
        assert not p.is_visible("#allocation details p")
        p.get_by_text("配分とブーストの計算方法", exact=True).click()
        assert "使用上限とかけら予算" in p.inner_text("#allocation details")
        plan_rows = "[...document.querySelectorAll('#plan tr')].slice(1).map(tr=>[...tr.cells].map(td=>td.textContent))"
        p.evaluate("allocate()")
        plan = p.text_content("#plan")
        assert "ブースト使用上限 350個（設定枠 350個）" in plan, plan
        default_rows = p.evaluate(plan_rows)
        assert len(default_rows) == 2 and sum(int(r[3]) for r in default_rows) > 0
        scores = p.evaluate("all.map(x=>[x.lv,x.short,x.long])")
        p.fill("#boostCap", "0")
        rows = p.evaluate(plan_rows)
        assert [int(r[3]) for r in rows] == [0, 0], rows
        assert sum(int(r[2].replace(",","").split("うち")[0]) for r in rows) > \
            sum(int(r[2].replace(",","").split("うち")[0]) for r in default_rows)
        assert sum(int(r[4].replace(",","")) for r in rows) < \
            sum(int(r[4].replace(",","")) for r in default_rows)
        plan = p.text_content("#plan")
        assert "ブースト使用上限 0個（設定枠 350個）／ ブースト残り 0個" in plan, plan
        assert "個体詳細・短期点は設定枠前提です" in plan
        assert p.evaluate("all.map(x=>[x.lv,x.short,x.long])") == scores
        # スライダーと数値入力の同期。表示済みの配分案は即再計算される。
        p.evaluate("()=>{const r=$('boostCapRange');r.value='10';r.dispatchEvent(new Event('input'))}")
        assert p.input_value("#boostCap") == "10"
        rows = p.evaluate(plan_rows)
        assert [int(r[3]) for r in rows] == [10, 0], rows
        assert "ブースト残り 0個" in p.text_content("#plan")
        p.fill("#boostCap", "123")
        assert p.input_value("#boostCapRange") == "123"
        # 空欄・不正値は直前の値に戻る。
        p.fill("#boostCap", "")
        p.locator("#boostCap").press("Tab")
        assert p.input_value("#boostCap") == "123"
        # リロードしても上限が保持される。
        p.reload()
        assert p.input_value("#boostCap") == "123"
        assert p.evaluate("settingValues().boostCap") == "123"
        p.click("#allocation summary")
        assert p.evaluate("document.documentElement.scrollWidth") <= w
        # 日数を減らすと保存値が丸められ、戻しても保存値は維持される。
        p.fill("#boostCap", "300")
        p.click("#paramsTab")
        p.fill("#days", "2")
        assert p.input_value("#boostCap") == "100"
        p.fill("#days", "7")
        assert p.input_value("#boostCap") == "100"
        p.click("#boxTab")
        # 「設定枠に戻す」で未設定に戻る。
        p.click("#boostCapReset")
        assert p.input_value("#boostCap") == "350" and p.is_disabled("#boostCapReset")
        assert p.evaluate("settingValues().boostCap") == ""
        # ホリデーは設定枠3500・スライダー50個刻み。数値は1個単位。
        p.click("#paramsTab")
        p.select_option("#mode", "5")
        assert p.input_value("#boostCap") == "3500"
        assert p.evaluate("$('boostCapRange').step") == "50"
        p.click("#boxTab")
        p.evaluate("()=>{const r=$('boostCapRange');r.value='1000';r.dispatchEvent(new Event('input'))}")
        assert p.input_value("#boostCap") == "1000"
        p.fill("#boostCap", "1234")
        assert p.input_value("#boostCapRange") == "1234"
        p.click("#boostCapReset")
        p.evaluate("()=>{$('mode').value='1';$('days').value='7';$('shards').value='';refresh();saveSettings()}")
        assert p.is_disabled("#boostCap") and p.is_disabled("#boostCapRange")
        assert p.evaluate("document.documentElement.scrollWidth") <= w
        # #61案B ボックス上部のクイック切替：種類・日数は全体設定として
        # パラメーターの育成資源と同期し、一覧・配分案・使用上限まで更新する。
        # 条件表示のブースト表記はクイック切替に統合され重複しない。
        assert p.input_value("#modeQuick") == "1" and p.input_value("#daysQuick") == "7"
        assert p.is_disabled("#daysQuick")
        assert "全体のアメブースト" in p.inner_text("#boostQuick")
        conditions = p.inner_text("#boxConditions")
        assert "ミニアメブ" not in conditions and "ホリデー" not in conditions, conditions
        assert p.evaluate("cfg.limit") == 0
        # 表示済みの配分案がクイック切替で即再計算されることを見る。
        p.evaluate("allocate()")
        assert "ブースト使用上限 0個（設定枠 0個）" in p.text_content("#plan")
        p.select_option("#modeQuick", "4")
        assert p.input_value("#mode") == "4" and not p.is_disabled("#daysQuick")
        assert p.evaluate("cfg.limit") == 350
        assert p.evaluate("all[0].choices.some(x=>x.boosted>0)")
        assert p.input_value("#boostCap") == "350"
        assert "ブースト使用上限 350個（設定枠 350個）" in p.text_content("#plan")
        p.select_option("#daysQuick", "2")
        assert p.input_value("#days") == "2" and p.evaluate("cfg.limit") == 100
        assert p.input_value("#boostCap") == "100"
        assert "ブースト使用上限 100個（設定枠 100個）" in p.text_content("#plan")
        # パラメーター側で変えてもクイック切替に反映される（双方向同期）。
        p.click("#paramsTab")
        p.select_option("#mode", "5")
        p.fill("#days", "3")
        p.click("#boxTab")
        assert p.input_value("#modeQuick") == "5" and p.input_value("#daysQuick") == "3"
        assert p.input_value("#boostCap") == "1500"
        assert p.evaluate("$('boostCapRange').step") == "50"
        assert "ブースト使用上限 1500個（設定枠 1500個）" in p.text_content("#plan")
        # リロードしても保持される（保存項目は mode / days のみで増えていない）。
        p.reload()
        assert p.input_value("#modeQuick") == "5" and p.input_value("#daysQuick") == "3"
        assert p.input_value("#mode") == "5" and p.input_value("#days") == "3"
        assert p.evaluate("Object.keys(settingValues()).filter(k=>k.endsWith('Quick'))") == []
        # 「使用しない」では日数が無効化され、戻すと日数が復元する。
        p.select_option("#modeQuick", "1")
        assert p.is_disabled("#daysQuick") and p.input_value("#daysQuick") == "3"
        assert p.is_disabled("#boostCap")
        p.select_option("#modeQuick", "4")
        assert not p.is_disabled("#daysQuick") and p.input_value("#daysQuick") == "3"
        assert p.input_value("#boostCap") == "150"
        assert p.evaluate("document.documentElement.scrollWidth") <= w
        # 後続の試験のため「使用しない」・7日に戻す。
        p.evaluate("()=>{$('mode').value='1';$('days').value='7';$('shards').value='';refresh();saveSettings()}")
        assert p.input_value("#modeQuick") == "1" and p.input_value("#daysQuick") == "7"
        # サブスキル解放（Lv.25）と進化可能レベルが重なるコダックは複数行表記になる。
        open_header_item(p, "ボックス管理・読込")
        p.once("dialog", lambda d: d.accept())
        p.fill("#paste", "ポケモン,レベル,スキルレベル,せいかく,食材1,食材2,食材3\nコダック,15,1,てれや,リラックスカカオ,とくせんリンゴ,マメミート")
        p.click("#importer button.primary")
        p.evaluate("show(all.find(x=>x.orig==='コダック').i,true)")
        cells = dict(p.evaluate(
            "[...document.querySelectorAll('#cost tr')].map(tr=>[tr.cells[0].textContent.replace(' ★',''),tr.cells[4].innerHTML])"
        ))
        assert cells["25"].endswith("<br>ゴルダックへ進化可能（アメ40個）"), cells["25"]
        # #54：目標超過（参考）の注記が加わり3行になる。
        assert "目標超過（参考）" in cells["25"]
        assert len(cells["25"].split("<br>")) == 3
        assert p.evaluate("document.documentElement.scrollWidth") <= w
        # 「進化させない」指定では併記しない。
        p.click("#editBtn")
        p.locator("#mKeep").set_checked(True)
        p.click("#mSubmit")
        p.evaluate("show(all.find(x=>x.orig==='コダック').i,true)")
        open_calculation(p, "costs")
        info = p.inner_text("#info")
        assert "進化分のアメはありません" in info and "へ進化可能" not in info
        p.click("#x")
        # 最終進化形でも併記しない。
        open_header_item(p, "ボックス管理・読込")
        p.once("dialog", lambda d: d.accept())
        p.fill("#paste", "ポケモン,レベル,スキルレベル,せいかく,食材1,食材2,食材3\nエンペルト,15,1,てれや,とくせんエッグ,とくせんエッグ,あまいミツ")
        p.click("#importer button.primary")
        p.evaluate("show(all.find(x=>x.orig==='エンペルト').i,true)")
        open_calculation(p, "costs")
        info = p.inner_text("#info")
        assert "進化分のアメはありません" in info and "へ進化可能" not in info
        p.click("#x")
        p.evaluate("localStorage.clear()")
        p.reload()
        for budget in ("", "0", "720"):
            p.evaluate(
                """value => {
                const input = document.getElementById("shards")
                input.value = value
                input.dispatchEvent(new Event("change"))
            }""",
                budget,
            )
            p.reload()
            assert p.input_value("#shards") == budget
            assert p.evaluate("cfg.shards") == (int(budget) if budget else float("inf"))
        # 初回は既読。ボックスが空でも、旧版で資源を保存した利用者には通知する。
        assert not p.is_visible("#newsBanner") and not p.locator("#newsBell.unread").count()
        p.click("#newsBell")
        assert "v0.7.0" in p.inner_text("#newsList") and "v0.1.0" in p.inner_text("#newsList")
        assert p.evaluate("newsList.scrollWidth <= newsList.clientWidth")
        p.click("#newsDialog button")
        saved = p.evaluate("localStorage.getItem(store5)")
        # v0.17.22までを既読の利用者にはベルだけで新着を通知する。
        p.evaluate("localStorage.setItem(store5+':news',JSON.stringify(['v0.7.0','v0.8.0','v0.9.0','v0.9.1','v0.10.0','v0.11.0','v0.12.0','v0.13.0','v0.14.0','v0.14.1','v0.14.2','v0.14.3','v0.14.4','v0.14.5','v0.14.6','v0.15.0','v0.15.1','v0.15.2','v0.16.0','v0.17.0','v0.17.1','v0.17.2','v0.17.3','v0.17.4','v0.17.5','v0.17.6','v0.17.7','v0.17.8','v0.17.9','v0.17.10','v0.17.11','v0.17.12','v0.17.13','v0.17.14','v0.17.15','v0.17.16','v0.17.17','v0.17.18','v0.17.19','v0.17.20','v0.17.21','v0.17.22']))")
        p.reload()
        assert not p.is_visible("#newsBanner") and p.is_visible("#newsBell.unread")
        p.click("#newsBell")
        assert "v0.17.23" in p.locator("#newsList article").first.inner_text()
        assert p.locator("#newsList article span").count() == 1
        p.keyboard.press("Escape")
        p.reload()
        assert not p.locator("#newsBell.unread").count()
        for action in ("newsDismiss", "newsMore", "newsBell"):
            p.evaluate("localStorage.removeItem(store5+':news')")
            p.reload()
            assert p.is_visible("#newsBanner") and p.is_visible("#newsBell.unread")
            assert not p.is_visible("#newsDialog")
            assert p.evaluate("document.documentElement.scrollWidth") <= w
            p.click("#"+action)
            if action == "newsDismiss":
                assert p.is_visible("#newsBell.unread") and not p.is_visible("#newsBanner")
                p.click("#newsBell")
                assert "v0.17.23" in p.locator("#newsList article").first.inner_text()
                p.keyboard.press("Escape")
            else:
                assert "新着" in p.inner_text("#newsList")
                p.keyboard.press("Escape")
            assert not p.is_visible("#newsBanner") and not p.is_visible("#newsDialog")
            p.reload()
            assert not p.is_visible("#newsBanner") and not p.locator("#newsBell.unread").count()
            assert p.evaluate("localStorage.getItem(store5)") == saved
        open_header_item(p, "ボックス管理・読込")
        p.fill("#paste", "ポケモン,レベル,スキルレベル,せいかく,食材1,食材2,食材3\nキテルグマ,25,1,てれや,ワカクサコーン,マメミート,とくせんエッグ")
        p.click("#importer button.primary")
        p.locator("#boxTab").press("ArrowRight")
        assert p.is_visible("#rolesPanel") and not p.is_visible("#addMon")
        assert "とくせんエッグ" in p.inner_text("#roleList")
        assert "→" not in p.inner_text("#roleList")
        assert p.locator("#roleList th .itemDot").count() == 1
        assert p.locator("#roleList .roleMissing .itemDot").count() == 19
        assert p.evaluate("document.documentElement.scrollWidth") <= w
        p.click("#mealReport summary")
        for order,first in [('most','ワカクサコーン'),('asc','とくせんリンゴ'),('desc','おいしいシッポ'),('dex','ふといながねぎ')]:
            p.select_option('#supplySort',order)
            assert p.locator('#foods td .itemLabel').first.inner_text() == first
            assert p.input_value('#roleSort') == 'dex'
        p.click("#mealReport summary")
        p.click("#roleBerry")
        assert "担当なし" in p.inner_text("#roleList")
        assert p.locator("#roleList .roleMissing .itemDot").count() == 18
        p.click("#roleFood")
        p.locator("#roleList button").first.click()
        assert p.is_visible("#foodPick")
        p.keyboard.press("Escape")
        p.locator("#rolesTab").press("ArrowRight")
        assert p.is_visible("#paramsPanel")
        p.locator("#paramsTab").press("ArrowRight")
        assert p.is_visible("#boxPanel")
        baseline = p.evaluate("[all[0].lv,raw]")
        p.locator('#list button').first.click()
        assert "とくせんエッグ" in p.inner_text(".supplyPanel")
        p.get_by_text("詳しい計算を見る", exact=True).click()
        assert "大幅減点" not in p.inner_text("#info")
        p.locator("#foodPick").check()
        assert "厳選終了（手動）" in p.inner_text(".nextAction")
        open_calculation(p, "scores")
        p.get_by_text("鍋の条件別にとくせんエッグの使い道を見る").click()
        assert "併用" in p.inner_text("#info")
        p.keyboard.press("Escape")
        assert not p.locator("#foodMode, .oldScore").count()
        p.click("#paramsTab")
        assert p.locator("#paramsPanel #playStyle #foodPreset").is_visible()
        assert p.input_value("#berryPreset") == "1"
        assert p.input_value("#berryNature") == "3"
        assert p.input_value("#berryDeadline") == "70"
        p.select_option("#berryPreset","2")
        p.click("#berryCustom summary")
        assert p.input_value("#berryBonus") == "50"
        p.check("#allowFast")
        assert p.input_value("#fastSkills") == "3"
        assert p.input_value("#fastBy") == "50"
        p.select_option("#fastSkills","2")
        p.select_option("#fastBy","25")
        assert "おてボの代わり" in p.inner_text("#berrySummary")
        p.select_option("#berryNature","3")
        assert p.is_enabled("#berryDeadline") and p.is_visible("#offsetHint")
        assert p.evaluate("document.documentElement.scrollWidth") <= w
        p.select_option("#berryNature","4")
        p.select_option("#berrySpeed","2")
        p.select_option("#berryDeadline","25")
        assert p.input_value("#berryPreset") == "-1"
        p.click("#foodCustom summary")
        assert p.locator("#playStyle #foodLine").is_visible()
        assert p.evaluate("document.documentElement.scrollWidth") <= w
        p.select_option("#foodLine", "95")
        p.reload()
        p.click("#paramsTab")
        assert p.input_value("#foodLine") == "95"
        assert p.input_value("#berryDeadline") == "25"
        assert p.input_value("#berryNature") == "4"
        assert p.input_value("#foodPreset") == "-1"
        p.click("#berryCustom summary")
        assert p.is_checked("#allowFast")
        assert p.input_value("#fastSkills") == "2" and p.input_value("#fastBy") == "25"
        p.click("#berryReset")
        assert not p.is_checked("#allowFast") and p.is_disabled("#allowFast")
        assert p.input_value("#berryPreset") == "1"
        assert p.input_value("#berryNature") == "3"
        assert p.input_value("#berryDeadline") == "70"
        p.click("#foodCustom summary")
        assert p.evaluate("all[0].pick") == "とくせんエッグ"
        p.get_by_text("上級者向け　評価の重み", exact=True).click()
        p.fill("#quickW", "45")
        p.evaluate("resetWeights()")
        assert p.input_value("#quickW") == "30"
        p.click("#boxTab")
        p.locator('#list button').first.click()
        assert p.locator("#foodPick").is_checked()
        p.locator("#foodPick").uncheck()
        assert not p.evaluate("!!all[0].pick")
        p.keyboard.press("Escape")
        p.click("#paramsTab")
        p.select_option("#foodLine", "85")
        p.click("#backToBox")
        assert p.evaluate("[all[0].lv,raw]") == baseline
        p.evaluate("readBox('', 'TEST', 'txt', true)")
        open_header_item(p, "ボックス管理・読込")
        p.fill(
            "#paste",
            "ポケモン,レベル,スキルレベル,せいかく,食材1,食材2,食材3,ニックネーム\n"
            + "".join(
                "ピカチュウ (ハロウィン),10,1,てれや,とくせんリンゴ,とくせんリンゴ,とくせんリンゴ,"
                + n
                + "\n"
                for n in ("first", "second")
            ),
        )
        run = p.locator("#importer button.primary")
        run.click()
        assert p.evaluate("all.length") == 0
        p.locator("#formChoices select").first.select_option("4121")
        run.click()
        assert p.evaluate("all.length") == 0
        p.locator("#formChoices select").last.select_option("49177")
        run.click()
        assert p.evaluate("all.map(x=>x.f)") == [1, 12]
        p.goto(url + "index.html")
        assert p.evaluate("all.map(x=>x.f)") == [1, 12]
        # 一括取込後の個体編集。両方を指定し、キャンセルと片方の解除を検査。
        def edit_imported(i):
            p.locator(f'tr[data-i="{i}"] button').first.click()
            p.click("#editBtn")
        for i in (0,1):
            edit_imported(i)
            assert not p.is_checked("#mPick")
            p.check("#mPick")
            p.click("#mSubmit")
        p.reload()
        assert p.evaluate("picks5()") == ["ウブのみ","ウブのみ"]
        edit_imported(0)
        p.uncheck("#mPick")
        p.keyboard.press("Escape")
        edit_imported(0)
        assert p.is_checked("#mPick")
        p.uncheck("#mPick")
        p.click("#mSubmit")
        p.reload()
        assert p.evaluate("picks5()") == [None,"ウブのみ"]
        # 同じ系統の2匹は1項目。ゆめのかけら720のみ入力済み。
        assert p.inner_text("#coverageValue") == "4項目中1項目を確認済み"
        p.click("#coverage summary")
        assert "同じ系統のアメは1項目" in p.inner_text("#coverage")
        assert "未入力・未確認" in p.inner_text("#missingResources")
        p.click("#reviewResources")
        assert p.is_visible("#dreamBudget #shards")
        p.click("#confirmZeros")
        assert p.text_content("#coverageValue") == "4項目中3項目を確認済み"
        p.click("#resourceStock")
        assert p.is_visible("#stock")
        family_input = p.evaluate("'#inv'+itemKeys.indexOf(all[0].fam)")
        p.fill(family_input, "0")
        p.locator("#stock > button").first.click()
        assert p.text_content("#coverageValue") == "全4項目を確認済み"
        # #72: 全項目確認済み（100%）では育成資源の表示自体を隠す。
        assert p.evaluate("document.getElementById('coverage').hidden")
        p.select_option("#use", "2")
        assert p.text_content("#coverageValue") == "9項目中4項目を確認済み"
        # 未入力・未確認が戻れば従来どおり表示する。
        assert not p.evaluate("document.getElementById('coverage').hidden")
        p.click("#dreamBudget summary")
        p.check("#usePile")
        assert p.text_content("#coverageValue") == "12項目中4項目を確認済み"
        p.reload()
        # #122: パラメータータブが復元される。ボックス側の確認へ戻る。
        assert p.is_visible("#paramsPanel")
        assert p.inner_text("#coverageValue") == "12項目中4項目を確認済み"
        assert p.is_checked("#usePile") and p.input_value("#use") == "2"
        p.click("#boxTab")
        # 一覧はスマホでも総合点が最初から見え、並べ替え項目も追従する。
        before = p.evaluate("all.map(x=>x.lv)")
        assert p.locator('#head th').first.inner_text().startswith('順位')
        assert p.locator('#head th').last.inner_text().startswith('総合')
        for width in (320,393,w):
            p.set_viewport_size(dict(width=width,height=900))
            assert p.evaluate("document.querySelector('.wrap').scrollWidth <= document.querySelector('.wrap').clientWidth")
            assert p.evaluate("document.querySelector('#list tr td:nth-child(6) b').textContent")==str(max(before))
        p.click('#openFilter')
        for mode in ('compact','full'):
            p.set_checked('#allColumns', mode == 'full')
            assert p.evaluate("""[...document.querySelectorAll('#list tr')].every(row => {
                const mon = all.find(x => x.i === Number(row.dataset.i))
                const dot = row.querySelector('button .itemDot')
                return dot && dot.outerHTML === candyDot(mon.fam)
            })""")
        assert p.locator('#head th').count()==12
        p.uncheck('#allColumns')
        p.click('#filterApply')
        assert p.evaluate("all.map(x=>x.lv)")==before
        for key in ('short','gold','silver','delta','gap','q','i','dex','level','name','lv','long'):
            p.select_option("#sort", key)
            score = key not in ('i','dex','level','name')
            assert p.locator('#head .colRank').count() == (1 if score else 0)
            assert p.evaluate("""Array.from(document.querySelectorAll('#list tr')).every(row => {
                const mon = all.find(x => x.i === Number(row.dataset.i))
                return row.cells.length === document.querySelectorAll('#head th').length &&
                    row.querySelector('.colMon').textContent.includes('Lv.' + mon.L) &&
                    row.cells[row.cells.length - (document.querySelector('.colMetric') ? 2 : 1)]
                        .innerText.trim() === String(mon.lv)
            })""")
        assert p.locator('#head th').last.inner_text()=='長期'
        add = p.locator("#addMon")
        pos = add.bounding_box()
        assert pos["x"] > w - 160 and (pos["y"] > 800 if w < 720 else pos["y"] < 400)
        p.evaluate("document.querySelector('#boxPanel > details').open=true")
        p.evaluate("window.scrollTo(0, document.documentElement.scrollHeight)")
        assert p.evaluate("scrollY > 0") and (add.bounding_box() == pos if w < 720 else add.bounding_box()["y"] < pos["y"])
        assert p.locator("#boxTab").bounding_box()["y"] == 0
        p.click("#paramsTab")
        assert add.is_hidden() and p.is_visible("#paramsPanel")
        p.fill("#pot", "42")
        p.click("#backToBox")
        assert add.is_visible() and p.input_value("#sort") == "long"
        assert "鍋 42" in p.inner_text("#boxConditions")
        p.locator('tr[data-i="0"] button').first.click()
        color = p.locator('#list tr[data-i="0"] button .itemDot').evaluate('el => el.outerHTML')
        assert p.locator('#info h2 .itemDot').evaluate('el => el.outerHTML') == color
        assert p.inner_text('#info .reason')
        p.get_by_text("詳しい計算を見る", exact=True).click()
        assert p.locator("#info h2 .itemDot").evaluate("el => el.outerHTML") == color
        open_calculation(p, "scores")
        assert not p.locator("#info .scale .hint").count()
        p.click(".scoreHelp summary")
        assert "代替不足" in p.inner_text(".scoreHelp")
        p.click("#editBtn")
        assert p.is_visible("#manual #deleteBtn")
        p.once("dialog", lambda d: d.dismiss())
        p.click("#deleteBtn")
        assert p.evaluate("all.length") == 2
        p.once("dialog", lambda d: d.accept())
        p.click("#deleteBtn")
        p.goto(url)
        assert p.evaluate("all.map(x=>x.f)") == [12]
        p.locator('tr[data-i="0"] button').first.click()
        p.click("#editBtn")
        p.fill("#mNick", "edit")
        p.click("#mSubmit")
        p.reload()
        assert p.evaluate("all[0].nick") == "edit"
        add.click()
        assert p.is_visible("#addMethod .scanLink") and not p.is_visible("#manual")
        p.keyboard.press("Escape")
        assert p.is_hidden("#addMethod")
        add.click()
        p.get_by_role("button", name="手入力", exact=True).click()
        assert p.is_hidden('#deleteBtn')
        p.fill("#mFind", "フシギダネ")
        p.locator("#mChoices button").first.click()
        assert p.is_hidden("#deleteBtn")
        p.click("#mSubmit")
        assert p.evaluate("all.length") == 2
        assert p.inner_text("#status") == "追加しました　フシギダネ"
        add.click()
        p.get_by_role("button", name="手入力", exact=True).click()
        p.fill("#mFind", "フシギダネ")
        p.locator("#mChoices button").first.click()
        p.fill("#mNick", "架空ネーム")
        p.click("#mSubmit")
        assert p.inner_text("#status") == "追加しました　架空ネーム（フシギダネ）"
        # 後続の検査は2匹のままで行う。
        p.evaluate("editMon(all.find(x => x.nick === '架空ネーム').i)")
        p.once("dialog", lambda d: d.accept())
        p.click("#deleteBtn")
        assert p.evaluate("all.length") == 2
        p.evaluate(
            "localStorage.setItem(legacyKey,localStorage.getItem(store5));localStorage.removeItem(store5)"
        )
        p.goto(url + "index.html")
        assert p.evaluate("all.length===2 && localStorage.getItem(legacyKey)===null")
        p.evaluate(
            "localStorage.setItem(legacyKey,JSON.stringify({box:[],items:{},counts:[]}))"
        )
        p.goto(url)
        assert p.is_visible("#legacyNotice") and p.evaluate("all.length===2")
        # 手本なしで JPEG 2枚を読み込む。個数なし・別名・重複・桁区切りを含む。
        p.evaluate("openStock()")
        p.click("#otherTab")
        assert p.is_visible("#scanPanel")
        p.locator("#stockRows label:visible input").first.fill("8")
        p.click("#pokemonTab")
        assert p.locator("#stockRows label:visible").count() == 110
        upload = """async mode => {
          const files = new DataTransfer()
          if (mode !== 'tools') {
            for(const [i,labels] of [
              ['コイル','ワニノコ','ルカリオ','バリヤード'],
              ['コイル','ピカチュウ']
            ].entries()){
              const c=document.createElement('canvas')
              c.width=1000;c.height=2000
              const t=c.getContext('2d')
              t.fillStyle='white';t.fillRect(0,0,c.width,c.height)
              t.textAlign='center'
              labels.forEach((name,j)=>{
                const x=148+231*j,y=i?340:570
                t.fillStyle='#444';t.font='bold 24px sans-serif'
                t.fillText(name,x,y);t.fillText('のアメ',x,y+30)
                if(i || j!==1){
                  t.font='bold 27px Arial';t.fillStyle='#672f10'
                  t.fillText(['x123','x1,234','x56','x7'][j],x+53,y-60,80)
                }
              })
              const blob=await new Promise(r=>c.toBlob(r,'image/jpeg',.87))
              files.items.add(new File([blob],i+'.jpg',{type:'image/jpeg'}))
            }
          }
          if (mode !== 'pokemon') {
            const keys=itemKeys.filter(k=>!families.includes(k))
            for(let i=0;i<(mode === "mixed" ? 5 : keys.length);i+=5){
              const c=document.createElement('canvas')
              c.width=1015;c.height=2048
              const t=c.getContext('2d')
              t.fillStyle='white';t.fillRect(0,0,c.width,c.height)
              keys.slice(i,i+5).forEach((key,j)=>{
                const u=key.startsWith('ばんのう'), y=360+j*295
                const text=key.slice(0,-1)+(u?'アメ':'タイプのアメ')+key.at(-1)
                t.font='bold 38px sans-serif';t.fillStyle='#454545'
                t.fillText(text,318,y+15)
                t.font='bold 27px sans-serif';t.fillStyle='#797979'
                t.fillText('ポケモンのアメ x25',318,y+76)
                t.fillStyle='#6a3011';t.font='bold 28px Arial'
                if(i+j!==2)t.fillText('x'+(i+j+1),181,y+(u?120:141)+10)
              })
              const blob=await new Promise(r=>c.toBlob(r,'image/jpeg',.88))
              files.items.add(new File([blob],i+'.jpg',{type:'image/jpeg'}))
            }
          }
          if (innerWidth > 1000) {
            const zone=$('scanPanel')
            for (const type of ['dragover','drop']) {
              const event=new DragEvent(type,{dataTransfer:files,bubbles:true,cancelable:true})
              zone.dispatchEvent(event)
              if (!event.defaultPrevented || zone.classList.contains('dragging') !== (type==='dragover'))
                throw Error('drop feedback')
            }
          } else {
            $('candyImages').files=files.files
            $('candyImages').dispatchEvent(new Event('change'))
          }
        }"""
        p.evaluate(upload, 'pokemon')
        p.wait_for_selector("#candyReview[open]")
        assert p.locator(".scanRow").count() == 6
        assert p.locator(".scanName .itemDot").count() == 6
        assert p.locator(".needsCheck").count() == 3
        assert p.locator(".scanRow:nth-child(-n+3).needsCheck").count() == 3
        # #114：要入力は薄赤、要選択・要確認は薄黄で、ラベルでも区別できる。
        scan_warn = p.evaluate("""()=>Array.from(document.querySelectorAll('.needsCheck'),r=>[
          r.querySelector('small').textContent, r.classList.contains('choice'),
          getComputedStyle(r).backgroundColor])""")
        assert scan_warn and all(
            (text.startswith('要入力') and not choice and bg == 'rgb(255, 241, 239)') or
            (text.startswith(('要選択','要確認')) and choice and bg == 'rgb(255, 242, 221)')
            for text, choice, bg in scan_warn), scan_warn
        assert any(text.startswith('要入力') for text, _, _ in scan_warn), scan_warn
        assert any(text.startswith('要選択') for text, _, _ in scan_warn), scan_warn
        assert p.evaluate("inventory.リオル===null")
        p.get_by_role("button",name="キャンセル",exact=True).click()
        assert p.evaluate("inventory.リオル===null")
        p.evaluate(upload, 'pokemon')
        p.wait_for_selector("#candyReview[open]")
        assert p.evaluate("$('candyReview').scrollWidth <= $('candyReview').clientWidth")
        p.locator('.scanRow input[type=text]').nth(1).fill("42")
        p.locator('.scanRow input[type=checkbox]').first.check()
        assert p.locator('.scanRow input[type=checkbox]').nth(2).is_disabled()
        p.click("#scanApply")
        assert p.evaluate("inventory.ばんのうS===8")
        p.reload()
        assert p.evaluate("[inventory.コイル, inventory.ワニノコ, inventory.リオル, inventory.マネネ, inventory.ピカチュウ, inventory.ばんのうS]") == [123,42,56,7,1234,8]
        # 「どうぐ」画面。説明文の交換数と左側の在庫を区別する。
        p.evaluate("openStock()")
        p.click("#otherTab")
        # 2種類の画像から一度の確定で両方の在庫を更新する。
        p.evaluate(upload, 'mixed')
        p.wait_for_selector("#candyReview[open]")
        assert p.locator(".scanRow").count() == 11
        assert p.locator(".scanRow:nth-child(-n+4).needsCheck").count() == 4
        p.locator(".scanRow select").evaluate_all("""selects=>{
            const row=selects.find(s=>s.value==='ピカチュウ').closest('.scanRow')
            const count=row.querySelector('input[type=text]')
            count.value='1200'
            count.dispatchEvent(new Event('input'))
        }""")
        p.click('#scanApply')
        assert p.evaluate("inventory.ばんのうS===1 && inventory.ピカチュウ===1200 && inventory.コイル===123")
        p.click("#pokemonTab")
        p.evaluate(upload, 'tools')
        p.wait_for_selector("#candyReview[open]")
        tools = p.evaluate("""()=>Array.from(document.querySelectorAll('.scanRow'),r=>[
          r.querySelector('select').value,r.querySelector('input[type=text]').value,
          r.querySelector('input[type=checkbox]').checked])""")
        keys = p.evaluate("itemKeys.filter(k=>!families.includes(k))")
        expected = [[k, str(i+1) if i!=2 else '', i!=2] for i,k in enumerate(keys)]
        assert tools == sorted(expected, key=lambda row: row[2]), tools
        assert p.evaluate("inventory.ばんのうS===1")
        p.click("#scanApply")
        p.reload()
        assert p.evaluate("inventory.ばんのうS===1 && inventory.ばんのうL===null && inventory.コイル===123")
        p.evaluate("openStock()")
        order = """Array.from(document.querySelectorAll('#stockRows label:not([hidden])'),r=>r.firstChild.textContent)"""
        assert p.evaluate(order)[:3] == ['フシギダネ','ヒトカゲ','ゼニガメ']
        assert p.locator('#stockRows .itemDot').count() == 149
        assert p.inner_text('#stockTotal') == '5 / 110種類 入力済み'
        p.check('#unknownOnly')
        assert p.locator('#stockRows label:visible').count() == 105
        blank = p.locator('#stockRows label:visible input').first
        blank.fill('0')
        blank.press('Tab')
        assert '未所持 1' in p.inner_text('#stockBreakdown')
        assert p.locator('#stockRows label:visible').count() == 104
        p.uncheck('#unknownOnly')
        p.locator('#stockRows label:visible input').first.fill('')
        p.click('#stockTitle')
        p.select_option('#sortCandy','kana')
        assert p.evaluate(order)[0] == 'アーボ'
        p.select_option('#sortCandy','desc')
        assert p.evaluate(order)[0] == 'ピカチュウ'
        p.select_option('#sortCandy','asc')
        assert p.evaluate(order)[0].startswith('バリヤード')
        p.click('#otherTab')
        assert p.evaluate(order)[:7] == ['ばんのうS','ばんのうM','ばんのうL','ノーマルS','ノーマルM','ほのおS','ほのおM']
        p.click('#fillZero')
        assert p.is_checked('#zeroOther') and not p.is_checked('#zeroPokemon')
        p.keyboard.press('Escape')
        assert p.evaluate('inventory.ばんのうL===null')
        p.click('#fillZero')
        p.click('#zeroApply')
        assert p.evaluate('inventory.ばんのうL===0 && inventory.ばんのうS===1 && inventory.フシギダネ===null')
        p.click("#csvTab")
        assert not p.is_visible("#stockRows") and p.is_visible("#scanPanel")
        for ext, sep in [('csv',','),('tsv','\t')]:
            p.once('dialog', lambda d: d.accept())
            p.set_input_files('#stockFile', dict(name='stock.'+ext, mimeType='text/plain',
                buffer=('コイル'+sep+'87').encode()))
            p.wait_for_function("document.getElementById('stockMsg').textContent.includes('保存')")
        p.reload()
        assert p.evaluate("inventory.コイル===87")
        p.click("#paramsTab")
        p.fill("#g", "7")
        open_header_item(p, "設定")
        def check_settings_defaults():
            assert p.is_visible('#transferText')
            assert p.is_hidden('#parameterReset button') and p.is_hidden('#deleteData')
            assert p.is_disabled('#deleteData') and not p.is_checked('#wipeCandy')

        check_settings_defaults()
        p.click('#transfer summary')
        p.click('#parameterReset summary')
        p.click('#dataManagement summary')
        p.check('#wipeCandy')
        p.keyboard.press('Escape')
        open_header_item(p, "設定")
        check_settings_defaults()
        p.click('#dataManagement summary')
        p.check('#wipeCandy')
        p.once('dialog',lambda d:d.dismiss())
        p.click('#deleteData')
        assert p.evaluate("inventory.コイル===87")
        for box in ['wipeCandy','wipeSpecialCandy','wipeSeeds','wipeBoxData']:
            if not p.is_visible('#deleteData'):
                p.click('#dataManagement summary')
            p.check('#'+box)
            p.once('dialog',lambda d:d.accept())
            p.click('#deleteData')
            p.reload()
            assert p.evaluate("inventory.コイル===null")
            assert p.evaluate("inventory.ばんのうS") == (1 if box=="wipeCandy" else None)
            assert p.evaluate("all.length") == (0 if box=='wipeBoxData' else 2)
            assert p.input_value('#g') == ('7' if box in ('wipeCandy','wipeSpecialCandy') else '0')
            open_header_item(p, "設定")
        p.keyboard.press("Escape")
        p.evaluate("""() => {
          readBox('ポケモン,レベル,スキルレベル,せいかく,食材1,食材2,食材3\\nキテルグマ,25,1,てれや,ワカクサコーン,マメミート,とくせんエッグ','TEST','csv')
          editMon(0)
        }""")
        # #144：登録・編集フォームは能力→意思の順で、タブ移動も表示順に追随する。
        order = p.evaluate("""['mSpecies','mNick','mLv','mSl','mRb','mFood','mSubs','mMint','mNature','mKeep','mPick','mLimit','mSubmit']
            .map(id => [...document.querySelectorAll('#manual form *')].indexOf(document.getElementById(id)))""")
        assert order == sorted(order), order
        p.focus('#mSpecies')
        tabbed = []
        for _ in range(24):
            p.keyboard.press('Tab')
            tabbed.append(p.evaluate('document.activeElement.id'))
        assert tabbed[:6] == ['mNick', 'mLv', 'mSl', 'mRb', 'mFood', ''], tabbed
        assert p.evaluate("document.getElementById('mKeepRow').hidden")
        assert tabbed[10:19] == ['mMint', 'mNature', 'mPick', 'limitCurrent', 'limit29', 'limit59', 'limitNone', 'mLimit', 'mSubmit'], tabbed
        # #143：せいかく選択は上がる補正ごとの見出し付きで、検索時は該当なし見出しを隠す。
        p.click('#mNature')
        heads = p.evaluate("[...document.querySelectorAll('#mChoices .pickHead')].map(e=>e.textContent)")
        assert heads == ['補正なし', 'げんき回復量↑', 'EXP↑', 'おてスピ↑', 'スキル確率↑', '食材確率↑'], heads
        p.fill('#mFind', 'いじっぱり')
        heads = p.evaluate("[...document.querySelectorAll('#mChoices .pickHead')].map(e=>e.textContent)")
        assert heads == ['おてスピ↑'], heads
        p.keyboard.press('Escape')
        assert p.get_attribute('#limitNone','aria-pressed') == 'true'
        assert p.locator('#mFoodMarks .itemDot').count() == 3
        # #161：手入力の食材構成もスクショ取込と同じ略称併記にする。
        food_labels = p.evaluate("[...document.getElementById('mFood').options].map(o=>o.textContent)")
        assert 'AAB（コーン / コーン / ミート）' in food_labels, food_labels
        assert 'AAC（コーン / コーン / エッグ）' in food_labels, food_labels
        p.click('#limit29')
        assert 'ワカクサコーン' in p.inner_text('#mPickNote')
        p.click('#limit59')
        assert 'マメミート' in p.inner_text('#mPickNote')
        p.fill('#mLimit','24')
        assert not p.eval_on_selector('#mLimit','el=>el.checkValidity()')
        p.fill('#mLimit','48')
        assert p.eval_on_selector('#manual','el=>el.scrollWidth<=el.clientWidth')
        p.click('#mSubmit')
        p.reload()
        assert p.evaluate("all[0].ceiling===48")
        p.click('#rolesTab')
        p.select_option('#roleSort','kana')
        p.select_option('#roleSort','desc')
        assert '1個 103' in p.inner_text('#roleList')
        p.click('#filterToggle')
        p.check('#filterMenu input[value=untrained]')
        p.check('#filterMenu input[value=open]')
        assert '2件' in p.inner_text('#filterToggle')
        assert p.eval_on_selector('#filterMenu','el=>el.getBoundingClientRect().left>=0')
        assert 'Lv.48' in p.inner_text('#roleList')
        p.click('#filterClear')
        p.check('#filterMenu input[value=trained]')
        p.keyboard.press('Escape')
        assert p.is_hidden('#filterMenu')
        assert '該当する担当はありません' in p.inner_text('#roleList')
        p.evaluate('editMon(0)')
        p.click('#limitCurrent')
        p.fill('#mLv','30')
        assert p.is_disabled('#limit29')
        p.click('#mSubmit')
        p.reload()
        assert p.evaluate("all[0].ceiling===30 && all[0].lv===0")
        assert '上限到達' in p.inner_text('#list')

        # 図鑑番号・レベル・名前順と、並び順の保存・復元（架空データ）。
        p.click("#boxTab")
        open_header_item(p, "ボックス管理・読込")
        p.fill("#paste", "\n".join([
            "ポケモン,レベル,スキルレベル,せいかく,食材1,食材2,食材3,ニックネーム",
            "ピカチュウ,30,1,てれや,とくせんリンゴ,あったかジンジャー,とくせんエッグ,そら",
            "フシギバナ,30,1,てれや,あまいミツ,あんみんトマト,ほっこりポテト,",
            "ロコン(アローラ),50,1,てれや,ワカクサ大豆,ワカクサコーン,ほっこりポテト,",
            "フシギダネ,50,1,てれや,あまいミツ,あんみんトマト,ほっこりポテト,",
            "ロコン,10,1,てれや,ワカクサ大豆,ワカクサコーン,ほっこりポテト,",
            "フシギソウ,50,1,てれや,あまいミツ,あんみんトマト,ほっこりポテト,",
            "ピカチュウ,30,1,てれや,とくせんリンゴ,あったかジンジャー,とくせんエッグ,あお",
            "フシギダネ,20,1,てれや,あまいミツ,あんみんトマト,ほっこりポテト,そら",
            "フシギダネ,50,1,てれや,あまいミツ,あんみんトマト,ほっこりポテト,",
        ]))
        p.once("dialog", lambda d: d.accept())
        p.click("#importer button.primary")
        assert p.evaluate("all.length") == 9, p.evaluate("[all.map(x=>x.orig),err.textContent,importer.open,paste.value.length,formChoices.innerHTML]")
        rows = "[...document.querySelectorAll('#list tr')].map(r=>Number(r.dataset.i))"
        # 図鑑番号順：進化前後・フォーム違い（通常のロコンがアローラの直前）・同種はレベル降順。
        p.select_option("#sort", "dex")
        assert p.evaluate(rows) == [3, 8, 7, 5, 1, 0, 6, 4, 2], p.evaluate(rows)
        # レベル順：同レベルは図鑑番号順。
        p.select_option("#sort", "level")
        assert p.evaluate(rows) == [3, 8, 5, 2, 1, 0, 6, 7, 4], p.evaluate(rows)
        # 名前順：ニックネーム優先の五十音順、同名は図鑑番号順。
        p.select_option("#sort", "name")
        assert p.evaluate(rows) == [6, 7, 0, 5, 3, 8, 1, 4, 2], p.evaluate(rows)
        # 検索と行クリックの個体対応は従来どおり。
        p.click("#openFilter")
        p.fill("#q", "フシギダネ")
        assert p.inner_text("#filterApply") == "3匹を表示"
        p.click("#filterApply")
        assert p.evaluate(rows) == [7, 3, 8], p.evaluate(rows)
        assert "絞り込み中" in p.inner_text("#filterState")
        p.click("#openFilter")
        p.click("#boxFilterClear")
        p.click("#filterApply")
        assert p.evaluate("view.length") == 9
        p.locator('#list tr[data-i="6"] button').first.click()
        assert "あお" in p.inner_text("#info h2") and "Lv.30" in p.inner_text("#info h2")
        # 再読み込みしても並び順が復元される。
        p.reload()
        assert p.input_value("#sort") == "name"
        assert p.evaluate(rows) == [6, 7, 0, 5, 3, 8, 1, 4, 2], p.evaluate(rows)
        # 矢印ボタンで方向が切り替わり、同順位も含めてちょうど逆順になる。
        assert p.inner_text("#sortDir") == "▲"
        assert "現在：昇順" in p.locator("#sortDir").get_attribute("aria-label")
        p.click("#sortDir")
        assert p.inner_text("#sortDir") == "▼"
        assert p.evaluate(rows) == [2, 4, 1, 8, 3, 5, 0, 7, 6], p.evaluate(rows)
        # 方向は種類ごとに覚える。総合順は既定の降順のまま。
        p.select_option("#sort", "lv")
        assert p.inner_text("#sortDir") == "▼"
        lv_rows = p.evaluate(rows)
        p.click("#sortDir")
        assert p.inner_text("#sortDir") == "▲"
        assert p.evaluate(rows) == lv_rows[::-1], p.evaluate(rows)
        # 名前順に戻ると降順が保持され、再読み込み後も残る。
        p.select_option("#sort", "name")
        assert p.inner_text("#sortDir") == "▼"
        assert p.evaluate(rows) == [2, 4, 1, 8, 3, 5, 0, 7, 6], p.evaluate(rows)
        p.reload()
        assert p.input_value("#sort") == "name" and p.inner_text("#sortDir") == "▼"
        assert p.evaluate(rows) == [2, 4, 1, 8, 3, 5, 0, 7, 6], p.evaluate(rows)
        # 総合順の昇順も種類ごとに保持されている。
        p.select_option("#sort", "lv")
        assert p.inner_text("#sortDir") == "▲"
        assert p.evaluate(rows) == lv_rows[::-1], p.evaluate(rows)
        p.click("#sortDir")
        # 列ヘッダーで変えた並び順も保存され、選択中のヘッダーで方向が切り替わる。
        p.locator("#head .sortButton").first.click()
        assert p.input_value("#sort") == "i" and p.inner_text("#sortDir") == "▲"
        assert p.evaluate(rows) == list(range(9)), p.evaluate(rows)
        assert "▲" in p.locator("#head .sortButton").first.inner_text()
        assert p.locator("#head th").first.get_attribute("aria-sort") == "ascending"
        p.locator("#head .sortButton").first.click()
        assert p.inner_text("#sortDir") == "▼"
        assert p.evaluate(rows) == list(range(8, -1, -1)), p.evaluate(rows)
        assert "▼" in p.locator("#head .sortButton").first.inner_text()
        assert p.locator("#head th").first.get_attribute("aria-sort") == "descending"
        p.reload()
        assert p.input_value("#sort") == "i" and p.inner_text("#sortDir") == "▼"
        assert p.evaluate(rows) == list(range(8, -1, -1)), p.evaluate(rows)
        # 方向導入前の保存値（並び順のみ）でも既定方向で読み込める。
        p.evaluate("localStorage.removeItem(store5+':sortDirs');localStorage.setItem(store5+':sort','dex')")
        p.reload()
        assert p.input_value("#sort") == "dex" and p.inner_text("#sortDir") == "▲"
        assert p.evaluate(rows) == [3, 8, 7, 5, 1, 0, 6, 4, 2], p.evaluate(rows)
        # 不正な保存値は総合順・既定方向にフォールバックし、ボックスは壊れない。
        p.evaluate("localStorage.setItem(store5+':sort','bogus');localStorage.setItem(store5+':sortDirs','{\"lv\":\"sideways\"}')")
        p.reload()
        assert p.input_value("#sort") == "lv" and p.inner_text("#sortDir") == "▼"
        assert p.evaluate("all.length") == 9
        # #122: 最後に開いていたタブを保存し、再読み込みで復元する。
        p.click("#rolesTab")
        assert p.evaluate("localStorage.getItem(store5+':tab')") == "roles"
        p.reload()
        assert p.is_visible("#rolesPanel") and not p.is_visible("#boxPanel")
        assert p.locator("#rolesTab").get_attribute("aria-selected") == "true"
        p.click("#paramsTab")
        p.reload()
        assert p.is_visible("#paramsPanel") and not p.is_visible("#boxPanel")
        # 未知の保存値は既定のボックスタブにフォールバックし、ボックスは壊れない。
        p.evaluate("localStorage.setItem(store5+':tab','bogus')")
        p.reload()
        assert p.is_visible("#boxPanel") and p.evaluate("all.length") == 9
        # 空ボックス時は案内のあるボックスタブを優先し、保存済みタブは上書きしない。
        saved_box = p.evaluate("localStorage.getItem(store5)")
        p.evaluate("localStorage.removeItem(store5);localStorage.setItem(store5+':tab','roles')")
        p.reload()
        assert p.is_visible("#boxPanel") and p.is_visible("#emptyBox")
        assert p.evaluate("localStorage.getItem(store5+':tab')") == "roles"
        p.evaluate("v => localStorage.setItem(store5, v)", saved_box)
        p.reload()
        assert p.is_visible("#rolesPanel") and p.evaluate("all.length") == 9
        p.click("#boxTab")
        # 低重要度（並び順・お知らせ既読・タブ）の保存失敗は無言で画面内保持し、
        # 画面が壊れない（#34）。
        p.evaluate("""() => {
            const original = Storage.prototype.setItem
            Storage.prototype.setItem = function(k,v) {
                if (k.endsWith(':sort') || k.endsWith(':sortDirs') || k.endsWith(':news') || k.endsWith(':tab'))
                    throw Error('injected')
                return original.call(this,k,v)
            }
        }""")
        p.select_option("#sort", "dex")
        assert p.input_value("#sort") == "dex"
        p.click("#sortDir")
        assert p.inner_text("#sortDir") == "▼"
        p.click("#newsBell")
        assert "v0.17.23" in p.locator("#newsList article").first.inner_text()
        p.keyboard.press("Escape")
        assert p.evaluate("all.length") == 9
        assert p.evaluate("document.documentElement.scrollWidth") <= w
        # #72/#46: タイプ絞り込み（評価時の姿）と一覧出力の設定移動。
        p.evaluate("""readBox([
            'ポケモン,レベル,スキルレベル,せいかく,食材1,食材2,食材3',
            'ポッチャマ,10,1,てれや,とくせんエッグ,ふといながねぎ,あまいミツ',
            'ポッチャマ,10,1,てれや,とくせんエッグ,ふといながねぎ,あまいミツ',
        ].join('\\n'), 'TEST', 'csv', true, [], [false, true])""")
        assert p.evaluate("[evalType(all.find(x=>!x.keepForm)), evalType(all.find(x=>x.keepForm))]") == ["はがね", "みず"]
        scores = p.evaluate("all.map(x=>x.lv)")
        p.click("#openFilter")
        p.click('#typeFilters button[data-type="はがね"]')
        assert p.inner_text("#filterApply") == "1匹を表示"
        p.keyboard.press("Escape")  # 仮編集は破棄される
        assert p.evaluate("view.length") == 2
        # ×ボタン（役割絞り込みの閉じるボタンとIDが重複していないこと）と
        # 領域外クリックでも、キャンセルとして閉じて仮編集が破棄される。
        assert p.evaluate("document.querySelectorAll('#filterClose').length") == 1
        p.click("#openFilter")
        box = p.locator("#filterDialogClose").bounding_box()
        assert box["width"] >= 44 and box["height"] >= 44, box
        p.click('#typeFilters button[data-type="はがね"]')
        p.click("#filterTitle")  # ダイアログ内クリックでは閉じない
        assert p.evaluate("document.querySelector('#filterDialog').open")
        p.click("#filterDialogClose")
        assert not p.evaluate("document.querySelector('#filterDialog').open")
        assert p.evaluate("view.length") == 2
        p.click("#openFilter")
        assert p.get_attribute('#typeFilters button[data-type="はがね"]', "aria-pressed") == "false"
        p.click('#typeFilters button[data-type="はがね"]')
        p.mouse.click(5, 5)  # 領域外クリック
        assert not p.evaluate("document.querySelector('#filterDialog').open")
        assert p.evaluate("view.length") == 2
        p.click("#openFilter")
        assert p.get_attribute('#typeFilters button[data-type="はがね"]', "aria-pressed") == "false"
        p.click('#typeFilters button[data-type="はがね"]')
        p.click("#filterApply")
        assert p.evaluate("view.map(x=>x.keepForm)") == [False]
        assert p.evaluate("all.map(x=>x.lv)") == scores
        p.click("#openFilter")
        p.click('#typeFilters button[data-type="みず"]')
        p.click("#filterApply")
        assert p.evaluate("view.length") == 2
        p.evaluate("openSettings()")
        assert p.inner_text("#exportCount") == "2匹"
        with p.expect_download() as dl:
            p.click("#exportCsv")
        assert len(dl.value.path().read_text(encoding="utf-8-sig").strip().splitlines()) == 3
        p.keyboard.press("Escape")
        p.click("#openFilter")
        p.fill("#q", "存在しない名前")
        p.click("#filterApply")
        assert p.evaluate("view.length") == 0
        p.evaluate("openSettings()")
        assert p.is_disabled("#exportCsv") and p.is_disabled("#exportTsv")
        assert "0匹" in p.inner_text("#exportListNote")
        p.keyboard.press("Escape")
        p.click("#openFilter")
        p.click("#boxFilterClear")
        p.click("#filterApply")
        assert p.evaluate("view.length") == 2
        for width in (320,390,768,834,1194,1440):
            p.set_viewport_size(dict(width=width,height=900))
            assert p.is_visible("#boxToolbar") and p.is_visible("#addMon")
            assert p.evaluate("document.querySelector('.wrap').scrollWidth <= document.querySelector('.wrap').clientWidth + 1"), width
        p.set_viewport_size(dict(width=w,height=900))
        check_skill_coverage(p, w)
        check_score_guide(p, w)
        check_external_tools(p, w)
        check_role_ranks(p, w)
        check_goal_display(p, w)
        check_ui_consistency(p, w)
        check_first_ingredient_warning(p)
        if w == 390:
            check_detail_sections(p)
        check_compact_levels(p, w)
        p.evaluate("localStorage.clear()")
        assert not errors, errors
        print("PASS", w)
        p.close()
    b.close()
    server.shutdown()
