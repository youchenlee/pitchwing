import test from 'node:test'
import assert from 'node:assert/strict'
import {createCallMatcher,frameSeconds} from '../docs/call-match.js'

// A synthetic two-syllable contour. Keep these tests independent of a speech
// service, audio drivers, recordings and the user's microphone.
const pattern=[[510,1810],[360,2150],[225,950],[320,2280],[560,2070]]
const other=[[850,1370],[930,1430],[240,980],[790,1330],[870,1350]]

function feed(matcher,{tones=pattern,rate=48000,amplitude=.08,frames=6,gap=0,pause=30,lead=20}={}) {
  const size=Math.round(frameSeconds*rate)
  const events=[]
  function send(samples) {
    const {event}=matcher.push(samples)
    if(event)events.push(event)
  }
  const silent=n=>{for(let i=0;i<n;i++)send(new Float32Array(size))}
  silent(lead)
  for(const [i,[a,b]] of tones.entries()) {
    if(i===2)silent(gap)
    for(let j=0;j<frames;j++) {
      send(Float32Array.from({length:size},(_,k)=>{
        const t=(k+j*size)*Math.PI*2/rate
        return amplitude*(Math.sin(t*a)+.45*Math.sin(t*b))
      }))
    }
  }
  silent(pause)
  return events
}

for (const rate of [16000,44100,48000,96000]) {
  test('Learn a call, then flap once per repeat at '+rate+' Hz',()=>{
    const matcher=createCallMatcher()
    assert.deepEqual(feed(matcher,{rate}),['learned'])
    assert.ok(matcher.ready)
    assert.deepEqual(feed(matcher,{rate,frames:5,amplitude:.025}),['hit'])
    assert.deepEqual(feed(matcher,{rate,frames:8,gap:10}),['hit'])
    assert.deepEqual(feed(matcher,{rate,frames:5,gap:4}),['hit'])
  })
}

test('Silence, a single sustained sound and very short clicks do not calibrate',()=>{
  const matcher=createCallMatcher()
  feed(matcher,{amplitude:0})
  feed(matcher,{tones:[[220,440]],frames:32})
  feed(matcher,{frames:1})
  assert.equal(matcher.ready,false)
})

test('A different call, a partial phrase and ambient sounds cannot lift the bird',()=>{
  const matcher=createCallMatcher()
  feed(matcher)
  for(const tones of [other,pattern.slice(0,2),pattern.slice(2),[...pattern].reverse()]) {
    assert.ok(!feed(matcher,{tones}).includes('hit'))
  }
  assert.deepEqual(feed(matcher),['hit'])
  assert.deepEqual(feed(matcher,{amplitude:0}),[])
})

test('Resetting on pause clears fragments without forgetting a calibrated call',()=>{
  const matcher=createCallMatcher()
  feed(matcher)
  feed(matcher,{tones:pattern.slice(0,2),pause:0})
  matcher.reset()
  assert.ok(!feed(matcher,{tones:pattern.slice(2)}).includes('hit'))
  assert.deepEqual(feed(matcher),['hit'])
})

test('A short gap during calibration must not merge the first two commands',()=>{
  for (const pause of [3,5,8,12,15]) {
    const matcher=createCallMatcher()
    const first=feed(matcher,{pause})
    const next=feed(matcher,{lead:0})
    assert.deepEqual([...first,...next],['learned','hit'])
    assert.deepEqual(feed(matcher),['hit'])
  }
})

test('A faster repeat still matches after a slow first demonstration',()=>{
  const matcher=createCallMatcher()
  assert.deepEqual(feed(matcher,{frames:9}),['learned'])
  assert.deepEqual(feed(matcher,{frames:5}),['hit'])
})

test('Two identical calls still allow a slightly higher or lower repeat',()=>{
  const matcher=createCallMatcher()
  assert.deepEqual(feed(matcher),['learned'])
  assert.deepEqual(feed(matcher),['hit'])
  for(const scale of [1.06,.92]) {
    const tones=pattern.map(pair=>pair.map(hz=>hz*scale))
    assert.deepEqual(feed(matcher,{tones}),['hit'])
    assert.deepEqual(feed(matcher,{tones:tones.slice(0,2)}),['miss'])
    assert.deepEqual(feed(matcher,{tones:tones.slice(2)}),['miss'])
  }
})

test('A 352 ms pause between syllables is allowed, but a long break splits them',()=>{
  const matcher=createCallMatcher()
  feed(matcher)
  assert.deepEqual(feed(matcher,{gap:22,pause:3}),['hit'])
  assert.deepEqual(feed(matcher,{gap:30}),['miss','miss'])
})

test('A clear repeat fires during the last vowel, without waiting for silence',()=>{
  const matcher=createCallMatcher()
  assert.deepEqual(feed(matcher),['learned'])
  assert.deepEqual(feed(matcher,{tones:pattern.slice(0,2),pause:0}),[])
  assert.deepEqual(feed(matcher,{tones:pattern.slice(2),lead:0,pause:0}),['hit'])
  // The tail and the final comparison must not flap again.
  assert.deepEqual(feed(matcher,{tones:pattern.slice(-1),frames:5,lead:0,pause:3}),[])
  assert.deepEqual(feed(matcher,{lead:0,pause:0}),['hit'])
})

test('Holding the same vowel across the length limit cannot repeat a flap',()=>{
  const matcher=createCallMatcher()
  feed(matcher)
  feed(matcher)
  assert.deepEqual(feed(matcher,{pause:0}),['hit'])
  assert.deepEqual(feed(matcher,{tones:pattern.slice(-1),frames:115,lead:0}),[])
  assert.deepEqual(feed(matcher),['hit'])
})

test('Pausing during a live match clears the latch but keeps calibration',()=>{
  const matcher=createCallMatcher()
  feed(matcher)
  assert.deepEqual(feed(matcher,{pause:0}),['hit'])
  matcher.reset()
  assert.deepEqual(feed(matcher,{lead:0,pause:0}),['hit'])
})
