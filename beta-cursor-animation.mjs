// Hop timing uses current audio position and playback rate rather than a queued animation.
export function cursorHopDuration(points,point,position,rate=1){
 const i=points.indexOf(point);if(i<0)return 0;
 const remaining=i+1<points.length?(points[i+1].time-position)*1000/Math.max(.1,rate):Infinity;
 // Finish comfortably before the next timestamp; do not animate very short gaps.
 const ms=Math.min(145,remaining*.65);return ms>=24?ms:0;
}
export function cursorHopFrames(dx,dy,samePage){
 const small=samePage&&Math.hypot(dx,dy)<280;
 const lift=small?Math.min(15,Math.max(5,Math.abs(dx)*.12)):7;
 const move=small?{x:dx,y:dy}:{x:0,y:0};
 const transform=(x,y)=>`translate(-50%, -50%) translate(${x}px, ${y}px)`;
 return [
  {transform:transform(move.x,move.y),offset:0},
  {transform:transform(move.x*.48,move.y*.48-lift),offset:.48},
  {transform:transform(0,0),offset:1}
 ];
}
export function isSequentialHop(points,oldPoint,newPoint,position,previousPosition){
 const i=points.indexOf(newPoint);
 return i>0&&points[i-1]===oldPoint&&position>=previousPosition;
}
