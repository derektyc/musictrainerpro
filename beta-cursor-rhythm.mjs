// Quarter-note beat units. Rests consume the same duration as notes.
// Calculate from the original tempo and accumulated rhythmic values, never
// from rounded per-beat timestamps. Saved cursor geometry is independent.
export const RHYTHM_VALUES=[
 [4,'Whole (4 beats)'],[3,'Dotted half (3)'],[2,'Half (2)'],[1.5,'Dotted quarter (1½)'],[1,'Quarter (1)'],[.75,'Dotted eighth (¾)'],[2/3,'Quarter triplet (⅔)'],[.5,'Eighth (½)'],[1/3,'Eighth triplet (⅓)'],[.375,'Dotted 16th (⅜)'],[.25,'16th (¼)'],[1/6,'16th triplet (⅙)'],[.125,'32nd (⅛)']
];
// Two printed rhythms can have the same performed duration. Keep the server
// quarter-beat scalar numeric; this distinct choice only changes the glyph.
export const DOTTED_QUARTER_TRIPLET='dotted-quarter-triplet';
export const RHYTHM_CHOICES=RHYTHM_VALUES.flatMap(([beats,label])=>beats===1?[[beats,label,null],[1,'Dotted quarter triplet (1 beat)',DOTTED_QUARTER_TRIPLET]]:[[beats,label,null]]);
export function rhythmChoice(value){return value===DOTTED_QUARTER_TRIPLET?{rhythmBeats:1,rhythmNotationKind:DOTTED_QUARTER_TRIPLET}:{rhythmBeats:value===''?null:Number(value),rhythmNotationKind:null}}
// Alternate endings play one main + first-ending pass, then the main again
// followed by the second ending. The second ending naturally continues into
// the following score; its first beat is the final selected anchor.
export const isAlternateRepeat=r=>r?.firstEnding!=null||r?.secondEnding!=null;
export function validCoda(count,coda,repeats=[]){
 if(coda==null)return true;
 if(!coda||!['segno','toCoda','ds','coda'].every(k=>Number.isInteger(coda[k])&&coda[k]>=0&&coda[k]<count))return false;
 if(!(coda.segno<=coda.toCoda&&coda.toCoda<coda.ds&&coda.ds<coda.coda))return false;
 return repeats.every(r=>{
  // First pass and ending play their written repeats. D.S. return follows
  // the selected linear section without replaying written repeat signs.
  if(!(r.last<=coda.ds||r.first>=coda.coda))return false;
  // Volta choice on D.S. return is score-dependent; do not guess.
  return !isAlternateRepeat(r)||r.last<coda.segno||r.first>coda.toCoda;
 });
}
export function repeatOrder(count,repeats=[],coda=null){
 if(!Number.isInteger(count)||count<0||count>5000||!Array.isArray(repeats)||repeats.length>100)return null;
 let last=-1,order=[];
 for(const r of repeats){
  if(!r||!Number.isInteger(r.first)||!Number.isInteger(r.last)||!Number.isInteger(r.plays)||r.first<=last||r.first<0||r.last<r.first||r.last>=count||r.plays<2||r.plays>16)return null;
  if(isAlternateRepeat(r)&&(!Number.isInteger(r.firstEnding)||!Number.isInteger(r.secondEnding)||r.firstEnding<=r.first||r.secondEnding<=r.firstEnding||r.secondEnding!==r.last||r.plays!==2))return null;
  last=r.last;
 }
 if(!validCoda(count,coda,repeats))return null;
 const byStart=new Map(repeats.map(r=>[r.first,r]));
 function playSection(start,end){
  for(let i=start;i<=end;i++){
   const range=byStart.get(i);
   if(!range)order.push(i);
   else if(isAlternateRepeat(range)){
    for(let j=i;j<range.secondEnding;j++)order.push(j);
    for(let j=i;j<range.firstEnding;j++)order.push(j);
    order.push(range.secondEnding);i=range.last;
   }else{for(let pass=0;pass<range.plays;pass++)for(let j=i;j<=range.last;j++)order.push(j);i=range.last}
   if(order.length>5000)return false;
  }
  return true;
 }
 if(coda){
  if(!playSection(0,coda.ds))return null;
  for(let j=coda.segno;j<=coda.toCoda;j++){order.push(j);if(order.length>5000)return null}
  if(!playSection(coda.coda,count-1))return null;
 }else if(!playSection(0,count-1))return null;
 return order;
}
function effectiveRhythmTempos(points,bpm,repeats=[],coda=null){
 const secondByIndex=new Map(repeats.filter(isAlternateRepeat).map(r=>[r.secondEnding,r]));
 const tempos=[];let tempo=bpm;
 for(let i=0;i<points.length;i++){
  const alt=secondByIndex.get(i);
  // Second ending inherits the end of the replayed main, not a tempo change
  // that happened only in the first ending.
  if(alt)tempo=tempos[alt.firstEnding-1];
  if(coda&&i===coda.coda)tempo=tempos[coda.toCoda];
  if(points[i].rhythmTempo!=null)tempo=points[i].rhythmTempo;
  tempos.push(tempo);
 }
 return tempos;
}
// Flatten only alternate jumps for the existing shared server schema. Ordinary
// repeats remain compressed, with their indices shifted to the new source list.
function projectRepeatStructure(count,repeats=[],coda=null){
 if(!repeatOrder(count,repeats,coda))return null;
 const byStart=new Map(repeats.map(r=>[r.first,r])),indices=[],regular=[],restart=new Set();
 function projectSection(start,end){
  for(let i=start;i<=end;i++){
   const r=byStart.get(i);
   if(!r){indices.push(i);continue}
   if(isAlternateRepeat(r)){
    for(let j=i;j<r.secondEnding;j++)indices.push(j);
    restart.add(indices.length);
    for(let j=i;j<r.firstEnding;j++)indices.push(j);
    indices.push(r.secondEnding);
   }else{
    const first=indices.length;
    for(let j=i;j<=r.last;j++)indices.push(j);
    regular.push({first,last:indices.length-1,plays:r.plays});
   }
   i=r.last;
  }
 }
 if(coda){
  projectSection(0,coda.ds);
  restart.add(indices.length);
  for(let j=coda.segno;j<=coda.toCoda;j++)indices.push(j);
  projectSection(coda.coda,count-1);
 }else projectSection(0,count-1);
 return {indices,regular,restart};
}
export function calculateRhythmTimes(points,{bpm,start,duration,defaultBeats=1,repeats=[],coda=null}){
 const invalid=error=>({ok:false,error});
 if(!points.length)return invalid('Place at least one cursor point first.');
 if(!Number.isFinite(bpm)||bpm<20||bpm>400)return invalid('Tempo must be 20–400 BPM.');
 if(!Number.isFinite(start)||start<0||start>duration)return invalid('First beat must be within the audio duration.');
 if(!Number.isFinite(defaultBeats)||defaultBeats<=0||defaultBeats>64)return invalid('Choose a positive default duration.');
 const order=repeatOrder(points.length,repeats,coda);if(!order)return invalid(coda?'Invalid D.S. al Coda anchors or conflicting repeat range. No repeat may cross D.S./Coda or lie in skipped music; alternate endings cannot overlap the return route. Maximum 5,000 playback points.':'Repeat ranges must not overlap, and the expanded guide is limited to 5,000 points.');
 let clock=start,beats=0,last=-Infinity;const mapped=[],playbackPoints=[],lengths=[],tempos=effectiveRhythmTempos(points,bpm,repeats,coda);
 for(let i=0;i<points.length;i++){
  const point=points[i],length=point.rhythmBeats??defaultBeats;
  if(!Number.isFinite(length)||length<1/64||length>64)return invalid('Invalid duration at point #'+(i+1)+'.');
  const tempo=tempos[i];if(!Number.isFinite(tempo)||tempo<20||tempo>400)return invalid('Invalid tempo at point #'+(i+1)+'.');
  lengths.push({seconds:60/tempo*length,beats:length});
 }
 for(const i of order){
  const time=Number(clock.toFixed(6));
  if(time>duration+1e-7||time<=last)return invalid('Playback point falls outside the audio or overlaps another point. Check tempo, repeats and first beat.');
  const point={...points[i],time:Math.min(time,duration)};delete point.rhythmSkipped;
  if(mapped[i]===undefined)mapped[i]=point;
  playbackPoints.push(point);last=time;clock+=lengths[i].seconds;beats+=lengths[i].beats;
 }
 return {ok:true,points:points.map((p,i)=>mapped[i]??{...p,time:null,rhythmSkipped:true}),playbackPoints,end:clock,beats};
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
 if(!Number.isFinite(predicted.points[index].time))return fail('This point is skipped by D.S. al Coda and has no playback onset.');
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
export function rhythmNotation(beats,rest=false,kind=null){
 const val=RHYTHM_VALUES.find(([v])=>v===beats)||RHYTHM_VALUES.find(([v])=>v===1);
 const n=val[0],special=n===1&&kind===DOTTED_QUARTER_TRIPLET,triplet=special||n===2/3||n===1/3||n===1/6,dotted=special||[3,1.5,.75,.375].includes(n);
 const base=special?1:triplet?n*1.5:dotted?n/1.5:n;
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
 return {label:(special?'Dotted quarter triplet (1 beat)':val[1])+(rest?' rest':' note'),svg:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 34" fill="currentColor" aria-hidden="true">'+body+'</svg>'};
}
const allowedBeat=b=>RHYTHM_VALUES.some(([v])=>v===b);
function projectedRhythmPlan(points,cfg){
 const projection=projectRepeatStructure(points.length,cfg.repeats??[],cfg.coda??null);if(!projection)return null;
 const tempos=effectiveRhythmTempos(points,cfg.bpm,cfg.repeats??[],cfg.coda??null);
 const values=projection.indices.map((i,j)=>{
  const p=points[i],tempo=projection.restart.has(j)?tempos[i]:p.rhythmTempo??null;
  return [p.rhythmBeats??null,p.rhythmRest?1:0,tempo];
 });
 return {bpm:cfg.bpm,start:cfg.start,defaultBeats:cfg.defaultBeats,values,...(projection.regular.length?{repeats:projection.regular}:{})};
}
export function rhythmPlan(points,cfg){
 if(!cfg||!points.length)return null;
 const plan=projectedRhythmPlan(points,cfg);if(!plan)return null;
 const generated=calculateRhythmTimes(points,{...cfg,duration:Infinity});
 return generated.ok&&restoreRhythmPlan(plan,generated.playbackPoints)&&generated.points.every((p,i)=>p.time===null?points[i].time===null:Number.isFinite(points[i].time)&&Math.abs(p.time-points[i].time)<=.00002)?plan:null;
}
// No guessing from duplicated geometry. Restore unique editor points ONLY
// using a sidecar previously saved with this exact shared playback mapping.
export function restoreAlternateRhythmPlan(plan,points,restored,repeats){
 return restoreStructuredRhythmPlan(plan,points,restored,repeats,null,[]);
}
export function restoreStructuredRhythmPlan(plan,points,restored,repeats,coda=null,skipped=[]){
 if(!restored||!Array.isArray(repeats)||!Array.isArray(skipped)||(!repeats.some(isAlternateRepeat)&&!coda))return null;
 const extraVolta=repeats.filter(isAlternateRepeat).reduce((sum,r)=>sum+r.firstEnding-r.first,0);
 const extraReturn=coda?coda.toCoda-coda.segno+1:0,skipCount=coda?coda.coda-coda.ds-1:0;
 const count=restored.draft.length-extraVolta-extraReturn+skipCount,projection=projectRepeatStructure(count,repeats,coda);
 if(!projection||projection.indices.length!==restored.draft.length||skipped.length!==skipCount)return null;
 const draft=[];
 for(let j=0;j<projection.indices.length;j++){
  const i=projection.indices[j],p=restored.draft[j];
  if(!draft[i])draft[i]={...p};
  else if(p.page!==draft[i].page||p.x!==draft[i].x||p.y!==draft[i].y||p.rhythmBeats!==draft[i].rhythmBeats||p.rhythmRest!==draft[i].rhythmRest)return null;
 }
 for(const skippedPoint of skipped){
  const i=skippedPoint?.index,p=skippedPoint?.point;
  if(!coda||!Number.isInteger(i)||i<=coda.ds||i>=coda.coda||draft[i]||!p||!Number.isInteger(p.page)||p.page<1||!Number.isFinite(p.x)||p.x<0||p.x>1||!Number.isFinite(p.y)||p.y<0||p.y>1||!(p.rhythmBeats==null||allowedBeat(p.rhythmBeats))||!(p.rhythmTempo==null||Number.isFinite(p.rhythmTempo)&&p.rhythmTempo>=20&&p.rhythmTempo<=400))return null;
  draft[i]={page:p.page,x:p.x,y:p.y,rhythmBeats:p.rhythmBeats??null,rhythmTempo:p.rhythmTempo??null,rhythmRest:!!p.rhythmRest,time:null,rhythmSkipped:true};
 }
 if(draft.length!==count||Array.from({length:count},(_,i)=>draft[i]).some(p=>!p))return null;
 const cfg={...restored.cfg};delete cfg.repeats;
 if(repeats.length)cfg.repeats=repeats.map(r=>({...r}));
 if(coda)cfg.coda={...coda};
 const candidate=projectedRhythmPlan(draft,cfg);if(JSON.stringify(candidate)!==JSON.stringify(plan))return null;
 const generated=calculateRhythmTimes(draft,{...cfg,duration:Infinity});
 if(!generated.ok||generated.playbackPoints.length!==points.length||generated.playbackPoints.some((p,i)=>p.page!==points[i].page||p.x!==points[i].x||p.y!==points[i].y||Math.abs(p.time-points[i].time)>.00002))return null;
 return {cfg,draft};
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
