import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {rhythmLineMarkers,rhythmScrollAt} from './beta-rhythm-scroll.mjs';
import {cursorPoseAt} from './beta-cursor-animation.mjs';
import {selectMarkers,clamp} from './beta-core.mjs';
import {proposeMapping,proposeCursorCopy,sourceMapping} from './beta-bulk-sync.mjs';
const points=[
 {time:2,page:1,x:.1,y:.2},{time:3,page:1,x:.5,y:.201},
 {time:4,page:1,x:.1,y:.6},{time:5,page:1,x:.5,y:.6},
 {time:6,page:2,x:.1,y:.3},{time:7,page:2,x:.6,y:.3},
 {time:8,page:1,x:.1,y:.2},{time:9,page:1,x:.5,y:.2}];
const snapshot=structuredClone(points),rows=rhythmLineMarkers(points);
assert.deepEqual(rows.map(({time,page,progress})=>[time,page,progress]),[[2,1,.2],[4,1,.6],[6,2,.3],[8,1,.2]]);
assert.equal(rows,rhythmLineMarkers(points));
assert.equal(rhythmScrollAt(rows,0).row,rows[0]); // count-in
assert.equal(rhythmScrollAt(rows,4).row,rows[1]); // exact landing
assert.equal(rhythmScrollAt(rows,8).row,rows[3]); // repeat backwards
assert.equal(rhythmScrollAt(rows,100).row,rows[3]);
assert.equal(rhythmScrollAt(rows,3.8,1,false).ratio,0); // seek/pause, no animation
for(const rate of [.5,1,1.5]){
 const time=4-.23*rate,step=rhythmScrollAt(rows,time,rate);
 assert(step.ratio>0&&step.ratio<1);assert.equal(step.next,rows[1]);
 const pose=cursorPoseAt(points,4,rate,true);
 assert.equal(pose.page,rows[1].page);assert.equal(pose.y,rows[1].progress);
}
// Exercise the actual application integration with a deterministic audio clock.
const app=readFileSync(new URL('./beta-app.mjs',import.meta.url),'utf8');
const code=app.slice(app.indexOf('function rhythmPlaybackRows()'),app.indexOf('function manualPage('));
const score={scrollTop:0,clientHeight:600,scrollHeight:2600};
let clock=0,centred=false,legacyJumps=0;const state={doc:{numPages:2},track:{},auto:true,markerEdit:false,inkGesture:false,cursorEdit:false,cursorPoints:points,markers:[{time:0,page:2,progress:.9}],cfg:{startPage:1,endPage:2},pages:new Map([[1,{div:{offsetHeight:1000}}],[2,{div:{offsetHeight:1000}}]]),activePage:1,mode:'jump',lastPos:null};
const audioEl={paused:false,seeking:false,playbackRate:1};const prefs={cursor:true};
const ctx={state,score,audioEl,prefs,rhythmLineMarkers,rhythmScrollAt,selectMarkers,clamp,canPlay:()=>true,position:()=>clock,duration:()=>10,matchMedia:()=>({matches:false}),cancelJump(){},setCentreSpace(on){centred=on},focusPage(p){state.activePage=p},pageTop:p=>300+(p-1)*1000,moveScore(target){legacyJumps++;score.scrollTop=target;}};
runInNewContext(code,ctx);
ctx.syncToTime(true);assert.equal(score.scrollTop,200);assert(centred);assert.equal(legacyJumps,0); // guide beats conflict with legacy, guide wins
clock=3.8;ctx.syncToTime();assert(score.scrollTop>200&&score.scrollTop<600);
clock=4;ctx.syncToTime();assert.equal(score.scrollTop,600);
prefs.cursor=false;clock=6;ctx.syncToTime();assert.equal(score.scrollTop,1300);assert.equal(state.activePage,2);
clock=8;ctx.syncToTime();assert.equal(score.scrollTop,200);assert.equal(state.activePage,1);
state.auto=false;clock=4;ctx.syncToTime();assert.equal(score.scrollTop,200);
state.auto=true;clock=0;ctx.syncToTime(true);assert.equal(score.scrollTop,200);
state.cursorShiftPending=true;state.cursorDraft=points.map(p=>({...p,time:p.time+1}));clock=4;ctx.syncToTime(true);assert.equal(score.scrollTop,200);clock=5;ctx.syncToTime(true);assert.equal(score.scrollTop,600);
state.cursorShiftPending=false;state.cursorPoints=[];ctx.syncToTime(true);assert.equal(score.scrollTop,1900);assert.equal(legacyJumps,1);
assert.deepEqual(points,snapshot);
assert.deepEqual(state.markers,[{time:0,page:2,progress:.9}]);
// New rhythm-only maps are first-class: no second map or backend migration needed.
const cfg={pdfId:'score123',markers:[],cursorPoints:points,startPage:1,endPage:2,startTime:0,endTime:10};
const src={id:'audio123',name:'Example Full',kind:'audio'},target={id:'audio456',name:'Example BT',kind:'audio'};
const cat={byId:new Map([[src.id,src],[target.id,target],['score123',{kind:'pdf'}]])};
assert.equal(sourceMapping(src,cat,{[src.id]:cfg}),cfg);
const copy=proposeMapping(src,target,cfg,2,12);assert.deepEqual(copy.markers,[]);assert.deepEqual(copy.cursorPoints.map(p=>p.time),points.map(p=>p.time+2));
const first=proposeCursorCopy(cfg,null,2,12);assert.deepEqual(first.markers,[]);assert.equal(first.cursorPoints.length,points.length);
const legacy={...cfg,cursorPoints:[],markers:[{time:1,page:1,progress:.4}]};assert.deepEqual(proposeCursorCopy(cfg,legacy,0,12).markers,legacy.markers);
assert.match(app,/function cursorReady\(\)\{return !!\(state.doc&&state.track&&state.pdf&&canPlay\(\)\)\}/);
console.log('PASS: single rhythm map, line-centred scrolling, exact audio-clock arrival, count-in, repeats, multi-page, hidden-ball, manual toggle, seeks, offset preview, legacy fallback and guide-only copies.');
