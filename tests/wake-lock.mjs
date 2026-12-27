import test from 'node:test'
import assert from 'node:assert/strict'
import {createScreenLock} from '../docs/wake-lock.js'

class Lock extends EventTarget {
  released = false
  async release() {
    if (this.released) return
    this.released = true
    this.dispatchEvent(new Event('release'))
  }
}

function setup(request = () => new Lock()) {
  const requests = [], changes = []
  const api = {async request(type) {
    requests.push(type)
    return request()
  }}
  const sync = createScreenLock(api, held => changes.push(held))
  return {sync, requests, changes}
}

for (const state of ['calibrate','practice','ready','count','play','songPlay']) {
  test('Hold one screen lock during visible ' + state, async () => {
    const lock = new Lock()
    const {sync, requests, changes} = setup(() => lock)
    await sync(state, false)
    assert.equal(requests.length, 0)
    await Promise.all([sync(state, true), sync(state, true)])
    await sync('play', true)
    assert.deepEqual(requests, ['screen'])
    assert.equal(changes.at(-1), true)
    await sync('play', false)
    assert.equal(lock.released, true)
    assert.equal(changes.at(-1), false)
  })
}

test('Inactive states release the lock and do not request another', async () => {
  for (const state of ['home','pause','over','help','problem','lost','songIntro','songPause','songResult']) {
    const lock = new Lock()
    const {sync, requests, changes} = setup(() => lock)
    await sync('play', true)
    await sync(state, true)
    await sync(state, true)
    assert.equal(lock.released, true, state)
    assert.equal(changes.at(-1), false)
    assert.deepEqual(requests, ['screen'])
  }
})

test('A late lock after pause is released immediately', async () => {
  const lock = new Lock()
  let resolve
  const waiting = new Promise(done => { resolve = done })
  const {sync, changes} = setup(() => waiting)
  const starting = sync('play', true)
  const pausing = sync('pause', true)
  resolve(lock)
  await Promise.all([starting, pausing])
  assert.equal(lock.released, true)
  assert.ok(!changes.includes(true))
})

test('System release clears status and the next sync reacquires', async () => {
  const lock = new Lock()
  const {sync, requests, changes} = setup(() => lock.released ? new Lock() : lock)
  await sync('ready', true)
  await lock.release()
  assert.equal(changes.at(-1), false)
  assert.equal(requests.length, 1)
  await sync('play', true)
  assert.equal(requests.length, 2)
  assert.equal(changes.at(-1), true)
})

test('Unsupported or denied screen locks never block gameplay', async () => {
  await createScreenLock(null)('play', true)
  const {sync, changes} = setup(() => Promise.reject(new Error('denied')))
  await sync('play', true)
  assert.ok(!changes.includes(true))
})
