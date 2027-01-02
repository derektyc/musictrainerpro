import * as dottedMeta from './beta-dotted-metadata.mjs';
import * as volta from './beta-volta-metadata.mjs';
import * as meter from './beta-score-meter.mjs';
import * as bounds from './beta-cursor-bounds.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import * as plan from './beta-cursor-plan.mjs';
import {RHYTHM_VALUES,RHYTHM_CHOICES,rhythmChoice,DOTTED_QUARTER_TRIPLET,calculateRhythmTimes,rhythmNotation,rhythmPlan,restoreRhythmPlan,shiftRhythmPlan,fitRhythmTempo,repeatOrder,isAlternateRepeat} from './beta-cursor-rhythm.mjs';
import {cursorPoseAt,cursorTrailAt} from './beta-cursor-animation.mjs';
const {createCursorDraft,planCursorPoint,setCursorDraftTime,moveCursorDraftPoint,validateCursorDraft}=plan;
const saved=[{time:1,page:1,x:.2,y:.4},{time:3,page:1,x:.5,y:.4}];
const copied=createCursorDraft(saved);copied[0].x=.7;assert.equal(saved[0].x,.2);
let draft=planCursorPoint([], {page:1,x:.3,y:.2});draft=planCursorPoint(draft.points,{page:1,x:.6,y:.23},draft.alignment);assert.equal(draft.points[1].y,.2);draft=planCursorPoint(draft.points,{page:2,x:.2,y:.7},draft.alignment);assert.equal(draft.points[2].y,.7);
assert(!validateCursorDraft(draft.points,20,2).ok);
let timed=setCursorDraftTime(draft.points,0,1,20);assert(timed.ok);assert(!setCursorDraftTime(timed.points,1,1,20).ok);timed=setCursorDraftTime(timed.points,1,4,20);assert(!setCursorDraftTime(timed.points,0,5,20).ok);timed=setCursorDraftTime(timed.points,2,10,20);assert(validateCursorDraft(timed.points,20,2).ok);
let moved=moveCursorDraftPoint(timed.points,0,2);assert.equal(moved[2].time,null);assert(!validateCursorDraft(moved,20,2).ok);

// Invoke real app functions and key handler with synthetic PDF/audio DOM.
class E{constructor(){this.children=[];this.style={};this.dataset={};this.attrs={};this.hidden=false;this.disabled=false;this.textContent='';this.classList={add(){},toggle(){}};this.childElementCount=0;}
 setAttribute(k,v){this.attrs[k]=v}append(...items){for(let item of items){item.parent=this;item.parentNode=this;this.children.push(item)}}replaceChildren(){this.children=[]}querySelectorAll(sel){return this.children.filter(e=>e.cls?.split(' ').includes(sel.slice(1)))}remove(){if(this.parent)this.parent.children=this.parent.children.filter(e=>e!==this)}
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
const boundsStorage=new Map();const localStorage={getItem:k=>boundsStorage.get(k)||null,setItem:(k,v)=>boundsStorage.set(k,v),removeItem:k=>boundsStorage.delete(k)};
const vmctx=vm.createContext({...plan,...bounds,...meter,...volta,...dottedMeta,localStorage,RHYTHM_VALUES,RHYTHM_CHOICES,rhythmChoice,DOTTED_QUARTER_TRIPLET,calculateRhythmTimes,rhythmNotation,rhythmPlan,restoreRhythmPlan,shiftRhythmPlan,fitRhythmTempo,repeatOrder,isAlternateRepeat,cursorPoseAt,cursorTrailAt,state,$,document,audioEl,score:new E(),node,btn,field:()=>new E(),text:(id,t)=>$(id).textContent=t,canPlay:()=>true,position:()=>audioEl.currentTime,duration:()=>20,clamp:(v,a,b)=>Math.max(a,Math.min(b,v)),prefs:{cursor:true},cancelCount(){},cancelJump(){},syncToTime(){sync++},renderCursorStartMarker(){},renderTimelineMarkers(){},updateControls(){},updateLoopUI(){},toast:m=>toasts.push(m),setDrawMode(){},confirm:()=>true,seekTo(){},handleMarkerKey:()=>false,markerDigits:'',clearMarkerDigits(){},isInkUndoShortcut:()=>false,inkUndoHold:{stop(){}}});
vm.runInContext(src.slice(src.indexOf('let lineCursorElement'),src.indexOf('async function saveCursorPoints')),vmctx);
vm.runInContext(src.slice(src.indexOf("document.addEventListener('keydown',e=>{"),src.indexOf("window.addEventListener('beforeunload'")),vmctx);

vmctx.toggleCursorEdit();vmctx.setCursorPass('rhythm');
const initial=structuredClone(state.cursorDraft);
state.doc.getPage=async page=>{assert.equal(page,2);return {getTextContent:async()=>({items:[{str:'♩. = 80'},{str:'6/8'}]})}};
state.activePage=2;state.loadToken=4;
await vmctx.readScoreMarkings();
assert.equal(state.cursorRhythmConfig.bpm,120);
assert.deepEqual(state.cursorDraft,initial);
assert(!state.cursorDirty,'reading actual page text only suggests settings');
const suggestions=$('cursorScoreSuggestions').children;
assert.equal(suggestions.length,3);
const rows=suggestions.filter(e=>e.cls==='actions');
assert.equal(rows[0].children[0].textContent,'Dotted quarter = 80 BPM');
rows[0].children.find(e=>e.textContent==='Set starting tempo').onclick();
assert.equal(state.cursorRhythmConfig.bpm,120);
assert.equal(state.cursorRhythmConfig.rhythmTempoUnit,1.5);
rows[1].children.find(e=>e.textContent==='Set starting meter').onclick();
assert.equal(state.cursorRhythmConfig.rhythmMeter,'6/8');
assert.equal($('cursorRhythmBpm').value,80);
assert.equal($('cursorRhythmUnit').value,'1.5');
assert.equal($('cursorRhythmMeter').value,'6/8');
assert.equal(state.cursorRhythmNeedsGenerate,true);
assert.deepEqual(state.cursorDraft,initial);
vmctx.updateRhythmConfig('defaultBeats',meter.meterInfo('6/8').pulse);
vmctx.setPointMeter(1,'3/4');
vmctx.setPointPrintedTempo(1,'100',.5);
assert.equal(state.cursorDraft[1].rhythmTempo,50);
assert.equal(state.cursorDraft[1].rhythmMeter,'3/4');
assert.equal(state.cursorDraft[1].rhythmTempoUnit,.5);
assert.equal($('cursorSave').disabled,true);
vmctx.generateRhythmTiming();
assert.equal(state.cursorDraft[1].time,1.75);
assert.equal($('cursorSave').disabled,false);
assert.deepEqual(state.cursorPoints,saved);
const currentPlan=rhythmPlan(state.cursorDraft,state.cursorRhythmConfig);
assert(currentPlan);assert.equal(currentPlan.values[1][2],50);
const geometry=validateCursorDraft(state.cursorDraft,20,2).points;
assert(meter.saveMeterMetadata(localStorage,vmctx.meterStorageContext(),currentPlan,geometry,state.cursorRhythmConfig,state.cursorDraft));
// Reopen the actual editor from the timestamp-only persisted library plan.
Object.assign(state,{cursorEdit:false,cursorDraft:null,cursorDirty:false,cursorRhythmConfig:null,cursorPoints:geometry,cfg:{cursorRhythm:currentPlan}});
vmctx.toggleCursorEdit();
assert.equal(state.cursorRhythmConfig.rhythmMeter,'6/8');
assert.equal(state.cursorDraft[1].rhythmMeter,'3/4');
assert.equal(state.cursorDraft[1].rhythmTempoUnit,.5);
assert.equal($('cursorRhythmBpm').value,80);
state.role='teacher';
vmctx.setBaseMeter('7/8');assert.equal(state.cursorRhythmConfig.rhythmMeter,'6/8');
console.log('PASS: actual editor suggestions require explicit clicks, correct meter/tempo drafting, generate gates saved timing, reopened local meter settings, and director-only control.');
