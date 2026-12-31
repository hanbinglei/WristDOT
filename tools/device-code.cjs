'use strict'
// 设备码版的公共站点由维护者在构建时指定。离线验证包禁止用于发布。
const fs=require('node:fs'),assert=require('node:assert/strict'),crypto=require('node:crypto'),Zip=require('adm-zip')
const {source,archive,build,audit}=require('./universal.cjs')
const prefix='WristDOT-0.6.2-preview.1'
const sha=b=>crypto.createHash('sha256').update(b).digest('hex')
const read=f=>fs.readFileSync(f,'utf8').replaceAll('\r','')
const offline='https://setup.invalid'
function endpoint(origin){
  assert.ok(typeof origin==='string'&&/^https:\/\/(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/.test(origin)&&
    new URL(origin).origin===origin&&!/\.(invalid|test|example|local|localhost)$/.test(origin),
    '请先设置维护者的 HTTPS 站点 WRISTDOT_SETUP_ORIGIN。仅验证编译请用 check 模式。')
  return origin
}
function verify(bytes,origin){
  audit(bytes)
  const z=new Zip(bytes)
  for(const file of ['manifest.json','manifest-watch.json']){
    const m=JSON.parse(z.readAsText(file))
    assert.equal(m.package,'org.wristdot.link');assert.equal(m.name,'腕上DOT')
    assert.equal(m.versionCode,43);assert.equal(m.versionName,'0.6.2')
    assert.deepEqual(m.features.map(x=>x.name).sort(),['system.fetch','system.storage'])
  }
  assert.ok(z.readFile('META-INF/CERT')?.length)
  const core=z.readFile('pages/index/index.jsc')
  for(const s of ['wd.link.v1',origin,'/v1/','claimPin','requestPin','WD3START'])assert.ok(core.includes(s),s)
  for(const s of ['system.interconnect','wd.hello','wd.offer','AstroBox'])assert.ok(!core.includes(s),s)
}
function pack(bytes,origin){
  endpoint(origin);return bundle(bytes,origin)
}
function resources(origin){
  const files={}
  for(const f of ['README.md','README.en.md','PROMPT.txt','PROMPT.en.txt']){
    files[f]=read('setup/'+f).replaceAll('@@ORIGIN@@',origin)
  }
  for(const f of ['google/Code.gs','google/appsscript.json','private/Private.gs'])files[f]=read(f)
  return files
}
function bundle(bytes,origin){
  verify(bytes,origin)
  const files={...resources(origin),[prefix+'.rpk']:bytes}
  files['SHA256SUMS.txt']=Object.keys(files).map(k=>sha(files[k])+'  '+k+'\n').join('')
  const zip=archive(files);audit(zip)
  const check=new Zip(zip)
  for(const f of ['README.md','README.en.md']){
    const text=check.readAsText(f)
    assert.ok(text.includes(origin)&&!text.includes('@@ORIGIN@@'))
    for(const phrase of ['activateMyBand7d','activateMyBand30d','lockMyBand','WD_DIRECT'])assert.ok(text.includes(phrase))
  }
  assert.equal(check.getEntries().length,9)
  return zip
}
if(require.main===module){
  const action=process.argv[2]
  assert.ok(['check','build','pack'].includes(action))
  const origin=action==='check'?offline:endpoint(process.env.WRISTDOT_SETUP_ORIGIN)
  const dir=action==='check'?'build':'dist'
  fs.mkdirSync(dir,{recursive:true})
  const rpk=dir+'/'+prefix+(action==='check'?'-OFFLINE':'')+'.rpk'
  if(action==='pack'){
    const raw=pack(fs.readFileSync(rpk),origin)
    const name=prefix+'-EN-ZH.zip'
    fs.writeFileSync(dir+'/'+name,raw)
    fs.writeFileSync(dir+'/'+name+'.sha256',sha(raw)+'  '+name+'\n')
    console.log(name,sha(raw))
  }else{
    const raw=build(source(origin),b=>verify(b,origin))
    if(action==='check')bundle(raw,offline)
    fs.writeFileSync(rpk,raw)
    console.log(rpk,raw.length,sha(raw))
  }
}
module.exports={resources,endpoint,verify,pack,checkOffline:bytes=>bundle(bytes,offline)}
