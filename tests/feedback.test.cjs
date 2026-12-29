const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm')
const source=fs.readFileSync('client/index.ux','utf8')
function model(){
 const pending=new Map(),ctx=vm.createContext({
  Date:{now:()=>100},setTimeout:(f,n)=>{pending.set(f,n);return f},clearTimeout:f=>pending.delete(f)
 })
 const script=source.split('<script>')[1].split('</script>')[0].replace(/^import .*$/gm,'').replace('export default','globalThis.entry=')
 vm.runInContext(script,ctx)
 const page=ctx.entry
 Object.assign(page,page.private)
 return {page,pending}
}
test('键帽复色不会取消后一键，长按超时或隐藏时清除按下状态',()=>{
 const {page,pending}=model()
 page.press(2);page.touchEnd({})
 assert.deepEqual([...pending.values()],[72])
 page.press(3)
 assert.equal(page.held,3);assert.deepEqual([...pending.values()],[650])
 for(const f of pending.keys())f()
 assert.equal(page.held,-1)
 page.pickPress(1);assert.equal(page.held,13)
 page.onHide();assert.equal(page.held,-1);assert.equal(pending.size,0)
})
test('首页与键盘只有竖屏，视觉反馈不调用振动或旋转传感器',()=>{
 const logic=require('../tools/ime.cjs').logic()
 assert.match(source,/>问 DOT<\/text>/)
 assert.doesNotMatch(source+logic,/横屏输入|竖屏输入|翻转|system\.(vibrator|sensor)|\bv\.wide\b/)
 assert.doesNotMatch(source,/transition-property:height|height: {{held/)
 assert.doesNotMatch(source,/transition-property:background-color|#70e4c8|#aff5df/i)
 const bg=[...source.matchAll(/background-color: {{held === [^?]+\? '(#[a-f0-9]+)'/g)]
 assert.ok(bg.length>=25)
 assert.deepEqual([...new Set(bg.map(m=>m[1]))],['#354bc0'])
})
