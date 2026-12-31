// 只在公开固定版本部署后加入私人编辑稿。本人核对一项 WD 属性，再运行一次。
// WD 的值依次是 ChatGPT 登录用的 Gmail 主地址和本人的 DOT 地址，以一个空格分隔。
function activateMyBand(){
  if(arguments.length)throw Error('只允许本人运行')
  activateBand_(0.5)
}
// 由本人在激活时四选一。有效期从成功配对起算，重开不延长。
function activateMyBand24h(){
  if(arguments.length)throw Error('只允许本人运行')
  activateBand_(24)
}
function activateMyBand7d(){
  if(arguments.length)throw Error('只允许本人运行')
  activateBand_(168)
}
function activateMyBand30d(){
  if(arguments.length)throw Error('只允许本人运行')
  activateBand_(720)
}
function activateBand_(hours){
  if(![0.5,24,168,720].includes(hours))throw Error('请选择支持的配对时长')
  withLock_(p=>{
    const keys=Object.keys(p.getProperties())
    const compact=keys.length===1&&keys[0]==='WD'
    // 保留上一版未激活的两项写法，禁止在运行中的项目上切换目标。
    if(!compact&&keys.sort().join(',')!=='WD_DOT,WD_OWNER')
      throw Error('请只在全新私人项目中设置 WD，已启用请勿重复运行。')
    const pair=compact?String(p.getProperty('WD')).trim().split(/[ \t\u3000]+/):
      [p.getProperty('WD_OWNER'),p.getProperty('WD_DOT')]
    if(pair.length!==2||!pair[0]||!pair[1])throw Error('WD 需依次填写 Gmail 主地址、空格、DOT 地址。')
    const owner=pair[0].trim(),target=pair[1].trim().toLowerCase()
    try{newMailbox_(owner,target).verify()}catch(e){
      throw Error('本人 Gmail 主地址、DOT 地址格式、Gmail 服务或授权不符。尚未启用。')
    }
    // 只在本人首次激活后开放 15 分钟，首台设备认证成功即关。
    const config={WD_OWNER:owner,WD_DOT:target,WD_MODE:'LIVE','wd.enrollUntil':String(Date.now()+900000)}
    if(hours>0.5)config.WD_SESSION_HOURS=String(hours)
    p.setProperties(config)
    if(compact)p.deleteProperty('WD')
  })
}

// 仅供本人在私人编辑器手动运行。禁止部署或设置触发器。
function pairMyBand(){
  if(arguments.length)throw Error('仅支持本人手动运行')
  withLock_(p=>{
    const cfg=config_(p)
    const active=pcPins_(p,cfg)
    if(active.length>=40)throw Error('请等待已有配对码到期')
    let pin
    do{pin=String(10000000+(parseInt(randomId_().slice(0,12),16)%90000000))}while(active.some(a=>a.hash===fingerprint_(pin)))
    const end=Date.now()+180000
    if(cfg.mode==='LIVE'){
      cfg.adapter.verify()
      const owner=p.getProperty('WD_OWNER')
      if(!owner||/[\r\n]/.test(owner)||fingerprint_(owner+'\n'+p.getProperty('WD_DOT')+'\nLIVE')!==cfg.scope)
        throw Error('本人邮箱配置有变化，已停止')
      const until=Utilities.formatDate(new Date(end),'Asia/Tokyo','HH:mm:ss')
      const b64=s=>Utilities.base64Encode(s,Utilities.Charset.UTF_8)
      const title='腕上DOT 配对码 · '+until+' 到期'
      const text='仅用于你本人刚刚发起的手环配对。请勿转发、截图或在聊天中分享。若非本人操作，请勿输入，并运行 lockMyBand 撤销配对。\r\n\r\n'+
        '一次性配对码  '+pin+'\r\n日本时间 '+until+' 到期。有效期 3 分钟，最多尝试 3 次，先前的码仍按原时间到期。'
      const raw=['From: '+owner,'To: '+owner,'Subject: =?UTF-8?B?'+b64(title)+'?=',
        'MIME-Version: 1.0','Content-Type: text/plain; charset=UTF-8','Content-Transfer-Encoding: base64',
        '',b64(text).match(/.{1,76}/g).join('\r\n')].join('\r\n')
      try{
        const sent=Gmail.Users.Messages.send({raw:Utilities.base64EncodeWebSafe(raw,Utilities.Charset.UTF_8)},'me')
        if(!sent||!sent.id)throw Error()
      }catch(e){throw Error('配对邮件投递未确认，本次新码未启用。请勿使用。')}
    }else need_(cfg.mode==='PAIR_ONLY',403)
    if(Date.now()>=end)throw Error('新码已过期，请重新运行')
    registerPC_(p,cfg,pin,end)
  })
}
// 只能在本人编辑器运行。换设备前先锁定旧设备，防止误顶掉现有登记。
function openMyBandRegistration(){
  if(arguments.length)throw Error('只允许本人运行')
  withLock_(p=>{
    const cfg=config_(p)
    if(cfg.mode!=='LIVE'||p.getProperty('wd.device'))throw Error('请先核对原登记，换环时先运行 lockMyBand。')
    cfg.adapter.verify()
    p.deleteProperty('wd.wristPairs')
    p.deleteProperty('wd.pinWrong')
    p.setProperty('wd.enrollUntil',String(Date.now()+900000))
  })
}
function lockMyBand(){
  lockBand_()
}
