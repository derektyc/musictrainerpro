import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import * as plan from './beta-cursor-plan.mjs';
import {cursorAt} from './beta-cursor.mjs';
const {createCursorDraft,planCursorPoint,setCursorDraftTime,moveCursorDraftPoint,validateCursorDraft}=plan;
const saved=[{time:1,page:1,x:.2,y:.4},{time:3,page:1,x:.5,y:.4}];
const copied=createCursorDraft(saved);copied[0].x=.7;assert.equal(saved[0].x,.2);
let draft=planCursorPoint([], {page:1,x:.3,y:.2});draft=planCursorPoint(draft.points,{page:1,x:.6,y:.23},draft.alignment);assert.equal(draft.points[1].y,.2);draft=planCursorPoint(draft.points,{page:2,x:.2,y:.7},draft.alignment);assert.equal(draft.points[2].y,.7);
assert(!validateCursorDraft(draft.points,20,2).ok);
let timed=setCursorDraftTime(draft.points,0,1,20);assert(timed.ok);assert(!setCursorDraftTime(timed.points,1,1,20).ok);timed=setCursorDraftTime(timed.points,1,4,20);assert(!setCursorDraftTime(timed.points,0,5,20).ok);timed=setCursorDraftTime(timed.points,2,10,20);assert(validateCursorDraft(timed.points,20,2).ok);
let moved=moveCursorDraftPoint(timed.points,0,2);assert.equal(moved[2].time,null);assert(!validateCursorDraft(moved,20,2).ok);

// Invoke real app functions and key handler with synthetic PDF/audio DOM.
class E{constructor(){this.children=[];this.style={};this.dataset={};this.attrs={};this.hidden=false;this.disabled=false;this.textContent='';this.classList={add(){},toggle(){}};this.childElementCount=0;}
 setAttribute(k,v){this.attrs[k]=v}append(...items){for(let item of items){item.parent=this;this.children.push(item)}}replaceChildren(){this.children=[]}querySelectorAll(sel){return this.children.filter(e=>e.cls===sel.slice(1))}remove(){if(this.parent)this.parent.children=this.parent.children.filter(e=>e!==this)}
 getBoundingClientRect(){return {left:0,top:0,width:1000,height:1000}}
}
const src=fs.readFileSync(new URL('./beta-app.mjs',import.meta.url),'utf8');
const html=fs.readFileSync(new URL('./index.html',import.meta.url),'utf8');
for(const id of ['cursorPlacement','cursorTiming','cursorAlignment','cursorMarkNext','cursorRecordSelected','cursorResetTimes','cursorSelectedFields'])assert(html.includes('id="'+id+'"'));
const controls=new Map(),$=id=>{if(!controls.has(id))controls.set(id,new E());return controls.get(id)};
let keys,prevented=0,sync=0,toasts=[];
const document={createElement:()=>new E(),addEventListener:(type,fn)=>{if(type==='keydown')keys=fn}};
const audioEl={paused:false,seeking:false,currentTime:0,pause(){this.paused=true}};
const markers=[{time:0,page:1,progress:.4},{time:10,page:2,progress:.4}];
const state={role:'director',view:'player',doc:{numPages:2},track:{id:'audio'},pdf:{id:'pdf'},markers,cursorPoints:structuredClone(saved),cursorEdit:false,cursorDirty:false,cursorDraft:null,cursorTimedDraft:[],cursorSelected:-1,cursorAlignment:null,cursorAutoBefore:null,cursorPhase:'placement',markerEdit:false,dirty:false,drawMode:false,auto:true,loop:true,pages:new Map([[1,{div:new E()}],[2,{div:new E()}]])};
const node=(tag,text,cls)=>Object.assign(new E(),{textContent:text,cls});
const btn=(label,onclick)=>Object.assign(new E(),{textContent:label,onclick});
const vmctx=vm.createContext({...plan,cursorAt,state,$,document,audioEl,score:new E(),node,btn,field:()=>new E(),text:(id,t)=>$(id).textContent=t,canPlay:()=>true,position:()=>audioEl.currentTime,duration:()=>20,clamp:(v,a,b)=>Math.max(a,Math.min(b,v)),prefs:{cursor:true},cancelCount(){},cancelJump(){},syncToTime(){sync++},updateControls(){},updateLoopUI(){},toast:m=>toasts.push(m),setDrawMode(){},confirm:()=>true,seekTo(){},handleMarkerKey:()=>false,markerDigits:'',clearMarkerDigits(){},isInkUndoShortcut:()=>false});
vm.runInContext(src.slice(src.indexOf('let lineCursorElement'),src.indexOf('async function saveCursorPoints')),vmctx);
vm.runInContext(src.slice(src.indexOf("document.addEventListener('keydown',e=>{"),src.indexOf("window.addEventListener('beforeunload'")),vmctx);
vmctx.toggleCursorEdit();assert.deepEqual(state.cursorDraft,saved);assert(!state.cursorDirty&&state.cursorEdit&&audioEl.paused&&!state.auto);
vmctx.setCursorPass('timing');assert.deepEqual(state.cursorDraft,saved);assert(!state.cursorDirty&&!state.loop&&state.auto&&sync===1);
vmctx.setCursorPass('placement');vmctx.addCursorPoint({clientX:200,clientY:600},2);vmctx.addCursorPoint({clientX:500,clientY:640},2);assert.equal(state.cursorDraft[2].time,null);assert.equal(state.cursorDraft[3].y,.6);assert($('cursorSave').disabled);
vmctx.setCursorPass('timing');audioEl.currentTime=5;
const press=(target={},repeat=false)=>keys({key:'t',target,repeat,preventDefault(){prevented++}});
press({tagName:'INPUT'});assert.equal(state.cursorDraft[2].time,null);
press({},true);assert.equal(state.cursorDraft[2].time,null);
audioEl.seeking=true;press();assert.equal(state.cursorDraft[2].time,null);audioEl.seeking=false;
press();assert.equal(state.cursorDraft[2].time,5);
press();assert.equal(state.cursorDraft[3].time,null,'duplicate timestamp rejected');audioEl.currentTime=7;press();assert.equal(state.cursorDraft[3].time,7);assert(!$('cursorSave').disabled);
assert.deepEqual(state.cursorPoints,saved,'saved mapping untouched until save');assert.deepEqual(state.markers,markers);
vmctx.toggleCursorEdit();assert(!state.cursorEdit&&state.cursorDirty);assert.equal(state.cursorDraft[3].time,7);vmctx.toggleCursorEdit();assert.equal(state.cursorDraft[3].time,7,'draft preserved when closing and reopening');
assert(src.includes('const validated=validateCursorDraft(cursorDraft(),duration(),state.doc.numPages);if(!validated.ok)'));
console.log('PASS: draft layout alignment/order, timing bounds and duplicate protection; real app handlers preserve saved mapping, phase changes and pending draft, disable loop, T respects input/repeat/seek, only timed draft can save, sync lines unchanged');
