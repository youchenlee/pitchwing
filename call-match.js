// 16 ms of mono audio per frame. Compare the shape of the spectrum, not the
// player's volume or fundamental pitch. Nothing here needs the original PCM
// after this frame has been reduced to a short vector.
export const frameSeconds = .016
const size = 256
const bands = 24
const bandScale=(bands-1)/Math.log1p(100/11.2)
const windowFn = Float64Array.from({length:size}, (_,i) => .54 - .46*Math.cos(2*Math.PI*i/(size-1)))
const filters = Array.from({length:100}, (_,i) => {
  const angle = 2*Math.PI*(i+1)/size
  const band = Math.log1p((i+1)/11.2)*bandScale
  return {coefficient:2*Math.cos(angle), weight:2-2*Math.cos(angle), lo:Math.floor(band), mix:band%1}
})
const basis = Array.from({length:11}, (_,k) =>
  Float64Array.from({length:bands}, (_,i) => Math.cos(Math.PI*(i+.5)*(k+1)/bands)))

// Narrow frequency bins (Goertzel), combined into wider bands at higher
// frequencies. Pre-emphasis reduces the dominance of low notes.
function spectrum(x) {
  const bins = new Float64Array(bands+1)
  for (const {coefficient,weight,lo,mix} of filters) {
    let a=0, b=0
    for (let i=0; i<size; i++) {
      const value=x[i]+coefficient*a-b
      b=a
      a=value
    }
    const power=(a*a+b*b-coefficient*a*b)*weight
    bins[lo]+=power*(1-mix)
    bins[lo+1]+=power*mix
  }
  return bins
}

function features(samples) {
  const x = new Float64Array(size)
  let from=0
  for (let i=0; i<size; i++) {
    const end=Math.round((i+1)*samples.length/size)
    let sum=0
    for(let j=from;j<end;j++)sum+=samples[j]
    x[i]=windowFn[i]*(end>from?sum/(end-from):samples[from])
    from=end
  }
  const bins=spectrum(x)
  const floor=Math.max(1e-12,Math.max(...bins)*.004)
  for (let i=0;i<bands;i++)bins[i]=Math.log(bins[i]+floor)
  return bins
}

// Shift on the same mel axis used by the filter bank, so a slightly higher
// or lower repetition can be checked without changing its timing.
function vector(bins,scale=1) {
  const remap=i=>{
    const x=Math.min(bands-1,Math.log1p(Math.expm1(i/bandScale)*scale)*bandScale)
    const lo=Math.floor(x)
    return bins[lo]+(bins[lo+1]-bins[lo])*(x-lo)
  }
  const warped=scale===1?bins:Array.from({length:bands},(_,i)=>remap(i))
  const values=basis.map(row=>row.reduce((sum,c,i)=>sum+c*warped[i],0))
  const length=Math.hypot(...values)||1
  return values.map(v=>v/length)
}

function distance(a,b) {
  let dot=0
  for (let i=0;i<a.length;i++)dot+=a[i]*b[i]
  return 1-dot
}

// Dynamic time warping lets the player vary the speed of each syllable.
// Penalize stretching so a sustained vowel cannot stand in for a whole call.
function score(a,b) {
  const n=a.length, m=b.length
  if(m<.50*n || m>2*n)return Infinity
  let prev=new Float64Array(m+1).fill(Infinity)
  let row=new Float64Array(m+1)
  // Up to 48 ms of the initial breath may be removed by microphone processing.
  for(let i=0;i<=3;i++)prev[i]=i*.20
  for(let i=1;i<=n;i++) {
    row[0]=i<=3?i*.20:Infinity
    for(let j=1;j<=m;j++) {
      const cost=distance(a[i-1],b[j-1])
      row[j]=cost+Math.min(prev[j-1]+cost,prev[j]+.06,row[j-1]+.06)
    }
    ;[prev,row]=[row,prev]
  }
  // The last vowel distinguishes 嘿咩 from close calls such as 黑咪.
  const x=mean(a.slice(Math.floor(n*.75)))
  const y=mean(b.slice(Math.floor(m*.75)))
  const vowel=1-(1-distance(x,y))/(Math.hypot(...x)*Math.hypot(...y)||1)
  return prev[m]/(n+m)+.65*vowel
}

// Keep both syllables for the live check, omitting at most 96 ms of release.
// Calibration and the more permissive end-of-phrase check use the full call.
function example(full) {
  const release=Math.min(6,Math.floor(full.length*.18))
  return {full,early:full.slice(0,-release)}
}

function mean(seq) {
  return seq[0].map((_,i)=>seq.reduce((sum,v)=>sum+v[i],0)/seq.length)
}

function variation(seq) {
  const v=mean(seq)
  return distance(v,v)
}

export function createCallMatcher() {
  let reference=null, second=null, limit=.11
  let frames=[], quiet=0, noise=.0006, recent=[]
  let peak=0, fired=false
  function reset() {
    peak=0
    fired=false
    frames=[]
    quiet=0
  }
  function bestScore(seq,part='full') {
    const cost=score(reference[part],seq)
    return second?Math.min(cost,score(second[part],seq)):cost
  }
  function evaluate(early=false) {
    const voiced=frames.filter(f=>f.level>=.115*peak)
    const seq=voiced.map(f=>f.vector)
    if(seq.length<12||seq.length>85||variation(seq)<.065)return ''
    if(!reference) {
      if(seq.length<16)return ''
      reference=example(seq)
      return 'learned'
    }
    // A live match must be much closer than one with a confirmed ending.
    if(early)return bestScore(seq,'early')<.037||bestScore(seq)<.037?'hit':''
    let cost=bestScore(seq)
    // Check small pitch changes against both examples before rejecting a
    // complete phrase. Leave the cutoff for unrelated sounds unchanged.
    if(cost>limit&&cost<.48) {
      for(const scale of [.94,1.07,.88,1.14,.83,1.20]){
        const nearby=voiced.map(f=>vector(f.bins,scale))
        cost=Math.min(cost,bestScore(nearby)+.01)
        if(second&&cost<=limit)break
      }
    }
    if(cost>limit+Math.min(.06,1.6*noise/peak))return ''
    // The first successful repeat tunes the tolerance for this voice.
    if(!second) {
      second=example(seq)
      limit=Math.min(.17, Math.max(.08,cost*1.7+.02))
    }
    return 'hit'
  }
  // Estimate room noise from the quietest part of the past second.
  function accept(level) {
    recent.push(level)
    if(recent.length>72)recent.shift()
    if(recent.length%4===0) {
      const sorted=recent.slice().sort((a,b)=>a-b)
      noise=Math.min(.035,sorted[Math.floor(sorted.length*.12)])
    }
    return level>Math.max(.0018,noise*2.6,peak*.08)
  }
  function listen(samples,level) {
    quiet=0
    if(fired&&(second||frames.length>=105))return ''
    peak=Math.max(peak,level)
    const bins=features(samples)
    frames.push({level,bins,vector:vector(bins)})
    if(fired||!reference||frames.length<12)return ''
    const event=evaluate(true)
    fired=event==='hit'
    return event
  }
  function silence() {
    if(!frames.length)return ''
    quiet++
    if(quiet!==3)return ''
    // Learn the complete second example even if it already triggered mid-word.
    const result=fired&&second?'':evaluate()
    const event=fired?'':result
    if(fired||result)reset()
    return event
  }
  function push(samples) {
    let sum=0
    for(let i=0;i<samples.length;i++)sum+=samples[i]*samples[i]
    const level=Math.sqrt(sum/samples.length)
    const active=accept(level)
    let event=active?listen(samples,level):silence()
    // Allow a 400 ms gap inside an unfinished call. A sustained vowel after
    // a hit stays latched until the next break, however long it lasts.
    if(!fired&&(quiet>=25||frames.length>=105)) {
      if(frames.length>4)event='miss'
      reset()
    }
    return {event,level,active,held:fired}
  }
  return {push,reset,get ready(){return !!reference}}
}
