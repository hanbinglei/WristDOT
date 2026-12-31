// 仅打包临时站版。所有人使用同一份 RPK，无需预设个人地址或固定站点。
'use strict'
const fs=require('node:fs'),assert=require('node:assert/strict'),crypto=require('node:crypto'),Zip=require('adm-zip')
const {source,archive,build,audit,checkSigner}=require('./universal.cjs')
const prefix='WristDOT-0.6.5-preview.1',rpk=prefix+'.rpk'
const sha=b=>crypto.createHash('sha256').update(b).digest('hex')
function verify(bytes){
  audit(bytes);checkSigner(bytes)
  const z=new Zip(bytes)
  for(const name of ['manifest.json','manifest-watch.json']){
    const m=JSON.parse(z.readAsText(name))
    assert.equal(m.package,'org.wristdot.link');assert.equal(m.name,'腕上DOT')
    assert.equal(m.versionCode,46);assert.equal(m.versionName,'0.6.5')
    assert.deepEqual(m.features.map(x=>x.name).sort(),['system.fetch','system.storage'])
  }
  assert.ok(z.readFile('META-INF/CERT')?.length)
  const core=z.readFile('pages/index/index.jsc')
  for(const k of ['wd.link.v1','temporary','.trycloudflare.com','/v1/','claimPin','requestPin','WD3START','setSite','permanent','trustChoice','clearDevice'])assert.ok(core.includes(k),k)
  for(const k of ['system.interconnect','wd.hello','wd.offer','AstroBox'])assert.ok(!core.includes(k),k)
}
function pack(raw){
  verify(raw)
  const files={[rpk]:raw,'release-cert.sha256':fs.readFileSync('tools/release-cert.sha256','utf8').trim()+'\n'}
  for(const f of ['README.md','README.en.md','PROMPT.txt','PROMPT.en.txt','google/Code.gs','google/appsscript.json','private/Private.gs',
    'setup/server.cjs','setup/temporary.cjs','setup/index.html','setup/page.css','setup/page.js']){
    const p=f.includes('/')?f:'setup/temporary/'+f
    files[f]=fs.readFileSync(p,'utf8').replaceAll('\r','')
    assert.ok(!files[f].includes('@@ORIGIN@@'))
  }
  for(const k of ['README.md','README.en.md']){
    for(const s of ['0.6.5','activateMyBand30d','lockMyBand','WD_DIRECT','WD_TRUST','openMyBandRegistration','node setup/temporary.cjs','cloudflared'])assert.ok(files[k].includes(s),s)
  }
  files['SHA256SUMS.txt']=Object.keys(files).map(f=>sha(files[f])+'  '+f+'\n').join('')
  const zip=archive(files);audit(zip)
  return zip
}
if(require.main===module){
  const op=process.argv[2]
  assert.ok(['build','pack'].includes(op))
  fs.mkdirSync('dist',{recursive:true})
  const name=op==='build'?rpk:prefix+'-EN-ZH.zip'
  const bytes=op==='build'?build(source('temporary'),verify,true):pack(fs.readFileSync('dist/'+rpk))
  fs.writeFileSync('dist/'+name,bytes)
  fs.writeFileSync('dist/'+name+'.sha256',sha(bytes)+'  '+name+'\n')
  console.log(name,bytes.length,sha(bytes))
}
module.exports={verify,pack}
