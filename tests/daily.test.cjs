// 从免编译版真正的页面入口驱动。虚拟时间、手环存储、手机网络与回信均为本进程内的合成数据。
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm')
const files=require('../tools/universal.cjs').source('https://mock.example')
const slot='7'.repeat(24),key='wd.session.'+slot,id='b'.repeat(24),expires=1800000
const url='https://script.google.com/macros/s/'+'TEST_'.repeat(10)+'/exec'
const live={mode:'LIVE',expires},sent={state:'sent',id,text:'进度',parent:'',total:1}
const answer={...sent,state:'answered',reply:'模拟结果',version:'z'.repeat(24),number:1,count:1,segment:0,segments:1,canReply:true}
function band(patch={}){
  let now=1000
  const timers=new Map(),log=[],db={'wd.link.v1':JSON.stringify({slot,url}),
    [key]:JSON.stringify({token:'a'.repeat(64),target:'DOT',expires,...patch})}
  function advance(ms){
    const end=now+ms
    for(let j=0;j<100;j++){
      const entry=[...timers].sort((a,b)=>a[1]-b[1])[0]
      if(!entry||entry[1]>end){now=end;return}
      const [fn,at]=entry
      timers.delete(fn);now=at;fn()
    }
    assert.fail('计时器未收敛')
  }
  const moduleOf=name=>vm.runInNewContext('('+files[name+'.js'].replace('export default ','')+')')
  const storage={get:o=>o.success(db[o.key]||''),set:o=>{db[o.key]=o.value;o.success()}}
  const ui={Date:class extends Date{static now(){return now}},storage,
    setTimeout:(f,ms)=>{timers.set(f,now+ms);return f},clearTimeout:f=>timers.delete(f),
    createClient:moduleOf('logic'),sessionStore:moduleOf('session'),linkSetup:moduleOf('link'),makeSetupPost:moduleOf('setup-post'),
    googleTransport:moduleOf('google-transport'),decodeGoogle:moduleOf('google-codec'),
    fetch:{fetch:o=>{
      assert.equal(o.url,url)
      const {op,body}=JSON.parse(o.data)
      log.push({op,body,at:now,fail:o.fail,reply:(data,code=200)=>{
        const wire=Buffer.from(JSON.stringify({op,data,code})).toString('base64url')
        o.success({code:200,data:'WD3START'+wire+'WD3STOP'})
      }})
    }}}
  const script=files['pages/index/index.ux'].split('<script>')[1].split('</script>')[0]
  const p=vm.runInNewContext(script.replace(/^import .*$/gm,'').replace('export default',';(')+'\n)',ui)
  function open(){p.onInit();p.onShow()}
  function type(){
    p.ask();assert.equal(p.v.pad,true)
    p.group(3);p.group(1)
    const i=[p.v.pick0,p.v.pick1,p.v.pick2].indexOf('进度')
    assert.ok(i>=0);p.choose(i);assert.equal(p.v.doneText,'核对')
  }
  function respond(op,data,code){
    assert.equal(log.at(-1).op,op)
    log.at(-1).reply(data,code)
  }
  function ready(){
    respond('resume',live);type();p.done()
    respond('draft',{...sent,state:'draft'})
    assert.equal(p.v.right,'');p.right();advance(749);assert.equal(log.length,2)
    advance(1);assert.equal(p.v.right,'确认发送')
  }
  function send(){
    ready();p.right();p.right()
    assert.equal(JSON.parse(db[key]).pending,id)
    respond('confirm',sent);assert.equal(p.v.title,'等回信')
    assert.equal(JSON.parse(db[key]).recent,id)
  }
  open()
  return {p,advance,log,db,storage,open,type,respond,ready,send,ops:()=>log.map(o=>o.op),
    close(){p.onDestroy();assert.equal(timers.size,0);assert.doesNotMatch(JSON.stringify(db),/进度|模拟结果/)}}
}
test('重开直达首页，连接期间输入不丢，已授权的来信入口在返回首页才出现',()=>{
  const x=band(),{p}=x
  assert.equal(p.v.primary,true);assert.match(p.v.line,/连接中/)
  x.type();const typed=p.v.typed
  x.respond('resume',{...live,letters:true})
  assert.equal(p.v.typed,typed);assert.equal(p.v.pad,true)
  p.onBackPress();p.left()
  assert.equal(p.v.lettersEntry,true)
  p.letters();assert.deepEqual(x.ops(),['resume','letters']);x.close()
})
test('提前点核对共用一次连接，修改和迟到的核对结果不会发信',()=>{
  const x=band(),{p}=x
  x.type();p.done();assert.deepEqual(x.ops(),['resume'])
  x.respond('resume',live);assert.equal(x.log.at(-1).body.text,'进度')
  p.left();assert.equal(p.v.pad,true)
  x.respond('draft',{...sent,state:'draft'});x.advance(2000)
  assert.equal(p.v.pad,true);assert.deepEqual(x.ops(),['resume','draft']);x.close()
})
test('18 秒掉线后保留文字，连接重试忽略旧响应，确认前可以继续改',()=>{
  const x=band(),{p}=x
  x.type();p.done();x.advance(18000)
  assert.equal(p.v.body,'进度');assert.equal(p.v.right,'重新检查')
  p.right();x.log[0].reply({},401);assert.equal(p.v.title,'正在连接')
  x.respond('resume',live);x.respond('draft',{...sent,state:'draft'});x.advance(800)
  p.left();assert.equal(p.v.pad,true);assert.match(p.v.typed,/进度/)
  assert.deepEqual(x.ops(),['resume','resume','draft']);x.close()
})
test('离线仍可打字，返回取消等待中的核对，恢复网络不偷发草稿',()=>{
  const x=band(),{p}=x
  x.log[0].fail();assert.match(p.v.line,/离线/)
  x.type();p.done();p.left();x.respond('resume',live)
  assert.equal(p.v.body,'进度');assert.deepEqual(x.ops(),['resume','resume']);x.close()
})
test('未通过配对、服务模式变更与过期拦截核对',()=>{
  for(const [r,c] of [[{},401],[{...live,mode:'PAIR_ONLY'},200],[{...live,expires:expires+1},200]]){
    const x=band()
    x.type();x.p.done();x.respond('resume',r,c)
    assert.equal(x.p.v.primary,false)
    assert.deepEqual(x.ops(),['resume']);x.close()
  }
  const x=band({expires:2000})
  x.type();x.advance(1000);x.respond('resume',live)
  assert.equal(x.p.v.line,'尚未配对');assert.equal(x.db[key],'');x.close()
})
test('隐藏后遮住输入，保留五分钟，重开不持久化草稿',()=>{
  for(const duration of [121000,299999,300000,360000]){
    const x=band(),{p}=x
    x.type();p.onHide();x.respond('resume',live);x.advance(duration)
    assert.deepEqual(x.ops(),['resume']);assert.equal(p.v.body,'')
    p.onShow();x.respond('resume',live)
    if(duration<300000)assert.match(p.v.typed,/进度/)
    else assert.equal(p.v.primary,true)
    x.close();x.open();assert.equal(p.v.primary,true);x.close()
  }
})
test('核对中或发送键出现后熄屏，回来必须重新核对',()=>{
  for(const stage of ['connect','draft','confirm']){
    const x=band(),{p}=x
    x.type();p.done()
    if(stage!=='connect')x.respond('resume',live)
    if(stage==='confirm'){x.respond('draft',{...sent,state:'draft'});x.advance(800)}
    p.onHide();x.advance(1500);p.onShow()
    assert.equal(p.v.body,'进度');assert.equal(p.v.right,'检查草稿')
    assert.ok(!x.ops().includes('confirm'));x.close()
  }
})
test('确认后主动等回信，熄屏期间不查，亮屏按原编号查一次并显示',()=>{
  for(const delay of [4000,24000,72000,150000]){
    const x=band(),{p}=x
    x.send();x.advance(1000);p.onHide();x.advance(delay)
    assert.deepEqual(x.ops(),['resume','draft','confirm'])
    p.onShow();x.advance(Math.max(0,24000-delay))
    assert.deepEqual(x.ops(),['resume','draft','confirm','status'])
    assert.equal(x.log.at(-1).body.id,id)
    assert.equal(x.log[3].at-x.log[2].at,Math.max(25000,delay+1000))
    x.respond('status',answer);assert.equal(p.v.body,answer.reply)
    x.advance(200000);assert.equal(x.log.length,4);x.close()
  }
})
test('查询中反复亮屏复用未完成的网络请求，熄屏收到的结果只在唤醒后显示',()=>{
  const x=band(),{p}=x
  x.send();x.advance(25000)
  for(let i=0;i<5;i++){p.onHide();x.advance(100);p.onShow()}
  assert.equal(x.log.length,4)
  p.onHide();x.respond('status',answer);x.advance(20000)
  assert.equal(p.v.body,'');p.onShow()
  assert.equal(p.v.body,answer.reply);assert.equal(x.log.length,4);x.close()
})
test('查询在熄屏期间超时，迟到的结果不覆盖本人手动重试',()=>{
  const x=band(),{p}=x
  x.send();x.advance(25000);p.onHide();x.advance(18001);p.onShow()
  assert.equal(p.v.title,'查询中断');p.right()
  x.log[3].reply(answer);assert.equal(p.v.title,'正在查询')
  x.respond('status',sent);assert.equal(p.v.title,'等待回复');x.close()
})
test('收件箱未完成的查询在唤醒时继续，五分钟后忽略旧结果',()=>{
  for(const delay of [500,300000]){
    const x=band(),{p}=x
    x.respond('resume',live);p.right();p.onHide();x.advance(delay);p.onShow()
    x.respond('list',{job:sent,total:1})
    assert.deepEqual(x.ops(),['resume','list'])
    assert.equal(p.v.title,delay===500?'收件箱':'腕上DOT');x.close()
  }
})
test('配对存储与服务地址读取延迟到熄屏之后，亮屏才允许联网',()=>{
  const x=band(),{p}=x
  x.close()
  const normal=x.storage.get
  let complete
  x.storage.get=o=>{complete=()=>normal(o)}
  x.open();p.onHide();complete()
  assert.equal(x.log.length,1)
  x.storage.get=normal;p.onShow()
  assert.equal(x.log.length,2);x.respond('resume',live)
  assert.equal(p.v.primary,true);x.close()
})
test('会话到期清除未读响应，查询在重新配对前不再继续',()=>{
  const x=band({expires:30000}),{p}=x
  x.respond('resume',{...live,expires:30000});p.right()
  p.onHide();x.respond('list',{total:1,job:sent});x.advance(30000);p.onShow()
  assert.equal(p.v.line,'尚未配对');assert.equal(x.db[key],'')
  assert.deepEqual(x.ops(),['resume','list']);x.close()
})
test('三分钟等待窗口不随熄屏而延长，停止后可手动查询',()=>{
  const x=band(),{p}=x
  x.send();p.onHide();x.advance(180001);p.onShow()
  assert.equal(p.v.title,'等待已结束');assert.equal(x.log.length,3)
  p.right();x.respond('status',answer);assert.equal(p.v.body,answer.reply);x.close()
})
test('冷启动只恢复最近的编号，点查回信才读，断网重试沿用原编号',()=>{
  const x=band(),{p}=x
  x.send();x.close();x.open()
  assert.equal(p.v.recent,'查回信');p.recent()
  x.respond('resume',live)
  x.log.at(-1).fail();assert.equal(p.v.right,'重新查询')
  p.right();x.respond('status',answer)
  assert.equal(p.v.body,answer.reply)
  assert.deepEqual(x.ops(),['resume','draft','confirm','resume','status','status'])
  assert.equal(x.log[4].body.id,id);assert.equal(x.log[5].body.id,id);x.close()
})
test('点发送后立即熄屏，亮屏接续原回执，不重复提交也不延长等待',()=>{
  for(const sleep of [10000,60000,185000]){
    const x=band(),{p}=x
    x.ready();p.right();p.onHide()
    x.advance(2000);x.respond('confirm',sent);x.advance(sleep-2000)
    assert.deepEqual(x.ops(),['resume','draft','confirm']);p.onShow()
    if(sleep<180000){
      x.advance(Math.max(0,25000-sleep))
      assert.deepEqual(x.ops(),['resume','draft','confirm','status'])
      assert.equal(x.log[3].at-x.log[2].at,Math.max(sleep,25000))
      x.respond('status',answer);assert.equal(p.v.body,answer.reply)
    }else assert.equal(p.v.title,'等待已结束')
    assert.equal(JSON.parse(x.db[key]).recent,id);x.close()
  }
})
test('熄屏期间未收到确认回执，亮屏后只允许查原编号',()=>{
  const x=band(),{p}=x
  x.ready();p.right();p.onHide();x.advance(20000);p.onShow()
  assert.equal(p.v.title,'发送待核对')
  p.right();x.respond('status',answer);assert.equal(p.v.body,answer.reply)
  assert.deepEqual(x.ops(),['resume','draft','confirm','status']);x.close()
})
test('发信回执丢失时重开优先核对，拒绝再发，核对成功后恢复入口',()=>{
  const x=band(),{p}=x
  x.ready();p.right();p.onHide();x.respond('confirm',sent)
  x.close();x.open();assert.equal(p.v.title,'发送待核对')
  p.ask();p.right();x.respond('resume',live)
  assert.equal(x.log.at(-1).body.id,id);x.respond('status',sent)
  assert.equal(p.v.title,'等待回复');assert.equal(JSON.parse(x.db[key]).recent,id)
  assert.deepEqual(x.ops(),['resume','draft','confirm','resume','status']);x.close()
})
test('确认后写入编号失败或写入时熄屏，保留草稿，绝不自动续发',()=>{
  for(const drop of [false,true]){
    const x=band(),{p}=x
    x.ready()
    const save=x.storage.set
    let held
    x.storage.set=o=>{held=o}
    p.right();assert.equal(p.v.title,'准备发送')
    x.storage.set=save
    if(drop)held.fail()
    else{p.onHide();x.advance(500);save(held);p.onShow()}
    assert.equal(p.v.title,'未发送');assert.equal(p.v.body,'进度')
    assert.deepEqual(x.ops(),['resume','draft'])
    assert.equal(JSON.parse(x.db[key]).pending,undefined);x.close()
  }
})
test('重新连接中熄屏，唤醒只继续原来的收件箱查询',()=>{
  const x=band(),{p}=x
  p.right();p.onHide();x.advance(2000);p.onShow()
  x.respond('resume',live);x.respond('list',{job:sent,total:1})
  assert.equal(p.v.title,'收件箱')
  assert.deepEqual(x.ops(),['resume','resume','list']);x.close()
})
test('设置进入服务管理，取消重设不丢配对，退出需再次确认',()=>{
  const x=band(),{p}=x
  x.respond('resume',live);p.left();assert.equal(p.v.title,'设置')
  p.choose(1);assert.equal(p.v.left,'重设');p.left();p.left();p.right()
  x.respond('resume',live);assert.equal(p.v.primary,true)
  p.left();p.choose(2);assert.equal(p.v.right,'确认退出');p.left();assert.equal(p.v.primary,true)
  assert.deepEqual(x.ops(),['resume','resume'])
  p.left();p.choose(2);p.right();x.respond('logout',{locked:true})
  assert.equal(x.db[key],'');assert.ok(x.db['wd.link.v1']);x.close()
})
