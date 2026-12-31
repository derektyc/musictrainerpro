// Pure draft editor helpers. Draft points are not persisted until every timestamp is valid.
const MIN_GAP=.05;
const num=v=>typeof v==='number'&&Number.isFinite(v);
export function createCursorDraft(points=[]){return points.map(({time,page,x,y})=>({time,page,x,y}))}
export function pendingCursorIndex(points){return points.findIndex(p=>p.time===null)}
export function cursorDraftProgress(points){const timed=points.filter(p=>num(p.time)).length;return {timed,total:points.length,pending:points.length-timed}}
export function planCursorPoint(points,geometry,alignment=null){
 const page=geometry.page,y=alignment?.page===page?alignment.y:geometry.y;
 const point={time:null,page,x:geometry.x,y};return {points:[...points,point],alignment:{page,y}};
}
// Repeat-placement advances horizontally in normalized PDF-page coordinates.
// Never wrap to another row or clip a point against the right edge.
export function planSpacedCursorPoint(points,alignment,percent){
 const last=points.at(-1),err=error=>({ok:false,error});
 if(points.length>=5000)return err('Cursor point limit reached. Remove a point first.');
 if(!num(percent)||percent<.1||percent>100)return err('Set spacing between 0.1% and 100% of page width.');
 if(!alignment||!last||last.page!==alignment.page||Math.abs(last.y-alignment.y)>1e-8)return err('Set new alignment, then click the first point of the staff row.');
 const x=Number((last.x+percent/100).toFixed(12));
 if(x>1||x<=last.x)return err('End of staff row. Choose Set new alignment and click the first point of the next row.');
 if(points.some(p=>p.page===last.page&&Math.abs(p.y-alignment.y)<1e-8&&Math.abs(p.x-x)<1e-8))return err('That position already has a point. Adjust spacing or set a new alignment.');
 return {ok:true,...planCursorPoint(points,{page:last.page,x,y:alignment.y},alignment)};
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
