// Quarter-note beat units. Rests consume the same duration as notes.
// Calculate from the original tempo and accumulated rhythmic values, never
// from rounded per-beat timestamps. Saved cursor geometry is independent.
export const RHYTHM_VALUES=[
 [4,'Whole (4 beats)'],[3,'Dotted half (3)'],[2,'Half (2)'],[1.5,'Dotted quarter (1½)'],[1,'Quarter (1)'],[.75,'Dotted eighth (¾)'],[2/3,'Quarter triplet (⅔)'],[.5,'Eighth (½)'],[1/3,'Eighth triplet (⅓)'],[.375,'Dotted 16th (⅜)'],[.25,'16th (¼)'],[1/6,'16th triplet (⅙)'],[.125,'32nd (⅛)']
];
export function repeatOrder(count,repeats=[]){
 if(!Array.isArray(repeats)||repeats.length>100)return null;
 let last=-1,order=[];
 for(const r of repeats){
  if(!r||!Number.isInteger(r.first)||!Number.isInteger(r.last)||!Number.isInteger(r.plays)||r.first<=last||r.first<0||r.last<r.first||r.last>=count||r.plays<2||r.plays>16)return null;
  last=r.last;
 }
 const byStart=new Map(repeats.map(r=>[r.first,r]));
 for(let i=0;i<count;i++){const range=byStart.get(i);if(!range)order.push(i);else{for(let pass=0;pass<range.plays;pass++)for(let j=i;j<=range.last;j++)order.push(j);i=range.last}if(order.length>5000)return null}
 return order;
}
export function calculateRhythmTimes(points,{bpm,start,duration,defaultBeats=1,repeats=[]}){
 const invalid=error=>({ok:false,error});
 if(!points.length)return invalid('Place at least one cursor point first.');
 if(!Number.isFinite(bpm)||bpm<20||bpm>400)return invalid('Tempo must be 20–400 BPM.');
 if(!Number.isFinite(start)||start<0||start>duration)return invalid('First beat must be within the audio duration.');
 if(!Number.isFinite(defaultBeats)||defaultBeats<=0||defaultBeats>64)return invalid('Choose a positive default duration.');
 const order=repeatOrder(points.length,repeats);if(!order)return invalid('Repeat ranges must not overlap, and the expanded guide is limited to 5,000 points.');
 let tempo=bpm,clock=start,beats=0,last=-Infinity;const mapped=[],playbackPoints=[],lengths=[];
 for(let i=0;i<points.length;i++){
  const point=points[i],length=point.rhythmBeats??defaultBeats;
  if(!Number.isFinite(length)||length<1/64||length>64)return invalid('Invalid duration at point #'+(i+1)+'.');
  if(point.rhythmTempo!=null){tempo=point.rhythmTempo;if(!Number.isFinite(tempo)||tempo<20||tempo>400)return invalid('Invalid tempo at point #'+(i+1)+'.')}
  lengths.push({seconds:60/tempo*length,beats:length});
 }
 for(const i of order){
  const time=Number(clock.toFixed(6));
  if(time>duration+1e-7||time<=last)return invalid('Playback point falls outside the audio or overlaps another point. Check tempo, repeats and first beat.');
  const point={...points[i],time:Math.min(time,duration)};
  if(mapped[i]===undefined)mapped[i]=point;
  playbackPoints.push(point);last=time;clock+=lengths[i].seconds;beats+=lengths[i].beats;
 }
 return {ok:true,points:mapped,playbackPoints,end:clock,beats};
}

// Calibrate the whole notated guide from its known first beat and one
// later beat in the recording. Preserve all durations, repeats, geometry,
// and relative tempo changes. No playback or saved state is mutated.
export function fitRhythmTempo(points,cfg,index,actual,duration){
 const fail=error=>({ok:false,error});
 const predicted=calculateRhythmTimes(points,{...cfg,duration:Infinity});
 if(!predicted.ok)return predicted;
 if(!Number.isInteger(index)||index<=0||index>=points.length||!Number.isFinite(actual)||actual<=cfg.start||actual>duration)
  return fail('Select a later beat and pause the recording at its exact onset.');
 const elapsed=predicted.points[index].time-cfg.start, observed=actual-cfg.start;
 if(elapsed<=0||observed<=0)return fail('The selected beat must follow the first beat.');
 const factor=elapsed/observed;
 const adjusted={...cfg,bpm:cfg.bpm*factor};
 const draft=points.map(p=>({...p,rhythmTempo:p.rhythmTempo==null?null:p.rhythmTempo*factor}));
 const generated=calculateRhythmTimes(draft,{...adjusted,duration});
 if(!generated.ok)return generated;
 return {ok:true,cfg:adjusted,points:draft,generated};
}

// Self-contained vector notation; no platform-dependent music font required.
export function rhythmNotation(beats,rest=false){
 const val=RHYTHM_VALUES.find(([v])=>v===beats)||RHYTHM_VALUES.find(([v])=>v===1);
 const n=val[0],triplet=n===2/3||n===1/3||n===1/6,dotted=[3,1.5,.75,.375].includes(n);
 const base=triplet?n*1.5:dotted?n/1.5:n;
 const flags=base>=1?0:base>=.5?1:base>=.25?2:3;
 let body='';
 if(rest){
  if(base>=2)body='<path d="M4 12h15" stroke="currentColor" stroke-width="1.5"/><rect x="7" y="'+(base===4?12:8)+'" width="10" height="4" rx=".4"/>';
  else if(base===1)body='<path d="M12 4l-4 7 6 7-5 5 5 4" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>';
  else {body='<path d="M17 7L9 29" fill="none" stroke="currentColor" stroke-width="1.8"/>';for(let i=0;i<flags;i++)body+='<circle cx="'+(14-i*2)+'" cy="'+(7+i*6)+'" r="3"/>';}
 }else{
  body='<ellipse cx="10" cy="25" rx="'+(base===4?6:5)+'" ry="3.5" transform="rotate(-18 10 25)" '+(base>=2?'fill="none" stroke="currentColor" stroke-width="2"':'')+'/>';
  if(base!==4)body+='<path d="M14.5 24V4" fill="none" stroke="currentColor" stroke-width="1.7"/>';
  for(let i=0;i<flags;i++)body+='<path d="M14.5 '+(4+i*5)+'q8 4 5 10q0-5-5-6Z"/>';
 }
 if(dotted)body+='<circle cx="22" cy="25" r="1.7"/>';
 if(triplet)body+='<text x="3" y="10" font-size="9" font-family="system-ui" font-weight="700">3</text>';
 return {label:val[1]+(rest?' rest':' note'),svg:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 34" fill="currentColor" aria-hidden="true">'+body+'</svg>'};
}
const allowedBeat=b=>RHYTHM_VALUES.some(([v])=>v===b);
export function rhythmPlan(points,cfg){
 if(!cfg||!points.length)return null;
 const plan={bpm:cfg.bpm,start:cfg.start,defaultBeats:cfg.defaultBeats,values:points.map(p=>[p.rhythmBeats??null,p.rhythmRest?1:0,p.rhythmTempo??null]),...(cfg.repeats?.length?{repeats:cfg.repeats.map(r=>({...r}))}:{})};
 const generated=calculateRhythmTimes(points,{...cfg,duration:Infinity});
 return generated.ok&&restoreRhythmPlan(plan,generated.playbackPoints)&&generated.points.every((p,i)=>Math.abs(p.time-points[i].time)<=.00002)?plan:null;
}
export function restoreRhythmPlan(plan,points){
 if(!plan||!Array.isArray(plan.values)||!points.length||!allowedBeat(plan.defaultBeats))return null;
 if(!plan.values.every(v=>Array.isArray(v)&&v.length===3&&(v[0]===null||allowedBeat(v[0]))&&(v[1]===0||v[1]===1)&&(v[2]===null||Number.isFinite(v[2])&&v[2]>=20&&v[2]<=400)))return null;
 const order=repeatOrder(plan.values.length,plan.repeats??[]);if(!order||order.length!==points.length)return null;
 const cfg={bpm:plan.bpm,start:plan.start,defaultBeats:plan.defaultBeats,...(plan.repeats?.length?{repeats:plan.repeats.map(r=>({...r}))}:{})};
 const draft=[];
 for(let j=0;j<order.length;j++){const i=order[j],p=points[j],v=plan.values[i];if(!draft[i])draft[i]={...p,rhythmBeats:v[0],rhythmRest:!!v[1],rhythmTempo:v[2]};else if(p.page!==draft[i].page||p.x!==draft[i].x||p.y!==draft[i].y)return null}
 const generated=calculateRhythmTimes(draft,{...cfg,duration:Infinity});
 return generated.ok&&generated.playbackPoints.every((p,i)=>Number.isFinite(points[i].time)&&Math.abs(p.time-points[i].time)<=.00002)?{cfg,draft}:null;
}
const repeatCache=new WeakMap();
export function repeatedCursorAt(points,time){
 if(!points?.length||!Number.isFinite(time))return null;
 let flags=repeatCache.get(points);if(!flags){const seen=new Set();flags=points.map(p=>{const key=[p.page,p.x,p.y].join('|'),again=seen.has(key);seen.add(key);return again});repeatCache.set(points,flags)}
 let lo=0,hi=points.length;while(lo<hi){const m=(lo+hi)>>>1;if(points[m].time<=time)lo=m+1;else hi=m}
 return lo&&flags[lo-1]?points[lo-1]:null;
}
export function shiftRhythmPlan(plan,points,offset){
 if(!plan||!Number.isFinite(offset))return null;
 const shifted={...plan,start:Number((plan.start+offset).toFixed(6))};
 return restoreRhythmPlan(shifted,points)?shifted:null;
}
