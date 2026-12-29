// 只用固定的合成词。手环端不会收集用户的击键数据。
const vm=require('node:vm'),assert=require('node:assert/strict')
const {keyboard,keypad}=require('./ime.cjs')
const factory=vm.runInNewContext('('+keyboard()+')')
const groups=['abc','def','ghi','jkl','mno','pqrs','tuv','wxyz']
const data=[
 ['进度','jin du'],['回家','hui jia'],['收到','shou dao'],['中文','zhong wen'],
 ['意思','yi si'],['工作','gong zuo'],['读音','du yin'],['缩写','suo xie'],
 ['什么','shen me'],['解释','jie shi'],['区别','qu bie'],['名字','ming zi']
]
function measure(seq,word){
 let taps=0,v,result=''
 const k=factory('',24,'',x=>v=x,x=>result=x)
 k.show()
 for(const c of seq){k.key(+c-1);taps++}
 const n=v.options.indexOf(word)
 if(n!==-1){k.choose(n);taps++}
 else{
   if(v.keys[0]!=='选择')return null
   k.key(0);taps++
   const pages=Number(v.options[1].split('/')[1])
   for(let i=0;i<pages;i++){
     if(v.keys.includes(word)){k.key(v.keys.indexOf(word));taps++;break}
     k.act('done');taps++
   }
 }
 k.act('done')
 if(result!==word)return null
 return taps
}
function bench(){
 return data.map(([word,syllables])=>{
   const py=syllables.replaceAll(' ','')
   const initials=syllables.split(' ').map(s=>s[0]).join('')
   const full=measure(keypad(py),word),short=measure(keypad(initials),word)
   // 仅作为字母键位的理论负担，另计一次选词。未模拟具体第三方组件。
   const multi=[...py].reduce((n,c)=>n+groups.find(g=>g.includes(c)).indexOf(c)+1,1)
   return {word,py,multi,full,keys:keypad(initials),short}
 })
}
function mixed(){
 const results=[]
 for(const entry of require('./ime.cjs').dictionary().sounds.split('|').filter(Boolean)){
   const [word,syllables]=entry.split(':')
   if(word.length!==2)continue
   const [a,b]=syllables.split(' ')
   const variants=[a+b[0],a[0]+b].map(py=>{
     const code=keypad(py),taps=measure(code,word)
     assert.ok(taps,word+' '+py)
     return {code,taps,visible:taps===code.length+1}
   })
   results.push({word,variants,full:measure(keypad(a+b),word),short:measure(keypad(a[0]+b[0]),word)})
 }
 return results
}
if(require.main===module){
 const r=bench()
 console.table(r)
 const dict=require('./ime.cjs').dictionary().terms
 const entries=new Map()
 for(const item of dict.split('|').filter(Boolean)){
   const [seq,words]=item.split(':')
   for(const w of words.split(',')){
     if(!entries.has(w))entries.set(w,[])
     const steps=measure(seq,w)
     assert.ok(steps,seq+' '+w)
     entries.get(w).push({seq,steps})
   }
 }
 const results=[...entries.values()].map(a=>a.sort((x,y)=>x.seq.length-y.seq.length))
 for(const [title,index] of [['简拼',0],['全拼',-1]]){
   const scores=results.map(a=>a.at(index))
   const total=scores.reduce((n,x)=>n+x.steps,0)
   console.log(title,'词数',scores.length,'点按',total,'首屏可选',scores.filter(x=>x.steps===x.seq.length+1).length)
 }
 const pairs=mixed()
 const options=pairs.flatMap(x=>x.variants)
 console.log('混拼 双字词',pairs.length,'路径',options.length,'首屏可选',options.filter(x=>x.visible).length,
   '至少一种混拼首屏可选',pairs.filter(x=>x.variants.some(v=>v.visible)).length)
 console.log('两种混拼中最少点按之和',pairs.reduce((n,x)=>n+Math.min(...x.variants.map(v=>v.taps)),0),
   '同词全拼点按之和',pairs.reduce((n,x)=>n+x.full,0))
 assert.ok(r.every(a=>a.full&&a.short))
 console.log(['multi','full','short'].map(k=>k+' '+r.reduce((n,x)=>n+x[k],0)).join(' | '))
}
module.exports=bench
module.exports.mixed=mixed
