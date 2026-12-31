'use strict'
const el=id=>document.getElementById(id)
const panels=['start','compare','address','sent','failed']
const local=location.hostname==='127.0.0.1'&&!el('siteLabel')
let token='',epoch=0,deadline=0,poll=null,cutoff=null
const group=s=>s.slice(0,3)+' '+s.slice(3)
const url=()=>el('url').value.trim()
const valid=s=>/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]{30,180}\/exec$/.test(s)
function screen(name){
  for(const p of panels)el(p).hidden=p!==name
  document.querySelectorAll('li').forEach((li,i)=>{
    if(panels[i]===name)li.setAttribute('aria-current','step')
    else li.removeAttribute('aria-current')
  })
  el('error').textContent=''
  el('reset').hidden=name==='start'
  el('reset').textContent=name==='failed'||name==='sent'?'返回起点':'取消关联'
}
async function post(op,data){
  const r=await fetch('/v1/'+op,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),
    credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(10000)})
  if(!r.ok)throw Error(String(r.status))
  return r.json()
}
function clear(){
  epoch++;clearTimeout(poll);clearTimeout(cutoff)
  token='';deadline=0
  el('code').value='';el('url').value='';el('agree').checked=false
  for(const k of ['match','tail','suffix'])el(k).textContent=''
  for(const k of ['claim','offer'])el(k).disabled=false
}
function stop(){
  if(token)post('cancel',{token}).catch(()=>{})
  clear();screen('start')
}
function fail(){
  clear();screen('failed')
}
function check(n){
  if(n!==epoch)return
  if(Date.now()>=deadline)return fail()
  post('state',{token}).then(r=>{
    if(n!==epoch)return
    if(r.phase==='approved'){
      screen('address')
      if(local){
        el('url').value='https://script.google.com/macros/s/'+'DEMO_'.repeat(7)+'ABC12345/exec'
        el('url').readOnly=true
        el('url').dispatchEvent(new Event('input'))
      }
    }else if(r.phase==='compare')poll=setTimeout(()=>check(n),2200)
    else fail()
  }).catch(()=>{if(n===epoch)fail()})
}
el('claim').onclick=async()=>{
  const code=el('code').value.trim().replace(/^(\d{3}) (\d{3})$/,'$1$2')
  if(!/^\d{6}$/.test(code)){el('error').textContent='请输入手环显示的 6 位设备码。';return}
  el('claim').disabled=true
  const n=++epoch
  try{
    const r=await post('claim',{code})
    if(n!==epoch)return
    token=r.browser;deadline=Date.now()+r.remaining
    el('code').value='';el('match').textContent=group(r.match)
    screen('compare');cutoff=setTimeout(fail,r.remaining);check(n)
  }catch(e){
    if(n!==epoch)return
    el('claim').disabled=false
    el('error').textContent=e.message==='429'?'操作频繁，请稍后再试。':'请检查网络和设备码，确认设备码仍然有效。'
  }
}
el('url').oninput=()=>{
  el('agree').checked=false
  el('suffix').textContent=valid(url())?'部署末八位　'+url().slice(-13,-5):''
}
el('offer').onclick=async()=>{
  if(!token||Date.now()>=deadline)return fail()
  if(!valid(url())||!el('agree').checked){el('error').textContent='请使用完整的 /exec 地址，核对末八位后再勾选。';return}
  const n=epoch,tail=url().slice(-13,-5)
  el('offer').disabled=true
  try{
    await post('offer',{token,url:url(),confirmed:true})
    if(n!==epoch)return
    clear();el('tail').textContent=tail;screen('sent')
    cutoff=setTimeout(stop,300000)
  }catch{if(n===epoch)fail()}
}
el('reset').onclick=stop
el('code').onkeydown=e=>{if(e.key==='Enter'&&!el('claim').disabled)el('claim').click()}
window.addEventListener('pagehide',()=>{clear();screen('start')})
if(local){
  el('env').textContent='本机演练 · 仅模拟地址'
  el('finish').textContent='这里只做离线演练，不访问 Google，不发送邮件。'
}
