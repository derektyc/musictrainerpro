// Independent time-to-coordinate cursor mapping; never modifies line-sync markers.
import {normaliseMarkers} from './beta-core.mjs?v=20261229-1';
// Keep terminal variant rules identical to beta-sync-reuse; no import cycle.
const VARIANT=/(?:full(?:\s+(?:track|version|mix|song))?(?:\s+(?:with|without|no)\s+vocals?)?|backing(?:\s+(?:track|version|mix))?|(?:(?:drums?|guitar|bass|keys?|piano|vocals?)\s+)?bt(?:\s+(?:(?:no|with)\s+click|click))?|minus\s*one|instrumental|karaoke|play\s*along|accompaniment|no\s+(?:drums?|guitar|bass|vocals?|piano|keys?))/i;
function songIdentity(track){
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
const finite=v=>typeof v==='number'&&Number.isFinite(v);
const folderKey=f=>String(f?.folder||'').normalize('NFKC').trim().toLowerCase().replace(/\s*\/\s*/g,'/');
const validPoint=p=>p&&finite(p.time)&&p.time>=0&&finite(p.page)&&p.page>=1&&Number.isInteger(p.page)&&finite(p.x)&&p.x>=0&&p.x<=1&&finite(p.y)&&p.y>=0&&p.y<=1;
export function normaliseCursorPoints(points,maxDuration=Infinity,maxPage=Infinity){
 // Invalid geometry or timestamps are discarded, not moved to a different location.
 // Exact same-time points resolve to the most recently supplied position.
 return (Array.isArray(points)?points:[]).filter(p=>validPoint(p)&&p.time<=maxDuration&&p.page<=maxPage)
  .map(({time,page,x,y})=>({time,page,x,y})).sort((a,b)=>a.time-b.time)
  .reduce((list,p)=>{if(list.length&&p.time===list.at(-1).time)list[list.length-1]=p;else list.push(p);return list},[]);
}
export function cursorAt(points,time){
 if(!finite(time)||!Array.isArray(points)||!points.length)return null;
 // Normalised/sorted points required, O(log n) during playback.
 let lo=0,hi=points.length;
 while(lo<hi){const mid=(lo+hi)>>>1;if(points[mid].time<=time)lo=mid+1;else hi=mid}
 return lo?points[lo-1]:null;
}
export function shiftCursorPoints(points,offset,targetDuration=Infinity){
 if(!Array.isArray(points)||!finite(offset)||!(targetDuration>=0)||(!finite(targetDuration)&&targetDuration!==Infinity))return {ok:false,points:[],dropped:Array.isArray(points)?points.length:0};
 let shifted=[],dropped=0;
 for(const p of points){const time=p?.time+offset;if(!validPoint(p)||time<0||time>targetDuration){dropped++;continue}shifted.push({...p,time})}
 // If any point cannot be safely copied, publish no partial mapping.
 let normalised=normaliseCursorPoints(shifted,targetDuration);
 dropped+=shifted.length-normalised.length;
 return {ok:dropped===0,points:dropped?[]:normalised,dropped};
}
function savedMapping(track,catalogue,entries){
 const direct=entries?.[track.id];
 if(direct?.pdfId&&direct.markers?.length&&catalogue.byId.get(direct.pdfId)?.kind==='pdf')return direct;
 if(track.linkedPdf&&!track.suggested&&track.legacy?.markers?.length&&catalogue.byId.get(track.linkedPdf)?.kind==='pdf'&&!(direct?.pdfId===track.linkedPdf&&Array.isArray(direct.markers)&&!direct.markers.length))return {...track.legacy,pdfId:track.linkedPdf};
 return null;
}
const relatedByTitle=(a,b)=>{
 const x=songIdentity(a),y=songIdentity(b);
 return !!x.title&&x.title===y.title&&x.version!=='unknown'&&y.version!=='unknown'&&folderKey(a)===folderKey(b)&&(!a.instrument||!b.instrument||a.instrument.toLowerCase()===b.instrument.toLowerCase());
};
function provenanceOffset(source,sourceCfg,target,targetCfg){
 const a=sourceCfg.derivedFrom,b=targetCfg.derivedFrom;
 // Direct lineage in either direction, not inferred through another song.
 if(b?.sourceTrackId===source.id&&finite(b.offsetSeconds))return b.offsetSeconds;
 if(a?.sourceTrackId===target.id&&finite(a.offsetSeconds))return -a.offsetSeconds;
 if(a?.sourceTrackId&&a.sourceTrackId===b?.sourceTrackId&&finite(a.offsetSeconds)&&finite(b.offsetSeconds))return b.offsetSeconds-a.offsetSeconds;
 return null;
}
function comparableOffset(sourceCfg,targetCfg,explicitOffset,timeTolerance=.1){
 const a=normaliseMarkers(sourceCfg.markers),b=normaliseMarkers(targetCfg.markers);
 if(!a.length||a.length!==b.length||(a.length<2&&explicitOffset===null))return null;
 const offsets=[];
 for(let i=0;i<a.length;i++){
  if(a[i].page!==b[i].page||Math.abs(a[i].progress-b[i].progress)>.002)return null;
  offsets.push(b[i].time-a[i].time);
 }
 const offset=offsets.reduce((sum,o)=>sum+o,0)/offsets.length;
 if(offsets.some(o=>Math.abs(o-offset)>timeTolerance)||Math.max(...offsets)-Math.min(...offsets)>timeTolerance)return null;
 if(explicitOffset!==null&&Math.abs(offset-explicitOffset)>timeTolerance)return null;
 return Math.abs(offset)<1e-9?0:offset;
}
// Manual copying may use an explicitly selected alternate filename. Geometry and
// constant offset must still agree before an automatic delay is suggested.
export function cursorReuseOffset(source,sourceCfg,target,targetCfg){
 if(!sourceCfg?.pdfId||targetCfg?.pdfId!==sourceCfg.pdfId)return null;
 return comparableOffset(sourceCfg,targetCfg,provenanceOffset(source,sourceCfg,target,targetCfg));
}
export function findCursorReuseTargets(source,sourceCfg,catalogue,entries){
 if(!source||catalogue?.byId?.get(source.id)?.kind!=='audio'||!sourceCfg?.pdfId||catalogue.byId.get(sourceCfg.pdfId)?.kind!=='pdf'||!sourceCfg?.markers?.length)return [];
 const targets=[];
 for(const track of catalogue.audio||[]){
  if(track.id===source.id||catalogue.byId.get(track.id)?.kind!=='audio')continue;
  const cfg=savedMapping(track,catalogue,entries);
  if(!cfg||cfg.pdfId!==sourceCfg.pdfId)continue;
  const explicit=provenanceOffset(source,sourceCfg,track,cfg);
  if(explicit===null&&!relatedByTitle(source,track))continue;
  const offset=comparableOffset(sourceCfg,cfg,explicit);
  if(offset===null)continue;
  targets.push({track,cfg,offset,hasCursorPoints:normaliseCursorPoints(cfg.cursorPoints).length>0});
 }
 return targets;
}
