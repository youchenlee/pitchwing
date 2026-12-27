import test from 'node:test'
import assert from 'node:assert/strict'
import {newSightScore,TWINKLE,createRun} from '../docs/song.js'
import {staffPage,staffReview} from '../docs/staff.js'

test('The sight-reading display shows both systems, with no answer labels',()=>{
  const score=newSightScore(()=>.25)
  const html=staffPage(score,0)
  assert.equal(html.match(/class="staff"/g).length,2)
  assert.equal(html.match(/data-note=/g).length,14)
  assert.equal(html.match(/fill="var\(--paper\)"/g).length,2)
  assert.match(html,/第 3 至 4 小節/)
  assert.doesNotMatch(html,/>[A-G][45]<|>Do<|>Re<|>Mi<|>Sol<|Hz|音分/)
})

test('The staff uses equal diatonic steps, including E to F and B to C',()=>{
  const score=newSightScore(()=>.25)
  score.notes.forEach((note,i)=>{note.degree=i%8})
  const html=staffPage(score,0)
  const heights=Array.from(html.matchAll(/translate\(\d+ ([\d.]+)\)/g),m=>Number(m[1]))
  assert.deepEqual(heights.slice(0,8),[90,84.5,79,73.5,68,62.5,57,51.5])
  assert.equal(html.match(/M-11 0H11/g).length,2)
})

test('Every pair of Twinkle systems follows the score, including the final double bar',()=>{
  for(let first=0;first<=28;first+=7) {
    const html=staffPage(TWINKLE,first)
    const indices=Array.from(html.matchAll(/data-note="(\d+)"/g),m=>Number(m[1]))
    assert.deepEqual(indices,Array.from({length:14},(_,i)=>first+i))
    assert.equal(html.includes('M310 35v44'),first===28)
  }
})

test('The review reveals the score and distinguishes misses from short notes',()=>{
  const score=newSightScore(()=>.25)
  const run=createRun(score)
  run.sample(.26,261.63)
  const html=staffReview(score,run.finish().results)
  assert.equal(html.match(/>漏唱</g).length,13)
  assert.equal(html.match(/>太短</g).length,1)
  assert.match(html,/>C4<tspan/)
  assert.doesNotMatch(html,/NaN|null|undefined/)
})
