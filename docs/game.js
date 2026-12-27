import {createListener} from './heymie.js?v=localcall2'
import {createCallMatcher,frameSeconds} from './call-match.js?v=live5'
import {createScreenLock} from './wake-lock.js?v=stars1'
import {award,logo,heart,bird,note} from './art.js'
import {sky,menuBird,paint} from './sky.js'
import {clamp,geometry,newFlight,flap,advance,callMoving,endPractice,noteName} from './flight.js?v=flap3'
import {course,clearEffects,burst,popup} from './course.js'
import {unlock,setSound,sound,micOn,micOff,micFrames,micEnabled,readMic,input,calibrator} from './audio.js?v=stars1'
import {createSongMode} from './song-mode.js?v=sight1'

const el=id=>document.getElementById(id)
const canvas=el('scene'),ctx=canvas.getContext('2d')
const dialog=el('dialog'),pitchLabel=el('pitchHud').querySelector('span')
const scene=el('game')
const syncScreen=createScreenLock(navigator.wakeLock, held=>{
  el('pause').title=held?'暫停遊戲（螢幕保持開啟中）':'暫停遊戲'
})
function updateScreen() {
  void syncScreen(state,document.visibilityState==='visible')
}
function get(key) {try{return localStorage.getItem('pitchwing.'+key)}catch{return null}}
function save(key,value) {try{localStorage.setItem('pitchwing.'+key,value)}catch{}}
function copyIcon(icon) {
  const c=icon.cloneNode()
  c.getContext('2d').drawImage(icon,0,0)
  return c
}
const show=(id,visible)=>{el(id).hidden=!visible}
function write(node,message) {if(node.textContent!==message)node.textContent=message}
const svg=id=>'<svg aria-hidden="true"><use href="#'+id+'"/></svg>'

let width,height,geo
let state='home', flight=null, center=0, sample, count=0, previewAt=0, lastFrame=0
let needsDraw=true, micTimer=0
let practiceY=.5, previousBest=0, best=Number(get('best'))||0
let soundOn=get('sound')!=='off'
const Recognition=window.SpeechRecognition||window.webkitSpeechRecognition
const listener=createListener(Recognition,{status:listenStatus,calls:heard,fail:heymieError})
let listening=false, callUntil=0, callsLeft=0
let matcher=null, readCalls=null, framesTimer=0, messageUntil=0
let lastAudioFrame=0, lastSignal=0
const song=createSongMode({change,panel,home,get,save,svg,el,write})
const isCallMode=()=>flight?.mode==='heymie'
const inCallGame=()=>isCallMode()&&['ready','play'].includes(state)
function resize() {
  needsDraw=true
  width=canvas.width=scene.clientWidth
  height=canvas.height=scene.clientHeight
  ctx.imageSmoothingEnabled=false
  geo=geometry(width/height)
  if(state==='songPlay')song.resize()
}
function soundUI() {
  setSound(soundOn)
  el('audio').innerHTML=svg(soundOn?'speaker':'silent')
  el('audio').setAttribute('aria-label',soundOn?'關閉音效':'開啟音效')
}
function hud() {
  if(!flight) return
  el('lives').setAttribute('aria-label','剩下 '+flight.lives+' 顆心')
  ;[...el('lives').children].forEach((life,i)=>life.classList.toggle('lost',i>=flight.lives))
  write(el('points'),String(flight.score))
  write(el('chain'),flight.chain+' 連擊')
  show('chain',flight.chain>=2)
  if(flight.score>best){
    best=flight.score
    save('best',String(best))
  }
}
function change(next) {
  state=next
  updateScreen()
  needsDraw=true
  clearInterval(micTimer)
  const readPitch=['calibrate','practice'].includes(next)||
    (flight?.mode==='voice'&&['count','play'].includes(next))
  if(!inCallGame())stopListening()
  if(readPitch)micTimer=setInterval(()=>samplePitch(performance.now()/1000),30)
  const singing=state==='songPlay'
  if(singing)micTimer=setInterval(keepInSync,20)
  scene.classList.toggle('singing',singing)
  show('songScore',singing)
  show('songPanel',singing&&!song.sight)
  show('sightPanel',singing&&song.sight)
  el('scene').setAttribute('aria-label',singing?'跟著節拍演唱':'穿越石柱，收集音符')
  const flying=Boolean(flight)
  const home=state==='home'||state==='help'
  show('home',home)
  show('help',home)
  show('best',!flying&&!next.startsWith('song'))
  show('lives',flying)
  show('scorebar',flying)
  show('pause',flying||singing)
  show('tip',state==='ready')
  show('count',state==='count')
  show('pitchHud',inCallGame()||(flying&&flight.mode==='voice'&&state!=='over'))
  if(next==='ready') {
    show('resetCall',false)
    write(el('tip').querySelector('strong'),isCallMode()?'說「嘿咩」起飛':'點一下起飛')
    write(el('tip').querySelector('span'),isCallMode()?'每說一次，拍翅一下':'點畫面或按空白鍵拍翅')
  }
  scene.classList.toggle('active',flying)
  write(el('record'),String(best))
  if(dialog.open)dialog.close()
  if(singing||['play','ready','count'].includes(next))document.activeElement?.blur()
}
function panel(title,content,actions,close=home) {
  write(el('panelTitle'),title)
  el('content').innerHTML=content
  el('actions').replaceChildren()
  actions.forEach(([text,fn,primary],i)=>{
    const btn=document.createElement('button')
    btn.innerHTML=text
    btn.className=(primary??(i===0))?'primary':'secondary'
    btn.onclick=fn
    el('actions').append(btn)
  })
  el('close').onclick=close
  dialog.oncancel=event=>{event.preventDefault();close()}
  if(!dialog.open) dialog.showModal()
  dialog.scrollTop=0
  el('actions').firstElementChild?.focus({preventScroll:true})
}
function home() {
  song.stop()
  matcher=null
  flight=null
  micOff()
  change('home')
  document.activeElement?.blur()
}
function help() {
  change('help')
  const lines=[
    [svg('mic'),'哼唱飛行','用舒服的音高哼一秒。哼高音上升，低音下降，換氣時會緩緩往下飛。'],
    [svg('star'),'歌曲模式','跟著星星唱〈小星星〉。固定 C4 到 A4，唱準 40 個音就過關。'],
    [svg('staffIcon'),'視唱模式','先看五線譜。倒數四拍後唱出指標標記的音符，空心符頭唱兩拍。唱完可對照樂譜查看音準。'],
    [svg('call'),'嘿咩模式','第一聲「嘿咩」讓小鳥試飛，第二聲就出發。之後每說一次就拍翅一下。'],
    [svg('pad'),'觸控或鍵盤','點畫面或按空白鍵拍翅，放開就會下降。按 P 或 Esc 暫停。'],
    ['<span id="helpNote"></span>','穿過石柱，收集音符','穿過一對石柱得 1 分，同時吃到音符則得 3 分。撞到石柱會失去一顆心。'],
    ['<span id="helpHeart"></span>','連擊補心','每連續收集 5 個音符，補一顆心。滿心時額外得 5 分。']
  ]
  panel('玩法說明',lines.map(([img,title,body])=>'<div class="help-line"><span>'+img+'</span><div><strong>'+title+'</strong>'+body+'</div></div>').join(''),[['知道了',home]])
  el('helpNote').append(copyIcon(note))
  el('helpHeart').append(copyIcon(heart))
}

function heymieMenu() {
  change('heymieIntro')
  const actions=[[svg('mic')+'開始聆聽',startLocal]]
  if(Recognition)actions.push(['改用瀏覽器語音辨識',browserMenu])
  panel('嘿咩模式','<div class="call-phrase">'+svg('call')+'嘿咩！</div>'+
    '<p>第一聲「嘿咩」原地試飛，<br>第二聲出發。每聲之間稍微停一下。</p>'+
    '<small>在裝置上比對你的發音，不上傳聲音。<br>每說一次拍翅一下，停下來就會下降。</small>',actions)
}

function browserMenu() {
  panel('瀏覽器語音辨識','<p>直接說「嘿咩」起飛，免校準。</p>'+
    '<small>瀏覽器可能將語音送到服務商處理。辨識失敗時，畫面會短暫顯示聽到的文字。</small>',
    [[svg('mic')+'開始辨識',()=>{matcher=null;start('heymie')}],['返回',heymieMenu]],heymieMenu)
}

function stopListening() {
  endPractice(flight)
  clearInterval(framesTimer)
  readCalls=null
  listener.stop()
  listening=false
  messageUntil=callsLeft=callUntil=0
  show('levels',false)
  show('callout',false)
  el('pitchHud').classList.remove('heard')
}

function listenStatus(status,text='') {
  if(!inCallGame())return
  listening=status!=='starting'
  if(status==='miss') {
    messageUntil=performance.now()+1900
    const msg=text?'聽成「'+Array.from(text).slice(0,8).join('')+'」':'沒認出「嘿咩」'
    write(pitchLabel,msg)
    return
  }
  if(status!=='hearing'&&performance.now()<messageUntil)return
  const idle=flight.calls?'已拍翅 '+flight.calls+' 次':'聆聽中 · 嘿咩'
  const labels={starting:'啟動語音辨識中…',hearing:'收音中…',listening:idle,quiet:'沒收到聲音，請靠近麥克風'}
  write(pitchLabel,labels[status])
}

function startLocal() {
  matcher=createCallMatcher()
  reconnectCall()
}
function reconnectCall() {
  if(!flight?.lives)flight=null
  connect(()=>flight?listenForTakeoff():start('heymie'),true)
}
function callPrompt() {
  const repeat=matcher.ready
  const tip=el('tip')
  write(tip.querySelector('strong'),repeat?'再說「嘿咩」出發':'說「嘿咩」試飛')
  write(tip.querySelector('span'),repeat?'已校準，每說一次拍翅一下':'第一聲先試飛，石柱會留在原地')
  show('resetCall',repeat)
}

function localFrame(samples) {
  if(!inCallGame()||document.hidden)return
  const {level,active,event,held}=matcher.push(samples)
  lastAudioFrame=performance.now()
  if(active)lastSignal=lastAudioFrame
  const volume=clamp(1+Math.log10(Math.max(.0001,level))*.34,0,1)
  el('levels').style.setProperty('--volume',Math.round(100*volume)+'%')
  if(event==='hit')return heard(1)
  if(held)return
  if(event==='learned') {
    messageUntil=0
    callFlap(true)
    callPrompt()
  }
  if(event==='miss')return listenStatus('miss')
  if(lastAudioFrame-lastSignal>5000)return listenStatus('quiet')
  listenStatus(active?'hearing':'listening')
}

function listenForTakeoff() {
  unlock()
  change('ready')
  if(!matcher) {
    listenStatus('starting')
    return listener.start()
  }
  micEnabled(true)
  matcher.reset()
  callPrompt()
  show('levels',true)
  lastSignal=lastAudioFrame=performance.now()
  listenStatus('listening')
  readCalls=micFrames(frameSeconds,localFrame)
  // If animation frames stall while audio keeps arriving, keep the bird
  // and the microphone on the same clock. Never run the game in the background.
  framesTimer=setInterval(keepInSync,20)
}
function keepInSync() {
  const now=performance.now()
  if(!document.hidden&&now-lastFrame*1000>32)drawFrame(now)
}

function heymieError(reason) {
  const messages={
    'language-not-supported':'這個裝置目前無法辨識台灣華語。',
    'not-allowed':'請在瀏覽器的網站設定中允許使用麥克風和語音辨識。',
    'service-not-allowed':'瀏覽器已停用語音辨識服務。',
    'audio-capture':'無法使用麥克風。請確認麥克風已連接，並關閉其他正在收音的程式。',
    network:'語音辨識服務連線失敗。',
    timeout:'等不到瀏覽器的回應。'
  }
  change('speechError')
  const buttons=[['改用本機比對',startLocal],['重新辨識',listenForTakeoff],['回主畫面',home]]
  panel('語音辨識中斷','<p>'+(messages[reason]||'語音辨識已停止。')+'</p>'+
    '<small>改用本機比對後，先說一次「嘿咩」校準，再說一次起飛。</small>',buttons)
}

function heard(count) {
  if(!inCallGame()||document.hidden)return
  messageUntil=0
  listenStatus('listening')
  if(state==='ready')change('play')
  callsLeft+=count
  if(flight.flapTime<=0||flight.practiceY!==null)callFlap()
}

function callFlap(practice=false) {
  if(!practice)callsLeft--
  flap(flight,practice)
  write(el('callout'),practice?'試飛！':'嘿咩！')
  callUntil=flight.elapsed+.6
  if(listening)listenStatus('listening')
  updateCallout()
  sound('flap')
}

function updateCallout() {
  const visible=flight.elapsed<callUntil&&(state==='play'||flight.practiceY!==null)
  show('callout',visible)
  el('pitchHud').classList.toggle('heard',visible)
  if(!visible)return
  const bubble=el('callout')
  const below=flight.y<.24
  bubble.classList.toggle('below',below)
  bubble.style.left=geo.x*height+'px'
  bubble.style.top=(flight.y+(below?1:-1)*geo.size*.58)*height+'px'
}

function micProblem(error,speech=false) {
  micOff()
  if(flight?.lives>0) return lostMic()
  change('problem')
  let body='請用手機或電腦的瀏覽器直接開啟遊戲，並允許使用麥克風。'
  if(error?.name==='NotFoundError')body='找不到麥克風。請確認麥克風已連接，或改用觸控和鍵盤飛行。'
  if(error?.name==='NotReadableError')body='麥克風目前無法使用。請關閉正在使用麥克風的應用程式後再試。'
  if(error?.name==='NotAllowedError')body='請在瀏覽器的網站設定中允許麥克風，再試一次。若在應用程式內開啟，請改用系統瀏覽器。'
  const retry=speech?reconnectCall:()=>connect()
  panel('麥克風未啟用',body,[['重新連線',retry],[svg('pad')+'觸控 / 鍵盤',touch]])
}
function lostMic(){
  change('lost')
  panel('麥克風已中斷','遊戲已暫停，可以接著目前的進度繼續飛行。',[
    ['重新連線',isCallMode()?reconnectCall:()=>connect(resume)],
    ['改用觸控 / 鍵盤',()=>{flight.mode='touch';flight.v=0;resume()}],
    ['回主畫面',home]
  ])
}
async function connect(next=calibrate,speech=false) {
  change('connecting')
  panel('開啟麥克風','<p>請允許瀏覽器使用麥克風。</p><small>聲音只在裝置上即時處理，不錄音、不上傳。</small>',[['改用觸控 / 鍵盤',touch,false]])
  try {
    const ok=await micOn(()=>micProblem(null,speech),speech)
    if(ok&&state==='connecting') next()
  } catch(error) {
    if(state==='connecting')micProblem(error,speech)
  }
}
const meter='<div id="meter"><i></i></div><div id="readout"></div>'
function calibrate() {
  micEnabled(true)
  sample=calibrator()
  change('calibrate')
  panel('找出你的音高','<p>用舒服的音高，持續哼一聲「嗯」<br>約一秒，直到下方進度條填滿。</p>'+meter+'<small>聲音只在裝置上分析，不錄音、不上傳。</small>',
    [['改用觸控 / 鍵盤',touch,false]])
  write(el('readout'),'等你開始哼唱')
  el('actions').firstElementChild.blur()
}
function practice() {
  change('practice')
  practiceY=.5
  panel('試飛練習','<p>哼高音上升，哼低音下降。<br>換氣時，小鳥會慢慢降落。</p>'+
    '<div id="try"><canvas width="320" height="144" id="demo"></canvas><span>高音</span><span>低音</span></div>'+
    '<div id="readout">試著哼一段旋律</div><small>基準音 '+noteName(center)+' · '+Math.round(center)+' Hz</small>',
    [['開始飛行',()=>start('voice')],['重新校準',calibrate]])
  el('demo').getContext('2d').imageSmoothingEnabled=false
}
function demo(t,dt) {
  const g=el('demo').getContext('2d')
  const goal=input(t,center)??Math.min(.88,practiceY+.02)
  practiceY+=(goal-practiceY)*(1-Math.exp(-dt*10))
  g.clearRect(0,0,320,144)
  g.fillStyle='#ffefb0ab'
  for(let x=0;x<320;x+=14)g.fillRect(x,71,7,2)
  paint(g,bird(t),156,clamp(144*practiceY,21,123),58)
}
function samplePitch(t) {
  const hz=readMic(t)
  if(hz===undefined)return
  if(state==='calibrate') {
    const {progress,center:base}=sample(t,hz)
    el('meter').firstElementChild.style.width=(100*progress)+'%'
    write(el('readout'),hz?'正在校準 · '+Math.round(hz)+' Hz':'請持續哼唱')
    if(base){center=base;practice()}
    return
  }
  if(t-previewAt<.09)return
  previewAt=t
  if(state==='practice') {
    write(el('readout'),hz?noteName(hz)+' · '+Math.round(hz)+' Hz':'試著哼一段旋律')
    return
  }
  if(hz) write(pitchLabel,noteName(hz)+' · '+Math.round(hz)+' Hz')
  else if(input(t,center)==null)write(pitchLabel,'哼唱控制高度')
}

function touch(){
  micOff()
  start('touch')
}
function start(mode) {
  unlock()
  previousBest=best
  flight=newFlight(mode)
  clearEffects()
  hud()
  document.activeElement?.blur()
  if(mode==='heymie')return listenForTakeoff()
  if(mode==='touch'){
    change('ready')
    sound('start')
  }else resume()
}
function pause() {
  if(state==='songPlay')return song.pause()
  if(!['play','count','ready'].includes(state))return
  const ready=state==='ready'
  if(flight.mode==='voice'||(isCallMode()&&matcher))micEnabled(false)
  change('pause')
  const go=()=>{
    if(isCallMode())return listenForTakeoff()
    if(ready)change('ready')
    else resume()
  }
  const controls=[['繼續飛行',go]]
  if(isCallMode()&&matcher)controls.push(['重新校準',startLocal])
  if(flight.mode!=='touch')controls.push(['改用觸控 / 鍵盤',()=>{
    micOff()
    flight.mode='touch'
    flight.v=0
    resume()
  }])
  controls.push(['回主畫面',home])
  panel('飛行暫停','目前得分 <b>'+flight.score+'</b>　收集音符 <b>'+flight.notes+'</b>',controls,go)
}
function resume() {
  unlock()
  if(flight.mode==='voice') {
    micEnabled(true)
    write(pitchLabel,'哼唱控制高度')
  }
  count=2.25
  change('count')
  write(el('count'),'3')
}
function over() {
  const voice=flight.mode==='voice'
  micOff()
  change('over')
  sound('end')
  const result='<div class="summary"><div class="result">'+flight.score+'</div>最佳紀錄　'+best+'</div>'
  const info=[['穿過石柱',flight.passed],['收集音符',flight.notes],['最高連擊',flight.peak]]
  const stats='<div class="stats">'+info.map(([label,n])=>'<span>'+label+'<b>'+n+'</b></span>').join('')+'</div>'
  const retry=()=>{
    if(isCallMode())return matcher?reconnectCall():start('heymie')
    flight=null
    if(voice)connect(()=>start('voice'))
    else touch()
  }
  const buttons=[['再飛一次',retry]]
  if(voice)buttons.push(['重新校準',()=>{flight=null;connect()}])
  buttons.push(['回主畫面',home])
  panel(flight.score>previousBest?'打破紀錄！':'飛行結束',result+stats,buttons)
}
function gameEvent(type,gate) {
  if(type==='catch'||type==='hit')burst(flight.y,geo,type)
  if(type!=='catch')popup(flight.y,type)
  sound(type==='heal'?'bonus':type,flight.notes)
  hud()
}
function press() {
  if(!flight||flight.mode!=='touch')return
  if(state==='ready')change('play')
  if(state!=='play')return
  flap(flight)
  sound('flap')
}
function keyboard(e) {
  if(e.repeat||e.metaKey||e.ctrlKey||e.altKey)return
  if(dialog.open) {
    if(e.code==='KeyP'&&['pause','songPause'].includes(state))el('close').click()
    return
  }
  if(e.code==='Escape'||e.code==='KeyP')return pause()
  if(!['Space','ArrowUp'].includes(e.code))return
  if(e.target.closest('button')&&(!flight||e.target.matches(':focus-visible')))return
  e.preventDefault()
  if(state==='home')touch()
  press()
}
function step(t,dt) {
  if(state==='songPlay')return song.step()
  if(matcher&&inCallGame()&&t*1000-lastAudioFrame>2500)return micProblem(null,true)
  if(messageUntil&&t*1000>=messageUntil) {
    messageUntil=0
    listenStatus(listening?'listening':'starting')
  }
  if(state==='practice')demo(t,dt)
  if(state==='count'){
    count-=dt
    write(el('count'),String(Math.ceil(count/.75)))
    if(count<=0)change('play')
  }
  const warmup=state==='ready'&&isCallMode()
  if(state!=='play'&&!warmup)return
  if(isCallMode()&&!callMoving(flight,warmup,listening,callsLeft))return
  if(isCallMode()&&callsLeft>0&&flight.flapTime<=0)callFlap()
  const target=flight.mode==='voice'?input(t,center):null
  let remaining=dt
  while(remaining>0) {
    const step=Math.min(remaining,1/120)
    advance(flight,geo,step,target,gameEvent)
    if(warmup&&flight.practiceY===null)break
    remaining-=step
  }
  if(isCallMode())updateCallout()
  if(flight.lives===0)over()
}
function drawFrame(ms) {
  const t=ms*.001
  if(t<=lastFrame)return
  const dt=clamp(t-lastFrame,0,.068)
  lastFrame=t
  readCalls?.()
  step(t,dt)
  if(needsDraw||!dialog.open) {
    needsDraw=false
    sky(ctx,width,height,t)
    if(state==='songPlay')song.draw(ctx,t,dt)
    else if(!flight)menuBird(ctx,width,height,t)
    else course(ctx,flight,geo,state==='play'?flight.elapsed:t,state==='play'?dt:0,state==='ready',flight.mode==='voice'?input(t,center):null)
  }
}
function frame(ms) {
  drawFrame(ms)
  requestAnimationFrame(frame)
}

el('song').onclick=song.intro
el('sight').onclick=()=>song.sightIntro()
el('voice').onclick=()=>connect()
el('heymie').onclick=heymieMenu
el('resetCall').onclick=()=>{
  endPractice(flight)
  callUntil=0
  updateCallout()
  matcher=createCallMatcher()
  messageUntil=0
  lastSignal=performance.now()
  callPrompt()
}
el('touch').onclick=touch
el('help').onclick=help
el('pause').onclick=pause
el('audio').onclick=()=>{
  soundOn=!soundOn
  save('sound',soundOn?'on':'off')
  soundUI()
  if(soundOn){unlock();if(state!=='songPlay')sound('on')}
  el('audio').blur()
}
scene.addEventListener('pointerdown',e=>{
  if(e.target.closest('button,dialog')||e.button!==0||!e.isPrimary)return
  press()
})
addEventListener('keydown',keyboard)
document.addEventListener('visibilitychange',()=>{
  if(!document.hidden)return updateScreen()
  if(state==='songIntro')return song.stopPreview()
  if(['calibrate','practice','connecting','songConnecting'].includes(state))home()
  else pause()
})
addEventListener('focus',updateScreen)
addEventListener('pagehide',home)
addEventListener('resize',resize)
logo(el('logo'))
el('best').querySelector('[data-art]').append(award)
el('lives').append(...Array.from({length:3},()=>copyIcon(heart)))
document.querySelector('link[rel=icon]').href=bird(0).toDataURL()
resize()
soundUI()
home()
if(new URLSearchParams(location.search).get("mode")==="sight")song.sightIntro()
requestAnimationFrame(frame)
