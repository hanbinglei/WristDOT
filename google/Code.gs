// 腕上DOT 固定期限配对与收发服务。首次激活后接受业务请求，入口为 doPost。
// 只由本人在私人项目编辑器运行 issuePairing_ 与 lockBand_。不要共享编辑器。
function fingerprint_(s){
  return Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,s,Utilities.Charset.UTF_8))
}
function randomId_(){return Utilities.getUuid().replace(/-/g,'').toLowerCase()}
function need_(value,code){
  if(!value)throw {wd:code||400}
}
function fields_(o,names){
  need_(o&&typeof o==='object'&&!Array.isArray(o)&&JSON.stringify(Object.keys(o).sort())===JSON.stringify(names.split(' ').sort()))
}
function config_(p){
  const owner=p.getProperty('WD_OWNER'),dot=p.getProperty('WD_DOT')
  const mode=p.getProperty('WD_MODE')
  if(mode==='PAIR_ONLY')return {mode:mode,scope:fingerprint_('PAIR_ONLY')}
  need_(owner&&dot&&mode==='LIVE',403)
  const adapter=newMailbox_(owner,dot)
  const selected=p.getProperty('WD_SESSION_HOURS')
  const hours=['24','168','720'].includes(selected)?Number(selected):0.5
  return {mode:mode,adapter:adapter,hours:hours,scope:fingerprint_(owner+'\n'+dot+'\n'+mode)}
}
function withLock_(fn){
  const l=LockService.getScriptLock()
  need_(l.tryLock(1500),429)
  try{return fn(PropertiesService.getScriptProperties())}finally{l.releaseLock()}
}
function clearAccess_(p){
  for(const k of ['WD_PIN','wd.pair','wd.pcPins','wd.session','wd.draft','wd.wristPairs'])p.deleteProperty(k)
}
function lockBand_(){withLock_(p=>{
  p.deleteProperty('wd.enrollUntil');p.deleteProperty('wd.device')
  p.setProperty('wd.pinWrong','3');clearAccess_(p)
})}
function issuePairing_(){
  withLock_(p=>{
    const cfg=config_(p)
    if(cfg.mode==='LIVE')cfg.adapter.verify()
    const pin=String(10000000+(parseInt(randomId_().slice(0,12),16)%90000000))
    registerPC_(p,cfg,pin,Date.now()+180000)
  })
}
function asJSON_(p,key){return JSON.parse(p.getProperty(key)||'null')}
function write_(p,key,v){p.setProperty(key,JSON.stringify(v))}
function lookup_(p,id,scope){
  need_(typeof id==='string'&&/^[0-9a-f]{24}$/.test(id))
  const j=asJSON_(p,'wd.job.'+id)
  need_(j&&j.scope===scope&&j.id===id,404)
  return j
}
function pcPins_(p,cfg){
  const pins=asJSON_(p,'wd.pcPins')||[]
  const a=asJSON_(p,'wd.pair')
  const old=p.getProperty('WD_PIN')
  if(a&&old)pins.push({end:a.end,tries:a.tries,scope:a.scope,hash:fingerprint_(old)})
  return pins.filter(x=>x.tries>0&&x.end>Date.now()&&x.scope===cfg.scope)
}
function registerPC_(p,cfg,pin,end){
  const pins=pcPins_(p,cfg)
  need_(pins.length<40,429)
  p.deleteProperty('wd.pair')
  write_(p,'wd.pcPins',pins.concat({end:end,tries:3,scope:cfg.scope,hash:fingerprint_(pin)}))
  p.setProperty('WD_PIN',pin)
  p.deleteProperty('wd.pinWrong')
}
function pair_(p,cfg,b){
  fields_(b,'pin')
  const hash=typeof b.pin==='string'&&/^\d{8}$/.test(b.pin)?fingerprint_(b.pin):''
  const pins=pcPins_(p,cfg),ok=pins.some(a=>a.hash===hash)
  const rest=pins.filter(a=>ok?a.hash!==hash:--a.tries>0)
  p.deleteProperty('wd.pair')
  const last=fingerprint_(p.getProperty('WD_PIN')||'')
  if(!rest.some(a=>a.hash===last))p.deleteProperty('WD_PIN')
  write_(p,'wd.pcPins',rest)
  need_(ok,401)
  return startSession_(p,cfg,false,true)
}
function directEnabled_(p,cfg){
  return cfg.mode==='LIVE'&&p.getProperty('WD_DIRECT')==='ON'
}
function startSession_(p,cfg,permanent,enroll){
  p.deleteProperty('wd.draft')
  const token=randomId_()+randomId_()
  // 普通配对遵守项目期限。永久信任另签发设备凭证，读写会话仍限 24 小时。
  const trust=permanent?randomId_()+randomId_():''
  const hours=trust?24:cfg.hours||0.5
  const expires=Date.now()+hours*3600000
  const letters=directEnabled_(p,cfg)
  const record={scope:cfg.scope,hash:fingerprint_(token),expires:expires,letters:letters,hours:hours}
  if(trust)record.trustHash=fingerprint_(trust)
  // 每个私人项目同时登记一块手环。取码凭证独立于会话和永久信任。
  let device=''
  if(enroll&&cfg.mode==='LIVE'){
    device=randomId_()+randomId_()
    p.deleteProperty('wd.enrollUntil')
    clearAccess_(p)
    write_(p,'wd.device',{scope:cfg.scope,hash:fingerprint_(device)})
  }
  write_(p,'wd.session',record)
  const result={token:token,target:'DOT',expires:expires,mode:cfg.mode,letters:letters}
  if(device)result.device=device
  if(trust)result.trust=trust
  if(hours===24)result.day=true
  if(hours>24)result.hours=hours
  return result
}
function route_(input){
  fields_(input,'op body session')
  const op=input.op,b=input.body
  need_(typeof op==='string'&&typeof input.session==='string')
  return withLock_(p=>{
    const cfg=config_(p)
    if(op==='pair'&&input.session==='')return pair_(p,cfg,b)
    if((op==='requestPin'||op==='claimPin')&&input.session==='')return wristPin_(p,cfg,op,b)
    const auth=asJSON_(p,'wd.session')
    need_(auth&&auth.scope===cfg.scope&&/^[a-f0-9]{64}$/.test(input.session),401)
    const sessionHash=fingerprint_(input.session)
    const trusted=typeof auth.trustHash==='string'&&auth.trustHash.length>0
    if(trusted&&(cfg.mode!=='LIVE'||p.getProperty('WD_TRUST')==='OFF')){
      p.deleteProperty('wd.session');p.deleteProperty('wd.draft');need_(false,401)
    }
    // 长期凭证只可换取短期会话或撤销。重开后旧的短期令牌立即失效。
    if(trusted&&sessionHash===auth.trustHash){
      if(op==='logout'){fields_(b,'logout');need_(b.logout===true);clearAccess_(p);return {locked:true}}
      need_(op==='resume'&&b&&b.trust===true,401)
      fields_(b,'trust')
      const token=randomId_()+randomId_()
      auth.hash=fingerprint_(token)
      auth.expires=Date.now()+86400000
      write_(p,'wd.session',auth)
      return {mode:'LIVE',target:'DOT',token:token,expires:auth.expires,letters:auth.letters===true&&directEnabled_(p,cfg)}
    }
    need_(auth.expires>Date.now()&&auth.hash===sessionHash,401)
    if(op==='logout'){fields_(b,'logout');need_(b.logout===true);clearAccess_(p);return {locked:true}}
    // 兼容旧会话。缩短策略立即拒绝原长会话，延长策略只对下次配对生效。
    const issued=auth.hours||(auth.day?24:0.5)
    if(![0.5,24,168,720].includes(issued)||(!trusted&&issued>(cfg.hours||0.5))){
      p.deleteProperty('wd.session');p.deleteProperty('wd.draft')
      need_(false,401)
    }
    const letters=auth.letters===true&&directEnabled_(p,cfg)
    if(op==='resume'){fields_(b,'resume');need_(b.resume===true);return {mode:cfg.mode,expires:auth.expires,letters:letters}}
    need_(cfg.mode==='LIVE',403)
    const scope=cfg.scope,api=cfg.adapter
    if(op==='letters'){
      need_(letters,403)
      fields_(b,'mode ref segment')
      need_(['latest','older','part'].includes(b.mode)&&typeof b.ref==='string'&&
        (b.mode==='latest'?b.ref==='':/^[A-Za-z0-9_-]{24}$/.test(b.ref))&&
        Number.isSafeInteger(b.segment)&&b.segment>=0&&(b.mode==='part'||b.segment===0))
      return api.letters(b,auth.hash)
    }
    const key='wd.index.'+scope
    const ids=asJSON_(p,key)||[]
    function show(j,reply,selection){
      const x=api.inspect(j,reply,selection)
      const r={id:j.id,text:x.text,parent:j.parent,state:x.state,total:ids.length}
      if(!reply&&x.state==='sent')r.hasReply=x.hasReply===true
      if(x.state==='answered'){
        if(j.version!==x.version){
          j.chain=x.chain;j.version=x.version;j.reply=x.chain[x.chain.length-1]
          write_(p,'wd.job.'+j.id,j)
        }
        r.reply=x.answer
        r.version=x.version;r.number=x.number;r.count=x.chain.length
        r.segment=x.segment;r.segments=x.segments
        r.canReply=!!x.isLast&&!j.child&&x.segment===x.segments-1
      }
      return r
    }
    if(op==='list'){
      fields_(b,'offset');need_(Number.isInteger(b.offset)&&b.offset>=0&&b.offset<100)
      const id=ids[b.offset]
      return {total:ids.length,job:id?show(lookup_(p,id,scope),false):null}
    }
    if(op==='status'){
      const select=Object.prototype.hasOwnProperty.call(b,'version')
      fields_(b,select?'id version number segment':'id')
      if(select)need_(typeof b.version==='string'&&/^[a-zA-Z0-9_-]{24}$/.test(b.version)&&
        Number.isSafeInteger(b.number)&&b.number>=1&&b.number<=64&&Number.isSafeInteger(b.segment)&&b.segment>=0)
      return show(lookup_(p,b.id,scope),true,select?b:null)
    }
    function validateText(){
      need_(typeof b.text==='string'&&b.text.trim()===b.text&&b.text.length>0&&b.text.length<=24&&
        !/[\p{C}\p{Zl}\p{Zp}]/u.test(b.text)&&!/\s{2}/.test(b.text)&&!/[^ \S]/.test(b.text))
      need_(typeof b.parent==='string'&&(b.parent===''||/^[a-f0-9]{24}$/.test(b.parent)))
    }
    if(op==='draft'){
      validateText()
      if(b.parent){
        const prev=lookup_(p,b.parent,scope)
        need_(prev.reply&&!prev.child,409)
        fields_(b,'text parent version')
        need_(typeof b.version==='string'&&b.version===prev.version,412)
      }else fields_(b,'text parent')
      const id=randomId_().slice(0,24)
      write_(p,'wd.draft',{id:id,scope:scope,content:fingerprint_(id+'\n'+b.text),parent:b.parent,version:b.version||'',
        deadline:Date.now()+90000,after:Date.now()+600})
      return {id:id,parent:b.parent,text:b.text,state:'draft'}
    }
    const d=asJSON_(p,'wd.draft')
    if(op==='cancel'){
      fields_(b,'id');need_(d&&d.id===b.id&&d.scope===scope,409)
      p.deleteProperty('wd.draft')
      return {id:b.id,state:'cancelled'}
    }
    need_(op==='confirm',404)
    fields_(b,'id parent text confirmed');validateText()
    need_(b.confirmed===true&&typeof b.id==='string'&&/^[a-f0-9]{24}$/.test(b.id),409)
    const hash=fingerprint_(b.id+'\n'+b.text)
    if(p.getProperty('wd.job.'+b.id)){
      const old=lookup_(p,b.id,scope)
      need_(old.content===hash&&old.parent===b.parent,409)
      return show(old,true)
    }
    need_(d&&d.id===b.id&&d.scope===scope&&d.content===hash&&d.parent===b.parent&&
      d.after<=Date.now()&&d.deadline>Date.now(),409)
    const parent=d.parent?lookup_(p,d.parent,scope):null
    let prev=null
    if(parent){
      need_(parent.reply&&!parent.child,409)
      prev=api.inspect(parent,true)
      need_(prev.state==='answered'&&prev.isLast&&prev.reply===parent.reply&&
        d.version&&prev.version===d.version&&parent.version===d.version,412)
    }
    need_(Date.now()<d.deadline&&Date.now()<auth.expires,409)
    const j={id:d.id,parent:d.parent,root:parent?parent.root:d.id,scope:scope,content:hash}
    // 先持久登记，再调用 Gmail。不可判定时绝不重发。
    write_(p,'wd.job.'+j.id,j)
    p.deleteProperty('wd.draft')
    if(parent){parent.child=j.id;write_(p,'wd.job.'+parent.id,parent)}
    ids.unshift(j.id)
    const removed=ids.length>100?ids.pop():null
    write_(p,key,ids)
    if(removed)p.deleteProperty('wd.job.'+removed)
    const result={id:j.id,parent:j.parent,text:b.text,state:'unknown',total:ids.length}
    try{
      const receipt=api.send(j,prev,b.text)
      j.message=receipt.message;j.thread=receipt.thread
      write_(p,'wd.job.'+j.id,j)
      result.state='sent'
    }catch(_){}
    return result
  })
}
function doPost(e){
  let op='',code=400,data={}
  try{
    need_(e&&e.postData&&!e.queryString&&typeof e.postData.contents==='string'&&e.postData.contents.length<=1024&&
      /^application\/json(?:;\s*charset=utf-8)?$/i.test(e.postData.type))
    const body=JSON.parse(e.postData.contents)
    need_(body&&typeof body.op==='string'&&['requestPin','claimPin','pair','resume','draft','confirm','cancel','list','status','letters','logout'].includes(body.op))
    op=body.op
    data=route_(body);code=200
  }catch(err){
    code=[400,401,403,404,409,412,429].includes(err&&err.wd)?err.wd:503
    if(code===503&&(op==='status'||op==='list')&&err&&typeof err.wdRead==='string'&&/^M0[1-6]$/.test(err.wdRead)){
      data={stage:err.wdRead}
    }
  }
  const encoded=Utilities.base64EncodeWebSafe(JSON.stringify({op:op,code:code,data:data}),Utilities.Charset.UTF_8).replace(/=+$/,'')
  return HtmlService.createHtmlOutput('WD3START'+encoded+'WD3STOP')
}

// 在 route_ 的脚本锁内处理。票据只用于同一次申请，不是设备身份证明。
function wristPin_(p,cfg,op,b){
  need_(cfg.mode==='LIVE',403)
  const wrong=Number(p.getProperty('wd.pinWrong')||0)
  need_(Number.isInteger(wrong)&&wrong>=0&&wrong<3,403)
  const now=Date.now()
  const registered=asJSON_(p,'wd.device')
  const registrationEnds=Number(p.getProperty('wd.enrollUntil')||0)
  if(registered){
    need_(registered.scope===cfg.scope&&b&&typeof b.device==='string'&&/^[a-f0-9]{64}$/.test(b.device)&&
      fingerprint_(b.device)===registered.hash,412)
    // 验证后消费该字段，剩余参数继续严格按协议核对，不进入邮件。
    b=Object.assign({},b);delete b.device
  }else{
    need_(!p.getProperty('wd.device')&&Number.isSafeInteger(registrationEnds)&&registrationEnds>now&&registrationEnds<=now+900000,412)
    need_(!Object.prototype.hasOwnProperty.call(b,'device'),412)
  }
  const active=(asJSON_(p,'wd.wristPairs')||[]).filter(a=>a.scope===cfg.scope&&a.end>now)
  const permanent=b&&b.permanent===true
  if(permanent)need_(p.getProperty('WD_TRUST')!=='OFF',403)
  if(op==='requestPin'){
    const again=Object.prototype.hasOwnProperty.call(b,'ticket')
    fields_(b,permanent?(again?'confirmed permanent ticket':'confirmed permanent'):(again?'confirmed ticket':'confirmed'));need_(b.confirmed===true)
    if(again)need_(typeof b.ticket==='string'&&/^[a-f0-9]{64}$/.test(b.ticket)&&active.some(a=>a.hash===fingerprint_(b.ticket)&&(a.permanent===true)===permanent),409)
    const times=(asJSON_(p,'wd.pinRate')||[]).filter(t=>t>now-86400000)
    need_(times.length<20&&times.filter(t=>t>now-3600000).length<6&&!times.some(t=>t>now-60000),429)
    // 先记入限额，投递结果不明时禁止自动重试。取码不改变已有会话、草稿或电脑码。
    write_(p,'wd.pinRate',times.concat(now))
    const ticket=again?b.ticket:randomId_()+randomId_(),end=registered?now+180000:Math.min(now+180000,registrationEnds)
    const hash=fingerprint_(ticket)
    let pin,proof
    do{
      pin=('0000'+parseInt(randomId_().slice(0,12),16)%10000).slice(-4)
      proof=fingerprint_(ticket+'\n'+pin)
    }while(active.some(a=>a.proof===proof))
    cfg.adapter.verify()
    const owner=p.getProperty('WD_OWNER')
    need_(owner&&!/[\r\n]/.test(owner)&&fingerprint_(owner+'\n'+p.getProperty('WD_DOT')+'\nLIVE')===cfg.scope,403)
    const until=Utilities.formatDate(new Date(end),'Asia/Tokyo','HH:mm:ss')
    const b64=s=>Utilities.base64Encode(s,Utilities.Charset.UTF_8)
    const text=(registered?'':'首次设备登记。仅在本人准备登记的手环上使用。\r\n\r\n')+(permanent?'永久信任申请。持有手环的人可持续读信、提问。仅在本人选择永久信任时输入。遗失请在私人项目中立即锁定。\r\n\r\n':'')+'仅在刚才点「获取配对码」的手环上输入。\r\n\r\n一次性配对码  '+pin+
      '\r\n日本时间 '+until+' 到期。请勿转发或分享。若非本人申请，请忽略，可在私人项目中停用手环取码。'
    const raw=['From: '+owner,'To: '+owner,'Subject: =?UTF-8?B?'+b64((permanent?'腕上DOT 永久信任 · ':'腕上DOT 手环配对 · ')+until+' 到期')+'?=',
      'MIME-Version: 1.0','Content-Type: text/plain; charset=UTF-8','Content-Transfer-Encoding: base64',
      '',b64(text).match(/.{1,76}/g).join('\r\n')].join('\r\n')
    const sent=Gmail.Users.Messages.send({raw:Utilities.base64EncodeWebSafe(raw,Utilities.Charset.UTF_8)},'me')
    need_(sent&&sent.id&&Date.now()<end,503)
    write_(p,'wd.wristPairs',active.concat({scope:cfg.scope,hash:hash,proof:proof,end:end,permanent:permanent}))
    return permanent?{ticket:ticket,expires:end,permanent:true}:{ticket:ticket,expires:end}
  }
  fields_(b,permanent?'permanent pin ticket':'pin ticket')
  need_(typeof b.pin==='string'&&/^\d{4}$/.test(b.pin)&&typeof b.ticket==='string'&&/^[a-f0-9]{64}$/.test(b.ticket))
  const hash=fingerprint_(b.ticket),proof=fingerprint_(b.ticket+'\n'+b.pin)
  need_(active.some(a=>a.hash===hash&&(a.permanent===true)===permanent),409)
  if(!active.some(a=>a.hash===hash&&a.proof===proof&&(a.permanent===true)===permanent)){
    p.setProperty('wd.pinWrong',String(wrong+1))
    if(wrong===2){p.deleteProperty('wd.wristPairs');need_(false,403)}
    need_(false,401)
  }
  write_(p,'wd.wristPairs',active.filter(a=>a.proof!==proof))
  p.deleteProperty('wd.pinWrong')
  return startSession_(p,cfg,permanent,!registered)
}

// 私人邮箱服务。客户端只允许以固定的会话身份发起操作。
// 只允许 doPost 是公开入口。辅助函数末尾下划线用于阻止 HTML 客户端直接调用。
function newMailbox_(owner,dot){
  // 高级服务可能已把正文转成 Byte[]。仅对字符串执行一次 base64url 解码。
  function bodyText(data){
    let bytes
    if(typeof data==='string'){
      if(!/^[a-zA-Z0-9_-]+={0,2}$/.test(data)||data.length%4===1||
         (data.includes('=')&&data.length%4!==0))throw Error('encoding')
      bytes=Utilities.base64DecodeWebSafe(data+'='.repeat((4-data.length%4)%4))
    }else{
      if(!data||typeof data!=='object'||!Number.isSafeInteger(data.length)||data.length<0)throw Error('bytes')
      bytes=[]
      for(let i=0;i<data.length;i++){
        const n=data[i]
        if(!Number.isInteger(n)||n< -128||n>255)throw Error('byte')
        bytes.push(n>127?n-256:n)
      }
    }
    return Utilities.newBlob(bytes).getDataAsString('UTF-8')
  }
  function identity(owner,dot){
    if(typeof owner!=='string'||owner.length>254||!/^[\w+%-]+(?:\.[\w+%-]+)*@(?:[a-z0-9-]+\.)+[a-z]{2,}$/i.test(owner)||
       typeof dot!=='string'||!/^[a-z0-9-][a-z0-9.-]{0,29}@(?:[a-z0-9-]+\.)?dotmail\.com$/.test(dot)||
       dot.includes('..')||dot.includes('.@')||owner.toLowerCase()===dot)throw Error('邮箱格式或固定目标不合规')
  }
  function header(m,key){
    const fields=m.payload.headers.filter(h=>h.name.toLowerCase()===key)
    if(fields.length!==1)return ''
    return fields[0].value.trim()
  }
  function address(m,key){
    const v=header(m,key)
    const match=/^[^<>,;@\r\n]*<([^<>]+)>$/.exec(v)
    return (match?match[1]:v).toLowerCase()
  }
  function privateMessage(m,from,to){
    return !m.payload.headers.some(h=>/^(cc|bcc|resent-.+|list-id)$/i.test(h.name))&&
      address(m,'from')===from.toLowerCase()&&address(m,'to')===to.toLowerCase()
  }
  function trusted(m,dot){
    // 对多组、不明确或不匹配的鉴权头一律拒收。不能用显示名称代替身份。
    const a=header(m,'authentication-results').replace(/\r?\n[ \t]+/g,' ')
    const domain=dot.split('@')[1]
    const dmarc=a.split(';').filter(x=>/^\s*dmarc=/i.test(x))
    return /^mx\.google\.com\s*;/i.test(a)&&dmarc.length===1&&
      /^\s*dmarc=pass\b/i.test(dmarc[0])&&
      dmarc[0].match(/\bheader\.from=([a-z0-9.-]+)(?=\s|$)/i)?.[1].toLowerCase()===domain
  }
  function plain(part){
    if(part.filename||part.body?.attachmentId)return ''
    if(part.mimeType==='text/plain'&&part.body?.data){
      const value=bodyText(part.body.data)
      if(value.includes('\ufffd'))return ''
      return value.split(/\r?\n(?:>|On .+wrote:|在.+写道[：:])/)[0]
        .replace(/[\x00-\x1f\x7f\u200b-\u200f\u202a-\u202e\u2066-\u2069]+/g,' ').replace(/\s+/g,' ').trim()
    }
    if(/^multipart\/(mixed|alternative|related)$/.test(part.mimeType)){
      for(const p of part.parts||[]){const value=plain(p);if(value)return value}
    }
    return ''
  }
  const idOK=s=>typeof s==='string'&&/^[a-z0-9_-]{1,80}$/i.test(s)
  // Gmail 的 Message-ID 左侧可能含等号。只允许单个尖括号编号，引用必须原样相等。
  const midOK=s=>typeof s==='string'&&/^<[a-z0-9_+%=-]+(?:\.[a-z0-9_+%=-]+)*@[a-z0-9-]+(?:\.[a-z0-9-]+)*>$/i.test(s)
  identity(owner,dot)
  const me='me'
  function verify(){
    if(Gmail.Users.getProfile(me).emailAddress.toLowerCase()!==owner.toLowerCase())throw Error('owner')
  }
  function send(job,prev,text){
    verify()
    const h=['From: '+owner,'To: '+dot,'Subject: WristDOT '+job.root,'MIME-Version: 1.0',
      'Content-Type: text/plain; charset=UTF-8','Content-Transfer-Encoding: base64']
    const args={}
    if(prev){
      if(!midOK(prev.mid)||!idOK(prev.thread))throw Error('reply')
      h.push('In-Reply-To: '+prev.mid,'References: '+prev.mid)
      args.threadId=prev.thread
    }
    const b=Utilities.base64Encode(text,Utilities.Charset.UTF_8).match(/.{1,76}/g).join('\r\n')
    args.raw=Utilities.base64EncodeWebSafe(h.join('\r\n')+'\r\n\r\n'+b,Utilities.Charset.UTF_8)
    const sent=Gmail.Users.Messages.send(args,me)
    if(!idOK(sent.id)||!idOK(sent.threadId)||prev&&sent.threadId!==prev.thread)throw Error('receipt')
    return {message:sent.id,thread:sent.threadId}
  }
  // 仅返回已知阶段，不把 Gmail 的原始异常传到手环。
  function readStep(stage,fn){
    try{return fn()}catch(_){throw {wdRead:stage}}
  }
  function hasHeaders(m){
    const fields=m&&m.payload&&m.payload.headers
    return Array.isArray(fields)&&fields.length>0&&fields.every(h=>h&&typeof h.name==='string'&&typeof h.value==='string')
  }
  function inspect(job,withReply,selection){
    if(!job.message||!job.thread)return {text:'请在 Gmail 核对',state:'unknown'}
    if(!idOK(job.message)||!idOK(job.thread))throw Error('id')
    readStep('M01',verify)
    const thread=readStep('M02',()=>Gmail.Users.Threads.get(me,job.thread,{format:'metadata'}))
    const subject='WristDOT '+job.root
    const manual={text:'请在 Gmail 核对',state:'manual'}
    if(!thread||thread.id!==job.thread||!Array.isArray(thread.messages)||thread.messages.some(m=>!m))return manual
    const i=thread.messages.findIndex(m=>m.id===job.message)
    function mine(m){
      return hasHeaders(m)&&m.id===job.message&&m.threadId===job.thread&&Array.isArray(m.labelIds)&&m.labelIds.includes('SENT')&&
        !m.labelIds.includes('TRASH')&&privateMessage(m,owner,dot)&&header(m,'subject')===subject
    }
    if(i<0||!mine(thread.messages[i]))return manual
    const sent=readStep('M03',()=>Gmail.Users.Messages.get(me,job.message,{format:'full'}))
    if(!mine(sent))return manual
    const text=readStep('M04',()=>plain(sent.payload))
    if(!text||fingerprint_(job.id+'\n'+text)!==job.content)return manual
    const out={text:text,state:'sent',hasReply:false}
    const mid=header(sent,'message-id')
    if(!midOK(mid))return manual
    const after=thread.messages.slice(i+1)
    if(!after.length)return job.reply?manual:out
    // 只接受从本条发件开始、逐条直接引用且身份一致的单链。
    // 出现本人续回后，原问题只读已锁定的历史，不把下一轮回复并回去。
    const prior=job.chain||(job.reply?[job.reply]:[])
    const chain=job.child?after.slice(0,prior.length):after
    if(!chain.length||chain.length<prior.length||chain.length>64)return manual
    function match(m,ref){
      return hasHeaders(m)&&m.threadId===job.thread&&idOK(m.id)&&Array.isArray(m.labelIds)&&
        !m.labelIds.some(l=>['SENT','DRAFT','SPAM','TRASH'].includes(l))&&
        privateMessage(m,dot,owner)&&trusted(m,dot)&&header(m,'in-reply-to')===ref&&
        header(m,'subject').replace(/^(re:\s*)+/i,'')===subject&&midOK(header(m,'message-id'))
    }
    const ids=[],mids=[mid]
    for(let k=0;k<chain.length;k++){
      const item=chain[k]
      if(!match(item,mids[k])||ids.includes(item.id)||item.id===job.message||
         (k<prior.length&&prior[k]!==item.id))return manual
      const key=header(item,'message-id')
      if(mids.includes(key))return manual
      ids.push(item.id);mids.push(key)
    }
    // 列表只确认可信回信存在，查看时另取正文并重验完整链。
    if(!withReply)return {text:text,state:'sent',hasReply:true}
    const version=fingerprint_(job.id+'\n'+JSON.stringify(ids)).slice(0,24)
    if(selection)need_(selection.version===version,412)
    const n=selection?selection.number:ids.length
    const segment=selection?selection.segment:0
    need_(n>=1&&n<=ids.length,400)
    const m=readStep('M05',()=>Gmail.Users.Messages.get(me,ids[n-1],{format:'full'}))
    if(!m||m.id!==ids[n-1]||!match(m,mids[n-1])||header(m,'message-id')!==mids[n])return manual
    const answer=readStep('M06',()=>plain(m.payload))
    if(!answer)return manual
    const chars=Array.from(answer),size=240
    const segments=Math.ceil(chars.length/size)
    need_(segment>=0&&segment<segments,400)
    return {text:text,state:'answered',answer:chars.slice(segment*size,(segment+1)*size).join(''),
      reply:m.id,mid:mids[n],thread:m.threadId,isLast:n===ids.length&&!job.child,
      chain:ids,version:version,number:n,segment:segment,segments:segments}
  }
  // 独立只读入口。查询和邮箱由服务端固定，先查邮件头，仅读取选中一封的正文。
  function letters(b,scope){
    verify()
    const limit=8
    const result=Gmail.Users.Messages.list(me,{q:'from:'+dot+' to:'+owner,
      includeSpamTrash:false,maxResults:limit,fields:'messages(id)'})
    function eligible(m,id){
      return hasHeaders(m)&&m.id===id&&Array.isArray(m.labelIds)&&
        !m.labelIds.some(x=>['SENT','DRAFT','SPAM','TRASH'].includes(x))&&
        privateMessage(m,dot,owner)&&trusted(m,dot)&&Number.isSafeInteger(Number(m.internalDate))&&Number(m.internalDate)>0
    }
    const records=[]
    for(const hit of (result.messages||[]).slice(0,limit)){
      if(!hit||!idOK(hit.id)||records.some(x=>x.id===hit.id))continue
      const meta=Gmail.Users.Messages.get(me,hit.id,{format:'metadata',fields:'id,labelIds,internalDate,payload(headers)'})
      if(!eligible(meta,hit.id))continue
      records.push({id:hit.id,date:Number(meta.internalDate),ref:fingerprint_(scope+'\n'+hit.id).slice(0,24)})
    }
    records.sort((a,b)=>b.date-a.date||a.id.localeCompare(b.id))
    let i=0
    if(b.mode!=='latest'){
      i=records.findIndex(x=>x.ref===b.ref)
      need_(i>=0,412)
      if(b.mode==='older')i++
    }
    if(!records[i])return {empty:true}
    const item=records[i]
    const m=Gmail.Users.Messages.get(me,item.id,{format:'full'})
    need_(eligible(m,item.id)&&Number(m.internalDate)===item.date,412)
    const text=plain(m.payload)
    const chars=Array.from(text||'没有可显示的纯文本，请在 Gmail 查看。')
    const size=240,segments=Math.ceil(chars.length/size)
    need_(b.segment<segments,412)
    return {ref:item.ref,time:Utilities.formatDate(new Date(item.date),'Asia/Tokyo','MM/dd HH:mm'),
      older:i+1<records.length,segment:b.segment,segments:segments,
      text:chars.slice(size*b.segment,size*(b.segment+1)).join('')}
  }
  return {verify:verify,send:send,inspect:inspect,letters:letters}
}
