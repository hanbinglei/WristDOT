// 首次配置专用。与 0.6.1 共用地址存储槽，已有配置时不访问中转。
export default function deviceSetup(storage,post,render,enter,now,schedule,clear,manage){
  const key='wd.link.v1'
  const temporary=!!post.setSite
  let label='',groupKeys=''
  const zones=['abc','def','ghi','jkl','mno','pqrs','tuv','wxyz','0123456789']
  function typeSite(note){
    mode='site'
    const keys=groupKeys?groupKeys.split(''):['ABC','DEF','GHI','JKL','MNO','PQRS','TUV','WXYZ','123','-']
    view={typing:true,portrait:true,numbers:true,normal:true,hasText:true,keys:keys,
      typed:label?label.slice(-13):'输入站点标识',hint:note||(groupKeys?'选择字符':'只输前缀 · 用 - 分隔'),
      switcher:'取消',eraseText:groupKeys?'返回':'删除',doneText:groupKeys?'':'核对'}
    if(!hidden)render(view)
  }
  function siteKey(i){
    if(hidden||closed||mode!=='site'||i<0||i>=view.keys.length)return
    if(!groupKeys&&i<9){groupKeys=zones[i];return typeSite()}
    const ch=view.keys[i]
    groupKeys=''
    if(label.length>=50)return typeSite('最长 50 位')
    if(ch==='-'&&(!label||label.slice(-1)==='-'))return typeSite('请先输入字母或数字')
    label+=ch;typeSite()
  }
  function checkSite(){
    if(!post.setSite(label))return typeSite('请检查站点标识')
    const rows=[]
    for(let i=0;i<label.length;i+=10)rows.push(label.slice(i,i+10))
    display('siteCheck','核对站点标识',rows.join('\n'),'修改','获取设备码')
  }
  let saved=null,view=null,mode='',hidden=false,closed=false,deferred=false
  let serial=0,timer=null,deadline=0,device='',code='',match='',offer=null,allowAt=0,originTime=0
  const valid=v=>v&&typeof v.url==='string'&&/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]{30,180}\/exec$/.test(v.url)&&
    typeof v.slot==='string'&&/^[0-9a-f]{24}$/.test(v.slot)
  const digits=x=>typeof x==='string'&&/^[0-9]{6}$/.test(x)
  const group=x=>x.slice(0,3)+' '+x.slice(3)
  const tail=x=>x.slice(-13,-5)
  function stop(){
    serial++
    if(timer!==null)clear(timer)
    timer=null
  }
  function display(state,line,body,left,right){
    if(closed)return
    if(state!==mode)allowAt=now()+(['compare','offer','reset'].indexOf(state)>=0?650:0)
    mode=state
    view={title:'腕上DOT',line:line,body:body,left:left||'',right:right||'',rightStyle:'right',
      card:true,typing:false,options:[],keys:[]}
    if(!hidden)render(view)
  }
  function reset(cancel){
    stop()
    if(cancel&&device)try{post('cancel',{token:device},()=>{},()=>{})}catch(e){}
    device='';code='';match='';deadline=0;offer=null
  }
  function home(reason){
    reset(true)
    if(saved)return display('known','已保存个人服务','部署末八位\n'+tail(saved.url),'重设','进入 DOT')
    if(temporary&&post.useRelay)return display('dual',reason||'首次设置','请先确认配置站点\n中转会接触地址','临时站','获取设备码')
    if(temporary)return display('new',reason||'首次设置','电脑启动临时站\n手机连接手环','','输入站点')
    display('new',reason||'首次设置','手机连接手环后\n打开配置网页','','获取设备码')
  }
  function open(){
    if(hidden){deferred=true;return}
    closed=true;stop();enter(saved.url,saved.slot)
  }
  function retry(){
    stop()
    display('retry','存储待核对','请重新读取配置\n核对部署末八位','','重新读取')
  }
  function load(){
    stop()
    const n=serial
    display('loading','读取本机配置','请稍候')
    const fail=()=>{if(n===serial)retry()}
    timer=schedule(fail,3500)
    try{storage.get({key:key,default:'',fail:fail,success:raw=>{
      if(n!==serial)return
      stop();saved=null
      if(raw){
        let v
        try{v=JSON.parse(raw)}catch(e){}
        if(!valid(v))return display('corrupt','本机配置异常','请先锁定旧配对','','清除配置')
        saved={url:v.url,slot:v.slot}
        if(!manage)return open()
      }
      home()
    }})}catch(e){fail()}
  }
  function write(record){
    reset(false);manage=true
    const n=serial,value=record?JSON.stringify(record):''
    display('writing','核对本机存储','请留在此页')
    const fail=()=>{if(n===serial)retry()}
    timer=schedule(()=>{if(n===serial)display('writing','写入待确认','请重开核对\n部署末八位')},5000)
    function commit(){
      if(n!==serial)return
      try{storage.set({key:key,value:value,fail:fail,success:()=>{
        if(n!==serial)return
        try{storage.get({key:key,default:'',fail:fail,success:raw=>{
          if(n!==serial)return
          if(raw!==value)return fail()
          saved=record;label='';home()
        }})}catch(e){fail()}
      }})}catch(e){fail()}
    }
    if(!record&&saved){
      try{storage.set({key:'wd.session.'+saved.slot,value:'',success:commit,fail:fail})}catch(e){fail()}
    }else commit()
  }
  function expired(){
    if(deadline&&(now()>=deadline||now()<originTime)){home('设备码已过期');return true}
    return false
  }
  function send(op,data,done){
    stop()
    const n=serial
    const fail=status=>{
      if(n!==serial||expired())return
      if(status===410||status===409)return home('关联已结束')
      if(status===429)return home('操作频繁 · 稍后再试')
      if(!device)return home('请检查手机网络')
      stop()
      display('paused','连接中断','保留原设备码\n到期前可继续','取消','继续查询')
      timer=schedule(expired,Math.max(1,deadline-now()))
    }
    timer=schedule(()=>fail(0),Math.max(1,Math.min(12000,deadline-now())))
    try{post(op,data,r=>{
      if(n!==serial||expired())return
      stop()
      if(!r||typeof r!=='object')return home('请重新关联')
      done(r)
    },fail)}catch(e){fail(0)}
  }
  function start(){
    originTime=now();deadline=originTime+300000
    display('starting','首次设置','正在获取设备码','取消')
    send('start',{start:true},r=>{
      if(!digits(r.code)||typeof r.device!=='string'||!/^[0-9a-f]{64}$/.test(r.device)||r.ttl!==300000)return home('设备码无效')
      code=r.code;device=r.device;wait('waiting')
    })
  }
  function wait(state){
    if(expired())return
    const sec=Math.ceil((deadline-now())/1000)
    if(state==='waiting')display(state,'设备码 · 还剩 '+sec+' 秒',group(code)+'\n在配置网页输入','取消','刷新')
    if(state==='compare')display(state,'核对两边的数字',group(match)+'\n相同才继续','取消','一致')
    if(state==='approved')display(state,'已核对 · 还剩 '+sec+' 秒','请在网页填写\n个人服务地址','取消','刷新')
    const n=serial
    timer=schedule(()=>{
      if(n!==serial||expired())return
      if(!hidden&&state!=='compare')poll()
    },state==='compare'||hidden?Math.max(1,deadline-now()):Math.max(1,Math.min(4000,deadline-now())))
  }
  function poll(){
    if(expired()||hidden||!device||mode==='query')return
    mode='query'
    send('poll',{token:device},r=>{
      if(r.phase==='waiting'&&!match)return wait('waiting')
      if(r.phase==='compare'&&digits(r.match)&&(!match||r.match===match)){
        match=r.match;return wait('compare')
      }
      if(r.phase==='approved'&&match)return wait('approved')
      if(r.phase==='receive'&&valid(r)&&match&&match===r.match){
        device='';offer={slot:r.slot,url:r.url}
        display('offer','核对部署末八位',tail(r.url)+'\n与本人网址核对','取消','保存')
        timer=schedule(expired,Math.max(1,deadline-now()))
        return
      }
      home('请重新关联')
    })
  }
  function act(a){
    if(closed||hidden||expired())return true
    if(mode==='dual'){
      if(a==='left'){typeSite();return true}
      if(a==='right'){post.useRelay();start();return true}
      return false
    }
    if(mode==='site'){
      if(a==='mode'||a==='back'){groupKeys='';home();return true}
      if(a==='erase'){if(groupKeys)groupKeys='';else label=label.slice(0,-1);typeSite()}
      if(a==='done'&&!groupKeys)checkSite()
      return true
    }
    if(mode==='siteCheck'&&(a==='left'||a==='back')){typeSite();return true}
    if(mode==='writing'||mode==='loading')return true
    if(a==='left'||a==='back'){
      if(deadline){home('已取消');return true}
      if(mode==='reset'){manage=true;load();return true}
      if(mode==='known'){
        if(a==='back'){open();return true}
        display('reset','清除本机配置？','先锁定旧配对\n线上服务仍保留','取消','确认清除');return true
      }
      return false
    }
    if(a!=='right'||now()<allowAt)return true
    if(mode==='new'&&temporary)typeSite()
    else if(mode==='new'||mode==='siteCheck')start()
    else if(mode==='waiting'||mode==='approved'||mode==='paused')poll()
    else if(mode==='compare'){
      display('agree','正在核对','请稍候','取消')
      send('agree',{token:device,match:match},r=>{
        if(r.phase==='approved')wait('approved')
        else home('请重新关联')
      })
    }else if(mode==='offer')write(offer)
    else if(mode==='known')open()
    else if(mode==='retry')load()
    else if(mode==='corrupt')display('reset','清除本机配置？','请先锁定旧配对','取消','确认清除')
    else if(mode==='reset')write(null)
    return true
  }
  load()
  return {act:act,key:siteKey,hide:()=>{
    hidden=true
    render({title:'腕上DOT',line:'已暂停',body:'',typing:false,card:true,options:[],keys:[],left:'',right:''})
  },refresh:()=>{
    if(!hidden||closed)return
    hidden=false
    if(deferred)return open()
    if(expired())return
    if(view)render(view)
    if(mode==='waiting'||mode==='approved')poll()
    if(mode==='compare'||mode==='offer')allowAt=now()+650
  },close:()=>{closed=true;reset(true);view=null;saved=null}}
}
