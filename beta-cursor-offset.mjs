import {shiftCursorPoints} from './beta-cursor.mjs?v=20261231-23';
// Use one absolute delta from the saved baseline, never cumulative rounding.
export function alignCursorStart(points,requestedStart,duration){
 if(!Array.isArray(points)||!points.length||!Number.isFinite(requestedStart)||!Number.isFinite(duration)||duration<=0)return null;
 const first=points[0].time,last=points.at(-1).time;
 if(!Number.isFinite(first)||!Number.isFinite(last)||first<0||last>duration||last<first)return null;
 const maxStart=Math.max(0,duration-(last-first));
 const start=Math.max(0,Math.min(maxStart,requestedStart));
 const delta=start-first;
 // Tolerate machine epsilon only at the exact audio boundary.
 const shifted=shiftCursorPoints(points,delta,duration+1e-8);
 if(!shifted.ok)return null;
 return {points:shifted.points.map(p=>({...p,time:Math.max(0,Math.min(duration,p.time))})),offset:delta,start};
}
