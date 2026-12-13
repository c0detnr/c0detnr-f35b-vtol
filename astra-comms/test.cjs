const assert=require('node:assert/strict')
const Radio=require('node:vm').runInNewContext(require('node:fs').readFileSync(__dirname+'/radio.js','utf8')+';AstraRadio')
const starts=[]
const r=new Radio({currentTime:0,createBufferSource(){return {connect(){},start(t){starts.push([this.buffer.id,t])}}}})
r.buffer=id=>({duration:1,id})
async function test(){
 const [a,b,c]=await Promise.all([r.say('check'),r.number('007'),r.coordinates(-38.425,27.14)])
 assert.ok(b.start-a.end>=.95 && c.start-b.end>=.95)
 assert.deepEqual(starts.map(x=>x[0]),'check numIntro d0 d0 d7 coordIntro d3 d8 point d4 d2 d5 south d2 d7 point d1 d4 d0 east'.split(' '))
 assert.ok(starts.every((x,i)=>!i||x[1]-starts[i-1][1]>1.08))
 assert.ok(Math.abs(starts[13][1]-starts[12][1]-1.63)<.00001)
 assert.throws(()=>r.coordinates(91,0))
 assert.throws(()=>r.number('abc'))
 console.log('OK')
}
test().catch(e=>{console.error(e);process.exitCode=1})
