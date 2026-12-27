import {TWINKLE,newSightScore,BEAT,NOTES,REQUIRED,TOLERANCE,cents,targetHz,createRun,noteAt} from './song.js?v=sight1'
import {sightMenu,sightDisplay} from './sight-view.js?v=sight1'
import {staffReview} from './staff.js?v=sight1'
import {audioClock,micOn,micOff,micFrames,micEnabled,guideTone,tick,unlock,sound} from './audio.js?v=stars1'
import {detectPitch} from './pitch.js?v=stars1'
import {clamp,noteName} from './flight.js'
import {drawSong,conduct} from './song-view.js?v=sight1'

const phraseStart=i=>i-i%7
function strip(node,index,results=[]) {
  const first=phraseStart(index)
  if(node.dataset.first!==String(first)) {
    node.dataset.first=first
    node.replaceChildren(...NOTES.slice(first,first+7).map(note=>{
      const tile=document.createElement('span')
      tile.textContent=note.syllable
      return tile
    }))
  }
  Array.from(node.children).forEach((tile,j)=>{
    const result=results[first+j]
    tile.className=result?(result.hit?'hit':'miss'):first+j===index?'now':''
  })
}

export function createSongMode(ui) {
  const {change,panel,home,get,save,svg,el,write}=ui
  let score=TWINKLE,sight=false,showStaff
  const bestKey=()=>sight?(score===TWINKLE?'sightTwinkleBest':'sightBest'):'twinkleBest'
  let run,read,startAt,offset,lastBeat,previewTimer,osc,attempt=0
  let beat,index,hz,height,delta,top,bottom,lastResults
  function stopPreview() {
    clearTimeout(previewTimer)
    previewTimer=null
    osc?.stop()
    osc=null
    if(!el('preview'))return
    strip(el('preview'),0)
    el('actions').lastElementChild.innerHTML=svg('speaker')+'試聽旋律'
  }
  function stop() {
    attempt++
    stopPreview()
    run=read=showStaff=null
    sight=false
  }
  function preview() {
    if(previewTimer)return stopPreview()
    unlock()
    el('actions').lastElementChild.innerHTML=svg('bars')+'停止試聽'
    function play(i) {
      if(i===NOTES.length)return stopPreview()
      strip(el('preview'),i)
      const note=NOTES[i],length=note.beats*BEAT
      osc=guideTone(targetHz(note),length*.93,true)
      previewTimer=setTimeout(()=>play(i+1),length*1000)
    }
    play(0)
  }
  function sightIntro(exercise=newSightScore()) {
    stopPreview()
    sight=true
    score=exercise
    change('songIntro')
    sightMenu(ui,score,{choose:sightIntro,listen:listenKey,start})
  }
  function listenKey() {
    unlock()
    osc?.stop()
    osc=guideTone(targetHz(score.notes[0]),1.2,true)
  }
  function intro() {
    sight=false
    score=TWINKLE
    change('songIntro')
    const best=Number(get(bestKey()))||0
    panel('小星星','<div class="song-key">固定 C 大調　C4 – A4　88 BPM</div>'+
      '<div id="preview" class="phrase-strip"></div>'+
      '<p>聽完起音，跟著星星哼唱。<br>每句最後一個音唱滿兩拍。</p>'+
      '<small>每音誤差在 <b>±'+TOLERANCE+' 音分</b>內，八度也要正確。<br>'+
      '全曲 '+NOTES.length+' 個音，唱準 <b>'+REQUIRED+' 個</b>過關。'+(best?' 最佳 '+best+' 個':'')+'</small>',
      [[svg('mic')+'開始挑戰',start],[svg('speaker')+'試聽旋律',preview]])
    strip(el('preview'),0)
  }
  function start() {
    stopPreview()
    run=createRun(score)
    connect()
  }
  function lost() {
    micOff()
    change('songError')
    panel('麥克風已中斷','<p>已保留完成的音符。<br>重新連線後從這個音繼續。</p>',
      [['重新連線',connect],['回主畫面',home]])
  }
  async function connect() {
    const id=++attempt
    change('songConnecting')
    panel('開啟麥克風','<p>請允許瀏覽器使用麥克風。</p><small>只在裝置上判斷音高，不錄音、不上傳。</small>',
      [['取消',home,false]])
    try {
      if(await micOn(lost,'song')&&id===attempt)resume()
    } catch {
      if(id!==attempt)return
      micOff()
      change('songError')
      panel('麥克風未啟用','<p>請確認麥克風可用，並在瀏覽器的網站設定中允許使用麥克風。</p>',
        [['重新連線',connect],['回主畫面',home]])
    }
  }
  function resume() {
    unlock()
    micEnabled(true)
    offset=run.restartNote()
    startAt=audioClock()+4*score.beat-offset
    lastBeat=Math.round(offset/score.beat)-4
    index=run.results.length
    height=score.notes[index].semitones
    hz=0
    lastResults=-1
    read=micFrames(.04,(samples,clock,rate)=>{
      const time=clock-startAt
      if(time<offset)return
      hz=detectPitch(samples,rate,.96)
      run.sample(time,hz)
    })
    change('songPlay')
    if(sight)showStaff=sightDisplay(ui,score)
    if(sight&&index>0)tick()
    else osc=guideTone(targetHz(score.notes[index]),score.beat*1.6)
    step()
    resize()
  }
  function pause() {
    osc?.stop()
    micEnabled(false)
    change('songPause')
    const from=sight?'標記處':' '+NOTES[run.results.length].label+' '
    panel('演唱暫停','<p>已唱準 <b>'+run.hits+'</b> 個音。<br>倒數四拍後，從'+from+'繼續。</p>',
      [['繼續唱',resume],['從頭再唱',start],['回主畫面',home]],resume)
  }
  function breakdown(results) {
    const symbols={準:'',高:'↑',低:'↓',短:'短',飄:'飄'}
    const cells=results.map(({hit,reason},i)=>{
      const label=NOTES[i].label
      const row=i%7?'':'<span>'+(1+i/7)+'</span>'
      return row+'<span class="'+(hit?'ok':'off')+'">'+label+symbols[reason]+'</span>'
    })
    return '<details id="review"><summary>逐音結果</summary><small>↑ 偏高　↓ 偏低　短 漏唱或太短　飄 音不穩</small>'+
      '<div>'+cells.join('')+'</div></details>'
  }
  function finish() {
    micOff()
    const {hits,passed,results}=run.finish()
    const best=Math.max(hits,Number(get(bestKey()))||0)
    save(bestKey(),String(best))
    change('songResult')
    sound(passed?'bonus':'end')
    const summary='<div class="summary"><div class="result">'+hits+' / '+score.notes.length+'</div>'+
      '過關門檻 '+score.required+'　最佳紀錄 '+best+'</div>'
    const reasons=[['高','偏高'],['低','偏低'],['短','太短或漏唱'],['飄','不穩']]
    const stats=reasons.map(([code,name])=>'<span>'+name+'<b>'+results.filter(r=>r.reason===code).length+'</b></span>').join('')
    const title=sight?'視唱過關':'小星星過關'
    const actions=[['再唱一次',start]]
    if(sight)actions.push([score===TWINKLE?'回到選曲':'換一題',()=>sightIntro(score===TWINKLE?score:undefined)])
    actions.push(['回主畫面',home])
    const review=sight?staffReview(score,results):breakdown(results)
    panel(passed?title:'尚未過關',summary+'<div class="stats">'+stats+'</div>'+review,actions)
  }
  function tuner(note,count) {
    const correct=hz&&Math.abs(delta)<=TOLERANCE
    const direction=delta>0?'偏高':'偏低'
    const rounded=Math.round(delta)
    const text=rounded>0?'+'+rounded:String(rounded)
    let message=correct?'準　'+text+' 音分':direction+' '+Math.abs(rounded)+' 音分'
    if(!hz)message='請唱出 '+note.syllable
    if(count>0)message='星星到達虛線時起唱'
    write(el('goal'),(count>0?'起音 ':'目標 ')+note.label+' · '+targetHz(note).toFixed(2)+' Hz')
    write(el('sung'),count>0?'倒數 '+count:hz?'實唱 '+noteName(hz):'實唱 —')
    write(el('tuning'),message)
    el('tuner').dataset.mode=!hz?'idle':correct?'hit':'miss'
    el('needle').hidden=!hz
    if(hz)el('needle').style.left=clamp(50+delta/2,0,100)+'%'
  }
  function step() {
    read()
    const elapsed=audioClock()-startAt
    if(elapsed>=score.duration)return finish()
    beat=elapsed/score.beat
    const now=Math.floor(beat)
    if(now>lastBeat){tick();lastBeat=now}
    const next=noteAt(Math.max(Math.round(offset/score.beat),beat),score)
    const count=Math.max(0,Math.ceil((offset-elapsed)/score.beat-1e-8))
    write(el('hits'),run.hits+' / '+score.notes.length)
    if(sight)return showStaff(beat,next,count,run.results,hz)
    const note=NOTES[next]
    delta=hz?cents(hz,targetHz(note)):0
    if(index!==next||lastResults!==run.results.length) {
      index=next
      lastResults=run.results.length
      write(el('phrase'),'第 '+(Math.floor(index/7)+1)+' / 6 句')
      strip(el('sheet'),index,run.results)
    }
    tuner(note,count)
  }
  function resize() {
    if(sight) {
      top=el('sightPanel').firstElementChild.getBoundingClientRect().top
      return
    }
    top=el('sheet').getBoundingClientRect().bottom+8
    bottom=el('tuner').getBoundingClientRect().top-8
  }
  function draw(g,t,dt) {
    if(sight)return conduct(g,t,beat,Boolean(hz),top)
    const target=hz?NOTES[index].semitones+delta/100:beat<offset/BEAT?NOTES[index].semitones:-1
    height+=(clamp(target,-1,10)-height)*(1-Math.exp(-dt*23))
    drawSong(g,t,beat,index,run.results,height,hz&&Math.abs(delta)<=TOLERANCE,top,bottom)
  }
  return {intro,sightIntro,step,draw,pause,stop,stopPreview,resize,get sight(){return sight}}
}
