import test from 'node:test'
import assert from 'node:assert/strict'
import {NOTES,BEAT,createRun,targetHz,noteAt} from '../docs/song.js'
import {detectPitch} from '../docs/pitch.js'

// Feed the same 30 ms microphone cadence for both voiced frames and rests.
function sing(voice) {
  const run=createRun()
  let time=0
  for(const [i,note] of NOTES.entries()) {
    const hz=targetHz(note)
    const end=(note.start+note.beats)*BEAT
    for(;time<end;time+=.030) {
      run.sample(time,voice(hz,i,time-note.start*BEAT))
    }
  }
  return run.finish()
}

test('Six eight-beat phrases each end with a two-beat note',()=>{
  assert.equal(NOTES.length,42)
  assert.ok(BEAT>0)
  let beat=0
  for(const [i,note] of NOTES.entries()) {
    assert.equal(note.start,beat)
    assert.equal(note.beats,i%7===6?2:1)
    assert.equal(typeof note.label,'string')
    assert.ok(Math.abs(targetHz(note)-261.625565*2**(note.semitones/12))<.01)
    beat+=note.beats
  }
  assert.equal(beat,48)
})

test('Fixed concert pitch from C4 to A4, with no transposition or octave folding',()=>{
  assert.equal(NOTES[0].label,'C4')
  assert.ok(Math.abs(targetHz(NOTES[0])-261.626)<.001)
  assert.equal(Math.max(...NOTES.map(targetHz)),440)
  const score=sing(hz=>hz)
  assert.equal(score.results.length,42)
  assert.ok(score.results.every(result=>result.hit))
  assert.equal(score.hits,42)
  assert.equal(score.passed,true)
  for(const offset of [-12,-1,1,12]) {
    const shifted=sing(hz=>hz*2**(offset/12))
    assert.equal(shifted.hits,0)
    assert.equal(shifted.passed,false)
  }
})

test('Pitch tolerance is symmetric and the starting pitch stays fixed',()=>{
  for(const cents of [-32,-30,-25,25,30,32]) {
    const score=sing(hz=>hz*2**(cents/1200))
    assert.equal(score.passed,Math.abs(cents)<=30,cents+' cents')
  }
  const octave=sing((hz,i)=>i<21?hz:hz*2)
  assert.equal(octave.hits,21)
  assert.equal(octave.passed,false)
})

test('Silence, holding Do and singing a note late cannot pass',()=>{
  assert.equal(sing(()=>0).hits,0)
  assert.equal(sing(()=>targetHz(NOTES[0])).passed,false)
  const late=sing((hz,i)=>i?targetHz(NOTES[i-1]):0)
  assert.equal(late.passed,false)
})

test('A brief burst of accurate samples cannot substitute for sustained pitch',()=>{
  const run=createRun()
  for(const note of NOTES) {
    const middle=(note.start+note.beats/2)*BEAT
    for(let i=0;i<30;i++)run.sample(middle+i*.001,targetHz(note))
  }
  assert.equal(run.finish().hits,0)
})

test('Cutting all phrase endings to one beat loses the six long notes',()=>{
  const score=sing((hz,i,elapsed)=>elapsed<BEAT?hz:0)
  assert.equal(score.hits,36)
  assert.equal(score.passed,false)
})

test('40 hits pass, 39 fail and silent final notes count as misses',()=>{
  for(const hits of [39,40]) {
    const score=sing((hz,i)=>i<hits?hz:0)
    assert.equal(score.hits,hits)
    assert.equal(score.passed,hits===40)
  }
})

test('Resuming keeps finished notes and discards the interrupted attempt',()=>{
  const run=createRun()
  for(let t=0;t<2*BEAT-.03;t+=.03)run.sample(t,targetHz(NOTES[0]))
  assert.equal(run.hits,1)
  assert.equal(run.restartNote(),BEAT)
  run.sample(2.8*BEAT,0)
  assert.equal(run.restartNote(),2*BEAT)
  for(let t=2*BEAT;t<3*BEAT;t+=.03)run.sample(t,targetHz(NOTES[2]))
  const score=run.finish()
  assert.deepEqual(score.results.slice(0,3).map(r=>r.hit),[true,false,true])
  assert.equal(score.hits,2)
})

// Exercise the microphone analysis with a weak fundamental and dominant octave.
function harmonicFrame(hz,rate,time) {
  const samples=new Float32Array(.04*rate)
  for(let i=0;i<samples.length;i++) {
    const phase=2*Math.PI*hz*(time+i/rate)
    samples[i]=.085*Math.sin(phase)+.5*Math.sin(2*phase)+.015*Math.sin(3*phase)
  }
  return samples
}

function singHarmonics(rate,scale) {
  const run=createRun()
  let time=0
  for(const note of NOTES) {
    const hz=targetHz(note)*scale
    for(;time<(note.start+note.beats)*BEAT;time+=.04) {
      const measured=detectPitch(harmonicFrame(hz,rate,time),rate,.96)
      assert.ok(Math.abs(1200*Math.log2(measured/hz))<5)
      run.sample(time,measured)
    }
  }
  return run.finish().hits
}

for(const rate of [44100,48000]) {
  test('40 ms frames preserve the correct octave at '+rate+' Hz',()=>{
    assert.equal(singHarmonics(rate,1),42)
    assert.equal(singHarmonics(rate,.5),0)
  })
}

test('The visual playhead agrees with every note and both beats of phrase endings',()=>{
  assert.equal(noteAt(-4),0)
  for(const [i,note] of NOTES.entries()) {
    assert.equal(noteAt(note.start),i)
    assert.equal(noteAt(note.start+note.beats-.001),i)
  }
  assert.equal(noteAt(48),41)
})
