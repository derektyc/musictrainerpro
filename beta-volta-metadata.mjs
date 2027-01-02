// Existing library service validates standard rhythm repeat ranges only.
// Alternate-ending playback is therefore saved in its exact expanded order.
// This small, validated browser-side record preserves unique editable beats
// on reopening; other browsers still receive the entire true playback map.
import {isAlternateRepeat,restoreAlternateRhythmPlan,restoreStructuredRhythmPlan} from './beta-cursor-rhythm.mjs?v=1.13';
function mappingKey(context,plan,points){
 if(!context||!plan||!Array.isArray(plan.values)||!Array.isArray(points))return null;
 const raw=JSON.stringify([plan.bpm,plan.defaultBeats,plan.values,plan.repeats??[],points.map(p=>[p.page,p.x,p.y])]);
 // Ignore count-in offset so an identical score mapping reused by backing
 // versions on this browser gets the same unique editor structure.
 let a=2166136261,b=0x9e3779b9;for(let i=0;i<raw.length;i++){a=Math.imul(a^raw.charCodeAt(i),16777619);b=Math.imul(b^raw.charCodeAt(i),0x85ebca6b)}
 return 'dt-mtp-volta-editor-v1:'+JSON.stringify([context,raw.length,a>>>0,b>>>0]);
}
export function saveVoltaMetadata(storage,context,plan,points,cfg,draft=[]){
 const key=mappingKey(context,plan,points);if(!key)return true;
 try{
  const repeats=cfg?.repeats??[];
  if(!repeats.some(isAlternateRepeat)&&!cfg?.coda){storage.removeItem(key);return true}
  if(cfg?.coda){
   const skipped=[];for(let i=cfg.coda.ds+1;i<cfg.coda.coda;i++){const p=draft[i];if(!p||!p.rhythmSkipped)return false;skipped.push({index:i,point:{page:p.page,x:p.x,y:p.y,rhythmBeats:p.rhythmBeats??null,rhythmRest:!!p.rhythmRest,rhythmTempo:p.rhythmTempo??null}})}
   storage.setItem(key,JSON.stringify({repeats,coda:cfg.coda,skipped}));return true;
  }
  storage.setItem(key,JSON.stringify(repeats));return true;
 }catch{return false}
}
export function restoreVoltaMetadata(storage,context,plan,points,restored){
 if(!restored)return restored;
 const key=mappingKey(context,plan,points);if(!key)return restored;
 try{
  const data=JSON.parse(storage.getItem(key)||'null');
  if(data?.coda)return restoreStructuredRhythmPlan(plan,points,restored,data.repeats??[],data.coda,data.skipped??[])||restored;
  return restoreAlternateRhythmPlan(plan,points,restored,data)||restored;
 }catch{return restored}
}
