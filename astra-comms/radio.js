// A single queue per radio channel. All times are seconds.
class AstraRadio {
  constructor(context, bank, destination=context.destination) {
    this.ctx=context
    this.bank=bank
    this.destination=destination
    this.buffers=new Map()
    this.tail=0
    this.queue=Promise.resolve()
  }
  buffer(id) {
    if (!this.bank[id]) throw Error('Missing voice clip: '+id)
    if (!this.buffers.has(id)) {
      const bytes=Uint8Array.from(atob(this.bank[id]), c=>c.charCodeAt(0))
      this.buffers.set(id,this.ctx.decodeAudioData(bytes.buffer))
    }
    return this.buffers.get(id)
  }
  say(id) { return this.schedule([[id,0]]) }
  number(value) {
    const s=String(value)
    if (!/^\d{1,6}(\.\d{1,4})?$/.test(s)) throw RangeError('Expected unsigned number')
    return this.schedule([['numIntro',0],...this.digits(s,.38)])
  }
  digits(s,first) {
    return [...s].map((d,i)=>[d==='.'?'point':'d'+d,
      !i ? first : (d==='.' || s[i-1]==='.') ? .18 : .085+Math.random()*.055])
  }
  coordinates(lat,lon) {
    if (![lat,lon].every(Number.isFinite)||Math.abs(lat)>90||Math.abs(lon)>180)
      throw RangeError('Invalid coordinates')
    return this.schedule([['coordIntro',0],
      ...this.digits(Math.abs(lat).toFixed(3),.46),[lat<0?'south':'north',.19],
      ...this.digits(Math.abs(lon).toFixed(3),.63),[lon<0?'west':'east',.19]])
  }
  schedule(parts) {
    const run=this.queue.then(async()=>{
      const buffers=await Promise.all(parts.map(([id])=>this.buffer(id)))
      const start=Math.max(this.ctx.currentTime+.055,this.tail)
      let t=start
      parts.forEach(([,gap],i)=>{
        const source=this.ctx.createBufferSource()
        source.buffer=buffers[i]
        source.connect(this.destination)
        t+=gap
        source.start(t)
        t+=source.buffer.duration
      })
      this.tail=t+.95+Math.random()*.65
      return {start,end:t}
    })
    this.queue=run.catch(()=>{})
    return run
  }
}
