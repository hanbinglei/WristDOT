// 单进程、内存中转。只在首次关联期间交换一次个人服务地址，不代理任何邮箱请求。
'use strict'
const http=require('node:http'),crypto=require('node:crypto'),fs=require('node:fs'),path=require('node:path')
const {isIP}=require('node:net')
const token=()=>crypto.randomBytes(32).toString('hex')
const number=()=>String(crypto.randomInt(100000,1000000))
const validUrl=s=>typeof s==='string'&&/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]{30,180}\/exec$/.test(s)
const fields=(body,keys)=>body&&typeof body==='object'&&!Array.isArray(body)&&Object.keys(body).sort().join(' ')===keys
const ttl=300000
function broker(now=Date.now){
  const codes=new Map(),tokens=new Map(),rates=new Map()
  function drop(item){
    codes.delete(item.code);tokens.delete(item.device);tokens.delete(item.browser)
    item.url='';item.browser='';item.device=''
  }
  function prune(){
    const t=now()
    for(const item of codes.values())if(t>=item.end)drop(item)
    for(const [k,v] of rates)if(t>=v.end)rates.delete(k)
  }
  function limited(key,max){
    let r=rates.get(key)
    if(!r||r.end<=now()){
      if(rates.size>=8192)return true
      rates.set(key,r={end:now()+60000,count:0})
    }
    return ++r.count>max
  }
  function call(op,b,ip){
    const fail=code=>({code,data:{error:true}})
    const ok=data=>({code:200,data})
    prune()
    if(limited('total',6000)||limited(ip,160))return fail(429)
    if(op==='start'){
      if(!fields(b,'start')||b.start!==true)return fail(400)
      if(limited('s/'+ip,6)||limited('starts',150)||codes.size>=500)return fail(429)
      let code=number()
      while(codes.has(code))code=number()
      const item={code,device:token(),end:now()+ttl,phase:'waiting',slot:crypto.randomBytes(12).toString('hex')}
      codes.set(code,item);tokens.set(item.device,item)
      return ok({code,device:item.device,ttl})
    }
    if(op==='claim'){
      if(limited('c/'+ip,6)||limited('claims',180))return fail(429)
      if(!fields(b,'code')||typeof b.code!=='string'||!/^\d{6}$/.test(b.code))return fail(400)
      const item=codes.get(b.code)
      if(!item||item.phase!=='waiting')return fail(410)
      item.phase='compare';item.match=number()
      while(item.match===item.code)item.match=number()
      item.browser=token();tokens.set(item.browser,item)
      return ok({browser:item.browser,match:item.match,remaining:item.end-now()})
    }
    if(!b||typeof b.token!=='string'||!/^[a-f0-9]{64}$/.test(b.token))return fail(400)
    const item=tokens.get(b.token)
    if(!item||item.end<=now())return fail(410)
    const wrist=item.device===b.token
    if(op==='cancel'&&fields(b,'token')){drop(item);return ok({cancelled:true})}
    if(op==='state'&&fields(b,'token')&&!wrist)return ok({phase:item.phase})
    if(op==='agree'&&wrist&&fields(b,'match token')&&item.phase==='compare'&&b.match===item.match){
      item.phase='approved'
      return ok({phase:item.phase})
    }
    if(op==='offer'&&!wrist&&fields(b,'confirmed token url')&&b.confirmed===true&&item.phase==='approved'){
      if(!validUrl(b.url))return fail(400)
      item.phase='offered';item.url=b.url
      return ok({phase:item.phase})
    }
    if(op==='poll'&&fields(b,'token')&&wrist){
      if(item.phase==='offered'){
        const data={phase:'receive',match:item.match,slot:item.slot,url:item.url}
        drop(item)
        return ok(data)
      }
      if(item.phase==='compare')return ok({phase:'compare',match:item.match})
      return ok({phase:item.phase})
    }
    return fail(409)
  }
  return {call,prune,size:()=>codes.size}
}
function server(origin,service=broker(),temporary=null){
  const publicHost=origin&&new URL(origin)
  if(origin&&(!/^https:\/\/[a-z0-9.-]+$/.test(origin)||publicHost.origin!==origin))throw Error('需要独立的 HTTPS 站点')
  const web={
    '/':['text/html','index.html'],'/page.js':['text/javascript','page.js'],'/page.css':['text/css','page.css']
  }
  if(!publicHost&&!temporary)Object.assign(web,{
    '/demo':['text/html','demo.html'],'/device.js':['text/javascript','device.js'],'/demo.js':['text/javascript','demo.js']
  })
  const app=http.createServer({requestTimeout:10000,headersTimeout:8000},async(req,res)=>{
    const send=(code,obj,mime='application/json')=>{
      res.writeHead(code,{'Content-Type':mime+'; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer',
        'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; frame-ancestors 'self'; frame-src 'self'; base-uri 'none'; form-action 'none'",
        'X-Content-Type-Options':'nosniff','X-Frame-Options':'SAMEORIGIN'})
      res.end(mime==='application/json'?JSON.stringify(obj):obj)
    }
    try{
      // 对外运行时仅信任本机反代覆盖写入的单个来源地址，禁止把此监听端口暴露给外部。
      const host=publicHost?(temporary?temporary.host:publicHost.host):'127.0.0.1:'+app.address().port
      const ip=temporary?'127.0.0.1':publicHost?req.headers['x-real-ip']:req.socket.remoteAddress
      if(req.headers.host!==host||!isIP(ip||''))return send(403,{})
      if(temporary&&publicHost&&!['/v1/start','/v1/poll','/v1/agree','/v1/cancel'].includes(req.url))return send(404,{})
      if(temporary&&!publicHost&&req.method==='GET'&&req.url==='/')return send(200,temporary.page,'text/html')
      if(req.method==='GET'&&Object.hasOwn(web,req.url)){
        const [mime,file]=web[req.url]
        return send(200,fs.readFileSync(path.join(__dirname,file)),mime)
      }
      const route=/^\/v1\/(start|claim|poll|agree|state|offer|cancel)$/.exec(req.url)
      if(req.method!=='POST'||!route)return send(404,{})
      if(temporary&&!publicHost&&!['claim','offer','state','cancel'].includes(route[1]))return send(404,{})
      if((temporary&&!publicHost||['claim','offer','state'].includes(route[1]))&&req.headers.origin!==(origin||'http://'+host))return send(403,{})
      if(!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type']||''))return send(415,{})
      let raw=''
      req.setEncoding('utf8')
      for await(const part of req){raw+=part;if(raw.length>512)return send(413,{})}
      const body=JSON.parse(raw)
      if(!publicHost&&!temporary&&route[1]==='offer'&&body.url!==demoUrl)return send(400,{})
      const {code,data}=service.call(route[1],body,ip)
      if(temporary&&publicHost&&data.phase==='receive')res.once('finish',temporary.finish)
      send(code,data)
    }catch{if(!res.headersSent)send(400,{})}
  })
  const gc=setInterval(service.prune,1000)
  gc.unref();app.on('close',()=>clearInterval(gc))
  return app
}
const demoUrl='https://script.google.com/macros/s/'+'DEMO_'.repeat(7)+'ABC12345/exec'
if(require.main===module){
  const origin=process.env.WRISTDOT_SETUP_ORIGIN||''
  const app=server(origin)
  app.listen(8787,'127.0.0.1',()=>console.log(origin?'WristDOT · 127.0.0.1:8787 · 需要可信 HTTPS 反代':'WristDOT · http://127.0.0.1:8787/demo · 仅接受演示地址'))
}
module.exports={broker,server,demoUrl}
