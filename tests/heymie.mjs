import test from 'node:test'
import assert from 'node:assert/strict'
import {createListener, createMatcher} from '../docs/heymie.js'

const interim = transcript => Object.assign([{transcript}], {isFinal:false})
const final = transcript => Object.assign([{transcript}], {isFinal:true})
const choices = (...texts) => Object.assign(texts.map(transcript=>({transcript})), {isFinal:true})

test('Ignore silence, unrelated words, incomplete calls and near misses', () => {
  for (const text of ['', '嗯嗯', '起飛', '嘿', '咩', '喵', '嘿咪', '黑妹', '嘿妹', '嘿嘿', '嘿你好咩', 'hey me', 'they mie', 'hey mien']) {
    assert.equal(createMatcher()([final(text)]), 0, text)
  }
})

test('Match complete calls with punctuation, spaces or surrounding words', () => {
  for (const text of ['嘿咩', '黑咩', '嘿咩咩', '嘿， 咩！', '黑　咩', '我說「嘿咩」就飛', '嘿滅', 'hey mie', 'HEI MIE', 'hey，咩']) {
    assert.equal(createMatcher()([final(text)]), 1, text)
  }
})

test('Alternative spellings of one sound give only one flap', () => {
  const match = createMatcher()
  const first = choices('嘿妹', '嘿咩', '黑咩', 'hey mie')
  assert.equal(match([first]), 1)
  assert.equal(match([first, choices('黑面', '嘿咪', '嘿妹', '嘿滅')]), 1)
  assert.equal(createMatcher()([choices('黑面', '嘿咪', '嘿妹')]), 0)
  assert.equal(createMatcher()([choices('嘿咩', '嘿咩嘿咩')]), 1)
})

test('Split alternatives and consecutive romanized calls are accepted', () => {
  assert.equal(createMatcher()([choices('嗨', '嘿'), choices('面', '咩')]), 1)
  assert.equal(createMatcher()([final('嘿咩嘿'), choices('滅嘿咩', '咩嘿咩')]), 3)
  assert.equal(createMatcher()([final('heymieheymie')]), 2)
  assert.equal(createMatcher()([final('hey'), final('mie')]), 1)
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
    status:(s, value)=>events.push(value===undefined?s:[s,value]), calls:n=>events.push(n), fail:e=>events.push(e)
  })
  listener.start()
  return {listener, sessions, events}
}

test('Speech recognition receives Taiwan Mandarin commands and discards stale events', () => {
  const {listener, sessions, events}=harness()
  const s=sessions[0]
  assert.equal(s.lang,'zh-TW')
  assert.equal(s.interimResults,true)
  assert.equal(s.maxAlternatives,4)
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

test('Show speech activity and a bounded excerpt for misses without flapping', () => {
  const {listener, sessions:[s], events} = harness()
  s.onstart()
  s.onsoundstart()
  s.onspeechstart()
  s.onresult({results:[interim('嘿')]})
  s.onresult({results:[final('  這  是非常長的一串中文句子  語音測試  ')]})
  s.onnomatch({})
  listener.stop()
  s.onspeechstart()
  s.onnomatch({})
  assert.deepEqual(events, [
    'listening', 'hearing', 'hearing', ['miss', '這 是非常長的一串中文句'], ['miss', '']
  ])
})

test('Successful interim matches cannot be retracted by revised final results', () => {
  const {listener, sessions:[s], events} = harness()
  s.onresult({results:[interim('嘿咩')]})
  s.onresult({results:[final('嘿妹')]})
  s.onresult({results:[final('嘿妹'), interim('嘿咩')]})
  s.onresult({results:[final('嘿妹'), final('嘿咩')]})
  s.onresult({results:[final('嘿妹'), final('嘿咩')]})
  s.onresult({results:[final('嘿妹'), final('嘿咩'), final('嗨')]})
  assert.deepEqual(events, [1, 'listening', 1, 'listening', ['miss', '嗨']])
  listener.stop()
})

test('A fresh speech start distinguishes latest-only finals from repeated callbacks', () => {
  const {listener, sessions:[s], events} = harness()
  const call = {resultIndex:0, results:[final('嘿咩')]}
  s.onspeechstart()
  s.onresult(call)
  s.onresult(call)
  s.onsoundstart()
  s.onresult(call)
  s.onspeechstart()
  s.onresult(call)
  s.onresult(call)
  s.onspeechstart()
  s.onresult({resultIndex:1, results:[final('嘿咩'), final('嘿咩')]})
  assert.deepEqual(events.filter(Number.isInteger), [1,1,1])
  listener.stop()
})

test('Silent startup fails and later activity cancels the watchdog', t => {
  t.mock.timers.enable({apis:['setTimeout']})
  const {listener, sessions, events} = harness()
  t.mock.timers.tick(15000)
  sessions[0].onstart()
  assert.deepEqual(events, ['timeout'])
  listener.start()
  sessions[1].onstart()
  t.mock.timers.tick(15000)
  assert.deepEqual(events, ['timeout', 'listening'])
  listener.stop()
})

test('No-speech can restart without onend, while permission errors cannot restart', t => {
  t.mock.timers.enable({apis:['setTimeout']})
  const {listener, sessions, events} = harness()
  sessions[0].onerror({error:'no-speech'})
  t.mock.timers.tick(200)
  assert.equal(sessions.length, 2)
  sessions[1].onerror({error:'not-allowed'})
  sessions[1].onend()
  t.mock.timers.tick(20000)
  assert.equal(sessions.length, 2)
  assert.deepEqual(events, ['starting', 'not-allowed'])
  listener.stop()
})

test('Rapid disconnects are bounded, and manual retry gets a fresh attempt', t => {
  t.mock.timers.enable({apis:['setTimeout']})
  const {listener, sessions, events} = harness()
  for (let i=0; i<3; i++) {
    sessions[i].onend()
    t.mock.timers.tick(200)
  }
  assert.deepEqual(events, ['starting', 'starting', 'disconnected'])
  listener.start()
  sessions[3].onend()
  t.mock.timers.tick(200)
  assert.equal(sessions.length, 5)
  listener.stop()
})
