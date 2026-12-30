// 从明确列出的公开源码生成配置包。个人构建目录、部署配置和 RPK 都不在清单中。
'use strict'
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto')
const Zip=require('adm-zip'),assert=require('node:assert/strict')
const version=require('../package.json').version
const file='dist/WristDOT-Workflow-'+version+'-Dot-R2-EN-ZH.zip'
const digest=b=>crypto.createHash('sha256').update(b).digest('hex')
const read=f=>fs.readFileSync(f,'utf8').replaceAll('\r','')
function pack(){
  assert.equal(fs.realpathSync('.'),fs.realpathSync(path.resolve(__dirname,'..')))
  const files={}
  function put(name,body){
    assert(!files[name]&&!name.includes('..'))
    files[name]=Buffer.from(body)
  }
  for(const f of ['README.md','PROMPT.txt','README.en.md','PROMPT.en.txt','START_HERE.md','WORKFLOW.md','RECOVERY.md','SOURCES.md','wrist.cjs','rehearsal.cjs'])put(f,read('workflow/'+f))
  put('Start-Windows.cmd',read('workflow/Start-Windows.cmd').replaceAll('\n','\r\n'))
  for(const f of ['google/Code.gs','google/appsscript.json','private/Private.gs','engine/package.json','engine/package-lock.json'])put(f,read(f))
  const payload=['google/appsscript.json','google/Code.gs','private/Private.gs'].map(read)
  put('START.html',read('workflow/start-template.html').replace('/*PAYLOAD*/',()=>JSON.stringify(payload).replaceAll('<','\\u003c')))
  for(const f of ['app.ux','manifest.json','google-transport.js','google-codec.js','session.js'])put('template/'+f,read('client/'+f))
  put('template/common/dot.png',fs.readFileSync('client/common/dot.png'))
  put('template/logic.js',require('./ime.cjs').logic())
  put('template/pages/index/index.ux',read('client/index.ux'))
  const manifest=JSON.parse(files['template/manifest.json'])
  assert.equal(manifest.package,'org.wristdot.band')
  assert.equal(manifest.versionName,version)
  for(const marker of ['__WD_ENDPOINT__','__WD_SLOT__'])assert.equal(read('client/index.ux').split(marker).length,2)
  assert(!/function (activateMyBand|pairMyBand|lockMyBand)/.test(payload[1]))
  put('CHECKSUMS.json',JSON.stringify(Object.fromEntries(Object.entries(files).map(([k,v])=>[k,digest(v)])),null,2)+'\n')
  const zip=new Zip()
  for(const [name,data] of Object.entries(files)){
    if(!name.endsWith('.png')){
      const s=new TextDecoder('utf-8',{fatal:true}).decode(data)
      assert(!/https:\/\/script\.google\.com\/macros\/s\/[\w-]{20,}|[\w+.-]+@[\w.-]+\.[a-z]{2,}|-----BEGIN [A-Z ]*PRIVATE KEY-----|[a-z]:[\\/]Users[\\/]|trycloudflare\.com|https:\/\/wrist\.invalid/i.test(s),'配置包中发现疑似私人值 '+name)
    }
    zip.addFile(name,data)
    zip.getEntry(name).header.time=new Date(2026,11,30,12)
  }
  const bytes=zip.toBuffer(),check=new Zip(bytes)
  for(const [name,data] of Object.entries(files))assert.deepEqual(check.readFile(name),data)
  fs.mkdirSync('dist',{recursive:true})
  fs.writeFileSync(file,bytes)
  fs.writeFileSync(file+'.sha256',digest(bytes)+'  '+path.basename(file)+'\n')
  // 仅刷新本地演练副本的清单文件。用户应在另一空目录解压原包进行正式配置。
  for(const [name,data] of Object.entries(files)){
    const f=path.join('build/workflow',name)
    fs.mkdirSync(path.dirname(f),{recursive:true})
    fs.writeFileSync(f,data)
  }
  console.log(file,Object.keys(files).length,'files',digest(bytes))
  return bytes
}
if(require.main===module)pack()
module.exports={file,pack}
