import {bird,icon,twinkle} from './art.js'
import {paint} from './sky.js'
import {clamp} from './flight.js'
import {LABELS,NOTES,intervals} from './song.js?v=sight1'

const star=icon([
  '......#......','.....#y#.....','.....#w#.....','....#wyy#....',
  '.####wyy####.','#wyyyyyyyyyy#','.#wyyyyyyyo#.','..#yyyyyyo#..',
  '...#yyyyyo#..','..#yyyyyyo#..','..#yyooooyo#.','..#oo###oo#..','..###...###..'
])
const ink='#261648',cream='#fff6d0',gold='#ffda50',mint='#74ffe3'
function bar(g,x,y,width,size,color) {
  const h=Math.round(size*.42)
  x=Math.round(x)
  y=Math.round(y-h/2)
  g.fillStyle=ink
  g.fillRect(x,y-3,width,h+6)
  g.fillStyle=color
  g.fillRect(x,y,width-3,h)
  g.fillStyle='#ffffff99'
  g.fillRect(x,y,width-3,Math.ceil(h/3))
}

function sparkle(g,x,y,r,age) {
  g.globalAlpha=1-age
  for(let i=0;i<7;i++) {
    const a=i*Math.PI*2/7
    const d=r*(.36+age*.52)
    paint(g,twinkle,x+Math.cos(a)*d,y+Math.sin(a)*d,r*.19)
  }
  g.globalAlpha=1
}

export function drawSong(g,t,beat,index,results,height,correct,top,bottom) {
  const w=g.canvas.width
  const unit=(bottom-top)/13
  const lane=n=>Math.round(bottom-(n+2)*unit)
  const cursor=Math.round(w*.26)
  const space=clamp(w*.155,49,164)
  const size=clamp(unit*.94,14,Math.min(space*.52,38))
  const line=lane(NOTES[index].semitones)
  const guide=correct?mint:gold
  g.save()
  g.fillStyle='#21134844'
  g.fillRect(0,top,w,bottom-top)
  g.fillStyle=correct?'#52ffdf44':'#ffde6344'
  g.fillRect(0,line-size*.55,w,size*1.1)
  g.fillStyle='#ffffff50'
  intervals.forEach(n=>g.fillRect(0,lane(n),w,2))
  g.fillStyle='#fff5bd92'
  for(let y=top;y<bottom;y+=13)g.fillRect(cursor-1,y,3,8)
  g.fillStyle=guide
  g.fillRect(cursor-3,line-size*.65,6,size*1.3)
  for(let i=index;i<NOTES.length;i++) {
    const note=NOTES[i]
    const x=cursor+(note.start-beat)*space
    if(x>w+size)break
    const y=lane(note.semitones)
    const left=Math.max(cursor,x)
    const width=x+space*(note.beats-.16)-left
    if(width>4)bar(g,left,y,width,size,i===index?guide:'#ffbd61')
    paint(g,star,left,y,size*(i===index?1.14:1))
  }
  g.font='900 '+clamp(Math.floor(unit*.75),11,20)+'px monospace'
  g.textAlign='left'
  g.textBaseline='middle'
  g.lineWidth=4
  g.lineJoin='round'
  g.strokeStyle=ink
  LABELS.forEach((label,i)=>{
    const y=lane(intervals[i])
    g.fillStyle=y===line?guide:cream
    g.strokeText(label,12,y)
    g.fillText(label,12,y)
  })
  const body=clamp(unit*2.06,29,Math.min(88,space*1.05))
  const y=lane(height)
  if(correct) {
    g.fillStyle=mint
    for(let j=0;j<3;j++)g.fillRect(cursor-body*(.96+j*.13),y+(j-1)*body*.14,body*.37,3)
  }
  paint(g,bird(t,correct),cursor-body*.35,y,body)
  const age=(beat-NOTES[index].start)*1.8
  if(results[index-1]?.hit&&age>=0&&age<1)sparkle(g,cursor,lane(NOTES[index-1].semitones),body,age)
  g.restore()
}

// In portrait orientation the bird marks each beat above the score.
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
export function conduct(g,t,beat,voiced,top) {
  const size=Math.min(86,g.canvas.width*.2,(top-78)*.78)
  if(size<36)return
  const lift=reduced.matches?0:Math.abs(Math.sin(Math.PI*beat))*.24
  paint(g,bird(reduced.matches?0:t,voiced),g.canvas.width/2,top-size*(.45+lift),size)
}
