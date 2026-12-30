// AstroBox API 5。只传部署地址，地址不落盘，回执要同时匹配设备、包名和当次编号。
const pkg='org.wristdot.link'
let link=null
function check(ok){if(!ok)throw Error('请重新核对手环与同步窗口')}
export function onWebRequest(method,payload,host){
  if(method==='cancel'){link=null;return true}
  const devices=host.device.getConnectedDeviceList()
  if(method==='list')return devices.map(({name,addr})=>({name,addr}))
  const {addr,id,url}=payload||{}
  check(typeof addr==='string'&&addr&&devices.some(x=>x.addr===addr))
  check(typeof id==='string'&&/^[a-f0-9]{24}$/.test(id))
  if(method==='hello'){
    host.register.registerInterconnectRecv(addr,pkg)
    link={addr,id,step:'waiting',until:Date.now()+120000}
    host.interconnect.sendQaicMessage(addr,pkg,JSON.stringify({type:'wd.hello',id}))
    return true
  }
  check(method==='offer'&&link&&link.id===id&&link.addr===addr&&link.until>Date.now()&&link.step==='ready')
  check(typeof url==='string'&&/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]{30,180}\/exec$/.test(url))
  link.step='sent'
  host.interconnect.sendQaicMessage(addr,pkg,JSON.stringify({type:'wd.offer',id,url}))
  return true
}
export function onEvent(kind,event,host){
  if(kind==='device-action'){
    if(link&&event.addr===link.addr&&event.action==='disconnected'){
      const id=link.id;link=null;host.emit('sync',{id,status:'cancel'})
    }
    return
  }
  if(!link||kind!=='interconnect-message'||event.addr!==link.addr||event.pkgName!==pkg||Date.now()>=link.until)return
  let data
  try{data=JSON.parse(event.payloadText)}catch{return}
  if(!data||data.id!==link.id)return
  const id=link.id
  if(data.type==='wd.ready'&&link.step==='waiting'){
    link.step='ready';host.emit('sync',{id,status:'ready'})
  }else if(data.type==='wd.saved'&&link.step==='sent'){
    link=null;host.emit('sync',{id,status:'saved'})
  }else if(data.type==='wd.cancel'){
    link=null;host.emit('sync',{id,status:'cancel'})
  }
}
