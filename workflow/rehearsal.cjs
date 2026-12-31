// 无需 npm 的模拟验收。没有网络、真实授权或硬件。只对 ZIP 内的两个脚本副本和虚构邮箱操作。
'use strict'
const vm=require('node:vm'),assert=require('node:assert/strict'),crypto=require('node:crypto')
module.exports=function rehearse(read,inputs,permanent=false){
  const b64=v=>Buffer.from(v).toString('base64url')
  const decode=v=>Buffer.from(v,'base64url').toString()
  const owner=['local','example.invalid'].join('@'),dot=['demo','dotmail.com'].join('@')
  const mail=[],db={},props={},ops=[],timers=new Map()
  let now=Date.now(),pin='',deliveries=0
  const clock=class extends Date{static now(){return now}}
  const properties={getProperty:k=>props[k]??null,getProperties:()=>({...props}),setProperty:(k,v)=>{props[k]=v},
    setProperties:o=>Object.assign(props,o),deleteProperty:k=>{delete props[k]}}
  const msg=(id,label,h,text)=>{
    const m={id,threadId:'local1',labelIds:[label],payload:{mimeType:'text/plain',body:{data:b64(text)},
      headers:Object.entries(h).map(([name,value])=>({name,value}))}}
    mail.push(m);return m
  }
  const users={
    getProfile:()=>({emailAddress:owner}),
    Threads:{get:(me,id)=>({id,messages:mail})},
    Messages:{get:(me,id)=>mail.find(m=>m.id===id),send:({raw})=>{
      const [headers,body]=decode(raw).split('\r\n\r\n')
      const h=Object.fromEntries(headers.split('\r\n').map(v=>v.split(': ')))
      assert.equal(h.From,owner)
      if(h.To===owner){
        assert(!pin)
        pin=decode(body).match(/配对码  (\d{4})/)[1]
        return {id:'localPin'}
      }
      assert.equal(h.To,dot);assert.equal(decode(body),'进度')
      deliveries++
      return msg('m1','SENT',{...h,'Message-ID':'<question@'+'example.invalid>'},decode(body))
    }}
  }
  const server=vm.createContext({Date:clock,PropertiesService:{getScriptProperties:()=>properties},
    LockService:{getScriptLock:()=>({tryLock:()=>true,releaseLock(){}})},Gmail:{Users:users},
    HtmlService:{createHtmlOutput:s=>'<html>'+s+'</html>'},
    Utilities:{Charset:{UTF_8:'UTF-8'},DigestAlgorithm:{SHA_256:'sha256'},getUuid:crypto.randomUUID,
      formatDate:()=> '12:00:00',computeDigest:(a,s)=>crypto.createHash(a).update(s).digest(),
      base64EncodeWebSafe:b64,base64Encode:x=>Buffer.from(x).toString('base64'),
      base64DecodeWebSafe:x=>Buffer.from(x,'base64url'),newBlob:b=>({getDataAsString:()=>b.toString()})}})
  vm.runInContext(read('google/Code.gs').toString(),server)
  assert.equal(server.activateMyBand,undefined)
  const post=body=>server.doPost({postData:{type:'application/json',contents:JSON.stringify(body)}})
  const editor=vm.createContext({Date:clock,PropertiesService:server.PropertiesService,LockService:server.LockService,
    Gmail:server.Gmail,HtmlService:server.HtmlService,Utilities:server.Utilities})
  vm.runInContext(read('google/Code.gs').toString()+'\n'+read('private/Private.gs').toString(),editor)
  const client=name=>vm.runInNewContext('('+read('template/'+name+'.js').toString().replace('export default ','')+')')
  const codec=client('google-codec')
  assert.equal(codec(post({op:'requestPin',body:{confirmed:true},session:''})).code,403)
  props.WD=owner+' '+dot
  editor.activateMyBand24h()
  assert.equal(props.WD_SESSION_HOURS,'24')
  assert.equal(props.WD_MODE,'LIVE');assert.equal(props.WD,undefined)
  assert.equal(pin,'');assert.equal(deliveries,0)
  const endpoint='https://script.google.com/macros/s/'+'DRY_RUN_'.repeat(6)+'/exec'
  const ui=vm.createContext({Date:clock,createClient:client('logic'),sessionStore:client('session'),
    googleTransport:client('google-transport'),decodeGoogle:codec,
    storage:{get:o=>o.success(db[o.key]||''),set:o=>{db[o.key]=o.value;o.success()}},
    setTimeout:(f,ms)=>{timers.set(f,ms);return f},clearTimeout:f=>timers.delete(f),
    fetch:{fetch:o=>{
      assert.equal(o.url,endpoint)
      const q=JSON.parse(o.data);ops.push(q.op)
      o.success({code:200,data:post(q)})
    }}})
  const script=inputs(endpoint).split('<script>')[1].split('</script>')[0].replace(/^import .*$/gm,'').replace('export default','globalThis.page=')
  vm.runInContext(script,ui)
  const p=ui.page
  p.onInit();p.onShow();assert.equal(p.v.options[0],'获取配对码')
  if(permanent){
    p.choose(1);assert.equal(p.v.right,'我已了解');now+=900;p.right()
    assert.equal(p.v.right,'永久信任');now+=900;p.right()
    assert.match(p.v.hint,/永久信任/)
  }else p.choose(0)
  assert.match(pin,/^\d{4}$/)
  for(const digit of pin)p.key(p.v.keys.indexOf(digit))
  p.done();assert.equal(p.v.primary,true)
  const start=now
  const registration=JSON.parse(Object.values(db)[0]).device
  assert.match(registration,/^[a-f0-9]{64}$/)
  assert.ok(!JSON.stringify(props).includes(registration))
  if(permanent)assert.match(JSON.parse(Object.values(db)[0]).trust,/^[a-f0-9]{64}$/)
  else assert.equal(JSON.parse(Object.values(db)[0]).expires,start+86400000)
  p.ask();p.group(3);p.group(1);p.choose([p.v.pick0,p.v.pick1,p.v.pick2].indexOf('进度'));p.done()
  assert.equal(p.v.body,'进度');assert.equal(p.v.right,'');assert.equal(deliveries,0)
  now+=800
  for(const [f,ms] of timers)if(ms<=800){timers.delete(f);f()}
  assert.equal(p.v.right,'确认发送');assert.equal(deliveries,0)
  p.right();assert.equal(p.v.title,'等回信');assert.equal(deliveries,1)
  const subject=mail[0].payload.headers.find(h=>h.name==='Subject').value
  msg('m2','INBOX',{From:dot,To:owner,Subject:'Re: '+subject,'In-Reply-To':'<question@'+'example.invalid>',
    'Message-ID':'<reply@'+'dotmail.com>','Authentication-Results':'mx.google.com; dmarc=pass header.from=dotmail.com'},'模拟回信')
  assert.equal(p.v.right,'立即刷新')
  const first=[...timers].find(([,ms])=>ms===25000)
  assert.ok(first);timers.delete(first[0]);now+=25000;first[0]()
  assert.equal(p.v.body,'模拟回信');p.onHide();p.onShow();assert.equal(p.v.body,'模拟回信')
  assert.equal(deliveries,1);assert.doesNotMatch(JSON.stringify(db),/进度|模拟回信/)
  p.onDestroy();now=start+(permanent?400*24:12)*3600000;p.onInit();assert.equal(p.v.primary,true)
  if(permanent)assert.match(JSON.parse(Object.values(db)[0]).trust,/^[a-f0-9]{64}$/)
  else assert.equal(JSON.parse(Object.values(db)[0]).expires,start+86400000)
  assert.equal(JSON.parse(Object.values(db)[0]).device,registration)
  editor.lockMyBand();p.onDestroy();p.onInit();assert.equal(p.v.primary,false)
  p.onDestroy();assert.equal(timers.size,0)
  assert.deepEqual(ops,['requestPin','claimPin','draft','confirm','status','resume','resume'])
  if(permanent)return console.log('永久信任离线演练通过 · 邮箱码、核对、收发、400 天后重开、远程锁定。真实发信 0。')
  console.log('离线演练通过 · 模拟激活、配对、九键输入、确认、25 秒首查、原线程回信、亮屏、全天配对跨 12 小时重开与撤销。真实发信 0。')
}
