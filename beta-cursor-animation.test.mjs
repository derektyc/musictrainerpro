import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {cursorPoseAt,cursorTrailAt} from './beta-cursor-animation.mjs';
const points=[{time:1,page:1,x:.2,y:.3},{time:2,page:1,x:.35,y:.3},{time:2.08,page:1,x:.5,y:.3},{time:3,page:2,x:.2,y:.1},{time:4,page:2,x:.5,y:.3}];
const resting=(p)=>({page:p.page,x:p.x,y:p.y,lift:0});
assert.equal(cursorPoseAt(points,.99),null);
assert.deepEqual(cursorPoseAt(points,1),resting(points[0]));
assert.deepEqual(cursorPoseAt(points,1.5),resting(points[0]));
const peak=cursorPoseAt(points,1.77);
assert(Math.abs(peak.x-.275)<1e-8);assert(peak.lift>20&&peak.lift<=36);
assert.deepEqual(cursorPoseAt(points,2),resting(points[1]));
assert(cursorPoseAt(points,2.04).lift>=7,'fast notes use a shallow smooth hop');
assert.deepEqual(cursorPoseAt(points,2.08),resting(points[2]));
assert.deepEqual(cursorPoseAt(points,2.9),resting(points[2]),'page break does not fly across score');
assert.deepEqual(cursorPoseAt(points,3),resting(points[3]));
assert(cursorPoseAt(points,3.9).x>points[3].x,'same-page row change animates before landing');
assert(cursorPoseAt(points,3.9).lift>0);
assert.deepEqual(cursorPoseAt(points,4),resting(points[4]));
assert.deepEqual(cursorPoseAt(points,1.77,1,false),resting(points[0]));
for(const rate of [.5,1,1.5]){
 const midpoint=cursorPoseAt(points,2-.23*rate,rate);
 assert(Math.abs(midpoint.x-.275)<1e-7);assert(midpoint.lift>20);
 assert.deepEqual(cursorPoseAt(points,2,rate),resting(points[1]));
}
const trail=cursorTrailAt(points,1.8);assert(trail.length>1&&trail.length<=18);assert(trail[0].opacity>trail.at(-1).opacity);
const longer=cursorTrailAt([{time:0,page:1,x:.1,y:.3},{time:.5,page:1,x:.3,y:.3},{time:1,page:1,x:.5,y:.3},{time:1.5,page:1,x:.7,y:.3}],1.3,1,-Infinity,120);
assert(longer.length>4,'sustained trace shows previous hops');assert(longer.some(p=>p.x<.3),'trace extends across the preceding two beats');assert(longer.at(-1).opacity<longer[0].opacity);
assert.equal(cursorTrailAt(points,1.1).length,0);assert.equal(cursorTrailAt(points,3).length,0);assert.equal(cursorTrailAt(points,1.8,1,1.8).length,0);
const source=fs.readFileSync(new URL('./beta-app.mjs',import.meta.url),'utf8');
let removed=0,reduced=false;
class E{constructor(){this.style={};this.isConnected=false;this.children=[];this.classList={toggle(){}};this.textContent=''}
 getBoundingClientRect(){return {width:1000,height:1000}}
 setAttribute(){} append(e){if(e.parent)e.parent.children=e.parent.children.filter(x=>x!==e);e.parent=this;this.children.push(e);e.isConnected=true}
 remove(){if(this.parent)this.parent.children=this.parent.children.filter(x=>x!==this);if(this.isConnected)removed++;this.isConnected=false}
}
let now=0;const page1=new E(),page2=new E(),state={doc:{},track:{},pdf:{},markers:[{}],cursorPoints:points,cursorTimedDraft:[],rate:1,pages:new Map([[1,{div:page1}],[2,{div:page2}]])},audioEl={paused:false,seeking:false,playbackRate:1},prefs={cursor:true},button=new E();
const ctx=vm.createContext({cursorPoseAt,cursorTrailAt,state,audioEl,prefs,position:()=>now,canPlay:()=>true,$:()=>button,node:(_,__,cls)=>Object.assign(new E(),{cls}),matchMedia:()=>({matches:reduced})});
const start=source.indexOf('let lineCursorElement='),end=source.indexOf('function toggleScoreCursor',start);vm.runInContext(source.slice(start,end),ctx);
const update=t=>{now=t;ctx.updateScoreCursor()};
update(.9);assert.equal(page1.children.length,0);
update(1);const dot=page1.children[0];assert(dot);
update(1.77);assert.equal(page1.children[0],dot);assert.match(dot.style.left,/27.5%/);assert.match(dot.style.transform,/translateY\(-3[0-6]/);
update(1.81);assert(page1.children.length>1,'trail line segments appended');
const segs=page1.children.slice(1);assert(segs.every(e=>e.cls==='pdf-cursor-trail-line'&&/rotate\(/.test(e.style.transform)&&parseFloat(e.style.width)>0&&parseFloat(e.style.height)<3),'only thin line segments trail the ball');assert(Number(segs[0].style.opacity)>=Number(segs.at(-1).style.opacity));
update(2);assert.match(dot.style.left,/35%/);assert.equal(dot.style.transform,'translate(-50%, -50%) translateY(0px)');
update(2.04);assert.notEqual(dot.style.transform,'translate(-50%, -50%) translateY(0px)');
update(2.08);assert.match(dot.style.left,/50%/);assert.equal(dot.style.transform,'translate(-50%, -50%) translateY(0px)');
update(3);assert.equal(page1.children.length,0);assert.equal(page2.children[0],dot);assert.equal(page2.children.length,1);
audioEl.seeking=true;ctx.resetCursorHop();update(1.77);assert.match(dot.style.left,/20%/);assert.equal(dot.style.transform,'translate(-50%, -50%) translateY(0px)');assert.equal(page1.children.length,1);
audioEl.seeking=false;reduced=true;update(1.77);assert.match(dot.style.left,/20%/);
reduced=false;audioEl.paused=true;update(1.77);assert.match(dot.style.left,/20%/);
audioEl.paused=false;state.cursorEdit=true;state.cursorPhase='timing';state.cursorTimedDraft=points;update(1.77);assert.match(dot.style.left,/20%/);
state.cursorEdit=false;state.scrubbing=true;update(1.77);assert.match(dot.style.left,/20%/);
state.scrubbing=false;audioEl.playbackRate=1.5;update(1.655);assert.match(dot.style.left,/27.5%/);
state.drawMode=true;update(1.7);assert(dot.isConnected,'Rhythm Guide remains visible with Draw active');
state.inkGesture={page:1};update(1.74);assert(dot.isConnected,'Guide remains visible during a pen stroke');
state.inkGesture=null;state.drawMode=false;
prefs.cursor=false;update(4);assert.equal(page1.children.length+page2.children.length,0);assert(removed>=1);
assert.equal(state.cursorPoints,points);
assert(source.includes("audioEl.addEventListener('seeking',resetCursorHop)"));assert(source.includes('else if(!audioEl.paused){updateScoreCursor();if(rhythmPlaybackRows().length)syncToTime(false)}'));
console.log('PASS: smooth audio-clock landing, shallow quick hops, 50/100/150% rate, row hops/page snap, fading trail and reset, seek/pause/reduced-motion/editor guards, unchanged map');

const rowReturn=[{time:10,page:1,x:.85,y:.22},{time:10.5,page:1,x:.15,y:.45}];
for(const rate of [.5,1,1.5]){
 const mid=cursorPoseAt(rowReturn,10.5-Math.min(.5,.46*rate)/2,rate);
 assert(Math.abs(mid.x-.5)<1e-8);assert(Math.abs(mid.y-.335)<1e-8);assert(mid.lift>20);
 assert.deepEqual(cursorPoseAt(rowReturn,10.5,rate),resting(rowReturn[1]));
 assert(cursorTrailAt(rowReturn,10.5-Math.min(.5,.46*rate)/2,rate).length>0);
}
