// Rhythm Guide is the single playback clock for both ball and score scrolling.
// Derive a chronological line-start list without altering the saved legacy map.
const cache=new WeakMap();
export function rhythmLineMarkers(points){
 if(!Array.isArray(points)||!points.length)return [];
 if(cache.has(points))return cache.get(points);
 const rows=[];let prev=null;
 for(const p of points){
  if(!p||!Number.isFinite(p.time)||p.time<0||!Number.isInteger(p.page)||p.page<1||!Number.isFinite(p.y)||p.y<0||p.y>1)continue;
  if(!rows.length||p.page!==rows.at(-1).page||Math.abs(p.y-rows.at(-1).progress)>.008){
   rows.push({time:p.time,page:p.page,progress:p.y,previousBeat:prev?.time??p.time});
  }
  prev=p;
 }
 cache.set(points,rows);return rows;
}
export function rhythmScrollAt(rows,time,rate=1,animate=true){
 if(!rows.length)return null;
 let lo=0,hi=rows.length;while(lo<hi){const m=(lo+hi)>>>1;if(rows[m].time<=time)lo=m+1;else hi=m}
 const i=Math.max(0,lo-1),row=rows[i],next=rows[i+1];
 // Before count-in ends, centre the first row. During playback, travel
 // over the final hop (same window as the ball), arriving exactly on the
 // next line's first beat. The scroll position is seek/loop/rate deterministic.
 let ratio=0;
 if(animate&&next&&time>=row.time){
  const span=Math.min(next.time-next.previousBeat,.46*Math.max(.1,Number(rate)||1));
  if(span>0&&time>next.time-span)ratio=.5-.5*Math.cos(Math.PI*Math.min(1,(time-next.time+span)/span));
 }
 return {row,next:ratio>0?next:null,ratio};
}
