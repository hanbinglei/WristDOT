const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm')
const {broker,server,demoUrl}=require('../setup/server.cjs')
const {source}=require('../tools/universal.cjs'),{endpoint}=require('../tools/device-code.cjs')
const site='https://mock.example',files=source(site)
function watch(db={},clock={now:1000},label='',dual=false){
  const files=source(label||dual?'temporary':site,dual?site:'')
  const target=label?'https://'+label+'.trycloudflare.com':site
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
      if(!o.url.startsWith(target+'/v1/'))throw Error('非模拟网络请求')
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
    if(dual&&label)p.left()
    else p.right()
    if(label){
      assert.equal(p.v.numbers,true)
      for(const c of label){
        if(c==='-')p.key(9)
        else{
          const k=p.v.keys.findIndex(s=>s.toLowerCase().includes(c))
          p.key(/[0-9]/.test(c)?8:k)
          p.key(p.v.keys.indexOf(c))
        }
      }
      p.done()
      assert.equal(p.v.body.split('\n').join(''),label)
      assert.equal(ops.length,0)
      p.right()
    }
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

test('临时站版实走九键、双端核对和保存，重开跳过临时站，不存站点标识',()=>{
 const label='alpha-xyz-qr0-abc123'
 const x=watch({},undefined,label)
 const m=JSON.parse(source('temporary')['manifest.json'])
 assert.equal(m.versionCode,46)
 assert.equal(x.p.v.right,'输入站点')
 x.link()
 assert.equal(JSON.stringify(x.db).includes(label),false)
 x.p.onDestroy();x.open()
 assert.equal(x.p.v.options[0],'获取配对码')
 assert.deepEqual(x.ops,['start','poll','agree','poll'])
 assert.equal(x.google.length,0)
})
test('手环输站时黑屏、退选、修改、取消均不联网',()=>{
 const x=watch({},undefined,'ab'),p=x.p
 p.right();p.key(9);p.done();assert.equal(p.v.numbers,true)
 p.key(0);p.erase();p.key(0);p.key(0);p.onHide();p.onShow()
 assert.equal(p.v.typed,'a')
 p.key(0);p.key(1);p.done();assert.equal(p.v.body,'ab')
 p.left();p.erase();p.mode()
 assert.equal(p.v.right,'输入站点')
 assert.deepEqual(x.ops,[])
})
test('手环只接受单段受限域名标识，无法传入第三方完整地址',()=>{
 const factory=vm.runInNewContext('('+files['setup-post.js'].replace('export default ','')+')')
 const called=[],p=factory('temporary',o=>called.push(o.url))
 for(const label of ['bad.invalid','a--b','-ab','a:443','ab/','ab\n','https://x','u@abc','a'.repeat(64)]){
   assert.equal(p.setSite(label),false)
   p('start',{},()=>{},()=>{})
 }
 assert.deepEqual(called,[])
})

function enroll(){
 const x=watch({},undefined,'sun-moon-blue-star'),{p}=x
 x.link();p.choose(1);x.advance(900);p.right();x.advance(900);p.right()
 assert.equal(JSON.parse(x.google.at(-1).data).body.permanent,true)
 x.reply('requestPin',{ticket:'c'.repeat(64),expires:x.clock.now+180000,permanent:true})
 assert.match(p.v.hint,/永久信任/)
 for(const i of [1,2,3,4])p.key(i)
 p.done()
 assert.equal(JSON.parse(x.google.at(-1).data).body.permanent,true)
 x.reply('claimPin',{mode:'LIVE',target:'DOT',token:'a'.repeat(64),trust:'b'.repeat(64),day:true,expires:x.clock.now+86400000})
 assert.equal(p.v.primary,true)
 x.key='wd.session.'+JSON.parse(x.db['wd.link.v1']).slot
 assert.deepEqual(JSON.parse(x.db[x.key]),{target:'DOT',trust:'b'.repeat(64)})
 return x
}
test('风险提示需主动确认，取消和快速连点不发码，原期限保持普通配对',()=>{
 const x=watch(),{p}=x
 x.link();p.choose(1)
 assert.equal(p.v.right,'我已了解');assert.match(p.v.body,/遗失/)
 p.right();assert.equal(p.v.right,'我已了解');p.left()
 assert.equal(x.google.length,0)
 p.choose(1);x.advance(801);p.right()
 assert.equal(p.v.right,'永久信任');p.right()
 assert.equal(x.google.length,0)
 p.onBackPress();assert.equal(x.google.length,0)
 p.choose(1);x.advance(801);p.right();x.advance(801);p.left()
 assert.deepEqual(JSON.parse(x.google[0].data).body,{confirmed:true})
})
test('已信任设备跨年重开，断网保护，恢复后读信只用新会话，退出后清除',()=>{
 const x=enroll(),{p}=x
 p.onDestroy();x.clock.now+=400*86400000;x.open()
 assert.equal(JSON.parse(x.google.at(-1).data).session,'b'.repeat(64))
 x.google.at(-1).fail()
 assert.equal(p.v.right,'重试');assert.ok(x.db[x.key])
 p.right();x.reply('resume',{mode:'LIVE',target:'DOT',token:'d'.repeat(64),expires:x.clock.now+86400000})
 p.right();assert.equal(JSON.parse(x.google.at(-1).data).session,'d'.repeat(64))
 x.reply('list',{total:0})
 p.onBackPress();p.left()
 assert.equal(p.v.line,'永久信任')
 p.choose(p.v.options.indexOf('退出配对'));assert.match(p.v.body,/撤销永久信任/)
 p.right();x.reply('logout',{locked:true})
 assert.equal(x.db[x.key],'');assert.equal(p.v.line,'尚未配对')
 assert.ok(x.db['wd.link.v1'])
})
test('24 小时到期换取短会话，撤销后回到取码页，不重搭临时站',()=>{
 const x=enroll()
 x.advance(86400000)
 assert.deepEqual(JSON.parse(x.google.at(-1).data).body,{trust:true})
 x.google.at(-1).success({code:200,data:'WD3START'+Buffer.from(JSON.stringify({op:'resume',code:401,data:{}})).toString('base64url')+'WD3STOP'})
 assert.equal(x.db[x.key],'');assert.equal(x.p.v.line,'尚未配对')
 assert.equal(x.ops.length,4)
})

test('临时站版手环和 Google 脚本联测，永久信任下收发、跨年重开、锁定',()=>{
 const data=source('temporary')
 const read=f=>f.startsWith('template/')?Buffer.from(data[f.slice(9)]):require('node:fs').readFileSync(f)
 require('../workflow/rehearsal.cjs')(read,endpoint=>data['pages/index/index.ux'].replace(
   /  onInit\(\)\{[\s\S]+?\n  \},/,'  onInit(){this.openDot('+JSON.stringify(endpoint)+',"'+('a'.repeat(24))+'")},'),true)
})

test('手环普通会话到期和重开后保留取码登记，回执拒绝时提示重新登记',()=>{
 const x=watch({},undefined,'apple-blue-star-sea'),{p}=x
 x.link();p.choose(0)
 const device='9'.repeat(64),slot=JSON.parse(x.db['wd.link.v1']).slot,key='wd.session.'+slot
 x.reply('requestPin',{ticket:'b'.repeat(64),expires:x.clock.now+180000})
 for(const i of [1,2,3,4])p.key(i)
 p.done()
 x.reply('claimPin',{mode:'LIVE',target:'DOT',token:'a'.repeat(64),device,expires:x.clock.now+1800000})
 assert.equal(JSON.parse(x.db[key]).device,device)
 p.onDestroy();x.clock.now+=86400000;x.open()
 assert.equal(p.v.line,'已登记 · 待配对')
 assert.deepEqual(JSON.parse(x.db[key]),{device,target:'DOT'})
 p.choose(0)
 const q=JSON.parse(x.google.at(-1).data)
 assert.deepEqual(q.body,{confirmed:true,device})
 x.google.at(-1).success({code:200,data:'WD3START'+Buffer.from(JSON.stringify({op:'requestPin',code:412,data:{}})).toString('base64url')+'WD3STOP'})
 assert.equal(p.v.title,'需要登记设备')
 assert.equal(x.db[key],'');assert.ok(x.db['wd.link.v1'])
})

test('同一客户端双入口离线演练，六位码无需手环打字，临时站回退独立可用',()=>{
 for(const label of ['','leaf-one-blue-yellow']){
   const x=watch({},undefined,label,true)
   assert.equal(x.p.v.left,'临时站');assert.equal(x.p.v.right,'获取设备码')
   assert.equal(x.ops.length,0)
   x.link();x.p.onDestroy();x.open()
   assert.equal(x.p.v.options[0],'获取配对码')
   assert.deepEqual(x.ops,['start','poll','agree','poll'])
 }
 for(const bad of ['http://setup.example','https://foo.trycloudflare.com','https://setup.invalid','https://user@setup.example','https://foo.example/a']){
   assert.throws(()=>source('temporary',bad))
 }
})
