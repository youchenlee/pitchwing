import test from 'node:test'
import assert from 'node:assert/strict'
import {createListener, createMatcher} from '../docs/heymie.js'

const interim = transcript => Object.assign([{transcript}], {isFinal:false})
const final = transcript => Object.assign([{transcript}], {isFinal:true})

test('Ignore silence, unrelated words, incomplete calls and near misses', () => {
  for (const text of ['', '嗯嗯', '起飛', '嘿', '咩', '喵', '嘿咪', '黑妹', '嘿妹', '嘿嘿', '嘿你好咩']) {
    assert.equal(createMatcher()([final(text)]), 0, text)
  }
})

test('Match complete calls with punctuation, spaces or surrounding words', () => {
  for (const text of ['嘿咩', '黑咩', '嘿咩咩', '嘿， 咩！', '黑　咩', '我說「嘿咩」就飛']) {
    assert.equal(createMatcher()([final(text)]), 1, text)
  }
})

test('Emit once across partial, revised, repeated and finalized results', () => {
  const match = createMatcher()
  const updates = [interim('嘿'), interim('黑咩'), interim('黑咩'), interim('嘿'), final('嘿咩！')]
  assert.deepEqual(updates.map(item => match([item])), [0, 1, 0, 0, 0])
})

test('A call may span results and earlier final results must not replay', () => {
  const match = createMatcher()
  assert.equal(match([final('嘿')]), 0)
  assert.equal(match([final('嘿'), interim('咩')]), 1)
  assert.equal(match([final('嘿'), final('咩'), interim('嘿咩')]), 1)
  assert.equal(match([final('嘿'), final('咩'), final('嘿咩')]), 0)
})

test('Report every new call in a batch and only the new ones', () => {
  const match = createMatcher()
  assert.equal(match([interim('嘿咩嘿咩')]), 2)
  assert.equal(match([final('嘿咩，嘿咩')]), 0)
  assert.equal(match([final('嘿咩，嘿咩'), final('嘿咩 黑咩')]), 2)
})

function harness(Recognition) {
  const sessions=[], events=[]
  class Speech {
    start(){ sessions.push(this) }
    abort(){ this.onend() }
  }
  const listener=createListener(Recognition===undefined?Speech:Recognition,{
    status:s=>events.push(s), calls:n=>events.push(n), fail:e=>events.push(e)
  })
  listener.start()
  return {listener, sessions, events}
}

test('Speech recognition receives Taiwan Mandarin commands and discards stale events', () => {
  const {listener, sessions, events}=harness()
  const s=sessions[0]
  assert.equal(s.lang,'zh-TW')
  assert.equal(s.interimResults,true)
  s.onstart()
  s.onresult({results:[interim('嘿')]})
  s.onresult({results:[interim('嘿咩')]})
  s.onresult({results:[final('嘿咩')]})
  listener.stop()
  s.onresult({results:[final('嘿咩嘿咩')]})
  s.onerror({error:'network'})
  listener.start()
  sessions[1].onresult({results:[final('嘿咩')]})
  assert.deepEqual(events.filter(Number.isInteger),[1,1])
  assert.ok(!events.includes('network'))
  listener.stop()
})

test('Stopping cancels automatic restarts and errors interrupt listening',async()=>{
  const {listener,sessions,events}=harness()
  sessions[0].onend()
  listener.stop()
  await new Promise(resolve=>setTimeout(resolve,240))
  assert.equal(sessions.length,1)
  listener.start()
  sessions[1].onerror({error:'not-allowed'})
  sessions[1].onresult({results:[final('嘿咩')]})
  assert.deepEqual(events,['starting','not-allowed'])
  assert.deepEqual(harness(null).events,['unsupported'])
})

test('A mobile session can restart after silence and accept the next call', async () => {
  const {listener, sessions, events} = harness()
  sessions[0].onresult({results:[final('嘿咩')]})
  sessions[0].onerror({error:'no-speech'})
  sessions[0].onend()
  await new Promise(resolve => setTimeout(resolve, 240))
  assert.equal(sessions.length, 2)
  sessions[0].onresult({results:[final('嘿咩嘿咩')]})
  sessions[1].onstart()
  sessions[1].onresult({results:[final('嘿咩')]})
  assert.deepEqual(events, [1, 'starting', 'listening', 1])
  listener.stop()
})

test('Retry without hints when the browser rejects contextual phrases', async () => {
  const {listener, sessions, events} = harness()
  sessions[0].onerror({error:'phrases-not-supported'})
  sessions[0].onend()
  await new Promise(resolve => setTimeout(resolve, 240))
  assert.equal(sessions.length, 2)
  sessions[1].onresult({results:[final('嘿咩')]})
  sessions[1].onerror({error:'network'})
  assert.deepEqual(events, ['starting', 1, 'network'])
  listener.stop()
})
