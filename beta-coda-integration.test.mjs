import * as dotted from './beta-dotted-metadata.mjs';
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
const vmctx=vm.createContext({...plan,...bounds,...meter,...volta,...dotted,localStorage,RHYTHM_VALUES,RHYTHM_CHOICES,rhythmChoice,DOTTED_QUARTER_TRIPLET,calculateRhythmTimes,rhythmNotation,rhythmPlan,restoreRhythmPlan,shiftRhythmPlan,fitRhythmTempo,repeatOrder,isAlternateRepeat,cursorPoseAt,cursorTrailAt,state,$,document,audioEl,score:new E(),node,btn,field:()=>new E(),text:(id,t)=>$(id).textContent=t,canPlay:()=>true,position:()=>audioEl.currentTime,duration:()=>20,clamp:(v,a,b)=>Math.max(a,Math.min(b,v)),prefs:{cursor:true},cancelCount(){},cancelJump(){},syncToTime(){sync++},renderCursorStartMarker(){},renderTimelineMarkers(){},renderMarkers(){},updateControls(){},updateLoopUI(){},toast:m=>toasts.push(m),setDrawMode(){},confirm:()=>true,seekTo(){},handleMarkerKey:()=>false,markerDigits:'',clearMarkerDigits(){},isInkUndoShortcut:()=>false,inkUndoHold:{stop(){}}});
vm.runInContext(src.slice(src.indexOf('let lineCursorElement'),src.indexOf('async function saveCursorPoints')),vmctx);
vm.runInContext(src.slice(src.indexOf("document.addEventListener('keydown',e=>{"),src.indexOf("window.addEventListener('beforeunload'")),vmctx);


const unique=Array.from({length:10},(_,i)=>({time:i*.5,page:i<5?1:2,x:.1+(i%5)*.15,y:.2,rhythmBeats:1,rhythmRest:false,...(i===4?{rhythmTempo:60}:{})}));
Object.assign(state,{local:true,localKey:'synthetic-coda',cursorBounds:bounds.normaliseBounds(null),cursorEdit:true,cursorPhase:'rhythm',cursorDraft:structuredClone(unique),cursorRhythmConfig:{bpm:120,start:0,defaultBeats:1,rhythmMeter:'4/4'},cursorRhythmNeedsGenerate:false,cursorDirty:false,cursorSelected:0,markers,markerEdit:false,dirty:false,savingSync:false,cursorGuides:[],cfg:{startPage:1,endPage:2,endTime:20}});
vmctx.resetRhythmMulti();assert(html.includes('id="cursorCodaStart"'));
const glyph=i=>state.pages.get(unique[i].page).div.children.find(e=>e.attrs['aria-label']?.startsWith('Edit rhythm point '+(i+1)+':'));
const click=i=>glyph(i).onclick({stopPropagation(){},preventDefault(){}});
vmctx.beginRepeatPick('coda');assert($('cursorRepeatPlaysLabel').hidden);assert($('cursorRhythmGenerate').disabled);assert($('cursorSave').disabled);assert($('cursorRepeatApply').disabled);
click(1);assert.equal(glyph(1).dataset.codaLabel,'Segno');click(0);assert.equal(state.cursorRepeatPick.ds,null);
click(5);assert.equal(glyph(5).dataset.codaLabel,'D.S.');click(6);assert.equal(state.cursorRepeatPick.toCoda,null);
click(3);assert.equal(glyph(3).dataset.codaLabel,'To Coda');click(4);assert.equal(state.cursorRepeatPick.coda,null);
click(7);assert.equal(glyph(7).dataset.codaLabel,'Coda');assert(!$('cursorRepeatApply').disabled);assert.deepEqual(state.cursorDraft,unique);
vmctx.applyRepeatSection();assert.equal(state.cursorDraft.length,10);assert(state.cursorRhythmNeedsGenerate);assert($('cursorSave').disabled);
assert.deepEqual(JSON.parse(JSON.stringify(state.cursorRhythmConfig.coda)),{segno:1,ds:5,toCoda:3,coda:7});
assert($('cursorRepeatList').children[0].children[0].textContent.includes('To Coda after #4'));
vmctx.beginRepeatPick();$('cursorRepeatPlays').value='2';click(5);click(8);vmctx.applyRepeatSection();assert(!state.cursorRhythmConfig.repeats);assert(toasts.at(-1).includes('conflicts'));
state.cursorRepeatPick=null;vmctx.renderCursorPoints();
vmctx.beginRepeatPick();$('cursorRepeatPlays').value='2';click(8);click(9);vmctx.applyRepeatSection();assert.equal(state.cursorRhythmConfig.repeats.length,1);
vmctx.generateRhythmTiming();assert.equal(state.cursorDraft.length,10);assert(state.cursorDraft[6].rhythmSkipped);assert.equal(state.cursorDraft[6].time,null);assert(!$('cursorSave').disabled);assert(!state.cursorRhythmNeedsGenerate);
const chronological=vmctx.rhythmResult().playbackPoints;assert.equal(chronological.length,14);
assert.deepEqual(chronological.map(p=>p.x),[.1,.25,.4,.5499999999999999,.7,.1,.25,.4,.5499999999999999,.4,.5499999999999999,.7,.5499999999999999,.7]);
vm.runInContext(src.slice(src.indexOf('async function saveCursorPoints'),src.indexOf('function captureScoreAnchor')),vmctx);
await vmctx.saveCursorPoints();assert(!state.cursorDirty&&!state.cursorEdit);
const entry=JSON.parse(localStorage.getItem(state.localKey));assert.equal(entry.cursorPoints.length,14);assert.equal(entry.cursorRhythm.values.length,12);
vmctx.toggleCursorEdit();assert.equal(state.cursorDraft.length,10);assert.equal(state.cursorRhythmConfig.coda.segno,1);assert.equal(state.cursorRhythmConfig.rhythmMeter,'4/4');
assert(state.cursorDraft[6].rhythmSkipped);assert.equal(state.cursorPoints.length,14);

// Integrated v1.13: special notation survives Coda save and repeat-safe
// structural edit of a skipped, non-anchor ball, with canonical IDs remapped.
vmctx.setCursorPass('rhythm');
vmctx.setRhythmPoint(2,rhythmChoice(DOTTED_QUARTER_TRIPLET));
vmctx.generateRhythmTiming();assert.equal(state.cursorDraft[2].rhythmNotationKind,DOTTED_QUARTER_TRIPLET);
vmctx.setCursorPass('placement');assert.equal(state.cursorPhase,'placement');
const beforeCoda=structuredClone(state.cursorRhythmConfig.coda);
assert(vmctx.deletePlannedCursor(6));
assert.equal(state.cursorDraft.length,9);
assert.equal(state.cursorRhythmConfig.coda.coda,beforeCoda.coda-1);
assert.equal(state.cursorRhythmConfig.coda.segno,beforeCoda.segno);
assert.equal(state.cursorRhythmConfig.repeats[0].first,7);
assert(state.cursorRhythmNeedsGenerate);assert($('cursorSave').disabled);
vmctx.setCursorPass('rhythm');vmctx.generateRhythmTiming();assert(!$('cursorSave').disabled);
await vmctx.saveCursorPoints();assert(!state.cursorDirty&&!state.cursorEdit);
vmctx.toggleCursorEdit();assert.equal(state.cursorDraft.length,9);
assert.equal(state.cursorDraft[2].rhythmNotationKind,DOTTED_QUARTER_TRIPLET);
assert.equal(state.cursorRhythmConfig.coda.coda,6);

state.role='teacher';vmctx.beginRepeatPick('coda');assert.equal(state.cursorRepeatPick,null);
console.log('PASS: actual D.S. al Coda four-anchor score clicks, invalid order, repeat conflict protection, skipped-point save gating, playback sequence and same-browser unique draft reopening.');
