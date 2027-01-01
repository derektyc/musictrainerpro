// Direct audio clock interpolation. Land exactly at each saved beat (no queued
// animation); keep short rhythmic hops gentle and long gaps mostly stationary.
const clamp01=n=>Math.max(0,Math.min(1,n));
const safeRate=rate=>Math.max(.1,Number(rate)||1);
export function cursorPoseAt(points,time,rate=1,animated=true){
 if(!points.length||!Number.isFinite(time)||time<points[0].time)return null;
 let lo=0,hi=points.length;
 while(lo<hi){const mid=(lo+hi)>>>1;if(points[mid].time<=time)lo=mid+1;else hi=mid}
 const point=points[lo-1],next=points[lo];
 const resting={page:point.page,x:point.x,y:point.y,lift:0};
 if(!animated||!next)return resting;
 const gap=next.time-point.time,r=safeRate(rate),dx=next.x-point.x,dy=next.y-point.y;
 // Do not draw a flight across a page break or staff-row return: move to
 // the next row exactly on its saved beat, rather than crossing unrelated music.
 if(gap<=0||point.page!==next.page||Math.abs(dy)>.065||dx<-.055)return resting;
 const span=Math.min(gap,.46*r),start=next.time-span;
 if(time<=start)return resting;
 const t=clamp01((time-start)/span);
 // A smooth continuous travel phase with zero velocity at either endpoint.
 const ease=.5-.5*Math.cos(Math.PI*t);
 // Smaller hops at fast subdivisions avoid flickering/high vertical velocity.
 const height=Math.min(36,Math.max(7,(18+Math.abs(dx)*90)*Math.min(1,span/r/.24)));
 const lift=height*4*t*(1-t);
 return {page:point.page,x:point.x+dx*ease,y:point.y+dy*ease,lift};
}
// Short, bounded, deterministic trail. Sample past audio positions, never
// bridge a row/page jump or a seek; dots disappear as the ball settles.
export function cursorTrailAt(points,time,rate=1,floor=-Infinity){
 const current=cursorPoseAt(points,time,rate,true);if(!current)return [];
 const result=[],r=safeRate(rate);
 for(let i=1;i<=4;i++){
  const sampleTime=time-i*.032*r;if(sampleTime<floor)break;
  const p=cursorPoseAt(points,sampleTime,rate,true);
  if(!p||p.page!==current.page||Math.abs(p.y-current.y)>.06||p.x>current.x+.055)break;
  if(Math.abs(p.x-current.x)<.0001&&Math.abs(p.y-current.y)<.0001&&Math.abs(p.lift-current.lift)<.2)continue;
  if(result.some(q=>Math.abs(p.x-q.x)<.0001&&Math.abs(p.y-q.y)<.0001&&Math.abs(p.lift-q.lift)<.2))continue;
  result.push({...p,opacity:[.40,.25,.13,.055][i-1],scale:[.82,.68,.55,.43][i-1]});
 }
 return result;
}
