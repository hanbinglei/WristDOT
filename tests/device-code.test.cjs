const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm')
const {broker,server,demoUrl}=require('../setup/server.cjs')
const {source}=require('../tools/universal.cjs'),{endpoint}=require('../tools/device-code.cjs')
const site='https://mock.example',files=source(site)
function watch(db={},clock={now:1000}){
  const timers=new Map(),ops=[],google=[],service=broker(()=>clock.now)
  const load=f=>vm.runInNewContext('('+files[f+'.js'].replace('export default ','')+')')
  const api=(op,b)=>service.call(op,b,'browser')
  const storage={get:o=>o.success(db[o.key]||''),set:o=>{db[o.key]=o.value;o.success()}}
  const ui={storage,Date:class extends Date{static now(){return clock.now}},
    setTimeout:(fn,ms)=>{assert.ok(ms>=0&&ms<=86400000);timers.set(fn,clock.now+ms);return fn},clearTimeout:fn=>timers.delete(fn),
    linkSetup:load('link'),makeSetupPost:load('setup-post'),createClient:load('logic'),sessionStore:load('session'),
    googleTransport:load('google-transport'),decodeGoogle:load('google-codec'),
    fetch:{fetch:o=>{
      if(o.url===demoUrl){google.push(o);return}
      if(!o.url.startsWith(site+'/v1/'))throw Error('非模拟网络请求')
      const op=o.url.split('/').at(-1)
      ops.push(op)
      const r=service.call(op,JSON.parse(o.data),'band')
      o.success({code:r.code,data:JSON.stringify(r.data)})
    }}}
  const p=vm.runInNewContext(files['pages/index/index.ux'].split('<script>')[1].split('</script>')[0]
    .replace(/^import .*$/gm,'').replace('export default',';(')+'\n)',ui)
  function open(){p.onInit();p.onShow()}
  function advance(ms){
    const end=clock.now+ms
    for(let i=0;i<300;i++){
      const pair=[...timers].sort((a,b)=>a[1]-b[1])[0]
      if(!pair||pair[1]>end){clock.now=end;return}
      clock.now=pair[1];timers.delete(pair[0]);pair[0]()
    }
    assert.fail('计时器未停止')
  }
  function claim(){
    p.right()
    const code=p.v.body.slice(0,7).replace(' ','')
    assert.match(code,/^\d{6}$/)
    const r=api('claim',{code});assert.equal(r.code,200)
    advance(4000)
    assert.equal(p.v.body.slice(0,7).replace(' ',''),r.data.match)
    return r.data.browser
  }
  function link(){
    const token=claim();advance(800);p.right()
    assert.equal(api('state',{token}).data.phase,'approved')
    assert.equal(api('offer',{token,url:demoUrl,confirmed:true}).code,200)
    advance(4000);assert.equal(service.size(),0)
    assert.equal(p.v.right,'保存')
    assert.ok(p.v.body.startsWith('ABC12345'))
    assert.equal(db['wd.link.v1'],undefined)
    p.right();assert.equal(db['wd.link.v1'],undefined)
    advance(800);p.right()
    assert.equal(JSON.parse(db['wd.link.v1']).url,demoUrl)
    p.right();assert.equal(p.v.options[0],'获取配对码')
  }
  function reply(op,data){
    const o=google.at(-1)
    assert.equal(JSON.parse(o.data).op,op)
    o.success({code:200,data:'WD3START'+Buffer.from(JSON.stringify({op,code:200,data})).toString('base64url')+'WD3STOP'})
  }
  open()
  return {p,db,storage,clock,timers,api,ops,service,google,open,advance,claim,link,reply}
}
test('设备码版同一应用标识，首次配置没有互联模块或插件依赖',()=>{
 const m=JSON.parse(files['manifest.json'])
 assert.equal(m.name,'腕上DOT');assert.equal(m.package,'org.wristdot.link');assert.equal(m.versionCode,43)
 assert.deepEqual(m.features.map(x=>x.name).sort(),['system.fetch','system.storage'])
 assert.doesNotMatch(files['pages/index/index.ux']+files['link.js'],/interconnect|AstroBox|wd\.offer|__WD_/)
 for(const bad of ['http://host.com','https://setup.invalid','https://user@setup.com','https://test.com/path',''])assert.throws(()=>endpoint(bad))
})
test('关联仅执行一次，重开读取原槽，核对失败或重设不会触发邮件',()=>{
 const x=watch(),{p}=x
 x.link();assert.equal(x.google.length,0)
 p.onDestroy();x.open()
 assert.equal(p.v.options[0],'获取配对码')
 assert.deepEqual(x.ops,['start','poll','agree','poll'])
 assert.equal(Object.keys(x.db).length,1)
 p.left();p.left();x.advance(800);p.right()
 assert.equal(x.db['wd.link.v1'],'');assert.equal(x.google.length,0)
 assert.equal(p.v.right,'获取设备码')
})
test('在相同的应用存储下，已有 0.6.1 地址可直接使用，无中转访问',()=>{
 const x=watch({'wd.link.v1':JSON.stringify({url:demoUrl,slot:'b'.repeat(24)})})
 assert.deepEqual(x.ops,[]);assert.equal(x.p.v.options[0],'获取配对码')
})
test('四种时长均从配对固定计时，30 天计时器分段，过期保留地址',()=>{
 for(const hours of [0.5,24,168,720]){
   const x=watch(),{p}=x
   x.link();p.choose(0)
   x.reply('requestPin',{ticket:'b'.repeat(64),expires:x.clock.now+180000})
   for(const i of [1,2,3,4])p.key(i)
   p.done()
   const end=x.clock.now+hours*3600000
   x.reply('claimPin',{mode:'LIVE',target:'DOT',token:'a'.repeat(64),expires:end,...hours>24?{hours}:{day:hours===24}})
   assert.equal(p.v.primary,true)
   const slot=JSON.parse(x.db['wd.link.v1']).slot
   assert.equal(JSON.parse(x.db['wd.session.'+slot]).expires,end)
   x.advance(10000);p.onDestroy();x.open()
   x.reply('resume',{mode:'LIVE',expires:end})
   x.advance(end-x.clock.now-1);assert.equal(p.v.primary,true)
   x.advance(1);assert.equal(p.v.options[0],'获取配对码')
   assert.equal(x.db['wd.session.'+slot],'');assert.ok(x.db['wd.link.v1'])
   assert.equal(x.ops.length,4)
 }
})
test('设备码五分钟失效，熄屏不轮询，拒绝错码、取消后旧网页不能提交',()=>{
 const x=watch(),token=x.claim()
 x.p.left();assert.equal(x.service.size(),0)
 assert.equal(x.api('offer',{token,url:demoUrl,confirmed:true}).code,410)
 x.p.right();x.p.onHide()
 const count=x.ops.length;x.advance(299999);assert.equal(x.ops.length,count)
 x.advance(1);x.p.onShow()
 assert.equal(x.p.v.right,'获取设备码');assert.equal(x.service.size(),0)
 assert.deepEqual(x.db,{})
})
test('中转仅允许对应端确认，拒绝无确认和非部署地址，领取一次就删除',()=>{
 let now=0
 const s=broker(()=>now),call=(op,b)=>s.call(op,b,'a')
 const {device,code}=call('start',{start:true}).data
 const {browser,match}=call('claim',{code}).data
 assert.equal(call('claim',{code}).code,410)
 const body={token:browser,url:demoUrl,confirmed:true}
 assert.equal(call('offer',body).code,409)
 assert.equal(call('agree',{token:browser,match}).code,409)
 assert.equal(call('agree',{token:device,match:code}).code,409)
 assert.equal(call('agree',{token:device,match}).code,200)
 for(const url of [demoUrl+'?t=1',demoUrl+'#fragment',demoUrl.replace('script.google.com','example.invalid'),demoUrl.replace('/exec','/dev')]){
   assert.equal(call('offer',{...body,url}).code,400)
 }
 assert.equal(call('offer',{...body,confirmed:false}).code,409)
 assert.equal(call('offer',body).code,200)
 assert.equal(call('poll',{token:browser}).code,409)
 assert.equal(call('poll',{token:device}).data.url,demoUrl)
 assert.equal(call('poll',{token:device}).code,410);assert.equal(s.size(),0)
 const d=call('start',{start:true}).data
 now+=300000;s.prune()
 assert.equal(s.size(),0);assert.equal(call('claim',{code:d.code}).code,410)
})
test('两块手环同时关联，撤销一块不会把地址交给另一块',()=>{
 const s=broker(),call=(op,data)=>s.call(op,data,'phone')
 const a=call('start',{start:true}).data,b=call('start',{start:true}).data
 const bind=call('claim',{code:a.code}).data
 assert.equal(call('agree',{token:b.device,match:bind.match}).code,409)
 assert.equal(call('agree',{token:a.device,match:bind.match}).code,200)
 assert.equal(call('offer',{token:bind.browser,url:demoUrl,confirmed:true}).code,200)
 assert.deepEqual(call('poll',{token:b.device}).data,{phase:'waiting'})
 assert.equal(call('cancel',{token:a.device}).code,200)
 assert.equal(call('poll',{token:a.device}).code,410)
 assert.equal(s.size(),1)
})
test('仅输入设备码不能读取个人地址，未领取时到期销毁且不续时',()=>{
 let now=5000
 const s=broker(()=>now),call=(op,data)=>s.call(op,data,'phone')
 const a=call('start',{start:true}).data
 now+=280000
 const bind=call('claim',{code:a.code}).data
 assert.equal(bind.remaining,20000)
 call('agree',{token:a.device,match:bind.match})
 call('offer',{token:bind.browser,url:demoUrl,confirmed:true})
 assert.equal(call('poll',{token:a.code}).code,400)
 now+=20000
 assert.equal(call('poll',{token:a.device}).code,410);assert.equal(s.size(),0)
})
test('设备存储回读失败不显示已保存，重开允许本人复查',()=>{
 const x=watch(),{p}=x,t=x.claim()
 x.advance(800);p.right();x.api('offer',{token:t,url:demoUrl,confirmed:true})
 x.advance(4800);x.storage.get=o=>o.fail();p.right()
 assert.equal(p.v.right,'重新读取');assert.equal(x.google.length,0)
})
test('限制连续取码与尝试，公网模式拒绝错误域名和泄露配置的 GET 请求',async t=>{
 const s=broker()
 for(let i=0;i<6;i++)assert.equal(s.call('start',{start:true},'A').code,200)
 assert.equal(s.call('start',{start:true},'A').code,429)
 for(let i=0;i<6;i++)assert.equal(s.call('claim',{code:'000000'},'B').code,410)
 assert.equal(s.call('claim',{code:'000000'},'B').code,429)
 const app=server()
 await new Promise(ok=>app.listen(0,'127.0.0.1',ok));t.after(()=>app.close())
 const url='http://127.0.0.1:'+app.address().port
 const res=await fetch(url+'/v1/start')
 assert.equal(res.status,404);assert.equal(res.headers.get('cache-control'),'no-store')
 assert.equal((await fetch(url+'/v1/claim',{method:'POST',headers:{Origin:'https://other.invalid','Content-Type':'application/json'},body:'{}'})).status,403)
 const prod=server('https://setup.example')
 await new Promise(ok=>prod.listen(0,'127.0.0.1',ok));t.after(()=>prod.close())
 assert.equal((await fetch('http://127.0.0.1:'+prod.address().port)).status,403)
})
