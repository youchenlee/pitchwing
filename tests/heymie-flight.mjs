import test from 'node:test'
import assert from 'node:assert/strict'
import {advance,flap,geometry,newFlight,callMoving,endPractice} from '../docs/flight.js'
import {createListener} from '../docs/heymie.js'

const phone=geometry(390/844)
const ignore=()=>{}
function fly(f,seconds,g=phone) {
  for(let i=0;i<Math.round(seconds*120);i++)advance(f,g,1/120,null,ignore)
}

test('Without a phrase, even a high pitch cannot lift the bird',()=>{
  const f=newFlight('heymie')
  for(let i=0;i<120;i++)advance(f,phone,1/120,.12,ignore)
  assert.ok(f.y>.59)
})

test('Calibration makes a visible hop without moving gates or counting a point',()=>{
  const f=newFlight('heymie')
  assert.equal(callMoving(f,true,true,0),false)
  flap(f,true)
  fly(f,.35)
  assert.ok(f.y<.37)
  for(let i=0; i<300 && callMoving(f,true,true,0);i++)advance(f,phone,1/120,null,ignore)
  assert.deepEqual([f.y,f.progress,f.calls,f.score],[.5,0,0,0])
  assert.equal(callMoving(f,true,true,0),false)
})

test('A repeat during the practice hop launches the course without a downward snap',()=>{
  const f=newFlight('heymie')
  flap(f,true)
  fly(f,.4)
  const y=f.y
  flap(f)
  fly(f,.3)
  assert.ok(f.y<y-.1&&f.progress>0)
  assert.equal(f.calls,1)
  endPractice(f)
  assert.ok(f.y<y)
})

test('A browser ending recognition in the result callback cannot freeze the flap',()=>{
  const f=newFlight('heymie')
  let session,listening=false
  class Recognition {
    start(){session=this;this.onstart()}
    abort(){}
  }
  const listener=createListener(Recognition,{
    status:state=>{listening=state!=='starting'},
    calls:()=>flap(f), fail:assert.fail
  })
  listener.start()
  session.onresult({results:[Object.assign([{transcript:'嘿咩'}],{isFinal:true})]})
  session.onend()
  assert.equal(listening,false)
  for(let i=0;i<36;i++){
    if(callMoving(f,false,listening,0))advance(f,phone,1/120,null,ignore)
  }
  listener.stop()
  assert.ok(f.y<.4)
  assert.equal(f.calls,1)
})

test('One phrase lifts once and the bird glides down again',()=>{
  const f=newFlight('heymie')
  flap(f)
  fly(f,.4)
  assert.ok(f.y>.33&&f.y<.37)
  fly(f,1.6)
  assert.ok(f.y>.5)
})

test('Two phrases in the same or consecutive recognition updates both count',()=>{
  for(const gap of [0,.1,.25]) {
    const f=newFlight('heymie')
    flap(f)
    fly(f,gap)
    flap(f)
    fly(f,.55)
    assert.ok(f.y>.18&&f.y<.24)
  }
})

test('One phrase per second allows recovery from the bottom',()=>{
  const f=newFlight('heymie')
  f.y=.935
  for(let i=0;i<4;i++){
    flap(f)
    fly(f,i===3?.4:1)
  }
  assert.ok(f.y<.56)
})

test('Four spaced phrases can collect the first three notes in either orientation',()=>{
  for(const g of [phone,geometry(16/9)]) {
    const f=newFlight('heymie')
    for(const gap of [1.4,1.8,1.7,3]){
      flap(f)
      fly(f,gap,g)
    }
    assert.equal(f.score,9)
    assert.equal(f.chain,3)
    assert.equal(f.lives,3)
  }
})
