// 缓存短期取码票据或会话及一条待核对或最近发出的随机编号。配对码、消息和 Google 令牌均不写入设备存储。
// 每次关联分配独立 slot，避免切换主机或账号后复用旧授权。
export default function sessionStore(storage,slot,now,schedule,clear){
  const key='wd.session.'+slot
  // 同一脚本内快速重开时，旧页面的写入可能还未完成。相同槽共享队列，
  // 等最后一次写入结束再恢复配对，空闲时队列不保留页面或凭据。
  const slots=sessionStore.slots||(sessionStore.slots={})
  const lane=slots[key]||(slots[key]={writing:false,next:null,reads:[]})
  let revision=0,waiting=null
  function stopWaiting(){
    if(!waiting)return
    const i=lane.reads.indexOf(waiting)
    if(i>=0)lane.reads.splice(i,1)
    waiting=null
  }
  function pump(){
    if(lane.writing)return
    if(!lane.next){
      while(!lane.writing&&lane.reads.length)lane.reads.shift()()
      return
    }
    const run=lane.next
    lane.next=null;lane.writing=true
    run()
  }
  function commit(task){
    let settled=false
    function release(ok){
      if(settled)return
      settled=true;lane.writing=false
      try{task.finish(ok)}finally{pump()}
    }
    try{
      storage.set({key:key,value:task.value,success:()=>{
        if(!task.verify||task.n!==revision)return release(true)
        // 只在读回与预期完全一致后允许发信。
        try{storage.get({key:key,default:'',success:raw=>release(raw===task.value),fail:()=>release(false)})}
        catch(e){release(false)}
      },fail:()=>release(false)})
    }catch(e){release(false)}
  }
  function write(value,done){
    stopWaiting()
    const n=++revision
    let finished=false,timer=null
    function finish(ok){
      if(finished||!done)return
      finished=true;clear(timer)
      if(n===revision)done(ok)
    }
    // 超时只通知调用方，不释放尚未完成的写入，防止它迟到覆盖清理结果。
    if(done)timer=schedule(()=>finish(false),2000)
    lane.next=()=>commit({n:n,value:value,verify:!!done,finish:finish})
    pump()
  }
  function drop(){write('')}
  function valid(v){
    if(v&&v.ticket!==undefined)return typeof v.ticket==='string'&&/^[a-f0-9]{64}$/.test(v.ticket)&&
      v.token===undefined&&v.pending===undefined&&v.recent===undefined&&v.target==='DOT'&&typeof v.expires==='number'&&
      v.expires>now()&&v.expires-now()<=180000
    return v&&typeof v.token==='string'&&/^[a-f0-9]{64}$/.test(v.token)&&
      (v.pending===undefined||typeof v.pending==='string'&&/^[a-f0-9]{24}$/.test(v.pending))&&
      (v.recent===undefined||v.pending===undefined&&typeof v.recent==='string'&&/^[a-f0-9]{24}$/.test(v.recent))&&
      (v.serverExpires===undefined||typeof v.serverExpires==='number'&&v.serverExpires>v.expires&&v.serverExpires-v.expires<=60000)&&
      typeof v.expires==='number'&&v.expires>now()&&v.expires-now()<=30*86400000&&v.target==='DOT'
  }
  function save(value,done){
    if(!valid(value)){drop();if(done)done(false);return}
    const record=value.ticket?{ticket:value.ticket,expires:value.expires,target:'DOT'}:{token:value.token,expires:value.expires,target:'DOT'}
    if(value.pending)record.pending=value.pending
    if(value.recent)record.recent=value.recent
    if(value.token&&value.serverExpires)record.serverExpires=value.serverExpires
    write(JSON.stringify(record),done)
  }
  function load(done){
    stopWaiting()
    const n=++revision
    let finished=false
    function finish(v){
      if(finished||n!==revision)return
      finished=true;clear(timer);stopWaiting()
      done(valid(v)?v:null)
    }
    const timer=schedule(()=>finish(null),1500)
    function read(){
      if(n!==revision||finished)return
      try{storage.get({key:key,default:'',success:raw=>{
        if(n!==revision||finished)return
        let v
        try{v=JSON.parse(raw)}catch(e){}
        finish(v)
        if(n===revision&&raw&&!valid(v))drop()
      },fail:()=>finish(null)})}catch(e){finish(null)}
    }
    if(lane.writing||lane.next){waiting=read;lane.reads.push(read)}
    else read()
  }
  return {load:load,save:save,drop:drop,close:()=>{revision++;stopWaiting()}}
}
