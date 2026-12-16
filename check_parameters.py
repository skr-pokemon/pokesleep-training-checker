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
