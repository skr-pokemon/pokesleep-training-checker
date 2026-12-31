"""実画像を含めず、端末ごとの余白・配置と日本語ラベルを再現して検査する。"""
from functools import partial
import os
import sys
import traceback

def _ci_error(exc_type, exc, tb):
    if os.getenv('CI'):
        detail = ''.join(traceback.format_exception(exc_type, exc, tb)).replace('%', '%25').replace('\r', '%0D').replace('\n', '%0A')
        print(f'::error::{detail}', flush=True)
    sys.__excepthook__(exc_type, exc, tb)

sys.excepthook = _ci_error
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from pathlib import Path
from shutil import which
from playwright.sync_api import sync_playwright

DRAW = """([tablet, scale, level, nature, skills, offset, blank, shortCard, conflict, numbers, nick, foods, skillLabel, joined61, overlap])=>{
 const c=document.createElement('canvas')
 c.width=(tablet?1311:1124)*scale
 c.height=(tablet?1888:2048)*scale
 const g=c.getContext('2d')
 g.scale(scale,scale)
 function fill(color,x,y,w,h){g.fillStyle=color;g.fillRect(x,y,w,h)}
 function write(text,x,y,size,color='#464646'){
   g.fillStyle=color
   g.font='800 '+size+'px "Noto Sans CJK JP", sans-serif'
   g.textAlign='center'
   g.textBaseline='middle'
   g.fillText(text,x,y)
 }
 fill('white',0,0,1400,2200)
 if (!blank) {
   const green='#18d56b'
   const left=tablet?175:52, width=tablet?953:1010
   const y=tablet?259:shortCard?156:148, x=tablet?353:242
   const [main,sp,capacity]=numbers || (shortCard?['1','541','10']:tablet?['3','4,236','29']:['3','4,907','30'])
   function number(text,x,y,size){
     g.font='bold '+size+'px Arial'
     g.textAlign='left'
     g.textBaseline='middle'
     g.fillStyle='#505050'
     g.fillText(text,x,y)
   }
   write('SP',x+62,y-61,22,'#ff7855')
   if(level) number(sp,tablet?445:338,y-(tablet?61:65),42)
   write('Lv.',x+17,y,24,green)
   g.font='bold 26px "Noto Sans CJK JP", sans-serif'
   g.textAlign='left'
   if(joined61) {
     // 幅の異なる2桁を空白列なしで描く。
     g.save()
     g.translate(x+43,y)
     g.scale(1.32,1)
     g.fillText(level[0],0,0)
     g.restore()
     g.fillText(level[1],x+60,y)
   } else g.fillText(level,x+43,y)
   if(level) {
     g.font='bold 32px "Noto Sans CJK JP", sans-serif'
     g.fillStyle='#464646'
     g.fillText(nick ?? (tablet?'AAA':shortCard?'ABA勇敢':''),tablet?456:345,y)
   }
   g.translate(0,offset)
   // 手本画像は不要。位置・形と未解放の濃淡を合成して比較する。
   if(foods) [...foods].forEach((item,i)=>{
     const x=tablet?[647,823,998][i]:[550,738,922][i]
     const y=tablet?30:248
     g.save()
     g.translate(x,y)
     g.fillStyle='#fffbdb'
     g.beginPath();g.arc(0,0,77,0,2*Math.PI);g.fill()
     if(i>0) g.globalAlpha=.38
     if(item==='A'){
       g.rotate(.62)
       fill('#964726',-25,-49,50,98)
       fill('#f98b46',-21,-45,42,90)
       fill('#fffccc',-14,-28,27,7)
     }
     if(item==='B'){
       g.fillStyle='#90545c'
       g.beginPath();g.ellipse(0,4,33,47,0,0,2*Math.PI);g.fill()
       g.fillStyle='#fff8df'
       g.beginPath();g.ellipse(0,4,29,42,0,0,2*Math.PI);g.fill()
     }
     if(item==='C') fill('#267b26',-47,-15,94,30)
     g.restore()
     write('x'+(i+1),x+44,y+67,20,'#aa5817')
     if(i>0) write('Lv.'+(30*i),x,y-64,23,'#aa5817')
   })
   if(overlap){
     fill('#ffffff',482,183,143,58)
     fill('#da896e',482,241,143,3)
   }
   for(const [start,title] of [[tablet?484:shortCard?732:693,'メインスキル・サブスキル'],[tablet?1480:shortCard?1784:1776,'詳細ステータス']]){
     fill(green,left,start,width,tablet?59:62)
     write(title,left+240,start+30,34,'white')
   }
   if(level){
     const capY=tablet?333:shortCard?571:531
     const mainY=tablet?679:shortCard?938:900
     g.fillStyle='#464646'
     g.textAlign='left'
     g.font='bold 39px "Noto Sans CJK JP",sans-serif'
     g.fillText(tablet?'秒ごと':shortCard?'1時間13分3秒ごと':'36分37秒ごと',tablet?726:486,tablet?199:shortCard?431:391)
     number(capacity+'個',tablet?585:486,capY,40)
     g.font='bold 32px "Noto Sans CJK JP", sans-serif'
     g.fillText(skillLabel || (tablet?'エナジーチャージS':shortCard?'げんきチャージS':'料理チャンスS'),tablet?397:288,mainY)
     number('Lv.',tablet?1011:945,mainY,32)
     number(main,tablet?1063:1000,mainY,32)
   }
   const colors=skills.map((word,i)=>{
     const j=fullSubs.indexOf(word)
     if(j<7) return i>2?'#fff5d0':'#ffdd55'
     if(j<13) return i>2?'#effaff':'#d5f4ff'
     return '#fafafa'
   })
   if(conflict) colors[1]=colors[3]='#e9f9ff'
   if(shortCard) colors.splice(0,5,'#ffe467','#fcfcfc','#fff4bf','#fff4bf','#fcfcfc')
   skills.forEach((text,i)=>{
     const center=tablet?[416,896][i%2]:[308,818][i%2]
     const top=tablet?[978,1145,1312][i>>1]:shortCard?[1237,1414,1590][i>>1]:[1258,1435,1612][i>>1]
     const w=tablet?425:451
     fill(colors[i],center-w/2,top-49,w,98)
     // iPadの右列。旧切り抜きでは右端の青い枠線が文字に混ざる。
     if(tablet && i%2) {
       fill(i===1?'#448af4':'#a2bde9',center+w/2-5,top-42,5,84)
       fill('#ffffff',center+w/2,top-42,8,84)
     }
     if(shortCard) fill('#bba899',center-w/2,top+48,w,3)
     if(i>2 || (shortCard && i>0)){
       fill('#946e54',center-w/2,top-68,146,33)
       write('Lv.'+(tablet?70:75),center-w/2+72,top-52,18,'white')
     }
     write(text,center,top,tablet?29:31,shortCard?['#733821','#c0b3b2','#c6ab80','#c6ab80','#cfc7c6'][i]:['#794025','#213258','#753f25','#9ca9b5','#bcaa83'][i])
   })
   write(nature,tablet?416:308,tablet?1680:shortCard?1995:1990,tablet?32:34)
   g.translate(0,-offset)
   fill('#ff7956',0,tablet?1710:2040,1400,220)
 }
 return c.toDataURL('image/jpeg',.9)
}"""

def test(page, args, expected, numeric=None):
    import base64
    data = base64.b64decode(page.evaluate(DRAW, args).split(',')[1])
    page.evaluate(
        "document.querySelector('#message').textContent='待機中';"
        "document.querySelector('#file').value=''"
    )
    dispatch = page.evaluate("""async jpg=>{
        const file=new File([Uint8Array.from(atob(jpg),c=>c.charCodeAt(0))],'sample.jpg',{type:'image/jpeg'})
        const dt=new DataTransfer()
        dt.items.add(file)
        const input = document.querySelector('#file')
        input.files = dt.files
        let probe = 0
        input.addEventListener('change', () => probe++, {once:true})
        const onchange = typeof input.onchange
        const dispatched = input.dispatchEvent(new Event('change',{bubbles:true}))
        return {files: dt.files.length, dispatched, probe, onchange,
                message: document.querySelector('#message').textContent}
    }""",base64.b64encode(data).decode())
    try:
        page.wait_for_function(
            "() => !['待機中', '画像を読み取っています…'].includes(document.querySelector('#message').textContent)",
            timeout=30000,
        )
    except Exception:
        state = page.evaluate(
            "() => ({message: document.querySelector('#message').textContent,"
            " file: document.querySelector('#file').value,"
            " resultsHidden: document.querySelector('#results').hidden,"
            " href: location.href, title: document.title,"
            " picks: document.querySelectorAll('.pick').length,"
            " pickClass: document.querySelector('.pick')?.className})"
        )
        print(f"::error::status-reader wait timeout state={state} dispatch={dispatch} args={args}", flush=True)
        raise
    actual = page.locator('#rows input[type=number],#rows select').evaluate_all('items=>items.map(x=>x.value)')
    if expected and expected[0]:
        extra = (numeric if numeric is not None else ['1','541','10'] if len(args)>7 and args[7]
                 else ['3','4236','29'] if args[0] else ['3','4907','30'])
        expected = expected + extra[:1]
        clock=page.locator('#duration input').evaluate_all('els=>els.map(el=>el.value)')
        want=['','',''] if args[0] else ['1','13','3'] if len(args)>7 and args[7] else ['0','36','37']
        assert clock==want,(args[:3],clock,want)
        main = 'エナジーチャージS' if args[0] else 'げんきチャージS' if len(args)>7 and args[7] else '料理チャンスS'
        if len(args)>12: main=args[12]
        assert page.input_value('#skillName') == main, (main,page.input_value('#skillName'))
        assert page.text_content('#reference') == f"SP {extra[1] or '未検出'} ／ 最大所持数 {extra[2] or '未検出'}", page.text_content('#reference')
        nick = args[10] if len(args)>10 else 'AAA' if args[0] else 'ABA勇敢' if len(args)>7 and args[7] else ''
        value = page.get_by_label('ニックネーム',exact=True).input_value()
        assert value == nick, (nick,value,args[1])
    if actual != expected:
        print(f"::error::status-reader actual={actual} expected={expected} args={args}", flush=True)
    assert actual == expected, (args,actual)
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    if expected:
        labels = page.locator('#rows select').evaluate_all('els=>els.map(el=>el.getAttribute("aria-label"))')
        assert labels[1:] == [f'サブスキル Lv.{lv}' for lv in (10,25,50,70,80)]
        assert ('iPad' if args[0] else 'iPhone') in page.inner_text('#layout')
    else:
        assert '見出し' in page.inner_text('#message')

handler = partial(SimpleHTTPRequestHandler, directory=str(Path(__file__).resolve().parents[1]))

def ci_browser_env():
    # CIでは汎用フォント名の解決先を合成画像と同じ書体にそろえる。
    if not os.getenv('CI'):
        return None
    import tempfile
    aliases = ''.join(
        f'<match target="pattern"><test qual="any" name="family"><string>{name}</string></test>'
        '<edit name="family" mode="assign" binding="strong"><string>Noto Sans CJK JP</string></edit></match>'
        for name in ('sans-serif', 'Arial', 'Verdana', 'system-ui')
    )
    config = ('<?xml version="1.0"?><!DOCTYPE fontconfig SYSTEM "fonts.dtd"><fontconfig>'
              '<include ignore_missing="yes">/etc/fonts/fonts.conf</include>'
              f'{aliases}</fontconfig>')
    with tempfile.NamedTemporaryFile('w', suffix='.conf', delete=False) as f:
        f.write(config)
        path = f.name
    return {**os.environ, 'FONTCONFIG_FILE': path}

with ThreadingHTTPServer(('127.0.0.1',0),handler) as server, sync_playwright() as pw:
    Thread(target=server.serve_forever,daemon=True).start()
    browser = pw.chromium.launch(executable_path=None if os.getenv('CI') else which('chromium'), env=ci_browser_env())
    page = browser.new_page()
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(f'http://127.0.0.1:{server.server_port}/status-reader/')
    for width in (320,390,1024):
        page.set_viewport_size(dict(width=width,height=844))
        for tablet, lv, nature, words in [
            (True,'60','やんちゃ','睡眠EXPボーナス おてつだいスピードM 食材確率アップS 食材確率アップM げんき回復ボーナス'),
            (False,'65','さみしがり','おてつだいボーナス きのみの数S スキル確率アップM おてつだいスピードM スキル確率アップS')
        ]:
            skills = words.split()
            for scale,shift in [(1,0),(.72,-65)]:
                test(page,[tablet,scale,lv,nature,skills,max(shift,-10) if tablet else shift,False],[lv,nature,*skills])
                if tablet:
                    assert 'ゴローニャ' in page.inner_text('#matches')
                    assert '未確定' in page.inner_text('#summary')
                    for unlock in (25,70):
                        crop = page.get_by_label(f'サブスキル Lv.{unlock}', exact=True).locator('../canvas')
                        # 全高にわたる枠線や文字切れが左右端にないこと。
                        assert crop.evaluate("""c=>{
                          const ctx=c.getContext('2d')
                          return [0,c.width-8].every(x=>ctx.getImageData(x,0,8,c.height)
                            .data.every((v,i)=>i%4!==1 || v>205))
                        }""")
        # 短いスキル説明と未解放4枠。見出しから各枠までの間隔が異なる。
        skills = 'ゆめのかけらボーナス おてつだいスピードS きのみの数S 睡眠EXPボーナス スキル確率アップS'.split()
        for scale,shift in [(1,0),(.72,-65)]:
            test(page,[False,scale,'14','ゆうかん',skills,shift,False,True],['14','ゆうかん',*skills])
        assert 'アーボ' in page.inner_text('#speciesPanel')
        assert not page.locator('#basis').evaluate('el=>el.open')
        page.locator('#basis summary').click()
        assert '9件 → 2件' in page.inner_text('#timeStatus')
        assert 'ミニリュウ' in page.inner_text('#matches')
        page.get_by_label('秒',exact=True).fill('57')
        assert '元の候補' in page.inner_text('#timeStatus')
        assert '9件' in page.inner_text('#summary')
        page.get_by_label('秒',exact=True).fill('3')
        assert '9件 → 2件' in page.inner_text('#timeStatus')
        assert page.input_value('#capacityInput')=='10'
        page.click('#noCapacity')
        assert 'とおてつだい時間' in page.inner_text('#summary')
        assert 'アーボ' in page.inner_text('#matches')
        page.click('#noTime')
        assert 'のみで照合' in page.inner_text('#summary')
        assert page.is_disabled('#handoff')
        assert page.locator('#matches button').count()>9
        page.fill('#filterNames','あーぼ')
        assert set(page.locator('#matches button:visible').all_text_contents())=={'アーボ','アーボック'}
        assert page.is_disabled('#handoff')
        page.fill('#filterNames','該当なし')
        assert page.is_visible('#filterEmpty')
        page.fill('#capacityInput','10')
        assert page.is_hidden('#filterEmpty') and not page.input_value('#filterNames')
        assert page.locator('#matches button').count()==9
        assert 'アーボ' in page.inner_text('#matches')
        assert '未確定' in page.inner_text('#summary')
        page.select_option('#skillName','げんきオールS')
        assert 'アーボ' not in page.inner_text('#matches')
        page.locator('#rows input[type=number]').first.fill('53')
        assert '修正済み' in page.inner_text('#rows')
        page.click('#clear')
        assert page.is_hidden('#results') and page.locator('#rows canvas').count()==0
        test(page,[False,1,'8','',[],0,True],[])
        print('PASS',width)
    # 効果名を含む表示と、種族データの短いスキル名の両方を検査する。
    assert page.evaluate('''() => {
        const keys=skill=>SpeciesCandidates.find(skill,null,1,[]).keys.join()
        return keys('おてつだいブースト')==='243,244,245'
            && keys('おてつだいブースト（みず）')==='245'
            && keys('おてつだいブースト(でんき)')==='243'
            && keys('おてつだいブースト(ほのお)')==='244'
            && keys('プレゼント(食材ゲットS)')==='225'
            && keys('オールマイティー(きのみバースト)')==='151'
            && keys('たくわえる(エナジーチャージS)')==='425,426'
            && SpeciesCandidates.skills.every(name=>keys(name))
    }''')
    labels=page.evaluate("SpeciesCandidates.skills.filter(s=>s.includes('('))")
    for i,label in enumerate(labels):
        test(page,[i%2==0,1,'14','ゆうかん',[],0,False,False,False,None,'AAA','ABA',label],
             ['14','ゆうかん']+['']*5)
        page.locator('#basis summary').click()
        page.click('#noCapacity')
        assert page.locator('#matches button').count()>0
        assert page.is_disabled('#handoff')
    print('PASS',len(labels),'special main skill labels')
    # iPadの縮小画像で末尾の1が前の数字と接する場合。
    test(page,[True,1,'61','やんちゃ',[],0,False,False,False,None,'AAA','AAA','エナジーチャージS',True],
         ['61','やんちゃ']+['']*5)
    assert page.locator('#rows input[type=number]').first.evaluate("el=>el.closest('label').classList.contains('attention')")
    # 辞書の全項目、1桁と2桁、未検出、複数の画面幅を確認する。
    natures, subs = page.evaluate('[names,fullSubs]')
    for i,nature in enumerate(natures):
        lv = str(i+1 if i<9 else 46+i)
        skills = [subs[(i+j)%len(subs)] for j in range(5)]
        test(page,[bool(i%2),.85,lv,nature,skills,-20,False],[lv,nature,*skills])
    # 水色の枠に金スキルの文字を入れて、色と文字が矛盾したときの棄却を検証。
    test(page,[True,1,'60','やんちゃ',['睡眠EXPボーナス']*5,0,False,False,True],
         ['60','やんちゃ','睡眠EXPボーナス','','睡眠EXPボーナス','','睡眠EXPボーナス'])
    assert page.inner_text('#rows').count('水色') == 2
    test(page,[True,1,'','',[],0,False],['']*8)
    assert page.locator('.attention').count() == 8
    # 固定カードと本文の数字を独立に変更し、欠落時の誤採用も確認。
    for values,expected in [
        (['8','12,345','7'],['8','12345','7']),
        (['6','987','52'],['6','987','52']),
        (['','',''],['','','']),
        (['9','1,23','18'],['','','18']),
    ]:
        test(page,[True,1,'60','やんちゃ',[],0,False,False,False,values],
             ['60','やんちゃ']+['']*5,expected)
    for nick in ('アーボ','ひかり','ABC',''):
        test(page,[False,1,'14','ゆうかん',[],0,False,True,False,None,nick],
             ['14','ゆうかん']+['']*5)
    assert page.input_value('#pattern') == ''
    for tablet,scale,pattern,expected in [
        (True,1,'AAA','AAA'), (True,.72,'AAA','AAA'),
        (False,1,'ABA','ABA'), (False,.72,'ABB','ABB'),
        (False,1,'ABC','ABC'), (False,1,'AAB',''), (False,1,'AAC',''),
        (False,1,'A-A',''),
    ]:
        args=[tablet,scale,'14','ゆうかん',[],0,False,not tablet,False,None,'AAA',pattern]
        test(page,args,['14','ゆうかん']+['']*5)
        value=page.input_value('#pattern')
        assert value==expected, (pattern,value,page.inner_text('#food'))
        assert page.locator('#food canvas').count()==3
        if pattern in ('AAB','AAC'):
            assert 'BかC' in page.inner_text('#food')
            page.select_option('#pattern',pattern)
            assert '手動選択' in page.inner_text('#food')
    # JPEG圧縮で薄くなった個体カードの縁が先頭の食材に重なる。
    for pattern in ('AAA','AAC'):
        args=[False,1,'14','ゆうかん',[],0,False,True,False,None,'AAA',pattern,'げんきチャージS',False,True]
        test(page,args,['14','ゆうかん']+['']*5)
        assert '隠れています' in page.inner_text('#food')
        assert page.input_value('#pattern') == ('AAA' if pattern=='AAA' else '')
    assert 'ポケモンの種類' in page.inner_text('#requirements')
    page.select_option('#chosen','760')
    assert page.is_disabled('#handoff')
    assert page.inner_text('#requirements').count('食材構成')==1
    page.click('#requirements button')
    assert page.evaluate("document.activeElement.id==='pattern'")
    page.select_option('#pattern','AAC')
    assert page.is_enabled('#handoff')
    page.select_option('#pattern','')
    assert page.is_disabled('#handoff')
    page.select_option('#chosen','151')
    assert page.is_enabled('#handoff')
    page.select_option('#chosen','354')
    assert page.is_disabled('#handoff')
    assert 'AAB はあったかジンジャー、AAC はあじわいキノコ' in page.inner_text('#food')
    assert page.input_value('#pattern') == ''
    # #161：種族確定後は食材構成の選択肢に略称で食材名を併記し、種族を外すと残さない。
    labels=page.evaluate("[...document.getElementById('pattern').options].map(o=>o.textContent)")
    assert 'AAB（オイル / オイル / ジンジャー）' in labels, labels
    assert 'AAC（オイル / オイル / キノコ）' in labels, labels
    page.select_option('#chosen','')
    labels=page.evaluate("[...document.getElementById('pattern').options].map(o=>o.textContent)")
    assert labels[1:] == ['AAA','AAB','AAC','ABA','ABB','ABC'], labels
    # C食材がない種族ではCを含む構成を選べないままにする。
    page.select_option('#chosen','52')
    assert page.evaluate("document.querySelector('#pattern option[value=AAC]').disabled")
    assert page.evaluate("document.querySelector('#pattern option[value=AAC]').textContent") == 'AAC（ミルク / ミルク / ―）'
    page.select_option('#chosen','354')
    # 同じ色と幅でも、四角と円の輪郭を区別する。
    assert page.evaluate('''()=>{
     const canvas=document.createElement('canvas')
     canvas.width=1000;canvas.height=160
     const ctx=canvas.getContext('2d')
     ctx.fillStyle='#fffbdb'
     ctx.fillRect(0,0,1000,160)
     ctx.fillStyle='#bf6b36'
     ctx.fillRect(455,40,80,80)
     ctx.beginPath();ctx.arc(679,80,40,0,2*Math.PI);ctx.fill()
     ctx.fillRect(823,40,80,80)
     return Ingredients.scan(ctx,{left:0,width:1000,y:80}).value
    }''') == 'ABA'
    print('PASS food patterns, partial crops, locked slots, missing icon, correction')
    assert page.locator('#extra').evaluate('el=>!el.open')
    assert page.locator('#extra input').count()==0
    for label in ('メインスキルレベル','ニックネーム'):
        field = page.get_by_label(label,exact=True)
        field.fill('4')
        assert '修正済み' in field.locator('..').inner_text()
    page.click('#clear')
    assert not page.locator('#food canvas').count()
    assert page.locator('#evidence canvas').count()==0
    assert page.evaluate('dex5.length===260 && dex5.every(k=>baseCapacity[k]>0)')
    assert page.evaluate('''() => {
        const find = SpeciesCandidates.find
        const bonus = ['最大所持数アップS','最大所持数アップM','最大所持数アップL']
        const has = (key,cap,lv,ss) => find(db[key][6],cap,lv,ss).keys.includes(key)
        for (const key of dex5) {
            for (const ribbon of [0,1,3,6,8]) {
                const cap = baseCapacity[key]+ribbon
                for (const [lv,add] of [[9,0],[10,6],[24,6],[25,18],[49,18],[50,36]]) {
                    if (!has(key,cap+add,lv,bonus)) return false
                }
            }
        }
        return find('サイコブレイク',24,5,[]).keys.join() === '150'
            && find('げんきチャージS',10,14,['ゆめのかけらボーナス']).keys.length===9
            && find('エナジーチャージS',29,60,['睡眠EXPボーナス','おてつだいスピードM','食材確率アップS']).keys.length===8
            && !has(23,12,9,[]) && !has(23,10,10,bonus)
            && has(23,16,10,[]) && !has(23,46,10,[])
            && find('サイコブレイク',999,60,[]).keys.length===0
            && !!find('',10,5,[]).reason && !!find('',null,5,[]).reason
            && find('ゆびをふる',0,5,[]).keys.includes(175)
            && find('サイコブレイク',null,NaN,[]).keys.join()==='150'
            && !!find('ゆびをふる',20,25,[bonus[0],bonus[0]]).reason
    }''')
    assert page.evaluate('''() => {
        const {find,seconds}=SpeciesCandidates
        const ekans=(t,ss=['ゆめのかけらボーナス'])=>find('げんきチャージS',10,14,ss,t,'ゆうかん')
        const speed=['おてつだいスピードS','おてつだいスピードM']
        const noCap=(time,nature='ゆうかん')=>find('げんきチャージS',NaN,14,['ゆめのかけらボーナス'],time,nature)
        const bySkill=dex5.filter(k=>db[k][6]==='げんきチャージS')
        return noCap(0).keys.join()===bySkill.join()
            && noCap(4383).used && noCap(4383).keys.includes(23)
            && noCap(4383).keys.length<bySkill.length
            && noCap(4383,'').keys.join()===bySkill.join()
            && noCap(99999).keys.join()===bySkill.join()
            && noCap(4163).keys.includes(23)
            && seconds(23,14,'ゆうかん',[],0)===4383
            && Math.floor(seconds(260,65,'さみしがり',['おてつだいボーナス'],0))===2197
            && seconds(23,1,'ずぶとい',[],0)===5375
            && seconds(23,1,'すなお',speed,0)===3950
            && seconds(23,1,'すなお',[],2)===4750
            && seconds(23,1,'すなお',[],4)===4400
            && seconds(1,1,'すなお',[],4)===3300
            && ekans(4383).keys.includes(23)
            && ekans(4383).keys.length===2
            && ekans(4383,[]).skipped
            && ekans(4383,['ゆめのかけらボーナス',...speed]).keys.includes(23)
            && !ekans(0).used && ekans(4383+10000).skipped
            && ekans(4870).keys.includes(23)
            && find('げんきチャージS',13,14,['ゆめのかけらボーナス'],4163,'ゆうかん').used
    }''')
    print('PASS duration, nature, speed skills, ribbon, fallback')
    print('PASS 260 species/forms, ribbon stages, inventory skills, ambiguous and missing values')
    assert page.evaluate('localStorage.length') == 0
    print('PASS',len(natures),'natures,',len(subs),'subskills, missing values')
    for types,warning in [(['text/plain'],'画像ファイル'),(['image/png']*2,'1枚ずつ')]:
        page.evaluate("""types=>{
            const dt=new DataTransfer()
            types.forEach(type=>dt.items.add(new File(['test'],'x',{type})))
            document.querySelector('.pick').dispatchEvent(new DragEvent('drop',{dataTransfer:dt,bubbles:true}))
        }""",types)
        assert warning in page.inner_text('#message')
    page.set_default_timeout(6000)
    page.set_viewport_size(dict(width=390,height=844))
    page.reload()
    for index,key in enumerate([23,151,491]):
        if index:
            page.click('#addMon')
            page.click('.scanLink')
        args=[False,1,'14','ゆうかん',[],0,False,True,False,None,'ABA勇敢','ABA']
        test(page,args,['14','ゆうかん']+['']*5)
        assert page.is_disabled('#handoff')
        if key==23:
            page.locator('#matches button',has_text='アーボ').click()
            assert page.input_value('#chosen')=='23'
            assert page.input_value('#pattern')=='ABA'
        else:
            page.select_option('#chosen',str(key))
            assert page.is_hidden('#pattern')
            options=page.locator('#slots select')
            assert options.count()==3
            if key==151:
                assert options.nth(0).locator('option[value="6"]').count()==0
            for i,num in enumerate(['2','3','6']):
                options.nth(i).select_option(num)
        assert not page.is_checked('#mint')
        assert page.input_value('#ribbon')=='なし'
        assert not page.is_checked('#keepForm') and not page.is_checked('#pick')
        if key==23:
            page.check('#mint')
            page.check('#keepForm')
            page.check('#pick')
            page.select_option('#ribbon',index=3)
            page.fill('#rows input[type=number] >> nth=0','71')
            assert page.is_disabled('#handoff')
            assert 'レベル' in page.inner_text('#requirements')
            numbers=page.locator('#rows input[type=number]')
            numbers.last.fill('')
            selects=page.locator('#rows select')
            selects.first.select_option('')
            for i in (1,2):
                selects.nth(i).select_option(index=1)
            assert page.locator('#requirements button').count()==4
            assert '重複' in page.inner_text('#requirements')
            selects.nth(2).select_option('')
            selects.nth(1).select_option('')
            selects.first.select_option(label='ゆうかん')
            numbers.last.fill('1')
            assert page.is_disabled('#handoff')
            assert page.evaluate('localStorage.length')==0
            page.fill('#rows input[type=number] >> nth=0','14')
            assert not page.inner_text('#draftError')
        assert page.is_hidden('#duplicate')
        assert '必須項目がそろいました' in page.inner_text('#requirements')
        page.click('#handoff')
        page.wait_for_function("typeof all!=='undefined' && !location.hash")
        assert not page.is_visible('#manual')
        assert '追加しました' in page.inner_text('#status'),(page.inner_text('#status'),errors)
        assert page.evaluate('sessionStorage.getItem("reader:/")') is None
        assert page.evaluate('all.length')==index+1
        assert page.evaluate('id=>all.find(p=>p.id===id).nick',key)=='ABA勇敢'
        if key==23:
            assert page.evaluate('all[0].pat==="ABA" && all[0].mint===1 && all[0].ribbon===3')
            assert page.evaluate('all[0].keepForm===true && !!all[0].pick && all[0].pick===pickKey(all[0])')
        else:
            assert page.evaluate('id=>{const p=all.find(p=>p.id===id);return !p.keepForm && !p.pick}',key)
        page.reload()
        assert page.evaluate('all.length')==index+1
        assert not page.is_visible('#manual')
        if key!=23:
            assert page.evaluate('id=>all.find(p=>p.id===id).specialSlots',key)==[2,3,6]
            page.evaluate('id=>editMon(all.find(p=>p.id===id).i)',key)
            page.locator('#specialSlots select').last.select_option('0')
            page.click('#mSubmit')
            assert page.evaluate('id=>all.find(p=>p.id===id).specialSlots',key)==[2,3,0]
    assert page.evaluate('all.some(p=>p.id===23 && p.mint && p.ribbon===3)')
    page.click('#addMon')
    page.click('.scanLink')
    test(page,args,['14','ゆうかん']+['']*5)
    page.select_option('#chosen','23')
    assert page.is_visible('#duplicate')
    page.fill('#rows input[type=text]','変更')
    assert page.is_hidden('#duplicate')
    # 編集途中でも最下部から戻れる。登録前の入力は手持ちに書き込まない。
    saved=page.evaluate('JSON.stringify(localStorage)')
    for mode in ('editing','empty','bottom','cleared'):
        if mode!='editing':
            page.click('#addMon')
            page.click('.scanLink')
            if mode!='empty':
                test(page,args,['14','ゆうかん']+['']*5)
                if mode=='cleared':
                    page.click('#clear')
        page.evaluate('scrollTo(0,document.body.scrollHeight)')
        back=page.locator('header a')
        assert back.bounding_box()['y'] >= 0
        assert back.bounding_box()['height'] >= 44
        (page.locator('.cancel') if mode=='bottom' else back).click()
        page.wait_for_selector('#addMon')
        assert page.is_visible('#boxPanel')
        assert page.evaluate('all.length')==3
        assert page.evaluate('JSON.stringify(localStorage)')==saved
        assert page.evaluate('sessionStorage.getItem("reader:/")') is None
    # #168：項目の無い旧ドラフト、主食材キー、型違いの拒否、クリアで未チェックに戻ること。
    def send(extra):
        draft=dict(token='0'*32,key=1,level=30,skill=1,nature='てれや',subs=['']*5,pattern='ABB',
                   ribbon=0,mint=False,items=None,nick='',**extra)
        page.evaluate("""d=>{sessionStorage.setItem('reader:/',JSON.stringify(d))
            location.hash='reader-'+d.token;location.reload()}""",draft)
        page.wait_for_load_state()
        page.wait_for_function("typeof all!=='undefined' && !location.hash && !sessionStorage.getItem('reader:/')")
    send({})
    assert page.evaluate('all.length')==4
    assert page.evaluate('(p=>!p.keepForm && !p.pick)(all.find(p=>p.i===3))')
    send(dict(keepForm=False,pick=True))
    assert page.evaluate('(p=>!p.keepForm && p.food && p.pick===pickKey(p))(all.find(p=>p.i===4))')
    send(dict(keepForm=True,pick=False))
    assert page.evaluate('(p=>p.keepForm && !p.pick)(all.find(p=>p.i===5))')
    send(dict(pick='true'))
    assert page.evaluate('all.length')==6
    assert '登録できませんでした' in page.inner_text('#status')
    page.click('#addMon')
    page.click('.scanLink')
    page.wait_for_url('**/status-reader/')
    page.wait_for_load_state('load')
    test(page,args,['14','ゆうかん']+['']*5)
    page.check('#keepForm')
    page.check('#pick')
    page.click('#clear')
    assert not page.is_checked('#keepForm') and not page.is_checked('#pick')
    print('PASS direct registration, ribbon, mint, special food, edit, reload, duplicate and cancel')
    assert not errors, errors
    browser.close()
