"""パラメーターの保存・初期化と移行を新しいプロファイルで検証する。"""

from functools import partial
import json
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
    browser = pw.chromium.launch(executable_path=which("chromium"))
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
    p.select_option("#ex","1")
    p.fill("#weight","80")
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
    assert p.input_value("#pot") == defaults["pot"] and p.input_value("#weight") == "80"
    p.fill("#pot","69")
    p.check("#camp")
    assert not errors, errors
    print("PASS settings, inventory, team and deletion")
    p.evaluate("openSettings()")
    p.click("#transfer summary")
    assert p.evaluate("$('settings').scrollWidth <= $('settings').clientWidth")
    p.context.grant_permissions(["clipboard-read","clipboard-write"])
    p.get_by_role("button",name="コピー",exact=True).click()
    p.wait_for_function("$('transferMsg').textContent === 'コピーしました。'")
    text = p.evaluate("navigator.clipboard.readText()")
    assert "テスト2" not in text and "resources" not in json.loads(text)
    p.check("#includeResources")
    with p.expect_download() as download:
        p.get_by_text("JSONで保存",exact=True).click()
    path = download.value.path()
    data = json.loads(path.read_text())
    assert data["resources"]["counts"][:3] == [3,0,""]
    assert data["values"] == expected
    p.once("dialog", lambda d:d.accept())
    p.evaluate("resetParameters()")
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
    p.set_input_files("#transferFile",path)
    p.wait_for_function("$('transferMsg').textContent.includes('読み込みました')")
    p.once("dialog",lambda d:d.accept())
    p.get_by_text("内容を確認して復元…",exact=True).click()
    p.reload()
    assert p.evaluate("settingValues()") == expected and p.input_value("#berryPreset") == "2"
    assert p.input_value("#g") == "3" and p.evaluate("inventory[itemKeys[0]]") == 14
    assert p.evaluate("all.length===1 && all[0].L===18")
    assert not errors, errors
    print("PASS reset, clipboard, invalid input, cancel, JSON restore")
    # 旧版の保存内容に編成・パラメーターがなくても、手持ちと所持数は失わない。
    p.evaluate("""() => {
        const saved = JSON.parse(localStorage.getItem(store5))
        delete saved.team
        localStorage.setItem(store5, JSON.stringify(saved))
        localStorage.removeItem(settingsKey)
    }""")
    p.reload()
    assert p.evaluate("settingValues()") == defaults
    assert p.input_value("#berryPreset") == "2" and p.input_value("#g") == "3"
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
    browser.close()
