// 九键输入只读本地索引。按数字前缀取出有关音节，不把全部汉字拆成常驻对象。
export default function createKeyboard(text,max,title,draw,finish,leave){
  const letters=/*LETTERS*/
  const repeated=/*REPEATED*/
  const terms=/*TERMS*/
  const blends=/*MIXED*/
  const sounds=/*SOUNDS*/
  const links=/*LINKS*/
  let joined=[],pick=0,suggest='',more=false
  let offset=0,previous=[]
  const numberKeys=['1','2','3','4','5','6','7','8','9','英文','0','空格']
  const groups=['空格','abc','def','ghi','jkl','mno','pqrs','tuv','wxyz']
  let pos=text.length,mode=0,upper=false,seq='',panel='',list=[],start=0,syllable='',undo=null
  let options=[],keys=[],rows=[],choices=[],used=0,hitLimit=false
  let readings=[],take=0,restore=null
  let tail=false,partial='',layout=null
  let rowAt=1,column=0,found=false,prior=null,standard=true
  function hasSound(code){
    return code.length<=6&&letters[code.charCodeAt(0)&7].indexOf('|'+code+':')>=0
  }
  function wordGroup(code){
    return (code.charCodeAt(0)-50)*8+code.charCodeAt(1)-50
  }
  function hasPrefix(code){
    return code.length<2||terms[wordGroup(code)].indexOf('|'+code)>=0
  }
  function lookup(code,exact,brief){
    if(code.length>6)return []
    const table=letters[code.charCodeAt(0)&7]
    const prefix='|'+code+(exact?':':'')
    let at=table.indexOf(prefix),out=[]
    while(at>=0){
      const end=table.indexOf('|',at+1)
      const row=table.slice(at+1,end).split(':')
      out.push({p:row[1],chars:row[2]})
      // 只在已取得三个不同的首字后截停，首屏提示和候选顺序均不变。
      if(brief&&out.length===3&&row[2][0]!==out[0].chars[0]&&row[2][0]!==out[1].chars[0]&&out[0].chars[0]!==out[1].chars[0]){
        partial=code;break
      }
      at=table.indexOf(prefix,end)
    }
    return out
  }
  function words(code,source){
    if(code.length<2)return []
    const group=(source||terms)[wordGroup(code)]
    const at=group.indexOf('|'+code+':')
    return at<0?[]:group.slice(at+code.length+2,group.indexOf('|',at+1)).split(',')
  }
  function sound(word){
    const group=sounds[word.charCodeAt(0)&31]
    const at=group.indexOf('|'+word+':')
    return at<0?'':group.slice(at+word.length+2,group.indexOf('|',at+1))
  }
  function follow(word){
    const i=links.indexOf('|'+word+':')
    return i<0?[]:links.slice(i+4,links.indexOf('|',i+1)).split(',')
  }
  // 只连接键码完整匹配的词。简拼重码时用相邻词搭配排序，不读历史。
  function combine(){
    if(seq.length<4||text.length+4>max)return
    function join(left,right,cut,full){
      if(!left.length||!right.length)return
      for(let i=0;i<left.length&&joined.length<6;i++){
        const a=left[i]
        if(a.length!==2&&a.length!==4)continue
        const next=full?right.filter(w=>w.length===2):follow(a.slice(-2))
        for(let j=0;j<next.length&&joined.length<6;j++){
          const b=next[j]
          if(right.indexOf(b)<0)continue
          const value=a+b
          if(joined.every(x=>x.value!==value))joined.push({value:value,cut:cut})
        }
      }
    }
    if(seq.length===6&&text.length+6<=max){
      join(words(seq.slice(0,2)).filter(w=>w.length===2),words(seq.slice(2,4)),2)
      const left=joined.map(x=>x.value)
      joined=[]
      join(left,words(seq.slice(4)),2)
    }
    for(let n=2;n<=seq.length-2;n++){
      if(n===3||seq.length-n===3)continue
      const left=words(seq.slice(0,n)).filter(w=>w.length===2)
      if(left.length)join(left,words(seq.slice(n)),n,n>=4&&seq.length-n>=4)
    }
  }
  // 先留出完整的第二个音节。例如分工取 fen + gong，避免先吃掉 feng。
  function splitFirst(){
    let longest=0
    for(let n=Math.min(6,seq.length-1);n>0;n--){
      if(!hasSound(seq.slice(0,n)))continue
      if(!longest)longest=n
      if(hasSound(seq.slice(n))){longest=n;break}
    }
    if(longest){used=longest;rows=lookup(seq.slice(0,used),true)}
  }
  function match(split){
    offset=0;previous=[];tail=false;partial=''
    rowAt=1;column=0;found=false;standard=!split;prior=null
    choices=[];rows=[];used=seq.length;joined=[];pick=0
    if(!seq)return
    rows=lookup(seq,true)
    const ws=split?[]:words(seq)
    const extra=split||seq.length<3||seq.length>7||max-text.length<2?[]:words(seq,blends)
    if(split){
      splitFirst()
      if(!rows.length){rows=lookup(seq.slice(0,1),false);used=1}
    }
    if(!rows.length&&!ws.length&&!extra.length){
      if(!split)combine()
      if(joined.length){choices=[joined[0].value];return}
      rows=lookup(seq,false,true)
      // 连续输入时先提交左侧的完整音节，剩余键码继续组字。
      if(!rows.length&&!hasPrefix(seq)){
        splitFirst()
      }
    }
    if(ws.length&&seq.length>3)add(ws[0])
    if(rows.length)add(rows[0].chars.charAt(0))
    if(ws.length)add(ws[0])
    if(seq.length===2&&ws.length>1)add(ws[1])
    for(let i=1;i<ws.length;i++)add(ws[i])
    for(let i=0;i<extra.length;i++)add(extra[i])
    // 普通输入只需前三项。翻页、九格和改选时才补齐其余字。
    tail=rows.length>0
    extend(3)
  }
  function add(w){if(w&&w.length+text.length<=max&&choices.indexOf(w)<0)choices.push(w)}
  function completeRows(){
    if(partial){rows=lookup(partial,false);partial=''}
  }
  function extend(limit){
    if(!tail)return
    // 保留字表游标，横滑时只取下一批，九格展开时再计算总页数。
    if(limit&&choices.length>=limit)return
    if(partial&&limit!==3)completeRows()
    while(tail){
      if(rowAt===rows.length){
        if(partial)return
        if(rows.length>12||column&&!found||column===179){tail=false;return}
        column++;rowAt=0;found=false
      }
      const c=rows[rowAt++].chars.charAt(column)
      if(c){
        found=true
        // 已从首字之后开始遍历。仅对可能重复的字回查候选。
        if(text.length<max&&(repeated.indexOf(c)<0||choices.indexOf(c)<0))choices.push(c)
      }
      if(limit&&choices.length>=limit)return
    }
  }
  function separate(){
    const item=joined[pick]
    const prefix=seq.slice(0,item.cut)
    const word=item.value.slice(0,2)
    const first=[word].concat(words(prefix).filter(w=>w!==word&&w.length+text.length<=max))
    open('prefix',first)
  }
  function show(){
    suggest='';more=false
    const nums=mode===2&&!panel
    let hint=['九键拼音','分组英文','数字'][mode],switcher=mode===2?'中文':'编辑'
    let eraseText='退格',doneText='完成'
    options=[];keys=[] // 新面板不继承上一页键值
    if(panel){
      const count=Math.max(1,Math.ceil(list.length/9))
      keys=list.slice(start,start+9)
      hint=panel==='prefix'?'先选前词 · 保留后码':panel==='language'?'选择输入方式':panel==='filter'?'选拼音':panel==='edit'?'移动光标或改字':panel==='alpha'?'选字母':syllable||'选字'
      options=[panel==='all'&&rows.length?'拼音':panel==='chars'&&readings.length>1?'拼音':panel==='filter'?'读音':'选项',String(1+Math.floor(start/9))+'/'+count,'返回']
      if(panel==='prefix')options[0]='单字'
      if(panel==='links')hint='接在「'+text.slice(-2)+'」后面'
      if(panel==='replace')hint='替换「'+text.slice(-2)+'」'
      switcher='';doneText=''
    }else if(nums){
      keys=numberKeys
    }else if(mode===1){
      options=['中文',upper?'小写':'大写','数字']
    }else{
      if(seq){
        hint=seq.length>8?seq.slice(0,8)+'…':seq
        if(used<seq.length)hint=seq.slice(0,used)+'·'+seq.slice(used,used+5)
        if(offset)hint+='  第 '+(previous.length+1)+' 批'
        else if(!joined.length){
          let spell=''
          for(let i=0;i<3&&i<choices.length;i++){
            if(choices[i].length<=1)continue
            const py=sound(choices[i])
            if(py)spell=(i&&rows.length?rows[0].p+' / ':'')+py
            break
          }
          if(!spell)for(let i=0;i<3&&i<rows.length;i++)spell+=(i?' ':'')+rows[i].p
          hint+='  '+(spell||(choices.length?'词语':hasPrefix(seq)?'继续输入':'请退格'))
          if(hint.length>19)hint=hint.slice(0,18)+'…'
        }
        options=choices.slice(offset,offset+3)
        if(options.some(w=>w.length>2))options=options.slice(0,options[0].length>=4||options[1]&&options[1].length>=4?1:2)
        switcher=rows.length?'拼音':'拆分';doneText=''
        if(joined.length){
          const cut=joined[pick].cut
          const code=seq.length>12?seq.slice(0,5)+'…'+seq.slice(-5):choices[0].length===6?seq.slice(0,2)+'·'+seq.slice(2,4)+'·'+seq.slice(4):seq.slice(0,cut)+'·'+seq.slice(cut)
          hint=code+(joined.length>1?'  '+(pick+1)+'/'+joined.length:'  连拼')
          switcher=joined.length>1?'换词':'拆分'
        }
      }else options=['中文','英文','数字']
    }
    if(!panel&&!seq){
      if(hitLimit||text.length>=max)hint='上限 '+max+' 字'
      else if(text)hint=(mode===0?'横滑移光标':hint)+'  '+text.length+'/'+max
      else if(title&&mode===0)hint=title
    }
    const left=Math.max(0,Math.min(pos-5,text.length-9))
    const typed=text?text.slice(left,pos)+'│'+text.slice(pos,left+9):'输入文字'
    const pad=!panel&&!nums
    const reselect=!!(pad&&!seq&&mode===0&&undo&&undo.code&&pos===undo.end)
    if(reselect&&pos===text.length&&text.length+2<=max&&pos-undo.pos>=2){
      const wordsAfter=follow(text.slice(-2))
      suggest=wordsAfter[0]||''
      more=wordsAfter.length>1
      if(more)hint='更多联想 '+wordsAfter.length+'  ›    '+text.length+'/'+max
    }
    // 数字键盘、选字面板和九键相互独立。相同布局复用键帽数组。
    if(pad){
      const first=mode===1?(upper?'小写':'大写'):seq&&!choices.length?'清码':'选择'
      const zero=mode===0&&seq?first:'空格'
      if(!layout||layout.first!==first||layout.zero!==zero){
        const labels=groups.map((k,i)=>!i?zero:mode===0?String(i+1)+' '+k:upper?k.toUpperCase():k)
        const caps=groups.map((k,i)=>!i?first:mode===0||upper?k.toUpperCase():k)
        const tiles=layout&&layout.first===first?layout.tiles:caps.map((label,i)=>({label:label,num:i&&mode===0?String(i+1):''}))
        layout={first:first,zero:zero,keys:labels,caps:caps,tiles:tiles}
      }
      keys=layout.keys
    }
    const filterText=panel&&['拼音','单字'].indexOf(options[0])>=0?options[0]:''
    draw({typing:true,menu:false,card:false,typed:typed,hint:hint,keys:keys,options:options,normal:nums,
      filterText:filterText,counter:panel&&list.length>9?options[1]:'',panelBack:!!panel&&panel!=='edit',
      regular:!seq,compact:!!seq,more:more,
      hasText:!!text,placeholder:!text,pad:pad,caps:pad?layout.caps:[],tiles:pad?layout.tiles:[],language:mode===1?'英':'中',composing:!!seq,blank:!seq&&!reselect,reselect:reselect,suggest:suggest,hasSuggest:!!suggest,soloAgain:reselect&&!suggest,hasCandidates:pad&&!!seq&&!!options.length,
      noCandidates:!!seq&&!options.length,utility:seq?'清码':'123',middle:seq?switcher:'编辑',
      letters:!!panel,numbers:nums,switcher:switcher,eraseText:eraseText,doneText:doneText,small:!!panel})
  }
  function open(name,values){
    if(name==='all')extend()
    if(!values.length)return
    panel=name;start=0;list=values;show()
  }
  function closePanel(){panel='';list=[];start=0;syllable='';readings=[];take=0}
  function remember(){undo={text:text,pos:pos}}
  function insert(value){
    if(text.length+value.length>max){hitLimit=true;return show()}
    restore=null
    remember()
    if(mode===0&&seq&&seq.length===used){
      undo.code=seq;undo.end=pos+value.length
      // 只留本次选词的位置。重算候选，不保留另一份词表。
      undo.offset=offset;undo.pages=previous;undo.pick=pick
      if(panel==='all')undo.grid=start
      if(panel==='links'||panel==='replace')undo.fromLinks=true
    }
    text=text.slice(0,pos)+value+text.slice(pos);pos+=value.length
    seq=seq.slice(used);hitLimit=false;closePanel();match();show()
  }
  function filter(){
    if(!rows.length)return
    completeRows()
    // 有多种合法分法时，让用户自己选首音。仅在展开时计算其余分法。
    readings=rows.slice()
    for(let n=Math.min(6,seq.length-1);n>0;n--){
      if(n===used||!hasSound(seq.slice(n)))continue
      const other=lookup(seq.slice(0,n),true)
      for(let i=0;i<other.length;i++)readings.push(other[i])
    }
    if(readings.length===1){syllable=rows[0].p;take=used;return open('chars',rows[0].chars.split(''))}
    open('filter',readings.map(r=>r.p))
  }
  function edit(){
    if(seq||panel)return
    open('edit',['开头','左移','右移','末尾','退格','删后','空格','撤销','返回'])
  }
  function change(k){
    if(k==='开头')pos=0
    if(k==='末尾')pos=text.length
    if(k==='左移')pos=Math.max(0,pos-1)
    if(k==='右移')pos=Math.min(text.length,pos+1)
    if(k==='退格'&&pos){remember();text=text.slice(0,pos-1)+text.slice(pos);pos--}
    if(k==='删后'&&pos<text.length){remember();text=text.slice(0,pos)+text.slice(pos+1)}
    if(k==='空格')return insert(' ')
    if(k==='撤销'&&undo){text=undo.text;pos=undo.pos;undo=null}
    if(k==='返回')closePanel()
    hitLimit=false;show()
  }
  function choose(i){
    const k=options[i]
    if(!k)return
    if(panel){
      if(i===0&&panel==='prefix'){closePanel();match(true);return show()}
      if(i===0&&k==='拼音')return filter()
      if(i===1&&list.length>9)return act('done')
      if(i===2){closePanel();show()}
      return
    }
    if(!seq){
      if(mode===1&&i===1)upper=!upper
      else mode=i
      return show()
    }
    insert(k)
  }
  function key(i){
    const k=keys[i]
    if(!k)return
    if(panel==='language'){mode=i;closePanel();return show()}
    if(panel==='edit')return change(k)
    if(panel==='links'||panel==='replace'){
      // 改选时先保留原文，点中替代词才改最后两个字。
      if(panel==='replace'){text=undo.text;pos=undo.pos}
      return completeWord(k)
    }
    if(panel==='prefix'){used=joined[pick].cut;return insert(k)}
    if(panel==='filter'){
      syllable=k
      take=start+i<rows.length?used:k.length
      return open('chars',readings[start+i].chars.split(''))
    }
    // 只在点中汉字后提交分界，收起选字页时仍可沿用原来的键码。
    if(panel==='chars')used=take
    if(!panel&&mode===2&&i===9){mode=1;return show()}
    if(panel||mode===2)return insert(k==='空格'?' ':k)
    if(i===0){
      if(seq){
        if(joined.length)return separate()
        if(choices.length)return open('all',choices)
        restore=null;seq='';match();return show()
      }
      return insert(' ')
    }
    if(mode===1)return open('alpha',k.split(''))
    if(text.length>=max){hitLimit=true;return show()}
    if(seq.length>=16)return
    // 保留上一键的短候选，连续输入后删一键直接恢复。选字、拆分或清码后重算。
    const saved=seq&&standard&&!offset&&!pick&&rows.length<=12&&choices.length<=12?
      {seq:seq,used:used,rows:rows,choices:choices,joined:joined,tail:tail,partial:partial,
       rowAt:rowAt,column:column,found:found}:null
    restore=null;seq+=String(i+1)
    match();prior=saved;show()
  }
  function browse(delta){
    if(panel){
      const next=start+delta*9
      if(next>=0&&next<list.length){start=next;show()}
      return
    }
    if(!seq||!choices.length)return
    if(joined.length){
      if(!joined[pick+delta])return
      pick+=delta;choices=[joined[pick].value]
    }else if(delta>0){
      extend(offset+options.length+3)
      if(offset+options.length>=choices.length)return
      previous.push(offset);offset+=options.length
    }else{
      if(!previous.length)return
      offset=previous.pop()
    }
    show()
  }
  function move(delta){
    if(panel||seq||!text)return
    const next=Math.max(0,Math.min(text.length,pos+delta))
    if(next===pos)return
    pos=next;hitLimit=false;show()
  }
  function completeWord(word){
    seq=sound(word).split(' ').map(p=>'22233344455566677778889999'.charAt(p.charCodeAt(0)-97)).join('')
    used=seq.length
    return insert(word)
  }
  function act(a){
    if(a==='more'){
      if(more)return open('links',follow(text.slice(-2)))
      return
    }
    if(!panel&&mode!==2){
      if(a==='suggest'&&suggest)return completeWord(suggest)
      if(a==='reselect'&&!seq&&mode===0&&undo&&undo.code&&pos===undo.end){
        if(undo.fromLinks)return open('replace',follow(undo.text.slice(-2)))
        const saved=undo
        // 浏览改选时不丢原词。改码、清码或选定替换词后才放弃这份快照。
        restore={text:text,pos:pos,undo:saved}
        text=saved.text;pos=saved.pos;seq=saved.code;undo=null
        hitLimit=false;match()
        if(saved.grid>=0)extend()
        else if(saved.offset)extend(saved.offset+3)
        if(joined[saved.pick]){
          pick=saved.pick;choices=[joined[pick].value]
        }else if(saved.offset&&saved.offset<choices.length){
          offset=saved.offset;previous=saved.pages.slice()
        }
        if(saved.grid>=0&&saved.grid<choices.length){
          panel='all';list=choices;start=saved.grid
        }
        return show()
      }
      if(a==='utility'){if(seq){restore=null;seq='';match()}else mode=2;return show()}
      if(a==='language'){
        if(joined.length)return separate()
        if(seq)return rows.length?filter():open('all',choices)
        mode=mode===1?0:1;return show()
      }
      if(a==='select'){
        if(seq)return key(0)
        if(mode===1){upper=!upper;return show()}
        return open('language',['中文','英文','数字'])
      }
      if(a==='space'&&!seq)return insert(' ')
    }
    if(a==='edit')return edit()
    if(a==='back'){
      if(panel){closePanel();show()}
      else if(seq){
        if(restore){text=restore.text;pos=restore.pos;undo=restore.undo;restore=null}
        seq='';hitLimit=false;match();show()
      }
      else leave(text)
      return true
    }
    if(panel){
      if(a==='erase')closePanel()
      else if(a==='mode'||a==='done'){
        const pages=Math.ceil(list.length/9)
        if(pages===1)return
        start=((Math.floor(start/9)+(a==='mode'?-1:1)+pages)%pages)*9
      }
      return show()
    }
    if(a==='erase'){
      if(!seq)return change('退格')
      restore=null;seq=seq.slice(0,-1)
      if(prior&&prior.seq===seq){
        rows=prior.rows;choices=prior.choices;used=prior.used;joined=prior.joined
        tail=prior.tail;partial=prior.partial;rowAt=prior.rowAt;column=prior.column;found=prior.found
        prior=null;standard=true;offset=0;previous=[];pick=0
      }else match()
    }
    if(a==='mode'){
      if(joined.length){
        if(joined.length===1)return separate()
        pick=(pick+1)%joined.length;choices=[joined[pick].value];return show()
      }
      if(seq&&rows.length)return filter()
      if(seq){match(true)}
      else if(mode===2)mode=0
      else return edit()
    }
    if(a==='done'){
      if(seq){if(options.length)return insert(options[0]);return}
      const clean=text.trim().replace(/ +/g,' ')
      if(clean)return finish(clean)
    }
    show()
  }
  return {act:act,key:key,choose:choose,show:show,browse:browse,move:move}
}
