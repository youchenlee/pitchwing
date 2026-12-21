import test from 'node:test'
import assert from 'node:assert/strict'
import {advance,flap,geometry,newFlight} from '../docs/flight.js'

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
