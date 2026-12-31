// 只在本人打开的同步窗口中接收配置。互联消息从不携带邮箱、邮件或会话。
export default function linkSetup(storage,connect,render,enter,now,schedule,clear,manage){
  const key='wd.link.v1'
  let hidden=false,deferred=false
  let mode='',saved=null,channel=null,id='',pending='',end=0,timer=null,closed=false,revision=0
  const validId=x=>typeof x==='string'&&/^[a-f0-9]{24}$/.test(x)
  const validUrl=x=>typeof x==='string'&&/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]{30,180}\/exec$/.test(x)
  const suffix=x=>x.slice(-13,-5)
  function show(state,line,body,left,right){
    if(closed)return
    mode=state
    render({title:'腕上DOT',line:line,body:body,left:left||'',right:right||'',card:true,
      rightStyle:'right',typing:false,options:[],keys:[]})
  }
  function stop(){
    if(timer!==null)clear(timer)
    timer=null
    if(channel)try{channel.onmessage=null}catch(e){}
    channel=null;id='';pending='';end=0
  }
  function home(){
    stop()
    if(saved)show('known','已保存个人服务','部署末八位\n'+suffix(saved.url),'重设','进入 DOT')
    else show('new','通用版 · 首次设置','连接 AstroBox\n打开同步插件','','接收配置')
  }
  function retry(){
    stop()
    show('retry','存储待核对','请重新读取配置\n未确认前不联网','','重新读取')
  }
  function load(){
    const n=++revision
    show('loading','读取本机配置','请稍候')
    const fail=()=>{if(!closed&&n===revision){revision++;retry()}}
    timer=schedule(fail,3500)
    try{storage.get({key:key,default:'',fail:fail,success:raw=>{
      if(closed||n!==revision)return
      revision++;saved=null
      if(raw){
        let v
        try{v=JSON.parse(raw)}catch(e){}
        if(!v||!validUrl(v.url)||!validId(v.slot)){
          stop();show('corrupt','本机配置异常','清除前请在电脑\n锁定旧配对','','清除配置');return
        }
        saved=v
        if(!manage){
          if(hidden){stop();deferred=true;return}
          open();return
        }
      }
      home()
    }})}catch(e){fail()}
  }
  function open(){
    closed=true;stop()
    enter(saved.url,saved.slot)
  }
  function send(type){
    if(!channel||!id)return
    try{channel.send({data:{type:type,id:id},success:()=>{},fail:()=>{}})}catch(e){}
  }
  function cancel(reason){
    send('wd.cancel');stop()
    show('new',reason,'请重新发起同步','','接收配置')
  }
  function expire(){
    if(end&&now()>=end){cancel('同步已超时');return true}
    return false
  }
  // 存储回调有可能延迟到退出以后，避免在写入未决时开放第二次写入。
  function write(record){
    const n=++revision
    const value=record?JSON.stringify(record):''
    if(timer!==null)clear(timer)
    end=0
    show('writing','核对本机存储','请留在此页')
    const live=()=>!closed&&revision===n
    timer=schedule(()=>{if(live())show('writing','写入待确认','请退出并重开\n核对部署末八位')},5000)
    function fail(){if(live()){revision++;send('wd.cancel');retry()}}
    function commit(){
      if(!live())return
      try{storage.set({key:key,value:value,fail:fail,success:()=>{
        if(!live())return
        try{storage.get({key:key,default:'',fail:fail,success:raw=>{
          if(!live())return
          if(raw!==value)return fail()
          revision++;saved=record
          if(record)send('wd.saved')
          home()
        }})}catch(e){fail()}
      }})}catch(e){fail()}
    }
    if(!record&&saved){
      try{storage.set({key:'wd.session.'+saved.slot,value:'',success:commit,fail:fail})}catch(e){fail()}
    }else commit()
  }
  function receive(event){
    if(closed||!channel||expire())return
    let m=event&&event.data!==undefined?event.data:event
    if(typeof m==='string'){
      if(m.length>450)return
      try{m=JSON.parse(m)}catch(e){return}
    }
    if(!m||!validId(m.id))return
    if(mode==='listen'&&m.type==='wd.hello'&&Object.keys(m).length===2){
      id=m.id
      show('check','与插件核对编号',id.slice(-6).toUpperCase()+'\n相同才继续','取消','一致')
    }else if(mode==='await'&&m.type==='wd.offer'&&m.id===id&&Object.keys(m).length===3&&validUrl(m.url)){
      pending=m.url
      show('offer','核对部署末八位',suffix(pending)+'\n与本人网址核对','取消','保存')
    }
  }
  function listen(){
    stop()
    try{
      channel=connect()
      const active=channel
      channel.onmessage=e=>{if(channel===active)receive(e)}
      end=now()+120000
      timer=schedule(()=>{if(channel===active)cancel('同步已超时')},120000)
      show('listen','等待同步 · 2 分钟','请在插件中\n选择手环并核对','取消')
    }catch(e){cancel('请检查互联连接')}
  }
  function act(a){
    if(closed||expire())return true
    if(mode==='loading'||mode==='writing')return a!=='back'
    if(a==='back'||a==='left'){
      if(channel){cancel('已取消');return true}
      if(mode==='known'&&a==='left'||mode==='corrupt'&&a==='left'){
        show('reset','清除本机配置？','先锁定旧配对\n线上服务仍保留','取消','确认清除');return true
      }
      if(mode==='reset'){manage=true;load();return true}
      if(mode==='known'&&a==='back'&&manage){open();return true}
      return false
    }
    if(a!=='right')return true
    if(mode==='known')open()
    else if(mode==='new')listen()
    else if(mode==='check'){show('await','已核对','请在插件中\n发送个人服务地址','取消');send('wd.ready')}
    else if(mode==='offer')write({url:pending,slot:id})
    else if(mode==='retry')load()
    else if(mode==='corrupt')show('reset','清除本机配置？','请先锁定旧配对\n线上服务仍保留','取消','确认清除')
    else if(mode==='reset')write(null)
    return true
  }
  load()
  return {act:act,refresh:()=>{hidden=false;if(deferred&&!closed){deferred=false;open()}else expire()},hide:()=>{hidden=true;if(channel&&mode!=='writing')cancel('同步已暂停')},
    close:()=>{closed=true;revision++;stop()}}
}
