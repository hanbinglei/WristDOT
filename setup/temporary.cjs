// 电脑只公开手环 API。个人服务地址在本机页面填写，领取一次后撤站。
'use strict'
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {spawn}=require('node:child_process')
const {broker,server}=require('./server.cjs')
const labelOK=s=>/^[a-z0-9][a-z0-9-]{0,48}[a-z0-9]$/.test(s)&&!s.includes('--')
const listen=app=>new Promise((ok,fail)=>{
  app.once('error',fail)
  app.listen(0,'127.0.0.1',()=>ok('http://127.0.0.1:'+app.address().port))
})
function markup(label){
  if(!labelOK(label))throw Error('站点标识格式错误')
  return fs.readFileSync(path.join(__dirname,'index.html'),'utf8')
    .replace('设备关联','本机配置 · 10 分钟内完成')
    .replace('输入手环上的 6 位数字','先在手环输入站点标识')
    .replace('<p>先断开电脑，确认手机运动健康已连接手环。在腕上DOT点「获取设备码」。</p>',
      '<p>关闭 AstroBox，确认手机运动健康已连接手环。在腕上DOT点「输入站点」，按字母组再选字母，保留短横线。</p>'+
      '<output id="siteLabel">'+label+'</output><p>核对标识后点「获取设备码」，把手环显示的 6 位数字填在下方。</p>')
    .replace('看到「已保存个人服务」后','电脑在手环领取后自动撤站。看到「已保存个人服务」后')
    .replace('设备码只用于首次配置。','Cloudflare 会处理手环网络请求及个人服务地址。关闭页面不会撤站，提前结束请在终端按 Ctrl+C。')
}
function launch(url,ready,failed){
  const configs=[path.join(os.homedir(),'.cloudflared'),'/etc/cloudflared','/usr/local/etc/cloudflared']
  if(configs.some(d=>['config.yml','config.yaml'].some(f=>fs.existsSync(path.join(d,f))))){
    throw Error('检测到已有隧道配置。请改用无该配置的环境，保留原文件。')
  }
  const child=spawn('cloudflared',['tunnel','--no-autoupdate','--url',url],{windowsHide:true,stdio:['ignore','pipe','pipe']})
  let buffer='',found=false
  function parse(chunk){
    if(found)return
    buffer=(buffer+chunk.toString()).slice(-4096)
    const match=/https:\/\/([a-z0-9-]+)\.trycloudflare\.com(?=[\s/|])/.exec(buffer)
    if(match){found=true;ready(match[1])}
  }
  child.stdout.on('data',parse);child.stderr.on('data',parse)
  child.on('error',failed);child.on('exit',failed)
  return ()=>{
    if(child.exitCode===null&&child.signalCode===null){
      child.kill()
      setTimeout(()=>{if(child.exitCode===null&&child.signalCode===null)child.kill('SIGKILL')},2000).unref()
    }
  }
}
async function start(connect=launch,report=console.log,clock=setTimeout){
  const shared=broker(),temp={host:'',page:'',finish:()=>{if(!ended&&!closing){
    closing=true
    clock(()=>stop('手环已领取，请在手环核对并保存。'),4000)
  }}}
  let ended=false,closing=false,disconnect,local,deadline,boot
  const api=server('https://pending.invalid',shared,temp)
  function stop(msg='已取消。'){
    if(ended)return
    ended=true
    clearTimeout(deadline);clearTimeout(boot)
    for(const app of [api,local])if(app){app.close();app.closeAllConnections()}
    if(disconnect)disconnect()
    process.off('SIGINT',interrupt);process.off('SIGTERM',interrupt)
    report(msg+' 本机中转已关闭。')
  }
  function interrupt(){stop()}
  process.once('SIGINT',interrupt);process.once('SIGTERM',interrupt)
  const failed=()=>{if(!ended){process.exitCode=1;stop('临时通道不可用，请检查 cloudflared 和网络。')}}
  try{
    const url=await listen(api)
    if(ended)return
    deadline=clock(()=>stop('已到 10 分钟上限。'),600000)
    boot=clock(failed,45000)
    disconnect=connect(url,async label=>{
      if(ended||local)return
      if(!labelOK(label))return failed()
      clearTimeout(boot)
      temp.host=label+'.trycloudflare.com'
      temp.page=markup(label)
      local=server('',shared,temp)
      try{
        const addr=await listen(local)
        if(!ended)report('请本人在这台电脑打开 '+addr+'/  查看站点标识。提前撤站按 Ctrl+C。')
      }catch{failed()}
    },failed)
    if(ended&&disconnect)disconnect()
    return stop
  }catch{failed()}
}
if(require.main===module)start()
module.exports={start,markup,labelOK}
