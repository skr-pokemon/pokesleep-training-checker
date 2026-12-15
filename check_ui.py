"""390px・1440pxでフォーム選択、編集、削除、保存先移行を検査。"""

from functools import partial
import json
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from shutil import which
from threading import Thread
from urllib.parse import urljoin
from playwright.sync_api import sync_playwright

handler = partial(
    SimpleHTTPRequestHandler, directory=str(Path(__file__).resolve().parent)
)
with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server, sync_playwright() as pw:
    Thread(target=server.serve_forever, daemon=True).start()
    b = pw.chromium.launch_persistent_context("", executable_path=which("chromium"))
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
        p.get_by_text("ボックス管理・読込", exact=True).click()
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
        p.locator('tr[data-i="0"] button').first.click()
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
        p.get_by_text("＋ 手動登録", exact=True).click()
        p.fill("#mFind", "フシギダネ")
        p.locator("#mChoices button").first.click()
        p.click("#mSubmit")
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
        p.evaluate("localStorage.clear()")
        assert not errors, errors
        print("PASS", w)
        p.close()
    b.close()
    server.shutdown()
