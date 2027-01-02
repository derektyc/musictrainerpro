// Pure draft editor helpers. Draft points are not persisted until every timestamp is valid.
const MIN_GAP=.05;
const num=v=>typeof v==='number'&&Number.isFinite(v);
export function createCursorDraft(points=[]){return points.map(({time,page,x,y})=>({time,page,x,y}))}
export function pendingCursorIndex(points){return points.findIndex(p=>p.time===null)}
export function cursorDraftProgress(points){const timed=points.filter(p=>num(p.time)).length;return {timed,total:points.length,pending:points.length-timed}}
// Insert without sorting (or changing timestamps of) existing points.
// Treat tiny vertical variations as the same score line, rather than
// assigning a different numbered sequence to points a few pixels apart.
const ROW_TOLERANCE=.008;
const sameRow=(a,b)=>a.page===b.page&&Math.abs(a.y-b.y)<=ROW_TOLERANCE+1e-10;
const comparePosition=(a,b)=>a.page-b.page||(sameRow(a,b)?a.x-b.x:a.y-b.y);
export function insertCursorPoint(points,point){
 const index=points.findIndex(p=>comparePosition(p,point)>0);
 const at=index<0?points.length:index;
 return {points:[...points.slice(0,at),point,...points.slice(at)],index:at};
}
export function planCursorPoint(points,geometry,alignment=null){
 const page=geometry.page,y=alignment?.page===page?alignment.y:geometry.y;
 const point={time:null,page,x:geometry.x,y};
 const row=alignment?.page===page?alignment:{page,y};
 if(points.some(p=>sameRow(p,point)&&Math.abs(p.x-point.x)<1e-8))return {ok:false,error:'A point already exists there.'};
 return {ok:true,...insertCursorPoint(points,point),alignment:row};
}
export function moveCursorGeometry(points,index,geometry){
 const original=points[index];if(!original)return {ok:false,error:'Select a point first.'};
 const point={...original,...geometry};
 const rest=points.filter((_,i)=>i!==index);
 if(rest.some(p=>sameRow(p,point)&&Math.abs(p.x-point.x)<1e-8))return {ok:false,error:'A point already exists there.'};
 // Keep a small move in its original sequence, including legacy repeated sections.
 const prev=points[index-1],next=points[index+1];
 if((!prev||comparePosition(prev,point)<=0)&&(!next||comparePosition(point,next)<=0)||
    (sameRow(original,point)&&Math.abs(original.x-point.x)<1e-8))
   return {ok:true,points:points.map((p,i)=>i===index?point:p),index};
 const inserted=insertCursorPoint(rest,point);
 // Moving across another point may change the rhythmic order. Only the moved
 // point needs re-timing; never clear or shift any other saved timestamp.
 if(inserted.index!==index)inserted.points[inserted.index]={...point,time:null};
 return {ok:true,...inserted};
}
export function cursorGuideAt(guides,geometry,tolerance=.035){
 return guides.filter(g=>g.page===geometry.page&&Math.abs(g.y-geometry.y)<=tolerance)
  .sort((a,b)=>Math.abs(a.y-geometry.y)-Math.abs(b.y-geometry.y))[0]||null;
}
export function makeCursorGuide(start,end,minWidth=.005){
 if(!start||start.page!==end.page||Math.abs(start.x-end.x)<minWidth)return null;
 return {page:start.page,y:start.y,start:Math.min(start.x,end.x),end:Math.max(start.x,end.x)};
}
export function inferCursorGuides(points){
 const rows=[];
 for(const point of points)if(!rows.some(g=>sameRow(g,point)))rows.push({page:point.page,y:point.y,start:0,end:1});
 return rows;
}
// Repeat-placement advances from the rightmost point on the active row.
export function planSpacedCursorPoint(points,alignment,percent){
 const err=error=>({ok:false,error});
 if(points.length>=5000)return err('Cursor point limit reached. Remove a point first.');
 if(!num(percent)||percent<.1||percent>100)return err('Set spacing between 0.1% and 100% of page width.');
 if(!alignment)return err('Set new alignment, then click the first point of the staff row.');
 const row=points.filter(p=>sameRow(p,alignment));
 const last=row.reduce((right,p)=>!right||p.x>right.x?p:right,null);
 if(!last)return err('Set new alignment, then click the first point of the staff row.');
 const x=Number((last.x+percent/100).toFixed(12));
 if(x>1||x<=last.x)return err('End of staff row. Choose Set line guide or Set new alignment for the next row.');
 return planCursorPoint(points,{page:last.page,x,y:alignment.y},alignment);
}
export function setCursorDraftTime(points,index,time,duration){
 if(!Number.isInteger(index)||index<0||index>=points.length)return {ok:false,error:'Select a cursor point first.'};
 if(!num(time)||time<0||time>duration)return {ok:false,error:'Time must be inside the audio duration.'};
 const prev=points.slice(0,index).reverse().find(p=>num(p.time)),next=points.slice(index+1).find(p=>num(p.time));
 if(prev&&time-prev.time<MIN_GAP-1e-8)return {ok:false,error:'Time must be at least 0.05s after the previous timed point. Seek forward or re-record earlier points.'};
 if(next&&next.time-time<MIN_GAP-1e-8)return {ok:false,error:'Time must be at least 0.05s before the next timed point. Seek back or re-record later points.'};
 return {ok:true,points:points.map((p,i)=>i===index?{...p,time}:p)};
}
export function moveCursorDraftPoint(points,index,to){
 if(index<0||index>=points.length||to<0||to>=points.length||index===to)return points;
 const copy=[...points];const [point]=copy.splice(index,1);copy.splice(to,0,{...point,time:null});return copy;
}
export function validateCursorDraft(points,duration,pageCount){
 let last=-Infinity;
 for(let i=0;i<points.length;i++){
  const p=points[i];
  if(!num(p.time))return {ok:false,error:'Point '+(i+1)+' still needs a timestamp.'};
  if(p.time<0||p.time>duration||p.time<=last)return {ok:false,error:'Point '+(i+1)+' has an invalid or out-of-order timestamp.'};
  if(!Number.isInteger(p.page)||p.page<1||p.page>pageCount||!num(p.x)||!num(p.y)||p.x<0||p.x>1||p.y<0||p.y>1)return {ok:false,error:'Point '+(i+1)+' has an invalid PDF position.'};
  last=p.time;
 }
 return {ok:true,points:createCursorDraft(points)};
}

// Copy only visual layout and note/rest duration; never copy playback timestamps
// or tempo-change events. Fit relative spacing to two new destination anchors.
export function copyCursorLine(points,index,tolerance=.008){
 const source=points[index];if(!source)return {ok:false,error:'Select a beat on the line to copy.'};
 const row=points.filter(p=>p.page===source.page&&Math.abs(p.y-source.y)<=tolerance).sort((a,b)=>a.x-b.x);
 if(!row.length)return {ok:false,error:'No points on this line.'};
 const left=row[0].x,width=row.at(-1).x-left;
 if(row.length>1&&width<1e-8)return {ok:false,error:'This line has overlapping beats.'};
 const beats=row.map(p=>({fraction:width?(p.x-left)/width:0,rhythmBeats:p.rhythmBeats??null,rhythmRest:!!p.rhythmRest,...(p.rhythmNotationKind?{rhythmNotationKind:p.rhythmNotationKind}:{})}));
 if(beats.some((p,i)=>i>0&&p.fraction<=beats[i-1].fraction))return {ok:false,error:'This line has overlapping beats.'};
 return {ok:true,beats,source:{page:source.page,y:source.y}};
}
// Structural editing follows the original point identities, not current
// coordinates, timestamps or numbering. New points have no old index.
export function cursorIdentityMap(previous,next){
 const byIdentity=new Map(next.map((point,index)=>[point,index]));
 return previous.map(point=>byIdentity.get(point)??-1);
}
export function cursorReorderMap(count,from,to){
 if(!Number.isInteger(from)||!Number.isInteger(to)||from<0||to<0||from>=count||to>=count)return null;
 const order=Array.from({length:count},(_,i)=>i);order.splice(to,0,order.splice(from,1)[0]);
 const mapped=[];order.forEach((old,index)=>mapped[old]=index);return mapped;
}
const REPEAT_ANCHORS=['first','last','firstEnding','secondEnding'],CODA_ANCHORS=['segno','toCoda','ds','coda'];
export function cursorAnchorReferences(cfg,index){
 const repeats=(cfg?.repeats||[]).flatMap((r,number)=>REPEAT_ANCHORS.some(k=>r[k]===index)?[{number,range:r}]:[]);
 return {repeats,coda:!!cfg?.coda&&CODA_ANCHORS.some(k=>cfg.coda[k]===index)};
}
function validRepeatRanges(count,repeats){
 let last=-1,playback=count;
 for(const r of repeats){
  if(!Number.isInteger(r.first)||!Number.isInteger(r.last)||!Number.isInteger(r.plays)||r.first<0||r.first<=last||r.last<r.first||r.last>=count||r.plays<2||r.plays>16)return false;
  const alt=r.firstEnding!=null||r.secondEnding!=null;
  if(alt){
   if(!Number.isInteger(r.firstEnding)||!Number.isInteger(r.secondEnding)||r.firstEnding<=r.first||r.secondEnding<=r.firstEnding||r.secondEnding!==r.last||r.plays!==2)return false;
   playback+=r.firstEnding-r.first;
  }else playback+=(r.last-r.first+1)*(r.plays-1);
  last=r.last;
 }
 return count<=5000&&repeats.length<=100&&playback<=5000;
}
export function remapCursorStructure(cfg,indexMap,nextCount,{removeRepeats=[],removeCoda=false}={}){
 const invalid=error=>({ok:false,error});
 if(!Array.isArray(indexMap)||!Number.isInteger(nextCount)||nextCount<0||nextCount>5000)return invalid('Invalid point numbering change.');
 const mapped=index=>Number.isInteger(index)&&Number.isInteger(indexMap[index])&&indexMap[index]>=0&&indexMap[index]<nextCount?indexMap[index]:-1;
 const remap=(obj,fields)=>{
  const copy={...obj};
  for(const key of fields){if(obj[key]==null)continue;const target=mapped(obj[key]);if(target<0)return null;copy[key]=target;}
  return copy;
 };
 const repeats=[];
 for(const [i,r] of (cfg?.repeats||[]).entries()){
  if(removeRepeats.includes(i))continue;
  const changed=remap(r,REPEAT_ANCHORS);if(!changed)return invalid('This point anchors a repeat. Choose a replacement or remove that repeat explicitly before deleting it.');
  repeats.push(changed);
 }
 repeats.sort((a,b)=>a.first-b.first);
 if(!validRepeatRanges(nextCount,repeats))return invalid('That edit would invalidate a repeat or alternate ending, or exceed 5,000 playback points. Try a different position.');
 let coda=cfg?.coda??null;
 if(coda){
  if(removeCoda)coda=null;
  else{
   coda=remap(coda,CODA_ANCHORS);
   if(!coda)return invalid('This point anchors D.S. al Coda. Remove that jump explicitly or choose a replacement before deleting it.');
   const {segno,toCoda,ds,coda:end}=coda;
   if(![segno,toCoda,ds,end].every(k=>Number.isInteger(k)&&k>=0&&k<nextCount)||!(segno<=toCoda&&toCoda<ds&&ds<end))return invalid('That edit would invalidate D.S. al Coda. Keep the jump anchors in their score order.');
  }
 }
 return {ok:true,repeats,coda};
}
export function pasteCursorLine(points,clipboard,start,end,repeats=[],minWidth=.005){
 const fail=error=>({ok:false,error});
 const guide=makeCursorGuide(start,end,minWidth);
 if(!guide)return fail('Click a different end position on the same page.');
 if(!clipboard?.beats?.length)return fail('Copy a line first.');
 if(points.length+clipboard.beats.length>5000)return fail('The guide cannot exceed 5,000 points.');
 if(points.some(p=>p.page===guide.page&&Math.abs(p.y-guide.y)<=.008))return fail('This destination line already has points. Select an empty line; no points were changed.');
 const added=clipboard.beats.map(b=>({time:null,page:guide.page,x:Number((guide.start+b.fraction*(guide.end-guide.start)).toFixed(12)),y:guide.y,rhythmBeats:b.rhythmBeats,rhythmRest:b.rhythmRest,...(b.rhythmNotationKind?{rhythmNotationKind:b.rhythmNotationKind}:{}),rhythmTempo:null}));
 const at=points.findIndex(p=>comparePosition(p,added[0])>0),index=at<0?points.length:at;
 const next=[...points.slice(0,index),...added,...points.slice(index)];
 const shifted=remapCursorStructure({repeats},cursorIdentityMap(points,next),next.length);if(!shifted.ok)return shifted;
 return {ok:true,points:next,index,guide:{...guide,explicit:true},repeats:shifted.repeats,count:added.length};
}

// Group geometry edits preserve the array order, timestamps, notation, page and
// staff-line alignment. A group may translate horizontally across multiple
// rows; it cannot cross an unselected beat or leave a page.
const GROUP_GAP=.0001;
function groupIndexes(points,indexes){
 return [...new Set(indexes)].filter(i=>Number.isInteger(i)&&points[i]).sort((a,b)=>a-b);
}
function groupRows(points,indexes){
 const selected=new Set(indexes),rows=new Map();
 // Cluster by a row anchor, not exact floating-point Y. Do not chain
 // neighboring clusters into progressively more distant rows.
 const ordered=points.map((p,i)=>({i,p})).sort((a,b)=>a.p.page-b.p.page||a.p.y-b.p.y);
 let anchor=null,group=null;
 for(const item of ordered){if(!anchor||!sameRow(anchor,item.p)){anchor=item.p;group=[];rows.set(item.i,group)}group.push(item)}
 return [...rows.values()].filter(row=>row.some(({i})=>selected.has(i))).map(row=>row.sort((a,b)=>a.p.x-b.p.x||a.i-b.i));
}
export function moveCursorGroup(points,indexes,delta,boundsFor=()=>({start:0,end:1})){
 const ids=groupIndexes(points,indexes),selected=new Set(ids);
 if(ids.length<2||!num(delta))return {ok:false,error:'Select at least two balls to move.'};
 let lo=-Infinity,hi=Infinity;
 for(const i of ids){const b=boundsFor(points[i]);lo=Math.max(lo,b.start-points[i].x);hi=Math.min(hi,b.end-points[i].x)}
 for(const row of groupRows(points,ids))for(let i=1;i<row.length;i++){
  const a=row[i-1],b=row[i],gap=b.p.x-a.p.x;
  if(selected.has(a.i)===selected.has(b.i))continue;
  if(selected.has(a.i))hi=Math.min(hi,Math.max(0,gap-GROUP_GAP));else lo=Math.max(lo,Math.min(0,GROUP_GAP-gap));
 }
 if(lo>hi)return {ok:false,error:'The selected balls cannot fit on the PDF page.'};
 const applied=Math.min(hi,Math.max(lo,delta));
 return {ok:true,delta:applied,points:points.map((p,i)=>selected.has(i)?{...p,x:Number((p.x+applied).toFixed(12))}:p)};
}
export function spaceCursorGroup(points,indexes,percent,boundsFor=()=>({start:0,end:1}),anchorX=null){
 const ids=groupIndexes(points,indexes);
 if(ids.length<2)return {ok:false,error:'Select at least two balls.'};
 if(!num(percent)||percent<.1||percent>100)return {ok:false,error:'Enter spacing from 0.1% to 100% of the PDF width.'};
 const first=points[ids[0]];
 if(ids.some(i=>!sameRow(points[i],first)))return {ok:false,error:'Select balls on the same line to adjust their spacing.'};
 const sorted=ids.sort((a,b)=>points[a].x-points[b].x),left=anchorX??points[sorted[0]].x;
 const positions=new Map(sorted.map((id,i)=>[id,Number((left+i*percent/100).toFixed(12))]));
 if(sorted.some(id=>{const b=boundsFor(points[id]),x=positions.get(id);return x<b.start-1e-10||x>b.end+1e-10}))return {ok:false,error:'The selected balls would extend beyond the PDF page.'};
 const row=groupRows(points,ids)[0];
 for(let i=1;i<row.length;i++){
  const a=row[i-1],b=row[i];
  if(!positions.has(a.i)&&!positions.has(b.i))continue;
  if((positions.get(b.i)??b.p.x)-(positions.get(a.i)??a.p.x)<GROUP_GAP-1e-10)
   return {ok:false,error:'This spacing would overlap or cross another ball. Choose smaller spacing or select more of the line.'};
 }
 return {ok:true,points:points.map((p,i)=>positions.has(i)?{...p,x:positions.get(i)}:p)};
}

// Convert two visually chosen consecutive positions to evenly spaced anchors.
// Keep the editor's selected row Y and physical page extent; soft guidelines
// intentionally impose no limits on the positions.
export function visualSpacingAnchors(first,second,count){
 if(!Number.isInteger(count)||count<1||count>5000)return {ok:false,error:'Choose a whole number of balls from 1 to 5,000.'};
 if(!first||!num(first.x)||first.x<0||first.x>1||!num(first.y)||first.y<0||first.y>1)return {ok:false,error:'Select a first position on the PDF.'};
 const gap=count===1?0:second&&first.page===second.page?Number((second.x-first.x).toFixed(12)):NaN;
 if(!num(gap)||count>1&&gap<.001)return {ok:false,error:'Select the second position to the right on the same page.'};
 const last=Number((first.x+gap*(count-1)).toFixed(12));
 if(last>1+1e-10)return {ok:false,error:'This spacing would extend beyond the PDF page. Choose a closer second position.'};
 return {ok:true,gap,last:Math.min(1,last),points:Array.from({length:count},(_,i)=>({page:first.page,y:first.y,x:Number((first.x+gap*i).toFixed(12))}))};
}
export function visualSpaceCursorGroup(points,indexes,first,second){
 const ids=groupIndexes(points,indexes);
 if(ids.length<2)return {ok:false,error:'Select at least two balls first.'};
 if(ids.some(i=>!sameRow(points[i],points[ids[0]]))||first?.page!==points[ids[0]].page)return {ok:false,error:'Choose spacing on the same page as the selected row.'};
 const anchors=visualSpacingAnchors({...first,y:points[ids[0]].y},second,ids.length);
 if(!anchors.ok)return anchors;
 const result=spaceCursorGroup(points,ids,anchors.gap*100,()=>({start:0,end:1}),first.x);
 return result.ok?{...result,preview:anchors.points,gap:anchors.gap}:result;
}
// Unrestricted adjustment within the actual PDF. Dragging is a geometry-only
// operation: it never silently reorders points or erases recorded timings.
export function moveCursorGeometryOnly(points,index,geometry,keepHorizontal=false){
 const original=points[index];
 if(!original||!num(geometry.x)||!num(geometry.y))return {ok:false,error:'Choose a valid ball position.'};
 const page=geometry.page??original.page;if(!Number.isInteger(page)||page<1)return {ok:false,error:'Choose a valid score page.'};
 const point={...original,page,x:Math.max(0,Math.min(1,geometry.x)),y:keepHorizontal?original.y:Math.max(0,Math.min(1,geometry.y))};
 if(points.some((p,i)=>i!==index&&sameRow(p,point)&&Math.abs(p.x-point.x)<GROUP_GAP))return {ok:false,error:'A point already exists there.'};
 // On the same row, keep relative left-to-right sequence to avoid swapping
 // the visual order of timed notes. Vertical corrections remain flexible.
 if(points.some((p,i)=>{
  if(i===index||!sameRow(p,point))return false;
  // Preserve score order. Permit moving an already-inverted ball back
  // towards its correct position, but do not create a new inversion.
  const inverted=i<index?p.x>point.x:p.x<point.x;
  const wasInverted=sameRow(p,original)&&(i<index?p.x>original.x:p.x<original.x);
  return inverted&&!wasInverted;
 }))return {ok:false,error:'This move would cross another numbered ball on this row.'};
 return {ok:true,index,points:points.map((p,i)=>i===index?point:p)};
}

// Each ball is associated by geometry with its own nearby explicit staff guide.
// Old mappings and deliberately free-positioned points with no associated guide
// remain locked to their existing height; they are not pulled to another row.
export function cursorDragGuideY(point,guides=[]){
 const guide=guides.filter(g=>g.explicit&&g.page===point.page&&num(g.y)&&g.y>=0&&g.y<=1&&Math.abs(g.y-point.y)<=.008)
  .sort((a,b)=>Math.abs(a.y-point.y)-Math.abs(b.y-point.y))[0];
 return guide?.y??point.y;
}
// Groups can contain up to 5,000 beats, so check only adjacent points in
// sorted rows rather than a quadratic pair scan on every pointer movement.
function groupIntroducesInversion(before,after,ids){
 const selected=new Set(ids);
 return groupRows(after,ids).some(row=>row.some((b,i)=>{
  if(!i)return false;const a=row[i-1];
  if(a.i<b.i||(!selected.has(a.i)&&!selected.has(b.i)))return false;
  return !sameRow(before[a.i],before[b.i])||before[a.i].x>before[b.i].x;
 }));
}
function dragGroupOverlap(points,ids,onlyUnselected=false){
 const selected=new Set(ids);
 return groupRows(points,ids).some(row=>row.some((b,i)=>{
  if(!i)return false;const a=row[i-1],aSelected=selected.has(a.i),bSelected=selected.has(b.i);
  return (onlyUnselected?aSelected!==bSelected:aSelected||bSelected)&&b.p.x-a.p.x<GROUP_GAP-1e-10;
 }));
}
// Lock a selection's balls to their respective staff lines, or allow an
// Alt-held group to translate in both axes as one unit. Page-edge clamping
// preserves relative spacing; no geometry movement changes timestamps/order.
export function dragCursorGroup(points,indexes,deltaX,deltaY,guides=[],free=false){
 const ids=groupIndexes(points,indexes),selected=new Set(ids);
 if(ids.length<2||!num(deltaX)||!num(deltaY))return {ok:false,error:'Select at least two balls to move.'};
 if(!free){
  const aligned=points.map((p,i)=>selected.has(i)?{...p,y:cursorDragGuideY(p,guides)}:p);
  const result=moveCursorGroup(aligned,ids,deltaX);
  if(!result.ok)return result;
  const overlap=dragGroupOverlap(result.points,ids)||groupIntroducesInversion(points,result.points,ids);
  return overlap?{ok:false,error:'This move would overlap another ball.'}:{...result,deltaY:0};
 }
 let lowX=-Infinity,highX=Infinity,lowY=-Infinity,highY=Infinity;
 for(const i of ids){const p=points[i];lowX=Math.max(lowX,-p.x);highX=Math.min(highX,1-p.x);lowY=Math.max(lowY,-p.y);highY=Math.min(highY,1-p.y)}
 const dx=Math.min(highX,Math.max(lowX,deltaX)),dy=Math.min(highY,Math.max(lowY,deltaY));
 // With no actual vertical movement, preserve the existing same-line
 // neighbor/crossing guard used by ordinary horizontal group dragging.
 if(Math.abs(dy)<1e-10){const r=moveCursorGroup(points,ids,dx);return r.ok?{...r,deltaY:0}:r}
 const moved=points.map((p,i)=>selected.has(i)?{...p,x:Number((p.x+dx).toFixed(12)),y:Number((p.y+dy).toFixed(12))}:p);
 if(dragGroupOverlap(moved,ids,true)||groupIntroducesInversion(points,moved,ids))return {ok:false,error:'This move would overlap or cross another numbered ball.'};
 return {ok:true,delta:dx,deltaY:dy,points:moved};
}
export function dragCursorPoint(points,index,geometry,guides=[],free=false){
 const original=points[index];if(!original)return {ok:false,error:'Select a point first.'};
 if(free)return moveCursorGeometryOnly(points,index,geometry);
 const y=cursorDragGuideY(original,guides);
 const aligned=y===original.y?points:points.map((p,i)=>i===index?{...p,y}:p);
 return moveCursorGeometryOnly(aligned,index,{...geometry,y},true);
}

// Repair a previously scrambled row only on an explicit request. Keep the
// numbered sequence and its rhythm/time data; reassign existing positions in
// left-to-right order. Refuse repeated visits or ambiguous noncontiguous rows.
export function restoreCursorRowOrder(points,index){
 const source=points[index];if(!source)return {ok:false,error:'Select a ball on the row first.'};
 const ids=points.flatMap((p,i)=>sameRow(source,p)?[i]:[]);
 if(ids.length<2)return {ok:false,error:'Select a row with at least two balls.'};
 if(ids.at(-1)-ids[0]+1!==ids.length)return {ok:false,error:'This row has separate playback visits. Repair the original unique guide instead.'};
 const ordered=ids.map(i=>points[i]).sort((a,b)=>a.x-b.x);
 if(ordered.some((p,i)=>i&&p.x-ordered[i-1].x<GROUP_GAP))return {ok:false,error:'This row has overlapping or repeated positions. Resolve those first.'};
 const moved=ids.filter((id,i)=>Math.abs(points[id].x-ordered[i].x)>1e-10||Math.abs(points[id].y-ordered[i].y)>1e-10).length;
 if(!moved)return {ok:false,error:'This row is already in numerical order.'};
 const positions=new Map(ids.map((id,i)=>[id,ordered[i]]));
 return {ok:true,count:moved,points:points.map((p,i)=>positions.has(i)?{...p,x:positions.get(i).x,y:positions.get(i).y}:p)};
}
