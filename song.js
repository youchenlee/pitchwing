export const TOLERANCE=30
const labels=['C4','D4','E4','F4','G4','A4','B4','C5']
const solfege=['Do','Re','Mi','Fa','Sol','La','Si','Do']
const semitones=[0,2,4,5,7,9,11,12]

// Both exercises use six quarters and a final half per eight-beat phrase.
// The staff uses diatonic degrees. Scoring uses absolute semitones from C4.
function makeScore(degrees,bpm,meter,required) {
  const beat=60/bpm
  const notes=degrees.map((degree,i)=>({
    degree,start:8*Math.floor(i/7)+i%7,beats:i%7===6?2:1,
    semitones:semitones[degree],label:labels[degree],syllable:solfege[degree]
  }))
  return {notes,beat,duration:notes.length/7*8*beat,meter,required}
}

// "Twinkle, Twinkle, Little Star", The Child's Own Music Book (1918), p. 116.
// https://en.wikisource.org/wiki/Page:Childs_own_music_book.djvu/124
// Upper voice set in fixed C major (C4–A4, A4 = 440 Hz).
const opening='1155665', ending='4433221', middle='5544332'
const tune=opening+ending+middle+middle+opening+ending
export const TWINKLE=makeScore(Array.from(tune,digit=>digit-1),88,2,40)
export const {notes:NOTES,beat:BEAT,required:REQUIRED,duration:DURATION}=TWINKLE
export const LABELS=labels.slice(0,6)
export const intervals=semitones.slice(0,6)

// Build each half from middle C toward the shared G4 cadence. Leave room
// for a step into G4, and favour steps after a third.
function approachG(length,random) {
  const degrees=[0]
  for(let left=length-1;left>0;left--) {
    const last=degrees.at(-1)
    const options=[1,-1,2,-2].map(step=>last+step).filter(n=>{
      if(n<0||n>7||left>3&&n<last)return false
      const distance=Math.abs(n-4)
      return left===1?distance===1:distance<=left+1
    })
    const steps=options.filter(n=>Math.abs(n-last)===1)
    const afterThird=Math.abs(last-degrees.at(-2))===2
    const pool=steps.length&&afterThird?steps:options
    degrees.push(pool[Math.floor(random()*pool.length)])
  }
  return degrees
}

export function newSightScore(random=Math.random) {
  const degrees=[...approachG(6,random),4,...approachG(7,random).reverse()]
  return makeScore(degrees,72,4,13)
}

export const targetHz=note=>440*2**((note.semitones-9)/12)
export const cents=(hz,target)=>1200*Math.log2(hz/target)
export function noteAt(beat,score=TWINKLE) {
  const index=Math.floor(beat/8)*7+Math.min(6,Math.floor(beat%8))
  return Math.max(0,Math.min(score.notes.length-1,index))
}

// Credit measured time, not callback count. A late frame cannot turn a
// single good reading into a sustained note. Silence consumes the same clock.
const windowStart=.15, windowEnd=.06, requiredFraction=.75
function judge(duration,stats) {
  const minimum=(duration-windowStart-windowEnd)*requiredFraction
  const hit=stats.good>=minimum
  const meanCents=stats.voiced?stats.offset/stats.voiced:null
  if(hit)return {hit,meanCents,reason:'準'}
  if(stats.voiced<minimum)return {hit,meanCents,reason:'短'}
  if(Math.abs(meanCents)<=TOLERANCE)return {hit,meanCents,reason:'飄'}
  return {hit,meanCents,reason:meanCents>0?'高':'低'}
}
const empty=()=>({good:0,voiced:0,offset:0})
export function createRun(score=TWINKLE) {
  const {notes,beat,duration,required}=score
  const results=[]
  let stats=empty(),previous=0,hits=0
  function advance(time) {
    while(results.length<notes.length) {
      const note=notes[results.length]
      if(time<(note.start+note.beats)*beat-1e-8)break
      const result=judge(note.beats*beat,stats)
      results.push(result)
      if(result.hit)hits++
      stats=empty()
    }
  }
  function sample(time,hz) {
    if(time<=previous)return
    advance(time)
    const note=notes[results.length]
    const from=Math.max(previous,time-.065)
    previous=time
    if(!note||!Number.isFinite(hz)||hz<=0)return
    const start=note.start*beat
    const dt=Math.min(time,start+note.beats*beat-windowEnd)-Math.max(from,start+windowStart)
    if(dt<=0)return
    const delta=cents(hz,targetHz(note))
    stats.voiced+=dt
    stats.offset+=delta*dt
    if(Math.abs(delta)<=TOLERANCE+1e-8)stats.good+=dt
  }
  // After a pause, replay only the unfinished note. Completed scores stand.
  function restartNote() {
    stats=empty()
    previous=notes[results.length].start*beat
    return previous
  }
  function finish() {
    advance(duration)
    return {hits,passed:hits>=required,results}
  }
  return {results,sample,restartNote,finish,get hits(){return hits}}
}
