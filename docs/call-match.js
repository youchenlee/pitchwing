// 16 ms of mono audio per frame. Compare the shape of the spectrum, not the
// player's volume or fundamental pitch. Nothing here needs the original PCM
// after this frame has been reduced to a short vector.
export const frameSeconds = .016
const size = 256
const bands = 24
const windowFn = Float64Array.from({length:size}, (_,i) => .54 - .46*Math.cos(2*Math.PI*i/(size-1)))
const filters = Array.from({length:100}, (_,i) => {
  const angle = 2*Math.PI*(i+1)/size
  const band = Math.log1p((i+1)/11.2) / Math.log1p(100/11.2) * (bands-1)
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
  const values=basis.map(row=>row.reduce((sum,c,i)=>sum+c*bins[i],0))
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
  if(m<.60*n || m>1.72*n)return Infinity
  let prev=new Float64Array(m+1).fill(Infinity)
  let row=new Float64Array(m+1)
  prev[0]=0
  for(let i=1;i<=n;i++) {
    row[0]=Infinity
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
  return prev[m]/(n+m)+.40*vowel
}

function phrase(frames,peak) {
  const threshold=.115*peak
  return frames.filter(f=>f.level>=threshold).map(f=>f.vector)
}

function mean(seq) {
  return seq[0].map((_,i)=>seq.reduce((sum,v)=>sum+v[i],0)/seq.length)
}

function variation(seq) {
  const v=mean(seq)
  return distance(v,v)
}

export function createCallMatcher() {
  let reference=null, second=null, limit=.09
  let frames=[], quiet=0, noise=.0006, recent=[]
  let peak=0
  function reset() {
    peak=0
    frames=[]
    quiet=0
  }
  function evaluate() {
    const seq=phrase(frames,peak)
    if(seq.length<12||seq.length>85||variation(seq)<.065)return ''
    if(!reference) {
      if(seq.length<14)return ''
      reference=seq
      return 'learned'
    }
    const d=score(reference,seq)
    const cost=second?Math.min(d,score(second,seq)):d
    if(cost>limit+Math.min(.06,1.6*noise/peak))return ''
    // The first successful repeat tunes the tolerance for this voice.
    if(!second) {
      second=seq
      limit=Math.min(.17, Math.max(.06,d*1.7+.02))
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
  function push(samples) {
    const level=Math.sqrt(samples.reduce((sum,v)=>sum+v*v,0)/samples.length)
    const active=accept(level)
    let event=''
    if(active) {
      peak=Math.max(peak,level)
      frames.push({level,vector:features(samples)})
      quiet=0
    } else if(frames.length)quiet++
    // A brief gap ends a match. Keep unmatched frames for up to 256 ms
    // so the pause between 嘿 and 咩 does not split a slower call.
    if(quiet===3&&reference)event=evaluate()
    if(quiet>=16||frames.length>=105) {
      if(!reference&&frames.length<105)event=evaluate()
      if(!event&&frames.length>4)event='miss'
      reset()
    }
    if(event)reset()
    return {event,level,active}
  }
  return {push,reset,get ready(){return !!reference}}
}
