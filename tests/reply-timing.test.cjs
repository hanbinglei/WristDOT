const test=require('node:test'),assert=require('node:assert/strict')
const {run,baseline,compare}=require('../tools/reply-timing.cjs')

test('历史消息立即首查，按时间点串行查询，空闲间隔不少于三秒，慢请求跳过错过的时点',()=>{
  for(const latency of [0,1000,2999,3000,4000,5000,6000,8400,15000,17999]){
    const {checks,display}=run(Infinity,latency)
    assert.equal(display,null);assert.equal(checks[0],0)
    assert.ok(checks.length<=13&&checks.at(-1)<180000)
    for(let i=1;i<checks.length;i++)assert.ok(checks[i]-checks[i-1]>=latency+3000)
  }
  assert.deepEqual(run(Infinity,2000).checks,[0,6,12,20,30,42,56,72,90,110,130,150,172].map(t=>t*1000))
  assert.deepEqual(run(Infinity,19000).checks,[0])
})
test('本轮发送的消息从提交后 25 秒开始查，晚进入等待页扣除已过时间',()=>{
 for(const delay of [0,2000,20000,24999,25000,53000]){
   const first=Math.max(delay,25000)
   assert.deepEqual(run(19000,2000,delay),{checks:[first],display:first+2000})
 }
 assert.deepEqual(run(56000,2000,0),{checks:[25000,31000,37000,45000,55000,67000],display:69000})
 assert.deepEqual(run(Infinity,2000,0).checks,[25,31,37,45,55,67,81,97,115,135,155,175].map(s=>s*1000))
 for(const latency of [0,2000,5000,12000,17999,19000]){
   const {checks,display}=run(Infinity,latency,0)
   assert.equal(display,null);assert.equal(checks[0],25000);assert.ok(checks.at(-1)<180000)
   for(let i=1;i<checks.length;i++)assert.ok(checks[i]-checks[i-1]>=latency+3000)
 }
})
test('合成回信在首次可观察时返回，未到期前停止追加请求',()=>{
  assert.deepEqual(run(0),{checks:[0],display:2000})
  assert.deepEqual(run(9000),{checks:[0,6000,12000],display:14000})
  assert.equal(run(171000).display,174000)
  assert.equal(run(172001).display,null)
  assert.equal(run(169000,9000).display,null)
})
test('对比 0.3.8 前 120 秒模拟，报告平均值、慢尾及查询次数',()=>{
  for(const latency of [1000,2000,5000]){
    const current=compare(run,latency),old=compare(baseline,latency)
    assert.equal(current.shown,120);assert.equal(old.shown,120)
    assert.ok(current.mean<old.mean&&current.p95<old.p95)
    assert.ok(current.meanRequests>old.meanRequests)
  }
})
