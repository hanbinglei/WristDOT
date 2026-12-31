// 仅通过已固定的目标服务操作。预览器与演示包传入独立的离线适配器。
export default function createClient(render,request,origin,now,schedule,clear,session,manage){
  const demo=!origin,google=!demo&&!!request.google
  // 短暂隐藏时仅在当前页面内存中保留输入与阅读位置，销毁页面时清除。
  const holdMs=300000
  let monitor=null,hidden=false,lastSent=null,resumeRequest=null,saveInterruptedAt=0
  let connecting=false,connectionId=0,connectionTimer=null,afterConnect=null
  let pausedUntil=0,cardView=null,wakeUntil=0
  let bookmark=null,returnKeys=null,checkingDraft=false
  let trust='',trustReady=0
  let ticket=null,shortPin=false,nextPinAt=0
  // 从本地提交时刻计算首次查询的等待时间。
  const firstDelay=25000
  let recentSends=[]
  let lettersAllowed=false,deadline=0,serverExpires=0,expiryTimer=null
  function disarm(){
    if(expiryTimer!==null)clear(expiryTimer)
    expiryTimer=null
  }
  function armExpiry(){
    disarm()
    if(!google||!bearer)return
    const remaining=expires-now()
    if(remaining<=0)return home()
    // 30 天超出常见计时器的有符号 32 位上限，按绝对截止时间分段检查。
    expiryTimer=schedule(armExpiry,Math.min(remaining,86400000))
  }
  let pairOnly=false,pending='',verified=false,repeatRead=null,interrupted=false
  let reminder='',original='',parentVersion='',changedId=''
  let bearer='',expires=0,serial=0,timer=null,page='',pin='',draft='',parent='',job=null
  let position=0,total=0,part=0,parts=[],items=[],actions=[],keyboard=null
  const labels={draft:'待确认',pending:'已接收',sent:'等待回复',answered:'DOT 回信',manual:'请核对邮箱',unknown:'发送待核对',failed:'发送失败',cancelled:'已取消'}
  /*IME*/
  let drag=null,blockUntil=0,ribbonCount=0,expanded=false
  function stop(){resumeRequest=null;serial++;if(timer!==null)clear(timer);timer=null}
  function view(name,title,line,body,options,left,right){
    if(google&&bearer&&now()>=expires)return home()
    stop();keyboard=null;page=name;repeatRead=null;afterConnect=null
    if(name!=='watch')monitor=null
    items=options||[]
    actions=[left,right]
    const waitCard=name==='detail'&&canWatch()
    const turn=(name==='letter'||name==='detail')&&(right==='下一页'||right==='下一段')
    const article=turn||name==='letter'||name==='detail'&&job&&job.state==='answered'&&(parts.length>1||body.length>12)
    const segment=turn&&job.segments>1?(job.segment+1)+'/'+job.segments+'段 ':''
    cardView={recent:bookmark&&bookmark.version?'继续读':bookmark||lastSent?'查回信':'看进度',waitCard:waitCard,title:title,line:line,body:body,options:items,left:left,right:right,menu:!!items.length,
      turn:turn,lastArticle:!!article&&!turn,pageCount:turn?segment+(part+1)+'/'+parts.length+'页 ›':'',
      optionStyle:name==='start'&&google&&ticket?'getPin':'option',rightStyle:name==='start'&&google?'fallback':'right',
      primary:name==='home',progressStyle:lettersAllowed?'shortcut':'mailDoor',lettersEntry:name==='home'&&lettersAllowed,otherMenu:!!items.length&&name!=='home',article:!!article,card:!items.length&&!waitCard&&!article,typing:false,keys:[],badge:demo?'离线演示':'个人 DOT'}
    if(!hidden)render(cardView)
  }
  function logout(){
    const old=trust||bearer
    forget()
    if(!google||!old)return home()
    view('wait','正在退出','正在清除当前手环','正在撤销服务端会话',[],'','')
    const tag=serial
    const fail=()=>{if(tag===serial)view('error','退出未确认','重开可能仍可用','请在私人项目中\n运行锁定操作',[],'首页','')}
    timer=schedule(fail,18000)
    try{request({url:origin+'/wrist/logout',header:{Authorization:'Bearer '+old},method:'POST',data:'{"logout":true}',
      success:r=>{if(tag===serial){if(r.code===401||r.code===200&&r.data&&r.data.locked)home();else fail()}},fail:fail})}catch(e){fail()}
  }
  function forget(){disconnect();disarm();trust='';lastSent=null;recentSends=[];lettersAllowed=false;serverExpires=0;ticket=null;shortPin=false;bookmark=null;returnKeys=null;pending='';verified=false;pairOnly=false;bearer='';expires=0;if(session)session.drop()}
  function home(){
    pausedUntil=0;returnKeys=null;checkingDraft=false
    draft='';parent='';parentVersion='';changedId='';job=null;position=0;pin='';reminder='';original='';parts=[]
    if(!bearer||now()>=expires){
      if(google&&trust)return renewTrusted()
      if(bearer)forget()
      if(google){
        if(ticket&&ticket.expires<=now())forget()
        return view('start','腕上DOT',ticket?(ticket.permanent?'永久信任 · 邮箱验证':'配对码在 Gmail 中'):registeredDevice()?'已登记 · 待配对':'尚未配对','',ticket?['继续输入 4 位码']:['获取配对码','信任设置'],ticket?'再取码':manage?'服务':'','电脑配对码')
      }
      return view('start','腕上DOT',demo?'离线演示':'尚未配对',demo?'用示例消息\n体验收发流程':'在电脑上获取\n一次性配对码',[], '',demo?'进入演示':'输入配对码')
    }
    if(pairOnly)return view('paired','配对成功','连接测试','重开应用可检查\n配对是否保留',[],'退出','验证连接')
    if(google&&pending)return recovery()
    const line=demo?'离线演示':verified||!google?'已配对':connecting?'连接中 · 可以输入':'离线 · 可以输入'
    view('home','腕上DOT',line,'',['问 DOT','看进度'],google?'设置':'退出','收件箱')
  }
  function settings(){
    const options=['稍后提醒']
    if(manage)options.push('个人服务')
    options.push('退出配对')
    view('settings','设置',verified?(trust?'永久信任':'已配对'):connecting?'正在连接':'连接中断','',options,'首页',verified?'':'重新连接')
  }
  function logoutCheck(){
    view('logoutCheck','退出配对吗','退出后需重新配对',trust?'将撤销永久信任\n保留服务地址':'用系统返回关闭\n可保留配对',[],'取消','确认退出')
  }
  function expired(){if(!bearer||now()>=expires){home();return true}return false}
  function trouble(reason){
    view('error','连接提示',demo?'离线演示':bearer?'可查看记录':'可重新配对',reason,[],'首页',bearer?'查记录':'重新配对')
  }
  // 先核验 Google 回信，再允许更新待核对编号、显示正文或开启续回。
  function validAnswer(r,query){
    function index(v){return typeof v==='number'&&v>=0&&v%1===0}
    if(typeof r.id!=='string'||!/^[0-9a-f]{24}$/.test(r.id)||typeof r.text!=='string'||!r.text||
       typeof r.version!=='string'||!/^[a-zA-Z0-9_-]{24}$/.test(r.version)||
       typeof r.reply!=='string'||!r.reply||typeof r.canReply!=='boolean'||
       !index(r.number)||!index(r.count)||!r.number||r.number>r.count||r.count>64||
       !index(r.segment)||!index(r.segments)||r.segment>=r.segments)return false
    if(query&&r.id!==query.id)return false
    if(query&&query.version){
      if(r.version!==query.version||r.number!==query.number||r.segment!==query.segment)return false
    }else if(r.number!==r.count||r.segment!==0)return false
    return !r.canReply||r.number===r.count&&r.segment+1===r.segments
  }
  function call(path,body,done,until){
    const wrist=path==='requestPin'||path==='claimPin'
    if(!wrist&&path!=='pair'&&expired())return
    if(google&&!verified&&!wrist&&path!=='pair'){
      // 输入可以先走。只有读请求或本人点过的草稿核对才可等连接恢复后继续。
      if(['list','status','letters','draft'].indexOf(path)<0)return home()
      view('connect','正在连接','核对配对状态',path==='draft'?'已保留草稿':'正在恢复连接',[],'返回','')
      checkingDraft=path==='draft'
      afterConnect=()=>call(path,body,done,until)
      return resume()
    }
    if(wrist)view('wait',path==='requestPin'?'正在取码':'正在配对','Gmail',path==='requestPin'?'配对码将发到邮箱':'正在验证配对码',[],'返回','')
    else if(until)view('watch','等回信','#'+body.id.slice(-4)+' · 正在查询','本页自动刷新\n最长 3 分钟',[],'停止','')
    else if(path==='draft')view('wait','核对草稿','尚未发信',draft,[],'修改','')
    else view('wait',path==='confirm'?'正在提交':'正在查询','腕上DOT',path==='confirm'?'返回后可查进度':'返回结束等待',[],'返回','')
    checkingDraft=path==='draft'
    if(!until&&!pending&&['list','status','letters'].indexOf(path)>=0)repeatRead=()=>call(path,body,done)
    const tag=serial
    function fail(error){
      if(tag!==serial)return
      const code=typeof error==='string'&&/^(N0[12]|R0[1-7]|M0[1-6]|T18|[HG][1-5][0-9]{2})$/.test(error)?error:'N01'
      const reasons={N01:'未收到网络响应',N02:'网络响应异常',T18:'等待超过18秒',R01:'响应不是文本',
        R02:'未找到返回数据',R03:'返回数据不完整',R04:'数据解码失败',R05:'操作与回执不符',
        R06:'手环处理失败',R07:'回信资料不完整',M01:'邮箱身份核对失败',M02:'邮件线程查询失败',M03:'原问题读取失败',
        M04:'原问题解码失败',M05:'回信读取失败',M06:'回信解码失败',G429:'服务忙，稍后查',G503:'服务处理失败',G403:'服务配置未就绪',G404:'未查到该编号'}
      const explanation=reasons[code]||(code.charAt(0)==='H'?'网络入口异常':'请求未完成')
      if(path==='letters'){
        if(code==='G403'||code==='R05')lettersAllowed=false
        const msg=code==='G403'?'未启用来信权限':code==='G412'?'来信列表已变化':code==='R05'?'请核对服务版本':explanation
        return view('mailNotice','DOT 来信',code+' · 只读',msg,[],'首页',lettersAllowed?'刷新最新':'')
      }
      if(wrist&&code==='G429'){
        // 服务只返回同一个状态码，不能从中推断剩余额度或准确的解除时间。
        const canEnter=ticket&&ticket.expires>now()
        const message=path==='claimPin'?'服务正忙\n稍后再输入原码':canEnter?'服务忙或已限额\n可用未过期的码':'取码频繁或服务忙\n每小时最多 6 次\n24 小时最多 20 次'
        return view('pinBusy','配对提示','G429 · 稍后再试',message,[],'首页',canEnter?'继续输入':'')
      }
      if(wrist)return view('error','配对提示',code+' · '+explanation,path==='requestPin'?'取码结果未确认\n1 分钟后再试':'配对结果未确认\n请稍后再试',[],'首页','')
      if(until)return stopWatching(now()>=until?'等待已结束':'查询中断',code+' '+explanation)
      if(google&&pending)return recovery(code+' 待核对')
      if(path==='draft')return view('draftError','草稿已保留',code+' · 未发信',draft,[],'修改','重新检查')
      if(google&&(path==='status'||path==='list')){
        // 单条邮件损坏或被删除时，仍可手动查看更早的消息。服务最多接收 0–99。
        const skip=path==='list'&&body.offset<99&&['M02','M03','M04','G404'].indexOf(code)>=0
        if(skip)position=body.offset
        view(skip?'skipError':'readError','查询未完成',(path==='list'?'收件箱':'查回信')+' · '+code,
          explanation+(skip?'\n可跳过第 '+(position+1)+' 条':'\n点「重新查询」继续'),[],skip?'下一条':'首页','重新查询')
        repeatRead=()=>call(path,body,done)
        return
      }
      trouble(path==='confirm'?'发送结果待核对\n请先查记录':explanation+'\n'+code)
    }
    // 仅续接已经发出的查询或提交回执。只在前台处理响应，沿用原超时，绝不重发。
    const timeout=until?Math.min(18000,Math.max(1,until-now())):18000
    const end=now()+timeout
    let deliver=null
    if(repeatRead||until||google&&path==='confirm')resumeRequest=()=>{
      if(deliver)return deliver()
      if(now()>=end)return fail('T18')
      render(cardView)
      timer=schedule(()=>fail('T18'),end-now())
    }
    function receive(fn){
      if(tag!==serial)return
      if(hidden&&resumeRequest){
        if(!deliver)deliver=now()>=end?()=>fail('T18'):fn
        return
      }
      fn()
    }
    timer=schedule(()=>fail('T18'),timeout)
    const header={'Content-Type':'application/json'}
    if(bearer)header.Authorization='Bearer '+bearer
    try{
      request({url:origin+'/wrist/'+path,header:header,method:'POST',responseType:'text',data:JSON.stringify(body),
        fail:e=>receive(()=>fail(e)),success:r=>receive(()=>{
          if(wrist&&r.code!==200){
            if(r.code===412){
              if(session&&session.clearDevice)session.clearDevice()
              forget()
              return view('error','需要登记设备','取码权限未确认','在私人项目运行\n电脑配对\n或开启首次登记',[],'首页','')
            }
            if(body.permanent&&(r.code===400||r.code===403))return view('error','永久信任','服务未启用或已锁定','请核对服务版本\n和私人项目设置',[],'首页','')
            if(path==='claimPin'&&r.code===401)return view('retryPin','配对码有误','累计错 3 次暂停','输入本次取码\n邮件中的数字',[],'首页','重新输入')
            if(r.code===403||r.code===409){
              forget()
              return view('error','配对提示',r.code===403?'腕上取码已暂停':'本次申请已失效',r.code===403?'请在私人项目中\n运行电脑配对':'请回首页重新取码',[],'首页','')
            }
            return fail('G'+r.code)
          }
          if(r.code===401){forget();pin='';return trouble('配对已失效\n请重新获取配对码')}
          if(until&&now()>=until)return stopWatching('等待已结束')
          if(!wrist&&path!=='pair'&&expired())return
          if(google&&r.code===412&&(path==='status'||(path==='draft'||path==='confirm')&&body.parent)){
            changedId=path==='status'?body.id:body.parent
            if(bookmark&&bookmark.id===changedId)bookmark=null
            if(path==='confirm'&&pending){pending='';savePending()}
            return view('changed','回信有变化','请重新核对',path==='status'?'已有更新的回信':'草稿未发送\n先查看最新回信',[],'首页','查看最新')
          }
          if(google&&pending&&r.code===404)return recovery('暂未查到该编号')
          if(google&&pending&&r.code===409)return recovery('确认已失效')
          if(r.code===409)return trouble('确认已失效\n请先查记录')
          if(google&&r.code===503&&(path==='list'||path==='status')&&r.data&&
             typeof r.data.stage==='string'&&/^M0[1-6]$/.test(r.data.stage))return fail(r.data.stage)
          if(r.code!==200)return fail('G'+r.code)
          try{
            const data=typeof r.data==='string'?JSON.parse(r.data):r.data
            if(google&&(path==='status'||path==='list'||path==='confirm')){
              const item=path==='list'?data.job:data
              if(item&&item.state==='answered'&&!validAnswer(item,path==='list'?null:body))return fail('R07')
            }
            done(data)
          }catch(e){fail('R06')}
        })})
    }catch(e){fail()}
  }
  // 联网独立于页面计时器。切到键盘不取消校验，离开应用或注销则忽略旧响应。
  function disconnect(){
    connectionId++;connecting=false;afterConnect=null
    if(connectionTimer!==null)clear(connectionTimer)
    connectionTimer=null
  }
  function resume(){
    if(connecting||hidden||expired())return
    verified=false;connecting=true
    const n=++connectionId
    if(page==='restore'||page==='home')home()
    if(page==='settings')settings()
    function finish(response){
      if(n!==connectionId)return
      const next=afterConnect
      disconnect()
      if(expired())return
      if(response&&response.code===401){
        forget();return home()
      }
      if(!response||response.code!==200||!response.data){
        if(page==='connect'){
          if(checkingDraft)return view('draftError','草稿已保留','连接中断 · 未发信',draft,[],'修改','重新检查')
          if(pending)return recovery('连接中断')
          view('readError','连接中断','检查手机连接','恢复后继续查询',[],'首页','重新查询')
          repeatRead=next
        }else if(page==='home')home()
        else if(page==='settings')settings()
        return
      }
      const r=response.data
      if(r.expires!==(serverExpires||expires)||['PAIR_ONLY','LIVE'].indexOf(r.mode)<0){forget();return trouble('配对状态不一致')}
      pairOnly=r.mode==='PAIR_ONLY'
      lettersAllowed=!pairOnly&&r.letters===true
      verified=true
      if(pairOnly)return home()
      if(next)return next()
      if(page==='settings')settings()
      else if(page==='home'||page==='paired')home()
    }
    connectionTimer=schedule(()=>finish(null),18000)
    try{request({url:origin+'/wrist/resume',header:{Authorization:'Bearer '+bearer,'Content-Type':'application/json'},
      method:'POST',responseType:'text',data:'{"resume":true}',success:finish,fail:()=>finish(null)})}
    catch(e){finish(null)}
  }
  // 仅在重开或短会话到期时使用设备凭证，正常读写只带短期令牌。
  function renewTrusted(){
    disconnect();disarm();bearer='';expires=0;serverExpires=0;verified=false;lettersAllowed=false
    if(hidden)return view('trustRetry','永久信任','等待恢复','亮屏后继续',[],'退出','重试')
    view('trustRenew','永久信任','正在核验设备','请保持手机联网',[],'','')
    const n=serial,start=now()
    function fail(){
      if(n===serial)view('trustRetry','永久信任','连接未确认','请检查手机网络\n凭证已保留',[],'退出','重试')
    }
    timer=schedule(fail,18000)
    try{request({url:origin+'/wrist/resume',header:{Authorization:'Bearer '+trust,'Content-Type':'application/json'},
      method:'POST',responseType:'text',data:'{"trust":true}',fail:fail,success:r=>{
        if(n!==serial)return
        if(r&&r.code===401){forget();return home()}
        const d=r&&r.data
        if(!r||r.code!==200||!d||d.mode!=='LIVE'||d.target!=='DOT'||typeof d.token!=='string'||d.token===trust||
          !/^[a-f0-9]{64}$/.test(d.token)||typeof d.expires!=='number'||!(d.expires>now()&&d.expires<=start+86460000))return fail()
        bearer=d.token;expires=Math.min(d.expires,start+86400000);serverExpires=d.expires>expires?d.expires:0
        pairOnly=false;verified=true;lettersAllowed=d.letters===true;armExpiry();home()
      }})}catch(e){fail()}
  }
  function trustNotice(){
    trustReady=now()+800
    view('trustNotice','信任设置','请先了解风险','持有手环的人\n可一直读信和提问\n遗失请立即锁定',[],'取消','我已了解')
  }
  function trustChoice(){
    trustReady=now()+800
    view('trustChoice','选择期限','仅限本人手环','永久信任不设期限\n退出配对可撤销\n选定后发邮箱码',[],'原期限','永久信任')
  }
  function wristKeys(){
    if(ticket&&ticket.expires>now()){shortPin=true;return openKeys(true)}
    forget()
    view('error','申请已过期','配对码有效 3 分钟','请回首页重新取码',[],'首页','')
  }
  // 已确认的申请才推算一分钟间隔。倒计时只更新界面，归零后仍由本人手动取码。
  function pinWait(){
    const remaining=nextPinAt-now()
    if(remaining<=0||remaining>60000)return home()
    const canEnter=ticket&&ticket.expires>now()
    view('pinWait','稍后取码','还需 '+Math.ceil(remaining/1000)+' 秒',canEnter?'原配对码仍有效':'距上次取码\n需满 1 分钟',[],'首页',canEnter?'继续输入':'')
    const tag=serial
    timer=schedule(()=>{if(tag===serial)pinWait()},Math.min(remaining,1000))
  }
  function registeredDevice(){return google&&session&&session.device?session.device():''}
  function requestPin(again,permanent){
    if(ticket&&!again)return wristKeys()
    if(ticket&&ticket.expires<=now())return home()
    if(nextPinAt>now()&&nextPinAt-now()<=60000)return pinWait()
    const requestBody=ticket?{confirmed:true,ticket:ticket.ticket}:{confirmed:true}
    permanent=ticket?ticket.permanent===true:permanent===true
    if(registeredDevice())requestBody.device=registeredDevice()
    if(permanent)requestBody.permanent=true
    call('requestPin',requestBody,r=>{
      if((r.permanent===true)!==permanent)return trouble('请核对服务版本')
      if(typeof r.ticket!=='string'||!/^[0-9a-f]{64}$/.test(r.ticket)||typeof r.expires!=='number'||!(r.expires>now()))return trouble('申请未确认')
      ticket={ticket:r.ticket,expires:Math.min(r.expires,now()+180000),target:'DOT'}
      if(permanent)ticket.permanent=true
      nextPinAt=ticket.expires-120000
      if(session)session.save(ticket)
      wristKeys()
    })
  }
  function pair(){
    if(shortPin&&(!ticket||ticket.expires<=now()))return wristKeys()
    const permanent=shortPin&&ticket.permanent===true
    const body=shortPin?{ticket:ticket.ticket,pin:pin}:{pin:pin}
    if(shortPin&&registeredDevice())body.device=registeredDevice()
    if(permanent)body.permanent=true
    pin=''
    const started=now()
    call(shortPin?'claimPin':'pair',body,r=>{
      if(r.device!==undefined&&(typeof r.device!=='string'||!/^[a-f0-9]{64}$/.test(r.device)||r.device===r.token||r.device===r.trust))return trouble('登记信息无效')
      if(!r.token||r.target!=='DOT'||!(r.expires>now()))return trouble('配对未完成')
      if(google&&(!/^[a-f0-9]{64}$/.test(r.token)||['PAIR_ONLY','LIVE'].indexOf(r.mode)<0))return trouble('配对信息无效')
      pairOnly=r.mode==='PAIR_ONLY'
      lettersAllowed=google&&r.mode==='LIVE'&&r.letters===true
      // 兼容原 24 小时服务。长期会话只接受明确列出的固定选项。
      const hours=r.hours===undefined?(r.day===true?24:0.5):r.hours
      if(google&&[0.5,24,168,720].indexOf(hours)<0)return trouble('配对时长无效')
      const lifetime=r.mode==='LIVE'?hours*3600000:1800000
      if(google&&(typeof r.expires!=='number'||r.expires>started+lifetime+60000))return trouble('请核对手环时间')
      if(permanent){
        if(!google||!session||r.mode!=='LIVE'||hours!==24||typeof r.trust!=='string'||!/^[a-f0-9]{64}$/.test(r.trust)||r.token===r.trust)return trouble('信任未确认')
        trust=r.trust
      }else if(r.trust!==undefined)return trouble('信任状态不符')
      ticket=null;shortPin=false;bearer=r.token;expires=google?Math.min(r.expires,started+lifetime):r.expires;verified=true;pin=''
      serverExpires=expires<r.expires?r.expires:0
      armExpiry()
      if(google&&session){
        view('saving','保存配对','本机配对','正在保存到手环',[],'','')
        const check=serial
        return savePending(ok=>{
          if(check!==serial)return
          if(!ok){forget();return trouble('配对保存失败\n请在电脑端锁定')}
          home()
        },r.device)
      }
      if(session)session.save(r)
      home()
    })
  }
  function compose(){
    draft='';reminder='';openKeys(false)
  }
  function review(text){
    draft=text
    view('review',parent?'回复 DOT':'发给 DOT',demo?'离线演示':parent?'接续回信 #'+parent.slice(-4):'新对话',draft,[],reminder?'改内容':'修改','检查草稿')
  }
  function prepare(){
    const payload={text:draft,parent:parent}
    if(google&&parent&&parentVersion)payload.version=parentVersion
    deadline=now()+90000
    call('draft',payload,r=>{
      if(r.state!=='draft'||!r.id||google&&!/^[a-f0-9]{24}$/.test(r.id)||r.text!==draft||r.parent!==parent)return trouble('内容不一致\n已停止')
      job=r
      const showConfirm=()=>view('confirm',parent?'回复 DOT':'发给 DOT',demo?'离线演示':parent?'接续回信 #'+parent.slice(-4):'收件人 · 个人 DOT',draft,[],'修改',demo?'模拟发送':'确认发送')
      if(demo)return showConfirm()
      // 不让上一屏的连点落到相同位置的发送键。
      view('confirm','核对内容',demo?'离线演示':'收件人 · 个人 DOT',draft,[],'修改','')
      const check=serial
      timer=schedule(()=>{if(check===serial)showConfirm()},750)
    })
  }
  function savePending(done,device){
    const record=trust?{target:'DOT',trust:trust}:{target:'DOT',expires:expires,token:bearer}
    if(device)record.device=device
    if(!trust&&serverExpires)record.serverExpires=serverExpires
    if(pending)record.pending=pending
    else if(lastSent)record.recent=lastSent.id
    session.save(record,done)
  }
  function recovery(reason){
    view('recovery','发送待核对','#'+pending.slice(-4)+' · '+(reason||'待查询'),'按原编号查询\n这条消息的状态',[],'核对邮箱','查原编号')
  }
  function resolvePending(r,submittedAt){
    if(!r||r.id!==pending)return recovery('编号不符')
    if(r.state==='manual'||r.state==='unknown')return recovery('请核对邮箱')
    if(['sent','answered'].indexOf(r.state)<0||typeof r.text!=='string'||
      r.state==='answered'&&typeof r.reply!=='string')return recovery('状态未确认')
    lastSent={id:r.id,position:0}
    pending='';savePending()
    position=0;total=r.total||1
    if(submittedAt!==undefined&&r.state==='sent'){
      job=r
      if(now()>=submittedAt+180000)return stopWatching('等待已结束')
      return watch(submittedAt+180000,0,submittedAt+firstDelay)
    }
    show(r)
  }
  function staleDraft(){
    if(now()<deadline)return false
    job=null
    view('draftError','草稿已过期','未发送 · 请重新检查',draft,[],'修改','重新检查')
    return true
  }
  function submit(){
    if(expired())return
    const id=job.id
    function send(){
      const sent=now()
      if(google){
        recentSends=recentSends.filter(x=>x.at<=sent&&sent-x.at<firstDelay&&x.id!==id)
        recentSends.push({id:id,at:sent})
      }
      call('confirm',{id:id,text:draft,parent:parent,confirmed:true},r=>{
        if(r.id!==id||r.text!==draft)return google?recovery('请核对记录'):trouble('请核对记录')
        if(google)return resolvePending(r,sent)
        position=0;total=r.total||1;show(r)
      })
    }
    bookmark=null
    if(!google)return send()
    if(pending)return recovery()
    if(!session||!verified||pairOnly)return trouble('配对状态不正确')
    if(staleDraft())return
    pending=id;interrupted=false
    view('saving','准备发送','腕上DOT','正在保存消息编号',[],'','')
    const tag=serial
    savePending(ok=>{
      if(tag!==serial)return
      if(expired())return
      if(interrupted||!ok){
        // 编号写入完成前离开，尚未调用 confirm。退回核对，保留本人输入。
        pending='';savePending();job=null
        const left=saveInterruptedAt+holdMs-now()
        if(interrupted&&(left<=0||left>holdMs))return home()
        view('draftError','未发送',interrupted?'提交前已离开':'编号保存失败',draft,[],'修改','重新检查')
        if(hidden)pausePage(left)
        return
      }
      if(staleDraft()){pending='';savePending();return}
      send()
    })
  }
  function status(r){
    call('status',{id:r.id},x=>x.id===r.id?show(x):trouble('回信编号不符'))
  }
  function recent(){
    const mark=bookmark||lastSent
    if(!mark)return list(0)
    position=mark.position
    if(!mark.version)return status(mark)
    const target={id:mark.id,version:mark.version,number:mark.number,segment:mark.segment}
    call('status',target,r=>{
      if(r.id!==mark.id)return trouble('回信编号不符')
      if(r.state==='manual'||r.state==='unknown'){bookmark=null;return show(r)}
      if(r.state!=='answered'||r.version!==mark.version||r.number!==mark.number||
         r.segment!==mark.segment||r.count!==mark.count||!r.reply)return trouble('回信分段不符')
      show(r,false,mark.part)
    })
  }
  function readPart(number,segment,fromEnd){
    const id=job.id,version=job.version
    if(!version||number<1||number>job.count||segment<0)return
    call('status',{id:id,version:version,number:number,segment:segment},r=>{
      if(r.id!==id)return trouble('回信编号不符')
      if(r.state==='manual'||r.state==='unknown')return show(r)
      if(r.state!=='answered'||r.version!==version||r.number!==number||r.segment!==segment||
        r.count!==job.count||r.segments<=segment||!r.reply)return trouble('回信分段不符')
      show(r,fromEnd)
    })
  }
  function canWatch(){
    return google&&verified&&!pairOnly&&!pending&&job&&job.state==='sent'
  }
  function stopWatching(title,reason){
    if(expired())return
    view('stopped',title,'消息 #'+job.id.slice(-4),reason||'等待 DOT 回信\n稍后刷新',[],'首页','刷新')
  }
  function startWatch(){
    if(expired()||!canWatch())return
    const start=now()
    let first=start
    for(const item of recentSends){
      if(item.id===job.id&&item.at<=start)first=Math.max(start,item.at+firstDelay)
    }
    watch(start+180000,0,first)
  }
  function watch(until,tries,first,resumeAt){
    if(hidden||expired()||!canWatch())return
    const id=job.id
    monitor={id:id,until:until,tries:tries,first:first,due:first}
    // 后续时点相对首查计算。旧消息和重开后的消息可立即查。
    const offsets=[0,6,12,20,30,42,56,72,90,110,130,150,172]
    const check=()=>{
      if(hidden||expired())return
      if(now()>=until||tries>=offsets.length)return stopWatching('等待已结束')
      call('status',{id:id},r=>{
        if(r.id!==id)return trouble('回信编号不符')
        if(r.state!=='sent')return show(r)
        watch(until,tries+1,first)
      },until)
    }
    const time=now()
    if(resumeAt?time>=resumeAt:!tries&&first<=time)return check()
    let next=tries
    while(next<offsets.length&&first+offsets[next]*1000<=time)next++
    const due=resumeAt?resumeAt:!tries?first:next<offsets.length?Math.min(until,Math.max(first+offsets[next]*1000,time+3000)):until
    monitor.due=due
    const ms=Math.min(due,expires)-time
    if(ms<=0)return stopWatching('等待已结束')
    const waiting='约 '+Math.ceil(ms/1000)+(due>=until||due>=expires?' 秒后结束':' 秒后再查')
    if(!tries&&due<expires){
      view('watch','等回信','#'+id.slice(-4)+' · 等待首查','发出约 '+(firstDelay/1000)+' 秒后\n自动查回信',[],'停止','立即刷新')
    }else{
      view('watch','等回信','#'+id.slice(-4)+' · 已查 '+tries+' 次',waiting+'\n离开本页即停止',[],'停止','立即刷新')
    }
    const tag=serial
    timer=schedule(()=>{if(serial===tag)check()},ms)
  }
  function refresh(){
    const wasHidden=hidden
    hidden=false
    if(trust&&!bearer&&wasHidden&&page==='trustRetry')return renewTrusted()
    if(bearer&&now()>=expires)return home()
    if(!pausedUntil){
      if(wasHidden&&cardView)render(cardView)
      if(wasHidden&&google&&bearer&&!verified)return resume()
      return
    }
    const left=pausedUntil-now()
    pausedUntil=0
    if(left>0&&left<=holdMs)wakeUntil=now()+250
    if(resumeRequest&&left>0&&left<=holdMs){
      if(timer!==null)clear(timer)
      return resumeRequest()
    }
    stop()
    if(left<=0||left>holdMs){home();if(google&&bearer&&!verified)resume();return}
    if(page==='pin')return shortPin?wristKeys():openKeys(true)
    if(page==='connect'&&repeatRead)return repeatRead()
    if(google&&bearer&&!verified&&page!=='connect')resume()
    if(page==='keys')return keyboard.show()
    if(page==='confirm'||(page==='wait'||page==='connect')&&checkingDraft){
      checkingDraft=false;job=null
      return review(draft)
    }
    if(page==='watch'&&monitor&&canWatch()&&monitor.id===job.id){
      const m=monitor
      if(now()>=m.until)return stopWatching('等待已结束')
      // 熄屏期间不补发错过的轮询。亮屏时最多查一次，之后沿用原截止时间。
      return watch(m.until,m.tries,m.first,m.due)
    }
    if(cardView)return render(cardView)
    home()
  }
  function hide(){
    if(hidden)return
    hidden=true
    if(page==='connect'&&!checkingDraft&&!pending)repeatRead=afterConnect
    disconnect()
    if(page==='restore')return
    // 暂停未完成的拖动。已经滑动过的手指还可能产生尾随点击，保护期由下一次触摸解除。
    drag=null;wakeUntil=0
    if(page==='saving'){
      if(pending){
        if(!interrupted)saveInterruptedAt=now()
        interrupted=true
      }
      return
    }
    const safe=['keys','review','draftError','discard','restoreDraft','remind','confirm','inbox','empty','end',
      'detail','letter','letterMenu','options','related','question','watch','stopped','readError','skipError','mailNotice','changed']
    if(page==='pin'||resumeRequest||bearer&&!pending&&
       (safe.indexOf(page)>=0||(page==='connect'||page==='wait')&&(checkingDraft||repeatRead))){
      if(bearer&&now()>=expires)return home()
      return pausePage(holdMs)
    }
    if(google&&page!=='start'&&page!=='home'&&page!=='paired')home()
    cover()
  }
  function pausePage(ms){
    // 暂停在途请求的超时回调，取消其余页面操作。正文和键码只留在内存中。
    if(resumeRequest){if(timer!==null)clear(timer)}else stop()
    pin=''
    pausedUntil=now()+ms
    const tag=serial
    timer=schedule(()=>{if(tag===serial&&pausedUntil)home()},ms)
    cover()
  }
  function cover(){
    render({title:'腕上DOT',line:'已暂停',body:'',typing:false,card:true,options:[],keys:[],left:'',right:''})
  }
  function inbox(){
    call('list',{offset:position},r=>{
      if(!r.job&&position>0)return view('end','收件箱','已到末尾','没有更早的消息',[],'首页','回到首条')
      if(!r.job)return view('empty','收件箱',google?'手环发起的对话':'本次电脑会话','暂无消息',[],'首页','发消息')
      total=r.total;job=r.job
      // 原服务可能只查过发件，缺少结果时不宣称仍在等待。
      let label=labels[job.state]||'待核对'
      if(google&&job.state==='sent')label=job.hasReply===true?'有回信':job.hasReply===false?'等待回复':'待查询'
      view('inbox','收件箱',(demo?'演示 · ':'')+(position+1)+'/'+total+' · '+label,job.text,[],'下一条','查看')
    })
  }
  function list(n){
    call('list',{offset:n},r=>{
      if(!r.job)return view('empty','收件箱',google?'手环发起的对话':'本次电脑会话','暂无消息',[],'首页','发消息')
      position=n;total=r.total
      if(google&&r.job.state==='sent'&&r.job.hasReply===false)return show(r.job)
      if(r.job.state==='sent'||r.job.state==='pending')return status(r.job)
      show(r.job)
    })
  }
  function show(r,fromEnd,resumePart){
    if(r.state==='answered'&&r.version&&(!/^[a-zA-Z0-9_-]{24}$/.test(r.version)||
       !(r.count>=r.number&&r.number>=1&&r.segments>r.segment&&r.segment>=0&&typeof r.reply==='string'&&r.reply)))
      return trouble('回信资料不完整')
    job=r;part=0
    const text=r.state==='answered'?r.reply:r.text
    splitText(text)
    if(typeof r.total==='number')total=r.total
    if(fromEnd)part=parts.length-1
    else if(resumePart>0&&resumePart<parts.length)part=resumePart
    detail()
  }
  function splitText(text){
    parts=[]
    // 页尾优先断在句号或词界。只调整页边界，保留原文与完整的 Unicode 码点。
    let start=0
    while(start<text.length){
      let end=start,units=0,sentence=0,boundary=0
      while(end<text.length){
        const c=text.charAt(end)
        // 英文和编号会整词换行，留出行尾空白。中日文仍为每页 32 字。
        const size=c===' '?2:/^[!-~]$/.test(c)&&!/[MWwm@%]/.test(c)?3:4
        if(units+size>128)break
        units+=size
        end+=c.charCodeAt(0)>=55296&&c.charCodeAt(0)<=56319?2:1
        if(units>=84){
          if(/[。！？!?]/.test(c)||c==='.'&&text.charAt(end)===' ')sentence=end
          if(/[ ，、；：,;:]/.test(c))boundary=end
        }
      }
      if(end<text.length){
        if(/[，。？！：；、”’）】,.?!;:]/.test(text.charAt(end)))end++
        else end=sentence||boundary||end
      }
      parts.push(text.slice(start,end));start=end
    }
    if(!parts.length)parts.push('')
  }
  // 来信只读。复用分页算法，不进入手环任务的回复、重发和书签流程。
  function readLetter(mode,segment,last){
    const ref=mode==='latest'?'':job.ref
    call('letters',{mode:mode,ref:ref,segment:segment},r=>{
      if(r.empty===true&&mode!=='part')return view('mailNotice','DOT 来信','个人邮件','暂无新邮件',[],'首页','刷新最新')
      if(typeof r.ref!=='string'||!/^[A-Za-z0-9_-]{24}$/.test(r.ref)||typeof r.time!=='string'||
        !/^\d\d\/\d\d \d\d:\d\d$/.test(r.time)||typeof r.older!=='boolean'||
        r.segment!==segment||typeof r.segments!=='number'||r.segments%1!==0||r.segments<=segment||
        typeof r.text!=='string'||!r.text||r.text.length>480||mode==='part'&&r.ref!==ref||mode==='older'&&r.ref===ref)
        return view('mailNotice','DOT 来信','只读','来信信息不完整',[],'首页','刷新最新')
      job=r;splitText(r.text);part=last?parts.length-1:0
      letter()
    })
  }
  function letter(){
    const count=job.segments>1?(job.segment+1)+'/'+job.segments+'段 ':''
    const pageNo=parts.length>1?(part+1)+'/'+parts.length+'页':''
    const more=part+1<parts.length?'下一页':job.segment+1<job.segments?'下一段':job.older?'更早一封':'首页'
    view('letter','DOT 来信',count||pageNo?job.time.slice(6)+' · '+count+pageNo:job.time,parts[part],[],'选项',more)
  }
  function letterMenu(){
    const list=[]
    if(part||job.segment)list.push(part?'上一页':'上一段')
    if(job.older)list.push('更早一封')
    list.push('刷新最新')
    view('letterMenu','来信操作',job.time+' · 日本时间','',list,'返回','首页')
  }
  function detail(){
    const state=job.state
    const waiting=state==='sent'||state==='pending'
    const answered=state==='answered'
    const segment=job.segments>1?(job.segment+1)+'/'+job.segments+'段':''
    const pages=parts.length>1?(part+1)+'/'+parts.length+'页':''
    const marker=segment&&pages?segment+' · '+pages:
      (demo&&!segment?'演示 · ':'')+'#'+job.id.slice(-4)+(segment||pages?' · '+(segment||pages):'')
    const heading=answered&&job.count>1?'回信 '+job.number+'/'+job.count:labels[state]||'待核对'
    let action='首页'
    if(part+1<parts.length)action='下一页'
    else if(waiting)action='刷新'
    else if(answered&&job.segment+1<job.segments)action='下一段'
    else if(answered&&job.number<job.count)action='下一封'
    else if(answered&&job.canReply!==false)action='回复'
    if(google){
      bookmark=null
      if(state==='sent')bookmark={id:job.id,position:position}
      if(answered&&job.version&&(parts.length>1||job.segments>1||job.count>1)){
        bookmark={id:job.id,position:position,version:job.version,number:job.number,count:job.count,segment:job.segment,part:part}
      }
    }
    view('detail',heading,marker,parts[part],[],'选项',action)
  }
  function options(){
    if(job.state==='answered'){
      const first=part?'上一页':job.segment>0?'上一段':job.number>1?'上一封':'刷新回信'
      const third=job.count>1?'同题回信':'更多操作'
      return view('options','回信操作','#'+job.id.slice(-4),'',[first,'查看原问',third],'返回','首页')
    }
    view('options','消息操作',(demo?'演示':'本次会话')+' · '+(position+1)+'/'+total,'',[canWatch()?'等回信 3 分钟':'回到第一页','上一条消息','下一条消息'],'返回','首页')
  }
  function related(){
    const choices=['刷新回信']
    if(job.count>1){
      if(job.number>1)choices.push('上一封回信')
      if(job.number<job.count)choices.push('下一封回信')
    }else choices.push('上一条消息','下一条消息')
    view('related','更多操作',job.count>1?'第 '+job.number+' / '+job.count+' 封':'#'+job.id.slice(-4),'',choices,'返回','首页')
  }
  function edit(){
    original=draft
    draft=draft.slice(reminder.length)
    openKeys(false,true)
  }
  function openKeys(pairing,editing){
    stop();cardView=null;items=[];actions=[]
    if(pairing){pin='';return pinView()}
    page='keys'
    keyboard=createKeyboard(draft,24-reminder.length,reminder?'输入提醒内容':'',drawKeys,
      value=>{draft=reminder+value;prepare()},text=>{
        if(editing){
          if(reminder+text===original)return review(original)
          returnKeys=keyboard
          return view('restoreDraft','放弃修改吗','还没有发送',reminder+text,[],'回原稿','继续改')
        }
        if(!text.trim())return home()
        returnKeys=keyboard
        view('discard','放弃输入吗','还没有发送',reminder+text,[],'放弃','继续写')
      })
    keyboard.show()
  }
  function drawKeys(v){
    ribbonCount=v.hasCandidates?v.options.length:0
    expanded=v.letters
    v.portrait=true
    render(v)
  }
  const pinKeys=['1','2','3','4','5','6','7','8','9','退格','0','完成']
  function pinView(){
    page='pin'
    render({typing:true,portrait:true,menu:false,card:false,typed:pin.replace(/./g,'•')||'配对',hint:shortPin?(ticket&&ticket.permanent?'永久信任 · 邮箱 4 位码':'邮箱 4 位码 · 3 分钟'):'请输入 8 位配对码',
      keys:pinKeys,options:[],hasText:true,numbers:true,letters:false,normal:false,pinPad:true})
  }
  function key(i){
    if(google&&bearer&&now()>=expires)return home()
    if(page==='keys')return keyboard.key(i)
    if(page!=='pin')return
    if(i===9)return act('erase')
    if(i===11)return act('done')
    if(pin.length<(shortPin?4:8)&&i>=0&&i<=10)pin+=i===10?'0':String(i+1)
    pinView()
  }
  function choose(i){
    if(google&&bearer&&now()>=expires)return home()
    if(page==='keys')return keyboard.choose(i)
    if(!items[i])return
    if(page==='letterMenu'){
      if(items[i]==='上一页'){part--;return letter()}
      if(items[i]==='上一段')return readLetter('part',job.segment-1,true)
      return readLetter(items[i]==='更早一封'?'older':'latest',0)
    }
    if(google&&page==='start'&&i===1&&!ticket)return trustNotice()
    if(google&&page==='start'&&i===0)return requestPin()
    if(page==='home'){
      if(!i)return compose()
      if(i===1)return recent()
    }
    if(page==='settings'){
      if(items[i]==='个人服务'&&trust)return view('trustManage','个人服务','当前为永久信任','更换服务前\n请先退出配对\n撤销本机信任',[],'取消','退出配对')
      if(items[i]==='个人服务')return manage()
      if(items[i]==='退出配对')return logoutCheck()
      return view('remind','稍后提醒','请 DOT 发邮件提醒','',['5 分钟后','15 分钟后','30 分钟后'],'首页','')
    }
    if(page==='remind'){
      reminder='请在'+items[i].replace(/ /g,'')+'发邮件提醒我'
      draft=''
      return openKeys(false)
    }
    if(page==='related'){
      if(!i)return status(job)
      if(job.count>1)return readPart(job.number+(items[i]==='上一封回信'?-1:1),0,false)
      return list((position+(i===1?-1:1)+total)%total)
    }
    if(page==='options'){
      if(job.state==='answered'){
        if(i===1)return view('question','我的问题','#'+job.id.slice(-4),job.text,[],'返回','看回信')
        if(i===2)return related()
        if(part){part--;return detail()}
        if(job.segment>0)return readPart(job.number,job.segment-1,true)
        if(job.number>1)return readPart(job.number-1,0,false)
        return status(job)
      }
      if(i===0){
        if(canWatch())return startWatch()
        part=0;return detail()
      }
      return list((position+(i===1?-1:1)+total)%total)
    }
  }
  function back(){
    if(page==='start'||page==='home'||page==='paired')return false
    if(page==='recovery')return false
    if(page==='watch'){show(job);return true}
    if(page==='trustRetry'||page==='trustRenew')return false
    if(page==='saving')return true
    if(page==='connect'){if(checkingDraft)review(draft);else home();return true}
    if(page==='discard'||page==='restoreDraft'){
      if(!returnKeys){review(draft);return true}
      stop();page='keys';keyboard=returnKeys;returnKeys=null
      keyboard.show();return true
    }
    if(page==='review'||page==='draftError'){
      view('discard','放弃输入吗','还没有发送',draft,[],'放弃','保留')
      return true
    }
    if(page==='wait'&&checkingDraft){review(draft);return true}
    if(page==='keys')return keyboard.act('back')
    if(page==='letterMenu')letter()
    else if(page==='related')options()
    else if(page==='options'||page==='question')detail()
    else if(page==='confirm')call('cancel',{id:job.id},()=>home())
    else home()
    return true
  }
  function act(a){
    if(google&&bearer&&now()>=expires){home();return true}
    if(a==='back')return back()
    if(a==='turn'){
      if((page!=='letter'&&page!=='detail')||(actions[1]!=='下一页'&&actions[1]!=='下一段'))return
      a='right'
    }
    if(a==='letters'&&lettersAllowed&&page==='home')return readLetter('latest',0)
    if(a==='watch'&&page==='detail'&&canWatch())return startWatch()
    if(page==='keys')return keyboard.act(a)
    if(page==='pin'){
      if(a==='erase')pin=pin.slice(0,-1)
      else if(a==='done'&&pin.length===(shortPin?4:8))return pair()
      return pinView()
    }
    if(a==='left'){
      if(page==='trustChoice')return now()>=trustReady?requestPin(false,false):true
      if(page==='trustRetry')return logoutCheck()
      if(page==='letter')return letterMenu()
      if(page==='start'&&google&&ticket)return requestPin(true)
      if(page==='restoreDraft'){returnKeys=null;return review(original)}
      if(page==='discard')return home()
      if(page==='review'||page==='draftError'||page==='confirm'||page==='wait'&&checkingDraft)return edit()
      if(page==='start'&&manage)return manage()
      if(google&&page==='home')return settings()
      if(google&&page==='paired')return logoutCheck()
      if(page==='home'||page==='paired')return logout()
      if(page==='recovery')return view('ack','核对发送记录','消息 #'+pending.slice(-4),'在 Gmail 核对后\n点「已核对」',[],'返回','已核对')
      if(page==='skipError'){position++;return inbox()}
      if(page==='inbox'){position=(position+1)%total;return inbox()}
      if(page==='detail')return options()
      return back()
    }
    if(a!=='right'||!actions[1])return
    if(page==='mailNotice')return readLetter('latest',0)
    if(page==='letter'){
      if(part+1<parts.length){part++;return letter()}
      if(job.segment+1<job.segments)return readLetter('part',job.segment+1)
      return job.older?readLetter('older',0):home()
    }
    if(page==='trustNotice')return now()>=trustReady?trustChoice():true
    if(page==='trustChoice')return now()>=trustReady?requestPin(false,true):true
    if(page==='trustRetry')return renewTrusted()
    if(page==='trustManage')return logoutCheck()
    if(page==='logoutCheck')return logout()
    if(page==='retryPin'||page==='pinWait'||page==='pinBusy')return wristKeys()
    if(page==='start'){shortPin=false;return demo?pair():openKeys(true)}
    if((page==='readError'||page==='skipError')&&repeatRead)return repeatRead()
    if(page==='end'){position=0;return inbox()}
    if(page==='changed')return status({id:changedId})
    if(page==='question')return detail()
    if(page==='error')return bearer?list(0):home()
    if(page==='stopped'||page==='watch')return status(job)
    if(page==='recovery')return call('status',{id:pending},resolvePending)
    if(page==='ack'){pending='';savePending();return home()}
    if(page==='settings'||page==='paired')return resume()
    if(page==='home')return inbox()
    if(page==='inbox')return status(job)
    if(page==='empty')return compose()
    if(page==='discard'||page==='restoreDraft')return back()
    if(page==='review'||page==='draftError')return prepare()
    if(page==='confirm')return submit()
    if(page==='detail'){
      if(part+1<parts.length){part++;return detail()}
      if(job.state==='answered'&&job.segment+1<job.segments)return readPart(job.number,job.segment+1,false)
      if(job.state==='answered'&&job.number<job.count)return readPart(job.number+1,0,false)
      if(job.state==='answered'&&job.canReply!==false){parentVersion=job.version||'';parent=job.id;draft='';reminder='';return compose()}
      if(job.state==='sent'||job.state==='pending')return status(job)
    }
    home()
  }
  // 只处理正文和选词区。
  function glide(x,y,dx,dy){
    const across=Math.abs(dx),along=Math.abs(dy)
    const horizontal=across>=34&&across>along*1.5
    const vertical=along>=36&&along>across*1.5
    if(!horizontal&&!vertical)return
    if(google&&bearer&&now()>=expires)return home()
    if(page==='keys'&&keyboard){
      if(expanded){
        if(x<12||x>=324||y<153||y>=435)return
        return keyboard.browse((horizontal?dx:dy)<0?1:-1)
      }
        // 文字行和提示行共用触区，只移动光标，不碰候选、退格或确认。
        if(horizontal&&x>=28&&x<308&&y>=12&&y<86){
          const steps=across>=160?3:across>=100?2:1
          return keyboard.move(dx<0?-steps:steps)
        }
        // 仅从蓝色续词中心区域上划才展开，避开两侧的改选和空格。
        if(!ribbonCount&&vertical&&dy<0&&x>=135&&x<201&&y>=151&&y<205){
          return keyboard.act('more')
        }
        const left=12,width=246
      if(!ribbonCount||x<left||x>=left+width||y<149||y>=207)return
      if(horizontal)return keyboard.browse(dx<0?1:-1)
      if(dy<0){
        const slot=(x-left)*ribbonCount/width
        // 从词与词的分界起划时不猜用户想选哪一个。
        if(Math.abs(slot-Math.round(slot))*width/ribbonCount>=4)keyboard.choose(Math.floor(slot))
      }
      return
    }
    if(!vertical||y<86||y>=378||x<20||x>=316)return
    const direct=page==='letter'
    if(!direct&&!(page==='detail'&&job&&job.state==='answered'))return
    const step=dy<0?1:-1
    if(part+step>=0&&part+step<parts.length){
      part+=step
      return direct?letter():detail()
    }
    const next=job.segment+step
    if(next>=0&&next<job.segments){
      if(direct)return readLetter('part',next,step<0)
      if(google&&job.version)return readPart(job.number,next,step<0)
    }
  }
  function touch(kind,e){
    if(hidden||pausedUntil)return true
    if(kind==='start'){drag=null;blockUntil=0;wakeUntil=0}
    const active=e&&e.touches
    if(active&&active.length>1){drag=null;blockUntil=now()+350;return true}
    const points=e&&(kind==='end'?e.changedTouches:active)
    const p=points&&points[0]
    if(!p||typeof p.clientX!=='number'||typeof p.clientY!=='number'){
      if(kind==='end')drag=null
      return
    }
    const x=p.clientX,y=p.clientY
    if(kind==='start'){
      drag={x:x,y:y,id:p.identifier,tag:serial,edge:p.clientX<16||p.clientX>320}
      return
    }
    const d=drag
    if(kind==='end')drag=null
    if(!d||d.id!==p.identifier||d.tag!==serial)return
    const dx=x-d.x,dy=y-d.y
    if(Math.max(Math.abs(dx),Math.abs(dy))>=20)d.moved=true
    if(!d.moved)return
    // 滑动结束后的合成点击不穿透到新页面。下一次按下立即解除，不减慢连打。
    blockUntil=now()+350
    if(kind==='end'&&!d.edge)glide(d.x,d.y,dx,dy)
    return true
  }
  function tap(fn){return value=>{
    if(hidden||pausedUntil||value==='back'&&now()<wakeUntil)return true
    wakeUntil=0
    if(value==='back'||now()>=blockUntil)return fn(value)
  }}
  if(session&&!demo){
    view('restore','腕上DOT','读取本机状态','正在检查配对有效期',[],'','')
    const n=serial
    session.load(s=>{
      if(n!==serial)return
      if(google&&s&&s.ticket){ticket=s;nextPinAt=s.expires-120000;return home()}
      if(google&&s&&s.trust){
        trust=s.trust;pending=s.pending||''
        if(s.recent&&!pending)lastSent={id:s.recent,position:0}
        return renewTrusted()
      }
      if(s&&s.token){
        bearer=s.token;expires=s.expires
        if(google){
          serverExpires=s.serverExpires||0
          pending=s.pending||''
          if(s.recent&&!pending)lastSent={id:s.recent,position:0}
          armExpiry()
          if(!bearer)return
          if(hidden||pending)home()
          return resume()
        }
      }
      home()
    })
  }else home()
  return {touch:touch,act:tap(act),key:tap(key),choose:tap(choose),hide:hide,refresh:refresh,close:()=>{
    disconnect();disarm();stop();pausedUntil=0;monitor=null;lastSent=null;cardView=null;drag=null;recentSends=[]
    if(page==='saving'&&pending){pending='';savePending()}
    returnKeys=null;bookmark=null;repeatRead=null;if(session)session.close();trust='';bearer='';pin='';draft='';parent='';job=null;pending='';parts=[];original='';reminder='';keyboard=null}}
}
