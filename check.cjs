// Node.js 20+　簡易DOMで初期化・保存・削除と図鑑の計算を検査
const vm = require('node:vm'),
  assert = require('node:assert/strict')
const html = require('node:fs').readFileSync(__dirname + '/index.html', 'utf8')
const scripts = [...html.matchAll(/<script src="\.\/([a-z-]+\.js)(?:\?v=[\w.]+)?"><\/script>/g)].map((m) =>
  require('node:fs').readFileSync(__dirname + '/' + m[1], 'utf8'),
)
const source = scripts.join('\n;\n')
assert(!html.includes('foodMode') && !source.includes('p.previous'))
// #92：点数解釈ガイド（相対評価・一律基準なし・順位どおりでなくてよい）。
assert(html.includes('相対評価です。育成優先度を示すもので、個体そのものの価値ではありません'))
assert(html.includes('一律の基準はなく') && html.includes('順位どおりに育てる必要はなく'))
assert(html.includes('id="weightNote"'))
assert(html.includes('長期目標に到達済みの個体、指定上限到達の個体、総合0点の個体、アメ在庫が不明な個体は配分対象外です'))
assert(html.includes('その点数は維持・参考評価であり、配分案では対象外です'))
assert(!/refPages|restoreSample|\bsample\s*=|data:image|fetch\(|XMLHttpRequest/.test(html + source))
const map = {},
  data = new Map()
const el = () => ({
  validity: { valid: true },
  accept: '',
  value: '',
  textContent: '',
  checked: false,
  classList: { toggle() {} },
  add() {},
  addEventListener() {},
  setAttribute() {},
  querySelectorAll: () => Array(3).fill({value:"0"}),
  replaceChildren() {},
  showModal() {},
  close() {},
  focus() {},
  style: {},
  dataset: {},
})
for (const m of html.matchAll(/<(input|select|textarea)\b[^>]*\bid="([^"]+)"[^>]*>/g)) {
  const e = (map[m[2]] = el()),
    v = m[1] === 'select' ? html.slice(m.index).split('</select>')[0] : m[0]
  e.value = (v.match(/value="([^"]*)" selected/) || v.match(/value="([^"]*)"/))?.[1] || ''
  e.checked = m[0].includes('checked')
}
const document = {
  ...el(),
  body: el(),
  getElementById: (k) => (map[k] ??= el()),
  querySelector: el,
  querySelectorAll: () => [],
}
// #35：schema.js の仕様表と index.html 入力欄（options/min/max/step/既定値）の照合。
{
 const schema = vm.runInNewContext(
  require('node:fs').readFileSync(__dirname + '/schema.js', 'utf8') +
  ';({settingSpecs,settingSpecIds,settingMigrations})')
 const attr = (tag, name) => tag.match(new RegExp('\\b' + name + '="([^"]*)"'))?.[1]
 for (const id of schema.settingSpecIds) {
  const spec = schema.settingSpecs[id]
  const m = html.match(new RegExp('<(input|select)\\b[^>]*\\bid="' + id + '"[^>]*>'))
  assert(m, id)
  const tag = m[0]
  if (spec.type === 'checkbox') {
   assert(tag.includes('type="checkbox"'), id)
   assert.equal(tag.includes('checked'), spec.default, id)
  } else if (spec.type === 'select') {
   assert.equal(m[1], 'select', id)
   if (spec.options) {
    const body = html.slice(m.index).split('</select>')[0]
    const values = [...body.matchAll(/<option(?:\s[^>]*)?>/g)].map(o =>
     attr(o[0], 'value') ?? o[0].replace(/<[^>]+>/g, ''))
    assert.equal(values.join('\n'), [...spec.options].join('\n'), id)
   }
   // 動的生成（EX島の好物）は既定値が先頭選択肢であることだけ見る。
   assert.equal(spec.default, spec.options ? spec.options[0] : spec.default, id)
  } else {
   assert(tag.includes('type="number"'), id)
   if (spec.type === 'boostCap') {
    assert.equal(attr(tag, 'min'), '0', id)
    assert.equal(attr(tag, 'max'), '3500', id)
    assert.equal(attr(tag, 'step'), '1', id)
   } else {
    assert.equal(Number(attr(tag, 'min')), spec.min, id)
    assert.equal(attr(tag, 'max') === undefined ? undefined : Number(attr(tag, 'max')),
     spec.max, id)
    // 週割り振りは操作刻み0.5週、検証刻み0.01週（従来のEX比率
    // からの変換で0.04刻みになるため）。それ以外は一致させる。
    assert.equal(Number(attr(tag, 'step') || 1),
     id.startsWith('weeks-') ? 0.5 : spec.step, id)
    assert.equal(attr(tag, 'value'), spec.default, id)
   }
  }
 }
 // 移行表の項目は仕様表にあり、項目なしの値自体も仕様に合う。
 for (const {id, absent} of schema.settingMigrations) assert(schema.settingSpecs[id], id)
}
vm.runInNewContext(
  source +
    String.raw`
assert(!all.length && stock5.every(k=>$(k).value==='0'))
assert(itemKeys.every(k=>inventory[k]===null))
for(const budget of ['', '0', '720']){
 $('shards').value=budget;persist5();$('shards').value='1';boot5()
 assert.equal(cfg.shards,budget===''?Infinity:Number(budget))
}
$('shards').value='0'
const testBox=[]
for(const key of dex5){
 monDraft={key,N:0,ss:[31,31,31,31,31]}
 $('mLv').value='10';$('mSl').value='1';$('mFood').value='0';$('mNick').value='TEST'
 testBox.push(encode5())
 const p=parse(encode5(),0,false)
 assert(p.orig && rates[p.name] && family(p.id) in inventory,p.orig)
}
assert(readBox(testBox.join('\n'),'TEST','txt',true))
assert.equal(all.length,dex5.length)
assert(all.every(p=>Number.isFinite(p.lv)))
for(const path of evolutionPaths) for(const [i,key] of path.entries()){
 const p=all.find(x=>x.id+4096*x.f===key)
 assert(p,String(key))
 assert.equal(p.name,db[path.at(-1)][0])
 assert.equal(p.steps,path.length-1-i)
 assert.equal(p.steps,remaining[db[key][0]]||0,p.orig)
}
assert.equal(all.find(x=>x.id===393).kind,'はがね')
assert.equal(all.find(x=>x.id===133&&!x.f).steps,0)
// #28 進化アメ数と進化可能レベル：全120エッジに値があり、最終形には無い（ユキハミ→モスノウ追加で119→120）。
// レベル0はレベル条件なし（アイテム・睡眠時間等の条件のみ）。
assert.equal(Object.keys(evolutionCandy).length,120)
assert.equal(Object.keys(evolutionLevel).length,120)
for(const path of evolutionPaths){
 for(const key of path.slice(0,-1)){
  assert([20,40,80,100].includes(evolutionCandy[key]),String(key))
  assert(Number.isInteger(evolutionLevel[key]) && (evolutionLevel[key]===0 || (evolutionLevel[key]>=5 && evolutionLevel[key]<=41)),String(key))
 }
 assert(!(path.at(-1) in evolutionCandy) && !(path.at(-1) in evolutionLevel),String(path.at(-1)))
}
assert.equal(evolutionLevel[1],12);assert.equal(evolutionLevel[2],24) // フシギダネ系
assert.equal(evolutionLevel[172],0);assert.equal(evolutionLevel[25],0) // 睡眠時間・かみなりのいし
assert.equal(evolutionLevel[439],12) // マネネ
assert.equal(evolutionLevel[438],12) // ウソハチ
assert.equal(evolutionLevel[360],11) // ソーナノ
assert.equal(evolutionLevel[696],29) // チゴラス
assert.equal(evolutionLevel[714],36) // オンバット
assert.equal(evolutionLevel[627],41) // ワシボン
assert.equal(evolutionLevel[16578],15) // ウパー(パルデア)
assert.equal(evolutionLevel[29382],0) // バケッチャ(こだま)はつながりのヒモ
assert(all.every(p=>p.steps>0 ? p.evoCandy>0 : p.evoCandy===0))
const evoOf=id=>all.find(x=>x.id===id&&!x.f).evoCandy
assert.equal(evoOf(1),120) // フシギダネ 40+80
assert.equal(evoOf(2),80)
assert.equal(evoOf(3),0) // 最終進化形
assert.equal(evoOf(172),100) // ピチュー 20+80
assert.equal(evoOf(25),80)
assert.equal(evoOf(147),140) // ミニリュウ 40+100（900タイプ）
assert.equal(evoOf(148),100)
assert.equal(evoOf(440),160) // ピンプク 80+80（例外）
assert.equal(evoOf(113),80)
assert.equal(evoOf(439),40) // マネネ→バリヤード（例外）
assert.equal(evoOf(447),80) // リオル→ルカリオ
assert.equal(evoOf(714),40) // オンバット→オンバーン（例外）
assert.equal(evoOf(37),80) // ロコン→キュウコン（2進化相当）
assert.equal(evoOf(133),0) // イーブイは分岐進化のため対象外
// ホリデー2026新種族：登録・評価・進化・アメ系統。
{
 const byKey=k=>all.find(x=>x.id+4096*x.f===k)
 const yuki=byKey(872),mosu=byKey(873),rio=byKey(8639)
 assert(yuki&&mosu&&rio)
 assert.equal(yuki.orig,'ユキハミ');assert.equal(mosu.orig,'モスノウ');assert.equal(rio.orig,'リオル(ホリデー)')
 assert.equal(yuki.name,'モスノウ');assert.equal(yuki.steps,1);assert.equal(yuki.evoCandy,80)
 assert.equal(mosu.steps,0);assert.equal(rio.steps,0)
 assert.equal(family(872),'ユキハミ');assert.equal(family(447),'リオル')
 assert([yuki,mosu,rio].every(p=>Number.isFinite(p.lv)&&rates[p.orig]))
 assert.equal(db[872][1],'スキル');assert.equal(db[873][6],'げんきオールS')
 assert.equal(db[8639][6],'おてつだいカバーS')
}
{
 // pricing() は進化可能レベル到達行から進化分を加算し、かけらとブースト数は不変。
 // フシギダネ（Lv.10）：Lv.11は0、Lv.12〜23は40、Lv.24以降は120。
 const p=all.find(x=>x.id===1)
 const evoAt=(rows,l)=>rows.find(x=>x.l===l).evo
 for(const limit of [0,10,1000]){
  const withEvo=pricing(p,limit),without=pricing({...p,evoSteps:[]},limit)
  assert.equal(withEvo.length,without.length)
  withEvo.forEach((x,i)=>{
   assert.equal(x.evo,x.l<12?0:x.l<24?40:120)
   assert.equal(x.c-without[i].c,x.evo)
   assert.equal(x.h,without[i].h)
   assert.equal(x.boosted,without[i].boosted)
  })
 }
 // 現在Lvが進化可能レベルを超えていれば最初の行から含まれる。
 assert.equal(evoAt(pricing({...p,L:20},10),21),40)
 assert.equal(evoAt(pricing({...p,L:30},10),31),120)
 // レベル条件なしの進化（ピチュー→ピカチュウ→ライチュウ）は全行に含まれる。
 const pichu=all.find(x=>x.id===172)
 assert(pricing(pichu,10).every(x=>x.evo===100))
 // 最終進化形・分岐進化は加算0。
 for(const id of [3,133]) assert(pricing(all.find(x=>x.id===id&&!x.f),10).every(x=>x.evo===0))
 // 「進化させない」・全体設定オフ（evo=false）では加算されない。
 const keep=parse(testBox[dex5.indexOf(1)],0,false)
 assert.equal(keep.evoCandy,0)
 assert.deepEqual(keep.evoSteps,[])
 assert.equal(keep.steps,0)
 assert.deepEqual(pricing(keep,10).map(x=>x.c),pricing({...p,evoSteps:[]},10).map(x=>x.c))
 // 短期点の効率値（gain/(1+c/850+h/1100000)）は進化分で下がる。
 const cat=all.find(x=>x.id===10)
 assert(cat.choices.length && cat.choices.every(x=>x.evo===120 && x.value<x.gain/(1+(x.c-x.evo)/850+x.h/1100000)))
}
{
 // #29 かけら予算厳守：既定オン。累計かけらが予算に到達したらブーストを
 // 打ち切り（Lv途中でも部分的に）、以降は通常アメで計算する。
 assert.equal($('strictShards').checked,true)
 const saved={multi:cfg.multi,strict:cfg.strict}
 cfg.multi=4 // ミニアメブースト（かけら×4）
 const p=all.find(x=>x.type===0&&x.L===10) // 経験値タイプ600・Lv.10
 const reach=rows=>rows.filter(x=>x.h<=50000).at(-1).l
 cfg.strict=false
 const off=pricing(p,350,50000) // 使用日数7日＝ブースト枠350個
 assert.equal(reach(off),30)
 cfg.strict=true
 const on=pricing(p,350,50000)
 // #99 単体比較用の倍率指定は、設定を変更せず同じ予算打ち切りを再現する。
 cfg.multi=1
 assert.deepEqual(pricing(p,350,50000,4),on)
 assert.equal(cfg.multi,1)
 cfg.multi=4
 assert.equal(reach(on),31)
 assert(on.every(x=>x.h>50000||x.boosted<=350))
 // 打ち切り後はブースト数が増えず、かけらだけ通常分が増える。
 const cut=on.find(x=>x.l===31), next=on.find(x=>x.l===32)
 assert(cut.h<=50000&&next.h>50000&&next.boosted===cut.boosted)
 assert(cut.boosted<350)
 // 予算到達前はオフ時と一致し、到達後はアメが増えてかけらが減る。
 assert.deepEqual(on.filter(x=>x.l<=29),off.filter(x=>x.l<=29))
 assert(on.find(x=>x.l===31).c>off.find(x=>x.l===31).c)
 assert(on.find(x=>x.l===31).h<off.find(x=>x.l===31).h)
 // 空欄（無制限）ではオン／オフ同一。0（予算なし）ではブースト数0。
 const unlimited=pricing(p,350,Infinity)
 cfg.strict=false
 assert.deepEqual(pricing(p,350,Infinity),unlimited)
 cfg.strict=true
 const zero=pricing(p,350,0)
 assert(zero.every(x=>x.boosted===0))
 assert.deepEqual(zero.map(x=>[x.c,x.h]),pricing(p,0,0).map(x=>[x.c,x.h]))
 Object.assign(cfg,saved)
}
{
 // #14 ブースト使用上限：未設定（空欄）は設定枠そのまま。0〜3500の整数
 // 文字列だけを受け付け、数値型・範囲外・小数は不正とする。
 assert.equal(boostCapValue,null)
 assert.equal(settingValues().boostCap,'')
 for(const ok of ['','0','123','3500']) assert(validSetting('boostCap',ok),ok)
 for(const ng of [0,123,'3501','1.5','-1',' 1','01']) assert(!validSetting('boostCap',ng),String(ng))
 $('mode').value='4';$('days').value='7';updateControls()
 assert.equal(boostFrame(),350)
 assert.equal(boostCap(),350) // 未設定は設定枠
 applySettings({boostCap:'123'})
 assert.equal(boostCap(),123)
 assert.equal(settingValues().boostCap,'123')
 $('days').value='2';updateControls() // 設定枠100に減ると保存値も丸める
 assert.equal(boostCapValue,100)
 $('days').value='7';updateControls() // 設定枠が増えても保存値は維持
 assert.equal(boostCap(),100)
 applySettings({boostCap:''})
 assert.equal(boostCapValue,null)
 assert.equal(boostCap(),350)
 $('mode').value='1';updateControls()
}
// 供給力評価を固定。v0.12.0（#28）で進化分アメを進化可能レベル到達行から
// コストに含めたため、進化前個体のアメ累計と短期点・総合点のみが変わる。
// 長期点・目標Lv・かけらは不変を確認済み。
assert.equal(opt.quick,0.30)
const supplyHashes=[
 'd022adf3b8033d42a98a90235c39ca947d614d59fb63f9d9b6006962b7fe844b',
 'a7d75c3b407bea37ebb5da34b432821e9e2f53c15af20119195271448024f871',
 '32c9a17dd87c5057de2882d20813ed7cad4b0186eb70dd175b83f27f0aa516e1'
]
// 旧版と同じ進化条件で既存の回帰テストを実行する。
const keepOld=dex5.map(key=>!chains.some(path=>path.includes(key)))

// 全種族の採点・時間補正・各レベルの費用。通常、ワカクサEX、シアンEXの順。
// 旧条件（chainsのみ進化想定）でも #28 の進化分アメが費用と短期点に反映される。
const expectedHashes=[
 '3ba12208b70ca6f4d3105fa1d1ec2180de667d836db6846e697788a20ccf2bae',
 '1cd53564249010e639e400a4250470ea69c9b77290526ee2be88f914d252f102',
 '7c24ad09311ce7d90cb978dd354497da0a935bd7146c6fccc40ddb67b18b79a6'
]
assert.equal(all.length,260) // ユキハミ・モスノウ・リオル(ホリデー)追加で257→260
assert(all.every(p=>!/(undefined|NaN)/.test(rankGraph(p))))
{
 // #53：全メインスキルの対応状況表に漏れがなく、表示文言が分類と一致する。
 // 採点ハッシュ（上記）は不変で、表示のみの変更であることを固定する。
 const skills=[...new Set(Object.values(db).map(x=>x[6]))].sort()
 assert.deepEqual(Object.keys(skillStatus).sort(),skills)
 const levels=Object.values(skillStatus).map(x=>x.level)
 assert(levels.every(x=>['対応','部分評価','未対応'].includes(x)))
 assert.equal(levels.filter(x=>x==='未対応').length,19)
 assert(Object.values(skillStatus).every(x=>x.level!=='部分評価'||x.note))
 assert(Object.values(skillStatus).every(x=>!x.tag||x.level!=='対応'))
 const mewtwo=skillNote({s:'サイコブレイク',r:'きのみ技'})
 assert(mewtwo.includes('効果未計上')&&mewtwo.includes('役割（きのみ技）としての不足・競合'))
 assert(mewtwo.includes('単体評価は目安です'))
 const mimikyu=skillNote({s:'ばけのかわ',r:'きのみ技'})
 assert(mimikyu.includes('部分評価')&&mimikyu.includes('大成功の上振れは含めていません'))
 assert(!mimikyu.includes('単体評価は目安です'))
 const heal=skillNote({s:'げんきチャージS',r:'げんきチャージS'})
 assert(heal.includes('効果未計上')&&heal.includes('同じスキルを持つ個体との不足・競合'))
 assert.equal(skillNote({s:'食材ゲットS',r:'食材ゲットS'}),'')
 assert(skillTag({s:'サイコブレイク'}).includes('効果未計上'))
 assert(skillTag({s:'ばけのかわ'}).includes('部分評価'))
 assert.equal(skillTag({s:'げんきチャージS'}),'')
 assert.equal(skillTag({s:'食材ゲットS'}),'')
}
{
 // #92：理由チップの区分。総合点ではなく部品から生成し、最大3個。
 // 採点ハッシュ（上記）は不変で、表示のみの変更であることを固定する。
 const base={L:30,ceiling:70,goal:60,gap:50,short:50,long:50,q:50,afford:[{}],levelLimit:null}
 const labels=p=>reasonChips(p).map(c=>c.label)
 const high=labels({...base,gap:90,short:80,long:85,q:90})
 assert.equal(high[0],'役割が手薄')
 assert(high.includes('今の資源で伸びやすい') && high.length===3,high)
 const done=reasonChips({...base,L:70,goal:70,gap:10,short:0,long:0})
 assert.equal(done[0].label,'育成目標達成')
 assert.equal(done[0].kind,'good')
 const limit=labels({...base,L:60,ceiling:60,goal:60,levelLimit:60})
 assert.equal(limit[0],'指定上限に到達')
 assert(!limit.includes('育成目標達成'))
 const low=labels({...base,gap:10,short:10,long:40,afford:[]})
 assert(low.includes('資源不足で今は上げられない'),low)
 assert(low.includes('同じ役割が充足'),low)
 // 同じ評価軸の強弱表現を同時に出さない（ChatGPT確認で見つかった重複）。
 const thin=labels({...base,L:70,goal:70,gap:90,short:0,long:0,afford:[]})
 assert(thin.includes('役割が手薄') && !thin.includes('役割はやや手薄'),thin)
 assert(!low.includes('同じ役割がやや充足'),low)
 const strong=labels({...base,gap:50,short:80,long:50,q:90})
 assert(strong.includes('今の資源で伸びやすい') && !strong.includes('短期でも伸びる'),strong)
 assert(strong.includes('適性が高い') && !strong.includes('適性は高め'),strong)
 const longStrong=labels({...base,gap:50,short:50,long:80,q:50})
 assert(longStrong.includes('長期で伸びる') && !longStrong.includes('長期の伸びが見込める'),longStrong)
 // 育成目標達成時は資源不足を出さない（未完了のように読めるため）。
 const goalNoBudget=labels({...base,L:32,goal:32,gap:90,afford:[]})
 assert(goalNoBudget.includes('育成目標達成'),goalNoBudget)
 assert(!goalNoBudget.includes('資源不足で今は上げられない'),goalNoBudget)
 assert(!thin.includes('資源不足で今は上げられない'),thin)
 const pairs=[['役割が手薄','役割はやや手薄'],['同じ役割が充足','同じ役割がやや充足'],
  ['今の資源で伸びやすい','短期でも伸びる'],['今の資源で伸びやすい','短期は控えめ'],
  ['長期で伸びる','長期の伸びが見込める'],['適性が高い','適性は高め'],
  ['供給力が高い','供給力は高め'],['育成目標達成','資源不足で今は上げられない']]
 for(const p of all){
  const chips=reasonChips(p)
  assert(chips.length>=1 && chips.length<=3,p.orig)
  assert(chips.every(c=>c.label && ['good','warn','done','info'].includes(c.kind)),p.orig)
  const ls=chips.map(c=>c.label)
  for(const [a,b] of pairs)
   assert(!(ls.includes(a)&&ls.includes(b)),p.orig+': '+ls)
  assert(!/NaN|undefined/.test(scoreHead(p)),p.orig)
 }
 const top=[...all].sort((a,b)=>b.lv-a.lv)[0]
 assert.deepEqual(overallRank(top),{rank:1,total:all.length})
 assert(scoreHead(top).includes('1位</b>／'+all.length+'匹中'))
 assert(scoreHead(top).includes('短期30%・長期70%'))
}

{
 // #54：目標到達の状態判定と表示整合。採点ハッシュは不変。
 const labels54=p=>reasonChips(p).map(c=>c.label)
 const base={L:32,ceiling:70,goal:32,gap:90,short:80,long:20,q:50,afford:[],levelLimit:null,
  r:'全体回復',peers:[],power:false,food:false,boostInfo:null,best:{l:50,c:100,h:1000,value:10}}
 // スキル得意・長期目標到達・予算不足：チップと説明文で予算不足を出さない。
 assert.equal(trainingState(base),'goalDone')
 assert(goalTag(base).includes('目標達成'))
 assert(labels54(base).includes('育成目標達成'))
 assert(!labels54(base).includes('資源不足で今は上げられない'))
 assert(!labels54(base).includes('今の資源で伸びやすい'))
 const reason=rankReason(base)
 assert(reason.startsWith('長期目標Lv.32に到達済みです。レベル育成の配分対象ではなく'),reason)
 assert(reason.includes('点数が残っていても、目標到達済みのため新規のレベル配分からは除外されます'))
 assert(reason.includes('たね投資とは別軸です'))
 assert(!rankGraph({...base,supply:null,berry:false}).includes('今の予算ではレベルを上げられない'))
 // 予算があっても推奨表示は長期目標で止め、超過分は参考に分ける。
 const choices=[{l:40,c:10,h:100,value:1},{l:50,c:20,h:200,value:3},{l:60,c:30,h:300,value:2}]
 assert.equal(cappedChoice({...base,goal:50},choices).l,50)
 assert.equal(cappedChoice({...base,goal:45},choices).l,40)
 assert.equal(cappedChoice(base,choices),null)
 // 食材得意・供給ピーク到達。
 const food={...base,L:60,goal:60,steps:0,target:'あまいミツ',best:null,
  supply:{now:10,peak:10,base:10,future:10,fixed:0,rival:0}}
 assert.equal(trainingState(food),'goalDone')
 assert(rankReason(food).includes('主食材の供給がピークの95%以上です'))
 // 指定上限到達は目標達成と区別する。
 const limit={...base,L:29,ceiling:29,goal:29,levelLimit:29}
 assert.equal(trainingState(limit),'limit')
 assert.equal(goalTag(limit),'')
 assert(labels54(limit)[0]==='指定上限に到達' && !labels54(limit).includes('育成目標達成'))
 assert(rankReason(limit).includes('レベル育成の配分対象外'))
 // きのみ得意Lv.70。
 const berry={...base,L:70,goal:70,short:0,long:0}
 assert.equal(trainingState(berry),'goalDone')
 assert(rankReason(berry).startsWith('長期目標Lv.70に到達済みです'))
 // 長期目標未到達で効率Lvが目標を超える場合は、推奨だけ目標で止める。
 const training={...base,L:30,goal:50,afford:choices,best:choices[2]}
 assert.equal(trainingState(training),'training')
 assert.equal(cappedChoice(training,training.afford).l,50)
 assert.equal(goalTag(training),'')
 for(const p of all){
  const state=trainingState(p)
  assert(['limit','goalDone','training'].includes(state),p.orig)
  assert.equal(goalTag(p).includes('目標達成'),state==='goalDone',p.orig)
  const capped=cappedChoice(p,p.afford)
  assert(!capped || capped.l<=p.goal,p.orig)
  if(state==='goalDone'){
   assert(scoreHead(p).includes('配分案の対象外です'),p.orig)
   assert(rankReason(p).startsWith('長期目標Lv.'+p.goal+'に到達済みです'),p.orig+': '+rankReason(p))
   assert(!rankGraph(p).includes('今の予算ではレベルを上げられない'),p.orig)
  }
 }
}
const tyrunt = all.find(p=>p.id===696)
assert(rankReason({...tyrunt,missingBerry:true}).includes('いわタイプ'))
assert(rankReason({...tyrunt,missingBerry:false}).includes('オボンのみ'))
assert(rankReason({...tyrunt,L:70}).includes('上限'))
assert(rankReason({...all.find(p=>p.id===52),peers:[]}).includes('ゆめのかけら'))
// 従来条件（均等／ワカクサEX比率50%／シアンEX比率50%、好物は
// シアンの3種）を週割り振りで表す。変換後の順位再現をハッシュで固定する。
for(const mode of [0,1,2]){
 for(const def of fieldDefs) $(fieldWeekId(def.id)).value='0'
 for(const def of fieldDefs.filter(d=>d.ex))
  fieldFavIds(def.id).forEach((id,i)=>$(id).value=berries[i])
 if(mode){ $('weeks-wakakusa').value='2'
  $(mode===1?'weeks-wakakusa-ex':'weeks-cyan-ex').value='2' }
 $('shards').value='';$('g').value=3;$('z').value=2;refresh()
 assert(Math.abs(cfg.scenarios.reduce((sum,x)=>sum+x.weight,0)-1)<1e-9)
 const results=all.map(p=>[p.id,p.f,p.lv,p.gold,p.silver,p.short,p.long,p.time,p.goal,p.q,p.choices.map(x=>[x.c,x.h])])
 assert.equal(digest(JSON.stringify(results)),supplyHashes[mode])
 for(const p of all){
  assert(!/NaN|undefined/.test(rankGraph(p)))
  assert.equal(p.lv,score(.3*p.short+.7*p.long))
  if(p.food) assert(p.supply && p.goal>=p.L && p.goal<=70 && rankReason(p).includes(p.target))
 }
 // 旧条件で共通計算部分だけを独立して検査。アプリには切替機能を持たせない。
 opt.quick=.44
 const base=rank(unpack(testBox.join('\n'),true,'txt',{},keepOld).rows,3,2)
 const shared=base.map(p=>[p.id,p.f,p.lv,p.gold,p.silver,p.short,p.long,p.time,p.choices.map(x=>[x.c,x.h])])
 assert.equal(digest(JSON.stringify(shared)),expectedHashes[mode])
}
for(const def of fieldDefs) $(fieldWeekId(def.id)).value='0'
refresh()
// 週割り振りの計算例（#13）：重み合計は常に1で、単独・複数・
// 未割り振りで fit が希釈される。power系で好物島だけに割り振ると
// 1.14、2島に分けると好物側0.965・外側0.79、未割り振りは中立1。
{
 const power=all.find(p=>p.power)
 const fitFor=(weeks)=>{
  for(const def of fieldDefs) $(fieldWeekId(def.id)).value=weeks[def.id]||'0'
  refresh()
  assert(Math.abs(cfg.scenarios.reduce((sum,x)=>sum+x.weight,0)-1)<1e-9)
  return all.find(p=>p.i===power.i).detail.fit
 }
 const own=fieldDefs[power.field+1].id
 const other=fieldDefs.find(d=>!d.ex&&d.berries&&d.id!==own).id
 assert(Math.abs(fitFor({[own]:'4'})-1.14)<1e-9)
 assert(Math.abs(fitFor({[own]:'2',[other]:'2'})-0.965)<1e-9)
 assert(Math.abs(fitFor({[other]:'4'})-0.79)<1e-9)
 assert(Math.abs(fitFor({})-1)<1e-9)
 // 合計が4週でなくても比率で正規化する。
 assert(Math.abs(fitFor({[own]:'1',[other]:'1'})-0.965)<1e-9)
 for(const def of fieldDefs) $(fieldWeekId(def.id)).value='0'
 refresh()
}
// EX好物の抽選期待値（#13 PR2、案A＋競合確率化）。未指定・部分指定は
// 候補からの一様抽選の条件付き期待値、3種指定は従来の確定値に一致する
// （確定時の不変は上のハッシュ3条件でも固定している）。
{
 const cyanEx=fieldDefs.find(d=>d.id==='cyan-ex')
 const wakaEx=fieldDefs.find(d=>d.id==='wakakusa-ex')
 const near=(a,b)=>assert(Math.abs(a-b)<1e-9,a+' != '+b)
 // 分布の基本性質：P(メイン)の合計1、P(サブ)の合計2。
 for(const dist of [exFavDistribution(cyanEx,['','','']),
   exFavDistribution(wakaEx,['','','']),
   exFavDistribution(cyanEx,[berries[0],'','']),
   exFavDistribution(cyanEx,['',berries[3],''])]) {
  near(berries.reduce((s,b)=>s+dist.prob[b].main,0),1)
  near(berries.reduce((s,b)=>s+dist.prob[b].sub,0),2)
 }
 // シアンEX全て未指定：メイン候補3種は P(メイン)=1/3、P(サブ)=4/51。
 // 非候補は P(サブ)=2/17。候補同士が両方好物になる確率は33/408。
 const dist=exFavDistribution(cyanEx,['','',''])
 near(dist.prob[berries[0]].main,1/3)
 near(dist.prob[berries[0]].sub,4/51)
 near(dist.prob[berries[3]].main,0)
 near(dist.prob[berries[3]].sub,2/17)
 near(dist.pair[[berries[0],berries[1]].sort().join('|')],33/408)
 // ワカクサEX全て未指定は全きのみ対称で、両方好物は1/51。
 const wdist=exFavDistribution(wakaEx,['','',''])
 near(wdist.prob[berries[0]].main+wdist.prob[berries[0]].sub,1/6)
 near(wdist.pair[[berries[0],berries[3]].sort().join('|')],1/51)
 // fit（E[1/time]）への反映：シアンEXだけに割り振り、好物未指定。
 const setPlan=(weeks,favs)=>{
  for(const def of fieldDefs) $(fieldWeekId(def.id)).value=weeks[def.id]||'0'
  for(const def of fieldDefs.filter(d=>d.ex))
   fieldFavIds(def.id).forEach((id,i)=>$(id).value=(favs[def.id]||[])[i]||'')
  refresh()
 }
 const fitOfBerry=b=>all.find(p=>p.b===b).detail.fit
 setPlan({'cyan-ex':'4'},{})
 near(fitOfBerry(berries[0]),(1/3)/0.8+(4/51)+(1-1/3-4/51)/1.35)
 near(fitOfBerry(berries[3]),(2/17)+(15/17)/1.35)
 near(favPairWeight(berries[0],berries[1]),33/408)
 assert(cfg.favExpected && !cfg.favUnion.length)
 // ボックス上部の条件表示にも抽選期待値の補足が付く。
 assert($('boxConditions').textContent.includes('（好物は抽選期待値）'))
 // EX時間は表示だけ小数第3位に丸める（内部値は保持）。
 const berryMon=all.find(p=>p.b===berries[0])
 show(berryMon.i,true)
 assert($('info').innerHTML.includes('EX時間 ×'+dec(berryMon.time,3)))
 assert(!/EX時間 ×\d+\.\d{4,}/.test($('info').innerHTML))
 // 部分指定（メインだけ）：メイン本人は確定、他はサブ抽選 2/17。
 setPlan({'cyan-ex':'4'},{'cyan-ex':[berries[0]]})
 near(fitOfBerry(berries[0]),1/0.8)
 near(fitOfBerry(berries[1]),(2/17)+(15/17)/1.35)
 assert(cfg.favExpected && cfg.favUnion.length===1)
 assert($('boxConditions').textContent.includes('（好物指定・未指定分は抽選期待値）'))
 // 部分指定（サブ1が非候補）：候補の P(メイン)=1/3、P(サブ)=1/24。
 setPlan({'cyan-ex':'4'},{'cyan-ex':['',berries[3]]})
 near(fitOfBerry(berries[0]),(1/3)/0.8+(1/24)+(1-1/3-1/24)/1.35)
 near(fitOfBerry(berries[3]),1)
 // 3種指定は確定値に戻り、抽選期待値の表示も消える。
 setPlan({'cyan-ex':'4'},{'cyan-ex':[berries[0],berries[3],berries[4]]})
 near(fitOfBerry(berries[0]),1/0.8)
 near(fitOfBerry(berries[3]),1)
 near(fitOfBerry(berries[5]),1/1.35)
 near(favPairWeight(berries[0],berries[3]),1)
 near(favPairWeight(berries[0],berries[5]),0)
 assert(!cfg.favExpected && !cfg.warn)
 // 3種確定指定時はボックス上部に抽選期待値の補足を付けない。
 assert(!$('boxConditions').textContent.includes('抽選期待値'))
 // 重複指定はその欄を未指定として扱い、警告で知らせる。
 setPlan({'cyan-ex':'4'},{'cyan-ex':[berries[0],berries[0]]})
 assert(cfg.warn.includes('未指定として'))
 // 重複警告は好物選択欄の直下にも表示される。
 assert($('favWarn-cyan-ex').textContent.includes('未指定として'))
 near(fitOfBerry(berries[0]),1/0.8)
 for(const def of fieldDefs) $(fieldWeekId(def.id)).value='0'
 for(const def of fieldDefs.filter(d=>d.ex))
  fieldFavIds(def.id).forEach((id,i)=>$(id).value=berries[i])
 refresh()
}
const header11='ポケモン,レベル,スキルレベル,せいかく,食材1,食材2,食材3'
const bear11=(pat,l)=>'キテルグマ,'+l+',1,てれや,'+Array.from(pat,k=>({A:'ワカクサコーン',B:'マメミート',C:'とくせんエッグ'})[k]).join(',')
function try11(...entries){
 assert(readBox([header11,...entries].join('\n'),'TEST','csv',true))
 return all[0]
}
const abc11=try11(bear11('ABC',25))
assert.equal(abc11.target,'とくせんエッグ')
assert.equal(abc11.supply.now,0)
assert(abc11.supply.mid>0 && abc11.supply.future>abc11.supply.mid)
assert.equal(abc11.gap,100)
const competition=try11(bear11('ABC',25),bear11('AAC',60))
assert.equal(competition.q,abc11.q)
assert(competition.gap<abc11.gap && competition.long<abc11.long)
assert.equal(competition.supply.rival,all[1].today.food['とくせんエッグ'])
assert.equal(try11(bear11('ABB',29)).target,'マメミート')
const aab11=try11(bear11('AAB',59))
assert(aab11.supply.mid<aab11.supply.now && aab11.goal===59)
assert.equal(aab11.long,0)
assert.equal(try11(bear11('AAA',70)).lv,0)
$('shards').value=0
const blocked=try11(bear11('AAA',10))
assert.equal(blocked.short,0)
assert(blocked.long>0 && !blocked.best)
$('shards').value=''
refresh()
assert(all[0].short>0 && all[0].long===blocked.long)
assert.equal(try11(bear11('AAA',30)).supply.fixed,0)
try11(bear11('ABB',10),'チゴラス,20,1,てれや,マメミート,マメミート,マメミート')
assert.equal(all[0].supply.fixed,0)
$('who0').value=String(all[1].i);refresh()
assert.equal(all[0].supply.fixed,all[1].today.food['マメミート'])
assert(all[0].supply.fixed>0)
$('who0').value=''
assert(potComparison('マメミート').includes('併用'))
// 同じ進化系統でも食材別に判定する。育成資源と厳選判定を切り離す。
function roleFixture(key,l,pat,skills=[3,8]) {
 monDraft={key,N:names.indexOf('やんちゃ'),ss:[...skills,...Array(5-skills.length).fill(31)]}
 $('mLv').value=l;$('mSl').value=1;$('mFood').value=['AAA','AAB','AAC','ABA','ABB','ABC'].indexOf(pat)
 $('mNick').value='TEST'
 return encode5()
}
const potato='ほっこりポテト', milk='モーモーミルク'
const group12=[roleFixture(906,13,'ABA',[8,7,3]),roleFixture(908,30,'AAA'),roleFixture(906,13,'ABB',[8,14,7])]
for(const stock of [0,500,null]){
 inventory[family(906)]=stock
 assert(readBox(group12.join('\n'),'TEST','txt',true))
 const [aba,aaa,abb]=all
 assert.equal(summary.supply.owners[potato].p,aaa)
 assert(aaa.q>aba.q && aaa.lv>aba.lv && aaa.supply.mid>aba.supply.mid)
 assert.equal(aba.supply.factor,0.4)
 assert.equal(abb.target,milk)
 assert.equal(abb.supply.factor,1)
 assert(abb.long>0)
}
const milkBefore=all[2].long
assert(readBox([...group12,roleFixture(9,70,'AAA',[8,14,7])].join('\n'),'TEST','txt',true))
assert(all[2].long<milkBefore && all[2].supply.factor===0.65)
assert.equal(roleGroups(all,false).get(milk)[0].training,'育成完了')
$('foodLine').value='95';refresh()
assert.equal(all[0].supply.factor,1)
$('info').dataset={}
chooseRole(all[0].i,true)
assert.equal(all[1].supply.factor,0.4)
chooseRole(all[1].i,true)
assert(!all[0].pick && all[1].pick===potato)
chooseRole(all[2].i,true)
deleteMon(all[0].i)
boot5()
assert.deepEqual(picks5(),[potato,milk,null])
assert.equal($('foodLine').value,'95')
editMon(all[0].i)
assert($('mPick').checked)
$('mLv').value=32
assert(saveMon())
assert.deepEqual(picks5(),[potato,milk,null])
$('mFood').value=4
$('mFood').onchange()
assert(!$('mPick').checked && $('mPickNote').textContent.includes('解除'))
assert(saveMon())
assert.deepEqual(picks5(),[null,milk,null])
editMon(all[0].i)
$('mPick').checked=true;$('mPick').onchange()
assert.deepEqual(picks5(),[null,milk,null])
assert(saveMon());boot5()
assert.deepEqual(picks5(),[milk,null,null])
editMon(all[0].i)
$('mPick').checked=false;$('mPick').onchange()
assert(saveMon());boot5()
assert.deepEqual(picks5(),[null,null,null])
assert.equal(summary.supply.owners[milk].p,all[2])
$('foodLine').value='85'
// Lv.60の担当と同食材の別系統を同時に残す。順位と手動指定には触れない。
const pair13=[roleFixture(9,60,'AAA',[]),roleFixture(908,13,'ABB',[8,14,7,13]),roleFixture(26,70,'AAA',[0]),roleFixture(26,20,'AAA',[0])]
assert(readBox(pair13.join('\n'),'TEST','txt',true))
const scores13=all.map(p=>p.lv)
const milkRows=roleGroups(all,false).get(milk)
assert.equal(milkRows.length,2)
assert(milkRows[0].ready && milkRows[1].primary)
assert.equal(milkRows[0].p.pat,'AAA')
assert.equal(milkRows[1].p.pat,'ABB')
assert.notEqual(milkRows[0].p.b,milkRows[1].p.b)
assert(milkRows[1].future>milkRows[0].future)
assert.equal(milkRows[1].status,'追加候補')
const berryRows=roleGroups(all,true).get('ウブのみ')
assert.deepEqual(berryRows.map(x=>x.status),['厳選条件達成','追加候補'])
assert(berryRows.every(x=>x.now>0 && x.future>0))
assert.deepEqual(all.map(p=>p.lv),scores13)
// 厳選方針は条件達成と育成状況を別判定する。単独のきのみ担当の点数は変えない。
const late14 = {berry:true,T:15,ss:[3,13,6,0,31]}
assert(selectionResult(late14,policies.berry.presets[0]).qualified)
assert(!selectionResult(late14,policies.berry.presets[1]).qualified)
const early14 = {...late14,ss:[0,13,3,6,31]}
assert(selectionResult(early14,policies.berry.presets[3]).qualified)
assert(!selectionResult({...early14,T:0,mint:true},policies.berry.presets[3]).qualified)
assert(selectionResult({...early14,T:5},policies.berry.presets[1]).qualified)
assert(!selectionResult({...early14,T:5},policies.berry.presets[2]).qualified)
const speed14 = [25,50,1,2,25]
assert.equal(selectionResult(early14,speed14).upgrade.length,1)
assert.equal(selectionResult({...early14,ss:[0,13,3,6,7]},speed14).upgrade.length,0)
assert.equal(selectionResult(early14,[25,50,1,2,10]).upgrade.length,0)
assert.equal(selectionResult(early14,[25,50,1,3,50]).upgrade.length,0)
assert(selectionResult({...early14,ss:[0,13,3,7,31]},[25,50,1,3,70]).qualified)
assert(!selectionResult({...early14,ss:[0,13,3,7,31]},[25,50,1,3,50]).qualified)
assert.equal(selectionResult({...early14,T:5},speed14).upgrade.length,0)
setPolicy('berry',policies.berry.presets[2]);refresh()
assert.deepEqual(all.map(p=>p.lv),scores13)
assert.equal(roleGroups(all,true).get('ウブのみ')[0].status,'条件未達')
assert.equal(roleGroups(all,true).get('ウブのみ')[0].training,'育成完了')
chooseRole(all[2].i,true)
chooseRole(all[3].i,true)
boot5()
assert.deepEqual(picks5(),[null,null,'ウブのみ','ウブのみ'])
assert.deepEqual(readPolicies().berry,policies.berry.presets[2])
chooseRole(all[2].i,false)
deleteMon(all[2].i)
boot5()
assert.deepEqual(picks5(),[null,null,'ウブのみ'])
setPolicy('berry',policies.berry.presets[1])
const pair14=[roleFixture(908,30,'AAA',[8,14,7,13]),roleFixture(908,30,'AAA',[3,8])]
setPolicy('food',[85,50,0,0,70])
assert(readBox(pair14.join('\n'),'TEST','txt',true))
assert.equal(summary.supply.owners[potato].p,all[1])
assert.equal(all[0].supply.factor,0.4)
assert(!selectionResult({...all[1],T:14},[75,0,1,0,70]).qualified)
assert(readBox(roleFixture(908,30,'AAA',[14,13]),'TEST','txt',true))
assert.equal(selectionResult(all[0],[90,0,0,2,50]).upgrade.length,2)
setPolicy('food',policies.food.presets[1])
// 速度特化で置き換えられるのはおてボのみ。銀種の試算も同じ条件を使う。
const strict16 = [50,50,1,0,70,1,3,50]
const loose16 = [50,50,1,0,70,1,2,50]
const fast16 = {berry:true,T:15,ss:[0,13,7,31,31]}
const onlyM16 = {...fast16,ss:[0,7,31,31,31]}
const onlyS16 = {...fast16,ss:[0,13,31,31,31]}
assert.equal(selectionResult(fast16,strict16).route,'速度特化型')
assert.equal(selectionResult(early14,strict16).route,'おてボ型')
assert(!selectionResult(fast16,policies.berry.presets[2]).qualified)
assert(!selectionResult(onlyM16,strict16).qualified)
assert.equal(selectionResult(onlyM16,loose16).route,'速度特化型')
assert(!selectionResult({...fast16,T:0,mint:true},loose16).qualified)
assert(!selectionResult({...fast16,ss:[7,13,6,0,31]},strict16).qualified)
assert(!selectionResult({...fast16,ss:[0,13,6,7,31]},strict16).qualified)
assert(!selectionResult(onlyM16,[50,50,1,3,50,1,2,50]).qualified)
assert.equal(selectionResult(onlyS16,loose16).upgradeRoute,'速度特化型')
assert.equal(selectionResult(onlyS16,strict16).upgrade.length,0)
assert.equal(selectionResult({...onlyS16,ss:[0,13,31,31,7]},loose16).upgrade.length,0)
setPolicy('berry',[25,50,2,0,70])
assert.deepEqual(readPolicies().berry,[25,50,2,0,70,0,3,50])
setPolicy('berry',strict16)
assert(readBox(roleFixture(26,20,'AAA',[0,13,7]),'TEST','txt',true))
const before16=all[0].lv
persist5();boot5()
assert.equal(all[0].selection.route,'速度特化型')
assert(roleRow(roleGroups(all,true).get('ウブのみ')[0],true).includes('速度特化型'))
assert(selectionPanel(all[0]).includes('速度特化型'))
setPolicy('berry',policies.berry.presets[1]);refresh()
assert.equal(before16,all[0].lv)
// 速度下降の救済は性格条件だけ。設定期限、重複、ミント、速度特化と区別。
const down17={berry:true,L:16,T:names.indexOf('おだやか'),ss:[0,13,6,3,31]}
const allowS17=[50,70,3,0,50], allowM17=[50,70,4,0,50]
assert(!selectionResult(down17,[50,70,1,0,50]).qualified)
const offset17=selectionResult(down17,allowS17)
assert(offset17.qualified && offset17.checks.some(c=>c.note?.includes('0.03%短縮') && c.note.includes('未解放')))
assert(!selectionResult(down17,allowM17).qualified)
assert.equal(selectionResult(down17,allowM17).upgrade.length,1)
const withM17=selectionResult({...down17,ss:[0,7,6,3,31]},allowM17)
assert(withM17.qualified && withM17.checks.some(c=>c.note?.includes('7.55%短縮')))
assert(!selectionResult({...down17,ss:[0,6,31,3,13]},allowS17).qualified)
assert(!selectionResult({...down17,ss:[0,6,31,3,31]},allowS17).qualified)
assert(selectionResult({...down17,T:0,mint:true,ss:[0,6,31,3,31]},allowM17).qualified)
assert(!selectionResult({...down17,ss:[0,7,13,31,31]},[50,50,3,0,50,1,3,50]).qualified)
assert(!selectionResult(down17,[50,70,3,2,50]).qualified)
assert(!selectionResult({...down17,ss:[0,13,6,3,7]},allowM17).upgrade.length)
const std18=policies.berry.presets[1]
assert(selectionResult({...down17,ss:[0,31,31,7,31]},std18).qualified)
assert(!selectionResult({...down17,ss:[0,31,31,31,13]},std18).qualified)
assert(!selectionResult({...down17,ss:[0,31,31,31,31]},std18).qualified)
assert(selectionResult({...down17,T:0,ss:[0,31,31,31,31]},std18).qualified)
for (const old of [[50,0,1,0,70],[50,0,1,0,70,0,3,50]]) {
 restoreBerryPolicy({policies:{berry:old}})
 assert.deepEqual(readPolicies().berry,std18)
}
restoreBerryPolicy({policies:{berry:[25,0,1,0,70]}})
assert.deepEqual(readPolicies().berry.slice(0,5),[25,0,1,0,70])
setPolicy('berry',[50,0,1,0,70])
persist5();boot5()
assert.equal($('berryNature').value,'1')
setPolicy('berry',std18)
const testMenu=[[1,'TEST',10,1,{a:5,b:5}]]
assert.equal(mealGain(testMenu,{a:15},{},{a:8,b:3}).gain,0.2)
assert.equal(mealGain(testMenu,{}, {a:5},{b:3}).gain,0)
assert.deepEqual(mealGain(testMenu,{}, {},{a:8,b:3}).items,['a','b'])
assert(!clash(380,[{p:{id:381}}]))
assert(clash(380,[{p:{id:243}}]))
assert(clash(380,[{p:{id:380}}]))
for(const ext of ['csv','tsv']){
 const sep=ext==='csv'?',':'\t'
 const header='ポケモン,レベル,スキルレベル,せいかく,食材1,食材2,食材3,ニックネーム'
 for(const k of [4121,4229]){
  const row=[db[k][0],10,1,'てれや',...Array(3).fill(db[k][3]),'TEST'].join(',')
  const input=[header,row,row].join('\n').replaceAll(',',sep)
  assert.equal(unpack(input,false,ext).pending.length,2)
  const {rows}=unpack(input,false,ext,{1:k,2:k+11*4096})
  assert.deepEqual(rows.map(p=>p.f),[1,12])
  assert.equal(parse(rows[1].source,0,false).f,12)
  const explicit=[header+',フォーム',row+',Halloween2'].join('\n').replaceAll(',',sep)
  assert.equal(unpack(explicit,false,ext).rows[0].f,12)
 }
 const text=[header,'ミュウ,60,1,すなお,とくせんエッグ,げきからハーブ,おいしいシッポ,TEST','ダークライ,60,1,すなお,マメミート,,めざましコーヒー,TEST'].join('\n').replaceAll(',',sep)
 const result=unpack(text,false,ext)
 assert.equal(result.bad.length,0)
 const [m,d]=result.rows
 for(const p of [m,d]) p.time=fieldTime(p)
 assert.deepEqual(m.specialSlots,[2,3,6])
 assert.deepEqual(d.specialSlots,[3,0,8])
 assert.deepEqual(parse(m.source,0,false).specialSlots,[2,3,6])
 assert(!daily(m,59).food['おいしいシッポ'])
 assert(daily(m,60).food['おいしいシッポ']>0)
 assert(daily(d,60).food['めざましコーヒー']>0)
 assert(compatible(d,'食材・めざましコーヒー'))
}
assert.throws(()=>SpecialFood.pack(151,[6,0,0]))
assert.deepEqual(storageKeys('/abc/'),storageKeys('/abc/index.html'))
assert.notEqual(storageKeys('/abc/')[0],storageKeys('/def/')[0])
const oldBox=JSON.stringify({box:[testBox[0]],counts:[1,0,''],items:{}})
localStorage.removeItem(store5);localStorage.setItem(legacyKey,oldBox);boot5()
assert.equal(localStorage.getItem(store5),oldBox)
assert.equal(cfg.shards,Infinity)
assert.equal(localStorage.getItem(legacyKey),null)
const otherBox=JSON.stringify({box:[testBox[1]],counts:[],items:{}})
localStorage.setItem(legacyKey,otherBox);boot5()
assert.equal(all[0].id,1);assert.equal(legacyRecord,otherBox)
assert.equal(localStorage.getItem(legacyKey),otherBox)
localStorage.removeItem(legacyKey)

readBox('','TEST','txt',true)
monDraft={key:1,N:0,ss:[31,31,31,31,31],i:null}
saveMon();assert.equal(all.length,1);assert.equal(all[0].nick,'TEST')
monDraft.i=all[0].i;$('mNick').value='EDIT';saveMon()
assert.equal(all.length,1);assert.equal(all[0].nick,'EDIT')
monDraft.i=null
inventory[family(1)]=10;$('g').value='3';persist5()
all=[];inventory[family(1)]=null;boot5()
assert.equal(all.length,1);assert.equal(inventory[family(1)],10)
$('mNick').value='SECOND';saveMon()
assert.equal(all.length,2)
const accept=confirm
confirm=()=>false;deleteMon(all[0].i);assert.equal(all.length,2)
confirm=accept;deleteMon(all[0].i);boot5()
assert.equal(all.length,1);assert.equal(all[0].nick,'SECOND')
assert.equal(inventory[family(1)],10)
deleteMon(all[0].i);boot5();assert.equal(all.length,0)
saveMon()
for(const id of Object.keys(deleteGroups))$(id).checked=true;deleteSelected();boot5()
assert(!all.length && !num('g') && inventory[family(1)]===null)
// 育成上限の境界、到達後のたね、担当別フィルターと保存の対応。
assert(foodList.every(key=>foodDex.includes(key)),foodList.filter(key=>!foodDex.includes(key)).join(','))
assert(berries.every(key=>berryDex.includes(key)),berries.filter(key=>!berryDex.includes(key)).join(','))
const cappedBox = [29,30,59,60].map(()=>roleFixture(760,25,'ABC'))
cappedBox.push(roleFixture(26,25,'AAA',[13,3,0]),roleFixture(760,30,'ABB'))
$('g').value=5;$('z').value=3
assert(readBox(cappedBox.join('\n'),'TEST','txt',true,[],[],null,[29,30,59,60,'current',30]))
const capped = [...all].sort((a,b)=>a.i-b.i)
assert.deepEqual(capped.slice(0,4).map(p=>p.target),['ワカクサコーン','マメミート','マメミート','とくせんエッグ'])
for(const p of capped) {
 assert(p.goal<=p.ceiling && p.choices.every(x=>x.l<=p.ceiling))
 assert.equal(pricing(p,50).length,p.ceiling-p.L)
 if(atLimit(p)) assert(!p.lv && !p.short && !p.long && !p.best && !p.end)
}
assert(capped[4].gold>0 && capped[4].silver>0)
assert(!capped[4].selection.qualified && !foodDone(capped[5]))
// 全食材・きのみの配色と未知の名前へのフォールバックを確認。
for (const key of [...foodList,...berries]) {
  assert.equal(itemColors.get(key).length,2)
  assert(itemColors.get(key).every(color=>/^#[0-9a-f]{6}$/i.test(color)))
  assert(itemLabel(key).includes('aria-hidden="true"') && itemLabel(key).includes(key))
}
for (const key of Object.keys(inventory)) assert(candyDot(key).includes('aria-hidden="true"'),key)
assert.equal(itemLabel('未解放・不明'),'未解放・不明')
const supplyFixture = {
 sources: Object.fromEntries(foodList.map(key=>[key,[]])),
 fixed: { [milk]:7, [potato]:9 }
}
supplyFixture.sources[milk] = [{today:{food:{[milk]:3}}},{today:{food:{[milk]:2}}}]
assert.equal(supplyRows(supplyFixture,'most')[0].key,milk)
assert.equal(supplyRows(supplyFixture,'least').at(-1).total,10)
assert.equal(supplyRows(supplyFixture,'dex')[0].key,foodDex[0])
assert.equal(supplyRows(supplyFixture,'asc')[0].key,'とくせんリンゴ')
assert.equal(supplyRows(supplyFixture,'desc')[0].key,'おいしいシッポ')
const roleSet = roleGroups(capped,false)
assert.equal(visibleRoles(roleSet,false,'dex',['untrained']).length,3)
assert.equal(visibleRoles(roleSet,false,'kana',['empty']).length,foodList.length-3)
assert.equal(visibleRoles(roleSet,false,'dex',['trained']).length,0)
assert.equal(visibleRoles(roleSet,false,'dex',['selected']).length+visibleRoles(roleSet,false,'dex',['open']).length,foodList.length)
for (const berry of [true,false]) {
 const groups = roleGroups(capped,berry)
 const energy = berry ? berryBase : ingredientBase
 const values = visibleRoles(groups,berry,'asc',[]).map(([key])=>energy[key])
 assert(values.every(Number.isFinite))
 assert.deepEqual(values,[...values].sort((a,b)=>a-b))
 assert.deepEqual(visibleRoles(groups,berry,'desc',[]).map(([key])=>energy[key]),values.reverse())
}
assert.equal(visibleRoles(roleSet,false,'dex',['empty','untrained']).length,foodList.length)
assert.equal(visibleRoles(roleSet,false,'dex',['empty','selected']).length,0)
persist5();boot5()
assert.deepEqual(levelLimits5(),[29,30,59,60,'current',30])
deleteMon(1);boot5()
assert.deepEqual(levelLimits5(),[29,59,60,'current',30])
assert(readBox(cappedBox.join('\n'),'TEST','txt'))
assert(all.every(p=>p.levelLimit===null && p.ceiling===70))
// スキーマ検証・移行表（#35 PR1）：現行・旧形式・未知版・型違い・欠落・
// 余分・範囲外・重複の検出と、空欄・0・null・未設定の区別保持。
{
 assert.deepEqual([...settingSpecIds].sort(),[...settingIds].sort())
 const catalog=settingCatalog()
 const clone=v=>JSON.parse(JSON.stringify(v))
 const current={format:'sleep-checker-settings',version:1,
  exportedAt:'2026-12-17T00:00:00+09:00',appVersion:'0.14.3',
  values:Object.fromEntries(settingIds.map(id=>[id,settingSpecs[id].default])),
  policies:{berry:[...policies.berry.presets[1]],food:[...policies.food.presets[1]]},
  roles:roleDefaults.map(n=>roles[n])}
 assert(validTransfer(current))
 // 旧形式（strictShards・boostCapなし、exportedAt・appVersionなし）は
 // 移行表で既定オン・未設定に補われ、意味が保たれる。
 const legacy=clone(current)
 delete legacy.values.strictShards; delete legacy.values.boostCap
 delete legacy.exportedAt; delete legacy.appVersion
 assert(validTransfer(legacy))
 const migrated=migrateSettingValues(legacy.values)
 assert.equal(migrated.strictShards,true); assert.equal(migrated.boostCap,'')
 assert(!Object.hasOwn(legacy.values,'strictShards')) // 入力は書き換えない
 assert.deepEqual(migrateSettingValues(migrated),migrated) // 往復で不変
 assert(validSettingValues(legacy.values,catalog))
 assert(validSettingValues(migrated,catalog))
 // 既にある値は移行で変えない（空欄・0の区別を含む）。
 assert.equal(migrateSettingValues({strictShards:false,boostCap:'0'}).strictShards,false)
 assert.equal(migrateSettingValues({strictShards:false,boostCap:'0'}).boostCap,'0')
 // 未知の将来版は現行版・不正形式と区別し、検証は通さない。
 assert.equal(schemaVersionState({version:1},1),'current')
 assert.equal(schemaVersionState({version:2},1),'unknown')
 assert.equal(schemaVersionState({version:'1'},1),'invalid')
 assert.equal(schemaVersionState(null,1),'invalid')
 const future=clone(current); future.version=2
 assert(!validTransfer(future))
 assert(!validSettingsData({version:2,values:{}}))
 assert(validSettingsData({version:1,values:{}}))
 assert(!validSettingsData({version:1,values:[]}))
 assert(!validFieldUnlock({version:2,unlocked:['wakakusa']}))
 // 型違い・範囲外・刻み違い・欠落・余分は全体拒否。
 const badValues=[
  v=>{v['weeks-cyan']='4.5'}, v=>{v['weeks-cyan']=2},
  v=>{v['weeks-cyan']='1.234'}, v=>{v.camp='true'},
  v=>{v.gather='2.3'}, v=>{v.pot='0'}, v=>{v.days='8'},
  v=>{delete v.pot}, v=>{v.unknown='1'}, v=>{delete v['weeks-cyan']},
  v=>{v['fav-cyan-ex-main']=berries[3]}, // シアンEXのメインはシアンの3種だけ
  v=>{v['fav-wakakusa-ex-main']='存在しないのみ'},
  v=>{v.boostCap=123},
  v=>{v.strictShards='yes'}, v=>{v.energy='.5'},
  v=>{v.field='3'}, // 従来項目と週割り振りの混在は拒否
 ]
 for(const mutate of badValues){
  const data=clone(current); mutate(data.values)
  assert(!validTransfer(data),JSON.stringify(data.values))
 }
 // 境界と空欄・0は受け付ける。
 for(const [id,value] of [['weeks-cyan','0'],['weeks-cyan','4'],
   ['weeks-cyan','1.32'],['gather','2.25'],
   ['capInv','0'],['boostCap',''],['boostCap','0'],
   ['fav-cyan-ex-main',berries[0]],['fav-cyan-ex-main',''],
   ['fav-wakakusa-ex-main',berries[3]]])
  assert(validSetting(id,value),id+'='+value)
 // 従来のフィールド指定（旧形式）は検証を通し、週割り振りへ
 // 決定的に変換する（#13）。変換後の値は現行形式として通る。
 {
  const legacyValues=(field,ex,weight)=>{
   const values=clone(current.values)
   for(const id of fieldPlanIds) delete values[id]
   Object.assign(values,{field,ex,weight,
    mainB:berries[0],sub1:berries[1],sub2:berries[2]})
   return values
  }
  const lapis=legacyValues('3','2','50')
  assert(validSettingValues(lapis,catalog))
  const converted=migrateSettingValues(lapis)
  assert.equal(converted['weeks-lapis'],'2')
  assert.equal(converted['weeks-cyan-ex'],'2')
  assert.equal(converted['fav-cyan-ex-main'],berries[0])
  assert(!legacySettingIds.some(id=>Object.hasOwn(converted,id)))
  assert(validSettingValues(converted,catalog))
  assert.deepEqual(migrateSettingValues(converted),converted)
  // 均等＋通常のみは全て0（中立）で従来順位を再現する。
  const neutral=migrateSettingValues(legacyValues('-1','0','50'))
  assert(fieldDefs.every(def=>neutral[fieldWeekId(def.id)]==='0'))
  // 単独重視はその島4週、EX比率の端数は週数にそのまま出る。
  assert.equal(migrateSettingValues(legacyValues('0','0','50'))['weeks-cyan'],'4')
  const third=migrateSettingValues(legacyValues('-1','1','33'))
  assert.equal(third['weeks-wakakusa-ex'],'1.32')
  assert.equal(third['weeks-wakakusa'],'2.68')
  // 旧形式の不正値・欠落は全体拒否。
  for(const mutate of [v=>{v.field='6'},v=>{v.weight='101'},
      v=>{delete v.mainB},v=>{v.mainB='存在しないのみ'}]){
   const values=legacyValues('3','2','50'); mutate(values)
   assert(!validSettingValues(values,catalog))
  }
  // 設定JSON・完全バックアップの旧形式も同じ変換を通る。
  const legacyTransfer=clone(current); legacyTransfer.values=lapis
  assert(validTransfer(legacyTransfer))
 }
 // 方針・役割・解放状況・資源の検出。
 const badData=[
  d=>{d.policies.berry.pop()}, d=>{d.policies.food[0]=999},
  d=>{delete d.policies.food}, d=>{d.roles.pop()},
  d=>{d.roles[0]='存在しない役割'},
  d=>{d.fields={version:1,unlocked:['wakakusa','wakakusa']}},
  d=>{d.fields={version:1,unlocked:['nope']}},
  d=>{d.extra=1}, d=>{d.exportedAt=123},
 ]
 for(const mutate of badData){
  const data=clone(current); mutate(data)
  assert(!validTransfer(data))
 }
 // 穴のある解放状況は現行互換で通し、累積形に正規化する。
 assert(validFieldUnlock({version:1,unlocked:['cyan-ex']}))
 assert.deepEqual(normalizeFieldUnlock(['cyan-ex']),['wakakusa','cyan','cyan-ex'])
 const withResources=clone(current)
 withResources.resources={counts:[0,0,'',0,0,0],confirmedCounts:['g'],
  items:Object.fromEntries(itemKeys.map(k=>[k,null]))}
 assert(validTransfer(withResources)) // shards空欄＝無制限、items null＝不明
 withResources.resources.items[itemKeys[0]]=0 // 0個で確認済みも区別して通す
 assert(validTransfer(withResources))
 const badResources=[
  r=>{r.counts[0]=''}, r=>{r.counts[2]=-1}, r=>{r.counts[2]=1.5},
  r=>{r.counts.pop()}, r=>{r.confirmedCounts=['g','g']},
  r=>{r.confirmedCounts=['nope']},
  r=>{r.items.extra=0}, r=>{r.items[itemKeys[0]]=-1},
  r=>{r.items[itemKeys[0]]='0'},
 ]
 for(const mutate of badResources){
  const data=clone(withResources); mutate(data.resources)
  assert(!validTransfer(data))
 }
 // 新種族追加前の版（在庫キー148項目）の設定JSONも通す。欠落した
 // 既知キーは未入力として読み込む（#141）。未知キーは上のとおり拒否。
 const oldTransfer=clone(withResources)
 assert(itemKeys.includes('ユキハミ') && itemKeys.length===149)
 delete oldTransfer.resources.items['ユキハミ']
 oldTransfer.resources.items['リオル']=167
 oldTransfer.resources.items['コイル']=0
 assert.equal(Object.keys(oldTransfer.resources.items).length,148)
 assert(validTransfer(oldTransfer))
}
// 本体レコードのスキーマ検証・移行表・保持（#35 PR2）：現行・旧形式・
// 未知版・型違い・欠落・余分・配列長不一致・範囲外・重複の検出と、
// 空欄・0・null・未設定の区別保持、往復で意味不変。
{
 const clone=v=>JSON.parse(JSON.stringify(v))
 const catalog=recordCatalog()
 const current=JSON.parse(recordPayload())
 assert.equal(current.version,1)
 assert.equal(recordDataState(current,catalog),'current')
 assert(validRecordData(current,catalog))
 assert.deepEqual(migrateRecordData(current,catalog),current) // 往復で不変
 // 旧形式（版なし・項目なし・counts後ろ欠落・items一部欠落）は
 // 移行表で現行形式へ寄せ、既にある値の意味を変えない。
 const legacy=clone(current)
 for(const k of ['version','team','foodPicks','keepForms','levelLimits',
   'policies','berryPolicyVersion','confirmedCounts']) delete legacy[k]
 legacy.counts=[1,0,'']
 legacy.items={[itemKeys[0]]:0}
 assert.equal(recordDataState(legacy,catalog),'legacy')
 const migrated=migrateRecordData(legacy,catalog)
 assert.equal(recordDataState(migrated,catalog),'current')
 assert.deepEqual(migrated.box,current.box)
 assert.deepEqual(migrated.counts,[1,0,'',0,0,0]) // 空欄＝無制限を保持
 assert.equal(migrated.items[itemKeys[0]],0) // 0個で確認済み
 assert.equal(migrated.items[itemKeys[1]],null) // 欠落＝不明
 assert(migrated.foodPicks.every(v=>v===null))
 assert(migrated.keepForms.every(v=>v===false))
 assert(migrated.levelLimits.every(v=>v===null))
 assert.deepEqual(migrateRecordData(migrated,catalog),migrated)
 assert(!Object.hasOwn(legacy,'version')) // 入力は書き換えない
 // 新種族追加前の版（v0.17.7相当・在庫148項目）の現行形式レコードも
 // 読める。ユキハミの在庫キーが無くても不正にせず、未入力（null）で
 // 補い、既存の0個・個数・かけら空欄（無制限）を維持する（#141）。
 const oldRecord=clone(current)
 assert(itemKeys.includes('ユキハミ') && itemKeys.length===149)
 delete oldRecord.items['ユキハミ']
 oldRecord.items['リオル']=167; oldRecord.items['コイル']=0
 oldRecord.counts[2]=''
 assert.equal(Object.keys(oldRecord.items).length,148)
 assert.equal(recordDataState(oldRecord,catalog),'current')
 const oldMigrated=migrateRecordData(oldRecord,catalog)
 assert.equal(oldMigrated.items['ユキハミ'],null)
 assert.equal(oldMigrated.items['リオル'],167)
 assert.equal(oldMigrated.items['コイル'],0)
 assert.equal(oldMigrated.counts[2],'')
 assert.equal(recordDataState(oldMigrated,catalog),'current')
 // 旧標準のきのみ方針は現行標準へ、旧5項目のカスタムは補って保持。
 const oldBerry=clone(legacy)
 oldBerry.policies={berry:[50,0,1,0,70],food:[85,0,0,0,70]}
 assert.equal(recordDataState(oldBerry,catalog),'legacy')
 assert.deepEqual(migrateRecordData(oldBerry,catalog).policies.berry,
   policies.berry.presets[1])
 const customBerry=clone(legacy)
 customBerry.policies={berry:[25,0,1,0,70],food:[85,0,0,0,70]}
 assert.deepEqual(migrateRecordData(customBerry,catalog).policies.berry,
   [25,0,1,0,70,0,3,50])
 // policies の代わりの foodLine も旧形式として読む。
 const foodLine=clone(legacy); foodLine.foodLine=95
 assert.equal(recordDataState(foodLine,catalog),'legacy')
 assert.deepEqual(migrateRecordData(foodLine,catalog).policies.food,
   [95,0,0,0,70])
 // 未知の将来版は不正と区別し、検証は通さない。
 const future=clone(current); future.version=2
 assert.equal(recordDataState(future,catalog),'unknown')
 assert(!validRecordData(future,catalog))
 const futureBerry=clone(current); futureBerry.berryPolicyVersion=3
 assert.equal(recordDataState(futureBerry,catalog),'unknown')
 assert.equal(settingsDataState({version:2,values:{}}),'unknown')
 assert.equal(settingsDataState({version:1,values:[]}),'invalid')
 assert.equal(fieldUnlockDataState({version:2,unlocked:[]},fieldUnlockIds),
   'unknown')
 assert.equal(fieldUnlockDataState({version:1,unlocked:['nope']},
   fieldUnlockIds),'invalid')
 // 型違い・欠落・余分・配列長不一致・範囲外・重複は全体を不正とする。
 const badRecords=[
  d=>{d.version=0}, d=>{d.version='1'}, d=>{delete d.team},
  d=>{d.extra=1}, d=>{d.box[0]=123}, d=>{d.box[0]='!!'},
  d=>{d.team.pop()}, d=>{d.team[0].role='存在しない役割'},
  d=>{d.team[0].index=d.box.length}, d=>{d.team[0].extra=1},
  d=>{d.foodPicks.pop()}, d=>{d.foodPicks[0]='存在しない食材'},
  d=>{d.keepForms[0]='yes'}, d=>{d.levelLimits[0]=71},
  d=>{d.levelLimits[0]=0}, d=>{d.policies.berry.pop()},
  d=>{d.policies.food[0]=999}, d=>{delete d.policies.food},
  d=>{d.counts.pop()}, d=>{d.counts[0]=''}, d=>{d.counts[2]=-1},
  d=>{d.confirmedCounts=['g','g']}, d=>{d.confirmedCounts=['nope']},
  d=>{d.items.extra=0}, d=>{d.items[itemKeys[0]]='0'},
  d=>{d.items[itemKeys[0]]=-1}, d=>{d.berryPolicyVersion='2'},
 ]
 for(const mutate of badRecords){
  const data=clone(current); mutate(data)
  assert.equal(recordDataState(data,catalog),'invalid',JSON.stringify(data))
 }
 // 旧形式でも、項目があるのに長さ不一致・型違いなら黙って落とさない。
 const badLegacy=[
  d=>{d.foodPicks=[null]}, d=>{d.keepForms=['yes']},
  d=>{d.levelLimits=[71]}, d=>{d.counts=[1,0,'',0,0,0,0]},
  d=>{d.items={extra:0}}, d=>{d.foodLine=999}, d=>{d.extra=1},
  d=>{delete d.box}, d=>{delete d.counts}, d=>{delete d.items},
 ]
 for(const mutate of badLegacy){
  const data=clone(legacy); mutate(data)
  assert.equal(recordDataState(data,catalog),'invalid',JSON.stringify(data))
 }
 // 保持中のキーへの書き込み・削除・複数キー更新は止まり、
 // 明示的な解除でのみ書けるようになる。
 localStorage.setItem('t:keep','old')
 storageProtect('t:keep',{kind:'record'})
 assert.equal(storageWrite('t:keep','new'),false)
 assert.equal(storageRemove('t:keep'),false)
 assert.equal(storageCommit([['t:keep','new'],['t:other','x']]),'rolled-back')
 assert.equal(localStorage.getItem('t:keep'),'old')
 assert.equal(localStorage.getItem('t:other'),null)
 storageUnprotect('t:keep')
 assert.equal(storageWrite('t:keep','new'),true)
 localStorage.removeItem('t:keep')
}
// 完全バックアップ形式（#4 PR1）：書き出しUIのチェック項目と1対1の
// セクション型。全選択が完全バックアップ、部分選択も検証を通り、
// 未知版・余分・空・長さ不一致・型違いは全体拒否。同名個体と
// 空欄・0・null・未設定の区別を保持する。ボックスなし・
// パラメーターあり・並び順なしは従来の設定共有JSONになる。
{
 const clone=v=>JSON.parse(JSON.stringify(v))
 $('sort').options=['lv','short','long','gold','silver','delta','gap','q','i','dex','level','name'].map(value=>({value}))
 $('sort').value='dex'
 const data=exportBackup(new Date('2026-12-17T00:00:00+09:00'))
 // 簡易DOMではチェックボックス等の型が実ブラウザと違うため、設定値は
 // 仕様表の既定値に寄せて形式検証を見る（実書き出しはブラウザ試験）。
 data.parameters.values=Object.fromEntries(settingIds.map(id=>[id,settingSpecs[id].default]))
 assert.equal(data.format,'sleep-checker-backup'); assert.equal(data.version,1)
 assert(validBackup(data))
 assert.equal(data.fields,fieldUnlocked ? data.fields : null)
 assert.equal(data.sort.key,'dex')
 const record=JSON.parse(recordPayload())
 assert.deepEqual(data.box,{box:record.box,team:record.team,
  foodPicks:record.foodPicks,keepForms:record.keepForms,
  levelLimits:record.levelLimits})
 assert.deepEqual(data.parameters.policies,record.policies)
 assert.deepEqual(data.parameters.roles,record.team.map(slot=>slot.role))
 assert.deepEqual(data.resources,{counts:record.counts,
  confirmedCounts:record.confirmedCounts,items:record.items})
 // 同名・同内容の個体が並んでも行として保持され、検証を通る。
 const dup=clone(data)
 dup.box.box.push(dup.box.box[0])
 for(const k of ['foodPicks','keepForms','levelLimits']) dup.box[k].push(dup.box[k][0])
 assert(validBackup(dup))
 // 部分選択（1セクションだけ、解放状況あり、旧設定項目なし）も通る。
 const variants=[d=>{d.fields={version:1,unlocked:['wakakusa','cyan']}},
  d=>{delete d.sort}, d=>{delete d.exportedAt;delete d.appVersion},
  d=>{delete d.parameters.values.strictShards;delete d.parameters.values.boostCap},
  d=>{for(const k of ['parameters','fields','resources','sort']) delete d[k]},
  d=>{for(const k of ['box','fields','resources','sort']) delete d[k]},
  d=>{for(const k of ['box','parameters','resources','sort']) delete d[k]},
  d=>{for(const k of ['box','parameters','fields','sort']) delete d[k]},
  d=>{for(const k of ['box','parameters','fields','resources']) delete d[k]}]
 for(const mutate of variants){ const d=clone(data); mutate(d); assert(validBackup(d)) }
 const bad=[d=>{d.version=2}, d=>{d.format='sleep-checker-settings'},
  d=>{d.extra=1},
  d=>{for(const k of ['box','parameters','fields','resources','sort']) delete d[k]},
  d=>{d.fields={version:1,unlocked:['nope']}},
  d=>{d.fields={version:2,unlocked:[]}},
  d=>{d.box.foodPicks.pop()}, d=>{d.box.keepForms[0]='yes'},
  d=>{d.box.extra=1}, d=>{d.box.team[0].index=d.box.box.length},
  d=>{d.parameters.extra=1}, d=>{delete d.parameters.values.pot},
  d=>{d.parameters.values.pot='0'},
  d=>{d.parameters.roles[0]=d.parameters.roles[0]==='自由'?'きのみ':'自由'},
  d=>{d.parameters.policies.berry[0]=999},
  d=>{d.resources.counts[0]=-1}, d=>{d.resources.items.extra=1},
  d=>{d.resources.items['リオル']=-1},
  d=>{d.sort.key='nope'}, d=>{d.sort.dirs={lv:'up'}},
  d=>{d.sort.dirs={nope:'asc'}}, d=>{d.sort.extra=1},
  d=>{d.exportedAt=123}]
 for(const mutate of bad){ const d=clone(data); mutate(d); assert(!validBackup(d),JSON.stringify(d).slice(0,120)) }
 // 新種族追加前の版（v0.17.7相当・在庫148項目）の完全バックアップも
 // 復元できる。欠落キーは未入力として読み込み、既存値は維持する（#141）。
 const oldBackup=clone(data)
 delete oldBackup.resources.items['ユキハミ']
 oldBackup.resources.items['リオル']=167; oldBackup.resources.items['コイル']=0
 assert.equal(Object.keys(oldBackup.resources.items).length,148)
 assert(validBackup(oldBackup))
 // 選択による形式の切り替え：設定共有は従来形式で検証を通る。
 const share=exportData(new Date(),
  {box:false,parameters:true,fields:true,resources:true,sort:false})
 share.values=data.parameters.values
 assert.equal(share.format,'sleep-checker-settings')
 assert(validTransfer(share))
 const partial=exportData(new Date(),
  {box:false,parameters:false,fields:true,resources:false,sort:true})
 assert.equal(partial.format,'sleep-checker-backup')
 assert(validBackup(partial))
 assert(!('box' in partial) && !('parameters' in partial))
}
// 保存アダプタ（#34）：複数キー更新の途中失敗で更新前に戻ることを
// キー不在・既存値・削除の組み合わせと各書き込み位置で確認する。
{
 const rawSet=localStorage.setItem, rawRemove=localStorage.removeItem, rawGet=localStorage.getItem
 const reset=()=>{localStorage.setItem=rawSet;localStorage.removeItem=rawRemove;localStorage.getItem=rawGet
  for(const k of ['t:a','t:b','t:c']) rawRemove(k); rawSet('t:a','old-a'); rawSet('t:c','old-c')}
 const state=()=>[rawGet('t:a'),rawGet('t:b'),rawGet('t:c')]
 // 全成功（更新・新規・削除）
 reset()
 assert.equal(storageCommit([['t:a','new-a'],['t:b','new-b'],['t:c',null]]),'ok')
 assert.deepEqual(state(),['new-a','new-b',null])
 // 各位置で1回だけ失敗させる。保存状態は更新前にそろう。
 for(const failAt of [1,2,3]){
  reset(); let calls=0
  const fail=fn=>(k,v)=>{ if(++calls===failAt) throw Error('injected'); return fn(k,v) }
  localStorage.setItem=fail(rawSet); localStorage.removeItem=fail(rawRemove)
  assert.equal(storageCommit([['t:a','new-a'],['t:b','new-b'],['t:c',null]]),'rolled-back')
  assert.deepEqual(state(),['old-a',null,'old-c'])
 }
 // ロールバック自体も失敗したら区別して返す。
 reset(); let calls=0
 localStorage.setItem=(k,v)=>{ if(++calls>=2) throw Error('injected'); return rawSet(k,v) }
 assert.equal(storageCommit([['t:a','new-a'],['t:b','new-b']]),'rollback-failed')
 // 現値を控えられない場合は何も書かない。
 reset(); localStorage.getItem=()=>{throw Error('injected')}
 assert.equal(storageCommit([['t:a','new-a']]),'rolled-back')
 localStorage.getItem=rawGet; assert.deepEqual(state(),['old-a',null,'old-c'])
 // 単一キーの成功・失敗の明示。
 assert.equal(storageWrite('t:a','x'),true); assert.deepEqual(storageRead('t:a'),{ok:true,value:'x'})
 assert.equal(storageRemove('t:a'),true); assert.deepEqual(storageRead('t:a'),{ok:true,value:null})
 localStorage.setItem=()=>{throw Error('injected')}; assert.equal(storageWrite('t:a','x'),false)
 localStorage.removeItem=()=>{throw Error('injected')}; assert.equal(storageRemove('t:a'),false)
 localStorage.getItem=()=>{throw Error('injected')}; assert.deepEqual(storageRead('t:a'),{ok:false,value:null})
 reset(); for(const k of ['t:a','t:b','t:c']) rawRemove(k)
}
console.log('PASS',dex5.length,'species/forms',itemKeys.length,'inventory fields')
`,
  {
    digest: (x) => require('node:crypto').createHash('sha256').update(x).digest('hex'),
    assert,
    document,
    window: document,
    console,
    Option: class {},
    location: { pathname: '/' },
    atob,
    btoa,
    confirm: () => true,
    localStorage: {
      getItem: (k) => data.get(k) || null,
      removeItem: (k) => data.delete(k),
      setItem: (k, v) => data.set(k, v),
    },
  },
)
