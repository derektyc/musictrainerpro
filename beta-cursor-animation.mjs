// The audio clock is the source of truth: animate INTO the next saved point
// so its landing, not the start of a delayed animation, matches the timestamp.
const clamp01=n=>Math.max(0,Math.min(1,n));
export function cursorPoseAt(points,time,rate=1,animated=true){
 if(!points.length||!Number.isFinite(time)||time<points[0].time)return null;
 let lo=0,hi=points.length;
 while(lo<hi){const mid=(lo+hi)>>>1;if(points[mid].time<=time)lo=mid+1;else hi=mid}
 const point=points[lo-1],next=points[lo];
 const resting={page:point.page,x:point.x,y:point.y,lift:0};
 if(!animated||!next)return resting;
 const gap=next.time-point.time;
 if(gap<=0)return resting;
 // At up to 320ms of real playback time, the hop is visibly smooth.
 // At quick rhythms the hop takes 86% of the gap so each point still
 // receives a short settled beat. Rate scales the media-time window.
 const span=Math.min(gap*.86,.32*Math.max(.1,Number(rate)||1));
 const start=next.time-span;
 if(time<=start)return resting;
 const t=clamp01((time-start)/span),ease=t*t*(3-2*t);
 const samePage=point.page===next.page;
 const height=Math.min(48,Math.max(27,23+Math.abs(next.x-point.x)*160+Math.abs(next.y-point.y)*95));
 const lift=height*Math.pow(Math.sin(Math.PI*t),1.25);
 // Keep coordinates page-relative. Across a physical page boundary the
 // dot finishes its lift on the prior page before reparenting at the beat.
 return {page:point.page,x:samePage?point.x+(next.x-point.x)*ease:point.x,y:samePage?point.y+(next.y-point.y)*ease:point.y,lift};
}
