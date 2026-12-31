'use strict'
const test=require('node:test'),assert=require('node:assert/strict'),http=require('node:http')
const {start}=require('../setup/temporary.cjs'),{demoUrl}=require('../setup/server.cjs')
const label='orange-blue-sun-leaf',host=label+'.trycloudflare.com'
async function harness(t){
  let api,closed=0,resolve,logs=[]
  const ready=new Promise(ok=>resolve=ok),jobs=new Map()
  const stop=await start((origin,next)=>{
    api=origin;next(label)
    return ()=>closed++
  },s=>{
    logs.push(s)
    if(s.includes('http://'))resolve(s.match(/http:\/\/127\.0\.0\.1:\d+/)[0])
  },(fn,time)=>{jobs.set(time,fn);return setTimeout(()=>{},60000).unref()})
  t.after(()=>stop())
  const site=await ready
  function req(wrist,op,b,extra={}){
    const base=wrist?api:site
    return new Promise((ok,fail)=>{
      const r=http.request(base+(op?'/v1/'+op:'/'),{method:b?'POST':'GET',
        headers:{'Content-Type':'application/json',...(wrist?{Host:host}:{Origin:site}),...extra}},res=>{
        let body=''
        res.on('data',b=>body+=b)
        res.on('end',()=>ok([res.statusCode,res.headers['content-type'].includes('json')?JSON.parse(body):body]))
      })
      r.on('error',fail);r.end(b?JSON.stringify(b):undefined)
    })
  }
  return {req,logs,jobs,closed:()=>closed}
}
test('独立端口隔离，临时通道不能访问填表页或提交配置，本机跨域失败',async t=>{
 const {req}=await harness(t)
 const [status,html]=await req(false,'')
 assert.equal(status,200);assert.ok(html.includes(label));assert.ok(html.includes('id="siteLabel"'))
 assert.equal((await req(true,''))[0],404)
 assert.equal((await req(true,'claim',{}))[0],404)
 assert.equal((await req(true,'offer',{}))[0],404)
 assert.equal((await req(true,'start',{start:true},{Host:'wrong.invalid'}))[0],403)
 assert.equal((await req(false,'start',{start:true}))[0],404)
 assert.equal((await req(false,'claim',{code:'123456'},{Origin:'https://other.invalid'}))[0],403)
})
test('本机模拟握手，错误核对码被拒，地址只领取一次，自动关站并断开隧道',async t=>{
 const x=await harness(t),{req}=x
 const [,a]=await req(true,'start',{start:true})
 const [,b]=await req(false,'claim',{code:a.code})
 assert.equal((await req(true,'agree',{token:a.device,match:'000000'}))[0],409)
 assert.equal((await req(false,'offer',{token:b.browser,url:demoUrl,confirmed:true}))[0],409)
 assert.equal((await req(true,'agree',{token:a.device,match:b.match}))[0],200)
 assert.equal((await req(false,'offer',{token:b.browser,url:demoUrl,confirmed:true}))[0],200)
 const both=await Promise.all([req(true,'poll',{token:a.device}),req(true,'poll',{token:a.device})])
 assert.deepEqual(both.map(r=>r[0]).sort(),[200,410])
 assert.equal(both.find(r=>r[0]===200)[1].url,demoUrl)
 assert.equal(x.closed(),0)
 x.jobs.get(4000)()
 assert.equal(x.closed(),1)
 assert.ok([a.device,b.browser,demoUrl].every(v=>!x.logs.join('').includes(v)))
 await assert.rejects(req(true,'start',{start:true}))
 await assert.rejects(req(false,''))
})
test('10 分钟强制关闭，不依赖网页存活',async t=>{
 const x=await harness(t)
 x.jobs.get(600000)()
 assert.equal(x.closed(),1)
 await assert.rejects(x.req(false,''))
})

test('本机配置页脚本使用真实表单流程，保留本人输入，发送后清空地址',async t=>{
 const {req}=await harness(t)
 const [,html]=await req(false,'')
 const nodes=Object.fromEntries([...html.matchAll(/id="(\w+)"/g)].map(m=>[m[1],{value:''}]))
 const tasks=[],ui={
  location:{hostname:'127.0.0.1'},window:{addEventListener(){}},AbortSignal,
  setTimeout:(fn,ms)=>{if(ms===2200)tasks.push(fn)},clearTimeout(){},
  document:{getElementById:id=>nodes[id],querySelectorAll:()=>[]},
  fetch:async(path,opts)=>{
    const [status,data]=await req(false,path.split('/').pop(),JSON.parse(opts.body))
    return {ok:status===200,status,json:()=>data}
  }
 }
 require('node:vm').runInNewContext(require('node:fs').readFileSync('setup/page.js','utf8'),ui)
 const [,a]=await req(true,'start',{start:true})
 nodes.code.value=a.code
 await nodes.claim.onclick()
 const match=nodes.match.textContent.replace(' ','')
 assert.equal((await req(true,'agree',{token:a.device,match}))[0],200)
 for(let i=0;i<20&&!tasks.length&&nodes.address.hidden;i++)await new Promise(ok=>setTimeout(ok,10))
 if(tasks.length)tasks.shift()()
 for(let i=0;i<50&&nodes.address.hidden;i++)await new Promise(ok=>setTimeout(ok,10))
 assert.equal(nodes.address.hidden,false);assert.ok(!nodes.url.readOnly)
 const url=demoUrl.replace('ABC12345','TEST2345')
 nodes.url.value=url;nodes.url.oninput();nodes.agree.checked=true
 await nodes.offer.onclick()
 assert.equal(nodes.url.value,'');assert.equal(nodes.tail.textContent,'TEST2345')
 assert.equal((await req(true,'poll',{token:a.device}))[1].url,url)
})
