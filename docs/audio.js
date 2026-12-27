import {detectPitch} from './pitch.js?v=stars1'
import {middle,pitchY,semitones} from './flight.js'

let context,analyser,source,samples,stream,request=0
let audible=true
export function unlock() {
  const Audio=window.AudioContext||window.webkitAudioContext
  if (!Audio) return
  context??=new Audio()
  if(context.state!=='running')context.resume().catch(()=>{})
}
export function setSound(enabled) {audible=enabled}

function tone(hz,len,level,delay=0,end=hz,preview=false) {
  if((!audible&&!preview)||!context||context.state==='closed')return
  const osc=context.createOscillator(), vol=context.createGain()
  const time=context.currentTime+delay
  osc.type='triangle'
  osc.frequency.setValueAtTime(hz,time)
  osc.frequency.exponentialRampToValueAtTime(end,time+len)
  vol.gain.setValueAtTime(.00001,time)
  vol.gain.exponentialRampToValueAtTime(level*(stream?.active ? .32 : 1),time+.012)
  vol.gain.exponentialRampToValueAtTime(.00001,time+len)
  osc.connect(vol).connect(context.destination)
  osc.start(time);osc.stop(time+len+.01)
  return osc
}
export const audioClock=()=>context.currentTime
export const guideTone=(hz,duration,preview=false)=>tone(hz,duration,preview ? .12 : .23,0,hz,preview)
export const tick=()=>tone(1540,.026,.075)
const tune=[523.25,659.26,783.99,880,1046.5,880,783.99,659.26,587.33,783.99,987.77,1174.66]
const cues={start:[440,554.37,659.26],end:[392,329.63,261.63,196],bonus:[784,988,1174.66,1568],on:[659,988],tap:[622]}
export function sound(type,n=0) {
  if(type==='hit')return tone(200,.29,.25,0,73)
  if(type==='flap')return tone(410,.11,.07,0,795)
  if(type==='catch')return tone(tune[n%tune.length],.33,.21)
  if(type==='pass')return tone(392,.16,.12)
  const seq=cues[type]
  seq?.forEach((hz,i)=>tone(hz,type==='end' ? .41 : .22,.15,i*(type==='end' ? .14 : .073)))
}

function stop(s) {s?.getTracks().forEach(track=>track.stop())}
export function micOff() {
  request++
  source?.disconnect()
  analyser?.disconnect()
  stop(stream)
  stream=source=analyser=null
  resetVoice()
}
export function micEnabled(enabled) {
  stream?.getAudioTracks().forEach(track=>{track.enabled=enabled})
  resetVoice()
}
export async function micOn(lost, mode=false) {
  micOff()
  unlock()
  const speech=mode===true
  if(!context||!navigator.mediaDevices?.getUserMedia)throw new Error('unavailable')
  const id=request
  const live=await navigator.mediaDevices.getUserMedia({
    audio:{echoCancellation:true,noiseSuppression:speech,autoGainControl:speech,channelCount:1}, video:false
  })
  if(id!==request){stop(live);return false}
  stream=live
  stream.getAudioTracks()[0].addEventListener('ended',()=>{if(id===request)lost()})
  source=context.createMediaStreamSource(stream)
  analyser=context.createAnalyser()
  if(mode==='song')analyser.fftSize=context.sampleRate>52000?16384:8192
  else analyser.fftSize=speech?8192:(context.sampleRate>52000?4096:2048)
  samples=new Float32Array(analyser.fftSize)
  source.connect(analyser)
  return true
}

// Read disjoint frames from the analyser's rolling history. The audio clock
// keeps syllables the same length even when rendering slows on a phone.
export function micFrames(seconds,receive) {
  const rate=context.sampleRate
  const stride=Math.round(rate*seconds)
  const clock=()=>Math.round(context.currentTime*rate)
  let cursor=clock()
  return () => {
    const now=clock()
    if(!analyser||now-cursor<stride)return
    analyser.getFloatTimeDomainData(samples)
    cursor=Math.max(cursor,now-samples.length)
    while(now-cursor>=stride) {
      const i=samples.length-(now-cursor)
      receive(samples.subarray(i,i+stride),(cursor+stride/2)/rate,rate)
      cursor+=stride
    }
  }
}
let readAt=0,lastVoiced=-1,history=[],freq=0
export function resetVoice() {
  readAt=0;lastVoiced=-1;history=[];freq=0
}
export function readMic(now) {
  if(!analyser||now-readAt<.020) return
  readAt=now
  analyser.getFloatTimeDomainData(samples)
  const hz=detectPitch(samples,context.sampleRate)
  if(hz===0)return 0
  if(now-lastVoiced>.22)history.length=0
  lastVoiced=now
  history.push(hz)
  if(history.length>3)history.shift()
  freq=middle(history)
  return freq
}
export function input(now,center) {
  if(now-lastVoiced>.34||!freq)return null
  return pitchY(freq,center)
}
export function calibrator() {
  const span=[]
  let last=0
  return function add(t,hz) {
    if(t-last>.32)span.length=0
    if(!hz)return {progress:Math.min(1,span.length/24)}
    if(span.length>0 && Math.abs(semitones(hz,middle(span)))>2.3)span.length=0
    last=t
    span.push(hz)
    if(span.length>=24)return {progress:1,center:middle(span)}
    return {progress:span.length/24}
  }
}
