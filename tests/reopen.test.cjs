const {test}=require('node:test')
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const create=name=>vm.runInNewContext('('+(name==='logic'?require('../tools/ime.cjs').logic():fs.readFileSync('client/'+name+'.js','utf8')).replace('export default ','')+')')
test('重新打开只恢复短期会话，未配对和撤销时不访问消息',()=>{
 const db={}
 let now=Date.now(),calls=0,view
 const storage={get:o=>o.success(db[o.key]||''),set:o=>{db[o.key]=o.value;if(o.success)o.success()}}
 const store=slot=>create('session')(storage,slot,()=>now,setTimeout,clearTimeout)
 function open(slot){
   return create('logic')(v=>view=v,o=>{calls++;o.success({code:401})},'https://test.invalid',()=>now,setTimeout,clearTimeout,store(slot))
 }
 const valid={target:'DOT',token:'a'.repeat(64),expires:now+900000}
 store('a').save({...valid,text:'正文',pin:'12345678'})
 assert.deepEqual(JSON.parse(db['wd.session.a']),valid)
 let app=open('b')
 assert.equal(view.line,'尚未配对');app.close()
 app=open('a');assert.equal(view.line,'已配对');assert.equal(calls,0)
 app.close();app=open('a');assert.equal(view.line,'已配对')
 app.choose(1);assert.equal(calls,1);assert.equal(db['wd.session.a'],'');app.close()
 store('a').save(valid);app=open('a');app.act('left');assert.equal(db['wd.session.a'],'');app.close()
 store('a').save(valid);now+=900001;app=open('a');assert.equal(view.line,'尚未配对');assert.equal(db['wd.session.a'],'');app.close()
})
