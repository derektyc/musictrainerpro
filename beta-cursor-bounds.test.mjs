import assert from 'node:assert/strict';
import {boundaryPair,normaliseBounds,effectiveBounds,lineOverride,changeBounds,insideBounds,clampToBounds,boundsConflict} from './beta-cursor-bounds.mjs';
import {moveCursorGroup,spaceCursorGroup} from './beta-cursor-plan.mjs';
const points=[{page:1,y:.2,x:.2,time:1},{page:1,y:.2,x:.4,time:2},{page:1,y:.6,x:.05,time:3},{page:1,y:.6,x:.65,time:4},{page:2,y:.25,x:.8,time:5}];
const unchanged=structuredClone(points);
assert.deepEqual(boundaryPair(.85,.15),{start:.15,end:.85});
assert.equal(boundaryPair(.2,.201),null);assert.equal(boundaryPair(NaN,.9),null);
let cfg=normaliseBounds(null);
assert(changeBounds(cfg,'global',null,{start:.15,end:.85},points).ok); // outside existing point retained
cfg=changeBounds(cfg,'line',{page:1,y:.6},{start:.03,end:.7},points).bounds;
cfg=changeBounds(cfg,'global',null,{start:.15,end:.85},points).bounds;
assert.deepEqual(effectiveBounds(cfg,{page:1,y:.6}),{start:.03,end:.7});
assert.deepEqual(effectiveBounds(cfg,{page:2,y:.6}),{start:.15,end:.85});
assert(lineOverride(cfg,{page:1,y:.607}));
assert.equal(boundsConflict(cfg,points),-1);
assert(!insideBounds(cfg,{page:1,y:.2,x:.9}));
assert(insideBounds(cfg,{page:1,y:.6,x:.05}));
assert.equal(clampToBounds(cfg,{page:1,y:.2,x:.98}).x,.85);
assert(changeBounds(cfg,'clear-line',{page:1,y:.6},null,points).ok); // old notes not moved/deleted
const bound=p=>effectiveBounds(cfg,p);
const moved=moveCursorGroup(points,[0,1],5,bound);assert(moved.ok);assert.equal(moved.points[1].x,.85);assert.equal(moved.points[0].x,.65);
const cross=moveCursorGroup(points,[0,1,2,3],-5,bound);assert(cross.ok);assert.equal(cross.points[2].x,.03);assert(cross.points.every(p=>insideBounds(cfg,p)));
assert(!spaceCursorGroup(points,[0,1],80,bound).ok);
assert(spaceCursorGroup(points,[0,1],50,bound).ok);
assert.deepEqual(points,unchanged);
assert.deepEqual(normaliseBounds(JSON.parse(JSON.stringify(cfg))),cfg);
assert.equal(normaliseBounds({global:{start:2,end:3},rows:[{page:-1,y:.2,start:.1,end:.9}]}).rows.length,0);
console.log('PASS: normalized global soft guidelines, per-line overrides, persistence round-trip, safe updates outside existing points and unchanged timing.');
