// Browser-only display notation. Shared playback and server schema remain numeric.
const KIND='dotted-quarter-triplet';
function key(context,plan,points){
 if(!context||!plan||!Array.isArray(plan.values)||!Array.isArray(points))return null;
 const raw=JSON.stringify([plan.bpm,plan.defaultBeats,plan.values,plan.repeats??[],points.map(p=>[p.page,p.x,p.y])]);
 let a=2166136261,b=0x9e3779b9;for(let i=0;i<raw.length;i++){a=Math.imul(a^raw.charCodeAt(i),16777619);b=Math.imul(b^raw.charCodeAt(i),0x85ebca6b)}
 return 'dt-mtp-dotted-triplet-v1:'+JSON.stringify([context,raw.length,a>>>0,b>>>0]);
}
export function saveDottedMetadata(storage,context,plan,points,cfg,draft){
 const k=key(context,plan,points);if(!k)return true;
 const useDefault=cfg?.defaultBeats===1&&cfg?.defaultNotationKind===KIND;
 const marks=(draft||[]).flatMap((p,i)=>p.rhythmBeats===1&&p.rhythmNotationKind===KIND?[[i,p.page,p.x,p.y]]:[]);
 try{if(!useDefault&&!marks.length){storage.removeItem(k);return true}storage.setItem(k,JSON.stringify({default:useDefault,count:draft?.length||0,marks}));return true}catch{return false}
}
export function restoreDottedMetadata(storage,context,plan,points,restored){
 if(!restored)return restored;const k=key(context,plan,points);if(!k)return restored;
 try{
  const data=JSON.parse(storage.getItem(k)||'null');
  if(!data||typeof data.default!=='boolean'||!Array.isArray(data.marks)||data.marks.length>restored.draft.length)return restored;
  const cfg={...restored.cfg},draft=restored.draft.map(p=>({...p}));
  if(data.default&&cfg.defaultBeats===1)cfg.defaultNotationKind=KIND;
  // Restore only after alternate/coda editor reconstruction, with exact geometry.
  if(data.count===draft.length)for(const item of data.marks){
   if(!Array.isArray(item)||item.length!==4||!Number.isInteger(item[0]))continue;
   const p=draft[item[0]];if(p&&p.rhythmBeats===1&&p.page===item[1]&&p.x===item[2]&&p.y===item[3])p.rhythmNotationKind=KIND;
  }
  return {cfg,draft};
 }catch{return restored}
}
