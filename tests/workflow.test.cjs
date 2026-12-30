// 只加载准备分发的 ZIP。所有邮箱、时钟、票据和消息均为内存测试夹具。
const {test}=require('node:test'),assert=require('node:assert/strict')
const vm=require('node:vm'),crypto=require('node:crypto'),fs=require('node:fs'),Zip=require('adm-zip')
const {file,pack}=require('../tools/package.cjs')
const z=new Zip(fs.existsSync(file)?fs.readFileSync(file):pack()),read=name=>z.readAsText(name)
const code=read('google/Code.gs'),admin=read('private/Private.gs')
const digest=b=>crypto.createHash('sha256').update(b).digest('hex')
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
   const r=state.call('requestPin',{confirmed:true})
   assert.equal(r.code,200)
   const msg=out.at(-1),body=Buffer.from(msg.split('\r\n\r\n')[1],'base64').toString()
   assert.ok(msg.startsWith('From: '+mail+'\r\nTo: '+mail+'\r\n'))
   const pin=body.match(/配对码  (\d{4})/)[1]
   const session=state.call('claimPin',{ticket:r.data.ticket,pin})
   assert.equal(session.code,200)
   return session.data.token
 }
 return state
}
test('Workflow 解包后逐文件摘要校验，客户端只有占位符，未打包成品、账号与历史部署',()=>{
 const sums=JSON.parse(read('CHECKSUMS.json'))
 assert.deepEqual(z.getEntries().map(e=>e.entryName).sort(),['CHECKSUMS.json',...Object.keys(sums)].sort())
 for(const [name,sum] of Object.entries(sums)){
   assert.match(name,/^(?:template\/|private\/|google\/|engine\/|PROMPT(?:\.en)?\.txt|README(?:\.en)?\.md|START\.html|START_HERE\.md|WORKFLOW\.md|RECOVERY\.md|SOURCES\.md|wrist\.cjs|rehearsal\.cjs|Start-Windows\.cmd)/)
   assert.doesNotMatch(name,/\.rpk|\.env|\.key|\.pem|\.log|node_modules|[.][.]/i)
   assert.equal(digest(z.readFile(name)),sum)
   assert.doesNotMatch(read(name),/https:\/\/script\.google\.com\/macros\/s\/[a-z0-9_-]{25,}|[\w.+-]+@[\w.-]+\.[a-z]{2,}|-----BEGIN .*PRIVATE KEY/i)
 }
 const ux=read('template/pages/index/index.ux')
 assert.ok(ux.includes('__WD_ENDPOINT__')&&ux.includes('__WD_SLOT__'))
 for(const f of ['session.js','google-codec.js','google-transport.js'])assert.equal(read('template/'+f),fs.readFileSync('client/'+f,'utf8'))
 assert.equal(read('template/logic.js'),require('../tools/ime.cjs').logic())
 assert.equal(code.trimEnd(),fs.readFileSync('google/Code.gs','utf8').trimEnd())
 assert.doesNotMatch(code,/activateMyBand|pairMyBand|lockMyBand/)
 assert.match(code,/WD_DIRECT/)
 assert.match(code,/WD_SESSION_HOURS/)
 assert.deepEqual(JSON.parse(read('google/appsscript.json')).oauthScopes.map(s=>s.split('/').at(-1)).sort(),['gmail.readonly','gmail.send'])
})
test('随包启动提示词可直接交给 Dot 引导配置',()=>{
 const prompt=read('PROMPT.txt')
 for(const item of ['README.md','七步','风险','撤销','配对码','授权','真实发信'])assert.ok(prompt.includes(item),item)
 assert.ok(read('README.md').includes('[PROMPT.txt](PROMPT.txt)'))
})
test('English setup covers both package types and keeps sensitive input local',()=>{
 const guide=read('README.en.md'),prompt=read('PROMPT.en.txt')
 assert.ok(read('README.md').includes('](README.en.md)'))
 assert.equal([...guide.matchAll(/^## [1-7]\. /gm)].length,7)
 for(const term of ['Universal','Personal','node wrist.cjs prepare','node wrist.cjs build','lockMyBand','activateMyBand24h','Never deploy','确认发送','Privacy and shutdown'])assert.ok(guide.includes(term),term)
 for(const term of ['README.en.md','seven-step','risk','private addresses','permission','undo'])assert.ok(prompt.includes(term),term)
})
function freshAccount(value){
 const a=account()
 delete a.db.WD_OWNER
 delete a.db.WD_DOT
 a.db.WD=value
 return a
}
test('R2 根入口包含七步交接、可用的本地链接和备用路径',()=>{
 const guide=read('README.md')
 assert.deepEqual([...guide.matchAll(/^### (\d+) · .+?\/  ([A-E]\d?)$/gm)].map(m=>m[1]+m[2]),
   ['1A','2B','3C','4D','5E1','6E2','7E3'])
 for(const step of ['A','B','C','D','E1','E2','E3'])assert.ok(read('RECOVERY.md').includes('| '+step+' '))
 for(const name of ['README.md','README.en.md','WORKFLOW.md','START_HERE.md','RECOVERY.md','SOURCES.md','START.html']){
   const prose=read(name).split('<script>')[0]
   for(const [,ref] of prose.matchAll(/(?:\]\(|href=")([^)"\s]+)/g)){
     if(!ref.startsWith('https://')&&!ref.startsWith('#'))assert.ok(z.getEntry(ref),name+' -> '+ref)
   }
 }
 for(const term of ['云端电脑','整箱只读','本人确认','撤销','未验证真实往返','专属 RPK'])assert.ok(guide.includes(term))
 for(const f of ['WORKFLOW.md','START_HERE.md','START.html'])assert.ok(read(f).includes('README.md'))
 assert.ok(!z.getEntries().some(e=>/\.(exe|rpk)$/i.test(e.entryName)))
})
test('Workflow 单项配置支持全角空格，移除暂存值，激活不发信且不允许改绑',()=>{
 const a=freshAccount(' '+owner+'　'+target.toUpperCase()+' ')
 a.editor.activateMyBand()
 assert.deepEqual(a.db,{WD_OWNER:owner,WD_DOT:target,WD_MODE:'LIVE'})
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
test('Workflow 压缩包入口与工作区一致，向导只要求一项 WD 配置',()=>{
 for(const file of ['README.md','Start-Windows.cmd','wrist.cjs','rehearsal.cjs','WORKFLOW.md','START_HERE.md','RECOVERY.md','SOURCES.md'])
   assert.equal(read(file).replaceAll('\r','').trimEnd(),fs.readFileSync('workflow/'+file,'utf8').replaceAll('\r','').trimEnd())
 assert.ok(read('START.html').includes('<code>WD</code>'))
 assert.ok(read('WORKFLOW.md').includes('Start-Windows.cmd'))
 assert.ok(read('WORKFLOW.md').includes('node wrist.cjs simulate'))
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
test('Workflow 激活时二选一，全天模式跨 12 小时有效且不可续期，独立来信默认关闭',()=>{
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
test('Workflow 拒绝非部署链接及带参数的地址，独立地址使用不同的本地存储槽',()=>{
 const create=require('../workflow/wrist.cjs').inputs
 const url='https://script.google.com/macros/s/'+'Z'.repeat(48)+'/exec'
 for(const bad of [url.replace('/exec','/dev'),url+'?a=1',url.replace('https:','http:'),url.replace('.com/','.com.invalid/'),url+'#p',''])assert.throws(()=>create(bad))
 const ctx=vm.createContext({require,__dirname:process.cwd(),module:{exports:{}},process,console})
 ctx.require=name=>name==='node:fs'?{readFileSync:f=>z.readFile(require('path').relative(process.cwd(),f).replaceAll('\\','/'))}:require(name)
 vm.runInContext(read('wrist.cjs'),ctx)
 for(const u of [url,url.replace('Z','A')]){
   const source=ctx.module.exports.inputs(u)
   assert.equal(source,fs.readFileSync('client/index.ux','utf8').replace('__WD_ENDPOINT__',u).replace('__WD_SLOT__',digest(u).slice(0,16)))
   assert.ok(source.includes(digest(u).slice(0,16)))
 }
})
