// 从设备码工作流的公开文件清单构建内存测试夹具。仅使用模拟邮件、票据和时钟。
const {test}=require('node:test'),assert=require('node:assert/strict')
const vm=require('node:vm'),crypto=require('node:crypto'),fs=require('node:fs'),Zip=require('adm-zip')
const {resources}=require('../tools/device-code.cjs')
const {archive,source}=require('../tools/universal.cjs')
const site='https://setup.example'
const content=resources(site)
const z=new Zip(archive(content)),read=name=>z.readAsText(name)
const code=read('google/Code.gs'),admin=read('private/Private.gs')
const owner='person@example.invalid',target=['wristdot-fixture-01','dotmail.com'].join('@')
const b64=v=>Buffer.from(v).toString('base64url')
function account(mail=owner,dot=target){
 const db={WD_OWNER:mail,WD_DOT:dot},out=[]
 const p={getProperties:()=>({...db}),getProperty:k=>db[k]??null,setProperty:(k,v)=>{db[k]=v},setProperties:o=>Object.assign(db,o),deleteProperty:k=>delete db[k]}
 const state={db,out,now:Date.now(),profile:mail}
 const users={
   getProfile:()=>({emailAddress:state.profile}),
   Messages:{send:({raw})=>{out.push(Buffer.from(raw,'base64url').toString());return {id:'t1',threadId:'t1'}}}
 }
 const c=vm.createContext({Date:class extends Date{static now(){return state.now}},
   PropertiesService:{getScriptProperties:()=>p},LockService:{getScriptLock:()=>({tryLock:()=>true,releaseLock(){}})},
   Gmail:{Users:users},Utilities:{getUuid:crypto.randomUUID,DigestAlgorithm:{SHA_256:'sha256'},Charset:{UTF_8:'UTF-8'},
     base64EncodeWebSafe:b64,computeDigest:(a,s)=>crypto.createHash(a).update(s).digest(),
     base64Encode:v=>Buffer.from(v).toString('base64'),formatDate:()=> '10:00:00'},
   HtmlService:{createHtmlOutput:s=>s}})
 vm.runInContext(code,c)
 const deployed=c.doPost
 vm.runInContext(admin,c)
 state.editor=c
 state.call=(op,body,session='')=>{
   const raw=deployed({postData:{type:'application/json',contents:JSON.stringify({op,body,session})}})
   return JSON.parse(Buffer.from(raw.slice(8,-7),'base64url').toString())
 }
 state.pair=()=>{
   const proof=state.device?{device:state.device}:{}
   const r=state.call('requestPin',{confirmed:true,...proof})
   assert.equal(r.code,200)
   const msg=out.at(-1),body=Buffer.from(msg.split('\r\n\r\n')[1],'base64').toString()
   assert.ok(msg.startsWith('From: '+mail+'\r\nTo: '+mail+'\r\n'))
   const pin=body.match(/配对码  (\d{4})/)[1]
   const session=state.call('claimPin',{ticket:r.data.ticket,pin,...proof})
   assert.equal(session.code,200)
   if(session.data.device)state.device=session.data.device
   return session.data.token
 }
 return state
}
test('Workflow 文件清单只提供同一款应用的配置材料，设备端无个人地址',()=>{
 const names=['README.md','README.en.md','PROMPT.txt','PROMPT.en.txt','google/Code.gs','google/appsscript.json','private/Private.gs']
 assert.deepEqual(z.getEntries().map(e=>e.entryName).sort(),names.sort())
 for(const name of names){
   assert.equal(read(name),content[name])
   assert.doesNotMatch(read(name),/https:\/\/script\.google\.com\/macros\/s\/[a-z0-9_-]{25,}|[\w.+-]+@[\w.-]+\.[a-z]{2,}|-----BEGIN .*PRIVATE KEY/i)
 }
 const client=source(site)
 assert.ok(client['pages/index/index.ux'].includes(site))
 assert.ok(!client['pages/index/index.ux'].includes('script.google.com'))
 for(const f of ['session.js','google-codec.js','google-transport.js'])assert.equal(client[f],fs.readFileSync('client/'+f,'utf8').replaceAll('\r',''))
 assert.equal(client['logic.js'],require('../tools/ime.cjs').logic())
 assert.doesNotMatch(code,/activateMyBand|pairMyBand|lockMyBand/)
 assert.deepEqual(JSON.parse(read('google/appsscript.json')).oauthScopes.map(s=>s.split('/').at(-1)).sort(),['gmail.readonly','gmail.send'])
})
test('中文版提示词只引导一次安装和设备码关联',()=>{
 for(const item of ['README.md','七步','风险','撤销','配对码','授权','真实发信','设备码'])assert.ok(read('PROMPT.txt').includes(item),item)
 assert.ok(read('README.md').includes('[PROMPT.txt](PROMPT.txt)'))
})
test('English setup covers one shared RPK and private user confirmation',()=>{
 for(const term of ['README.en.md','seven steps','device-code','private','consent','rollback'])assert.ok(read('PROMPT.en.txt').includes(term),term)
 for(const term of ['lockMyBand','activateMyBand24h','activateMyBand30d','Never deploy','确认发送'])assert.ok(read('README.en.md').includes(term),term)
})
function freshAccount(value){
 const a=account()
 delete a.db.WD_OWNER
 delete a.db.WD_DOT
 a.db.WD=value
 return a
}
test('两种语言的配置指南都包含七步、有效本地链接和同一个配置站点',()=>{
 for(const name of ['README.md','README.en.md']){
   const guide=read(name)
   assert.deepEqual([...guide.matchAll(/^([1-7])\. /gm)].map(m=>m[1]),['1','2','3','4','5','6','7'])
   assert.ok(guide.includes(site))
   for(const [,ref] of guide.matchAll(/\]\(([^)]+)\)/g))if(!ref.startsWith('https://'))assert.ok(z.getEntry(ref),ref)
 }
})
test('Workflow 单项配置支持全角空格，移除暂存值，激活不发信且不允许改绑',()=>{
 const a=freshAccount(' '+owner+'　'+target.toUpperCase()+' ')
 a.editor.activateMyBand()
 assert.deepEqual(a.db,{WD_OWNER:owner,WD_DOT:target,WD_MODE:'LIVE','wd.enrollUntil':String(a.now+900000)})
 assert.equal(a.out.length,0)
 assert.throws(()=>a.editor.activateMyBand())
 a.pair()
 a.editor.lockMyBand()
 assert.throws(()=>a.editor.activateMyBand())
 assert.equal(a.call('requestPin',{confirmed:true}).code,403)
})
test('Workflow 未核实的邮箱、颠倒或多余字段不能激活，出错不改属性',()=>{
 for(const v of [owner,'',target+' '+owner,owner+' '+target+' extra',owner+' '+owner,'other@example.invalid '+target]){
   const a=freshAccount(v)
   assert.throws(()=>a.editor.activateMyBand())
   assert.deepEqual(a.db,{WD:v})
   assert.equal(a.out.length,0)
 }
})
test('公开工作流使用同一份服务代码、清单和管理模板',()=>{
 for(const f of ['google/Code.gs','google/appsscript.json','private/Private.gs'])assert.equal(read(f),fs.readFileSync(f,'utf8').replaceAll('\r',''))
 assert.ok(read('README.md').includes('WD_DIRECT'))
})
test('Workflow 初始化拒绝目标格式错误、当前 Gmail 与预期不符、非空项目与重复运行',()=>{
 for(const mode of ['wrong','target','extra','empty','repeat']){
   const a=account()
   if(mode==='wrong')a.profile='different@example.invalid'
   if(mode==='target')a.db.WD_DOT='else@example.invalid'
   if(mode==='extra')a.db['wd.job.unrelated']='legacy'
   if(mode==='empty')delete a.db.WD_OWNER
   if(mode==='repeat')a.editor.activateMyBand()
   const before={...a.db}
   assert.throws(()=>a.editor.activateMyBand())
   assert.deepEqual(a.db,before);assert.equal(a.out.length,0)
 }
})
test('Workflow 两个项目独立配对、会话不能串用，仅确认后投给各自 DOT，锁定不影响另一人',()=>{
 const a=account(),b=account('another@example.invalid',['wristdot-fixture-02','team.dotmail.com'].join('@'))
 for(const w of [a,b]){
   assert.equal(w.call('requestPin',{confirmed:true}).code,403)
   assert.equal(w.call('activateMyBand',{}).code,400)
   w.editor.activateMyBand();assert.equal(w.db.WD_MODE,'LIVE');assert.equal(w.out.length,0)
 }
 const ta=a.pair(),tb=b.pair()
 assert.equal(b.call('resume',{resume:true},ta).code,401)
 assert.equal(a.call('resume',{resume:true},tb).code,401)
 for(const [w,t] of [[a,ta],[b,tb]]){
   const body={parent:'',text:'合成短句'}
   assert.equal(w.call('draft',{...body,to:'invalid'},t).code,400)
   const r=w.call('draft',body,t)
   assert.equal(r.code,200);assert.equal(w.out.length,1)
   w.now+=800
   const c=w.call('confirm',{...body,id:r.data.id,confirmed:true},t)
   assert.equal(c.data.state,'sent');assert.equal(w.out.length,2)
   assert.ok(w.out[1].startsWith('From: '+w.db.WD_OWNER+'\r\nTo: '+w.db.WD_DOT+'\r\nSubject: WristDOT '))
   assert.ok(!JSON.stringify(w.db).includes('合成短句'))
 }
 a.editor.lockMyBand()
 assert.equal(a.call('resume',{resume:true},ta).code,401)
 assert.equal(a.call('requestPin',{confirmed:true}).code,403)
 assert.equal(b.call('resume',{resume:true},tb).code,200)
})
test('Workflow 独立来信需要明确开启再配对，撤销后恢复会话隐藏入口',()=>{
 const a=freshAccount(owner+' '+target)
 a.editor.activateMyBand24h()
 const t=a.pair()
 a.db.WD_DIRECT='ON'
 assert.equal(a.call('resume',{resume:true},t).data.letters,false)
 a.now+=60001
 const next=a.pair()
 assert.equal(a.call('resume',{resume:true},next).data.letters,true)
 delete a.db.WD_DIRECT
 assert.equal(a.call('resume',{resume:true},next).data.letters,false)
 assert.equal(a.call('letters',{mode:'latest',ref:'',segment:0},next).code,403)
})
test('7 天或 30 天由本人选择，到期、缩短策略和主动撤销都会阻止旧会话',()=>{
 for(const hours of [168,720]){
   for(const reason of ['expired','short','locked']){
     const a=freshAccount(owner+' '+target)
     const method=hours===168?'activateMyBand7d':'activateMyBand30d'
     assert.equal(a.call(method,{}).code,400)
     a.editor[method]()
     assert.equal(a.db.WD_SESSION_HOURS,String(hours))
     assert.equal(a.out.length,0)
     const t=a.pair(),deadline=a.now+hours*3600000
     const resume=()=>a.call('resume',{resume:true},t)
     assert.equal(resume().data.expires,deadline)
     a.now=deadline-1;assert.equal(resume().data.expires,deadline)
     if(reason==='expired')a.now++
     if(reason==='short')a.db.WD_SESSION_HOURS='24'
     if(reason==='locked')a.editor.lockMyBand()
     assert.equal(resume().code,401)
     a.db.WD_SESSION_HOURS='720'
     assert.equal(resume().code,401)
   }
 }
})
test('旧 24 小时会话及异常时长不会因升级被延长',()=>{
 const a=freshAccount(owner+' '+target)
 a.editor.activateMyBand24h()
 const t=a.pair(),old=JSON.parse(a.db['wd.session'])
 delete old.hours;old.day=true;a.db['wd.session']=JSON.stringify(old)
 a.db.WD_SESSION_HOURS='720'
 assert.equal(a.call('resume',{resume:true},t).data.expires,old.expires)
 a.db.WD_SESSION_HOURS='9999'
 assert.equal(a.call('resume',{resume:true},t).code,401)
 a.now+=61000
 const next=a.pair()
 assert.equal(a.call('resume',{resume:true},next).data.expires,a.now+1800000)
})
test('Workflow 兼容原有两项激活方式，全天模式跨 12 小时有效且不可续期，独立来信默认关闭',()=>{
 for(const day of [false,true]){
   const a=freshAccount(owner+' '+target)
   a.editor[day?'activateMyBand24h':'activateMyBand']()
   assert.equal(a.db.WD_SESSION_HOURS,day?'24':undefined)
   assert.equal(a.db.WD_DIRECT,undefined)
   assert.throws(()=>a.editor.activateMyBand24h())
   assert.equal(a.out.length,0)
   const t=a.pair(),end=a.now+(day?86400000:1800000)
   const resume=()=>a.call('resume',{resume:true},t)
   assert.equal(resume().data.letters,false)
   assert.equal(resume().data.expires,end)
   a.now+=43200000;assert.equal(resume().code,day?200:401)
   if(day){assert.equal(resume().data.expires,end);a.now=end;assert.equal(resume().code,401)}
 }
})
test('共享 RPK 不使用个人构建参数，多个地址的存储槽由一次性关联分配',()=>{
 const {broker,demoUrl}=require('../setup/server.cjs')
 const service=broker(),call=(op,b)=>service.call(op,b,'local')
 const slots=new Set()
 for(const url of [demoUrl,demoUrl.replace('DEMO','NEXT')]){
   const {device,code}=call('start',{start:true}).data
   const {browser,match}=call('claim',{code}).data
   call('agree',{token:device,match})
   for(const bad of [url.replace('/exec','/dev'),url+'?a=1',url.replace('https:','http:'),url.replace('.com/','.com.invalid/'),url+'#p',''])assert.equal(call('offer',{token:browser,url:bad,confirmed:true}).code,400)
   assert.equal(call('offer',{token:browser,url,confirmed:true}).code,200)
   const record=call('poll',{token:device}).data
   assert.equal(record.url,url)
   slots.add(record.slot)
 }
 assert.equal(slots.size,2)
})

function trustedPair(a){
 const issued=a.call('requestPin',{confirmed:true,permanent:true})
 assert.equal(issued.code,200);assert.equal(issued.data.permanent,true)
 const message=Buffer.from(a.out.at(-1).split('\r\n\r\n')[1],'base64').toString()
 assert.match(message,/永久信任申请/)
 const input={pin:message.match(/配对码  (\d{4})/)[1],ticket:issued.data.ticket}
 assert.equal(a.call('claimPin',input).code,409)
 const r=a.call('claimPin',{...input,permanent:true})
 assert.equal(r.code,200);assert.match(r.data.trust,/^[a-f0-9]{64}$/)
 assert.notEqual(r.data.token,r.data.trust)
 assert.equal(JSON.stringify(a.db).includes(r.data.trust),false)
 assert.match(r.data.device,/^[a-f0-9]{64}$/)
 a.device=r.data.device
 assert.equal(a.call('claimPin',{...input,permanent:true}).code,412)
 assert.equal(a.call('claimPin',{...input,device:a.device,permanent:true}).code,409)
 return r.data
}
test('永久信任只允许专用邮箱码，普通取码与既有配对不能提升权限',()=>{
 const a=account();a.editor.activateMyBand()
 const q=a.call('requestPin',{confirmed:true})
 const pin=Buffer.from(a.out[0].split('\r\n\r\n')[1],'base64').toString().match(/配对码  (\d{4})/)[1]
 const body={pin,ticket:q.data.ticket}
 assert.equal(a.call('claimPin',{...body,permanent:true}).code,409)
 const r=a.call('claimPin',body)
 assert.equal(r.code,200);assert.equal(r.data.trust,undefined)
 assert.notEqual(a.call('resume',{trust:true},r.data.token).code,200)
 a.now+=1800001
 assert.equal(a.call('resume',{resume:true},r.data.token).code,401)
})
test('永久信任跨年换短会话，旧令牌失效，长期凭证不能直接查询和发信',()=>{
 const a=account();a.editor.activateMyBand()
 const t=trustedPair(a)
 for(const op of ['list','letters','draft','confirm'])assert.equal(a.call(op,{},t.trust).code,401)
 assert.equal(a.call('resume',{resume:true},t.token).code,200)
 a.now+=86400000*400
 assert.equal(a.call('resume',{resume:true},t.token).code,401)
 const r=a.call('resume',{trust:true},t.trust)
 assert.equal(r.code,200);assert.equal(r.data.expires,a.now+86400000)
 const s=a.call('resume',{trust:true},t.trust)
 assert.notEqual(r.data.token,s.data.token)
 assert.equal(a.call('resume',{resume:true},r.data.token).code,401)
 assert.equal(a.call('resume',{resume:true},s.data.token).code,200)
 assert.equal(a.out.length,1)
})
test('主动退出、远程锁定、禁止永久信任、重新配对、目标变更均阻止旧授权',()=>{
 for(const reason of ['logout','lock','policy','new','target']){
   const a=account();a.editor.activateMyBand()
   const t=trustedPair(a)
   if(reason==='logout')assert.equal(a.call('logout',{logout:true},t.trust).code,200)
   if(reason==='lock')a.editor.lockMyBand()
   if(reason==='policy')a.db.WD_TRUST='OFF'
   if(reason==='new'){a.now+=70000;a.pair()}
   if(reason==='target')a.db.WD_DOT='other@dotmail.com'
   assert.equal(a.call('resume',{trust:true},t.trust).code,401)
   assert.equal(a.call('resume',{resume:true},t.token).code,401)
 }
})
test('永久信任可单独禁用，已禁用不发新码，普通配对仍可用',()=>{
 const a=account();a.editor.activateMyBand24h();a.db.WD_TRUST='OFF'
 assert.equal(a.call('requestPin',{permanent:true,confirmed:true}).code,403)
 assert.equal(a.out.length,0)
 assert.equal(a.call('resume',{resume:true},a.pair()).code,200)
})

test('首次登记限时，凭地址无法持续申请，过期后仅本人可重新开放',()=>{
 const a=account();a.editor.activateMyBand()
 a.now+=900000
 assert.equal(a.call('requestPin',{confirmed:true}).code,412)
 assert.equal(a.call('openMyBandRegistration',{}).code,400)
 assert.equal(a.out.length,0)
 a.editor.openMyBandRegistration()
 a.pair()
 assert.ok(!a.db['wd.enrollUntil'])
 assert.throws(()=>a.editor.openMyBandRegistration())
 assert.equal(a.out.length,1)
})
test('设备取码凭证独立于会话，漏传、混用、跨账号不发信也不消耗取码额度',()=>{
 const a=account(),b=account('second@example.invalid')
 for(const w of [a,b]){w.editor.activateMyBand();w.pair();w.now+=1801000}
 assert.match(a.device,/^[a-f0-9]{64}$/);assert.notEqual(a.device,b.device)
 assert.ok(!JSON.stringify(a.db).includes(a.device))
 const rate=a.db['wd.pinRate']
 for(const device of [undefined,'',b.device,'f'.repeat(64)]){
   assert.equal(a.call('requestPin',{confirmed:true,device}).code,412)
 }
 assert.equal(a.db['wd.pinRate'],rate)
 assert.equal(a.out.length,1)
 for(const op of ['resume','draft','confirm','list','logout'])assert.equal(a.call(op,{},a.device).code,401)
 a.pair();assert.equal(a.out.length,2)
})
test('普通退出保留取码登记，远程锁定撤销全部，换环后旧机不能再取码',()=>{
 const a=account();a.editor.activateMyBand()
 const t=trustedPair(a),device=t.device
 assert.notEqual(device,t.trust);assert.notEqual(device,t.token)
 assert.equal(a.call('logout',{logout:true},t.trust).code,200)
 assert.equal(a.call('resume',{trust:true},t.trust).code,401)
 a.now+=61000;a.pair()
 a.editor.lockMyBand()
 assert.equal(a.db['wd.device'],undefined)
 assert.equal(a.call('requestPin',{confirmed:true,device}).code,403)
 a.editor.openMyBandRegistration()
 a.now+=61000;delete a.device;a.pair()
 assert.notEqual(a.device,device)
 a.now+=61000;assert.equal(a.call('requestPin',{confirmed:true,device}).code,412)
 assert.equal(a.out.length,3)
})
test('私人编辑器的电脑码可恢复登记，旧取码票据随换环撤销',()=>{
 const a=account();a.editor.activateMyBand()
 const previous=a.pair(),device=a.device
 a.now+=61000
 const r=a.call('requestPin',{confirmed:true,device})
 a.editor.pairMyBand()
 const msg=Buffer.from(a.out.at(-1).split('\r\n\r\n')[1],'base64').toString()
 const pin=msg.match(/配对码  (\d{8})/)[1]
 const s=a.call('pair',{pin})
 assert.equal(s.code,200);assert.match(s.data.device,/^[a-f0-9]{64}$/)
 assert.notEqual(s.data.device,device)
 assert.equal(a.call('resume',{resume:true},previous).code,401)
 assert.equal(a.call('claimPin',{device,ticket:r.data.ticket,pin:'0000'}).code,412)
 assert.equal(a.call('claimPin',{device:s.data.device,ticket:r.data.ticket,pin:'0000'}).code,409)
})
