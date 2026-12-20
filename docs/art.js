// All sprites are authored on integer grids and scaled with nearest-neighbour sampling.
export function surface(w,h) {
  const c = document.createElement('canvas')
  c.width=w; c.height=h
  return c
}
function painter(c) {
  const g = c.getContext('2d')
  const box=(color,x,y,w=1,h=1)=>{g.fillStyle=color;g.fillRect(x,y,w,h)}
  const rows=(color,x,y,widths)=>widths.forEach((width,i)=>box(color,x-Math.floor(width/2),y+i,width))
  function stamp(lines,palette,x,y) {
    lines.forEach((line,j)=>[...line].forEach((ch,i)=>{
      if(palette[ch]) box(palette[ch],x+i,y+j)
    }))
  }
  return {g,box,rows,stamp}
}

const ink='#271440', white='#fffde6', gold='#ffcc37', honey='#ef8730'
const alphabet={
  P:['11111110','11111111','11111111','11100111','11100111','11100111','11111111','11111110','11100000','11100000','11100000'],
  I:['11111','11111','01110','01110','01110','01110','01110','01110','01110','11111','11111'],
  T:['111111111','111111111','111111111','000111000','000111000','000111000','000111000','000111000','000111000','000111000','000111000'],
  C:['01111110','11111111','11111111','11100111','11100000','11100000','11100000','11100111','11111111','11111111','01111110'],
  H:['11100111','11100111','11100111','11100111','11111111','11111111','11111111','11100111','11100111','11100111','11100111'],
  W:['11100000111','11100000111','11100000111','11100000111','11101110111','11101110111','11101110111','11111111111','11111111111','01111111110','01111011110'],
  N:['111000111','111100111','111100111','111110111','111111111','111111111','111011111','111011111','111001111','111001111','111000111'],
  G:['011111110','111111111','111111111','111000111','111000000','111011111','111011111','111000111','111111111','111111111','011111110']
}

function titleWing(ctx) {
  const {stamp}=painter(ctx.canvas)
  stamp([
    '####..........',
    '#wwww###......',
    '.#wwwwww###...',
    '.#bwwwwwwww##.',
    '..##bbwwwwwww#',
    '...#wwwwwwwww#',
    '....#bbwwwwww#',
    '.....##bbwwwb#',
    '......#wwwwbb#',
    '.......##bbsp#',
    '.........####.',
  ],{'#':ink,w:'#fffbf4',b:'#c5cdff',s:'#8682dc',p:'#5850af'},0,6)
}

export function logo(c) {
  const chars=Array.from('PITCHWING',ch=>alphabet[ch])
  const w=chars.reduce((n,l)=>n+l[0].length+1,0)+30
  c.width=w*2; c.height=42
  const {g,box}=painter(c)
  const wing=surface(14,18)
  titleWing(wing.getContext('2d'))
  g.imageSmoothingEnabled=false
  g.drawImage(wing,0,0,28,36)
  g.save();g.translate(c.width,0);g.scale(-1,1);g.drawImage(wing,0,0,28,36);g.restore()
  let x=15
  const pixels=[]
  chars.forEach((letter,l)=>{
    const dy=[3,2,1,0,0,0,1,2,3][l]
    letter.forEach((line,i)=>[...line].forEach((ch,j)=>{
      if (ch==='1') pixels.push({x:(x+j)*2,y:(2+i+dy)*2,i,j,letter,amber:l>=5})
    }))
    x+=letter[0].length+1+(l===4?1:0)
  })
  for(const p of pixels) box(ink,p.x-3,p.y-3,8,13)
  for(const p of pixels) box('#53306d',p.x-1,p.y+2,4,5)
  for(const {x,y,i,amber} of pixels) {
    box(amber?'#ac3e38':'#8661a8',x,y+2,2,3)
  }
  for(const {x,y,i,j,letter,amber} of pixels) {
    const shades = amber ? ['#ffe875','#ffce36','#ffae29','#ff9026'] : ['#fffeee','#fff6d8','#ffebc2','#f7c3ae']
    const tone = i<4?0:i<7?1:i<10?2:3
    box(shades[tone],x,y,2,2)
    if(letter[i-1]?.[j]!=='1') box(amber?'#fffba8':'#ffffff',x,y,2,1)
    if(letter[i+1]?.[j]!=='1') box(amber?'#e56729':'#d498a7',x,y+1,2,1)
    if(letter[i][j-1]!=='1') box(amber?'#fff48c':'#ffffff',x,y,1,2)
  }
}

function headphones({box,rows,stamp}) {
  stamp([
    '.......#########.......',
    '.....##bbbbbbbbb##.....',
    '...##bbaaaaaaaabbp##...',
    '..#bbabppppppppppppp#..',
    '.#babpp#########ppppp#.',
    '.#bbpp#.........##ppp#.',
    '#bbpp#............#ppp#',
    '#bpp#..............##p#',
    '#bpp#................#.',
    '#ppp#..................',
  ],{'#':ink,b:'#6481e0',a:'#a9f4ff',p:'#473e88'},12,2)
  rows(ink,16,11,[6,10,12,14,14,14,14,14,12,10,6])
  rows('#433773',16,12,[6,10,12,12,12,12,12,10,6])
  rows('#799bfc',15,12,[5,7,9,9,9,9,9,7,5])
  rows('#96f7fc',15,13,[5,7,7,7,7,7,5])
  rows('#40b6ec',15,14,[3,5,5,5,5,3])
  box('#ecffff',13,14,3,1);box('#ecffff',13,15)
  box('#375898',14,17,3);box('#375898',16,16)
}

function body(p) {
  const {rows,box}=p
  rows(ink,24,4,[11,15,19,21,23,25,25,27,27,27,27,27,27,27,27,27,27,27,25,25,23,21,19,17,13,9])
  rows(honey,24,6,[13,17,21,21,23,23,25,25,25,25,25,25,25,25,25,23,23,21,19,17,13,9])
  rows('#ffcf36',25,6,[11,15,17,19,21,21,23,23,23,23,23,23,23,23,21,21,19,15,13,9])
  rows('#ffe65a',26,6,[9,13,17,19,19,19,17,15])
  box('#fff99a',26,8,5,1);box('#fff99a',31,9,2,1)
  rows('#ffedac',27,18,[6,10,14,16,16,16,15,13,11,8])
  rows(white,28,19,[6,10,13,15,13,13,11,9])
  box('#fe9351',24,17,5,2);box('#ffb065',23,17,1,1)
  box('#ffb065',25,19,3)
}
function bill({box,stamp},eyes) {
  if (eyes) {
    box(ink,29,11,3,6);box(ink,28,12,5,4)
    box('#762f51',30,15,2,1);box('#fff',29,12,2,2)
  } else {
    box(ink,28,14,5,1);box(ink,29,13,3,1)
  }
  stamp([
    '..#####..',
    '.#yyyyy#.',
    '#yoooooo#',
    '#########',
    '#rrrrrr#.',
    '.#rrrp#..',
    '..####...',
  ],{'#':ink,y:'#ffcd4b',o:'#ff8231',r:'#f6553a',p:'#a12e47'},33,15)
}
function wing(p,phase) {
  const frames=[
    ['######........','##wwww##......','.#wwwwww##....','.#wwwwwwww#...','..#ywwwwwww#..','...#ywwwwwww#.','...#ywwwwwww#.','....##yyyyyy#.','......######..'],
    ['....#######..','..##wwwwwww#.','.#wwwwwwwwww#','#wwwwwwwwwww#','##yywwwwwwwy#.','..#yyyyyyyy#..','...########...'],
    ['.......#####.','.....##wwwww#','....#wwwwwwww#','...#wwwwwwwyy#','..#wwwwwwyyyy#','..#wwwwwyyy##.','.#wwyyyyy##...','.#yyy####.....','.####.........']
  ]
  p.stamp(frames[phase],{'#':ink,w:white,y:'#ffba38'},[5,6,7][phase],[16,20,21][phase])
}
function scarf({box,stamp},phase) {
  stamp([
    '....######.........',
    '.###rrrrrr##.......',
    '#rrrroooorrr###..##',
    '.#roopppprrrrrr##rr',
    '..#pp####oopprrrrrr',
    '.#p##....###ooopppp',
    '#p#.........#######',
    '##.................'
  ],{'#':ink,r:'#ff4361',o:'#ff935c',p:'#bc2849'},0,20+phase)
  box(ink,17,21,13,5);box(ink,30,21,4,4)
  box('#ac244c',18,22,11,3);box('#ff4151',19,22,13,2)
  box('#ff915c',26,22,5)
}
function birdSprite(phase,eyes) {
  const c=surface(44,34),p=painter(c)
  p.stamp(['.####........','.#oo##..####.','.#oooo##ooo#.','..###ooooo#..','.....#####...'],{'#':ink,o:'#ff8536'},13,26)
  body(p)
  scarf(p,phase)
  headphones(p)
  bill(p,eyes)
  wing(p,phase)
  return c
}
const birds=[true,false].map(eyes=>[0,1,2].map(phase=>birdSprite(phase,eyes)))
export function bird(t,flapping=false) {
  const tick = Math.floor(t*(flapping?19:10))%4
  return birds[Number(t%4.67>4.52)][tick===3?1:tick]
}

export const colors={'#':ink,w:'#fffec5',y:'#ffdf38',o:'#ff922b',d:'#d45c2f',b:'#845dcb',p:'#ff6c96',r:'#f74060',s:'#ab264e',a:'#8ceff8'}
export function icon(lines,palette=colors) {
  const c=surface(Math.max(...lines.map(row=>row.length)),lines.length)
  painter(c).stamp(lines,palette,0,0)
  return c
}
export const heart=icon(['..###...###..','.#rrr#.#rrr#.','#rpprr#rrrrr#','#rwprrrrrrrr#','#rrrrrrrrrrs#','#rrrrrrrrrrs#','.#rrrrrrrrs#.','..#rrrrrrs#..','...#rrrrs#...','....#rrs#....','.....#s#.....','......#......'])
export const note=icon(['.......##...','......#wy#..','......#wyw#.','......#yyyo#','......#y##o#','......#y#.##','......#y#...','...####y#...','.##wyyyy#...','#wwyyyyy#...','#wyyyyyo#...','#yyyyyoo#...','#oyyyo##....','.#####......'])
export const award=icon(['...#########...','###wwwwwwwyo###','#y#wywywyyyo#y#','#y#wyyyyyyyo#y#','#o#wyyyyyyyo#o#','.#oyyyyyyyooy#.','..##oyyyyo##...','....#ooooo#....','.....##y##.....','......#y#......','.....#oyo#.....','...##wwyyy##...','...#ooooooo#...','...#########...'])
export const twinkle=icon(['..w..','..w..','.www.','wwwww','.www.','..w..','..w..'])
