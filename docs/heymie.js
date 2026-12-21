// Normalize only the two syllables. A similar first syllable or a loud sound
// on its own is never a command.
function normalize({transcript = ''}) {
  return transcript.normalize('NFKC').toLowerCase()
    .replace(/\b(?:he[iy]|mie)+\b/g, word => word.replace(/he[iy]/g, '嘿').replace(/mie/g, '咩'))
    .replace(/[\p{P}\s]+/gu, '').replace(/黑/g, '嘿').replace(/[滅\u706d]/g, '咩')
}

// Alternatives describe the same sound. Use the first matching hypothesis
// per result, and keep a trailing 嘿 when the two syllables are split.
function countCalls(entries) {
  let prefix = '', total = 0
  for (const entry of entries) {
    const options = Array.from(entry, alt => prefix + normalize(alt))
    const hit = options.find(text => text.includes('嘿咩'))
    if (hit) total += hit.match(/嘿咩/g).length
    const partial = hit ? hit.endsWith('嘿') : options.some(text => text.endsWith('嘿'))
    prefix = partial ? '嘿' : ''
  }
  return total
}

// The browser can repeatedly revise the interim suffix before settling on a
// final transcript. Never replay a call while the suffix is being revised.
export function createMatcher() {
  let seen = 0
  return results => {
    const entries = Array.from(results)
    const count = countCalls(entries)
    const extra = Math.max(0, count - seen)
    const settled = entries.length > 0 && entries.every(entry => entry.isFinal)
    seen = settled ? count : Math.max(seen, count)
    return extra
  }
}

function excerpt(result) {
  const text = result?.[0]?.transcript?.trim().replace(/\s+/g, ' ') ?? ''
  return Array.from(text).slice(0, 12).join('')
}

function trackSpeech({status, calls}) {
  let match = createMatcher()
  let finalized = 0, newSpeech = false, accepted = false

  function speechStart() {
    newSpeech = true
    status('hearing')
  }

  function result({results, resultIndex}) {
    const last = results[results.length - 1]
    if (!last) return
    // A few engines replace the single final result instead of appending.
    // Require a new speech event as evidence before accepting a repeat.
    if (newSpeech && finalized === 1 && results.length === 1 && resultIndex === 0) {
      match = createMatcher()
      finalized = 0
    }
    newSpeech = false
    if (results.length <= finalized) return
    const count = match(results)
    if (count) {
      accepted = true
      calls(count)
    }
    if (!last.isFinal) return
    finalized = results.length
    const text = excerpt(last)
    if (!accepted && text) status('miss', text)
    else if (!count) status('listening')
    accepted = false
  }

  function noMatch(event) {
    if (!accepted) status('miss', excerpt(event?.results?.[0]))
    accepted = false
  }

  return {speechStart, result, noMatch}
}

// Mobile sessions can end between utterances. Each restart gets a fresh
// matcher, and events from stopped sessions must stay silent.
export function createListener(Recognition, {status, calls, fail}) {
  let active = null, timer = null
  let hints = true, shortRuns = 0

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
    timer = setTimeout(begin, 180)
    status('starting')
  }

  function configure(session) {
    session.lang = 'zh-TW'
    session.continuous = true
    session.interimResults = true
    session.maxAlternatives = 4
    if (!hints || !('phrases' in session) || !globalThis.SpeechRecognitionPhrase) return
    try { session.phrases = [new SpeechRecognitionPhrase('嘿咩', 6)] }
    catch { hints = false }
  }

  function begin() {
    if (!Recognition) return error('unsupported')
    const started = Date.now()
    const speech = trackSpeech({status, calls})
    try {
      const session = active = new Recognition()
      configure(session)
      const current = fn => event => {
        if (active !== session) return
        clearTimeout(timer)
        fn(event)
      }
      function ended() {
        shortRuns = Date.now() - started < 1000 ? shortRuns + 1 : 0
        if (shortRuns >= 3) return error('disconnected')
        restart()
      }
      session.onstart = current(() => status('listening'))
      session.onsoundstart = current(() => status('hearing'))
      session.onspeechstart = current(speech.speechStart)
      session.onnomatch = current(speech.noMatch)
      session.onresult = current(event => {
        shortRuns = 0
        speech.result(event)
      })
      session.onerror = current(({error: reason}) => {
        if (reason === 'phrases-not-supported' && hints) {
          hints = false
          return restart()
        }
        if (reason === 'no-speech') return ended()
        error(reason)
      })
      session.onend = current(ended)
      timer = setTimeout(current(() => error('timeout')), 15000)
      session.start()
    } catch (e) {
      error(e.name === 'NotAllowedError' ? 'not-allowed' : 'unavailable')
    }
  }

  function start() {
    if (active) return
    clearTimeout(timer)
    shortRuns = 0
    begin()
  }

  return {start, stop}
}
