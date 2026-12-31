// Apps Script 不提供普通入站请求头，会话和设备凭证只放入 HTTPS POST 正文。
export default function googleTransport(endpoint,request,decode){
  function transport(o){
    const op=o.url.split('/').pop()
    const pairing=op==='pair'||op==='requestPin'||op==='claimPin'
    if(o.method!=='POST'||!pairing&&['resume','draft','cancel','confirm','list','status','letters','logout'].indexOf(op)===-1){
      o.fail();return
    }
    const auth=o.header.Authorization||''
    if(!pairing&&!/^Bearer [a-f0-9]{64}$/.test(auth)){o.fail();return}
    const message={op:op,body:JSON.parse(o.data),session:pairing?'':auth.slice(7)}
    let complete=false
    // 只把本地分类与合法状态码交给 UI，不回传异常正文、地址或会话。
    function fail(category){
      if(complete)return
      complete=true;o.fail(category)
    }
    request({url:endpoint,header:{'Content-Type':'application/json'},method:'POST',responseType:'text',
      data:JSON.stringify(message),fail:()=>fail('N01'),success:r=>{
        if(complete)return
        if(!r||!/^[1-5][0-9]{2}$/.test(String(r.code)))return fail('N02')
        if(Number(r.code)!==200)return fail('H'+r.code)
        if(typeof r.data!=='string'||!r.data)return fail('R01')
        if(r.data.indexOf('WD3START')<0)return fail('R02')
        if(r.data.indexOf('WD3STOP')<0)return fail('R03')
        let result
        try{result=decode(r.data)}catch(e){return fail('R04')}
        if(!result||result.op!==op||typeof result.code!=='number'||!/^[1-5][0-9]{2}$/.test(String(result.code)))return fail('R05')
        complete=true
        o.success({code:result.code,data:result.data})
      }})
  }
  transport.google=true
  return transport
}
