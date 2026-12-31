// 将两端的真实界面和配对状态机装在一个离线文件里。去掉 HTTP 适配器，仅接受演示地址。
'use strict'
const fs=require('node:fs'),assert=require('node:assert/strict')
const {demoUrl}=require('../setup/server.cjs')
const read=f=>fs.readFileSync('setup/'+f,'utf8').replaceAll('\r','')
const view=read('demo.html').split('<body class="demo">')[1].split('<script')[0]
const form=read('index.html').split('<body>')[1].split('<script')[0]
const left=read('demo.js').replace(/^import .*$/m,'')
const right=read('page.js').replace("location.hostname==='127.0.0.1'","true")
const device=read('device.js').replace('export default function deviceSetup','function setup')
const session=read('server.cjs').split('const token=')[1].split('function server(')[0]
const css=read('page.css').replaceAll('.demo main','.demo>main')
const doc=`<!doctype html><html lang="zh-Hans"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'none'; form-action 'none'; base-uri 'none'">
<title>腕上DOT · 设备码离线演练</title>
<style>${css}
.demo .page{border-radius:26px;background:#f4f7fc;padding:0 32px;min-width:0}
.demo .page main{grid-template-columns:minmax(180px,4fr) minmax(320px,5fr);gap:5%;margin:8vh 0}
@media(max-width:1170px){.demo .page main{display:block;margin:0 0 25px}.page aside p{display:none}.page ol{display:none}.page h1{font-size:28px}}
@media(max-width:730px){.demo .page{padding:0 12px}.demo .preview{position:sticky;top:0;background:#e8eef8;padding:6px 0;z-index:2}.preview>strong,.preview>p,.preview>.actions{display:none}#watch{margin:0 auto;border-radius:32px;padding:8px 12px}#watch h2{display:none}#body{height:82px;font-size:20px}#watch p{margin:0;font-size:17px}#watch button{margin-top:6px;font-size:17px;padding:7px}.page aside{display:none}.page header{padding:10px 0}}
</style></head><body class="demo">
${view.replace(/<iframe.*?<\/iframe>/,'<div class="page">'+form+'</div>')}
<script>
(()=>{
// 只供演练的浏览器随机数适配器。有效载荷只在当前页面内存中流转。
const crypto={
 randomBytes:n=>({toString:()=>Array.from(window.crypto.getRandomValues(new Uint8Array(n)),x=>x.toString(16).padStart(2,'0')).join('')}),
 randomInt:(a,b)=>a+window.crypto.getRandomValues(new Uint32Array(1))[0]%(b-a)
}
const token=${session}
const relay=broker()
setInterval(relay.prune,1000)
async function fetch(path,opts){
 const op=path.split('/').at(-1),data=JSON.parse(opts.body)
 if(op==='offer'&&data.url!==${JSON.stringify(demoUrl)})throw Error('仅允许演示地址')
 const r=relay.call(op,data,'demo')
 return {ok:r.code===200,status:r.code,json:async()=>r.data}
}
${device}
;(()=>{${left}})()
;(()=>{${right}})()
})()
</script></body></html>`
assert.ok(!doc.includes('<iframe')&&doc.includes('function broker(')&&doc.includes('function setup('))
fs.mkdirSync('dist',{recursive:true})
const file='dist/WristDOT-0.6.2-Setup-Demo.html'
fs.writeFileSync(file,doc)
console.log(file,Buffer.byteLength(doc))
