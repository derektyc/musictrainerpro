// Score markings and editor-only metadata. All saved timings still use the
// existing quarter-note BPM format understood by the shared library.
export const TEMPO_UNITS=[[.125,'32nd note'],[.25,'Sixteenth note'],[.375,'Dotted sixteenth'],[.5,'Eighth note'],[.75,'Dotted eighth'],[1,'Quarter note'],[1.5,'Dotted quarter'],[2,'Half note'],[3,'Dotted half'],[4,'Whole note']];
const validUnit=u=>TEMPO_UNITS.some(([v])=>v===u);
export function normaliseMeter(value){
 const m=String(value??'').trim().match(/^(\d{1,2})\s*\/\s*(1|2|4|8|16|32)$/);
 if(!m||+m[1]<1||+m[1]>32)return null;
 return +m[1]+'/'+ +m[2];
}
export function meterInfo(value){
 const signature=normaliseMeter(value);if(!signature)return null;
 const [n,d]=signature.split('/').map(Number),compound=n>=6&&n%3===0&&d>=4;
 return {signature,numerator:n,denominator:d,pulse:4/d*(compound?3:1),pulses:compound?n/3:n,barQuarterBeats:n*4/d,compound};
}
export function meterAt(points,index,base='4/4'){
 let meter=normaliseMeter(base)||'4/4';
 for(let i=0;i<=index&&i<points.length;i++){const next=normaliseMeter(points[i]?.rhythmMeter);if(next)meter=next;}
 return meterInfo(meter);
}
export function quarterTempo(printed,unit=1){
 if(!Number.isFinite(printed)||printed<20||printed>400||!validUnit(unit))return null;
 const bpm=printed*unit;
 return bpm>=20&&bpm<=400?bpm:null;
}
export function printedTempo(quarter,unit=1){return quarter/(validUnit(unit)?unit:1)}
const names={
 '♩':1,'𝅘𝅥':1,'♪':.5,'𝅘𝅥𝅮':.5,'𝅗𝅥':2,'𝅝':4,'𝅘𝅥𝅯':.25,'𝅘𝅥𝅰':.125,
 // PDF font text may expose note names rather than Unicode glyphs.
 'quarter':1,'crotchet':1,'eighth':.5,'quaver':.5,'half':2,'minim':2,
 'whole':4,'semibreve':4,'sixteenth':.25,'semiquaver':.25,'32nd':.125,'demisemiquaver':.125
};
const glyph='♩𝅘𝅥♪𝅘𝅥𝅮𝅗𝅥𝅝𝅘𝅥𝅯𝅘𝅥𝅰';
const num='(\\d{2,3}(?:[.,]\\d+)?)';
const token='(dotted\\s+)?(quarter|crotchet|eighth|quaver|half|minim|whole|semibreve|sixteenth|semiquaver|32nd|demisemiquaver|['+glyph+'])(?:\\s+note)?\\s*([.·𝅭]\\s*)?';
function groupLines(items){
 const lines=[];
 for(const item of items){
  const str=String(item?.str??'').trim();
  if(!str)continue;
  const t=item.transform;
  if(!Array.isArray(t)||!Number.isFinite(t[4])||!Number.isFinite(t[5])){lines.push({text:str});continue}
  const size=Math.max(1,Number(item.height)||Math.abs(t[3])||Math.abs(t[0])||10),x=t[4],y=t[5];
  let row=lines.find(r=>Number.isFinite(r.y)&&Math.abs(r.y-y)<=Math.min(3,Math.max(r.size,size)*.3));
  if(!row){row={y,size,parts:[]};lines.push(row)}
  row.parts.push({str,x,size});
 }
 return lines.map(r=>r.text??r.parts.sort((a,b)=>a.x-b.x).map(p=>p.str).join(' '));
}
export function detectScoreMarkings(items=[]){
 const tempos=[],meters=[];
 const putTempo=(printed,unit,source)=>{
  const bpm=Number(String(printed).replace(',','.')),effective=quarterTempo(bpm,unit);if(effective===null)return;
  if(!tempos.some(t=>t.bpm===bpm&&t.unit===unit))tempos.push({bpm,unit,quarterBpm:effective,source});
 };
 const putMeter=(value,source)=>{const meter=normaliseMeter(value);if(meter&&!meters.some(m=>m.signature===meter))meters.push({signature:meter,source})};
 const lines=Array.isArray(items)?[...new Set([...items.map(t=>String(t?.str??'')),...groupLines(items)])]:[];
 for(const lineRaw of lines){
  const line=lineRaw.normalize('NFKC').replace(/\u00a0/g,' ').replace(/[−–—]/g,'-');
  for(const m of line.matchAll(new RegExp(token+'\\s*[:=]\\s*'+num,'giu'))){
   const unit=names[m[2].toLowerCase()]*(m[1]||m[3]?1.5:1);putTempo(m[4],unit,m[0]);
  }
  for(const m of line.matchAll(new RegExp('(?:\\b(?:tempo|bpm)\\s*(?:[:=]\\s*)?)'+num+'(?![\\d.])','gi')))putTempo(m[1],1,m[0]);
  for(const m of line.matchAll(new RegExp('(?<![\\d.])'+num+'\\s*bpm\\b','gi')))putTempo(m[1],1,m[0]);
  for(const m of line.matchAll(/(?:^|[^\d/])(\d{1,2}\s*\/\s*(?:1|2|4|8|16|32))(?![\d/])/g))putMeter(m[1],m[1]);
  for(const m of line.matchAll(/\b(common time|cut time)\b/gi))putMeter(m[1].toLowerCase()==='cut time'?'2/2':'4/4',m[0]);
  if(line.includes('𝄴'))putMeter('4/4','common time glyph');if(line.includes('𝄵'))putMeter('2/2','cut time glyph');
 }
 // Time signatures are frequently two isolated digit glyphs stacked on the
 // left of a system. Report as a candidate only, never apply automatically.
 const numeric=(Array.isArray(items)?items:[]).flatMap(item=>{
  const s=String(item?.str??'').trim(),t=item?.transform;
  if(!/^\d{1,2}$/.test(s)||!Array.isArray(t)||!Number.isFinite(t[4])||!Number.isFinite(t[5]))return [];
  return [{value:+s,x:t[4],y:t[5],size:Math.max(1,Number(item.height)||Math.abs(t[3])||Math.abs(t[0])||10)}];
 });
 // Require isolated, centred digits near the left side inferred from text;
 // avoids most right-side measure numbers and horizontal fret numbers.
 const xs=numeric.map(p=>p.x),leftX=xs.length?Math.min(...xs):0;
 for(const a of numeric)for(const b of numeric){
  if(a===b||a.y<=b.y||a.x>leftX+Math.max(12,a.size*2))continue;
  const gap=a.y-b.y,scale=Math.max(a.size,b.size);
  if(Math.abs(a.x-b.x)<=Math.max(1,scale*.22)&&gap>=scale*.35&&gap<=scale*1.8)putMeter(a.value+'/'+b.value,'stacked score digits');
 }
 return {tempos,meters};
}
function fingerprint(plan,points){
 if(!plan||!Array.isArray(plan.values)||!Array.isArray(points))return null;
 // Ignore start offset so identical full/backing mappings on the same PDF can
 // share meter display. Geometry distinguishes multiple songs within a PDF.
 const raw=JSON.stringify([plan.bpm,plan.defaultBeats,plan.values,plan.repeats??[],points.map(p=>[p.page,p.x,p.y])]);
 let a=2166136261,b=0x9e3779b9;for(let i=0;i<raw.length;i++){a=Math.imul(a^raw.charCodeAt(i),16777619);b=Math.imul(b^raw.charCodeAt(i),0x85ebca6b);}
 return [raw.length,a>>>0,b>>>0].join(':');
}
function metadataKey(context,plan,points){const stamp=fingerprint(plan,points);return stamp&&context?'dt-mtp-rhythm-meter-v1:'+JSON.stringify([context,stamp]):null}
export function saveMeterMetadata(storage,context,plan,points,cfg,draft){
 const key=metadataKey(context,plan,points);if(!key)return true;
 const meter=normaliseMeter(cfg?.rhythmMeter),unit=validUnit(cfg?.rhythmTempoUnit)?cfg.rhythmTempoUnit:null;
 const changes=(Array.isArray(draft)?draft:[]).flatMap((p,i)=>{
  const m=normaliseMeter(p.rhythmMeter),u=validUnit(p.rhythmTempoUnit)?p.rhythmTempoUnit:null;return m||u?[[i,m,u]]:[];
 });
 try{if(!meter&&!unit&&!changes.length){storage.removeItem(key);return true}storage.setItem(key,JSON.stringify({meter,unit,changes}));return true}catch{return false}
}
export function restoreMeterMetadata(storage,context,plan,points,restored){
 if(!restored)return restored;
 const key=metadataKey(context,plan,points);if(!key)return restored;
 try{
  const data=JSON.parse(storage.getItem(key)||'null');if(!data)return restored;
  if(!Array.isArray(data.changes)||data.changes.length>restored.draft.length)return restored;
  const cfg={...restored.cfg},draft=restored.draft.map(p=>({...p}));
  const m=normaliseMeter(data.meter);if(m)cfg.rhythmMeter=m;
  if(validUnit(data.unit))cfg.rhythmTempoUnit=data.unit;
  for(const v of data.changes){if(!Array.isArray(v)||v.length!==3||!Number.isInteger(v[0])||!draft[v[0]])continue;const p=draft[v[0]],m=normaliseMeter(v[1]);if(m)p.rhythmMeter=m;if(validUnit(v[2]))p.rhythmTempoUnit=v[2]}
  return {cfg,draft};
 }catch{return restored}
}
