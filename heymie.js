// A single utterance can be split over recognition results. The browser may
// rewrite the interim suffix several times before returning a final result.
export function createMatcher() {
  let seen = 0
  return results => {
    const entries = Array.from(results)
    const text = entries.map(entry => entry[0]?.transcript ?? '').join('')
      .replace(/[\p{P}\s]+/gu, '')
    const count = text.match(/[嘿黑]咩/gu)?.length ?? 0
    const extra = Math.max(0, count - seen)
    const settled = entries.length > 0 && entries.every(entry => entry.isFinal)
    seen = settled ? count : Math.max(seen, count)
    return extra
  }
}

// Some mobile browsers end a continuous session between utterances.
// A new session needs a fresh matcher, and stopped sessions must stay silent.
export function createListener(Recognition, {status, calls, fail}) {
  let active = null
  let timer = null
  let hints = true
  let shortRuns = 0

  function stop() {
    clearTimeout(timer)
    const old = active
    active = null
    try { old?.abort() } catch { /* Already ended. */ }
  }

  function error(reason) {
    stop()
    fail(reason)
  }

  function restart() {
    stop()
    status('starting')
    timer = setTimeout(start, 180)
  }

  function start() {
    if (!Recognition) return error('unsupported')
    if (active) return
    const started = Date.now()
    const match = createMatcher()
    let session
    try {
      session = new Recognition()
      active = session
      session.lang = 'zh-TW'
      session.continuous = true
      session.interimResults = true
      if (hints && 'phrases' in session && globalThis.SpeechRecognitionPhrase) {
        try { session.phrases = [new SpeechRecognitionPhrase('嘿咩', 6)] }
        catch { hints = false }
      }
      session.onstart = () => {
        if (active === session) status('listening')
      }
      session.onresult = event => {
        if (active !== session) return
        shortRuns = 0
        const count = match(event.results)
        if (count) calls(count)
        else if (event.results[event.results.length - 1]?.isFinal) status('listening')
      }
      session.onerror = event => {
        if (active !== session) return
        if (event.error === 'phrases-not-supported' && hints) {
          hints = false
          return restart()
        }
        if (event.error !== 'no-speech') error(event.error)
      }
      session.onend = () => {
        if (active !== session) return
        active = null
        shortRuns = Date.now() - started < 1000 ? shortRuns + 1 : 0
        if (shortRuns >= 3) return error('disconnected')
        restart()
      }
      session.start()
    } catch (e) {
      error(e.name === 'NotAllowedError' ? 'not-allowed' : 'unavailable')
    }
  }

  return {start, stop}
}
