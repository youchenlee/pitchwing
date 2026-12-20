import {bird,surface,note,twinkle} from './art.js'
import {paint} from './sky.js'
import {clamp} from './flight.js'

const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const outline='#231735', light='#9b92db', stone='#6e64b0', shade='#4b4188', dark='#362965'
function tower(seed) {
  const c=surface(32,600),g=c.getContext('2d')
  const box=(color,x,y,w=1,h=1)=>{g.fillStyle=color;g.fillRect(x,y,w,h)}
  const rand=()=>{seed=seed*16807%2147483647;return seed/2147483647}
  box(outline,3,10,26,590)
  box(stone,5,11,22,589)
  box(light,5,15,2,585)
  box(shade,21,11,4,589)
  box(dark,25,11,2,589)
  for(let y=16;y<600;y+=13) {
    const split=10+Math.floor(rand()*11)
    box(dark,5,y,22)
    box(light,6,y+1,15)
    box(shade,split,y,1,13)
    box(shade,split-1,y+1)
    box(light,split+1,y+2,1,6)
    box(shade,8+Math.floor(rand()*11),y+11,3)
    box('#bfb2e9',5,y+1,2,4)
    box(shade,24,y+1,3)
  }
  box(outline,2,4,28,11)
  box(dark,4,14,24,4)
  box(outline,0,3,32,10)
  box(stone,2,5,28,6)
  box(light,2,5,5,6)
  box(shade,23,5,7,6)
  box('#e4be97',2,6,28)
  box('#e79063',2,10,28)
  box('#ffeac0',2,6,4)
  box(outline,2,0,28,6)
  box('#22847d',1,3,30,3)
  box('#61dbad',2,1,28,3)
  box('#c4fead',3,1,26)
  for(let i=0;i<9;i++){
    const x=2+Math.floor(rand()*26)
    box('#9bfdad',x,2,2)
    box('#47bd98',x+1,3,2,1+Math.floor(rand()*3))
  }
  for(const x of [2,6,24,28]) {
    const len=7+Math.floor(rand()*19)
    box('#135067',x,4,2,len-4)
    for(let j=5;j<len;j+=3) {
      const pos=x+(rand()<.5?-1:1)
      box('#103d5a',pos,j,3,3)
      box(j>14?'#27a698':'#53d5a0',pos,j,2,2)
    }
  }
  for(let j=-5;j<=5;j++) {
    const d=Math.abs(j)
    box(outline,10+d,10+j,12-2*d)
    if(d<=4)box('#e69641',11+d,10+j,10-2*d)
    if(d<=3)box('#ffdb54',12+d,10+j,8-2*d)
    if(d<=1)box('#fffdba',14+d,9+j,4-2*d)
  }
  return c
}
const columns=[73,14,99,30,927,115].map(tower)
function drawColumn(g,x,edge,width,side,id) {
  const img=columns[id%columns.length]
  const len=Math.ceil(Math.abs(edge)/width*img.width)+1
  g.save();g.translate(Math.round(x-width/2),Math.round(side===-1?edge:g.canvas.height-edge))
  g.scale(1,side)
  g.drawImage(img,0,0,32,len,0,0,Math.round(width),Math.ceil(Math.abs(edge))+1)
  g.restore()
}
function drawGate(g,h,f,gate,geo,t) {
  const x=h*(geo.x+(gate.at-f.progress)*geo.space)
  const width=h*geo.width
  if(x < -width || x>g.canvas.width+width) return
  if(gate.hit) g.globalAlpha=.45
  drawColumn(g,x,(gate.y-gate.half)*h,width,-1,gate.index)
  drawColumn(g,x,(1-gate.y-gate.half)*h,width,1,gate.index+2)
  g.globalAlpha=1
  if(gate.hit||gate.passed||gate.caught) return
  const y=h*gate.y
  const size=clamp(h*geo.size*.59,23,55)
  g.save()
  g.shadowBlur=18;g.shadowColor='#ffe77f'
  paint(g,note,x,y,size*(1+.06*Math.sin(t*5)))
  g.restore()
  paint(g,twinkle,x-size*.61,y+Math.sin(t*3)*size*.42,size*.21)
  paint(g,twinkle,x+size*.54,y-Math.cos(t*3)*size*.48,size*.24)
}
function drawBird(g,f,geo,t,ready) {
  const h=g.canvas.height, x=geo.x*h, sz=geo.size*h
  const y=h*(f.y+(ready? .012*Math.sin(t*4):0))
  if(f.hitTime>0 && Math.floor(f.hitTime*12)%2===1)g.globalAlpha=.45
  g.save()
  g.translate(Math.round(x),Math.round(y))
  if(!reduced.matches)g.rotate(clamp(.44*f.v,-.22,.35))
  paint(g,bird(t,f.flapTime>0||f.v<-.1),-sz*.047,0,sz)
  g.restore()
  g.globalAlpha=1
}

const particles=[],labels=[],trail=[]
export function clearEffects(){particles.length=labels.length=trail.length=0}
export function burst(y,geo,type) {
  const palette=type==='hit'?['#ff4763','#ff9c72','#fff1c8']:['#fffbbb','#ffd748','#9cfff6','#ffd2ed']
  for(let i=0;i<16;i++) {
    particles.push({x:geo.x,y,vx:Math.random()*.47-.23,vy:Math.random()*.56-.4,
      color:palette[i%palette.length],life:.4+Math.random()*.38,size:Math.random()*.008+.004})
  }
}
export function popup(y,type) {
  const text={hit:'−1 ♥',pass:'+1',note:'+3',bonus:'+3  滿心加分 +5',heal:'+3  回復 1 ♥'}[type]
  if(text) labels.push({text,y,color:type==='hit'?'#ff889b':'#fff39e',life:1})
}
function drawEffects(g,f,geo,dt) {
  const h=g.canvas.height
  if(dt>0 && (!trail.length||trail.at(-1).age>=.023)) {
    trail.push({y:f.y+(Math.random()-.5)*.014,age:0})
  }
  for(const p of trail) {
    p.age+=dt
    const a=clamp(1-p.age*2.7,0,1),r=a*h*.011
    g.globalAlpha=.77*a
    g.fillStyle=f.chain>=5?'#a1fffb':'#fff3a1'
    g.fillRect((geo.x-.31*geo.size-p.age*.38)*h,p.y*h-r/2,r,r)
  }
  if(trail.length && trail[0].age>.38)trail.shift()
  for(let i=particles.length-1;i>=0;i--){
    const p=particles[i]
    p.life-=dt
    if(p.life<=0){particles.splice(i,1);continue}
    p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=.68*dt
    g.globalAlpha=Math.min(1,p.life*3)
    g.fillStyle=p.color
    g.fillRect(p.x*h,p.y*h,h*p.size,h*p.size)
  }
  g.globalAlpha=1
}
function drawLabels(g,h,geo,dt) {
  g.lineJoin='round';g.textAlign='center';g.lineWidth=5;g.strokeStyle='#291842'
  g.font='900 '+clamp(h*.038,18,32)+'px system-ui,sans-serif'
  for(let i=labels.length-1;i>=0;i--) {
    const item=labels[i]
    item.life-=dt
    if(item.life<=0){labels.splice(i,1);continue}
    const x=Math.min(g.canvas.width*.55,h*(geo.x+.12))
    const y=h*clamp(item.y-.095-(1-item.life)*.082,.17,.84)
    g.globalAlpha=Math.min(1,item.life*3)
    g.fillStyle=item.color
    g.strokeText(item.text,x,y);g.fillText(item.text,x,y)
  }
  g.globalAlpha=1
}

export function course(g,f,geo,t,dt,ready,target) {
  const h=g.canvas.height
  g.save()
  if(!reduced.matches && f.hitTime>.42)g.translate(Math.round(Math.sin(f.hitTime*97)*5),0)
  for(const gate of f.gates)drawGate(g,h,f,gate,geo,t)
  if(!reduced.matches) drawEffects(g,f,geo,dt)
  if(target!=null) {
    const x=geo.x*h, y=target*h
    g.fillStyle='#5f4081';g.fillRect(x-10,y-3,20,6)
    g.fillStyle='#8ffaff';g.fillRect(x-9,y-2,18,4)
  }
  drawBird(g,f,geo,t,ready)
  drawLabels(g,h,geo,dt)
  g.restore()
}
