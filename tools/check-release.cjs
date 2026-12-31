// 只检查本次要发布的两份 ZIP 和独立下载件。校验内层包和实际构建产物一致。
'use strict'
const assert=require('node:assert/strict'),Zip=require('adm-zip'),fs=require('node:fs')
const {app,plugin,prefix,verify}=require('./universal.cjs')
const read=f=>fs.readFileSync('dist/'+f)
const hash=b=>require('node:crypto').createHash('sha256').update(b).digest('hex')
function scan(b){
  const z=new Zip(b)
  for(const e of z.getEntries()){
    assert.doesNotMatch(e.entryName,/^\/|\\|\.\.|\.key$|\.pem$|\.env|\.log$|node_modules/)
    const bytes=e.getData()
    if(/\.(?:rpk|abp|zip)$/.test(e.entryName)){scan(bytes);continue}
    const text=bytes.toString('latin1')
    assert.ok(!/(?:[a-z]:[\\/](?:Users|Hermes)[\\/]|-----BEGIN [^-\n]*PRIVATE KEY|gh[pousr]_[a-z0-9]{25,}|github_pat_|AKfycb[\w-]{35,}|ya29\.[a-z0-9_-]{25,})/i.test(text),e.entryName)
    if(process.env.USERNAME?.length>=5)assert.ok(!text.includes(process.env.USERNAME),e.entryName)
  }
  return z
}
for(const f of [prefix+'-EN-ZH.zip',require('node:path').basename(require('./package.cjs').file)]){
  const b=read(f)
  assert.equal(read(f+'.sha256').toString().trim(),hash(b)+'  '+f)
  const z=scan(b)
  assert.equal(z.readAsText('PROMPT.txt'),fs.readFileSync('workflow/PROMPT.txt','utf8').replaceAll('\r',''))
  assert.ok(z.readAsText('README.md').includes('[PROMPT.txt](PROMPT.txt)'))
  for(const name of ['README.en.md','PROMPT.en.txt']){
    assert.equal(z.readAsText(name),fs.readFileSync('workflow/'+name,'utf8').replaceAll('\r',''))
    assert.ok(z.readAsText('README.md').includes(']('+name+')'),name)
  }
  for(const name of ['README.md','README.en.md']){
    for(const [,ref] of z.readAsText(name).matchAll(/\]\(([^)\s]+)\)/g)){
      if(!ref.startsWith('https://')&&!ref.startsWith('#'))assert.ok(z.getEntry(ref),name+' -> '+ref)
    }
  }
  if(f===prefix+'-EN-ZH.zip'){
    const entries=z.readAsText('SHA256SUMS.txt').trim().split('\n')
    assert.ok(entries.some(row=>row.endsWith('  PROMPT.txt')))
    assert.equal(entries.length,z.getEntries().length-1)
    for(const row of entries){
      const [sum,name]=row.split('  ')
      assert.equal(hash(z.readFile(name)),sum)
    }
    for(const n of [app,plugin])assert.deepEqual(z.readFile(n),read(n))
    verify(z.readFile(app))
    const abp=new Zip(z.readFile(plugin))
    assert.deepEqual(abp.readFile('link.wasm'),fs.readFileSync('build/link.wasm'))
    assert.equal(JSON.parse(abp.readAsText('manifest.json')).api_level,4)
    for(const term of [app.slice(-4),plugin.slice(-4),'lockMyBand','activateMyBand','WD_DIRECT','/exec','Private.gs','SHA256SUMS.txt','不填网址','0 / 7'])
      assert.ok(z.readAsText('README.md').includes(term),term)
  }
  console.log(f,z.getEntries().length,'files verified')
}
