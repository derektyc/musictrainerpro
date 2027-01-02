import {shiftRhythmPlan} from './beta-cursor-rhythm.mjs?v=1.1';
import {shiftCursorPoints} from './beta-cursor.mjs?v=20261231-18';
import {normaliseMarkers,clamp} from './beta-core.mjs?v=20261229-1';
const VARIANT=/(?:full(?:\s+(?:track|version|mix|song))?(?:\s+(?:with|without|no)\s+vocals?)?|backing(?:\s+(?:track|version|mix))?|(?:(?:drums?|guitar|bass|keys?|piano|vocals?)\s+)?bt(?:\s+(?:(?:no|with)\s+click|click))?|minus\s*one|instrumental|karaoke|play\s*along|accompaniment|no\s+(?:drums?|guitar|bass|vocals?|piano|keys?))/i;
export function songIdentity(track){
 let title=String(track?.name||'').replace(/\.(mp3|wav|m4a|aac|ogg|flac|opus|webm)$/i,'').trim();
 // Only remove explicit terminal variant labels; never substring-match different songs.
 title=title.replace(/([)\]])\s+(?:with|without|no)\s+vocals?$/i,'$1');let suffix='', prev;
 const tail=new RegExp('(?:\\s*[(\\[]('+VARIANT.source+')[)\\]]|\\s*[-_–—]+\\s*('+VARIANT.source+')|\\s+('+VARIANT.source+'))\\s*$','i');
 do{prev=title;let m=title.match(tail);if(m){suffix=m[1]||m[2]||m[3]||suffix;title=title.slice(0,m.index).trim()}}while(title!==prev);
 title=title.normalize('NFKC').toLowerCase().replace(/[_–—-]+/g,' ').replace(/\s+/g,' ').trim();
 const type=String(suffix||track?.trackType||'').toLowerCase();
 const version=/\bfull\b/i.test(type)?'full':/\b(?:backing|bt|minus|instrumental|karaoke|play\s*along|accompaniment|no\s+)/i.test(type)?'backing':'unknown';
 return {title,version};
}
function normFolder(f){return String(f||'').normalize('NFKC').trim().toLowerCase().replace(/\s*\/\s*/g,'/')}
export function mappedSources(target,pdf,catalogue,entries){
 if(!target||!pdf)return [];
 let t=songIdentity(target);
 return (catalogue?.audio||[]).filter(s=>s.id!==target.id&&normFolder(s.folder)===normFolder(target.folder)&&songIdentity(s).title===t.title&&t.title.length>0).map(s=>{
  const direct=entries?.[s.id];
  const cfg=direct?.pdfId===pdf.id&&direct.markers?.length?direct:s.linkedPdf===pdf.id&&s.legacy?.markers?.length?s.legacy:null;
  if(!cfg)return null;
  return {track:s,cfg,version:songIdentity(s).version,explicit:!!(direct===cfg),derived:!!cfg.derivedFrom};
 }).filter(Boolean).sort((a,b)=>Number(a.derived)-Number(b.derived)||Number(b.version==='full')-Number(a.version==='full')||Number(b.explicit)-Number(a.explicit)||a.track.name.localeCompare(b.track.name));
}
export function autoSource(target,sources){
 const v=songIdentity(target).version;
 if(v!=='backing')return null;
 let valid=sources.filter(s=>!s.derived&&s.version==='full');
 if(valid.length===1)return valid[0];
 // Extra unsuffixed matches are never considered for automatic reuse.
 return null;
}

// Audio titles/folders are static for a catalogue snapshot. Index full versions once;
// marker/PDF preferences still read the current entries on every call.
const pdfInferenceIndex=new WeakMap();
function fullVersionsFor(catalogue){
 let idx=pdfInferenceIndex.get(catalogue);if(idx&&idx.audio===catalogue.audio)return idx.groups;
 const groups=new Map();for(let s of catalogue.audio||[]){let identity=songIdentity(s);if(identity.version!=='full')continue;let key=JSON.stringify([identity.title,normFolder(s.folder)]);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(s)}
 pdfInferenceIndex.set(catalogue,{audio:catalogue.audio,groups});return groups;
}
export function inferredPdf(target,catalogue,entries){
 let identity=songIdentity(target);if(!target||identity.version!=='backing')return '';
 const candidates=fullVersionsFor(catalogue).get(JSON.stringify([identity.title,normFolder(target.folder)]))||[];
 let ids=new Set();
 for(let s of candidates){if(s.id===target.id)continue;let cfg=entries?.[s.id];let pid=cfg?.markers?.length?cfg.pdfId:s.legacy?.markers?.length?s.linkedPdf:null;if(pid&&catalogue.byId?.get(pid)?.kind==='pdf')ids.add(pid)}
 return ids.size===1?[...ids][0]:'';
}
export function manualSources(target,pdf,catalogue,entries){
 let matching=mappedSources(target,pdf,catalogue,entries),known=new Set(matching.map(s=>s.track.id));
 return [...matching,...(catalogue?.audio||[]).filter(s=>s.id!==target.id&&!known.has(s.id)).map(s=>{
  const direct=entries?.[s.id]; const cfg=direct?.pdfId===pdf.id&&direct.markers?.length?direct:s.linkedPdf===pdf.id&&s.legacy?.markers?.length?s.legacy:null;
  return cfg?{track:s,cfg,version:songIdentity(s).version,explicit:!!(direct===cfg),derived:!!cfg.derivedFrom,manualOnly:true}:null;
 }).filter(Boolean).sort((a,b)=>a.track.name.localeCompare(b.track.name))];
}

export const HOP=.05,MAX_DURATION=100,MAX_SHIFT=20;
export function audioFeatures(channels,rate,limit=MAX_DURATION){
 const hop=Math.max(1,Math.round(rate*HOP)),length=Math.min(channels[0]?.length||0,Math.floor(limit*rate)),n=Math.floor(length/hop),raw=new Float32Array(n),high=new Float32Array(n);
 for(let i=0;i<n;i++){let en=0,hi=0,k=0;for(let c of channels){let last=c[i*hop]||0;for(let j=i*hop;j<(i+1)*hop;j+=Math.max(1,Math.floor(rate/8000))){let v=c[j]||0;en+=v*v;hi+=(v-last)**2;last=v;k++}}raw[i]=Math.log10(1e-7+en/Math.max(1,k));high[i]=Math.log10(1e-7+hi/Math.max(1,k))}
 let onset=new Float32Array(n),bright=new Float32Array(n);
 for(let i=1;i<n;i++){onset[i]=Math.max(0,Math.min(3,raw[i]-raw[i-1]));bright[i]=Math.max(0,Math.min(3,high[i]-high[i-1]))}
 return {onset,bright};
}
function corr(a,b,lag,start,end){let ax=0,bx=0,xx=0,yy=0,xy=0,n=0;for(let i=start;i<end;i++){let j=i+lag;if(j<0||j>=b.length)continue;let x=a[i],y=b[j];ax+=x;bx+=y;xx+=x*x;yy+=y*y;xy+=x*y;n++}if(n<80)return -1;let den=Math.sqrt(Math.max(0,(xx-ax*ax/n)*(yy-bx*bx/n)));return den<1e-8?-1:(xy-ax*bx/n)/den}
function score(a,b,lag,start,end){let x=corr(a.onset,b.onset,lag,start,end),y=corr(a.bright,b.bright,lag,start,end);return x<0?y<0?-1:y*.9:y<0?x*.9:.75*x+.25*y;}
export function estimateOffset(a,b){
 const n=Math.min(a.onset.length,b.onset.length),max=Math.round(MAX_SHIFT/HOP);
 if(n<240)return {ok:false,reason:'Too little audio for reliable automatic alignment'};
 // Trim leading silence but retain a minimum of 12s overlap; count-ins are allowed to differ.
 let start=a.onset.findIndex(x=>x>.15);if(start<0)return {ok:false,reason:'No distinct audio onsets'};
 let end=Math.min(a.onset.length,start+1600),r=[];
 for(let lag=-max;lag<=max;lag++){let lo=Math.max(start,0,-lag),hi=Math.min(end,b.onset.length-lag);if(hi-lo<240)continue;let s=score(a,b,lag,lo,hi);r.push({lag,s,lo,hi})}
 r.sort((a,b)=>b.s-a.s);let best=r[0];if(!best)return {ok:false,reason:'No overlapping section'};
 let second=r.find(x=>Math.abs(x.lag-best.lag)>4),margin=best.s-(second?.s??-1);
 let mid=Math.floor((best.lo+best.hi)/2),first=score(a,b,best.lag,best.lo,mid),last=score(a,b,best.lag,mid,best.hi);
 const confidence=Math.max(0,Math.min(best.s,first,last));
 const ok=best.s>=.52&&confidence>=.35&&margin>=.10;return {ok,offset:Number((best.lag*HOP).toFixed(2)),score:best.s,confidence,margin,reason:ok?'':'Alignment confidence is too low or ambiguous'};
}
export async function alignBlobs(src,target,signal){
 if(!src||!target||src.size>80*1024*1024||target.size>80*1024*1024)throw Error('Audio too large for bounded browser analysis');
 const C=globalThis.OfflineAudioContext||globalThis.webkitOfflineAudioContext;if(!C)throw Error('Browser audio analysis unavailable');
 const offline=new C(1,1,8000);
 async function features(blob){if(signal?.aborted)throw Error('Cancelled');let ab=await blob.arrayBuffer();let decoded=await offline.decodeAudioData(ab);if(signal?.aborted)throw Error('Cancelled');return audioFeatures(Array.from({length:Math.min(2,decoded.numberOfChannels)},(_,i)=>decoded.getChannelData(i)),decoded.sampleRate)}
 let a=await features(src),b=await features(target);if(signal?.aborted)throw Error('Cancelled');return estimateOffset(a,b);
}
export function shiftMapping(cfg,offset,duration,pageCount){
 if(!Number.isFinite(offset)||!Number.isFinite(duration)||duration<=0)throw Error('Enter a valid offset in seconds');
 let dropped=0,markers=[];for(let m of normaliseMarkers(cfg.markers)){let t=m.time+offset;if(t<-.05||t>duration+.05){dropped++;continue}markers.push({...m,time:clamp(t,0,duration)})}
 markers=normaliseMarkers(markers,duration,pageCount);if(!markers.length)throw Error('No markers remain inside target audio');
 return {markers,startPage:clamp(cfg.startPage||1,1,pageCount),endPage:clamp(cfg.endPage||pageCount,1,pageCount),startTime:clamp((cfg.startTime||0)+offset,0,duration),endTime:clamp(cfg.endTime?cfg.endTime+offset:duration,0,duration),dropped};
}
// UI entry point. No media is sent off-device. Source files are read via the existing
// authorised media path only, and the generated mapping remains unsaved until Save sync.
export function createSyncReuse(ctx){
 const {state,$,fetchMedia,localKey,getDuration,renderMarkers,syncToTime,toast}=ctx;
 let generation=0,targetBlob=null,pdfBlob=null,sourceBlob=null,selected=null,estimate=null,signal=null,sourceList=[];
 const el=(tag,title)=>{const x=document.createElement(tag);if(title!=null)x.textContent=title;return x};
 const current=()=>state.view==='player'&&state.track&&state.pdf&&state.doc&&state.role==='director';
 function status(s){$('reuseStatus').textContent=s}
 function reset(){generation++;targetBlob=pdfBlob=sourceBlob=selected=estimate=signal=null;sourceList=[];state.reuseProvenance=null;if($('reusePanel')){$('reusePanel').hidden=true;$('reuseSources').replaceChildren();$('reuseLocal').value='';}}
 function prepare(target,pdf,sig){
  targetBlob=target;pdfBlob=pdf;signal=sig;
  if(!current()||!target||!pdf)return;
  $('reusePanel').hidden=false;$('reuseLocalLabel').hidden=!state.local;
  $('reuseSources').hidden=state.local;$('reuseSourceLabel').hidden=state.local;
  $('reuseAnalyse').disabled=true;$('reuseApply').disabled=true;$('reuseOffset').value='0';
  if(state.local){status('Choose the previously synced local full-track audio file (using this same PDF) to reuse its saved mapping.');return}
  sourceList=manualSources(state.track,state.pdf,state.catalogue,state.pro.entries);
  $('reuseSources').replaceChildren(new Option('Choose a synced track with this PDF…',''),...sourceList.map(x=>new Option(x.track.name+(x.manualOnly?' · manual selection':'')+(x.track.folder?' · '+x.track.folder:''),x.track.id)));
  if(!sourceList.length){status('No other saved sync for this PDF yet.');return}
  const matches=sourceList.filter(s=>!s.manualOnly),auto=autoSource(state.track,matches);
  if(auto&&!state.markers.length&&!state.cursorPoints?.length&&!state.dirty){$('reuseSources').value=auto.track.id;choose(auto);analyse(false)}
  else status(matches.length?'Select a saved mapping below; existing markers will never be replaced automatically.':'Only manual source matches found. Confirm the song before applying.');
 }
 function choose(s){selected=s;sourceBlob=null;estimate=null;generation++;$('reuseOffset').value='0';$('reuseApply').disabled=!s;$('reuseAnalyse').disabled=!s;status(s?'Selected '+s.track.name+'. Analyse timing or enter a manual offset.':'Choose a synced source.')}
 function safeApply(offset,aut=false){
  if(!current()||!selected)return false;if(state.cursorDirty||state.cursorEdit){status('Save or finish Rhythm Guide editing before reusing sync lines.');return false}
  if(aut&&(state.markers.length||state.cursorPoints?.length||state.dirty||state.markerEdit||!estimate?.ok))return false;
  if(!aut&&(state.markers.length||state.dirty)&&!confirm('Replace this target track’s current markers with the selected source mapping? The original source will not change.'))return false;
  try{
   const shifted=shiftMapping(selected.cfg,offset,getDuration(),state.doc.numPages);
   if(shifted.dropped&&aut){status('Timing matched, but '+shifted.dropped+' source markers fall outside the target audio. Review the offset and Apply manually.');return false}
   if(shifted.dropped&&!confirm(shifted.dropped+' source marker(s) fall outside the target audio and will be omitted. Continue?'))return false;
   const cursor=selected.cfg.cursorPoints?.length?shiftCursorPoints(selected.cfg.cursorPoints,offset,getDuration()):null;
   if(cursor&&!cursor.ok){status('Rhythm Guide point(s) would fall outside target audio. Review the offset.');return false}
   let {dropped,...cfg}=shifted;state.cfg={...state.cfg,...cfg,...(cursor?{cursorPoints:cursor.points,cursorRhythm:shiftRhythmPlan(selected.cfg.cursorRhythm,cursor.points,offset)}:{})};state.markers=cfg.markers;if(cursor)state.cursorPoints=cursor.points;state.dirty=true;
   state.reuseProvenance={sourceTrackId:selected.track.id,sourceName:selected.track.name,offsetSeconds:offset,method:estimate?.ok&&Math.abs(estimate.offset-offset)<.025?'audio-onset-alignment':'manual-offset',confidence:estimate?.ok?Number(estimate.confidence.toFixed(3)):null};
   renderMarkers();if(state.auto&&!state.markerEdit)syncToTime(true);
   status('Applied '+state.markers.length+' markers from '+selected.track.name+' at '+(offset>=0?'+':'')+offset.toFixed(2)+'s. Review playback; Save sync to keep this target mapping.');
   toast('Reused sync · '+(offset>=0?'+':'')+offset.toFixed(2)+'s. Not saved yet.');return true;
  }catch(e){status(e.message);return false}
 }
 async function analyse(aut=false){
  const s=selected,token=++generation,t=targetBlob,sig=signal;if(!s||!t||!current())return;
  $('reuseAnalyse').disabled=true;$('reuseApply').disabled=true;status('Checking count-in timing in your browser…');
  try{
   let blob=sourceBlob||await fetchMedia(s.track,sig);
   if(token!==generation||sig?.aborted||!current())return;
   estimate=await alignBlobs(blob,t,sig);
   if(token!==generation||sig?.aborted||!current())return;
   if(estimate.ok){$('reuseOffset').value=estimate.offset;status('Detected '+(estimate.offset>=0?'+':'')+estimate.offset.toFixed(2)+'s. '+(aut?'Applying only if the target is still unsynced.':'Review and apply the offset.'));if(aut)safeApply(estimate.offset,true)}
   else status('Automatic alignment uncertain. Enter the timing offset manually; no markers have been changed.');
  }catch(e){if(token===generation&&!sig?.aborted)status('Could not align audio automatically. Use manual offset. '+e.message)}
  finally{if(token===generation&&!sig?.aborted&&current()){$('reuseAnalyse').disabled=false;$('reuseApply').disabled=false}}
 }
 function init(){
  $('reuseSources').onchange=e=>choose(sourceList.find(x=>x.track.id===e.target.value)||null);
  $('reuseLocal').onchange=e=>{let f=e.target.files?.[0];if(!f||!state.local||!pdfBlob)return;let cfg;try{cfg=JSON.parse(localStorage.getItem(localKey(f,pdfBlob))||'null')}catch{}if(!cfg?.markers?.length){choose(null);status('No previously saved local sync was found for that audio and exact PDF.');return}choose({track:{id:'local-audio',name:f.name},cfg});sourceBlob=f;};
  $('reuseAnalyse').onclick=()=>analyse(false);
  $('reuseApply').onclick=()=>{let v=$('reuseOffset').value.trim();if(v!==''&&Number.isFinite(Number(v)))safeApply(Number(v),false);else status('Enter the offset in seconds.')};
 }
 return {init,reset,prepare};
}
