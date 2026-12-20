import test from 'node:test'
import assert from 'node:assert/strict'
import {pitchY,geometry,newFlight,flap,advance,noteName} from '../docs/flight.js'
import {calibrator} from '../docs/audio.js'
import {detectPitch} from '../docs/pitch.js'

function synthetic(hz,rate,vol=.14,phase=0) {
  const samples=new Float32Array(rate>52000?4096:2048)
  for(let i=0;i<samples.length;i++) {
    const a=phase+2*Math.PI*hz*i/rate
    samples[i]=vol*(Math.sin(a)+.42*Math.sin(2*a)+.24*Math.sin(3*a))+.001*Math.sin(32.45*i)
  }
  return detectPitch(samples,rate)
}
test('Detect soft and loud humming at common audio sample rates',()=>{
  for(const rate of [44100,48000,96000]) for(const hz of [78,98,110,145,185,220,262,330,415,880,998]){
    for(const volume of [.01,.35]) assert.ok(Math.abs(synthetic(hz,rate,volume)-hz)/hz<.01)
  }
  assert.equal(detectPitch(new Float32Array(2048),48000),0)
})
test('Calibrate only a sustained tone, then map pitch to altitude',()=>{
  const add=calibrator()
  let result
  for(let i=0;i<12;i++)result=add(i*.03,130)
  assert.equal(result.center,undefined)
  for(let i=0;i<24;i++)result=add(1+i*.03,synthetic(220,48000,.15,i))
  assert.equal(noteName(result.center),'A3')
  assert.ok(Math.abs(pitchY(220,result.center)-.5)<.001)
  assert.ok(pitchY(262,result.center)<.3)
  assert.ok(pitchY(185,result.center)>.7)
})
const ignore=()=>{}
function runFlight(aspect,initialLives,goal,n) {
  const f=newFlight('voice')
  f.lives=initialLives
  const g=geometry(aspect)
  for(let i=0;i<n*360 && f.lives>0 && f.passed<n;i++){
    const gate=f.gates.find(g=>!g.passed&&!g.hit)
    advance(f,g,1/120,goal(gate),ignore)
  }
  return f
}
for(const aspect of [360/840,390/844,1,16/9,21/9]) {
  test('Voice run on aspect '+aspect+' passes 60 gates with combo bonuses',()=>{
    const flight=runFlight(aspect,3,g=>pitchY(220*2**((.5-g.y)/.9),220),60)
    assert.equal(flight.passed,60)
    assert.equal(flight.notes,60)
    assert.equal(flight.score,240)
    assert.equal(flight.peak,60)
    assert.equal(flight.lives,3)
  })
}
test('Hearts and scores follow the in-game rules',()=>{
  const healed=runFlight(.45,2,g=>g.y,5)
  assert.equal(healed.lives,3)
  assert.equal(healed.score,15)
  const safe=runFlight(1.7,3,g=>g.y+.095,5)
  assert.equal(safe.score,5)
  assert.equal(safe.notes,0)
  const crash=runFlight(.45,3,()=>null,5)
  assert.equal(crash.lives,0)
  assert.equal(crash.score,0)
  assert.deepEqual(crash.gates.filter(g=>g.hit).map(g=>g.index),[0,1,2])
})
test('Touch controls can collect the first note',()=>{
  const f=newFlight('touch'),g=geometry(390/844)
  for(let i=0;i<315;i++) {
    if(f.y>=.51&&f.v>=0)flap(f)
    advance(f,g,1/120,null,ignore)
  }
  assert.equal(f.score,3)
  assert.equal(f.lives,3)
})
