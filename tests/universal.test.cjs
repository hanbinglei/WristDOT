'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict')
const vm=require('node:vm'),fs=require('node:fs'),Zip=require('adm-zip'),crypto=require('node:crypto')
const {source,companion}=require('../tools/universal.cjs')
const files=source(),abp=new Zip(companion()),url='https://script.google.com/macros/s/'+'FAKEDOT_'.repeat(6)+'/exec'
const pkg=JSON.parse(files['manifest.json']).package,id='57'.repeat(12)
const moduleOf=name=>vm.runInNewContext('('+files[name+'.js'].replace('export default ','')+')')
const tick=()=>new Promise(resolve=>setImmediate(resolve))
function environment(){
 const timers=new Map(),db={},sent=[],received=[],requests=[],registrations=[]
 let now=Date.now(),notify=()=>{}
 const storage={get:o=>o.success(db[o.key]||''),set:o=>{db[o.key]=o.value;o.success()}}
 const clock=class extends Date{static now(){return now}}
 const backend=vm.runInNewContext(abp.readAsText('main.mjs').replace(/^export /gm,'')+'\n;({onEvent,onWebRequest})',{Date:clock})
 const addr='test-9pro'
 const host={device:{getConnectedDeviceList:()=>[{addr,name:'9 Pro'}]},
  register:{registerInterconnectRecv:(a,b)=>registrations.push([a,b])},
  interconnect:{sendQaicMessage:(a,b,x)=>{assert.equal(a,addr);assert.equal(b,pkg);sent.push(JSON.parse(x));link.onmessage?.({data:x})}},
  emit:(topic,data)=>notify(topic,data)}
 const call=(op,data)=>backend.onWebRequest(op,data,host)
 const ack=(data,extra={})=>backend.onEvent('interconnect-message',{addr,pkgName:pkg,payloadText:JSON.stringify(data),...extra},host)
 const link={send:o=>{received.push(o.data);ack(o.data);o.success()}}
 const context={Date:clock,storage,interconnect:{instance:()=>link},linkSetup:moduleOf('link'),createClient:moduleOf('logic'),
  sessionStore:moduleOf('session'),googleTransport:moduleOf('google-transport'),decodeGoogle:moduleOf('google-codec'),
  fetch:{fetch:o=>{requests.push(o);o.fail()}},setTimeout:(fn,ms)=>{timers.set(fn,ms);return fn},clearTimeout:f=>timers.delete(f)}
 const p=vm.runInNewContext(files['pages/index/index.ux'].split('<script>')[1].split('</script>')[0].replace(/^import .*$/gm,'').replace('export default',';(')+'\n)',context)
 p.onInit();p.onShow()
 function hello(){p.right();call('hello',{addr,id})}
 function offer(){hello();p.right();call('offer',{addr,id,url})}
 return {p,call,link,hello,offer,addr,ack,db,storage,sent,received,requests,registrations,
   advance:ms=>{now+=ms},subscribe:f=>{notify=f},timers}
}
test('免编译版沿用同一包名，插件只使用设备与互联权限',()=>{
 assert.equal(JSON.parse(files['manifest.json']).name,'腕上DOT')
 assert.equal(require('../client/manifest.json').name,'腕上DOT')
 assert.equal(pkg,require('../client/manifest.json').package)
 assert.doesNotMatch(files['pages/index/index.ux'],/__WD_|https:\/\//)
 const manifest=JSON.parse(abp.readAsText('manifest.json'))
 assert.equal(manifest.api_level,5)
 for(const name of [manifest.entry,manifest.web_entry,manifest.icon])assert.ok(abp.getEntry(name))
 assert.deepEqual(manifest.permissions,['device','register_interconnect_recv','interconnect'])
})
test('打包的插件页面 → 脚本 → 免编译手环页 → 匹配回执 → 重开进入取码，首次请求仅送往确认地址',async()=>{
 const x=environment(),controls={},session='mock-session'
 let connect
 const parent={postMessage:m=>assert.equal(m.type,'ready')}
 const ui={parent,__ASTROBOX_WEB_SESSION__:session,addEventListener:(event,fn)=>{connect=fn}}
 function reply(data){port.onmessage({data:{session,astroboxWeb:5,...data}})}
 const port={start(){},postMessage:m=>{
   if(m.type==='connected')return reply({type:'ready'})
   assert.equal(m.session,session)
   const value=x.call(m.method,JSON.parse(m.payload))
   reply({type:'response',id:m.id,ok:true,payload:JSON.stringify(value)})
 }}
 x.subscribe((topic,event)=>reply({type:'event',topic,payload:JSON.stringify(event)}))
 const document={getElementById:k=>controls[k]||(controls[k]={value:'',add(){},replaceChildren(){}})}
 vm.runInNewContext(abp.readAsText('index.html').split('<script>')[1].split('</script>')[0],
  {window:ui,document,crypto:crypto.webcrypto,Option:function(){},setTimeout:()=>1,clearTimeout(){}})
 connect({source:parent,data:{astroboxWeb:5,type:'connect'},ports:[port]})
 await tick()
 const {device,hello,offer,endpoint,state}=controls
 device.value=x.addr;device.onchange()
 x.p.right();await hello.onclick()
 assert.ok(state.textContent.includes(x.p.v.body.split('\n')[0]))
 assert.deepEqual(x.registrations,[[x.addr,pkg]])
 assert.equal(x.sent[0].url,undefined)
 x.p.right()
 endpoint.value=url;endpoint.oninput();await offer.onclick()
 assert.match(x.p.v.body,/FAKEDOT_/);assert.equal(endpoint.value,'')
 assert.equal(x.db['wd.link.v1'],undefined)
 assert.doesNotMatch(state.textContent,/已保存/)
 x.p.right();assert.match(state.textContent,/已保存/)
 assert.equal(JSON.parse(x.db['wd.link.v1']).url,url)
 assert.equal(x.requests.length,0)
 x.p.onDestroy();x.p.onInit()
 assert.equal(x.p.v.options[0],'获取配对码')
 x.p.choose(0)
 assert.equal(x.requests.length,1);assert.equal(x.requests[0].url,url)
 assert.equal(JSON.parse(x.requests[0].data).op,'requestPin')
 assert.ok(!JSON.stringify(x.received).includes(url))
})
test('过期、错误设备、错误包名与未确认地址都无法推进',()=>{
 const x=environment()
 assert.throws(()=>x.call('hello',{id,addr:'other'}))
 x.hello()
 const offer=()=>x.call('offer',{id,addr:x.addr,url})
 for(const extra of [{pkgName:'bad'},{addr:'bad'}])x.ack({type:'wd.ready',id},extra)
 assert.throws(offer)
 x.p.right()
 for(const u of [url+'?a',url.replace('/exec','/dev'),url.replace('google.com','example.invalid')]){
  assert.throws(()=>x.call('offer',{id,addr:x.addr,url:u}))
 }
 x.advance(120001);assert.throws(offer);x.p.right()
 assert.equal(x.p.v.right,'接收配置');assert.equal(x.db['wd.link.v1'],undefined)
})
test('保留前台确认，熄屏、取消和迟到包不会静默配置',()=>{
 const x=environment()
 x.offer()
 const delayed=x.link.onmessage
 x.p.onHide();x.p.onShow()
 delayed({data:x.sent[1]});assert.equal(x.p.v.right,'接收配置')
 x.offer();x.p.left()
 assert.equal(x.db['wd.link.v1'],undefined)
 assert.equal(x.requests.length,0)
})
test('读回不相等时不回成功，写入未决时不能启动新同步',()=>{
 const x=environment()
 x.offer();let done
 x.storage.set=o=>{done=o.success}
 x.p.right();x.p.right();assert.equal(x.p.v.line,'核对本机存储')
 done();assert.equal(x.p.v.right,'重新读取')
 assert.equal(x.received.at(-1).type,'wd.cancel')
})
test('重设前保留原配置，确认后清空本地会话且不外发',()=>{
 const x=environment()
 x.offer();x.p.right();x.p.onDestroy();x.p.onInit()
 assert.equal(x.link.onmessage,null)
 const k='wd.session.'+id
 assert.equal(x.p.v.left,'服务');x.p.left()
 assert.equal(x.p.v.left,'重设')
 x.db[k]='synthetic';x.p.left();x.p.left();assert.equal(x.db[k],'synthetic')
 x.p.left();x.p.right();assert.equal(x.db[k],'');assert.equal(x.db['wd.link.v1'],'')
 assert.equal(x.requests.length,0)
})
test('同一免编译客户端走完原有模拟邮箱全流程，包含重开和撤销',()=>{
 const rehearse=require('../workflow/rehearsal.cjs')
 const read=f=>f.startsWith('template/')?Buffer.from(files[f.slice(9)]):fs.readFileSync(f)
 // 使用同一个已核对配置启动客户端，不改动原演练脚本或服务。
 rehearse(read,endpoint=>{
  const page=files['pages/index/index.ux']
  assert.ok(page.includes('openDot(endpoint,slot)'))
  return page.replace(/  onInit\(\)\{[\s\S]+?\n  \},/,'  onInit(){this.openDot('+JSON.stringify(endpoint)+',"'+id+'")},')
 })
})
