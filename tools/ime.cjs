const fs=require('node:fs')
const read=p=>fs.readFileSync(p,'utf8')
const keypad=s=>s.split('').map(c=>'22233344455566677778889999'[c.charCodeAt(0)-97]).join('')
function dictionary(){
  const table=JSON.parse(read('client/pinyin.json'))
  const reading=new Map()
  for(const [py,row] of Object.entries(table))for(const c of row)reading.set(c,py)
  if(reading.size!==6763)throw Error('字表不完整')
  const overrides='ci词次此辞刺磁瓷慈雌 huo或活火货获伙霍 re热惹 se色涩瑟塞 ai爱哎矮唉埃挨哀碍癌 an安按案暗岸俺庵 ba把吧八爸巴罢拔霸 mi米密迷秘弥蜜谜觅弥 wu无五物务午屋误武勿舞雾乌吾悟 wo我窝握卧沃 wen问文闻温稳纹雯吻蚊 yun云运晕允韵孕匀韵蕴 yi一以已意义译易亿衣医议艺依移疑亦伊忆异益宜仪椅姨遗役翼毅乙 yin因音引银印饮阴隐吟殷尹 si四思死司似丝私撕斯寺嗣 ting听停挺厅庭亭廷艇汀 sheng生声省胜升剩圣盛绳牲甥 ji几机记计己及即级集极际鸡基系寄技急纪继激积籍既济季击吉祭剂 qi起期其气七器齐奇企骑旗弃启汽妻棋契泣 jiao叫教交较角脚焦觉胶缴校娇 di地第低底弟帝递敌滴的笛抵堤迪 jue觉决绝角掘爵诀 xiao小笑校消效晓销肖削孝萧 dian点电店典垫殿颠碘 li里理力利李离立例礼历丽粒黎厉璃励历 bi比必笔毕币闭避鼻壁彼逼碧秘 xian先现线限显鲜县险仙闲献衔贤 nian年念粘碾 niang娘酿 gao高告搞稿糕膏 gan敢感干赶甘肝杆 qing请情清轻青庆晴倾擎 de的得地 le了乐 zhe这者着折哲浙遮辙 zhao找照着招朝赵 guo过国果 ge个各歌哥格隔 zai在再载灾仔 shi是时事十使试市室式世石识师实食示视始士诗失适势史 du读度独都毒渡堵杜督 dou都豆斗抖 na那哪拿纳 ne呢哪 ni你拟泥尼妮逆倪 wo我握窝卧沃 hao好号浩豪毫耗昊郝皓 ma吗妈马嘛码麻骂玛 ta他她它塔踏塌 yu于与雨语鱼预育遇域余玉欲宇羽愈予渔舆狱 xing行型性姓星醒兴形幸 hang行航巷 chang长常场尝唱厂昌畅 zhang张长章涨账掌仗帐障 huan还换环欢缓患幻唤 hai还海害孩咳嗨 he和喝合河何盒核贺荷呵赫 dei得 zhong中种重终钟众忠仲 chong重冲充虫宠崇 yue月越约阅乐跃岳 yao要药摇咬腰邀遥钥 qie切且茄窃怯 jia家加价假架佳驾夹甲嫁嘉贾茄 qu去取区曲趣渠驱 zuo做作坐左昨座佐 shuo说数硕 shu书数树输术属熟束述鼠蜀 lv绿旅吕率律虑铝驴滤履 nv女钕 lve略掠 nve虐疟 shen什身深神申审沈甚伸慎婶 zhi只知之指直制至质值支址置志治织智纸职止致执 zeng增曾赠 ceng层曾蹭 bian边变便编遍辩卞 pian片篇偏便骗 mei没每美妹梅眉魅煤枚 mo莫末模默摸磨墨没魔 me么 chao超朝潮炒抄吵钞 dan但单担蛋丹胆淡旦耽 shan山善闪删衫单扇 han汉含韩喊寒汗函翰 kan看砍刊堪侃勘坎 zhu住主注助祝著猪朱竹筑驻术 zhuo桌着捉卓浊酌琢 xue学雪血穴削薛 xie些写谢鞋协解血斜 xun讯询寻训巡迅勋循熏'.split(' ')
  const rank='的了我你是他在有这不就好都也要没到还个吗看和她说去会那啊来想能再对发时给很吧一下先回上等多过用点做今天知道进出明事后个里当可生手工作起现把问打吃家见找听车写两开最从地中大着么得小自请让同样日问题完爱收谢话哪长时新只间已正关心快前边所以好接查理应行如务需几别些确太正分改记本放种机然意息信帮说晚早提醒没水度睡你再苹果'
  const order=c=>rank.indexOf(c)<0?999:rank.indexOf(c)
  const lists={}
  for(const [py,row] of Object.entries(table))lists[py]=[...row].sort((a,b)=>order(a)-order(b)).join('')
  for(const entry of overrides){
    const [,py,chars]=/^([a-z]+)(.+)$/.exec(entry)
    lists[py]=[...new Set(chars+(lists[py]||''))].join('')
  }
  const entries=Object.entries(lists).sort((a,b)=>order(a[1][0])-order(b[1][0]))
  const letters=entries.map(([p,s])=>'|'+keypad(p)+':'+p+':'+s).join('')+'|'
  const words=new Map(),sounds=[]
  function put(key,value){if(!words.has(key))words.set(key,new Set());words.get(key).add(value)}
  const special={
    '睡觉':'shui jiao',
    '地铁':'di tie',
    '地点':'di dian',
    '类似':'lei si',
    '相似':'xiang si',
    '读音':'du yin',
    '语气':'yu qi',
    '店长':'dian zhang',
    '听起来':'ting qi lai',
    '怎么样':'zen me yang',
    '为什么':'wei shen me',
    '名字':'ming zi',
    '说的':'shuo de',
    '发音':'fa yin',
    '听见':'ting jian',
    '行业':'hang ye',
    '哪个':'na ge',
    '什么':'shen me',
    '这个':'zhe ge',
    '怎么':'zen me',
    '意思':'yi si',
    '词语':'ci yu',
    '一会儿':'yi hui er',
    '日语':'ri yu',
    '觉得':'jue de',
    '重新':'chong xin',
    '重复':'chong fu',
    '音乐':'yin yue',
    '快乐':'kuai le',
    '银行':'yin hang',
    '回家':'hui jia',
    '了解':'liao jie',
    '时间':'shi jian',
    '好了':'hao le',
    '输入法':'shu ru fa',
    '谁':'shei',
    '什么时候':'shen me shi hou',
    '提醒':'ti xing',
    '地址':'di zhi',
    '结果':'jie guo',
    '钥匙':'yao shi',
    '出发':'chu fa',
    '发送':'fa song',
    '可以':'ke yi',
    '开会':'kai hui',
    '消息':'xiao xi',
    '东西':'dong xi',
    '回复':'hui fu'
  }
  for(const word of new Set(read('client/words.txt').trim().split(/\s+/))){
    const py=special[word]?special[word].split(' '):[...word].map(c=>reading.get(c))
    if(py.some(x=>!x))throw Error('缺少注音 '+word)
    sounds.push('|'+word+':'+py.join(' '))
    put(keypad(py.map(p=>p[0]).join('')),word)
    if(py.join('').length<=16)put(keypad(py.join('')),word)
  }
  // 用户主要用短词提问。固定公开词序，不学习私人输入。
  const common='什么 意思 这个 中文 解释 名字 区别 读音 英文 缩写 发音 含义 表达 怎么 哪个 为什么 词语 定义 例子 说法 写法 用法 理解 代表 场景 口语 语气 情况 日语 语言 问题'.split(' ')
  function priority(w){const i=common.indexOf(w);return i===-1?999:i}
  const terms=[...words].map(([k,v])=>'|'+k+':'+[...v].sort((a,b)=>priority(a)-priority(b)).join(',')).join('')+'|'
  const vocab=new Set(read('client/words.txt').trim().split(/\s+/))
  const links=read('client/links.txt').trim().split(/\r?\n/).map(line=>{
    const [head,...tail]=line.split(/\s+/)
    for(const w of [head,...tail])if(w.length!==2||!vocab.has(w))throw Error('缺少双字词 '+w)
    return '|'+head+':'+tail.join(',')
  }).join('')+'|'
  return {letters,terms,sounds:sounds.join('')+'|',links}
}
// 构建时按首键或首字分桶。桶内保持原顺序，手环无需展开整份词典。
function buckets(raw,mask){
 const groups=Array(mask+1).fill('|')
 for(const row of raw.split('|'))if(row)groups[row.charCodeAt(0)&mask]+=row+'|'
 return groups
}
// 按原先「首字全拼、次字全拼」两轮匹配的顺序生成混拼候选。
function mixedIndex(d){
 const initials=d.terms.split('|').filter(row=>/^\d{2}:/.test(row))
 const py=new Map(d.sounds.split('|').filter(Boolean).map(row=>row.split(':')))
 const result=new Map()
 for(const side of [0,1])for(const row of initials){
   const [digits,words]=row.split(':')
   for(const w of words.split(',')){
     if(w.length!==2)continue
     const part=keypad(py.get(w).split(' ')[side])
     const code=side?digits[0]+part:part+digits[1]
     if(code.length<3||code.length>7)continue
     if(!result.has(code))result.set(code,new Set())
     result.get(code).add(w)
   }
 }
 return [...result].map(([code,words])=>'|'+code+':'+[...words].join(',')).join('')+'|'
}
// 词和混拼至少有两键。按前两键分组，保留每组里的原词序。
function wordBuckets(raw){
 const groups=Array(64).fill('|')
 for(const row of raw.split('|'))if(row){
   if(!/^[2-9]{2}/.test(row))throw Error('词码至少需要两键')
   const index=(row.charCodeAt(0)-50)*8+row.charCodeAt(1)-50
   groups[index]+=row+'|'
 }
 return groups
}
function segments(){
 const d=dictionary()
 return {letters:buckets(d.letters,7),terms:wordBuckets(d.terms),mixed:wordBuckets(mixedIndex(d)),sounds:buckets(d.sounds,31),links:d.links}
}
// 普通字只在一个音节中出现。多音字和可能与单字词碰撞的字才需要去重。
function repeatedChars(letters,terms){
 const seen=new Set(),repeated=new Set()
 for(const group of letters)for(const row of group.split('|'))if(row){
   for(const c of row.split(':')[2]){
     if(seen.has(c))repeated.add(c)
     seen.add(c)
   }
 }
 for(const group of terms)for(const row of group.split('|'))if(row){
   for(const word of row.split(':')[1].split(','))if(word.length===1)repeated.add(word)
 }
 return [...repeated].join('')
}
function keyboard(){
 const {letters,terms,sounds,links,mixed}=segments()
 return read('client/keyboard.js').replace('export default ','').replace('/*REPEATED*/',()=>JSON.stringify(repeatedChars(letters,terms))).replace('/*LETTERS*/',()=>JSON.stringify(letters)).replace('/*TERMS*/',()=>JSON.stringify(terms)).replace('/*MIXED*/',()=>JSON.stringify(mixed)).replace('/*SOUNDS*/',()=>JSON.stringify(sounds)).replace('/*LINKS*/',()=>JSON.stringify(links))
}
function logic(){return read('client/logic.js').replace('/*IME*/',keyboard)}
module.exports={dictionary,keyboard,logic,keypad,segments}
