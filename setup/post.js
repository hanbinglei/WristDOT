// 与日常 Google 请求使用不同的入口，只有配置页引用此模块。
export default function makeSetupPost(origin,request,relay){
  const temporary=origin==='temporary'
  if(temporary)origin=''
  const post=(op,body,done,fail)=>{
    if(!origin||origin==='https://setup.invalid'||['start','poll','agree','cancel'].indexOf(op)<0)return fail(0)
    let complete=false
    function error(code){
      if(complete)return
      complete=true;fail(code)
    }
    request({url:origin+'/v1/'+op,method:'POST',header:{'Content-Type':'application/json'},
      responseType:'text',data:JSON.stringify(body),fail:()=>error(0),success:r=>{
        if(complete)return
        if(!r||Number(r.code)!==200)return error(r?Number(r.code):0)
        let value
        try{
          if(typeof r.data!=='string'||r.data.length>600)return error(0)
          value=JSON.parse(r.data)
        }catch(e){return error(0)}
        complete=true;done(value)
      }})
  }
  if(temporary&&relay)post.useRelay=()=>{origin=relay}
  if(temporary)post.setSite=label=>{
    origin=''
    if(typeof label!=='string'||!/^[a-z0-9][a-z0-9-]{0,61}[a-z0-9]$/.test(label)||label.indexOf('--')!==-1)return false
    origin='https://'+label+'.trycloudflare.com'
    return true
  }
  return post
}
