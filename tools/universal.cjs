// 同一个 RPK 在首次设置时绑定服务。旧版插件和设备码入口使用各自的传输模块。
'use strict'
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process')
const crypto=require('node:crypto'),Zip=require('adm-zip'),assert=require('node:assert/strict')
const version='0.6.1-preview.1',pkg='org.wristdot.link'
const read=f=>fs.readFileSync(f,'utf8').replace(/\r/g,'')
const sha=b=>crypto.createHash('sha256').update(b).digest('hex')
function source(setupOrigin,relay=''){
  const data=JSON.parse(read('client/manifest.json'))
  assert.equal(data.package,pkg)
  let ux=read('client/index.ux')
  if(setupOrigin){
    if(setupOrigin==='temporary')Object.assign(data,{versionCode:46,versionName:'0.6.5'})
    ux=ux.replace('__WD_SETUP_ORIGIN__',()=>setupOrigin)
    // 仅在明确指定维护者地址的构建中显示六位码入口，普通预览包不读取外部配置。
    if(relay){
      assert.ok(setupOrigin==='temporary'&&/^https:\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}$/.test(relay)&&new URL(relay).origin===relay)
      assert.ok(!/\.(trycloudflare\.com|invalid|local|localhost)$/.test(relay))
      ux=ux.replace('makeSetupPost("temporary",o=>fetch.fetch(o))','makeSetupPost("temporary",o=>fetch.fetch(o),'+JSON.stringify(relay)+')')
      assert.ok(ux.includes(JSON.stringify(relay)))
    }
  }else{
    // 兼容早期的免编译包，插件只在这一版打入。
    Object.assign(data,{versionCode:42,versionName:'0.6.1'})
    data.features.push({name:'system.interconnect'})
    ux=ux.replace("import makeSetupPost from '../../setup-post.js'","import interconnect from '@system.interconnect'")
      .replace('makeSetupPost("__WD_SETUP_ORIGIN__",o=>fetch.fetch(o))','()=>interconnect.instance()')
  }
  assert.ok(ux.includes('()=>this.setupLink(true)'))
  assert.ok(!ux.includes('__WD_')&&ux.includes('linkSetup('))
  const files={'manifest.json':JSON.stringify(data,null,2),'pages/index/index.ux':ux,
    'logic.js':require('./ime.cjs').logic(),'link.js':read('universal/link.js'),'common/dot.png':fs.readFileSync('client/common/dot.png')}
  if(setupOrigin){
    files['link.js']=read('setup/device.js')
    files['setup-post.js']=read('setup/post.js')
  }
  for(const f of ['session.js','google-codec.js','google-transport.js','app.ux'])files[f]=read('client/'+f)
  return files
}
function archive(entries){
  const z=new Zip()
  for(const [name,b] of Object.entries(entries)){
    z.addFile(name,Buffer.from(b));z.getEntry(name).header.time=new Date(2026,11,30,12)
  }
  const raw=z.toBuffer(),back=new Zip(raw)
  for(const [name,b] of Object.entries(entries))assert.deepEqual(back.readFile(name),Buffer.from(b))
  return raw
}
function companion(){
  const files={'dot.png':fs.readFileSync('client/common/dot.png')}
  for(const f of ['manifest.json','main.mjs','index.html'])files[f]=read('companion/'+f)
  const m=JSON.parse(files['manifest.json'])
  assert.deepEqual(m.permissions,['device','register_interconnect_recv','interconnect'])
  assert.ok(files['main.mjs'].includes("'"+pkg+"'"))
  return archive(files)
}
function nativeCompanion(){
  const bin=fs.readFileSync('build/link.wasm')
  assert.equal(bin.subarray(0,8).toString('hex'),'0061736d0d000100')
  for(const term of ['astrobox:psys-host-v4/interconnect','astrobox:psys-plugin-v4/event',pkg,'wd.hello','wd.offer','payloadText','编号已核对','手环已保存','手环已取消'])
    assert.ok(bin.includes(term),term)
  const manifest=read('companion-v4/manifest.json'),m=JSON.parse(manifest)
  assert.equal(m.api_level,4);assert.equal(m.wasi_version,3);assert.equal(m.entry,'link.wasm')
  assert.deepEqual(m.permissions,['device','register_interconnect_recv','interconnect'])
  return archive({'manifest.json':manifest,'dot.png':fs.readFileSync('client/common/dot.png'),
    'link.wasm':bin,'NOTICES.txt':read('companion-v4/NOTICES.txt')})
}
function audit(raw){
  const z=new Zip(raw)
  for(const f of z.getEntries()){
    const name=f.entryName
    assert.doesNotMatch(name,/\.pem$|\.key$|\.map$|\.env$|\.log$|node_modules|private-output|^\//i)
    const s=f.getData().toString('latin1')
    if(/-----BEGIN .*PRIVATE KEY|[\w.+-]+@[\w.-]+\.[a-z]{2,}|[a-z]:[\\/]Users[\\/]|__WD_|https:\/\/script\.google\.com\/macros\/s\/[a-z0-9_-]{25,}/i.test(s))
      throw Error('拒绝发布，检查 '+name)
  }
}
function verify(bytes){
  audit(bytes)
  const z=new Zip(bytes)
  for(const f of ['manifest.json','manifest-watch.json']){
    const m=JSON.parse(z.readAsText(f))
    assert.equal(m.name,'腕上DOT');assert.equal(m.package,pkg);assert.equal(m.versionCode,42);assert.equal(m.versionName,'0.6.1')
    assert.deepEqual(m.features.map(o=>o.name).sort(),['system.fetch','system.interconnect','system.storage'])
  }
  assert.ok(z.readFile('META-INF/CERT')?.length)
  const jsc=z.readFile('pages/index/index.jsc')
  for(const term of ['wd.link.v1','wd.hello','wd.offer','wd.saved','system.interconnect','requestPin','claimPin','WD3START'])
    assert.ok(jsc.includes(term),term)
}
function checkSigner(raw){
  const pin=read('tools/release-cert.sha256').trim()
  assert.match(pin,/^[a-f0-9]{64}$/)
  // 核对工具链实际输出的内层签名证书与外层 RPK，拒绝临时证书。
  const certBlock=new Zip(raw).readFile('META-INF/CERT')
  assert.ok(certBlock&&certBlock.length<65536)
  const der=Buffer.from([0x30,0x82])
  for(let i=certBlock.indexOf(der);i>=0;i=certBlock.indexOf(der,i+2)){
    let cert
    try{cert=new crypto.X509Certificate(certBlock.subarray(i))}catch{continue}
    if(sha(cert.raw)!==pin)continue
    assert.ok(cert.verify(cert.publicKey)&&raw.includes(cert.raw),'发布证书不一致')
    return pin
  }
  throw Error('安装包签名与维护者指纹不符')
}
function build(inputs=source(),validate=verify,release=false){
  const modules=path.dirname(path.dirname(require.resolve('aiot-toolkit/package.json')))
  for(const [name,v] of Object.entries(JSON.parse(read('engine/package.json')).devDependencies))
    assert.equal(JSON.parse(read(path.join(modules,name,'package.json'))).version,v)
  const temp=fs.realpathSync(os.tmpdir()),dir=fs.mkdtempSync(path.join(temp,'wristdot-preview-'))
  const link=path.join(dir,'node_modules')
  let linked=false
  try{
    for(const [file,b] of Object.entries(inputs)){
      const dst=path.join(dir,'src',file)
      fs.mkdirSync(path.dirname(dst),{recursive:true});fs.writeFileSync(dst,b,{flag:'wx'})
    }
    fs.writeFileSync(path.join(dir,'package.json'),read('engine/package.json'))
    const sign=path.join(dir,'sign','release')
    fs.mkdirSync(sign,{recursive:true})
    // 发布构建失败时禁止退回临时证书。旧版回归只用临时签名。
    const action=release?[path.resolve('tools/release-key.ps1'),'-Action','Build']:[path.resolve('tools/preview-key.ps1')]
    cp.execFileSync('pwsh',['-NoProfile','-NonInteractive','-File',...action],{cwd:sign,windowsHide:true})
    fs.symlinkSync(modules,link,'junction');linked=true
    const r=cp.spawnSync(process.execPath,[path.join(modules,'aiot-toolkit/lib/bin.js'),'release','--enable-jsc','--enable-protobuf'],{
      cwd:dir,env:{...process.env,HOME:dir,USERPROFILE:dir,CI:'true',NODE_ENV:'production'},encoding:'utf8',windowsHide:true,timeout:150000})
    if(r.status!==0)throw Error((r.stderr+'\n'+r.stdout).slice(-1400))
    const out=path.join(dir,'dist'),results=fs.readdirSync(out).filter(x=>x.endsWith('.rpk'))
    assert.equal(results.length,1)
    const raw=fs.readFileSync(path.join(out,results[0]))
    if(release)checkSigner(raw)
    validate(raw);return raw
  }finally{
    if(linked)fs.unlinkSync(link)
    assert.ok(path.dirname(dir)===temp&&path.basename(dir).startsWith('wristdot-preview-')&&fs.realpathSync(dir)===dir&&!fs.existsSync(link))
    fs.rmSync(dir,{recursive:true,force:false})
  }
}
const prefix='WristDOT-'+version
const app=prefix+'.rpk',plugin='WristDOT-Link-'+version+'.abp'
function save(file,buf){
  fs.mkdirSync('dist',{recursive:true})
  fs.writeFileSync(path.join('dist',file),buf)
  console.log(file,buf.length,sha(buf))
}
function pack(rpk){
  verify(rpk)
  const abp=nativeCompanion();audit(abp)
  const files={'README.md':read('universal/README.md').replaceAll('](../workflow/',']('),
    'README.en.md':read('workflow/README.en.md'),'PROMPT.en.txt':read('workflow/PROMPT.en.txt'),
    'PROMPT.txt':read('workflow/PROMPT.txt'),[app]:rpk,[plugin]:abp,
    'google/Code.gs':read('google/Code.gs'),'google/appsscript.json':read('google/appsscript.json'),
    'private/Private.gs':read('private/Private.gs'),'SECURITY.md':read('universal/SECURITY.md')}
  files['SHA256SUMS.txt']=Object.entries(files).map(([f,b])=>sha(b)+'  '+f+'\n').join('')
  const buf=archive(files);audit(buf)
  save(plugin,abp)
  save(prefix+'-EN-ZH.zip',buf)
  save(prefix+'-EN-ZH.zip.sha256',Buffer.from(sha(buf)+'  '+prefix+'-EN-ZH.zip\n'))
}
if(require.main===module){
  const mode=process.argv[2]
  if(mode==='build')save(app,build())
  else if(mode==='pack')pack(fs.readFileSync(path.join('dist',app)))
  else throw Error('Use build or pack')
}
module.exports={build,checkSigner,audit,source,companion,archive,verify,pack,app,plugin,prefix}
