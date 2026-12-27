import {TWINKLE,TOLERANCE} from './song.js?v=sight1'
import {staffPage} from './staff.js?v=sight1'

const bpm=score=>Math.round(60/score.beat)+' BPM'
const bars=score=>score.notes.length/7*8/score.meter

export function sightMenu({panel,svg,el},score,{choose,listen,start}) {
  const song=score===TWINKLE
  const controls='<div class="sight-tabs">'+
    '<button id="practiceScore" aria-pressed="'+!song+'">隨機練習</button>'+
    '<button id="twinkleScore" aria-pressed="'+song+'">小星星</button></div>'
  const more=song?'下一頁　1 / 3':'換一題'
  const header='<div class="sheet-info">高音譜號 · C 大調 · '+bpm(score)+'</div>'
  const tools='<div class="sheet-tools"><button id="listenKey">'+svg('speaker')+
    '聽起音</button><button id="moreMusic">'+more+'</button></div>'
  const hint='<div class="sight-hint">倒數四拍後開唱，空心音符唱兩拍。<br>'+
    '每音 <b>±'+TOLERANCE+' 音分</b>，唱準 <b>'+score.required+' / '+score.notes.length+'</b> 過關。</div>'
  panel('視唱模式',controls+header+'<div id="excerpt" class="paper">'+staffPage(score,0)+'</div>'+
    tools+hint,[[svg('mic')+'開始視唱',start]])
  el('practiceScore').onclick=()=>{if(song)choose()}
  el('twinkleScore').onclick=()=>{if(!song)choose(TWINKLE)}
  el('listenKey').onclick=listen
  let page=0
  el('moreMusic').onclick=()=>{
    if(!song)return choose()
    page=(page+1)%3
    el('excerpt').innerHTML=staffPage(score,page*14)
    el('moreMusic').textContent='下一頁　'+(page+1)+' / 3'
  }
}

// The only live feedback is the beat, microphone activity and completed notes.
// Keep the target and the measured pitches hidden until review.
export function sightDisplay({el,write},score) {
  const staves=el('staves'),dots=el('beatDots')
  write(el('scoreTitle'),score===TWINKLE?'小星星':'視唱練習')
  write(el('tempo'),'C 大調 · '+bpm(score))
  let page=-1,lastIndex=-1,done=-1,lastPulse=null
  function updateStaff(index,results) {
    // Keep the next line visible before a page turn.
    const next=Math.min(index-index%7,score.notes.length-14)
    if(page!==next) {
      page=next
      staves.innerHTML=staffPage(score,page)
    }
    for(const glyph of staves.querySelectorAll('[data-note]')) {
      const i=Number(glyph.dataset.note)
      const result=results[i]
      const state=result?(result.hit?'right':'wrong'):i===index?'active':''
      glyph.setAttribute('class',state)
    }
    lastIndex=index
    done=results.length
  }
  function pulse(beat,count) {
    const bar=1+Math.floor(beat/score.meter)
    const meter=count?4:score.meter
    const now=count?4-count:Math.floor(beat)%meter
    if(dots.children.length!==meter)dots.innerHTML='<i></i>'.repeat(meter)
    Array.from(dots.children).forEach((dot,i)=>dot.classList.toggle('on',i===now))
    write(el('beatText'),count?'倒數 '+count:'第 '+(now+1)+' 拍')
    write(el('phrase'),count?'準備起唱':bar+' / '+bars(score)+' 小節')
  }
  return (beat,index,count,results,voiced)=>{
    if(index!==lastIndex||done!==results.length)updateStaff(index,results)
    const key=count?-count:Math.floor(beat)
    if(lastPulse!==key){lastPulse=key;pulse(beat,count)}
    write(el('micLabel'),count?'準備':voiced?'收音中':'等你唱')
    el('singStatus').classList.toggle('voiced',Boolean(voiced))
  }
}
