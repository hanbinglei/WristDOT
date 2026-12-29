// 同一批词对走真实按键、候选和翻页。只统计点按，不计末尾的完成与发信。
const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict')
const ime=require('./ime.cjs'),current=vm.runInNewContext('('+ime.keyboard()+')')
const sounds=new Map(ime.dictionary().sounds.split('|').filter(Boolean).map(row=>row.split(':')))
const pairs=fs.readFileSync('client/links.txt','utf8').trim().split(/\r?\n/).flatMap(line=>{
  const [head,...tail]=line.split(/\s+/)
  return tail.map(word=>[head,word])
})
function codes(word){
  const [a,b]=sounds.get(word).split(' ')
  return [a[0]+b[0],a+b[0],a[0]+b,a+b].map(ime.keypad)
}
function play(factory,steps){
  let v,result,taps=0
  const k=factory('',24,'',x=>v=x,x=>result=x)
  k.show()
  for(const [code,word] of steps){
    if(!code){
      if(v.suggest===word){k.act('suggest');taps++;continue}
      if(!v.more)return Infinity
      k.act('more');taps++
      if(!v.letters||!v.keys.includes(word))return Infinity
      k.key(v.keys.indexOf(word));taps++;continue
    }
    for(const digit of code){k.key(+digit-1);taps++}
    if(v.middle==='换词'){
      for(let i=0;i<5&&v.options[0]!==word;i++){k.act('mode');taps++}
    }
    const at=v.options.indexOf(word)
    if(at>=0){k.choose(at);taps++;continue}
    if(word.length!==2||v.keys[0]!=='选择')return Infinity
    k.act('select');taps++
    const pages=Number(v.options[1].split('/')[1])
    for(let i=1;i<pages&&!v.keys.includes(word);i++){k.act('done');taps++}
    if(!v.keys.includes(word))return Infinity
    k.key(v.keys.indexOf(word));taps++
  }
  k.act('done')
  return result===steps.map(x=>x[1]).join('')?taps:Infinity
}
function evaluate(old){
  return pairs.map(([a,b])=>{
    const cost=(factory,word)=>Math.min(...codes(word).map(code=>play(factory,[[code,word]])))
    const before=cost(old,a)+cost(old,b)
    const separate=cost(current,a)+cost(current,b)
    assert.equal(before,separate,a+b)
    const joined=play(current,[[codes(a)[0]+codes(b)[0],a+b]])
    const predict=Math.min(...codes(a).map(code=>play(current,[[code,a],['',b]])))
    // 除了连拼，也测已选定前词后，继续输入后词需要的点按数。
    const first=cost(current,a),second=cost(current,b)
    const direct=first+1===predict
    const prior=direct?first+1:separate
    return {word:a+b,before,priorBest:Math.min(prior,joined),after:Math.min(separate,joined,predict),
      joined,predict,priorTail:direct?1:second,tail:predict-first}
  })
}
module.exports={play,evaluate,current}
