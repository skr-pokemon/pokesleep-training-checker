"""日本語バッグを模した文字・区切り線だけで読取範囲を検証。実画像は保存しない。"""
import os
from pathlib import Path
from shutil import which
from playwright.sync_api import sync_playwright

fixture = """async ([width,height,ratio,other,marker,format]) => {
  const c=document.createElement('canvas')
  c.width=width; c.height=height
  const t=c.getContext('2d')
  t.fillStyle='#fff'; t.fillRect(0,0,width,height)
  const scale=width*ratio/1000
  t.translate((width-1000*scale)/2,0)
  t.scale(scale,scale)
  const top=height/scale*.16
  if(marker!=='lines'){
    t.fillStyle='#ececee'; t.fillRect(40,top,920,6)
    t.fillStyle='#fbb926'; t.fillRect(other?345:651,top,310,6)
  }
  if(marker!=='tab'){
    t.fillStyle='#eee'
    for (const y of [top+50,top+400,top+750]) t.fillRect(44,y,other?912:902,3)
  }
  const count=(text,x,y)=>{
    t.fillStyle='#672f10'; t.font='bold 26px Arial'; t.textAlign='center'
    t.fillText('x'+text,x,y+9,78)
  }
  if(other){
    for(const [i,name] of ['ばんのうアメS','ほのおタイプのアメM','食材チケットS','みずタイプのアメM'].entries()){
      const y=top+120+i*288
      t.fillStyle='#444'; t.font='bold 38px sans-serif'; t.textAlign='left'
      t.fillText(name,314,y+14)
      t.fillStyle='#797979'; t.font='bold 27px sans-serif'
      t.fillText('ポケモンのアメ x25',314,y+80)
      count(['139','4','54','28'][i],201,y+(i===0?119:139))
    }
  }else{
    for(const [i,name] of ['クワッス','コイル','ワニノコ','ピカチュウ'].entries()){
      const x=148+231*i, y=top+320
      t.fillStyle='#444'; t.font='bold 24px sans-serif'; t.textAlign='center'
      t.fillText(name,x,y); t.fillText('のアメ',x,y+30)
      if(i!==2) count(['2,694','507','','7'][i],x+53,y-60)
    }
    t.fillStyle='#444'; t.font='bold 24px sans-serif'
    t.fillText('のアメ',148,top+35)
    t.fillText('ヒトカゲ',148,top+670)
    t.fillText('のアメ',148,top+700)
    count('89',201,top+610)
  }
  // 下の操作バーが「みず」の個数の下端を隠す。数字の一部が見えても確定しない。
  const footer=top+1130
  t.fillStyle='#f7b64c'; t.fillRect(0,footer,1000,height/scale-footer)
  const file=await new Promise(r=>c.toBlob(r,format,.9))
  const rows=await CandyReader.read(file)
  if (rows.some(r=>r.other!==other)) throw Error("wrong tab")
  return rows.map(r=>[r.key,r.count])
}"""
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=None if os.getenv("CI") else which("chromium"))
    page=browser.new_page()
    for script in ['species.js','game-data.js','recipes.js','scoring.js','candy-reader.js']:
        page.add_script_tag(path=str(Path(__file__).resolve().parent/script))
    page.add_script_tag(content="const itemKeys = Object.keys(inventory)")
    failures=[]
    for w,h,ratio,marker in [(1015,2048,1,'both'),(1640,2360,.81,'both'),
                              (2048,2732,.75,'tab'),(1280,1706,.78,'lines'),
                              (820,1180,.81,'both'),(1536,2048,.72,'both')]:
        for other in (False,True):
            expected=([['ばんのうS','139'],['ほのおM','4'],['みずM','']] if other else
                      [['クワッス','2694'],['コイル','507'],['ワニノコ',''],['ピカチュウ','7'],['ヒトカゲ','89']])
            for fmt in ('image/png','image/jpeg'):
                args=[w,h,ratio,other,marker,fmt]
                rows=page.evaluate(fixture,args)
                if rows!=expected:
                    failures.append((args,rows))
    browser.close()
    assert not failures, failures
    print('PASS 24 bag layouts and formats')
