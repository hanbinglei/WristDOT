// 只从 HTML 取静态数据段，不执行 HTML、脚本或跳转。
export default function decodeGoogle(raw){
  if(typeof raw!=='string'||raw.length>130000)throw Error('返回大小或类型异常')
  const start='WD3START',end='WD3STOP'
  const i=raw.indexOf(start)
  const j=raw.indexOf(end,i+start.length)
  if(i===-1||j===-1||raw.indexOf(start,i+start.length)!==-1||j-i>8250)throw Error('响应缺失或不唯一')
  const data=raw.slice(i+start.length,j)
  if(!data||data.length%4===1||!/^[a-zA-Z0-9_-]+$/.test(data))throw Error('编码错误')
  const chars='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
  let form='',text='',bits=0,acc=0
  for(let k=0;k<data.length;k++){
    acc=(acc<<6)|chars.indexOf(data.charAt(k))
    bits+=6
    if(bits>=8){
      bits-=8
      const byte=(acc>>bits)&255
      // 每满 64 字节，在下一个 UTF-8 字符起点前解码，最多额外容纳 3 个续字节。
      if(form.length>=192&&(byte&192)!==128){
        text+=decodeURIComponent(form)
        form=''
      }
      if(form.length>=201)throw Error('编码错误')
      form+='%'+(byte<16?'0':'')+byte.toString(16)
      acc&=(1<<bits)-1
    }
  }
  if(acc!==0)throw Error('无效数据')
  return JSON.parse(text+decodeURIComponent(form))
}
