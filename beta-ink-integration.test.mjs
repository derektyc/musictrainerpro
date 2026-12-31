import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {createInkHistory,isInkUndoShortcut,createInkUndoHold} from './beta-ink-history.mjs';
const src=fs.readFileSync(new URL('./beta-app.mjs',import.meta.url),'utf8');
const html=fs.readFileSync(new URL('./index.html',import.meta.url),'utf8');
assert(/inkSize:1,inkStrokes:/.test(src));assert(/<option value="1" selected>2 – Small/.test(html));
assert(/id="inkUndo"[^>]+disabled/.test(html));assert(src.includes("$('inkUndo').onclick=undoInk"));
assert(src.includes('state.inkStrokes.clear();inkHistory.reset();state.inkSize=1;'));
class E{constructor(){this.parentNode=null;this.children=[];this.attrs={};this.hidden=false;this.disabled=false;this.classList={toggle:()=>{}};this.style={setProperty(){}}}
 setAttribute(k,v){this.attrs[k]=v}
 append(x){if(x.parentNode)x.remove();this.children.push(x);x.parentNode=this}
 remove(){if(this.parentNode){let a=this.parentNode.children;a.splice(a.indexOf(this),1);this.parentNode=null}}
 getBoundingClientRect(){return {left:0,top:0,width:1000,height:1000}}
 setPointerCapture(){} hasPointerCapture(){return false} releasePointerCapture(){}
}
const pages=new Map([1,2].map(i=>[i,{div:new E(),ink:new E(),inkHeight:1000,rendered:true}]));
const controls=new Map(),$=id=>{if(!controls.has(id))controls.set(id,new E());return controls.get(id)};
const state={view:'player',role:'director',drawMode:true,markerEdit:false,inkTool:'red',inkSize:1,inkStrokes:new Map(),inkGesture:null,doc:{},pages,markers:[{time:5,page:1,progress:.5}],dirty:true,auto:true,lastPos:123};
const history=createInkHistory(),audioEl={paused:false,currentTime:17},score=new E();
let syncCalls=0,prevented=0,keys,keyup;let pending=null;
const document={createElementNS:()=>new E(),addEventListener:(type,fn)=>{if(type==='keydown')keys=fn;if(type==='keyup')keyup=fn}};
let ctx;const inkUndoHold=createInkUndoHold({undo:()=>ctx.undoInk(),canContinue:()=>state.drawMode&&!state.markerEdit&&history.canUndo,schedule:fn=>{pending=fn;return 1},cancel:()=>{pending=null}});
ctx=vm.createContext({state,inkHistory:history,inkUndoHold,isInkUndoShortcut,$,document,score,audioEl,clamp:(v,a,b)=>Math.min(b,Math.max(a,v)),confirm:()=>true,cancelJump:()=>{},syncToTime:()=>syncCalls++,toast:()=>{}});
let start=src.indexOf("const INK_NS="),end=src.indexOf('function onScoreTap',start);assert(start>=0&&end>start);
vm.runInContext(src.slice(start,end),ctx);
const tip=ctx.inkPointerCss('red',1),wide=ctx.inkPointerCss('white',4),eraser=ctx.inkPointerCss('eraser',1);
assert(decodeURIComponent(tip).includes('r="2" fill="#dc2626"'));
assert(decodeURIComponent(wide).includes('r="8" fill="#ffffff"'));
assert(decodeURIComponent(eraser).includes('r="10" fill="none"'));
assert(tip.endsWith('16 16, default'));
const css=fs.readFileSync(new URL('./beta-style.css',import.meta.url),'utf8');
assert.match(css,/\.pdfsheet\{[^}]*cursor:default/);assert.match(css,/\.ink-mode \.pdfsheet\{[^}]*cursor:var\(--ink-pointer,default\)/);assert(!/\.pdfsheet\{[^}]*cursor:crosshair/.test(css));
start=src.indexOf("document.addEventListener('keydown',e=>{");end=src.indexOf("window.addEventListener('beforeunload'",start);vm.runInContext(src.slice(start,end),ctx);
const pointer=(x,y,type='pointerdown')=>({pointerType:'mouse',button:0,pointerId:1,clientX:x,clientY:y,type,preventDefault(){},stopPropagation(){}});
function draw(page,x,y,colour='red'){state.inkTool=colour;ctx.beginInk(pointer(x,y),page);ctx.finishInk(pointer(x+5,y+5,'pointerup'))}
draw(1,100,100);assert.equal(pages.get(1).ink.children.length,1);assert.equal(pages.get(1).ink.children[0].attrs['stroke-width'],'4');assert.equal($('inkUndo').disabled,false);
draw(1,300,300,'black');draw(2,400,400,'white');
assert.equal(pages.get(1).ink.children.length,2);assert.equal(pages.get(2).ink.children.length,1);
let baselineSync=syncCalls,baselineAudio=audioEl.currentTime,baselineMarker=JSON.stringify(state.markers);
keys({key:'z',ctrlKey:true,target:{tagName:'SELECT'},preventDefault(){prevented++}});keyup({key:'z'});
assert.equal(prevented,1);assert.equal(pages.get(2).ink.children.length,0);assert.equal(syncCalls,baselineSync);assert.equal(audioEl.currentTime,baselineAudio);
// Erase first stroke and restore it via Undo. Its ordering and width are preserved.
state.inkTool='eraser';ctx.beginInk(pointer(100,100),1);ctx.finishInk(pointer(100,100,'pointerup'));assert.equal(pages.get(1).ink.children.length,1);baselineSync=syncCalls;
assert(ctx.undoInk());assert.equal(pages.get(1).ink.children.length,2);
assert.equal(pages.get(1).ink.children[0].attrs['data-colour'],'red');assert.equal(pages.get(1).ink.children[1].attrs['data-colour'],'black');assert.equal(syncCalls,baselineSync);
draw(2,600,600,'white');baselineSync=syncCalls;ctx.clearInk();assert.equal(pages.get(1).ink.children.length,0);assert.equal(pages.get(2).ink.children.length,0);assert(ctx.undoInk());assert.equal(pages.get(1).ink.children.length,2);assert.equal(pages.get(2).ink.children.length,1);assert.equal(syncCalls,baselineSync);
assert.equal(audioEl.currentTime,baselineAudio);assert.equal(JSON.stringify(state.markers),baselineMarker);assert.equal(state.dirty,true);
// Explicit held shortcut timer, not native repeated keydown.
draw(1,700,700,'red');draw(1,800,800,'red');const beforeRepeat=pages.get(1).ink.children.length;
const heldEvent={key:'z',ctrlKey:true,target:{tagName:'BUTTON'},preventDefault(){prevented++}};
keys(heldEvent);assert.equal(pages.get(1).ink.children.length,beforeRepeat-1);
keys({...heldEvent,repeat:true});assert.equal(pages.get(1).ink.children.length,beforeRepeat-1);
assert(pending);pending();assert.equal(pages.get(1).ink.children.length,beforeRepeat-2);keyup({key:'Control'});assert.equal(pending,null);
state.drawMode=false;keys({key:'z',ctrlKey:true,target:{tagName:'BUTTON'},preventDefault(){prevented++}});assert.equal(prevented,3,'Ctrl+Z outside drawing mode ignored');
state.drawMode=true;state.markerEdit=true;keys({key:'z',ctrlKey:true,target:{tagName:'BUTTON'},preventDefault(){prevented++}});assert.equal(prevented,3,'Ctrl+Z in sync edit ignored');
console.log('Actual beta-app ink handlers exercised with synthetic SVG DOM: default width, draw, erase, clear/undo and shortcut guard. Sync marker state/dirty/playback unchanged by undo.');
