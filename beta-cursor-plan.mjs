// Pure draft editor helpers. Draft points are not persisted until every timestamp is valid.
const MIN_GAP=.05;
const num=v=>typeof v==='number'&&Number.isFinite(v);
export function createCursorDraft(points=[]){return points.map(({time,page,x,y})=>({time,page,x,y}))}
export function pendingCursorIndex(points){return points.findIndex(p=>p.time===null)}
export function cursorDraftProgress(points){const timed=points.filter(p=>num(p.time)).length;return {timed,total:points.length,pending:points.length-timed}}
// Insert without sorting (or changing timestamps of) existing points.
const sameRow=(a,b)=>a.page===b.page&&Math.abs(a.y-b.y)<1e-8;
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
 return guides.filter(g=>g.page===geometry.page&&geometry.x>=g.start-1e-8&&geometry.x<=g.end+1e-8&&Math.abs(g.y-geometry.y)<=tolerance)
  .sort((a,b)=>Math.abs(a.y-geometry.y)-Math.abs(b.y-geometry.y))[0]||null;
}
export function makeCursorGuide(start,end){
 if(!start||start.page!==end.page||Math.abs(start.x-end.x)<.005)return null;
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
 const row=points.filter(p=>sameRow(p,alignment)&&p.x>=(alignment.start??0)&&p.x<=(alignment.end??1));
 const last=row.reduce((right,p)=>!right||p.x>right.x?p:right,null);
 if(!last)return err('Set new alignment, then click the first point of the staff row.');
 const x=Number((last.x+percent/100).toFixed(12));
 if(x>(alignment.end??1)||x<=last.x)return err('End of staff row. Choose Set line guide or Set new alignment for the next row.');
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
 const beats=row.map(p=>({fraction:width?(p.x-left)/width:0,rhythmBeats:p.rhythmBeats??null,rhythmRest:!!p.rhythmRest}));
 if(beats.some((p,i)=>i>0&&p.fraction<=beats[i-1].fraction))return {ok:false,error:'This line has overlapping beats.'};
 return {ok:true,beats,source:{page:source.page,y:source.y}};
}
export function pasteCursorLine(points,clipboard,start,end,repeats=[]){
 const fail=error=>({ok:false,error});
 const guide=makeCursorGuide(start,end);
 if(!guide)return fail('Click a different end position on the same page.');
 if(!clipboard?.beats?.length)return fail('Copy a line first.');
 if(points.length+clipboard.beats.length>5000)return fail('The guide cannot exceed 5,000 points.');
 if(points.some(p=>p.page===guide.page&&Math.abs(p.y-guide.y)<=.008))return fail('This destination line already has points. Select an empty line; no points were changed.');
 const added=clipboard.beats.map(b=>({time:null,page:guide.page,x:Number((guide.start+b.fraction*(guide.end-guide.start)).toFixed(12)),y:guide.y,rhythmBeats:b.rhythmBeats,rhythmRest:b.rhythmRest,rhythmTempo:null}));
 const at=points.findIndex(p=>comparePosition(p,added[0])>0),index=at<0?points.length:at;
 if(repeats.some(r=>index>r.first&&index<=r.last))return fail('That line is inside a repeat range. Remove the repeat first, then paste the line.');
 const shifted=repeats.map(r=>index<=r.first?{...r,first:r.first+added.length,last:r.last+added.length}:{...r});
 return {ok:true,points:[...points.slice(0,index),...added,...points.slice(index)],index,guide:{...guide,explicit:true},repeats:shifted,count:added.length};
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
 points.forEach((p,i)=>{const key=p.page+':'+p.y.toFixed(8);if(!rows.has(key))rows.set(key,[]);rows.get(key).push({i,p})});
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
 if(lo>hi)return {ok:false,error:'The selected balls cannot fit within their line boundaries.'};
 const applied=Math.min(hi,Math.max(lo,delta));
 return {ok:true,delta:applied,points:points.map((p,i)=>selected.has(i)?{...p,x:Number((p.x+applied).toFixed(12))}:p)};
}
export function spaceCursorGroup(points,indexes,percent,boundsFor=()=>({start:0,end:1})){
 const ids=groupIndexes(points,indexes);
 if(ids.length<2)return {ok:false,error:'Select at least two balls.'};
 if(!num(percent)||percent<.1||percent>100)return {ok:false,error:'Enter spacing from 0.1% to 100% of the PDF width.'};
 const first=points[ids[0]];
 if(ids.some(i=>!sameRow(points[i],first)))return {ok:false,error:'Select balls on the same line to adjust their spacing.'};
 const sorted=ids.sort((a,b)=>points[a].x-points[b].x),left=points[sorted[0]].x;
 const positions=new Map(sorted.map((id,i)=>[id,Number((left+i*percent/100).toFixed(12))]));
 if(sorted.some(id=>{const b=boundsFor(points[id]),x=positions.get(id);return x<b.start-1e-10||x>b.end+1e-10}))return {ok:false,error:'The selected balls would extend beyond their line boundaries.'};
 const row=groupRows(points,ids)[0];
 for(let i=1;i<row.length;i++){
  const a=row[i-1],b=row[i];
  if(!positions.has(a.i)&&!positions.has(b.i))continue;
  if((positions.get(b.i)??b.p.x)-(positions.get(a.i)??a.p.x)<GROUP_GAP-1e-10)
   return {ok:false,error:'This spacing would overlap or cross another ball. Choose smaller spacing or select more of the line.'};
 }
 return {ok:true,points:points.map((p,i)=>positions.has(i)?{...p,x:positions.get(i)}:p)};
}
