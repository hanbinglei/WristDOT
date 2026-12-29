const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm')
const {keyboard,logic,keypad}=require('../tools/ime.cjs')
const factory=vm.runInNewContext('('+keyboard()+')')
function setup(seed='',max=24){
 const k={result:null}
 const app=factory(seed,max,'',v=>k.v=v,v=>k.result=v,()=>k.left=true)
 app.show()
 k.key=value=>{const i=k.v.keys.indexOf(value);assert.ok(i>=0,'键盘缺少 '+value+' '+k.v.keys);app.key(i)}
 k.option=value=>{const i=k.v.options.indexOf(value);assert.ok(i>=0,'候选缺少 '+value+' '+k.v.options);app.choose(i)}
 k.digits=code=>{for(const c of code)app.key(+c-1)}
 k.do=app.act
 k.browse=app.browse
 k.move=app.move
 return k
}
test('候选向前向后滑动，首选、剩余键码和连拼同步更新',()=>{
 const k=setup();k.digits('76')
 const first=k.v.options.join()
 k.browse(-1);assert.equal(k.v.options.join(),first)
 k.browse(1);assert.equal(k.v.options[0],'屏幕')
 k.browse(-1);assert.equal(k.v.options.join(),first)
 k.browse(1);k.do('done');assert.equal(k.v.typed,'屏幕│')
 k.digits('7697');assert.equal(k.v.options[0],'什么意思')
 k.browse(1);k.browse(1);assert.equal(k.v.options[0],'什么语气')
 k.browse(-1);k.do('done');assert.equal(k.v.typed,'屏幕什么意思│')
 const b=setup();b.digits('2');b.browse(1);b.browse(1);assert.equal(b.v.options.length,1)
 b.digits('3');assert.ok(!b.v.hint.includes('第 2 批'))
})
test('改选回到原候选批次，仍可向前翻，连拼换词也保留位置',()=>{
 const k=setup()
 k.digits('76');k.browse(1);k.browse(1)
 const batch=k.v.options.join()
 k.do('done');k.do('reselect')
 assert.equal(k.v.options.join(),batch)
 k.browse(-1);assert.equal(k.v.options[0],'屏幕')
 k.browse(-1);k.option('什么')
 k.digits('7697');k.do('mode');k.option('什么语气')
 k.do('reselect');assert.equal(k.v.options[0],'什么语气')
 k.browse(-1);k.option('什么意思');k.do('done')
 assert.equal(k.result,'什么什么意思')
})
test('九格第二页点错后改选仍在第二页，收起后原来的候选条不变',()=>{
 const k=setup()
 k.digits('76');k.browse(1);k.do('select');k.browse(1)
 const page=k.v.keys.join()
 k.key(k.v.keys[1]);k.do('reselect')
 assert.equal(k.v.keys.join(),page)
 assert.equal(k.v.counter,'2/3')
 k.do('back');k.option('屏幕');k.do('done');assert.equal(k.result,'屏幕')
})
test('滑动光标不改字，保护键码、展开面板与两端，支持中间补字',()=>{
 const k=setup('前后')
 k.move(3);assert.equal(k.v.typed,'前后│')
 k.move(-3);assert.equal(k.v.typed,'│前后')
 k.move(1);assert.equal(k.v.typed,'前│后')
 k.digits('76');k.move(-1);k.option('什么')
 assert.equal(k.v.typed,'前什么│后')
 k.move(1);assert.equal(k.v.reselect,false)
 k.do('edit');k.move(-1);k.key('返回');assert.equal(k.v.typed,'前什么后│')
 k.do('utility');k.move(-1);k.key('1')
 k.do('done');assert.equal(k.result,'前什么1后')
})
test('空白键盘直达，不预设回复、提醒内容和日语按键',()=>{
 const s=logic()
 assert.doesNotMatch(s,/请告诉我进度|好的，稍后回复|查看进度|自己写|日语键盘|\/\*IME\*\//)
 assert.doesNotMatch(keyboard(),/storage\.|fetch\(|console\.|XMLHttpRequest/)
})
test('完整遍历 GB2312 一级与二级字表，验证每组拼音筛选和翻页后都能找到原字',()=>{
 const table=require('../client/pinyin.json')
 const found=new Set()
 for(const [p,chars] of Object.entries(table)){
   const k=setup()
   k.digits(keypad(p));k.do('mode')
   if(k.v.hint==='选拼音'){
     for(let n=0;n<15&&!k.v.keys.includes(p);n++)k.do('done')
     k.key(p)
   }
   assert.equal(k.v.hint,p)
   const pages=+k.v.options[1].split('/')[1],values=[]
   for(let j=0;j<pages;j++){values.push(...k.v.keys);k.do('done')}
   for(const c of chars){assert.ok(values.includes(c),p+'缺少'+c);found.add(c)}
 }
 assert.equal(found.size,6763)
})
test('完整手打一个问题，不自动补充措辞',()=>{
 const k=setup()
 k.digits(keypad('zhege'));k.option('这个')
 k.digits(keypad('ci'));k.do('mode');k.key('ci');k.key('词')
 k.digits(keypad('shenme'));k.option('什么')
 k.digits(keypad('yisi'));k.option('意思');k.do('done')
 assert.equal(k.result,'这个词什么意思')
})
test('拼音与简拼使用同一个词，英文可混合大写、数字和空格',()=>{
 for(const code of ['jd','jindu']){
   const k=setup()
   k.digits(keypad(code));k.option('进度')
   k.option('英文');k.option('大写');k.key('ABC');k.key('B')
   k.option('小写');k.key('abc');k.key('a')
   k.option('数字');k.key('空格');k.key('0');k.key('9');k.do('mode');k.do('done')
   assert.equal(k.result,'进度Ba 09')
 }
})
test('连续多音节选字后保留未消费的键码，使用退格只删除未选的拼音',()=>{
 const k=setup()
 k.digits('962464');k.option('我');k.option('爱你')
 k.digits('426');k.do('erase');k.do('back');k.do('done')
 assert.equal(k.result,'我爱你')
})
test('陌生词连打优先让后半段也有完整读音，不吞掉下一音节的首字母',()=>{
 const k=setup()
 k.digits(keypad('fengong'));assert.ok(k.v.hint.startsWith('336·4664'))
 k.option('分');assert.equal(k.v.typed,'分│')
 k.option('工');k.do('done');assert.equal(k.result,'分工')
})
test('一个键码可有多种分法，按选中的拼音留码，取消筛选不改变原分法',()=>{
 const k=setup('前后')
 k.do('edit');k.key('左移');k.key('返回')
 k.digits(keypad('baoguan'));const initial=k.v.hint
 k.do('mode');assert.ok(k.v.keys.includes('bang'));k.key('bao')
 k.do('back');assert.equal(k.v.hint,initial)
 k.do('mode');k.key('bao')
 if(!k.v.keys.includes('报'))k.do('done')
 k.key('报');assert.ok(k.v.hint.startsWith('4826'))
 k.option('关');k.do('done');assert.equal(k.result,'前报关后')
})
test('连续拼音与整词重码时可拆开选搬货，先选字前不改动草稿',()=>{
 const k=setup()
 k.digits(keypad('banhuo'));assert.ok(k.v.options.includes('包裹'))
 k.do('mode');assert.equal(k.v.hasText,false)
 k.do('mode');k.key('ban');k.key('搬')
 assert.ok(k.v.hint.startsWith('486'))
 k.do('mode');k.key('huo');k.key('货');k.do('done')
 assert.equal(k.result,'搬货')
})
test('同一读音面板切换分界，短拼音补选和不完整首码都只消费已输入的键',()=>{
 const k=setup()
 k.digits(keypad('chuna'));k.do('mode');k.key('chun');k.option('拼音');k.key('chu');k.key('出')
 assert.ok(k.v.hint.startsWith('62'))
 k.do('mode');k.key('na');k.key('纳');k.do('done');assert.equal(k.result,'出纳')
 const q=setup()
 q.digits('55555555');q.do('mode');q.do('mode');q.key('le');q.key('了')
 assert.equal(q.v.typed,'了│');assert.ok(q.v.hint.startsWith('5555555 '))
})
test('光标从中间插入，错误删除可以撤销，空稿不能提交',()=>{
 const k=setup('你好吗')
 k.do('edit');k.key('左移');k.key('删后');k.key('撤销');k.key('返回')
 k.option('数字');k.key('7');k.do('done')
 assert.equal(k.result,'你好7吗')
 const b=setup();b.do('done');assert.equal(b.result,null)
})
test('上限、满稿退格重输、待选候选按完成不会偷偷提交',()=>{
 const k=setup('测'.repeat(23))
 k.digits('64');assert.ok(!k.v.options.includes('你好'));k.do('done')
 assert.equal(k.result,null);k.key('空格');k.do('erase');k.digits('426');k.option('好');k.do('done')
 assert.equal(k.result,'测'.repeat(23)+'好')
})
test('改选恢复原简拼与中间光标，不必重按数字键，后续编辑不会覆盖新字',()=>{
 const k=setup('前后')
 k.do('edit');k.key('左移');k.key('返回')
 k.digits('97')
 const before=Array.from(k.v.options)
 k.option('意思');assert.equal(k.v.typed,'前意思│后');assert.equal(k.v.reselect,true)
 k.do('reselect');assert.equal(k.v.typed,'前│后');assert.deepEqual(Array.from(k.v.options),before)
 k.option('意思');k.do('space');assert.equal(k.v.reselect,false)
 k.do('reselect');k.do('done');assert.equal(k.result,'前意思 后')
})
test('改选浏览后系统返回保留刚选词、光标与再次改选入口',()=>{
 const a=setup();a.digits('76');a.option('什么');a.do('suggest')
 a.do('reselect');a.browse(1);a.do('back')
 assert.equal(a.v.typed,'什么意思│');assert.equal(a.v.reselect,true)
 a.do('reselect');a.do('back');a.do('done');assert.equal(a.result,'什么意思')
 const b=setup('前后');b.move(-1);b.digits('97');b.option('意思')
 b.do('reselect');b.do('back');assert.equal(b.v.typed,'前意思│后')
 const c=setup();c.digits('76');c.key('选择');c.key('什么')
 c.do('reselect');assert.equal(c.v.letters,true);c.do('back');c.do('back')
 assert.equal(c.v.typed,'什么│')
})
test('改选主动改码、清码或换词后不恢复旧词',()=>{
 for(const how of ['erase','utility','digit']){
   const k=setup('前');k.digits('76');k.option('什么');k.do('reselect')
   if(how==='digit')k.digits('9');else k.do(how)
   k.do('back');assert.equal(k.v.typed,'前│')
 }
 const a=setup();a.digits('76');a.option('什么');a.do('reselect');a.browse(1);a.do('done')
 a.digits('97');a.do('back');assert.equal(a.v.typed,'屏幕│')
})
test('误选全拼或筛选后的单字也可直接改选，到达上限仍能改',()=>{
 const k=setup('测'.repeat(23))
 k.digits(keypad('ci'));k.do('mode');k.key('ci');k.key('词')
 assert.equal(k.v.reselect,true)
 k.do('reselect');assert.equal(k.v.composing,true)
 k.do('mode');k.key('ci');k.key('词');k.do('done');assert.equal(k.result,'测'.repeat(23)+'词')
})
test('多音字在词内按常用读音全拼，单字也能按两个读音找到',()=>{
 const d=require('../tools/ime.cjs').dictionary()
 for(const [word,py] of [['睡觉','shui jiao'],['地铁','di tie'],['地点','di dian'],['类似','lei si'],['相似','xiang si']]){
   assert.ok(d.sounds.includes('|'+word+':'+py+'|'),word+' '+py)
   const k=setup();k.digits(keypad(py.replace(' ','')));k.option(word);k.do('done')
   assert.equal(k.result,word)
 }
 for(const [c,p,q] of [['地','di','de'],['觉','jiao','jue'],['似','si','shi']]){
   for(const reading of [p,q]){
     const row=d.letters.split('|').find(r=>r.includes(':'+reading+':'))
     assert.ok(row.split(':')[2].includes(c))
   }
 }
})
test('双字词混拼支持两种顺序，改选保留键码，不抢占单字或串入下一词',()=>{
 for(const py of ['jies','jshi']){
   const k=setup();k.digits(keypad(py));k.option('解释')
   k.do('reselect');assert.ok(k.v.hint.startsWith(keypad(py)))
   k.option('解释');k.digits('97');k.option('意思');k.do('done')
   assert.equal(k.result,'解释意思')
 }
 const k=setup('测'.repeat(23));k.digits(keypad('jies'))
 assert.ok(!k.v.options.includes('解释'))
})
test('词库中每个双字词都能两种混拼上屏并确认，保留全拼和简拼',()=>{
 const results=require('../tools/ime-bench.cjs').mixed()
 assert.ok(results.length>=390)
 for(const {word,variants,full,short} of results){
   assert.ok(full&&short,word)
   assert.equal(variants.length,2)
   assert.ok(variants.every(v=>v.taps>0),word)
 }
})
test('展开全部联想只在点词后上屏，退出、改选、取消不丢字',()=>{
 const k=setup()
 k.digits('96');k.option('怎么')
 assert.equal(k.v.suggest,'回复')
 assert.equal(k.v.more,true)
 k.do('more')
 assert.equal(k.v.typed,'怎么│')
 assert.equal(k.v.keys.length,7)
 k.do('back');assert.equal(k.v.suggest,'回复')
 k.do('more');k.key('翻译')
 assert.equal(k.v.typed,'怎么翻译│')
 k.do('reselect');assert.equal(k.v.typed,'怎么翻译│')
 k.do('back');assert.equal(k.v.typed,'怎么翻译│')
 k.do('reselect');k.key('解释')
 assert.equal(k.v.typed,'怎么解释│')
 k.do('more');k.key('一下')
 k.do('done');assert.equal(k.result,'怎么解释一下')
})
test('联想可在最后两字处替换，剩余一字、键码、英文、移入句中都不展开',()=>{
 const k=setup('前'.repeat(20))
 k.digits('76');k.option('什么');k.do('more');k.key('语气')
 assert.equal(k.v.more,false)
 k.do('reselect');k.key('区别');k.do('done')
 assert.equal(k.result,'前'.repeat(20)+'什么区别')
 const a=setup('前'.repeat(21))
 a.digits('76');a.option('什么');a.do('more');assert.equal(a.v.pad,true)
 const b=setup();b.digits('76');b.option('什么')
 b.move(-1);b.do('more');assert.equal(b.v.pad,true)
 b.move(1);b.do('language');b.do('more');assert.equal(b.v.language,'英')
 b.do('language');b.digits('97');b.do('more');b.option('意思');b.do('done')
 assert.equal(b.result,'什么意思')
})
test('单个关联词不提示展开，空格和改选仍可用',()=>{
 const k=setup()
 k.do('more');assert.equal(k.v.pad,true)
 k.digits(keypad('keyi'));k.option('可以')
 assert.equal(k.v.more,false);assert.equal(k.v.suggest,'回复')
 k.do('more');assert.equal(k.v.pad,true)
 k.do('space');assert.equal(k.v.typed,'可以 │')
})
test('双字词搭配逐一回放，校验实际选词和首屏，上屏失败不计入',()=>{
 const {evaluate,current}=require('../tools/ime-links-bench.cjs')
 const data=evaluate(current)
 assert.ok(data.every(r=>Number.isFinite(r.after)))
 assert.ok(data.filter(r=>r.joined===5).length>=117)
 assert.ok(data.filter(r=>Number.isFinite(r.joined)).length>=140)
 assert.equal(data.filter(r=>Number.isFinite(r.predict)).length,data.length)
 assert.ok(data.every(r=>r.tail<=2&&r.after<=r.priorBest))
 assert.ok(data.filter(r=>r.tail===1).length>=45)
})
test('连续键码按词切分，支持两词简拼、全拼、交替及三词简拼，不自动写入',()=>{
 for(const [py,value] of [['smys','什么意思'],['zmhf','怎么回复'],['xkry','辛苦日语'],
   ['zgsmys','这个什么意思'],['ryzmhf','日语怎么回复'],['shenmeyisi','什么意思'],
   ['shenmeys','什么意思'],['smyisi','什么意思'],['ditiejiage','地铁价格'],['zhongwenshuoming','中文说明']]){
   const k=setup()
   k.digits(keypad(py));assert.equal(k.v.options[0],value,py);assert.equal(k.v.hasText,false)
   k.do('done');assert.equal(k.result,null);assert.equal(k.v.typed,value+'│')
   k.do('reselect');k.option(value);k.do('done');assert.equal(k.result,value)
 }
})
test('重码循环、选择前词保留后码、单字回退和退一键均可恢复',()=>{
 const k=setup();k.digits('7697');assert.equal(k.v.middle,'换词')
 k.do('mode');assert.equal(k.v.options[0],'什么语气')
 k.do('mode');k.do('select');k.key('什么');assert.equal(k.v.typed,'什么│')
 k.option('语气');k.do('done');assert.equal(k.result,'什么语气')
 const b=setup();b.digits('7697');b.do('select');b.option('单字');b.option('泊');b.option('意思')
 b.do('done');assert.equal(b.result,'泊意思')
 const c=setup();c.digits('9643');c.do('erase');c.digits('3');c.do('mode');c.key('怎么')
 c.option('回复');c.do('done');assert.equal(c.result,'怎么回复')
})
test('点选联想不挤占空格，不影响完成和光标，超长不出现',()=>{
 const k=setup();k.digits('76');k.option('什么');assert.equal(k.v.suggest,'意思')
 k.do('suggest');assert.equal(k.v.typed,'什么意思│');k.do('reselect')
 k.option('语气');k.do('space');k.do('done');assert.equal(k.result,'什么语气')
 const b=setup();b.digits('76');b.option('什么');b.do('done');assert.equal(b.result,'什么')
 const c=setup('前后');c.do('edit');c.key('左移');c.key('返回');c.digits('7697');c.option('什么意思')
 assert.equal(c.v.hasSuggest,false);c.do('done');assert.equal(c.result,'前什么意思后')
 const d=setup('测'.repeat(21));d.digits('7697');assert.ok(!d.v.options.includes('什么意思'))
 d.do('utility');d.digits('76');d.option('什么');assert.equal(d.v.hasSuggest,false)
 d.do('suggest');d.do('done');assert.equal(d.result,'测'.repeat(21)+'什么')
})
