// 腕上DOT 个人配置工具。预检与构建不请求 Google，不获取邮件或任何授权。
'use strict'
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {spawnSync}=require('node:child_process'),crypto=require('node:crypto')
const root=__dirname,engine=path.join(root,'engine'),modules=path.join(engine,'node_modules')
const read=f=>fs.readFileSync(path.join(root,f))
const digest=b=>crypto.createHash('sha256').update(b).digest('hex')
const urlPattern=/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]{30,180}\/exec$/
const fail=s=>{const e=new Error();e.safe=s;throw e}
const check=(ok,s)=>{if(!ok)fail(s)}
// 直接启动 Node 自带的 npm。Windows 非标准布局时仅向命令解释器传固定的 npm 参数。
function npm(args,options){
  if(process.platform!=='win32')return spawnSync('npm',args,options)
  const cli=path.join(path.dirname(process.execPath),'node_modules','npm','bin','npm-cli.js')
  if(fs.existsSync(cli))return spawnSync(process.execPath,[cli,...args],options)
  return spawnSync('cmd.exe',['/d','/c','npm.cmd',...args],options)
}
function preflight(){
  const files=JSON.parse(read('CHECKSUMS.json'))
  for(const [file,hash] of Object.entries(files)){
    check(!file.includes('..')&&!path.isAbsolute(file)&&digest(read(file))===hash,'文件有变化。请重新解压原包。')
  }
  check(Number(process.versions.node.split('.')[0])>=20,'请在本人同意后使用 Node.js 20 以上，建议 24。')
  const v=npm(['--version'],{encoding:'utf8',windowsHide:true})
  const paths=process.platform==='win32'?
    [process.env.LOCALAPPDATA,process.env.ProgramFiles,process.env['ProgramFiles(x86)']].filter(Boolean)
      .flatMap(d=>['AstroBox','Programs/AstroBox'].flatMap(s=>['AstroBox.exe','AstroBox-ng.exe'].map(f=>path.join(d,s,f)))):
    ['/Applications/AstroBox.app',path.join(os.homedir(),'Applications/AstroBox.app')]
  console.log('完整性通过 ·',Object.keys(files).length,'个文件')
  console.log('本地环境',process.platform,process.arch,process.version,'npm',v.status===0?v.stdout.trim():'未找到')
  console.log('AstroBox 常见位置',paths.some(p=>fs.existsSync(p))?'发现，请再核对版本和目标':'未发现，请在应用列表复核')
  console.log('编译依赖',fs.existsSync(modules)?'已有目录，需试编译核对':'尚未准备')
  console.log('本地成品',fs.existsSync(path.join(root,'private-output'))?'已有输出目录，勿转发':'尚未生成')
  check(v.status===0,'缺少 npm。不要授权邮箱，请先准备编译环境。')
  check(['win32','darwin','linux'].includes(process.platform)&&
    (process.arch==='x64'||process.platform==='darwin'&&process.arch==='arm64'),'本包未覆盖这个编译平台，请换用本人授权的兼容电脑。')
}
function prepare(){
  if(!fs.existsSync(modules)){
    console.log('将按锁文件从 npm 安装本包的独立编译依赖，不执行安装脚本。')
    const r=npm(['ci','--include=dev','--ignore-scripts','--no-audit','--no-fund','--registry=https://registry.npmjs.org'],{
      cwd:engine,stdio:'inherit',windowsHide:true})
    check(r.status===0,'依赖准备未完成。请检查网络及 npm 策略，重试请另解压到空目录。')
  }
  compile(null)
}
function inputs(url){
  check(urlPattern.test(url),'只接受本人新建部署的完整 HTTPS /exec 地址。不要用编辑器链接、/dev 或带参数的链接。')
  const tpl=read('template/pages/index/index.ux').toString()
  check(tpl.split('__WD_ENDPOINT__').length===2&&tpl.split('__WD_SLOT__').length===2,'模板异常')
  return tpl.replace('__WD_ENDPOINT__',url).replace('__WD_SLOT__',digest(url).slice(0,16))
}
function verify(bytes,url){
  const Zip=require(path.join(modules,'adm-zip'))
  const z=new Zip(bytes)
  for(const f of ['manifest.json','manifest-watch.json']){
    const m=JSON.parse(z.readAsText(f))
    check(m.package==='org.wristdot.band'&&m.name==='腕上DOT'&&m.versionCode===40&&m.versionName==='0.5.13'&&
      m.config.designWidth===336&&m.router.entry==='pages/index'&&m.features.map(x=>x.name).sort().join(',')==='system.fetch,system.storage','包名、版本或设备能力不匹配')
  }
  for(const part of ['META-INF/CERT','app.jsc','common/dot.png','pages/index/index.template.bin','pages/index/index.style.bin'])
    check(z.readFile(part)?.length,'安装包结构不完整')
  const code=z.readFile('pages/index/index.jsc')
  const urls=code.toString('latin1').match(/https:\/\/script\.google\.com\/macros\/s\/[\w-]{30,180}\/exec/g)
  check(urls?.length===1&&urls[0]===url&&code.includes(digest(url).slice(0,16))&&
    ['requestPin','claimPin','WD3START','#354bc0','letters','system.storage','system.fetch'].every(s=>code.includes(s))&&
    ['__WD_','wrist.invalid','WD_OWNER','WD_PIN','dotmail.com','googleapis.com'].every(s=>!code.includes(s)),'入口或会话隔离检查失败')
}
// 临时编译区只有本次生成内容。先解除依赖目录链接，绝不递归进入依赖目录。
function compile(real){
  const url=real||'https://script.google.com/macros/s/'+'WristDOTLocalTest'.repeat(4)+'/exec'
  const ux=inputs(url)
  const lock=JSON.parse(read('engine/package.json')).devDependencies
  for(const [name,version] of Object.entries(lock)){
    const file=path.join(modules,name,'package.json')
    check(fs.existsSync(file)&&JSON.parse(fs.readFileSync(file)).version===version,'缺少锁定依赖，请先运行 prepare。')
  }
  const base=fs.realpathSync(os.tmpdir())
  const dir=fs.mkdtempSync(path.join(base,'wristdot-')),link=path.join(dir,'node_modules')
  let linked=false,bytes
  try{
    for(const file of Object.keys(JSON.parse(read('CHECKSUMS.json'))).filter(x=>x.startsWith('template/'))){
      const dest=path.join(dir,'src',file.slice(9))
      fs.mkdirSync(path.dirname(dest),{recursive:true})
      fs.writeFileSync(dest,file.endsWith('index.ux')?ux:read(file),{mode:0o600,flag:'wx'})
    }
    fs.writeFileSync(path.join(dir,'package.json'),read('engine/package.json'),{flag:'wx'})
    fs.symlinkSync(modules,link,'junction');linked=true
    const result=spawnSync(process.execPath,[path.join(modules,'aiot-toolkit/lib/bin.js'),'build','--enable-jsc','--enable-protobuf'],{
      cwd:dir,env:{...process.env,HOME:dir,USERPROFILE:dir,CI:'true',NODE_ENV:'development'},stdio:'ignore',windowsHide:true,timeout:150000})
    check(result.status===0,'Vela 编译失败，核对平台、目录链接权限和依赖。没有生成交付包。')
    const out=path.join(dir,'dist'),matches=fs.readdirSync(out).filter(x=>x.endsWith('.rpk'))
    check(matches.length===1,'未获得唯一安装包')
    bytes=fs.readFileSync(path.join(out,matches[0]))
    verify(bytes,url)
  }finally{
    if(linked)fs.unlinkSync(link)
    check(path.dirname(dir)===base&&path.basename(dir).startsWith('wristdot-')&&fs.realpathSync(dir)===dir&&!fs.existsSync(link),'临时目录异常，停止清理，请本人检查。')
    fs.rmSync(dir,{recursive:true,force:false})
  }
  if(!real){console.log('试编译通过 · 未访问服务，未保留测试安装包。');return}
  const output=path.join(root,'private-output')
  fs.mkdirSync(output,{recursive:true,mode:0o700})
  check(!fs.lstatSync(output).isSymbolicLink(),'请使用独立的本地输出目录')
  const name='WristDOT-0.5.13-'+digest(bytes).slice(0,12)+'.rpk'
  fs.writeFileSync(path.join(output,name),bytes,{flag:'wx',mode:0o600})
  const saved=fs.readFileSync(path.join(output,name))
  check(saved.equals(bytes),'写入后校验失败，请勿安装')
  console.log('本机专用 · private-output/'+name,'· SHA256',digest(bytes))
  console.log('已核对安装包，尚未连接手环、核验线上服务或发信。请勿转发此包。')
}
function simulate(){
  try{require('./rehearsal.cjs')(read,inputs)}
  catch(e){fail('本地模拟验收未通过，尚未接触账号，请从原始 ZIP 重新解压。')}
}
async function buildPrompt(){
  const rl=require('node:readline/promises').createInterface({input:process.stdin,output:new (require('node:stream').Writable)({write(c,e,done){done()}}),terminal:!!process.stdin.isTTY})
  console.log('请本人粘贴本次新建的 Google 网络应用 /exec 地址并回车（输入隐藏）。不要粘贴编辑器地址或他人的网址。')
  let value
  try{
    do{
      value=(await rl.question('')).trim()
      if(!value||urlPattern.test(value)||!process.stdin.isTTY)break
      console.log('网址格式不符。请重新粘贴网络应用的完整 /exec 地址，或直接回车退出。')
    }while(true)
  }finally{rl.close()}
  check(value,'缺少部署地址')
  return compile(value)
}
async function setup(){
  simulate()
  check(process.stdin.isTTY,'请在本机可交互的终端启动向导。代理终端可先运行 prepare，不要把私人地址传给代理。')
  if(!fs.existsSync(modules)){
    const rl=require('node:readline/promises').createInterface({input:process.stdin,output:process.stdout})
    let ok
    try{ok=await rl.question('需要从 npm 下载锁定的本地编译依赖，不运行安装脚本。本人同意请输入 Y 并回车，其余输入退出：')}finally{rl.close()}
    check(ok.trim().toLowerCase()==='y','已停止，没有安装依赖。')
  }
  prepare()
  console.log('电脑准备好了。现在按 START.html 完成 Google 部署，保留这个窗口。')
  return buildPrompt()
}
async function main(){
  check(process.argv.length<=3,'不要把地址放在命令行参数里。')
  preflight()
  switch(process.argv[2]||'check'){
    case 'check':return
    case 'simulate':return simulate()
    case 'setup':return setup()
    case 'prepare':simulate();return prepare()
    case 'test':return compile(null)
    case 'build':return buildPrompt()
    default:fail('命令仅限 check、simulate、prepare、test、setup、build')
  }
}
if(require.main===module)main().catch(e=>{console.error(e.safe||'操作未完成，请检查原包、环境及临时目录权限。错误类型 '+(e.code||'LOCAL'));process.exitCode=1})
module.exports={inputs,verify}
