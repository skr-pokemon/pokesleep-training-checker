// Node.js 20+　簡易DOMで初期化・保存・削除と図鑑の計算を検査
const vm=require('node:vm'),assert=require('node:assert/strict')
const html=require('node:fs').readFileSync(__dirname+'/index.html','utf8')
assert(!/refPages|restoreSample|\bsample\s*=|data:image|fetch\(|XMLHttpRequest/.test(html))
const map={},data=new Map()
const el=()=>({value:'',textContent:'',checked:false,classList:{toggle(){}},add(){},addEventListener(){},setAttribute(){},replaceChildren(){},showModal(){},close(){},focus(){},style:{}})
for(const m of html.matchAll(/<(input|select|textarea)\b[^>]*\bid="([^"]+)"[^>]*>/g)){
 const e=map[m[2]]=el(),v=m[1]==='select'?html.slice(m.index).split('</select>')[0]:m[0]
 e.value=(v.match(/value="([^"]*)" selected/)||v.match(/value="([^"]*)"/))?.[1]||''
 e.checked=m[0].includes('checked')
}
const document={...el(),body:el(),getElementById:k=>map[k]??=el(),querySelector:el,querySelectorAll:()=>[]}
vm.runInNewContext(html.split('<script>')[1].split('</script>')[0]+`
assert(simple && !all.length && stock5.every(k=>$(k).value==='0'))
assert(itemKeys.every(k=>inventory[k]===null))
const testBox=[]
for(const key of dex5){
 monDraft={key,N:0,ss:[31,31,31,31,31]}
 $('mLv').value='10';$('mSl').value='1';$('mFood').value='0';$('mNick').value='TEST'
 testBox.push(encode5())
 const p=parse(encode5(),0,false)
 assert(p.orig && rates[p.orig] && family(p.id) in inventory,p.orig)
}
assert(readBox(testBox.join('\\n'),'TEST','txt',true))
assert.equal(all.length,dex5.length)
assert(all.every(p=>Number.isFinite(p.lv)))
readBox('','TEST','txt',true)
monDraft={key:1,N:0,ss:[31,31,31,31,31],i:null}
saveMon();assert.equal(all.length,1);assert.equal(all[0].nick,'TEST')
inventory[family(1)]=10;$('g').value='3';persist5()
all=[];inventory[family(1)]=null;boot5()
assert.equal(all.length,1);assert.equal(inventory[family(1)],10)
$('wipeStock').checked=true;wipeBox();boot5()
assert(!all.length && !num('g') && inventory[family(1)]===null)
console.log('PASS',dex5.length,'species/forms',itemKeys.length,'inventory fields')
`,{assert,document,window:document,console,Option:class{},location:{pathname:'/'},atob,btoa,confirm:()=>true,localStorage:{getItem:k=>data.get(k)||null,setItem:(k,v)=>data.set(k,v)}})
