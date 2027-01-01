import assert from 'node:assert/strict';
import {calculateRhythmTimes,rhythmPlan,restoreRhythmPlan,shiftRhythmPlan,repeatOrder,repeatedCursorAt} from './beta-cursor-rhythm.mjs';

const base=[{page:1,x:.3,y:.4,rhythmBeats:1},{page:1,x:.5,y:.4,rhythmBeats:.5,rhythmTempo:60},{page:2,x:.1,y:.2,rhythmBeats:1.5},{page:2,x:.5,y:.2,rhythmBeats:1,rhythmTempo:120}];
const cfg={bpm:120,start:1,defaultBeats:1,repeats:[{first:1,last:2,plays:3}]};
const result=calculateRhythmTimes(base,{...cfg,duration:30});assert(result.ok);assert.deepEqual(result.playbackPoints.map(p=>p.time),[1,1.5,2,3.5,4,5.5,6,7.5]);assert.equal(result.points.length,4);assert.equal(result.points[3].time,7.5);
const plan=rhythmPlan(result.points,cfg);assert(plan);assert.deepEqual(plan.repeats,cfg.repeats);
const restored=restoreRhythmPlan(plan,result.playbackPoints);assert(restored);assert.equal(restored.draft.length,4);assert.deepEqual(restored.cfg.repeats,cfg.repeats);
assert(shiftRhythmPlan(plan,result.playbackPoints.map(p=>({...p,time:p.time+2})),2));
const altered=result.playbackPoints.map(p=>({...p}));altered[3].x=.9;assert.equal(restoreRhythmPlan(plan,altered),null);
assert.equal(repeatedCursorAt(result.playbackPoints,3.5).page,1);assert.equal(repeatedCursorAt(result.playbackPoints,4).page,2);assert.equal(repeatedCursorAt(result.playbackPoints,7.5),null);
assert.equal(repeatOrder(4,[{first:0,last:2,plays:2},{first:2,last:3,plays:2}]),null);assert(!calculateRhythmTimes(base,{...cfg,duration:4}).ok);
console.log('PASS: multi-page repeats, mixed durations and tempo replay, base restore, offset reuse, repeated scroll points and bounds');
