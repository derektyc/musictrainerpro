import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {cursorPoseAt} from './beta-cursor-animation.mjs';
const points=[{time:1,page:1,x:.2,y:.3},{time:2,page:1,x:.35,y:.3},{time:2.08,page:1,x:.5,y:.3},{time:3,page:2,x:.2,y:.1},{time:4,page:2,x:.5,y:.3}];
const resting=(p)=>({page:p.page,x:p.x,y:p.y,lift:0});
assert.equal(cursorPoseAt(points,.99),null);
assert.deepEqual(cursorPoseAt(points,1),resting(points[0]));
assert.deepEqual(cursorPoseAt(points,1.5),resting(points[0]));
const peak=cursorPoseAt(points,1.84);
assert(Math.abs(peak.x-.275)<1e-8);
assert(peak.lift>=40);
assert.deepEqual(cursorPoseAt(points,2),resting(points[1]));
assert(cursorPoseAt(points,2.04).lift>20,'fast notes still jump before next beat');
assert.deepEqual(cursorPoseAt(points,2.08),resting(points[2]));
assert(cursorPoseAt(points,2.9).lift>10);
assert.deepEqual(cursorPoseAt(points,3),resting(points[3]));
assert.deepEqual(cursorPoseAt(points,4),resting(points[4]));
assert.deepEqual(cursorPoseAt(points,1.84,1,false),resting(points[0]));
for(const rate of [.5,1,1.5]){
 const midpoint=cursorPoseAt(points,2-.16*rate,rate);
 assert(Math.abs(midpoint.x-.275)<1e-7);assert(midpoint.lift>=40);
 assert.deepEqual(cursorPoseAt(points,2,rate),resting(points[1]));
}
const source=fs.readFileSync(new URL('./beta-app.mjs',import.meta.url),'utf8');
let removed=0,reduced=false;
class E{constructor(){this.style={};this.isConnected=false;this.children=[];this.classList={toggle(){}};this.textContent=''}
 setAttribute(){} append(e){if(e.parent)e.parent.children=e.parent.children.filter(x=>x!==e);e.parent=this;this.children.push(e);e.isConnected=true}
 remove(){if(this.parent)this.parent.children=this.parent.children.filter(x=>x!==this);if(this.isConnected)removed++;this.isConnected=false}
}
let now=0;const page1=new E(),page2=new E(),state={doc:{},track:{},pdf:{},markers:[{}],cursorPoints:points,cursorTimedDraft:[],rate:1,pages:new Map([[1,{div:page1}],[2,{div:page2}]])},audioEl={paused:false,seeking:false,playbackRate:1},prefs={cursor:true},button=new E();
const ctx=vm.createContext({cursorPoseAt,state,audioEl,prefs,position:()=>now,canPlay:()=>true,$:()=>button,node:()=>new E(),matchMedia:()=>({matches:reduced})});
const start=source.indexOf('let lineCursorElement='),end=source.indexOf('function toggleScoreCursor',start);vm.runInContext(source.slice(start,end),ctx);
const update=t=>{now=t;ctx.updateScoreCursor()};
update(.9);assert.equal(page1.children.length,0);
update(1);const dot=page1.children[0];assert(dot);
update(1.84);assert.equal(page1.children[0],dot);assert.match(dot.style.left,/27.5%/);assert.match(dot.style.transform,/translateY\(-[4-9]\d/);
update(2);assert.match(dot.style.left,/35%/);assert.equal(dot.style.transform,'translate(-50%, -50%) translateY(0px)');
update(2.04);assert.notEqual(dot.style.transform,'translate(-50%, -50%) translateY(0px)');
update(2.08);assert.match(dot.style.left,/50%/);assert.equal(dot.style.transform,'translate(-50%, -50%) translateY(0px)');
update(3);assert.equal(page1.children.length,0);assert.equal(page2.children[0],dot);assert.equal(removed,0);
audioEl.seeking=true;ctx.resetCursorHop();update(1.84);assert.match(dot.style.left,/20%/);assert.equal(dot.style.transform,'translate(-50%, -50%) translateY(0px)');
audioEl.seeking=false;reduced=true;update(1.84);assert.match(dot.style.left,/20%/);
reduced=false;audioEl.paused=true;update(1.84);assert.match(dot.style.left,/20%/);
audioEl.paused=false;state.cursorEdit=true;state.cursorPhase='timing';state.cursorTimedDraft=points;update(1.84);assert.match(dot.style.left,/20%/);
state.cursorEdit=false;state.scrubbing=true;update(1.84);assert.match(dot.style.left,/20%/);
state.scrubbing=false;audioEl.playbackRate=1.5;update(1.76);assert.match(dot.style.left,/27.5%/);
prefs.cursor=false;update(4);assert.equal(page1.children.length+page2.children.length,0);assert.equal(removed,1);
assert.equal(state.cursorPoints,points);
assert(source.includes("audioEl.addEventListener('seeking',resetCursorHop)"));assert(source.includes('else if(!audioEl.paused)updateScoreCursor()'));
console.log('PASS: pre-beat higher arc, exact beat landing, stable pointer, quick notes, 50/100/150% speed, page transition, seeking/paused/reduced-motion/editor guards, unchanged map');
