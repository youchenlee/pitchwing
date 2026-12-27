// The browser may withdraw a screen lock at any time, including on low battery.
const activeStates = new Set(['calibrate', 'practice', 'ready', 'count', 'play','songPlay'])

export function createScreenLock(api, onChange = () => {}) {
  let wanted = false
  let pending = false
  let lock = null

  function forget(sentinel) {
    if (lock !== sentinel) return
    lock = null
    onChange(false)
  }

  async function release(sentinel) {
    if (!sentinel) return
    forget(sentinel)
    try { await sentinel.release() } catch { /* The OS may already have released it. */ }
  }

  return async function sync(state, visible) {
    wanted = visible && activeStates.has(state)
    if (!wanted) return release(lock)
    if (!api || pending || lock) return

    pending = true
    try {
      const sentinel = await api.request('screen')
      // Pause or navigation can happen before request() finishes.
      if (!wanted || sentinel.released) return release(sentinel)
      lock = sentinel
      sentinel.addEventListener('release', () => forget(sentinel), { once: true })
      onChange(true)
    } catch {
      // A denied request must never interrupt flight.
    } finally {
      pending = false
    }
  }
}
