import assert from 'node:assert/strict';
import {calculateRhythmTimes,RHYTHM_VALUES} from './beta-cursor-rhythm.mjs';
import {validateCursorDraft} from './beta-cursor-plan.mjs';
const points=Array.from({length:8},(_,i)=>({time:null,page:1,x:.1+i*.1,y:.2}));
const run=(p=points,options={})=>calculateRhythmTimes(p,{bpm:120,start:0,duration:100,...options});
let r=run();assert(r.ok);assert.deepEqual(r.points.map(p=>p.time),[0,.5,1,1.5,2,2.5,3,3.5]);assert.equal(r.end,4);assert.equal(r.beats,8);
// Rest (fourth quarter beat) consumes the same duration; bar two begins 2s later.
r=run(points,{start:2.5});assert.equal(r.points[4].time,4.5);
const mixed=points.map((p,i)=>({...p,rhythmBeats:[1,.5,.5,1.5,.5,2,1/3,2/3][i]}));
r=run(mixed);assert.deepEqual(r.points.map(p=>p.time),[0,.5,.75,1,1.75,2,3,3.166667]);assert.equal(r.end,3.5);
r=run(points.map((p,i)=>({...p,rhythmTempo:i===4?60:null})));assert.deepEqual(r.points.map(p=>p.time),[0,.5,1,1.5,2,3,4,5]);
r=run(points,{defaultBeats:.25});assert.equal(r.points[7].time,.875);
const long=Array.from({length:3600},(_,i)=>({time:null,page:1, x:.2,y:.3,rhythmBeats:1/3}));
r=run(long,{bpm:137,duration:1000});assert(r.ok);assert(Math.abs(r.points.at(-1).time-(3599/3)*60/137)<.000001);
assert(!run(points,{bpm:0}).ok);assert(!run(points,{start:-1}).ok);assert(!run(points,{duration:2}).ok);assert(!run(points,{start:NaN}).ok);assert(!run(points.map(p=>({...p,rhythmTempo:0}))).ok);
assert(!run(points.map(p=>({...p,rhythmBeats:-1}))).ok);
assert(!run([]).ok);
const existing=points.map((p,i)=>({...p,time:i+1}));const snapshot=structuredClone(existing);r=run(existing);assert.deepEqual(existing,snapshot);assert.deepEqual(r.points.map(({page,x,y})=>({page,x,y})),existing.map(({page,x,y})=>({page,x,y})));
assert(validateCursorDraft(r.points,100,1).ok);
assert.deepEqual(validateCursorDraft(run(mixed).points,100,1).points.map(p=>Object.keys(p)),points.map(()=>['time','page','x','y']));
assert(RHYTHM_VALUES.some(([v])=>v===1/3));
console.log('PASS: quarter/rest bars, fractional durations, start offset, tempo changes, default duration, 3600-point drift, invalid bounds, preserved originals and compatible saved format.');
const {rhythmNotation,rhythmPlan,restoreRhythmPlan,shiftRhythmPlan}=await import('./beta-cursor-rhythm.mjs');
const configured={bpm:135,start:2.35,defaultBeats:1};
const map=calculateRhythmTimes(points.map((p,i)=>({...p,rhythmBeats:i===1?.5:null,rhythmRest:i===2,rhythmTempo:i===4?88:null})),{...configured,duration:100}).points;
const persisted=rhythmPlan(map,configured);
assert(persisted);assert.equal(persisted.bpm,135);assert.deepEqual(persisted.values[2],[null,1,null]);
const plain=validateCursorDraft(map,100,1).points;
const reopened=restoreRhythmPlan(JSON.parse(JSON.stringify(persisted)),plain);
assert.deepEqual(reopened.cfg,configured);assert.equal(reopened.draft[1].rhythmBeats,.5);assert.equal(reopened.draft[2].rhythmRest,true);assert.equal(reopened.draft[4].rhythmTempo,88);
const shifted=plain.map(p=>({...p,time:p.time+2}));assert.equal(shiftRhythmPlan(persisted,shifted,2).start,4.35);
assert.equal(restoreRhythmPlan(persisted,shifted),null);assert.equal(restoreRhythmPlan({...persisted,values:[]},plain),null);
for(const [b] of RHYTHM_VALUES){assert(rhythmNotation(b).svg.startsWith('<svg'));assert.notEqual(rhythmNotation(b).svg,rhythmNotation(b,true).svg)}
console.log('PASS: notation glyphs, editable tempo/rest values survive saved mapping round trip and constant offset copies.');

// A tiny mismatch over a longGuide piece is corrected by one later beat anchor.
const {fitRhythmTempo}=await import('./beta-cursor-rhythm.mjs');
const longGuide=Array.from({length:400},(_,i)=>({page:1+Math.floor(i/80),x:.1+(i%16)*.05,y:.1+Math.floor(i%80/16)*.15,rhythmBeats:i%4===0?.5:1,rhythmRest:i%7===0}));
const original={bpm:117,start:2.25,defaultBeats:1};
const expected=calculateRhythmTimes(longGuide,{...original,bpm:117.6,duration:250});
const fit=fitRhythmTempo(longGuide,original,399,expected.points[399].time,250);
assert(fit.ok);assert(Math.abs(fit.cfg.bpm-117.6)<.00001);
assert(Math.abs(fit.generated.points[399].time-expected.points[399].time)<.000002);
assert.equal(fit.generated.points[0].time,2.25);
assert.equal(fit.generated.points[390].rhythmRest,longGuide[390].rhythmRest);
assert(!fitRhythmTempo(longGuide,original,0,2.25,250).ok);
assert(!fitRhythmTempo(longGuide,original,399,2.3,250).ok);
assert(rhythmPlan(fit.generated.points,fit.cfg)); 
