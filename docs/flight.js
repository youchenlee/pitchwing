export const clamp = (x,lo,hi) => Math.min(hi,Math.max(lo,x))
export const middle = values => [...values].sort((a,b)=>a-b)[Math.floor(values.length/2)]
export const semitones = (hz,center)=>12*Math.log2(hz/center)
export const pitchY = (hz,center)=>clamp(.50-semitones(hz,center)*.075,.12,.88)
export function noteName(hz) {
  const midi = Math.round(69+semitones(hz,440))
  return ['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'][midi%12]+(Math.floor(midi/12)-1)
}

// Coordinates use viewport heights. Distance along the course is in gate intervals.
export function geometry(aspect) {
  const space=Math.min(.56*aspect,.8)
  const size=clamp(space*.144,.062,.098)
  const x=Math.min(aspect*.24,.38)
  return {space,size,x,width:clamp(space*.15,.057,.112)}
}
export function nextGate(number,previous=.5) {
  const difficulty=Math.min(1,number/32)
  const jump=.11+difficulty*.10
  const choices=[.5,.39,.55,.47,.62]
  const sign=(previous<.37 || (previous<.63 && Math.random()<.5)) ? 1 : -1
  const y=choices[number]??clamp(previous+sign*(.068+jump*Math.random()),.265,.735)
  return {at:1.18+number,index:number,y,half:.192-.057*difficulty,hit:false,passed:false,caught:false}
}
export function newFlight(mode) {
  const f={mode,y:.5,v:0,elapsed:0,progress:0,lives:3,score:0,chain:0,notes:0,
    practiceY:null,calls:0,
    peak:0,passed:0,hitTime:0,flapTime:0,gates:[]}
  for(let i=0;i<12;i++) addGate(f)
  return f
}
function addGate(f) {
  const prev=f.gates.at(-1)
  f.gates.push(nextGate(prev?prev.index+1:0,prev?.y))
}
export function flap(f,practice=false) {
  f.flapTime=.2
  if(f.mode==='heymie') {
    f.practiceY=practice?f.y:null
    if(!practice)f.calls++
    // Add the same lift to an unfinished rise even if two words arrive together.
    f.v=-Math.hypot(Math.min(0,f.v),.81)
  } else f.v=-.426
}
// A browser can end its listening session immediately after reporting a
// word. Finish the accepted rise and any queued flaps before waiting for it.
export function callMoving(f,ready,listening,queued) {
  if(ready)return f.practiceY!==null
  return listening||queued>0||f.v<0||f.flapTime>0
}
export function endPractice(f) {
  if(f?.practiceY==null)return
  f.y=f.practiceY
  f.practiceY=null
  f.v=f.flapTime=0
}
function moveBird(f,dt,target) {
  if(f.mode==='voice') {
    const dest=target??Math.min(.9,f.y+.02)
    const before=f.y
    f.y+=(dest-before)*(1-Math.exp(-dt*10))
    f.v=(f.y-before)/dt
    return
  }
  // A short upward pulse followed by a slow glide leaves time to speak again.
  f.v=f.mode==='heymie' ? Math.min(.115,f.v+2.15*dt) : Math.min(.78,f.v+1.22*dt)
  f.y=clamp(f.y+f.v*dt,.065,.935)
  if(f.y<=.065||f.y>=.935) f.v=0
}
function scoreGate(f,gate,emit) {
  gate.passed=true
  if(gate.hit) return
  f.passed++
  f.score+=gate.caught?3:1
  if(!gate.caught) {
    f.chain=0
    emit('pass',gate)
    return
  }
  f.chain++;f.notes++
  f.peak=Math.max(f.peak,f.chain)
  if(f.chain%5!==0) return emit('note',gate)
  if(f.lives<3) {
    f.lives++
    emit('heal',gate)
  } else {
    f.score+=5
    emit('bonus',gate)
  }
}
function checkGate(f,g,gate,emit) {
  if(gate.passed||gate.hit) return
  const dx=(gate.at-f.progress)*g.space
  const dy=Math.abs(f.y-gate.y)
  const radius=g.size*.249
  if(Math.abs(dx)>g.width/2+radius) {
    if(dx<0) scoreGate(f,gate,emit)
    return
  }
  if(dy>gate.half-radius) {
    gate.hit=true
    f.lives--; f.hitTime=.65; f.chain=0
    emit('hit',gate)
    return
  }
  if (!gate.caught && Math.abs(dx)<radius*1.35 && dy<.069) {
    gate.caught=true
    emit('catch',gate)
  }
}
export function advance(f,g,dt,target,emit) {
  if(dt<=0||f.lives<=0) return
  f.elapsed+=dt
  f.hitTime=Math.max(0,f.hitTime-dt)
  f.flapTime=Math.max(0,f.flapTime-dt)
  moveBird(f,dt,target)
  if(f.practiceY!==null) {
    // Use the same lift as a scored flight, but keep the gates still.
    if(f.y>=f.practiceY&&f.v>=0)endPractice(f)
    return
  }
  const speed=f.mode==='heymie'
    ? .43+Math.min(.12,f.progress*.004)
    : .52+Math.min(.225,f.progress*.007)
  f.progress+=dt*speed
  for(const gate of f.gates) {
    if(gate.at-f.progress>.5) break
    checkGate(f,g,gate,emit)
  }
  if(f.gates[0].at<f.progress-2) {
    f.gates.shift()
    addGate(f)
  }
}
