import {bird,twinkle,icon,colors,note} from './art.js'
import {clamp} from './flight.js'

const settings=matchMedia('(prefers-reduced-motion: reduce)')
const stars=Array.from({length:78},()=>[Math.random(),Math.random(),Math.random(),Math.random()])
const song=icon(['....##########','....#wwwwwwwy#','....#yyyyyyyy#','....#y######y#','....#y#....#y#','....#y#....#y#','....#y#....#y#','....#y#..###y#','..###y#.#wwwy#','.#wwyy#.#yyyy#','#wyyyy#.#yyo#.', '#yyyo#...###..','.###..........'])
function tintedNote(color,shadow) {
  return icon(['.......##...','......#wy#..','......#wyw#.','......#yyyo#','......#y##o#','......#y#.##','......#y#...','...####y#...','.##wyyyy#...','#wwyyyyy#...','#wyyyyyo#...','#yyyyyoo#...','#oyyyo##....','.#####......'],{...colors,y:color,o:shadow})
}
const mint=tintedNote('#7efffa','#519ff0')
const pink=tintedNote('#ff98cc','#fc4681')
export function paint(g,img,x,y,w,flip=false) {
  const dw=Math.round(w), dh=Math.round(dw*img.height/img.width)
  if(flip) {g.save();g.translate(0,Math.round(y)*2);g.scale(1,-1)}
  g.drawImage(img,Math.round(x-dw/2),Math.round(y-dh/2),dw,dh)
  if(flip) g.restore()
}

export function sky(g,w,h,t) {
  g.clearRect(0,0,w,h)
  if(settings.matches)t=0
  const u=clamp(Math.round(h/450),1,3)
  stars.forEach(([a,b,c,d])=>{
    const glint=Math.sin(d*20+t*(1+c*2))
    const x=w*a, y=h*b
    if (b<.58) {
      g.globalAlpha=.47+glint*.38
      if (c>.74 && glint>.35) paint(g,twinkle,x,y,u*(2+glint*2.6))
      else {g.fillStyle='#fff7df';g.fillRect(x,y,u,u)}
    } else {
      g.globalAlpha=.19+glint*.17
      g.fillStyle='#fff1a3'
      g.fillRect((x+t*16*c)%w,h*(.62+((b+t*.021)% .38)),u*2,u*2)
    }
  })
  g.globalAlpha=1
}

function staff(g,x,y,size,t) {
  const length=size*3.1
  const fade=g.createLinearGradient(x-length,0,x+length,0)
  for (const [pos,a] of [[0,0],[.26,.46],[.5,.7],[.74,.46],[1,0]])fade.addColorStop(pos,'rgba(255,226,233,'+a+')')
  g.fillStyle=fade
  const step=Math.max(1,Math.round(size/108))
  g.beginPath()
  for(let j=-2;j<=2;j++) {
    for(let i=-length;i<=length;i+=step) {
      const amp=.105*size*Math.sin(i/size*2.4+t*1.4)+.059*size*Math.sin(i/size*3.5-t*1.9)
      const offset=Math.round((amp+j*size*.052)/step)
      g.rect(Math.floor(x+i),Math.floor(y+offset*step),step,step)
    }
  }
  g.fill()
}
export function menuBird(g,w,h,t) {
  if(settings.matches) t=.01
  const portrait=w/h<.9
  const x=w/2, y=h*(portrait ? .419 : .445)
  const size=Math.min(w*.38,h*.218,240)
  const drift=Math.sin(t*3.8)*size*.044
  staff(g,x,y,size,t)
  const spacing=Math.min(size,w/3.96)
  const music=[
    [-1.62,-.10,.19,mint],[-.91,-.21,.255,song],
    [.88,-.23,.21,pink],[1.6,.074,.22,note],
  ]
  for(const [i,j,s,img] of music) {
    const ty=j*size+Math.sin(t*2.9+i*5)*size*.058
    paint(g,img,x+i*spacing,y+ty,s*size)
  }
  for(const [i,j,k] of [[-.74,.17,.095],[.7,.19,.087],[1.18,-.28,.077],[-1.3,.13,.065],[-.55,-.29,.056],[.46,-.34,.083]]) {
    g.globalAlpha=.78+.22*Math.sin(t*5+i*10)
    paint(g,twinkle,x+i*spacing,y+j*size,size*k)
  }
  g.globalAlpha=1
  paint(g,bird(t),x-size*.033,y+drift,size)
}
