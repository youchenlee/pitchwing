// One system holds eight quarter-note beats. The bottom staff line is E4.
// In these SVG coordinates a diatonic step is half a staff space (5.5).
const clef=`<path fill="currentColor" d="M22 76 C10 69 16 56 26 56
 C43 55 43 83 23 83 C12 83 4 75 4 64 C4 53 15 44 23 36
 C29 30 30 24 27 19 C21 23 19 31 20 40 L31 94
 C34 110 13 113 12 101 A5 5 0 1 1 18 106 C24 110 31 103 29 95
 L18 40 C16 28 19 17 26 12 C37 26 30 38 20 48
 C12 56 8 60 8 68 C8 83 31 86 34 72 C37 59 16 58 20 72 L23 76Z"/> `

function noteShape(note,x) {
  const y=90-note.degree*5.5
  const side=note.degree>=6?-1:1
  const stem='<path d="M'+(6*side)+' 0v'+(-37*side)+'" stroke="currentColor" stroke-width="1.65"/>'
  const ledger=note.degree===0?'<path d="M-11 0H11" stroke="currentColor" stroke-width="1.5"/>':''
  const hollow=note.beats===2?'<ellipse rx="4.8" ry="2.5" fill="var(--paper)"/>':''
  return '<g transform="translate('+x+' '+y+')">'+ledger+stem+
    '<g transform="rotate(-23)"><ellipse rx="6.85" ry="4.85" fill="currentColor"/>'+hollow+'</g></g>'
}

function resultLabel(note,result,x) {
  const value=Math.round(result.meanCents)
  let bias=(value>0?'+':'')+value
  if(result.reason==='短')bias=result.meanCents===null?'漏唱':'太短'
  if(result.reason==='飄')bias='不穩'
  const fit=bias.length>4?' textLength="26" lengthAdjust="spacingAndGlyphs"':''
  return '<text text-anchor="middle" x="'+x+'" y="112">'+note.label+
    '<tspan x="'+x+'" dy="13"'+fit+'>'+bias+'</tspan></text>'
}

export function staffLine(score,first,results) {
  const bar=score.meter
  const barNumber=1+score.notes[first].start/bar
  const last=first+7===score.notes.length
  const height=results?133:111
  const lines=Array.from({length:5},(_,i)=>'M3 '+(35+i*11)+'H315').join(' ')
  const bars=Array.from({length:8/bar-1},(_,i)=>'M'+(59+bar*(i+1)*32)+' 35v44').join(' ')
  const signature=first===0?'<text class="signature" text-anchor="middle" x="50" y="54">'+bar+
    '<tspan x="50" y="76">4</tspan></text>':''
  const end=last?'<path d="M310 35v44" stroke="currentColor" stroke-width="1.5"/>':''
  const notes=score.notes.slice(first,first+7).map((note,j)=>{
    const i=first+j,x=75+(note.start%8)*32
    const result=results?.[i]
    const state=result?(result.hit?'right':'wrong'):''
    const cursor='<g class="cursor"><rect x="'+(x-13)+'" y="25" width="26" height="75" rx="6"/>'+
      '<path d="M'+(x-7)+' 14h14l-7 8Z"/></g>'
    return '<g data-note="'+i+'" class="'+state+'">'+(result?'':cursor)+noteShape(note,x)+
      (result?resultLabel(note,result,x):'')+'</g>'
  })
  return '<svg class="staff" role="img" aria-label="第 '+barNumber+' 至 '+(barNumber+8/bar-1)+
    ' 小節" viewBox="0 0 322 '+height+'"><path d="'+lines+'" stroke="#544560" stroke-width="1.08"/>'+
    '<path d="M3 35v44 '+bars+'" stroke="currentColor" stroke-width="1.35"/>'+end+
    '<path d="M315 35v44" stroke="currentColor" stroke-width="'+(last?4:1.35)+'"/>'+
    clef+signature+notes.join('')+'</svg>'
}

export function staffPage(score,start) {
  return staffLine(score,start)+staffLine(score,start+7)
}

export function staffReview(score,results) {
  const lines=[]
  for(let i=0;i<score.notes.length;i+=7)lines.push(staffLine(score,i,results))
  return '<details class="sight-review"><summary>對照樂譜與音準</summary>'+
    '<small>平均偏差（音分）　正值偏高，負值偏低。</small>'+
    '<div class="paper">'+lines.join('')+'</div></details>'
}
