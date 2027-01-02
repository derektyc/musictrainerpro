// Swing is a duration edit, not a display-only effect. Use the same canonical
// rhythmic values accepted by the shared sync store so every device plays the
// same timings. No changes to geometry, rests, explicit tempo, or other notes.
const feels={straight:[.5,.5],swing:[2/3,1/3],hard:[.75,.25]};
const close=(a,b)=>Math.abs(a-b)<1e-7;
const equalPair=(a,b,p)=>close(a,p[0])&&close(b,p[1]);
export function applySwingFeel(points,{feel='swing',defaultBeats=1,selected=null,repeats=[],coda=null}={}){
 const target=feels[feel];if(!target||!Array.isArray(points))return {ok:false,error:'Choose a swing feel.'};
 const selectedSet=Array.isArray(selected)?new Set(selected):null;
 if(feel==='straight'&&!selectedSet)return {ok:false,error:'Multi-select the swing pairs to straighten first.'};
 const barriers=new Set(),secondToFirst=new Map(),phaseAt=new Map();
 for(const r of repeats){const alternate=Number.isInteger(r.firstEnding)&&Number.isInteger(r.secondEnding);for(const n of alternate?[r.first,r.firstEnding,r.secondEnding]:[r.first,r.last+1])if(Number.isInteger(n))barriers.add(n);if(alternate)secondToFirst.set(r.secondEnding,r.firstEnding)}
 if(coda){for(const n of [coda.segno,coda.toCoda+1,coda.ds+1,coda.coda])if(Number.isInteger(n))barriers.add(n);secondToFirst.set(coda.coda,coda.toCoda+1)}
 const out=points.map(p=>({...p}));let phase=0,count=0;
 for(let i=0;i<out.length;i++){
  if(secondToFirst.has(i)&&phaseAt.has(secondToFirst.get(i)))phase=phaseAt.get(secondToFirst.get(i));
  phaseAt.set(i,phase);
  const a=points[i].rhythmBeats??defaultBeats,b=points[i+1]?.rhythmBeats??defaultBeats;
  const pair=points[i+1]&&(!selectedSet||selectedSet.has(i)&&selectedSet.has(i+1))&&!barriers.has(i+1)&&points[i+1].rhythmTempo==null&&points[i+1].rhythmMeter==null&&
   (selectedSet||close(phase,Math.round(phase)))&&
   (equalPair(a,b,feels.straight)||selectedSet&&(equalPair(a,b,feels.swing)||equalPair(a,b,feels.hard)));
  if(pair){if(!equalPair(a,b,target)){out[i].rhythmBeats=target[0];out[i+1].rhythmBeats=target[1];count++}phase+=a+b;i++;continue}
  phase+=a;
 }
 return count?{ok:true,points:out,count}:{ok:false,error:'No eligible eighth-note pairs to change. Select both notes of a pair if needed.'};
}
