// 离线虚拟时钟。所有操作均为内存模拟，到信状态取查询发出时的值。
const vm=require('node:vm'),assert=require('node:assert/strict')
const create=vm.runInNewContext('('+require('./ime.cjs').logic().replace('export default ','')+')')
const id='a'.repeat(24),job={id,text:'合成问题',state:'sent',parent:'',total:1}
function run(ready,latency=2000,after=null){
 let clock=after===null?0:-750,view,active=0,submits=0
 const queue=new Map(),checks=[]
 const timer=(fn,ms)=>{queue.set(fn,clock+ms);return fn}
 const session={load:fn=>fn({token:'a'.repeat(64),expires:1800000}),save:(_,done)=>{if(done)done(true)},drop(){},close(){}}
 function request(o){
   const op=o.url.split('/').pop()
   const success=data=>o.success({code:200,data})
   if(op==='resume')return success({expires:1800000,mode:'LIVE'})
   if(op==='draft')return success({...job,state:'draft',text:'进度'})
   if(op==='confirm'){
     assert.notEqual(after,null);assert.equal(clock,0);assert.equal(++submits,1)
     return success({...job,text:'进度'})
   }
   if(op==='list')return success({job:{...job,hasReply:false},total:1})
   assert.equal(op,'status');assert.deepEqual(JSON.parse(o.data),{id})
   assert.equal(active++,0)
   const sentAt=clock
   checks.push(sentAt)
   timer(()=>{
     active--
     success(sentAt<ready?job:{...job,state:'answered',reply:'合成答案',version:'b'.repeat(24),
       number:1,count:1,segment:0,segments:1,canReply:true})
   },latency)
 }
 request.google=true
 const app=create(v=>view=v,request,'https://service.invalid',()=>clock+1000,timer,f=>queue.delete(f),session)
 if(after===null)app.choose(1)
 else{
   app.choose(0);app.key(4);app.key(2);app.choose(view.options.indexOf('进度'))
   app.act('done')
   const pair=[...queue].find(([,at])=>at===0)
   assert.ok(pair);queue.delete(pair[0]);clock=0;pair[0]()
   assert.equal(view.right,'确认发送');app.act('right');assert.equal(submits,1)
   assert.equal(view.title,'等回信');app.act('back')
   clock=after
 }
 assert.ok(view.waitCard);app.act('watch')
 while(queue.size&&view.title==='等回信'){
   const [fn,when]=[...queue].sort((a,b)=>a[1]-b[1])[0]
   assert.ok(when>=clock&&when<=180000+(after||0)&&checks.length<50)
   queue.delete(fn);clock=when;fn()
 }
 assert.ok(['DOT 回信','等待已结束','查询中断'].includes(view.title))
 return {checks,display:view.body==='合成答案'?clock:null}
}
// 0.3.8 等待算法。每一轮先等到响应，再启动间隔计时。
function baseline(ready,latency=2000){
 const checks=[]
 let at=0
 while(at<180000&&checks.length<8){
   checks.push(at)
   if(at+latency>=180000||latency>=18000)break
   if(at>=ready)return {checks,display:at+latency}
   at+=latency+Math.min(30000,checks.length*10000)
 }
 return {checks,display:null}
}
function compare(sim,latency=2000,limit=120){
 const samples=Array.from({length:limit},(_,i)=>1000*(i+1))
 const results=samples.map(t=>sim(t,latency))
 const lag=results.map(({display},i)=>display===null?null:(display-samples[i])/1000).filter(x=>x!==null).sort((a,b)=>a-b)
 const mean=arr=>Number((arr.reduce((a,b)=>a+b,0)/arr.length).toFixed(2))
 return {shown:lag.length,mean:mean(lag),p95:lag[Math.ceil(.95*lag.length)-1],worst:lag.at(-1),
   meanRequests:mean(results.map(x=>x.checks.length)),schedule:sim(Infinity,latency).checks.map(t=>t/1000)}
}
const fresh=(ready,latency)=>run(ready,latency,0)
if(require.main===module){
 for(const ms of [1000,2000,5000]){
   console.log(ms+'ms',JSON.stringify({existing:compare(run,ms),fresh:compare(fresh,ms)}))
 }
}
module.exports={run,baseline,compare,fresh}
