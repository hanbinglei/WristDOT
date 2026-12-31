import setup from './device.js'
const el=id=>document.getElementById(id)
const db={}
const storage={get:o=>o.success(db[o.key]||''),set:o=>{db[o.key]=o.value;o.success()}}
let app,asleep=false
function post(op,data,done,fail){
  fetch('/v1/'+op,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
    .then(async r=>r.ok?done(await r.json()):fail(r.status)).catch(()=>fail(0))
}
function render(v){
  for(const k of ['line','body','left','right'])el(k).textContent=v[k]
  for(const k of ['left','right'])el(k).hidden=!v[k]
}
function open(){
  if(app)app.close()
  asleep=false;el('hide').textContent='熄屏';el('hide').disabled=false
  app=setup(storage,post,render,()=>{
    el('hide').disabled=true
    render({line:'已记住个人服务',body:'演练完成\n重开无需设备码\n未连接真实邮箱'})
  },Date.now,setTimeout,clearTimeout,false)
}
el('left').onclick=()=>app.act('left')
el('right').onclick=()=>app.act('right')
el('reopen').onclick=open
el('hide').onclick=()=>{
  asleep=!asleep;el('hide').textContent=asleep?'亮屏':'熄屏'
  if(asleep)app.hide()
  else app.refresh()
}
open()
