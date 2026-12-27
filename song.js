// "Twinkle, Twinkle, Little Star", The Child's Own Music Book (1918), p. 116.
// https://en.wikisource.org/wiki/Page:Childs_own_music_book.djvu/124
// Upper voice set in fixed C major (C4–A4, A4 = 440 Hz). Time is in quarter beats.
export const BEAT=60/88
export const TOLERANCE=30
export const REQUIRED=40
export const LABELS=['C4','D4','E4','F4','G4','A4']
const solfege=['Do','Re','Mi','Fa','Sol','La']
export const intervals=[0,2,4,5,7,9]
const opening='1155665', ending='4433221', middle='5544332'
const phrases=[opening,ending,middle,middle,opening,ending]
export const NOTES=phrases.flatMap((phrase,row)=>Array.from(phrase,(digit,i)=>({
  start:8*row+i,beats:i===6?2:1,semitones:intervals[digit-1],label:LABELS[digit-1],syllable:solfege[digit-1]
})))
export const DURATION=phrases.length*8*BEAT
export const targetHz=note=>440*2**((note.semitones-9)/12)
export const cents=(hz,target)=>1200*Math.log2(hz/target)
export function noteAt(beat) {
  const index=Math.floor(beat/8)*7+Math.min(6,Math.floor(beat%8))
  return Math.max(0,Math.min(NOTES.length-1,index))
}

// Credit measured time, not callback count. A late frame cannot turn a
// single good reading into a sustained note. Silence consumes the same clock.
const windowStart=.15, windowEnd=.06, requiredFraction=.75
function judge(note,stats) {
  const window=note.beats*BEAT-windowStart-windowEnd
  const hit=stats.good>=window*requiredFraction
  const delta=stats.voiced?stats.offset/stats.voiced:0
  if(hit)return {hit,reason:'準'}
  if(stats.voiced<window*requiredFraction)return {hit,reason:'短'}
  if(Math.abs(delta)<=TOLERANCE)return {hit,reason:'飄'}
  return {hit,reason:delta>0?'高':'低'}
}
const empty=()=>({good:0,voiced:0,offset:0})
export function createRun() {
  const results=[]
  let stats=empty(),previous=0,hits=0
  function advance(time) {
    while(results.length<NOTES.length) {
      const note=NOTES[results.length]
      if(time<(note.start+note.beats)*BEAT-1e-8)break
      const result=judge(note,stats)
      results.push(result)
      if(result.hit)hits++
      stats=empty()
    }
  }
  function sample(time,hz) {
    if(time<=previous)return
    advance(time)
    const note=NOTES[results.length]
    const from=Math.max(previous,time-.065)
    previous=time
    if(!note||!Number.isFinite(hz)||hz<=0)return
    const start=note.start*BEAT
    const dt=Math.min(time,start+note.beats*BEAT-windowEnd)-Math.max(from,start+windowStart)
    if(dt<=0)return
    const delta=cents(hz,targetHz(note))
    stats.voiced+=dt
    stats.offset+=delta*dt
    if(Math.abs(delta)<=TOLERANCE+1e-8)stats.good+=dt
  }
  // After a pause, replay only the unfinished note. Completed scores stand.
  function restartNote() {
    stats=empty()
    previous=NOTES[results.length].start*BEAT
    return previous
  }
  function finish() {
    advance(DURATION)
    return {hits,passed:hits>=REQUIRED,results}
  }
  return {results,sample,restartNote,finish,get hits(){return hits}}
}
