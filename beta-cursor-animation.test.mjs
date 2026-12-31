import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {cursorAt} from './beta-cursor.mjs';
import * as animation from './beta-cursor-animation.mjs';
const {cursorHopDuration,cursorHopFrames,isSequentialHop}=animation;
const points=[{time:1,page:1,x:.2,y:.3},{time:2,page:1,x:.35,y:.3},{time:2.08,page:1,x:.5,y:.3},{time:3,page:2,x:.2,y:.1},{time:4,page:2,x:.5,y:.3}];
assert.equal(cursorHopDuration(points,points[1],2,1),52.00000000000005);
assert.equal(cursorHopDuration(points,points[1],2.07,1),0);
assert.equal(cursorHopDuration(points,points[2],2.08,1),145);
assert.equal(isSequentialHop(points,points[0],points[1],2,1.91),true);
assert.equal(isSequentialHop(points,points[2],points[0],1,2.08),false);
assert.equal(cursorHopFrames(-100,0,true).at(-1).transform,'translate(-50%, -50%) translate(0px, 0px)');
const source=fs.readFileSync(new URL('./beta-app.mjs',import.meta.url),'utf8');
let animations=[],removed=0,appendCount=0,reduced=false;
class E {constructor(){this.style={};this.isConnected=false;this.children=[];this.classList={toggle(){}};this.textContent='';}
 setAttribute(){} append(e){if(e.parent)e.parent.children=e.parent.children.filter(x=>x!==e);e.parent=this;this.children.push(e);e.isConnected=true;appendCount++}
 remove(){if(this.parent)this.parent.children=this.parent.children.filter(x=>x!==this);this.isConnected=false;removed++}
 getBoundingClientRect(){const parse=x=>Number(x?.match(/([\d.]+)%/)?.[1]||0)*5;return {left:parse(this.style.left),top:parse(this.style.top)}}
 animate(frames,options){let a={frames,options,cancelled:false,cancel(){this.cancelled=true}};animations.push(a);return a}
}
let now=0;
const page1=new E(),page2=new E(),state={doc:{},track:{},pdf:{},markers:[{}],cursorPoints:points,cursorTimedDraft:[],rate:1,pages:new Map([[1,{div:page1}],[2,{div:page2}]])},audioEl={paused:false,seeking:false},prefs={cursor:true},button=new E();
const ctx=vm.createContext({...animation,state,audioEl,prefs,cursorAt,position:()=>now,canPlay:()=>true,$:()=>button,node:()=>new E(),matchMedia:()=>({matches:reduced})});
const start=source.indexOf('let lineCursorElement='),end=source.indexOf('function toggleScoreCursor',start);vm.runInContext(source.slice(start,end),ctx);
const update=t=>{now=t;ctx.updateScoreCursor()};
update(.9);assert.equal(page1.children.length,0);
update(1);const dot=page1.children[0];assert(dot);assert.equal(animations.length,0);
update(2);assert.equal(page1.children[0],dot);assert.equal(animations.length,1);assert(animations[0].options.duration<80);assert.equal(animations[0].options.fill,'none');
update(2.08);assert(animations[0].cancelled);assert.equal(animations.length,2);assert.equal(page1.children[0],dot);
update(3);assert.equal(page1.children.length,0);assert.equal(page2.children[0],dot);assert.equal(removed,0,'no explicit removal while hopping'); 
assert.equal(animations.length,3);
ctx.resetCursorHop();update(1);assert.equal(animations.length,3,'seek snaps');assert.equal(page1.children[0],dot);
reduced=true;update(2);assert.equal(animations.length,3,'reduced-motion snap');
reduced=false;audioEl.paused=true;update(2.08);assert.equal(animations.length,3,'paused snap');
audioEl.paused=false;audioEl.seeking=true;update(3);assert.equal(animations.length,3,'active seek snap');
audioEl.seeking=false;ctx.resetCursorHop();update(3);assert.equal(animations.length,3,'layout reset snaps');
update(4);assert.equal(animations.length,4);audioEl.paused=true;update(4);assert(animations.at(-1).cancelled);
prefs.cursor=false;update(4);assert.equal(page2.children.length,0);assert.equal(removed,1);
assert.equal(state.cursorPoints,points);
assert(source.includes("audioEl.addEventListener('seeking',resetCursorHop)"));assert(source.includes('else if(!audioEl.paused)updateScoreCursor()'));
console.log('PASS: real cursor handler keeps one dot, timing-bounded arc, rapid hop cancellation, page reparent, seek/pause/reduced-motion/layout snap, toggle removal, mapping unchanged');
