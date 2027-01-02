import assert from 'node:assert/strict';
import {calculateRhythmTimes,rhythmPlan,restoreRhythmPlan,shiftRhythmPlan,repeatOrder,restoreAlternateRhythmPlan,fitRhythmTempo} from './beta-cursor-rhythm.mjs';
import {saveVoltaMetadata,restoreVoltaMetadata} from './beta-volta-metadata.mjs';
import {saveMeterMetadata,restoreMeterMetadata} from './beta-score-meter.mjs';
import {rhythmLineMarkers,rhythmScrollAt} from './beta-rhythm-scroll.mjs';
import {copyCursorLine,pasteCursorLine} from './beta-cursor-plan.mjs';
const base=Array.from({length:12},(_,i)=>({page:i<5?1:i<9?2:3,x:.1+(i%4)*.17,y:i<4?.2:i<5?.6:i<9?.2:.5,rhythmBeats:i===2?.5:i===3?1.5:1,rhythmRest:i===3,rhythmTempo:i===4?60:i===9?90:null,...(i===6?{rhythmMeter:'3/4'}:{})}));
const alt={first:1,firstEnding:4,secondEnding:6,last:6,plays:2},standard={first:8,last:9,plays:2};
const cfg={bpm:120,start:1,defaultBeats:1,repeats:[alt,standard],rhythmTempoUnit:1.5,rhythmMeter:'6/8'};
const expected=[0,1,2,3,4,5,1,2,3,6,7,8,9,8,9,10,11];
assert.deepEqual(repeatOrder(base.length,cfg.repeats),expected);
const generated=calculateRhythmTimes(base,{...cfg,duration:40});
assert(generated.ok);assert.equal(generated.points.length,12);
assert.deepEqual(generated.playbackPoints.map(p=>p.page),expected.map(i=>base[i].page));
assert.deepEqual(generated.playbackPoints.map(p=>p.time),[1,1.5,2,2.25,3,4,5,5.5,5.75,6.5,7,7.5,8,8.666667,9.166667,9.833333,10.5]);
// First-ending tempo change does not leak into repeat main or the second ending.
assert.equal(generated.playbackPoints[7].time-generated.playbackPoints[6].time,.5);
assert.equal(generated.playbackPoints[10].time-generated.playbackPoints[9].time,.5);
assert(!repeatOrder(base.length,[{...alt,firstEnding:1}]));
assert(!repeatOrder(base.length,[{...alt,secondEnding:4}]));
assert(!repeatOrder(base.length,[{...alt,plays:3}]));
assert(!repeatOrder(base.length,[alt,{first:5,last:7,plays:2}]));
assert(!repeatOrder(base.length,[{first:0,last:3,plays:2},alt]));
assert(!repeatOrder(4999,[{first:0,firstEnding:4997,secondEnding:4998,last:4998,plays:2}]));
assert(!calculateRhythmTimes(base,{...cfg,duration:4}).ok);
// The conventional server plan contains no unsupported fields: only the
// volta's duplicate main is expanded; regular repeats remain compressed.
const plan=rhythmPlan(generated.points,cfg);
assert(plan);assert.deepEqual(plan.repeats,[{first:11,last:12,plays:2}]);
assert.equal(plan.values.length,15);assert(plan.values.every(v=>v.length===3));
assert.equal(plan.values[6][2],120); // explicit tempo reset on repeated main
const points=generated.playbackPoints.map(({time,page,x,y})=>({time,page,x,y}));
const raw=restoreRhythmPlan(plan,points);assert(raw);assert.equal(raw.draft.length,15);
assert.deepEqual(calculateRhythmTimes(raw.draft,{...raw.cfg,duration:40}).playbackPoints.map(p=>p.time),points.map(p=>p.time));
// A plain shared mapping with duplicated geometry is not interpreted as an
// alternate ending without a deliberately saved exact-map sidecar.
const storage=new Map(),local={getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)};
assert.deepEqual(restoreVoltaMetadata(local,'account:pdf',plan,points,raw),raw);
assert(saveVoltaMetadata(local,'account:pdf',plan,points,cfg));
const unique=restoreVoltaMetadata(local,'account:pdf',plan,points,raw);
assert.equal(unique.draft.length,base.length);assert.deepEqual(unique.cfg.repeats,cfg.repeats);
assert.deepEqual(unique.draft.map(p=>p.rhythmTempo),base.map(p=>p.rhythmTempo));
assert.equal(unique.draft[3].rhythmRest,true);
assert.deepEqual(rhythmPlan(unique.draft,unique.cfg),plan);
assert(saveMeterMetadata(local,'account:pdf',plan,points,cfg,generated.points));
const restoredWithMeter=restoreMeterMetadata(local,'account:pdf',plan,points,unique);
assert.equal(restoredWithMeter.draft[6].rhythmMeter,'3/4');assert.equal(restoredWithMeter.cfg.rhythmTempoUnit,1.5);
const shiftedPoints=points.map(p=>({...p,time:p.time+2.3})),shiftedPlan=shiftRhythmPlan(plan,shiftedPoints,2.3);
const shifted=restoreVoltaMetadata(local,'account:pdf',shiftedPlan,shiftedPoints,restoreRhythmPlan(shiftedPlan,shiftedPoints));
assert.deepEqual(shifted.cfg.repeats,cfg.repeats);assert.equal(shifted.cfg.start,3.3);
assert.deepEqual(restoreVoltaMetadata(local,'other-account:pdf',plan,points,raw),raw);
assert.equal(restoreAlternateRhythmPlan(plan,points,raw,[{...alt,firstEnding:3},standard]),null);
const tampered=points.map((p,i)=>i===6?{...p,x:.99}:p);
assert.deepEqual(restoreVoltaMetadata(local,'account:pdf',plan,tampered,raw),raw);
assert.deepEqual(restoreAlternateRhythmPlan(plan,tampered,raw,cfg.repeats),null);
assert.equal(saveVoltaMetadata({setItem(){throw Error('quota')}},'x',plan,points,cfg),false);
// Scroll follows the chronological repeated rows and skips ending 1 on pass 2.
const markers=rhythmLineMarkers(points);
assert.equal(rhythmScrollAt(markers,5,1,false).row.page,1);
assert.equal(rhythmScrollAt(markers,6.5,1,false).row.page,2);
assert.equal(rhythmScrollAt(markers,6.5,1,false).row.time,6.5);
const fit=fitRhythmTempo(base,cfg,11,12,40);assert(fit.ok);assert(rhythmPlan(fit.generated.points,fit.cfg));
// Paste outside a repeat adjusts all anchors; paste inside is rejected.
const source=[{page:2,x:.1,y:.2,rhythmBeats:1},{page:2,x:.6,y:.2,rhythmBeats:.5},{page:4,x:.2,y:.7},{page:4,x:.4,y:.7},{page:4,x:.6,y:.7},{page:4,x:.8,y:.7}];
const r={first:2,firstEnding:3,secondEnding:4,last:4,plays:2},clipboard=copyCursorLine(source,0);
assert(clipboard.ok);
const paste=pasteCursorLine(source,clipboard,{page:1,x:.1,y:.2},{page:1,x:.8,y:.2},[r]);assert(paste.ok);
assert.deepEqual(paste.repeats,[{first:4,firstEnding:5,secondEnding:6,last:6,plays:2}]);
console.log('PASS: alternate playback across pages, first-ending skip, tempo reset, regular repeats, shared compatible plan, local exact-map metadata, meter and shifted backing round trip, overlap/limit validation and scrolling.');
