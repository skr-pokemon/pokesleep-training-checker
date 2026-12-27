"""パラメーターの保存・初期化と移行を新しいプロファイルで検証する。"""

from functools import partial
import os
import json
import re
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from shutil import which
from threading import Thread
from playwright.sync_api import sync_playwright

handler = partial(
    SimpleHTTPRequestHandler, directory=str(Path(__file__).resolve().parent)
)
with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server, sync_playwright() as pw:
    Thread(target=server.serve_forever, daemon=True).start()
    browser = pw.chromium.launch(executable_path=None if os.getenv("CI") else which("chromium"))
    p = browser.new_page(viewport=dict(width=390, height=844))
    p.set_default_timeout(5000)
    errors = []
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.goto(f"http://127.0.0.1:{server.server_port}/")
    defaults = p.evaluate("settingValues()")
    assert p.evaluate("settingIds.every(id => validSetting(id,settingValues()[id]))")
    csv = ("ポケモン,レベル,スキルレベル,せいかく,食材1,食材2,食材3,ニックネーム\n"
           "ポッチャマ,15,1,さみしがり,とくせんエッグ,とくせんエッグ,あまいミツ,テスト1\n"
           "ポッチャマ,18,1,さみしがり,とくせんエッグ,とくせんエッグ,あまいミツ,テスト2")
    p.evaluate("csv=>{readBox(csv,'TEST','csv');persist5()}", csv)
    p.click("#paramsTab")
    p.fill("#pot","69")
    p.check("#camp")
    p.fill("#weeks-lapis","2")
    p.fill("#weeks-cyan-ex","2")
    p.select_option("#mode","4")
    p.fill("#days","2")
    p.fill("#g","3")
    p.fill("#shards","")
    p.select_option("#berryPreset","2")
    p.evaluate("""() => {
        $('who0').value='1'
        setMember(0)
        $('role4').value='鍋'
        setRole(4)
        inventory[itemKeys[0]]=14
        persist5()
    }""")
    expected = p.evaluate("settingValues()")
    p.reload()
    assert p.evaluate("settingValues()") == expected
    assert p.input_value("#pot") == "69" and p.is_checked("#camp")
    assert p.input_value("#shards") == "" and p.input_value("#g") == "3"
    assert p.evaluate("member(0)?.L") == 18 and p.input_value("#role4") == "鍋"
    p.once("dialog", lambda d:d.accept())
    p.evaluate("deleteMon(0)")
    p.reload()
    assert p.evaluate("member(0)?.L") == 18 and p.input_value("#who0") == "0"
    p.click("#paramsTab")
    assert p.evaluate("$('paramsPanel').scrollWidth <= $('paramsPanel').clientWidth")
    p.evaluate("resetParameters('cooking')")
    assert p.input_value("#pot") == defaults["pot"] and p.input_value("#weeks-lapis") == "2"
    p.fill("#pot","69")
    p.check("#camp")
    assert not errors, errors
    print("PASS settings, inventory, team and deletion")
    p.evaluate("openSettings()")
    assert p.is_visible("#transferText")
    assert p.evaluate("$('settings').scrollWidth <= $('settings').clientWidth")
    # 書き出し内容は開くたび全選択。個体情報を含む間はコピーできない。
    assert all(p.is_checked('#'+i) for i in
        ['exportBox','exportParameters','exportFields','exportResources','exportSort'])
    assert p.is_disabled("#exportCopy") and not p.is_disabled("#exportSave")
    assert "完全バックアップ" in p.inner_text("#exportNote")
    for i in ['exportBox','exportSort','exportResources']:
        p.uncheck('#'+i)
    assert not p.is_disabled("#exportCopy")
    assert "設定共有用" in p.inner_text("#exportNote")
    p.context.grant_permissions(["clipboard-read","clipboard-write"])
    copy = p.get_by_role("button",name="クリップボードへコピー",exact=True)
    for width in (320,390,1440):
        p.set_viewport_size(dict(width=width,height=844))
        left = p.get_by_text("JSONで保存",exact=True).bounding_box()
        right = copy.bounding_box()
        assert left["y"] == right["y"] and 0 < right["x"] - left["x"] - left["width"] <= 10
        assert p.evaluate("$('settings').scrollWidth <= $('settings').clientWidth"), width
    p.set_viewport_size(dict(width=390,height=844))
    copy.click()
    p.wait_for_function("$('exportMsg').textContent === 'コピーしました。'")
    text = p.evaluate("navigator.clipboard.readText()")
    assert "テスト2" not in text and "resources" not in json.loads(text)
    assert json.loads(text)["format"] == "sleep-checker-settings"
    p.check("#exportResources")
    with p.expect_download() as download:
        p.get_by_text("JSONで保存",exact=True).click()
    path = download.value.path()
    filename = download.value.suggested_filename
    assert re.fullmatch(r'SleepSettings_Resources_\d{8}_\d{6}\.json', filename)
    data = json.loads(path.read_text())
    assert data["appVersion"] == p.text_content("#appVersion") and data["exportedAt"]
    assert data["resources"]["counts"][:3] == [3,0,""]
    assert data["values"] == expected
    p.click("#parameterReset summary")
    p.once("dialog", lambda d:d.dismiss())
    p.click("#parameterReset button")
    assert p.evaluate("settingValues()") == expected
    p.once("dialog", lambda d:d.accept())
    p.click("#parameterReset button")
    assert "初期化しました" in p.inner_text("#resetMessage")
    assert p.evaluate("settingValues()") == defaults
    assert p.evaluate("inventory[itemKeys[0]]") == 14 and p.input_value("#g") == "3"
    p.evaluate("()=>{inventory[itemKeys[0]]=0;$('g').value='8';persist5()}")
    data["resources"]["counts"][1] = -2
    p.fill("#transferText",json.dumps(data))
    p.evaluate("restoreTransfer()")
    assert "正しくありません" in p.inner_text("#transferMsg")
    assert p.evaluate("settingValues()") == defaults and p.input_value("#g") == "8"
    p.fill("#transferText",text)
    p.once("dialog",lambda d:d.dismiss())
    p.evaluate("restoreTransfer()")
    assert p.evaluate("settingValues()") == defaults
    p.once("dialog",lambda d:d.accept())
    p.evaluate("restoreTransfer()")
    assert p.evaluate("settingValues()") == expected and p.input_value("#g") == "8"
    p.set_input_files("#transferFile",dict(name=filename,mimeType="application/json",buffer=path.read_bytes()))
    p.wait_for_function("$('transferMsg').textContent.includes('読み込みました')")
    p.once("dialog",lambda d:d.accept())
    p.get_by_text("内容を確認して復元…",exact=True).click()
    p.reload()
    assert p.evaluate("settingValues()") == expected and p.input_value("#berryPreset") == "2"
    assert p.input_value("#g") == "3" and p.evaluate("inventory[itemKeys[0]]") == 14
    assert p.evaluate("all.length===1 && all[0].L===18")
    assert not errors, errors
    print("PASS reset, clipboard, invalid input, cancel, JSON restore")
    def drop(zone, names, body):
        p.evaluate("""([id,names,body])=>{
            const dt = new DataTransfer()
            for (const name of names) dt.items.add(new File([body],name))
            const zone = $(id+'Drop')
            for (const type of ['dragover','drop']) {
                const e = new DragEvent(type,{dataTransfer:dt,bubbles:true,cancelable:true})
                zone.dispatchEvent(e)
                if (!e.defaultPrevented || zone.classList.contains('dragging') !== (type==='dragover'))
                    throw Error(type)
            }
        }""",[zone,names,body])

    p.evaluate("openSettings()")
    assert p.is_visible("#transferText")
    for files in [["a.png"],["a.json","b.json"]]:
        drop("transferFile",files,text)
        assert "1つ" in p.inner_text("#transferMsg")
    legacy = json.loads(text)
    del legacy["exportedAt"], legacy["appVersion"]
    drop("transferFile",["test.JSON"],json.dumps(legacy))
    p.wait_for_function("$('transferMsg').textContent.includes('読み込みました')")
    dialogs = []
    p.once("dialog",lambda d:(dialogs.append(d.message),d.accept()))
    p.evaluate("restoreTransfer()")
    assert "不明" in dialogs[0] and "復元しました" in p.inner_text("#transferMsg")
    p.evaluate("$('settings').close()")
    p.evaluate("$('importer').showModal()")
    drop("file",["box.csv"],csv)
    p.wait_for_function("$('paste').value.includes('ポッチャマ')")
    assert p.evaluate("all.length") == 1
    p.evaluate("$('importer').close()")
    p.evaluate("openStock()")
    p.click("#csvTab")
    p.once("dialog",lambda d:d.accept())
    drop("stockFile",["stock.tsv"],"コイル\t42")
    p.wait_for_function("inventory.コイル===42")
    p.evaluate("$('stock').close()")
    for fn,ext in [('save()','csv'),('save(true)','tsv')]:
        with p.expect_download() as result:
            p.evaluate(fn)
        assert re.search(r'_\d{8}_\d{6}\.'+ext+'$', result.value.suggested_filename)
    # 完全バックアップ書き出し（#4 PR1）。旧形式の書き出し導線は無い。
    assert p.evaluate("typeof backupBox === 'undefined' && typeof saveStock === 'undefined'")
    assert not p.get_by_text("一覧をTXT保存",exact=True).count()
    assert not p.get_by_text("在庫CSVを保存",exact=True).count()
    assert not p.get_by_text("パラメーターのみ移行",exact=True).count()
    p.evaluate("openSettings()")
    assert p.get_by_text("JSONで書き出す内容",exact=True).is_visible()
    with p.expect_download() as result:
        p.get_by_text("JSONで保存",exact=True).click()
    assert re.fullmatch(r'SleepBackup_\d{8}_\d{6}\.json', result.value.suggested_filename)
    backup = json.loads(result.value.path().read_text())
    assert backup["format"] == "sleep-checker-backup" and backup["version"] == 1
    assert backup["appVersion"] == p.text_content("#appVersion") and backup["exportedAt"]
    assert len(backup["box"]["box"]) == 1
    assert backup["resources"]["counts"][2] == ""  # ゆめのかけら空欄＝無制限
    assert backup["parameters"]["values"] == expected
    assert backup["fields"] is None  # 未設定はnull（未解放と区別）
    assert backup["sort"]["key"] in ("lv","short","long","gold","silver","delta","gap","q","i","dex","level","name")
    assert p.evaluate("data=>validBackup(data)", backup)
    assert "完全バックアップ" in p.inner_text("#exportMsg")
    # 部分選択：ボックスと並び順を外すと設定共有形式でコピーできる。
    p.uncheck("#exportBox"); p.uncheck("#exportSort")
    assert not p.is_disabled("#exportCopy")
    p.get_by_role("button",name="クリップボードへコピー",exact=True).click()
    p.wait_for_function("$('exportMsg').textContent === 'コピーしました。'")
    shared = json.loads(p.evaluate("navigator.clipboard.readText()"))
    assert shared["format"] == "sleep-checker-settings" and "box" not in shared
    assert p.evaluate("data=>validTransfer(data)", shared)
    # パラメーターも外すと部分バックアップ（個体情報なし）でコピーできる。
    p.uncheck("#exportParameters")
    p.get_by_role("button",name="クリップボードへコピー",exact=True).click()
    p.wait_for_function("navigator.clipboard.readText().then(t=>t.includes('sleep-checker-backup'))")
    partial = json.loads(p.evaluate("navigator.clipboard.readText()"))
    assert set(partial) >= {"fields","resources"} and "box" not in partial
    assert p.evaluate("data=>validBackup(data)", partial)
    # 全て外すと保存・コピーとも無効。開き直すと全選択に戻る。
    p.uncheck("#exportFields"); p.uncheck("#exportResources")
    assert p.is_disabled("#exportSave") and p.is_disabled("#exportCopy")
    p.evaluate("$('settings').close()")
    p.evaluate("openSettings()")
    assert all(p.is_checked('#'+i) for i in
        ['exportBox','exportParameters','exportFields','exportResources','exportSort'])
    assert p.is_disabled("#exportCopy") and not p.is_disabled("#exportSave")
    p.evaluate("$('settings').close()")
    p.evaluate("""()=>{
        stock5.forEach(id=>{$(id).value=9;confirmedCounts.add(id)})
        $('rateM').value=777
        $('usePile').checked=true
        inventory.ばんのうS=12
        inventory[types[0]+'M']=7
        saveSettings()
        persist5()
    }""")
    for ids,counts in [(['wipePieces'],[9,9,9,0,0,0]), (['wipeShards','wipeSpecialCandy'],[9,9,0,0,0,0])]:
        p.evaluate('openSettings()')
        p.click("#dataManagement summary")
        for key in ids:
            p.check('#'+key)
        p.once('dialog',lambda d:d.accept())
        p.click('#deleteData')
        p.reload()
        assert p.evaluate('resourceSnapshot().counts') == counts
        assert p.evaluate('stock5.map(k=>confirmedCounts.has(k))') == list(map(bool,counts))
        assert p.is_checked('#usePile') and p.input_value('#rateM') == "777"
        assert p.evaluate("inventory.コイル") == 42
    assert p.evaluate("inventory.ばんのうS===null && inventory[types[0]+'M']===null")
    print("PASS drop, legacy JSON, dated exports and selective reset")
    # 旧版の保存内容に編成・パラメーターがなくても、手持ちと所持数は失わない。
    p.evaluate("""() => {
        const saved = JSON.parse(localStorage.getItem(store5))
        delete saved.version
        delete saved.team
        localStorage.setItem(store5, JSON.stringify(saved))
        localStorage.removeItem(settingsKey)
    }""")
    p.reload()
    assert p.evaluate("settingValues()") == defaults
    assert p.input_value("#berryPreset") == "2" and p.input_value("#g") == "9"
    assert p.evaluate("all.length===1 && all[0].L===18")
    p.click("#paramsTab")
    p.evaluate("document.querySelectorAll('#paramsPanel details').forEach(d=>d.open=true)")
    for width in (320,390,1440):
        p.set_viewport_size(dict(width=width,height=900))
        assert p.evaluate("$('paramsPanel').scrollWidth <= $('paramsPanel').clientWidth"), width
    p.evaluate("() => {Storage.prototype.setItem=()=>{throw Error('unavailable')}}")
    p.fill("#pot","48")
    assert "保存できません" in p.inner_text("#settingsError")
    assert not errors, errors
    print("PASS old storage, responsive layout, unavailable storage")
    # フィールド解放状況：未設定の区別、保存・復元、設定JSON連携、初期化で消えないこと。
    ctx = browser.new_context(viewport=dict(width=390, height=844))
    q = ctx.new_page()
    q.set_default_timeout(5000)
    qerrors = []
    q.on("pageerror", lambda e: qerrors.append(str(e)))
    q.goto(f"http://127.0.0.1:{server.server_port}/")
    q.click("#paramsTab")
    assert "未設定" in q.inner_text("#fieldUnlockState")
    assert q.evaluate("exportSettings().fields === undefined")
    assert not q.is_checked("#unlock-cyan")
    q.evaluate("csv=>{readBox(csv,'TEST','csv');persist5()}", csv)
    scores = q.evaluate("all.map(p=>p.lv)")
    q.check("#unlock-cyan")
    q.check("#unlock-wakakusa-ex")
    assert "解放済み 3 / 9" in q.inner_text("#fieldUnlockState")
    q.evaluate("refresh()")
    assert q.evaluate("all.map(p=>p.lv)") == scores
    q.reload()
    q.click("#paramsTab")
    assert q.is_checked("#unlock-cyan") and q.is_checked("#unlock-wakakusa-ex")
    assert not q.is_checked("#unlock-taupe")
    exported = q.evaluate("exportSettings()")
    assert exported["fields"] == {"version":1,"unlocked":["wakakusa","cyan","wakakusa-ex"]}
    q.evaluate("openSettings()")
    assert q.is_visible("#transferText")
    q.evaluate("$('unlock-cyan').click()")
    dialogs = []
    q.once("dialog", lambda d:(dialogs.append(d.message), d.accept()))
    q.fill("#transferText", json.dumps(exported))
    q.evaluate("restoreTransfer()")
    assert "解放状況も上書き" in dialogs[0] and q.is_checked("#unlock-cyan")
    legacy = json.loads(json.dumps(exported))
    del legacy["fields"]
    q.evaluate("$('unlock-wakakusa-ex').click()")
    dialogs = []
    q.once("dialog", lambda d:(dialogs.append(d.message), d.accept()))
    q.fill("#transferText", json.dumps(legacy))
    q.evaluate("restoreTransfer()")
    assert "解放状況は変更しません" in dialogs[0]
    assert q.is_checked("#unlock-cyan") and not q.is_checked("#unlock-wakakusa-ex")
    invalid = json.loads(json.dumps(exported))
    invalid["fields"] = {"version":1,"unlocked":["nope"]}
    q.fill("#transferText", json.dumps(invalid))
    q.evaluate("restoreTransfer()")
    assert "正しくありません" in q.inner_text("#transferMsg")
    assert q.is_checked("#unlock-cyan") and not q.is_checked("#unlock-wakakusa-ex")
    q.evaluate("$('settings').close()")
    q.click("#allFieldsUnlocked")
    assert q.evaluate("[...document.querySelectorAll('.fieldUnlockBox')].every(b=>b.checked)")
    assert "解放済み 9 / 9" in q.inner_text("#fieldUnlockState")
    q.reload()
    q.click("#paramsTab")
    assert q.evaluate("[...document.querySelectorAll('.fieldUnlockBox')].every(b=>b.checked)")
    assert q.evaluate("$('paramsPanel').scrollWidth <= $('paramsPanel').clientWidth")
    q.evaluate("resetParameters('field')")
    assert q.evaluate("[...document.querySelectorAll('.fieldUnlockBox')].every(b=>b.checked)")
    q.once("dialog", lambda d:d.accept())
    q.evaluate("resetParameters()")
    assert q.evaluate("[...document.querySelectorAll('.fieldUnlockBox')].every(b=>b.checked)")
    # 不正な解放状況は未設定扱いにせず保持し、通常操作では上書きしない（#35 PR2）。
    q.evaluate("localStorage.setItem(store5+':fields', JSON.stringify({version:1,unlocked:['nope']}))")
    q.reload()
    q.click("#paramsTab")
    assert q.is_visible("#protectedNotice")
    assert "保持" in q.inner_text("#fieldUnlockState")
    assert q.evaluate("exportSettings().fields === undefined")
    q.check("#unlock-lapis")
    assert q.evaluate("localStorage.getItem(store5+':fields')") == \
        '{"version":1,"unlocked":["nope"]}'
    # 明示的な破棄でのみ、画面の解放状況で上書きできる。
    q.once("dialog", lambda d:d.accept())
    q.click("#protectedDiscard-fields")
    assert not q.is_visible("#protectedNotice")
    # 累積チェック：初回操作で以前が入り、外すと以降も外れる。
    assert q.is_checked("#unlock-lapis")
    for fid in ("cyan", "taupe", "snowdrop", "lapis"):
        assert q.is_checked(f"#unlock-{fid}"), fid
    for fid in ("old-gold", "amber", "wakakusa-ex", "cyan-ex"):
        assert not q.is_checked(f"#unlock-{fid}"), fid
    assert "解放済み 5 / 9" in q.inner_text("#fieldUnlockState")
    q.reload()
    q.click("#paramsTab")
    assert q.is_checked("#unlock-lapis") and q.is_checked("#unlock-cyan")
    q.uncheck("#unlock-lapis")
    assert not q.is_checked("#unlock-lapis") and q.is_checked("#unlock-snowdrop")
    assert "解放済み 4 / 9" in q.inner_text("#fieldUnlockState")
    # シアンEXの連動：チェックでシアン以前が入り、シアンを外すとシアンEXも外れる。
    q.uncheck("#unlock-cyan")
    assert not q.is_checked("#unlock-taupe") and not q.is_checked("#unlock-snowdrop")
    assert "解放済み 1 / 9" in q.inner_text("#fieldUnlockState")
    q.check("#unlock-cyan-ex")
    assert q.is_checked("#unlock-cyan") and q.is_checked("#unlock-cyan-ex")
    assert not q.is_checked("#unlock-taupe")
    assert "解放済み 3 / 9" in q.inner_text("#fieldUnlockState")
    q.uncheck("#unlock-cyan")
    assert not q.is_checked("#unlock-cyan-ex")
    assert "解放済み 1 / 9" in q.inner_text("#fieldUnlockState")
    # 穴のある保存値は一番先の解放済みまで正規化して表示・保存する。
    q.evaluate("localStorage.setItem(store5+':fields', JSON.stringify({version:1,unlocked:['lapis','cyan-ex']}))")
    q.reload()
    q.click("#paramsTab")
    for fid in ("cyan", "taupe", "snowdrop", "lapis", "cyan-ex"):
        assert q.is_checked(f"#unlock-{fid}"), fid
    assert not q.is_checked("#unlock-old-gold")
    assert "解放済み 6 / 9" in q.inner_text("#fieldUnlockState")
    assert q.evaluate("JSON.parse(localStorage.getItem(store5+':fields')).unlocked") == [
        "wakakusa", "cyan", "taupe", "snowdrop", "lapis", "cyan-ex"]
    # 穴のある設定JSONも読み込み時に正規化する。
    holed = json.loads(json.dumps(exported))
    holed["fields"] = {"version":1, "unlocked":["cyan-ex"]}
    q.evaluate("openSettings()")
    assert q.is_visible("#transferText")
    dialogs = []
    q.once("dialog", lambda d:(dialogs.append(d.message), d.accept()))
    q.fill("#transferText", json.dumps(holed))
    q.evaluate("restoreTransfer()")
    assert q.is_checked("#unlock-cyan") and q.is_checked("#unlock-cyan-ex")
    assert not q.is_checked("#unlock-taupe")
    assert "解放済み 3 / 9" in q.inner_text("#fieldUnlockState")
    assert q.evaluate("exportSettings().fields.unlocked") == ["wakakusa", "cyan", "cyan-ex"]
    assert not qerrors, qerrors
    print("PASS field unlock storage, transfer and reset")
    # #13 週割り振り：合計表示、未解放警告、EX好物の出し分けと
    # シアンEXメインの候補制限、保存・復元、旧形式JSONの変換、
    # 標準に戻すで全て0（解放状況は残る）。
    q.evaluate("$('settings').close()")
    assert "未割り振り" in q.inner_text("#fieldPlanTotal")
    assert q.inner_text("#fieldPlanWarn") == ""
    assert not q.is_visible("#favOptions-cyan-ex")
    q.fill("#weeks-lapis","2")
    q.fill("#weeks-cyan-ex","2")
    assert "合計 4 週" in q.inner_text("#fieldPlanTotal")
    # #13 PR2：未指定分は一様抽選の期待値で評価する旨の注意書き。
    assert "一様に抽選される前提の期待値" in q.inner_text("#playStyle")
    assert "ラピス" in q.inner_text("#fieldPlanWarn")  # 未解放は警告のみ
    assert q.is_visible("#favOptions-cyan-ex")
    main_options = q.evaluate(
        "[...$('fav-cyan-ex-main').options].map(o=>o.value)")
    assert main_options == ["", "オレンのみ", "シーヤのみ", "モモンのみ"], main_options
    # 好物未指定時はボックス上部にも抽選期待値の補足が付く。
    assert "（好物は抽選期待値）" in q.inner_text("#boxConditions")
    q.select_option("#fav-cyan-ex-main", "オレンのみ")
    # 部分指定でも補足が残る。
    assert "（好物指定・未指定分は抽選期待値）" in q.inner_text("#boxConditions")
    # 重複指定の警告は好物選択欄の直下にも表示される。
    q.select_option("#fav-cyan-ex-sub1", "オレンのみ")
    assert "未指定として" in q.inner_text("#favWarn-cyan-ex")
    q.select_option("#fav-cyan-ex-sub1", "ヒメリのみ")
    assert q.inner_text("#favWarn-cyan-ex") == ""
    q.select_option("#fav-cyan-ex-sub2", "キーのみ")
    # 3種確定指定時は補足が消える。
    assert "抽選期待値" not in q.inner_text("#boxConditions")
    q.reload()
    q.click("#paramsTab")
    assert q.input_value("#weeks-lapis") == "2"
    assert q.input_value("#fav-cyan-ex-main") == "オレンのみ"
    assert "ラピス2週・シアンEX2週" in q.inner_text("#boxConditions")
    # 旧形式の設定JSON（従来項目）は週割り振りへ変換して復元する。
    legacy_plan = q.evaluate("exportSettings()")
    for key in [k for k in legacy_plan["values"]
                if k.startswith(("weeks-", "fav-"))]:
        del legacy_plan["values"][key]
    legacy_plan["values"].update({
        "field": "3", "ex": "2", "weight": "50",
        "mainB": "シーヤのみ", "sub1": "ヒメリのみ", "sub2": "キーのみ"})
    q.fill("#weeks-lapis", "0")
    q.fill("#weeks-cyan-ex", "0")
    q.evaluate("openSettings()")
    q.once("dialog", lambda d: d.accept())
    q.fill("#transferText", json.dumps(legacy_plan))
    q.evaluate("restoreTransfer()")
    assert q.input_value("#weeks-lapis") == "2"
    assert q.input_value("#weeks-cyan-ex") == "2"
    assert q.input_value("#fav-cyan-ex-main") == "シーヤのみ"
    q.evaluate("$('settings').close()")
    q.evaluate("resetParameters('field')")
    assert q.input_value("#weeks-lapis") == "0"
    assert q.input_value("#weeks-cyan-ex") == "0"
    assert q.is_checked("#unlock-cyan")  # 解放状況は消えない
    assert not qerrors, qerrors
    print("PASS field week allocation, warning and legacy conversion")
    # #29 かけら予算厳守：既定オン、保存・復元、旧形式JSONはオン、
    # 不正な型は全体拒否、spending初期化で既定オンに戻る。
    q.evaluate("$('settings').close()")
    q.click("#paramsTab")
    q.evaluate("resetParameters('spending')")
    assert q.is_checked("#strictShards")
    q.uncheck("#strictShards")
    q.reload()
    q.click("#paramsTab")
    assert not q.is_checked("#strictShards")
    exported = q.evaluate("exportSettings()")
    assert exported["values"]["strictShards"] is False
    legacy = json.loads(json.dumps(exported))
    del legacy["values"]["strictShards"]
    q.evaluate("openSettings()")
    assert q.is_visible("#transferText")
    dialogs = []
    q.once("dialog", lambda d:(dialogs.append(d.message), d.accept()))
    q.fill("#transferText", json.dumps(legacy))
    q.evaluate("restoreTransfer()")
    assert "復元しました" in q.inner_text("#transferMsg")
    assert q.is_checked("#strictShards")
    q.evaluate("$('settings').close()")
    q.uncheck("#strictShards")
    invalid = json.loads(json.dumps(exported))
    invalid["values"]["strictShards"] = "yes"
    q.evaluate("openSettings()")
    assert q.is_visible("#transferText")
    q.fill("#transferText", json.dumps(invalid))
    q.evaluate("restoreTransfer()")
    assert "正しくありません" in q.inner_text("#transferMsg")
    assert not q.is_checked("#strictShards")
    q.evaluate("$('settings').close()")
    q.evaluate("resetParameters('spending')")
    assert q.is_checked("#strictShards")
    assert not qerrors, qerrors
    print("PASS strict shard budget storage, legacy JSON and reset")
    # #14 ブースト使用上限：保存・復元、設定JSON往復、旧形式JSONは未設定、
    # 不正な型は全体拒否、種類・日数変更で丸め、spending初期化で未設定に戻る。
    q.evaluate("resetParameters('spending')")
    q.select_option("#mode","4")
    q.fill("#days","7")
    q.click("#boxTab")
    q.click("#allocation summary")
    assert q.input_value("#boostCap") == "350" and q.input_value("#boostCapRange") == "350"
    assert q.is_disabled("#boostCapReset")
    assert q.evaluate("settingValues().boostCap") == ""
    q.fill("#boostCap","123")
    assert q.input_value("#boostCapRange") == "123"
    assert not q.is_disabled("#boostCapReset")
    q.reload()
    assert q.input_value("#boostCap") == "123"
    assert q.evaluate("settingValues().boostCap") == "123"
    exported = q.evaluate("exportSettings()")
    assert exported["values"]["boostCap"] == "123"
    # #61案B クイック切替は保存項目を増やさず、mode / days を共有する。
    assert not any(k.endswith("Quick") for k in exported["values"])
    assert q.evaluate("settingIds.filter(k=>k.endsWith('Quick'))") == []
    assert q.input_value("#modeQuick") == "4" and q.input_value("#daysQuick") == "7"
    # 設定JSON往復：上限を変えてから復元すると書き出し時点に戻る。
    q.click("#allocation summary")
    q.fill("#boostCap","10")
    assert q.input_value("#boostCap") == "10"
    q.evaluate("openSettings()")
    assert q.is_visible("#transferText")
    dialogs = []
    q.once("dialog", lambda d:(dialogs.append(d.message), d.accept()))
    q.fill("#transferText", json.dumps(exported))
    q.evaluate("restoreTransfer()")
    assert "設定" + str(len(exported["values"])) + "項目" in dialogs[0]
    assert "復元しました" in q.inner_text("#transferMsg")
    assert q.input_value("#boostCap") == "123"
    # 旧形式JSON（strictShards・boostCapなし）は既定オン・未設定として読み込む。
    legacy = json.loads(json.dumps(exported))
    del legacy["values"]["strictShards"], legacy["values"]["boostCap"]
    dialogs = []
    q.once("dialog", lambda d:(dialogs.append(d.message), d.accept()))
    q.fill("#transferText", json.dumps(legacy))
    q.evaluate("restoreTransfer()")
    assert "設定" + str(len(legacy["values"])) + "項目" in dialogs[0]
    assert "復元しました" in q.inner_text("#transferMsg")
    assert q.is_checked("#strictShards")
    assert q.evaluate("settingValues().boostCap") == ""
    assert q.input_value("#boostCap") == "350" and q.is_disabled("#boostCapReset")
    # 不正な型・範囲外は全体を拒否し、何も変更しない。
    q.evaluate("$('settings').close()")
    q.fill("#boostCap","123")
    for bad in (123, "3501", "1.5"):
        invalid = json.loads(json.dumps(exported))
        invalid["values"]["boostCap"] = bad
        q.evaluate("openSettings()")
        assert q.is_visible("#transferText")
        q.fill("#transferText", json.dumps(invalid))
        q.evaluate("restoreTransfer()")
        assert "正しくありません" in q.inner_text("#transferMsg"), bad
        assert q.input_value("#boostCap") == "123"
        q.evaluate("$('settings').close()")
    # #35：未知の将来版・余分なキー・確認済み資源の重複は全体を拒否し、
    # 何も変更しない。旧形式互換は上の strictShards・boostCap なしで確認済み。
    item_keys = q.evaluate("itemKeys")
    for mutate in (
        lambda d: d.update(version=2),
        lambda d: d.update(extra=1),
        lambda d: d["values"].update(extra="1"),
        lambda d: d["values"].pop("pot"),
        lambda d: d.update(resources={
            "counts":[0,0,"",0,0,0],"confirmedCounts":["g","g"],
            "items":{k:None for k in item_keys}}),
    ):
        invalid = json.loads(json.dumps(exported))
        mutate(invalid)
        q.evaluate("openSettings()")
        assert q.is_visible("#transferText")
        q.fill("#transferText", json.dumps(invalid))
        q.evaluate("restoreTransfer()")
        # 未知版は #4 PR2 で専用の案内文になった。
        msg = q.inner_text("#transferMsg")
        assert "正しくありません" in msg or "新しい形式" in msg, msg
        assert q.input_value("#boostCap") == "123"
        q.evaluate("$('settings').close()")
    print("PASS schema rejection for unknown version and extra keys")
    # 日数を減らして設定枠が上限を下回ると保存値が丸められ、
    # 日数を戻しても保存値はそのまま維持される。
    q.fill("#boostCap","300")
    q.click("#paramsTab")
    q.fill("#days","2")
    assert q.input_value("#boostCap") == "100"
    assert q.evaluate("settingValues().boostCap") == "100"
    q.fill("#days","7")
    assert q.input_value("#boostCap") == "100"
    q.reload()
    # #122: パラメータータブが復元される。配分案のあるボックスへ戻る。
    assert q.is_visible("#paramsPanel")
    assert q.input_value("#boostCap") == "100"
    q.click("#boxTab")
    # 「設定枠に戻す」で未設定に戻り、リロード後も未設定のまま。
    q.click("#allocation summary")
    q.click("#boostCapReset")
    assert q.input_value("#boostCap") == "350" and q.is_disabled("#boostCapReset")
    assert q.evaluate("settingValues().boostCap") == ""
    q.reload()
    assert q.input_value("#boostCap") == "350"
    assert q.evaluate("settingValues().boostCap") == ""
    # spending初期化でも未設定に戻る（種類も「使用しない」に戻り無効化）。
    q.click("#allocation summary")
    q.fill("#boostCap","50")
    q.evaluate("resetParameters('spending')")
    assert q.evaluate("settingValues().boostCap") == ""
    assert q.input_value("#boostCap") == "0" and q.is_disabled("#boostCap")
    assert q.is_disabled("#boostCapRange") and q.is_disabled("#boostCapReset")
    assert not qerrors, qerrors
    print("PASS boost cap storage, legacy JSON, clamp and reset")
    ctx.close()
    # 複数キー更新の途中失敗（#34）：復元・初期化で2番目の書き込みだけ
    # 失敗させても、保存済みデータは更新前にそろい、成功表示は出ない。
    ctx = browser.new_context(viewport=dict(width=390, height=844))
    r = ctx.new_page()
    r.set_default_timeout(5000)
    rerrors = []
    r.on("pageerror", lambda e: rerrors.append(str(e)))
    r.goto(f"http://127.0.0.1:{server.server_port}/")
    r.evaluate("csv=>{readBox(csv,'TEST','csv');persist5()}", csv)
    r.click("#paramsTab")
    r.fill("#pot","69")
    r.check("#unlock-cyan")
    exported = r.evaluate("exportSettings()")
    assert exported["fields"]["unlocked"] == ["wakakusa","cyan"]
    r.fill("#pot","48")
    r.evaluate("$('unlock-taupe').click()")
    r.select_option("#berryPreset","2")
    r.evaluate("""()=>{$('role4').value='鍋';$('g').value='9'
        confirmedCounts.add('g');inventory[itemKeys[0]]=14
        persist5();saveSettings()}""")
    exported["resources"] = {
        "counts":[7,0,"",0,0,0],"confirmedCounts":["g"],
        "items":{k:(33 if i == 0 else None)
                 for i,k in enumerate(r.evaluate("itemKeys"))}}
    screen_before = r.evaluate("""({values:settingValues(),policies:readPolicies(),
        roles:roleDefaults.map((_,i)=>chosenRole(i)),
        who:roleDefaults.map((_,i)=>$('who'+i).value),
        fields:fieldUnlockData(),resources:resourceSnapshot(),
        scores:all.map(p=>p.lv)})""")
    snapshot = r.evaluate(
        "[store5,settingsKey,store5+':fields'].map(k=>localStorage.getItem(k))")
    # キャンセルでは画面・保存とも一切変わらない（#36）。
    r.evaluate("openSettings()")
    assert r.is_visible("#transferText")
    r.fill("#transferText", json.dumps(exported))
    r.once("dialog", lambda d:d.dismiss())
    r.evaluate("restoreTransfer()")
    assert "キャンセル" in r.inner_text("#transferMsg")
    assert r.evaluate("""({values:settingValues(),policies:readPolicies(),
        roles:roleDefaults.map((_,i)=>chosenRole(i)),
        who:roleDefaults.map((_,i)=>$('who'+i).value),
        fields:fieldUnlockData(),resources:resourceSnapshot(),
        scores:all.map(p=>p.lv)})""") == screen_before
    assert r.evaluate(
        "[store5,settingsKey,store5+':fields'].map(k=>localStorage.getItem(k))") == snapshot
    r.evaluate("""() => {
        const original = Storage.prototype.setItem
        let calls = 0
        Storage.prototype.setItem = function(k,v) {
            if (++calls === 2) throw Error('injected')
            return original.call(this,k,v)
        }
        window.restoreSetItem = () => { Storage.prototype.setItem = original }
    }""")
    r.once("dialog", lambda d:d.accept())
    r.evaluate("restoreTransfer()")
    r.evaluate("restoreSetItem()")
    msg = r.inner_text("#transferMsg")
    assert "保存できませんでした" in msg and "画面も復元前の状態に戻しました" in msg, msg
    # 保存失敗直後、再読み込み前でも画面値・順位が復元前に戻っている（#36）。
    assert r.evaluate("""({values:settingValues(),policies:readPolicies(),
        roles:roleDefaults.map((_,i)=>chosenRole(i)),
        who:roleDefaults.map((_,i)=>$('who'+i).value),
        fields:fieldUnlockData(),resources:resourceSnapshot(),
        scores:all.map(p=>p.lv)})""") == screen_before
    assert r.input_value("#pot") == "48" and r.input_value("#g") == "9"
    assert r.is_checked("#unlock-taupe") and r.input_value("#role4") == "鍋"
    assert r.evaluate(
        "[store5,settingsKey,store5+':fields'].map(k=>localStorage.getItem(k))") == snapshot
    r.reload()
    assert r.input_value("#pot") == "48"
    r.click("#paramsTab")
    assert r.is_checked("#unlock-taupe")
    assert r.input_value("#berryPreset") == "2" and r.input_value("#role4") == "鍋"
    # 全パラメーター初期化（設定＋本体）でも途中失敗時は更新前に戻る。
    screen_before = r.evaluate("""({values:settingValues(),policies:readPolicies(),
        roles:roleDefaults.map((_,i)=>chosenRole(i)),
        who:roleDefaults.map((_,i)=>$('who'+i).value),
        scores:all.map(p=>p.lv)})""")
    snapshot = r.evaluate("[store5,settingsKey].map(k=>localStorage.getItem(k))")
    r.evaluate("""() => {
        const original = Storage.prototype.setItem
        let calls = 0
        Storage.prototype.setItem = function(k,v) {
            if (++calls === 2) throw Error('injected')
            return original.call(this,k,v)
        }
        window.restoreSetItem = () => { Storage.prototype.setItem = original }
    }""")
    r.once("dialog", lambda d:d.accept())
    r.evaluate("resetParameters()")
    r.evaluate("restoreSetItem()")
    msg = r.inner_text("#resetMessage")
    assert "保存できませんでした" in msg and "画面も初期化前の状態に戻しました" in msg, msg
    assert r.evaluate("""({values:settingValues(),policies:readPolicies(),
        roles:roleDefaults.map((_,i)=>chosenRole(i)),
        who:roleDefaults.map((_,i)=>$('who'+i).value),
        scores:all.map(p=>p.lv)})""") == screen_before
    assert r.evaluate("[store5,settingsKey].map(k=>localStorage.getItem(k))") == snapshot
    r.reload()
    assert r.input_value("#pot") == "48"
    # グループ別初期化（単一キー保存）でも保存失敗時は画面が戻る（#36）。
    snapshot = r.evaluate("localStorage.getItem(settingsKey)")
    r.evaluate("""() => {
        const original = Storage.prototype.setItem
        Storage.prototype.setItem = function(k,v) { throw Error('injected') }
        window.restoreSetItem = () => { Storage.prototype.setItem = original }
    }""")
    r.evaluate("resetParameters('cooking')")
    r.evaluate("restoreSetItem()")
    assert "画面も初期化前の状態に戻しました" in r.inner_text("#settingsError")
    assert r.input_value("#pot") == "48"
    assert r.evaluate("localStorage.getItem(settingsKey)") == snapshot
    # 反映途中の例外でも画面と保存は復元前に戻る（#36）。
    exported["values"]["pot"] = "69"
    snapshot = r.evaluate(
        "[store5,settingsKey,store5+':fields'].map(k=>localStorage.getItem(k))")
    r.evaluate("""() => {
        const original = refresh
        let calls = 0
        window.refresh = () => {
            if (++calls === 1) throw Error('injected')
            return original()
        }
        window.restoreRefresh = () => { window.refresh = original }
    }""")
    r.evaluate("openSettings()")
    assert r.is_visible("#transferText")
    r.fill("#transferText", json.dumps(exported))
    r.once("dialog", lambda d:d.accept())
    r.evaluate("restoreTransfer()")
    r.evaluate("restoreRefresh()")
    msg = r.inner_text("#transferMsg")
    assert "復元できませんでした" in msg and "復元前の状態に戻しました" in msg, msg
    assert r.input_value("#pot") == "48"
    assert r.evaluate(
        "[store5,settingsKey,store5+':fields'].map(k=>localStorage.getItem(k))") == snapshot
    assert not rerrors, rerrors
    print("PASS multi-key rollback on restore and reset")
    ctx.close()
    # 完全バックアップの復元（#4 PR2）：往復・部分選択・キャンセル・
    # 不正形式・未知版・取り違え・保持中ブロック・保存失敗の両復帰。
    ctx = browser.new_context(viewport=dict(width=390, height=844))
    t = ctx.new_page()
    t.set_default_timeout(5000)
    terrors = []
    t.on("pageerror", lambda e: terrors.append(str(e)))
    t.goto(f"http://127.0.0.1:{server.server_port}/")
    t.evaluate("csv=>{readBox(csv,'TEST','csv');persist5()}", csv)
    t.click("#paramsTab")
    t.fill("#pot", "69")
    t.check("#unlock-cyan")
    t.evaluate("""() => {
        const first = all.find(p=>p.i===0)
        first.pick = first.target; first.keepForm = true; first.levelLimit = 59
        $('who0').value = '1'; setMember(0)
        $('role4').value = '鍋'; setRole(4)
        $('g').value = '3'; confirmedCounts.add('g'); $('shards').value = ''
        inventory[itemKeys[0]] = 14; inventory[itemKeys[1]] = 0
        $('sort').value = 'dex'; sortDirs = {dex:'desc'}; saveSort()
        saveSettings(); persist5()
    }""")
    backup = t.evaluate("exportBackup()")
    assert t.evaluate("data=>validBackup(data)", backup)
    # 別プロファイル相当へ完全バックアップを復元する往復。
    ctx2 = browser.new_context(viewport=dict(width=390, height=844))
    u = ctx2.new_page()
    u.set_default_timeout(5000)
    u.goto(f"http://127.0.0.1:{server.server_port}/")
    assert u.evaluate("all.length") == 0
    u.evaluate("openSettings()")
    u.fill("#transferText", json.dumps(backup))
    dialogs = []
    u.once("dialog", lambda d: (dialogs.append(d.message), d.accept()))
    u.evaluate("restoreTransfer()")
    assert "完全バックアップ" in dialogs[0] and "現在 0 匹 → 復元後 2 匹" in dialogs[0]
    assert "復元しました" in u.inner_text("#transferMsg")
    assert u.evaluate("all.length") == 2
    assert u.evaluate("picks5()[0]") == backup["box"]["foodPicks"][0]
    assert u.evaluate("keepForms5()") == [True, False]
    assert u.evaluate("levelLimits5()") == [59, None]
    assert u.evaluate("member(0)?.L") == 18 and u.input_value("#role4") == "鍋"
    assert u.input_value("#pot") == "69" and u.input_value("#g") == "3"
    assert u.input_value("#shards") == ""  # 空欄＝無制限を保持
    assert u.evaluate("inventory[itemKeys[0]]") == 14
    assert u.evaluate("inventory[itemKeys[1]]") == 0  # 0個で確認済み
    assert u.evaluate("inventory[itemKeys[2]]") is None  # 不明と区別
    assert u.evaluate("fieldUnlockData().unlocked") == ["wakakusa", "cyan"]
    assert u.input_value("#sort") == "dex"
    assert u.evaluate("sortDirs") == {"dex": "desc"}
    u.reload()
    assert u.evaluate("all.length") == 2 and u.input_value("#pot") == "69"
    assert u.evaluate("keepForms5()") == [True, False]
    ctx2.close()
    # 現在値を変えてから、キャンセルでは何も変わらないこと。
    t.evaluate("""() => {
        readBox('ポケモン,レベル,スキルレベル,せいかく,食材1,食材2,食材3,ニックネーム\\n' +
            'ポッチャマ,10,1,さみしがり,とくせんエッグ,とくせんエッグ,あまいミツ,別個体',
            'TEST', 'csv')
        $('pot').value = '48'; $('g').value = '9'; $('shards').value = '100'
        inventory[itemKeys[0]] = null
        $('sort').value = 'lv'; sortDirs = {}; saveSort()
        saveSettings(); persist5()
    }""")
    t.evaluate("$('unlock-taupe').click()")
    before = t.evaluate("""({n:all.length,pot:$('pot').value,g:$('g').value,
        fields:fieldUnlockData(),sort:$('sort').value})""")
    stored = t.evaluate(
        "[store5,settingsKey,store5+':fields',store5+':sort'].map(k=>localStorage.getItem(k))")
    t.evaluate("openSettings()")
    t.fill("#transferText", json.dumps(backup))
    dialogs = []
    t.once("dialog", lambda d: (dialogs.append(d.message), d.dismiss()))
    t.evaluate("restoreTransfer()")
    assert "現在 1 匹 → 復元後 2 匹" in dialogs[0]
    assert "キャンセル" in t.inner_text("#transferMsg")
    assert t.evaluate("""({n:all.length,pot:$('pot').value,g:$('g').value,
        fields:fieldUnlockData(),sort:$('sort').value})""") == before
    assert t.evaluate(
        "[store5,settingsKey,store5+':fields',store5+':sort'].map(k=>localStorage.getItem(k))") == stored
    # 不正形式・未知版・旧形式の取り違えは変更せず案内する。
    bad = json.loads(json.dumps(backup)); bad["box"]["foodPicks"].pop()
    t.fill("#transferText", json.dumps(bad))
    t.evaluate("restoreTransfer()")
    assert "正しくありません" in t.inner_text("#transferMsg")
    future = json.loads(json.dumps(backup)); future["version"] = 2
    t.fill("#transferText", json.dumps(future))
    t.evaluate("restoreTransfer()")
    assert "新しい形式" in t.inner_text("#transferMsg")
    t.fill("#transferText", csv)
    t.evaluate("restoreTransfer()")
    assert "ボックス管理・読込" in t.inner_text("#transferMsg")
    assert t.evaluate("all.length") == 1 and t.input_value("#pot") == "48"
    # 部分選択：boxだけでは現在の役割とパラメーターを保持する。
    t.evaluate("()=>{$('role4').value='自由';persist5()}")
    box_only = {k: backup[k] for k in ("format", "version", "exportedAt", "appVersion", "box")}
    t.fill("#transferText", json.dumps(box_only))
    dialogs = []
    t.once("dialog", lambda d: (dialogs.append(d.message), d.accept()))
    t.evaluate("restoreTransfer()")
    assert "保持する内容" in dialogs[0] and "現在のまま保持" in dialogs[0]
    assert t.evaluate("all.length") == 2 and t.input_value("#pot") == "48"
    assert t.input_value("#role4") == "自由"
    assert t.evaluate("keepForms5()") == [True, False]
    # fields:null は未設定へ戻し、キーも削除する。ボックスは保持。
    fields_only = {k: backup[k] for k in ("format", "version")}
    fields_only["fields"] = None
    t.fill("#transferText", json.dumps(fields_only))
    t.once("dialog", lambda d: d.accept())
    t.evaluate("restoreTransfer()")
    assert t.evaluate("fieldUnlocked") is None
    assert t.evaluate("localStorage.getItem(store5+':fields')") is None
    assert t.evaluate("all.length") == 2
    # 書き込み先が保持中なら確認ダイアログの前に止まる。
    t.evaluate("""protectStorageData('fields','フィールド解放状況','invalid',
        {[store5+':fields']:'{}'})""")
    t.fill("#transferText", json.dumps(backup))
    t.evaluate("restoreTransfer()")
    assert "保持中のデータがあるため、復元を開始できません" in t.inner_text("#transferMsg")
    assert t.evaluate("all.length") == 2 and t.input_value("#pot") == "48"
    t.evaluate("storageUnprotect(store5+':fields');renderProtectedNotice()")
    # 保存失敗（途中）では画面と保存の両方が復元前に戻る。
    before = t.evaluate("""({n:all.length,pot:$('pot').value,g:$('g').value,
        sort:$('sort').value,scores:all.map(p=>p.lv)})""")
    stored = t.evaluate(
        "[store5,settingsKey,store5+':fields',store5+':sort',store5+':sortDirs']"
        ".map(k=>localStorage.getItem(k))")
    t.evaluate("""() => {
        const original = Storage.prototype.setItem
        let calls = 0
        Storage.prototype.setItem = function(k,v) {
            if (++calls === 2) throw Error('injected')
            return original.call(this,k,v)
        }
        window.restoreSetItem = () => { Storage.prototype.setItem = original }
    }""")
    t.fill("#transferText", json.dumps(backup))
    t.once("dialog", lambda d: d.accept())
    t.evaluate("restoreTransfer()")
    t.evaluate("restoreSetItem()")
    msg = t.inner_text("#transferMsg")
    assert "保存できませんでした" in msg and "画面も復元前の状態に戻しました" in msg, msg
    assert t.evaluate("""({n:all.length,pot:$('pot').value,g:$('g').value,
        sort:$('sort').value,scores:all.map(p=>p.lv)})""") == before
    assert t.evaluate(
        "[store5,settingsKey,store5+':fields',store5+':sort',store5+':sortDirs']"
        ".map(k=>localStorage.getItem(k))") == stored
    assert not terrors, terrors
    print("PASS full backup restore, partial sections and rollback")
    ctx.close()
    # 未知版・不正データの保持（#35 PR2）：起動しても保存値を上書きせず、
    # 控え導線を出し、明示的な破棄でのみ上書きできる。
    ctx = browser.new_context(viewport=dict(width=390, height=844))
    s = ctx.new_page()
    s.set_default_timeout(5000)
    serrors = []
    s.on("pageerror", lambda e: serrors.append(str(e)))
    s.goto(f"http://127.0.0.1:{server.server_port}/")
    s.evaluate("csv=>{readBox(csv,'TEST','csv');persist5()}", csv)
    assert s.evaluate("JSON.parse(localStorage.getItem(store5)).version") == 1
    # 未知の将来版の本体：空で開くが保存値は保持され、操作でも上書きしない。
    future = s.evaluate("""() => {
        const saved = JSON.parse(localStorage.getItem(store5))
        saved.version = 2
        const raw = JSON.stringify(saved)
        localStorage.setItem(store5, raw)
        return raw
    }""")
    s.reload()
    assert s.evaluate("all.length") == 0
    assert s.is_visible("#protectedNotice")
    assert "新しい形式" in s.inner_text("#protectedNotice")
    assert s.is_visible("#protectedExport-record")
    s.evaluate("csv=>{readBox(csv,'TEST','csv');persist5()}", csv)
    assert s.evaluate("all.length") == 2
    assert s.evaluate("localStorage.getItem(store5)") == future
    assert "保持中" in s.inner_text("#storeMsg")
    # 控えをファイルに保存できる。
    with s.expect_download() as download:
        s.click("#protectedExport-record")
    assert re.search(r'ProtectedData_\d{8}_\d{6}\.json$',
                     download.value.suggested_filename)
    # 明示的な破棄でのみ画面の内容で上書きできる。
    s.once("dialog", lambda d:d.accept())
    s.click("#protectedDiscard-record")
    assert not s.is_visible("#protectedNotice")
    assert s.evaluate("JSON.parse(localStorage.getItem(store5)).version") == 1
    s.reload()
    assert s.evaluate("all.length") == 2
    # 不正な本体（個体別配列の長さ不一致）も保持する。
    broken = s.evaluate("""() => {
        const saved = JSON.parse(localStorage.getItem(store5))
        saved.foodPicks = [null]
        const raw = JSON.stringify(saved)
        localStorage.setItem(store5, raw)
        return raw
    }""")
    s.reload()
    assert s.is_visible("#protectedNotice")
    s.evaluate("persist5()")
    assert s.evaluate("localStorage.getItem(store5)") == broken
    s.once("dialog", lambda d:d.accept())
    s.click("#protectedDiscard-record")
    assert s.evaluate("JSON.parse(localStorage.getItem(store5)).foodPicks.length") == 0
    # 未知版の設定：既定値で開くが保存値は保持され、変更でも上書きしない。
    s.evaluate("""localStorage.setItem(settingsKey,
        JSON.stringify({version:2,values:{pot:'99'}}))""")
    s.reload()
    assert s.is_visible("#protectedNotice")
    assert s.input_value("#pot") == "30"
    s.click("#paramsTab")
    s.fill("#pot", "48")
    assert s.evaluate("localStorage.getItem(settingsKey)") == \
        '{"version":2,"values":{"pot":"99"}}'
    s.once("dialog", lambda d:d.accept())
    s.click("#protectedDiscard-settings")
    assert s.evaluate("JSON.parse(localStorage.getItem(settingsKey)).version") == 1
    assert s.input_value("#pot") == "48"
    s.reload()
    assert s.input_value("#pot") == "48"
    assert not s.is_visible("#protectedNotice")
    # 保持中データがある状態では、書き込み先が保持中の復元・初期化は
    # 確認ダイアログの前に止まる。書き込み先でない保持は素通りする（#36）。
    exported = s.evaluate("exportSettings()")
    exported["fields"] = {"version":1,"unlocked":["wakakusa","cyan"]}
    s.evaluate("localStorage.setItem(store5+':fields', JSON.stringify({version:1,unlocked:['nope']}))")
    s.reload()
    assert s.is_visible("#protectedNotice")
    s.evaluate("openSettings()")
    assert s.is_visible("#transferText")
    s.fill("#transferText", json.dumps(exported))
    s.evaluate("restoreTransfer()")
    assert "保持中のデータがあるため、復元を開始できません" in s.inner_text("#transferMsg")
    assert s.input_value("#pot") == "48"
    assert s.evaluate("localStorage.getItem(store5+':fields')") == \
        '{"version":1,"unlocked":["nope"]}'
    # 解放状況なしJSONでは保持中解放状況に触れず復元できる。
    del exported["fields"]
    exported["values"]["pot"] = "69"
    s.fill("#transferText", json.dumps(exported))
    s.once("dialog", lambda d:d.accept())
    s.evaluate("restoreTransfer()")
    assert "復元しました" in s.inner_text("#transferMsg")
    assert s.input_value("#pot") == "69"
    assert s.evaluate("localStorage.getItem(store5+':fields')") == \
        '{"version":1,"unlocked":["nope"]}'
    assert s.is_visible("#protectedNotice")
    s.evaluate("$('settings').close()")
    # 設定が保持中なら全初期化・グループ別初期化とも開始前に止まる。
    s.evaluate("""localStorage.setItem(settingsKey,
        JSON.stringify({version:2,values:{pot:'99'}}))""")
    s.reload()
    assert s.is_visible("#protectedNotice")
    assert s.input_value("#pot") == "30"
    s.evaluate("resetParameters()")
    assert "保持中のデータがあるため、初期化を開始できません" in s.inner_text("#resetMessage")
    assert s.input_value("#pot") == "30"
    s.evaluate("resetParameters('cooking')")
    assert "保持中のデータがあるため、初期化を開始できません" in s.inner_text("#settingsError")
    assert s.input_value("#pot") == "30"
    assert s.evaluate("localStorage.getItem(settingsKey)") == \
        '{"version":2,"values":{"pot":"99"}}'
    assert not serrors, serrors
    print("PASS protected unknown/invalid storage data")
    ctx.close()
    browser.close()
