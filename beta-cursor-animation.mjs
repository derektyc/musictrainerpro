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
 // Same-page returns use a continuous arc too (including copied rows
 // and repeats). A cross-page jump retains the previous page until landing.
 if(gap<=0||point.page!==next.page)return resting;
 const rowReturn=Math.abs(dy)>.035||dx<-.055;
 const span=Math.min(gap,.46*r),start=next.time-span;
 if(time<=start)return resting;
 const t=clamp01((time-start)/span);
 // A smooth continuous travel phase with zero velocity at either endpoint.
 const ease=.5-.5*Math.cos(Math.PI*t);
 // Smaller hops at fast subdivisions avoid flickering/high vertical velocity.
 const height=Math.min(rowReturn?56:36,Math.max(7,((rowReturn?32:18)+Math.abs(dx)*90)*Math.min(1,span/r/.24)));
 const lift=height*4*t*(1-t);
 return {page:point.page,x:point.x+dx*ease,y:point.y+dy*ease,lift};
}
// A longer beat-scaled trace. Approximate two quarter-note beats from the
// saved tempo when available; otherwise use the neighbouring marker interval.
// Interpolate past poses against the audio clock instead of accumulating frames.
// Never draw across a seek, page change or playback discontinuity.
export function cursorTrailAt(points,time,rate=1,floor=-Infinity,bpm=null){
 const current=cursorPoseAt(points,time,rate,true);if(!current)return [];
 let lo=0,hi=points.length;
 while(lo<hi){const mid=(lo+hi)>>>1;if(points[mid].time<=time)lo=mid+1;else hi=mid}
 const point=points[lo-1],before=points[lo-2],next=points[lo],r=safeRate(rate);
 const interval=next?next.time-point.time:before?point.time-before.time:.5*r;
 const unit=Number.isFinite(bpm)&&bpm>=20&&bpm<=400?60/bpm:Math.max(.15,Math.min(1.2,interval));
 const span=Math.max(.28*r,Math.min(2.5*r,2*unit));
 const count=18,result=[];
 for(let i=1;i<=count;i++){
  const age=Math.pow(i/count,1.6),sampleTime=time-age*span;if(sampleTime<floor)break;
  const p=cursorPoseAt(points,sampleTime,rate,true);
  if(!p||p.page!==current.page)break;
  if(Math.abs(p.x-current.x)<.0001&&Math.abs(p.y-current.y)<.0001&&Math.abs(p.lift-current.lift)<.2)continue;
  if(result.some(q=>Math.abs(p.x-q.x)<.0001&&Math.abs(p.y-q.y)<.0001&&Math.abs(p.lift-q.lift)<.2))continue;
  const opacity=.42*Math.pow(1-age,1.45);
  if(opacity<.012)continue;
  result.push({...p,opacity,scale:.84-.43*age});
 }
 return result;
}
