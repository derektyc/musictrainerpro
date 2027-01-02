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
assert(src.includes('validateCursorDraft(cursorDraft(),duration(),state.doc.numPages);if(!validated.ok)'));
console.log('PASS: draft layout alignment/order, timing bounds and duplicate protection; real app handlers preserve saved mapping, phase changes and pending draft, disable loop, T respects input/repeat/seek, only timed draft can save, sync lines unchanged');

// Equal spacing follows the last point of the active staff row, not the
// selected point, without shifting earlier points or reusing timing data.
for(const id of ['cursorSpacingTools','cursorSpacing','cursorSpaceNext'])assert(html.includes('id="'+id+'"'));
const first=planCursorPoint([],{page:1,x:.25,y:.3});
let repeated=plan.planSpacedCursorPoint(first.points,first.alignment,12.5);
assert(repeated.ok);assert.deepEqual(repeated.points,[{time:null,page:1,x:.25,y:.3},{time:null,page:1,x:.375,y:.3}]);
assert(!plan.planSpacedCursorPoint(first.points,null,10).ok);
assert(!plan.planSpacedCursorPoint(first.points,first.alignment,0).ok);
assert(!plan.planSpacedCursorPoint(first.points,first.alignment,NaN).ok);
assert(!plan.planSpacedCursorPoint(first.points,first.alignment,90).ok);
assert(plan.planSpacedCursorPoint([...first.points,{time:null,page:1,x:.1,y:.3}],first.alignment,15).ok);
assert(!plan.planSpacedCursorPoint(Array(5000).fill(first.points[0]),first.alignment,10).ok);
assert(!plan.planSpacedCursorPoint(first.points,{page:2,y:.3},10).ok);
assert(!plan.planSpacedCursorPoint(first.points,{page:1,y:.7},10).ok);

// Real editor handler via synthetic user entry point: first click, R, row
// end, new row click, R again, and timing pass T remains separate.
state.cursorAlignment=null;
$('cursorSpacing').value='10';
const rKey=(target={},repeat=false)=>keys({key:'r',target,repeat,preventDefault(){prevented++}});
const base=state.cursorDraft.length;
rKey();assert.equal(state.cursorDraft.length,base);
vmctx.addCursorPoint({clientX:800,clientY:400},1);
assert(!$('cursorSpacingTools').hidden);
rKey({tagName:'INPUT'});rKey({},true);assert.equal(state.cursorDraft.length,base+1);
rKey();assert.equal(state.cursorDraft.filter(p=>p.page===1&&p.y===.4).at(-1).x,.9);assert.equal(state.cursorDraft.filter(p=>p.page===1&&p.y===.4).at(-1).y,.4);assert.equal(state.cursorDraft.filter(p=>p.page===1&&p.y===.4).at(-1).time,null);
rKey();assert.equal(state.cursorDraft.filter(p=>p.page===1&&p.y===.4).at(-1).x,1);
rKey();assert.equal(state.cursorDraft.length,base+3);assert.match(toasts.at(-1),/End of staff row/);
state.cursorAlignment=null;
rKey();assert.equal(state.cursorDraft.length,base+3);assert.match(toasts.at(-1),/Set new alignment/);
vmctx.addCursorPoint({clientX:250,clientY:750},2);$('cursorSpacing').value='7.5';
rKey();assert.equal(state.cursorDraft.at(-1).x,.325);assert.equal(state.cursorDraft.at(-1).page,2);assert.equal(state.cursorDraft.at(-1).y,.75);
assert.equal(state.cursorDraft.at(-1).time,null);
vmctx.setCursorPass('timing');assert($('cursorSpacingTools').hidden);rKey();assert.equal(state.cursorDraft.length,base+5);
assert.deepEqual(state.cursorPoints,saved);assert.deepEqual(state.markers,markers);
console.log('PASS: spacing geometry, bounds, duplicate protection, placement-only R with input/repeat guard, new row/page and unchanged timing workflow');

// Explicit guide placement + out-of-order insertion among 60 already-timed points.
const sixty=Array.from({length:60},(_,i)=>({page:1+Math.floor(i/30),y:.2+Math.floor(i%30/10)*.2,x:.1+(i%10)*.08,time:1+i}));
let ins=plan.planCursorPoint(sixty,{page:1,y:.21,x:.22},{page:1,y:.2,start:.1,end:.9});
assert(ins.ok);assert.equal(ins.index,2);assert.equal(ins.points[2].time,null);assert.deepEqual(ins.points.filter(p=>p.time!==null),sixty);
const recorded=plan.setCursorDraftTime(ins.points,2,2.5,100);assert(recorded.ok);assert.deepEqual(recorded.points.filter((_,i)=>i!==2),sixty);
const adj=plan.moveCursorGeometry(recorded.points,2,{x:.23});assert(adj.ok);assert.equal(adj.points[2].time,2.5);assert.deepEqual(adj.points.filter((_,i)=>i!==2),sixty);
const crossed=plan.moveCursorGeometry(recorded.points,2,{x:.29});assert(crossed.ok);assert.equal(crossed.index,3);assert.equal(crossed.points[3].time,null);assert.deepEqual(crossed.points.filter((_,i)=>i!==3),sixty);
const guide=plan.makeCursorGuide({page:2,x:.1,y:.42},{page:2,x:.8,y:.47});assert.deepEqual(guide,{page:2,y:.42,start:.1,end:.8});assert.equal(plan.cursorGuideAt([guide],{page:2,x:.4,y:.44}),guide);assert.equal(plan.cursorGuideAt([guide],{page:2,x:.9,y:.44}),guide);
assert.equal(plan.makeCursorGuide({page:1,x:.1,y:.4},{page:2,x:.8,y:.4}),null);
assert(plan.planSpacedCursorPoint([{page:2,y:.42,x:.75,time:null}],guide,10).ok);
vmctx.setCursorPass('placement');state.cursorDraft=structuredClone(sixty);state.cursorGuides=[];state.cursorAlignment=null;
vmctx.startCursorGuide();vmctx.addCursorPoint({clientX:100,clientY:200},1);vmctx.addCursorPoint({clientX:900,clientY:230},1);
assert.equal(state.cursorDraft.length,60);assert(state.cursorGuides.some(g=>g.page===1&&g.y===.2&&g.explicit));
vmctx.previewCursorPoint({clientX:220,clientY:220},1);assert(state.pages.get(1).div.children.some(e=>e.cls==='pdf-cursor-preview'&&e.style.top==='20%'));
vmctx.addCursorPoint({clientX:220,clientY:220},1);assert.equal(state.cursorDraft.length,61);assert.equal(state.cursorSelected,2);assert.equal(state.cursorDraft[2].y,.2);assert.deepEqual(state.cursorDraft.filter(p=>p.time!==null),sixty);
console.log('PASS: explicit guide, hover preview, missing point insertion after 60 saved points, isolated geometry/time edits, T-order preserved');

// Test actual tempo mode controls and keep manual editing available.
state.cursorDraft=structuredClone(saved);state.cursorTimedDraft=structuredClone(saved);state.cursorDirty=false;state.cursorSelected=0;
vmctx.setCursorPass('rhythm');assert.equal(state.cursorPhase,'rhythm');assert(!$('cursorRhythmTools').hidden);
assert($('cursorMarkNext').hidden);assert.equal(state.cursorDraft[0].time,1);assert.equal(state.cursorDraft[1].time,3);
vmctx.updateRhythmConfig('bpm',120);vmctx.updateRhythmConfig('start',2);vmctx.setRhythmPoint(0,{rhythmBeats:.5});
assert.equal(state.cursorDraft[0].time,1);assert.equal(state.cursorDraft[1].time,3);
vmctx.generateRhythmTiming();assert.equal(state.cursorDraft[0].time,2);assert.equal(state.cursorDraft[1].time,2.25);assert(state.cursorDirty);
vmctx.setCursorPass('timing');assert($('cursorRhythmTools').hidden);assert(!$('cursorMarkNext').hidden);
assert.deepEqual(state.cursorPoints,saved);assert.deepEqual(state.markers,markers);
state.role='teacher';vmctx.generateRhythmTiming();assert.equal(state.cursorDraft[1].time,2.25);
console.log('PASS: tempo tools preview only, explicit generate, manual timing retained, saved points unchanged, director gate');
state.role='director';state.cursorDirty=false;state.cursorDraft=null;state.cursorEdit=false;
const cfg={bpm:90,start:2,defaultBeats:1};const timedMap=calculateRhythmTimes(saved.map((p,i)=>({...p,rhythmBeats:i===0?.5:null,rhythmRest:i===1})),{...cfg,duration:20}).points;
state.cursorPoints=validateCursorDraft(timedMap,20,2).points;state.cfg={cursorRhythm:rhythmPlan(timedMap,cfg)};
vmctx.toggleCursorEdit();assert.equal(state.cursorPhase,'rhythm');assert.equal(state.cursorRhythmConfig.bpm,90);assert.equal(state.cursorDraft[0].rhythmBeats,.5);assert.equal(state.cursorDraft[1].rhythmRest,true);
let direct=state.pages.get(1).div.children.find(x=>x.attrs['aria-label']?.startsWith('Edit rhythm point 1'));assert(direct);direct.onclick({stopPropagation(){}});assert(!$('rhythmPalette').hidden);
const paletteGrid=$('rhythmPalette').children.find(x=>x.cls==='rhythm-palette-grid');assert.equal(paletteGrid.children.length,RHYTHM_CHOICES.length);
const quarter=paletteGrid.children.find(x=>x.attrs['aria-label']==='Quarter (1) note');quarter.onclick();
assert.equal(state.cursorDraft[0].rhythmBeats,1);assert($('cursorSave').disabled);vmctx.generateRhythmTiming();assert.equal(state.cursorDraft[1].time,2.666667);assert(!$('cursorSave').disabled);
console.log('PASS: click on score glyph opens palette, selects duration and requires regenerated timing; saved 90 BPM/mixed notation restores.');

// Copy a complete line into a differently sized row on another page.
// Copy notes/rests, not time or tempo changes, and leave original geometry intact.
const copySource=[{time:1,page:1,x:.2,y:.4,rhythmBeats:1,rhythmRest:false},{time:1.5,page:1,x:.35,y:.4,rhythmBeats:.5,rhythmRest:true,rhythmTempo:90},{time:2,page:1,x:.8,y:.4,rhythmBeats:2},{time:3,page:2,x:.1,y:.9}];
const line=plan.copyCursorLine(copySource,1);assert(line.ok);assert.equal(line.beats.length,3);assert(Math.abs(line.beats[1].fraction-.25)<1e-8);
const insertedLine=plan.pasteCursorLine(copySource,line,{page:2,x:.1,y:.3},{page:2,x:.5,y:.3},[{first:0,last:2,plays:2}]);assert(insertedLine.ok);
assert.deepEqual(insertedLine.points.slice(3,6).map(({x,y,page,time,rhythmBeats,rhythmRest,rhythmTempo})=>[x,y,page,time,rhythmBeats,rhythmRest,rhythmTempo]),[[.1,.3,2,null,1,false,null],[.2,.3,2,null,.5,true,null],[.5,.3,2,null,2,false,null]]);
assert.deepEqual(insertedLine.points.slice(0,3),copySource.slice(0,3));assert.deepEqual(insertedLine.points.at(-1),copySource.at(-1));assert.deepEqual(insertedLine.repeats,[{first:0,last:2,plays:2}]);assert(!plan.pasteCursorLine(copySource,line,{page:1,x:.1,y:.4},{page:1,x:.9,y:.4}).ok);assert(!plan.pasteCursorLine(copySource,line,{page:1,x:.1,y:.7},{page:2,x:.9,y:.7}).ok);assert.deepEqual(plan.pasteCursorLine(copySource,line,{page:1,x:.1,y:.7},{page:1,x:.9,y:.7},[{first:0,last:3,plays:2}]).repeats,[{first:0,last:6,plays:2}]);
assert.deepEqual(plan.pasteCursorLine(copySource,line,{page:1,x:.1,y:.1},{page:1,x:.9,y:.1},[{first:0,last:2,plays:2}]).repeats,[{first:3,last:5,plays:2}]);
const one=plan.copyCursorLine([copySource[0]],0);assert.equal(plan.pasteCursorLine([],one,{page:2,x:.8,y:.5},{page:2,x:.2,y:.5}).points[0].x,.2);
// Actual editor handlers: mode selection, copy by clicking source point,
// repeat-safe paste via new line anchors and generate, then existing map stays unchanged.
Object.assign(state,{cursorBounds:bounds.normaliseBounds(null),role:'director',cursorEdit:true,cursorPhase:'rhythm',cursorDraft:structuredClone(copySource),cursorRhythmConfig:{bpm:100,start:1,defaultBeats:1},cursorRhythmNeedsGenerate:false,cursorDirty:false,cursorSelected:0,markers,markerEdit:false,dirty:false,savingSync:false,cursorGuides:[]});
vmctx.beginCopyLine();assert(vmctx.pickCopyLine(1));assert($('cursorLineStatus').textContent.includes('3 beats copied'));
vmctx.beginPasteLine();assert(vmctx.handleLinePick({clientX:100,clientY:300},2));assert(vmctx.handleLinePick({clientX:500,clientY:300},2));
assert.equal(state.cursorDraft.length,7);assert(state.cursorRhythmNeedsGenerate);assert($('cursorSave').disabled);assert.equal(state.cursorDraft[4].rhythmRest,true);
vmctx.generateRhythmTiming();assert(!state.cursorRhythmNeedsGenerate);assert(!$('cursorSave').disabled);assert.deepEqual(state.markers,markers);
assert(vmctx.lineCopyAllowed());state.role='student';assert(!vmctx.lineCopyAllowed());state.role='director';
console.log('PASS: line copy/paste across pages, scaled uneven spacing, duration/rest only, repeat range guards, real editor controls, generation, director restriction.');

// Deleting a beat from a generated map must not silently retain old downstream timings.
state.cursorDraft=calculateRhythmTimes(Array.from({length:6},(_,i)=>({page:1,x:.1+i*.1,y:.2,rhythmBeats:1})),{bpm:120,start:1,defaultBeats:1,duration:20}).points;
state.cursorRhythmConfig={bpm:120,start:1,defaultBeats:1};state.cursorRhythmNeedsGenerate=false;state.cursorPhase='placement';
vmctx.commitCursorDraft(state.cursorDraft.filter((_,i)=>i!==2),0);
assert(state.cursorRhythmNeedsGenerate);assert($('cursorSave').disabled);
vmctx.setCursorPass('rhythm');vmctx.generateRhythmTiming();assert.equal(state.cursorDraft.at(-1).time,3);
state.cursorSelected=4;audioEl.currentTime=3.1;audioEl.paused=true;vmctx.calibrateRhythmTiming();
assert(state.cursorRhythmNeedsGenerate);assert($('cursorSave').disabled);
vmctx.generateRhythmTiming();assert(Math.abs(state.cursorDraft.at(-1).time-3.1)<1e-6);

// v1.4: paste remains armed for every following line until explicitly ended.
Object.assign(state,{cursorBounds:bounds.normaliseBounds(null),role:'director',cursorEdit:true,cursorPhase:'rhythm',cursorDraft:structuredClone(copySource),cursorRhythmConfig:{bpm:120,start:0,defaultBeats:1},cursorRhythmNeedsGenerate:false,cursorDirty:false,cursorSelected:0,markerEdit:false,dirty:false,savingSync:false,cursorGuides:[]});
vmctx.beginCopyLine();vmctx.pickCopyLine(1);vmctx.beginPasteLine();
vmctx.handleLinePick({clientX:100,clientY:600},1);vmctx.handleLinePick({clientX:800,clientY:600},1);
assert.equal($('cursorPasteLine').attrs['aria-pressed'],'true');assert.equal($('cursorCancelLine').textContent,'Done pasting');assert.match($('cursorLineStatus').textContent,/next empty line/);
vmctx.handleLinePick({clientX:200,clientY:500},2);vmctx.handleLinePick({clientX:600,clientY:500},2);
assert.equal(state.cursorDraft.length,10);assert(state.cursorRhythmNeedsGenerate);
assert.equal(state.cursorDraft.filter(p=>p.page===2&&p.y===.5&&p.rhythmRest).length,1);
vmctx.cancelLinePick();assert.equal($('cursorPasteLine').attrs['aria-pressed'],'false');assert(!vmctx.handleLinePick({clientX:100,clientY:700},2));
vmctx.beginPasteLine();vmctx.handleLinePick({clientX:100,clientY:400},1);vmctx.handleLinePick({clientX:800,clientY:400},1);
assert.equal(state.cursorDraft.length,10);assert.match($('cursorLineStatus').textContent,/next empty line/);
vmctx.generateRhythmTiming();assert.equal($('cursorPasteLine').attrs['aria-pressed'],'false');assert(!$('cursorSave').disabled);
assert.deepEqual(state.markers,markers);

// v1.4: once a new line is anchored, prompt for count, including both endpoints.
// Empty/invalid counts do not modify points; existing rows are never overwritten.
Object.assign(state,{cursorBounds:bounds.normaliseBounds(null),cursorPhase:'placement',cursorDraft:structuredClone(copySource),cursorRhythmConfig:null,cursorRhythmNeedsGenerate:false,cursorDirty:false,cursorGuides:[],cursorAlignment:null});
vmctx.startCursorGuide();vmctx.addCursorPoint({clientX:100,clientY:600},1);vmctx.addCursorPoint({clientX:800,clientY:620},1);
assert(!$('cursorGuideCountTools').hidden);
$('cursorGuideCount').value='2.5';vmctx.fillGuideCount();assert.equal(state.cursorDraft.length,4);assert(!$('cursorGuideCountTools').hidden);
$('cursorGuideCount').value='8';vmctx.fillGuideCount();assert.equal(state.cursorDraft.length,12);assert($('cursorGuideCountTools').hidden);
assert.deepEqual(state.cursorDraft.filter(p=>p.page===1&&p.y===.6).map(p=>p.x),[.1,.2,.3,.4,.5,.6,.7,.8]);
assert(state.cursorDraft.filter(p=>p.page===1&&p.y===.6).every(p=>p.time===null));
assert.deepEqual(state.cursorDraft.slice(0,3),copySource.slice(0,3));assert.deepEqual(state.cursorDraft.at(-1),copySource.at(-1));assert($('cursorSave').disabled);
vmctx.startCursorGuide();vmctx.addCursorPoint({clientX:200,clientY:300},2);vmctx.addCursorPoint({clientX:700,clientY:310},2);
$('cursorGuideCount').value='1';vmctx.fillGuideCount();assert.equal(state.cursorDraft.filter(p=>p.page===2&&p.y===.3)[0].x,.2);
vmctx.startCursorGuide();vmctx.addCursorPoint({clientX:100,clientY:600},1);vmctx.addCursorPoint({clientX:800,clientY:600},1);assert($('cursorGuideCountTools').hidden);assert.equal(state.cursorDraft.length,13);
vmctx.startCursorGuide();vmctx.addCursorPoint({clientX:100,clientY:700},1);vmctx.addCursorPoint({clientX:800,clientY:700},1);vmctx.cancelGuideCount();assert($('cursorGuideCountTools').hidden);assert.equal(state.cursorDraft.length,13);vmctx.addCursorPoint({clientX:200,clientY:700},1);assert.equal(state.cursorDraft.length,14);
vmctx.setCursorPass('rhythm');vmctx.generateRhythmTiming();assert(!$('cursorSave').disabled);
console.log('PASS: continuous paste, cancel/generate stops paste; evenly spaced guide counts, invalid and single-point counts, skip, no overwrite, regenerate timing.');


// v1.5: select non-contiguous notes, ranges and touch-friendly toggle.
// Actual score glyph handlers and bulk palette preserve geometry, tempo changes and unselected notes.
const multiSource=Array.from({length:8},(_,i)=>({page:i<5?1:2,x:.1+(i%5)*.15,y:.2,time:1+i*.5,rhythmBeats:1,rhythmRest:false,...(i===3?{rhythmTempo:90}:{})}));
Object.assign(state,{cursorBounds:bounds.normaliseBounds(null),role:'director',cursorEdit:true,cursorPhase:'rhythm',cursorDraft:structuredClone(multiSource),cursorRhythmConfig:{bpm:120,start:1,defaultBeats:1},cursorRhythmNeedsGenerate:false,cursorDirty:false,cursorSelected:-1,markers,markerEdit:false,dirty:false,savingSync:false,cursorGuides:[]});
vmctx.resetRhythmMulti();
function glyph(i){return state.pages.get(multiSource[i].page).div.children.find(e=>e.attrs['aria-label']?.startsWith('Edit rhythm point '+(i+1)+':'))}
function click(i,mods={}){glyph(i).onclick({stopPropagation(){},preventDefault(){},...mods})}
click(1,{ctrlKey:true});click(3,{ctrlKey:true});click(6,{ctrlKey:true});
assert.equal($('cursorRhythmChoose').textContent,'Choose rhythm (3)');
assert.equal(glyph(1).attrs['aria-pressed'],'true');assert.equal(glyph(2).attrs['aria-pressed'],'false');assert.equal(glyph(6).attrs['aria-pressed'],'true');
vmctx.applySelectedRhythm();assert(!$('rhythmPalette').hidden);
let grid=$('rhythmPalette').children.find(x=>x.cls==='rhythm-palette-grid');
grid.children.find(x=>x.attrs['aria-label']==='Eighth (½) note'||x.attrs['aria-label']?.startsWith('Eighth (')).onclick();
assert(state.cursorRhythmNeedsGenerate&&state.cursorDirty);assert($('cursorSave').disabled);
assert.deepEqual(state.cursorDraft.map(p=>p.rhythmBeats),[1,.5,1,.5,1,1,.5,1]);
assert.equal(state.cursorDraft[3].rhythmTempo,90);
assert.deepEqual(state.cursorDraft.map(({page,x,y,time})=>({page,x,y,time})),multiSource.map(({page,x,y,time})=>({page,x,y,time})));
click(3,{ctrlKey:true});assert.equal($('cursorRhythmChoose').textContent,'Choose rhythm (2)');
click(2,{shiftKey:true});assert.equal($('cursorRhythmChoose').textContent,'Choose rhythm (2)');assert.equal(glyph(2).attrs['aria-pressed'],'true');assert.equal(glyph(3).attrs['aria-pressed'],'true');
vmctx.applySelectedRhythm();$('rhythmPalette').children.find(x=>x.cls==='rhythm-palette-modes').children[1].onclick();
grid=$('rhythmPalette').children.find(x=>x.cls==='rhythm-palette-grid');grid.children.find(x=>x.attrs['aria-label']==='Quarter (1) rest').onclick();
assert(state.cursorDraft[2].rhythmRest&&state.cursorDraft[3].rhythmRest);assert(!state.cursorDraft[1].rhythmRest);
vmctx.toggleRhythmMulti();click(0);click(7);assert.equal($('cursorRhythmChoose').textContent,'Choose rhythm (2)');vmctx.applySelectedRhythm();$('rhythmPalette').children.at(-1).onclick();assert.equal(state.cursorDraft[0].rhythmBeats,null);assert.equal(state.cursorDraft[7].rhythmBeats,null);
vmctx.beginRepeatPick();assert($('cursorRhythmChoose').disabled);click(1);click(3);assert.equal(state.cursorRepeatPick.first,1);assert.equal(state.cursorRepeatPick.last,3);state.cursorRepeatPick=null;vmctx.resetRhythmMulti();
click(4);assert(!$('rhythmPalette').hidden);assert.equal($('cursorRhythmChoose').textContent,'Choose rhythm (1)');
vmctx.generateRhythmTiming();assert(!$('cursorSave').disabled);assert(!state.cursorRhythmNeedsGenerate);assert.deepEqual(state.markers,markers);
state.role='teacher';const original=structuredClone(state.cursorDraft);vmctx.selectRhythmPoint(1,{ctrlKey:true});vmctx.setRhythmPoints([1,2],{rhythmBeats:4});assert.deepEqual(state.cursorDraft,original);
console.log('PASS: Ctrl/Cmd individual selection, Shift range, multi-select tap, bulk notes/rests/default, deselect, preserve tempo, geometry and existing timings until generate, repeat independence and director restriction.');

// Version 1.6: group edits never reorder points or discard saved timestamps.
const groupSource=[.1,.2,.35,.55,.8].map((x,i)=>({page:1,x,y:.4,time:i*.5,rhythmBeats:i===2?.5:1,rhythmRest:i===3,rhythmTempo:i===1?90:null}));
const geometryOnly=(p)=>p.map(({x,...other})=>other);
let group=plan.moveCursorGroup(groupSource,[1,2],.1);
assert(group.ok);assert.deepEqual(group.points.map(p=>p.x),[.1,.3,.45,.55,.8]);assert.deepEqual(geometryOnly(group.points),geometryOnly(groupSource));
group=plan.moveCursorGroup(groupSource,[1,2],.9);assert(group.ok);assert(group.points[2].x<.55);assert.equal(group.points[0].x,.1);
group=plan.moveCursorGroup(groupSource,[0,1],-.9);assert(group.ok);assert.equal(group.points[0].x,0);
group=plan.moveCursorGroup([...groupSource,{page:2,x:.9,y:.4,time:4}],[1,5],.5);assert(group.ok);assert.equal(group.points[5].x,1);assert.equal(group.points[1].x,.3);
group=plan.spaceCursorGroup(groupSource,[1,2,3],10);assert(group.ok);assert.deepEqual(group.points.map(p=>p.x),[.1,.2,.3,.4,.8]);assert.deepEqual(geometryOnly(group.points),geometryOnly(groupSource));
assert(!plan.spaceCursorGroup(groupSource,[1,3],10).ok);assert(!plan.spaceCursorGroup(groupSource,[2,3,4],50).ok);assert(!plan.spaceCursorGroup(groupSource,[1,2],.05).ok);
assert(!plan.spaceCursorGroup([...groupSource,{page:2,x:.9,y:.4,time:4}],[1,5],10).ok);
Object.assign(state,{cursorBounds:bounds.normaliseBounds(null),role:'director',cursorEdit:true,cursorPhase:'placement',cursorDirty:false,cursorRhythmNeedsGenerate:false,cursorRhythmConfig:null,cursorDraft:structuredClone(groupSource),cursorGuides:[{page:1,y:.4,start:.1,end:.8,explicit:true}],cursorAlignment:null,cursorGuideStage:null,cursorGuideCountPending:null});
vmctx.deselectPlacement();vmctx.selectPlacementPoint(1,{ctrlKey:true});vmctx.selectPlacementPoint(3,{shiftKey:true});
assert.match($('cursorGroupStatus').textContent,/3 selected/);
$('cursorGroupGap').value='10';vmctx.applyGroupSpacing();assert.deepEqual(state.cursorDraft.map(p=>p.x),[.1,.2,.3,.4,.8]);assert.deepEqual(geometryOnly(state.cursorDraft),geometryOnly(groupSource));assert.match($('cursorGroupStatus').textContent,/3 selected/);
const preDrag=structuredClone(state.cursorDraft);
const dot=state.pages.get(1).div.children.find(x=>x.dataset.point==='2');const listeners={};
dot.addEventListener=(k,f)=>listeners[k]=f;dot.removeEventListener=(k)=>delete listeners[k];dot.setPointerCapture=()=>{};
vmctx.dragCursorDot(dot,{button:0,clientX:200,clientY:400,pointerId:1,preventDefault(){},stopPropagation(){}},1);
listeners.pointermove({clientX:250,clientY:400});listeners.pointerup({stopPropagation(){}});
assert.deepEqual(state.cursorDraft.map(p=>p.x),[.1,.25,.35,.45,.8]);assert.deepEqual(geometryOnly(state.cursorDraft),geometryOnly(preDrag));assert.match($('cursorGroupStatus').textContent,/3 selected/);assert.deepEqual(state.markers,markers);
vmctx.togglePlacementMulti();vmctx.selectPlacementPoint(0);vmctx.selectPlacementPoint(2);assert.match($('cursorGroupStatus').textContent,/2 selected/);
vmctx.deselectPlacement();assert.match($('cursorGroupStatus').textContent,/0 selected/);
state.role='student';const unchanged=structuredClone(state.cursorDraft);vmctx.applyGroupSpacing();assert.deepEqual(state.cursorDraft,unchanged);
console.log('PASS: group selection and drag preserve spacing, timing, notes/rests, row and existing markers; page and neighboring beat bounds, spacing adjustment, mode reset, director-only.');

// v1.9: soft global and row guidelines, unrestricted placement, visual
// count/group preview, nonmutating cancel, same-page checks and drag alignment.
vm.runInContext('cursorSuppressClickUntil=0',vmctx);
Object.assign(state,{role:'director',cursorEdit:true,cursorPhase:'placement',cursorDraft:[],cursorTimedDraft:[],cursorDirty:false,cursorRhythmConfig:null,cursorRhythmNeedsGenerate:false,cursorSelected:-1,cursorGuides:[],cursorAlignment:null,cursorGuideStage:null,cursorGuideCountPending:null,cursorBounds:bounds.normaliseBounds(null),boundaryPick:null,markerEdit:false,dirty:false,savingSync:false});
vmctx.clearPlacementSelection();
vmctx.beginBoundaryPick('global-start');
vmctx.addCursorPoint({clientX:150,clientY:100},1);
vmctx.addCursorPoint({clientX:850,clientY:100},1);
assert.equal(state.cursorBounds.global.start,.15);assert.equal(state.cursorBounds.global.end,.85);
assert(state.pages.get(2).div.children.some(e=>e.cls==='pdf-cursor-boundary global'&&e.style.left==='15%'));
vmctx.addCursorPoint({clientX:100,clientY:200},1);assert.equal(state.cursorDraft.length,1);assert.equal(state.cursorDraft[0].x,.1);
vmctx.beginBoundaryPick('global-row');vmctx.addCursorPoint({clientX:500,clientY:400},1);
$('cursorGuideCount').value='3';vmctx.fillGuideCount();
assert.deepEqual(state.cursorDraft.filter(p=>p.y===.4).map(p=>p.x),[.15,.5,.85]);
$('cursorSpacing').value='10';vmctx.addSpacedCursorPoint();assert.equal(state.cursorDraft.at(-1).x,.95);
vmctx.startCursorGuide();vmctx.addCursorPoint({clientX:250,clientY:500},1);vmctx.addCursorPoint({clientX:750,clientY:520},1);
$('cursorGuideCount').value='3';vmctx.fillGuideCount();
assert.deepEqual(state.cursorDraft.filter(p=>p.y===.5).map(p=>p.x),[.25,.5,.75]);
assert(state.pages.get(1).div.children.some(e=>e.cls==='pdf-cursor-boundary override'&&e.style.left==='25%'));
vmctx.addCursorPoint({clientX:100,clientY:500},1);assert.equal(state.cursorDraft.filter(p=>p.y===.5)[0].x,.1);
const beforeRef=structuredClone(state.cursorDraft);
vmctx.beginBoundaryPick('global-start');vmctx.addCursorPoint({clientX:300,clientY:100},1);vmctx.addCursorPoint({clientX:700,clientY:100},1);assert.equal(state.cursorBounds.global.start,.3);
assert.deepEqual(state.cursorDraft,beforeRef); // adjusting guide never edits balls
state.cursorBounds=null;state.cursorBoundsLoadedKey=null;
const restoredBounds=vmctx.cursorBounds();assert.equal(restoredBounds.global.start,.3);assert.equal(restoredBounds.rows[0].start,.25);

// Count-based visual spacing previews, even beyond a guide, without writing.
vmctx.startCursorGuide();vmctx.addCursorPoint({clientX:250,clientY:700},1);vmctx.addCursorPoint({clientX:750,clientY:700},1);
$('cursorGuideCount').value='4';vmctx.startVisualSpacing('new');
let beforeVisual=structuredClone(state.cursorDraft);
vmctx.addCursorPoint({clientX:100,clientY:700},1);
vmctx.previewCursorPoint({clientX:300,clientY:720},1);
assert.equal(state.pages.get(1).div.children.filter(e=>e.cls==='pdf-spacing-ghost').length,4);
assert.deepEqual(state.cursorDraft,beforeVisual);
vmctx.addCursorPoint({clientX:500,clientY:700},1); // exceeds page
assert($('cursorSpacingConfirm').disabled);
vmctx.addCursorPoint({clientX:300,clientY:700},2); // wrong page
assert($('cursorSpacingConfirm').disabled);
vmctx.addCursorPoint({clientX:300,clientY:710},1);
assert(!$('cursorSpacingConfirm').disabled);
vmctx.cancelVisualSpacing();assert.deepEqual(state.cursorDraft,beforeVisual);assert(!$('cursorGuideCountTools').hidden);
vmctx.startVisualSpacing('new');vmctx.addCursorPoint({clientX:100,clientY:700},1);vmctx.addCursorPoint({clientX:300,clientY:710},1);vmctx.confirmVisualSpacing();
assert.deepEqual(state.cursorDraft.filter(p=>p.y===.7).map(p=>p.x),[.1,.3,.5,.7]);
assert.deepEqual(state.cursorDraft.filter(p=>p.y!==.7),beforeVisual);
// The one line-guide workflow supports visual spacing; remove standalone button.
assert(!html.includes('Place balls by spacing'));assert(!src.includes('prepareVisualNewLine'));
vmctx.startCursorGuide();vmctx.addCursorPoint({clientX:150,clientY:800},2);vmctx.addCursorPoint({clientX:750,clientY:800},2);$('cursorGuideCount').value='3';vmctx.startVisualSpacing('new');
vmctx.addCursorPoint({clientX:200,clientY:800},2);vmctx.addCursorPoint({clientX:400,clientY:810},2);vmctx.confirmVisualSpacing();
assert.deepEqual(state.cursorDraft.filter(p=>p.page===2&&p.y===.8).map(p=>p.x),[.2,.4,.6]);

// Existing group preview can change anchor and gap without altering notation.
Object.assign(state,{cursorDraft:structuredClone(groupSource),cursorRhythmConfig:null,cursorGuideCountPending:null,cursorGuides:[],cursorAlignment:null});
vmctx.deselectPlacement();vmctx.selectPlacementPoint(1,{ctrlKey:true});vmctx.selectPlacementPoint(3,{shiftKey:true});
vmctx.startVisualSpacing('group');beforeVisual=structuredClone(state.cursorDraft);
vmctx.addCursorPoint({clientX:250,clientY:400},1);vmctx.previewCursorPoint({clientX:400,clientY:400},1);vmctx.addCursorPoint({clientX:400,clientY:400},1);
assert.deepEqual(state.cursorDraft,beforeVisual);assert(!$('cursorSpacingConfirm').disabled);
vmctx.confirmVisualSpacing();assert.deepEqual(state.cursorDraft.map(p=>p.x),[.1,.25,.4,.55,.8]);
assert.deepEqual(geometryOnly(state.cursorDraft),geometryOnly(beforeVisual));
vmctx.deselectPlacement();vmctx.selectPlacementPoint(2,{});
const movedDot=state.pages.get(1).div.children.find(x=>x.dataset.point==='3'),dragListeners={};
movedDot.addEventListener=(k,f)=>dragListeners[k]=f;movedDot.removeEventListener=(k)=>delete dragListeners[k];movedDot.setPointerCapture=()=>{};
vmctx.dragCursorDot(movedDot,{button:0,clientX:400,clientY:400,pointerId:7,preventDefault(){},stopPropagation(){}},2);
dragListeners.pointermove({clientX:430,clientY:450,altKey:false});dragListeners.pointerup({stopPropagation(){}});
assert.equal(state.cursorDraft[2].x,.43);assert.equal(state.cursorDraft[2].y,.4);assert.equal(state.cursorDraft[2].time,groupSource[2].time);
// v1.11: default guideline lock, explicit Alt override, each group row
// stays on its own guideline. Synthetic pointer handlers use actual app code.
const dragAt=(index,start,finish,opts={})=>{
 const point=state.cursorDraft[index],d=state.pages.get(point.page).div.children.find(e=>e.dataset.point===String(index+1)),calls={};
 d.addEventListener=(k,f)=>calls[k]=f;d.removeEventListener=k=>delete calls[k];d.setPointerCapture=()=>{};
 vmctx.dragCursorDot(d,{button:0,clientX:start[0],clientY:start[1],pointerId:9,preventDefault(){},stopPropagation(){},...opts},index);
 calls.pointermove({clientX:finish[0],clientY:finish[1],altKey:!!opts.altKey});calls.pointerup({stopPropagation(){}});
};
dragAt(2,[430,400],[440,480],{altKey:true});assert.equal(state.cursorDraft[2].x,.44);assert.equal(state.cursorDraft[2].y,.48);assert.equal(state.cursorDraft[2].time,groupSource[2].time);
dragAt(2,[440,480],[450,700]);assert.equal(state.cursorDraft[2].y,.48); // no nearby guide: lock to current height instead of jumping rows
const multiRows=[{page:1,x:.2,y:.2,time:0,rhythmBeats:1},{page:1,x:.4,y:.201,time:1,rhythmRest:true},{page:1,x:.25,y:.65,time:2,rhythmBeats:.5},{page:2,x:.7,y:.8,time:3,rhythmTempo:100}];
const guides=[{page:1,y:.2,start:.1,end:.7,explicit:true},{page:1,y:.65,start:.1,end:.8,explicit:true},{page:2,y:.8,start:.2,end:.9,explicit:true}];
Object.assign(state,{cursorDraft:structuredClone(multiRows),cursorGuides:guides,cursorRhythmNeedsGenerate:false,cursorRhythmConfig:null,cursorDirty:false,cursorGuideCountPending:null});
vmctx.deselectPlacement();for(const i of [0,1,2,3])vmctx.selectPlacementPoint(i,{ctrlKey:true});
dragAt(0,[200,200],[250,400]);
assert.deepEqual(state.cursorDraft.map(p=>p.x),[.25,.45,.3,.75]);assert.deepEqual(state.cursorDraft.map(p=>p.y),[.2,.2,.65,.8]);
assert.deepEqual(state.cursorDraft.map(({x,y,...r})=>r),multiRows.map(({x,y,...r})=>r));
assert.match($('cursorGroupStatus').textContent,/4 selected/);
dragAt(0,[250,200],[250,310],{altKey:true}); // pure vertical multi drag must commit
assert.deepEqual(state.cursorDraft.map(p=>p.y),[.31,.31,.76,.91]);assert.deepEqual(state.cursorDraft.map(p=>p.x),[.25,.45,.3,.75]);
assert.deepEqual(state.cursorDraft.map(({x,y,...r})=>r),multiRows.map(({x,y,...r})=>r));
const edge=plan.dragCursorGroup(multiRows,[0,2,3],9,9,guides,true);assert(edge.ok);assert.deepEqual(edge.points.filter((p,i)=>i!==1).map(p=>p.y),[.4,.85,1]);assert.equal(edge.points[3].x,1);
const blocked=plan.dragCursorGroup([{page:1,x:.2,y:.2},{page:1,x:.4,y:.2},{page:1,x:.3,y:.4}],[0,1],.1,.2,[],true);
assert(!blocked.ok);
vmctx.setCursorPass('rhythm');assert($('cursorBoundaryTools').hidden);assert($('cursorVisualSpacingTools').hidden);
assert(!state.pages.get(1).div.children.some(e=>e.cls?.startsWith('pdf-cursor-boundary')||e.cls==='pdf-spacing-ghost'));
assert.deepEqual(state.markers,markers);
console.log('PASS: soft global/row reference lines, outside placement and repeat spacing, visual count/group preview, cancel, physical page limits, wrong-page rejection, default drag lock, Alt/free group translation and preserved timing.');
// Swing UI uses the same draft/generate/save path as normal notation.
const {applySwingFeel}=await import('./beta-swing.mjs');
vmctx.applySwingFeel=applySwingFeel;
Object.assign(state,{cursorDraft:[{page:1,x:.2,y:.2,time:0,rhythmBeats:.5},{page:1,x:.4,y:.2,time:.25,rhythmBeats:.5,rhythmRest:true}],cursorRhythmConfig:{bpm:120,start:0,defaultBeats:1},cursorEdit:true,cursorPhase:'rhythm',cursorDirty:false,cursorRhythmNeedsGenerate:false,cursorRepeatPick:null});
$('cursorSwingFeel').value='swing';vmctx.changeSwingFeel(false);
assert.deepEqual(state.cursorDraft.map(p=>p.rhythmBeats),[2/3,1/3]);
assert(state.cursorRhythmNeedsGenerate&&$('cursorSave').disabled);
vmctx.generateRhythmTiming();assert.equal(state.cursorDraft[1].time,.333333);assert(!$('cursorSave').disabled);
assert.equal(state.cursorDraft[1].rhythmRest,true);
console.log('PASS: app Swing control applies timing, preserves rest, requires generation, then enables save.');
// Screenshot-like sequence: same staff y varies a fraction of a percent.
// New points insert horizontally, drag does not cross tiny-Y neighbors,
// and the explicit repair preserves the original timing/rhythm per number.
const jitterRow=[{page:1,x:.1,y:.4,time:0,rhythmBeats:.5},{page:1,x:.3,y:.402,time:.25,rhythmBeats:1},{page:1,x:.5,y:.399,time:.75,rhythmRest:true}];
let inserted=plan.planCursorPoint(jitterRow,{page:1,x:.4,y:.401});
assert(inserted.ok);assert.equal(inserted.index,2);
assert(!plan.dragCursorPoint(jitterRow,0,{page:1,x:.4,y:.4},[],false).ok);
assert(!plan.dragCursorPoint(jitterRow,0,{page:1,x:.4,y:.403},[],true).ok);
assert(plan.dragCursorPoint(jitterRow,0,{page:1,x:.2,y:.401},[],true).ok);
const jitterGroup=plan.dragCursorGroup(jitterRow,[0,1],.5,0,[],false);
assert(jitterGroup.ok);assert(jitterGroup.points[1].x<jitterRow[2].x);
const scrambled=jitterRow.map((p,i)=>({...p,x:[.3,.1,.5][i]}));
const corrected=plan.restoreCursorRowOrder(scrambled,0);
assert(corrected.ok);assert.deepEqual(corrected.points.map(p=>p.x),[.1,.3,.5]);
assert.deepEqual(corrected.points.map(({x,y,...p})=>p),scrambled.map(({x,y,...p})=>p));
assert(!plan.restoreCursorRowOrder([...scrambled,{page:2,x:.1,y:.4,time:2},{...scrambled[0],time:3}],0).ok);
Object.assign(state,{cursorDraft:structuredClone(scrambled),cursorRhythmConfig:null,cursorEdit:true,cursorPhase:'placement',cursorDirty:false,cursorRhythmNeedsGenerate:false,cursorSelected:0,cursorRepeatPick:null,cursorGuideStage:null,boundaryPick:null,visualSpacing:null});
vmctx.repairSelectedRow();assert.deepEqual(state.cursorDraft.map(p=>p.x),[.1,.3,.5]);assert(state.cursorDirty);
assert.deepEqual(state.cursorDraft.map(({x,y,...p})=>p),scrambled.map(({x,y,...p})=>p));
assert(html.includes('id="cursorRepairRow"'));
console.log('PASS: jittered same-row insertion, drag crossing prevention, and real row repair preserves identities and times.');

// v1.13: ordinary + alternate repeats remain attached to stable point identity
// after placement edits, explicit renumbering and insertion/paste/deletion.
const route=[{first:1,firstEnding:3,secondEnding:5,last:5,plays:2},{first:7,last:8,plays:2}];
const routeCfg={bpm:120,start:0,defaultBeats:1,repeats:route};
const navPoints=Array.from({length:10},(_,i)=>({page:i<5?1:2,x:.1+(i%5)*.15,y:i<5?.2:.6,rhythmBeats:1,rhythmRest:i===4}));
const navGenerated=calculateRhythmTimes(navPoints,{...routeCfg,duration:20}).points;
Object.assign(state,{role:'director',cursorEdit:true,cursorPhase:'rhythm',cursorDraft:structuredClone(navGenerated),cursorRhythmConfig:structuredClone(routeCfg),cursorRhythmNeedsGenerate:false,cursorDirty:false,cursorSelected:1,markerEdit:false,dirty:false,savingSync:false,cursorGuides:[],cursorAlignment:null,cursorGuideCountPending:null});
vmctx.setCursorPass('placement');assert.equal(state.cursorPhase,'placement');assert($('cursorTiming').disabled);
vmctx.setCursorPass('timing');assert.equal(state.cursorPhase,'placement');assert.match(toasts.at(-1),/Manual timing/);
const beforeGeometry=structuredClone(state.cursorDraft);
const anchorDot=state.pages.get(1).div.children.find(e=>e.dataset.point==='2'),anchorDrag={};
anchorDot.addEventListener=(k,f)=>anchorDrag[k]=f;anchorDot.removeEventListener=k=>delete anchorDrag[k];anchorDot.setPointerCapture=()=>{};
vmctx.dragCursorDot(anchorDot,{button:0,clientX:250,clientY:200,pointerId:11,preventDefault(){},stopPropagation(){}},1);
anchorDrag.pointermove({clientX:280,clientY:200,altKey:false});anchorDrag.pointerup({stopPropagation(){}});
assert.equal(state.cursorDraft[1].x,.28);assert.deepEqual(state.cursorDraft.map(({x,...p})=>p),beforeGeometry.map(({x,...p})=>p));
assert.deepEqual(state.cursorRhythmConfig.repeats,route);assert(!state.cursorRhythmNeedsGenerate);assert(!$('cursorSave').disabled);
// Explicit page edits keep numbering and time; pure helper verifies no reorder.
const farMove=plan.moveCursorGeometryOnly(state.cursorDraft,1,{page:2,x:.1,y:.1});assert(farMove.ok);assert.equal(farMove.index,1);assert.equal(farMove.points[1].page,2);assert.equal(farMove.points[1].time,state.cursorDraft[1].time);
vm.runInContext('cursorSuppressClickUntil=0',vmctx);
vmctx.addCursorPoint({clientX:460,clientY:200},1);
assert.equal(state.cursorDraft.length,11);
assert.deepEqual(state.cursorRhythmConfig.repeats,[{first:1,firstEnding:4,secondEnding:6,last:6,plays:2},{first:8,last:9,plays:2}]);
assert(state.cursorRhythmNeedsGenerate);assert($('cursorSave').disabled);
const insertedIndex=state.cursorDraft.findIndex(p=>p.time===null);assert.equal(insertedIndex,3);
vmctx.confirm=()=>{throw Error('Deletion of an unanchored ball must not ask to remove a repeat')};
const insertedDot=state.pages.get(1).div.children.find(e=>e.dataset.point===String(insertedIndex+1));
insertedDot.oncontextmenu({preventDefault(){},stopPropagation(){}});
assert.equal(state.cursorDraft.length,10);assert.deepEqual(state.cursorRhythmConfig.repeats,route);
vmctx.confirm=()=>true;
vmctx.beginCopyLine();vmctx.pickCopyLine(1);vmctx.beginPasteLine();
vmctx.handleLinePick({clientX:100,clientY:400},1);vmctx.handleLinePick({clientX:800,clientY:400},1);vmctx.cancelLinePick();
assert.equal(state.cursorDraft.length,15);
assert.deepEqual(state.cursorRhythmConfig.repeats,[{first:1,firstEnding:3,secondEnding:10,last:10,plays:2},{first:12,last:13,plays:2}]);
assert(state.cursorRhythmNeedsGenerate);
vmctx.movePlannedCursor(1,2);
assert.equal(state.cursorRhythmConfig.repeats[0].first,2); // stable original start follows explicit reorder
const priorFailed=structuredClone(state.cursorDraft),priorRoutes=structuredClone(state.cursorRhythmConfig.repeats);
vmctx.movePlannedCursor(2,3); // would cross the ending anchor: reject atomically
assert.deepEqual(state.cursorDraft,priorFailed);assert.deepEqual(state.cursorRhythmConfig.repeats,priorRoutes);
const firstEndingIndex=state.cursorRhythmConfig.repeats[0].firstEnding;
vmctx.confirm=()=>false;
assert(!vmctx.deletePlannedCursor(firstEndingIndex));assert.deepEqual(state.cursorDraft,priorFailed);assert.deepEqual(state.cursorRhythmConfig.repeats,priorRoutes);
let promptText='';vmctx.confirm=t=>(promptText=t,true);
assert(vmctx.deletePlannedCursor(firstEndingIndex));assert.match(promptText,/remove only/);assert.equal(state.cursorRhythmConfig.repeats.length,1);
assert.deepEqual(state.cursorRhythmConfig.repeats,[{first:11,last:12,plays:2}]);assert(state.cursorRhythmNeedsGenerate);
vmctx.setCursorPass('rhythm');vmctx.generateRhythmTiming();assert(!state.cursorRhythmNeedsGenerate);assert(!$('cursorSave').disabled);

// Jump anchors share the remapper. A missing jump anchor fails until the
// requested scoped removal is explicit; independent repeat survives.
const sourceCoda={repeats:[{first:0,last:1,plays:2}],coda:{segno:2,toCoda:3,ds:5,coda:7}};
const oldSource=Array.from({length:8},(_,i)=>({id:i})),nextSource=[...oldSource.slice(0,3),{id:'new'},...oldSource.slice(3)];
assert.deepEqual(plan.remapCursorStructure(sourceCoda,plan.cursorIdentityMap(oldSource,nextSource),9).coda,{segno:2,toCoda:4,ds:6,coda:8});
const withoutSegno=oldSource.filter((_,i)=>i!==2),mapping=plan.cursorIdentityMap(oldSource,withoutSegno);
assert(!plan.remapCursorStructure(sourceCoda,mapping,7).ok);
assert.deepEqual(plan.remapCursorStructure(sourceCoda,mapping,7,{removeCoda:true}),{ok:true,repeats:sourceCoda.repeats,coda:null});
console.log('PASS: repeat-aware placement, geometry/timing preservation, insert/delete/paste stable anchors, explicit reorder guard, narrowly scoped anchor removal, manual timing lock, regenerated saving and D.S. anchor remap.');

// Dotted-quarter triplet uses a distinct glyph but the same quarter-beat duration.
Object.assign(state,{cursorDraft:[{page:1,x:.2,y:.2,time:1,rhythmBeats:null},{page:1,x:.4,y:.2,time:1.5,rhythmBeats:1}],cursorRhythmConfig:{bpm:120,start:1,defaultBeats:1},cursorEdit:true,cursorPhase:'rhythm',cursorDirty:false,cursorRhythmNeedsGenerate:false,cursorRepeatPick:null});
vmctx.renderCursorPoints();
let tripletDot=state.pages.get(1).div.children.find(x=>x.attrs['aria-label']?.startsWith('Edit rhythm point 1'));
tripletDot.onclick({stopPropagation(){}});
let tripletOption=$('rhythmPalette').children.find(x=>x.cls==='rhythm-palette-grid').children.find(x=>x.attrs['aria-label']==='Dotted quarter triplet (1 beat) note');
assert(tripletOption);assert(tripletOption.innerHTML.includes('>3</text>'));assert(tripletOption.innerHTML.includes('cx="22"'));
tripletOption.onclick();assert.equal(state.cursorDraft[0].rhythmBeats,1);assert.equal(state.cursorDraft[0].rhythmNotationKind,DOTTED_QUARTER_TRIPLET);
vmctx.generateRhythmTiming();assert.equal(state.cursorDraft[1].time,1.5);
vmctx.updateRhythmConfig('defaultBeats',DOTTED_QUARTER_TRIPLET);assert.equal(state.cursorRhythmConfig.defaultBeats,1);
vmctx.setRhythmPoint(1,{rhythmBeats:1});assert.equal(state.cursorDraft[1].rhythmNotationKind,null);
vmctx.generateRhythmTiming();
const dottedPlan=rhythmPlan(state.cursorDraft,state.cursorRhythmConfig),dottedPoints=state.cursorDraft.map(({time,page,x,y})=>({time,page,x,y}));
assert.equal(dottedPlan.values[0][0],1);assert(!JSON.stringify(dottedPlan).includes(DOTTED_QUARTER_TRIPLET));
const context=vmctx.meterStorageContext();assert(dottedMeta.saveDottedMetadata(localStorage,context,dottedPlan,dottedPoints,state.cursorRhythmConfig,state.cursorDraft));
state.cursorPoints=dottedPoints;state.cfg={cursorRhythm:dottedPlan};state.cursorDraft=null;state.cursorEdit=false;state.cursorDirty=false;
vmctx.toggleCursorEdit();assert.equal(state.cursorDraft[0].rhythmNotationKind,DOTTED_QUARTER_TRIPLET);assert.equal(state.cursorRhythmConfig.defaultNotationKind,DOTTED_QUARTER_TRIPLET);assert.notEqual(state.cursorDraft[1].rhythmNotationKind,DOTTED_QUARTER_TRIPLET);
const copiedDotted=plan.copyCursorLine(state.cursorDraft,0);assert(copiedDotted.ok);assert.equal(copiedDotted.beats[0].rhythmNotationKind,DOTTED_QUARTER_TRIPLET);
const pastedDotted=plan.pasteCursorLine(state.cursorDraft,copiedDotted,{page:2,x:.1,y:.3},{page:2,x:.8,y:.3});assert(pastedDotted.ok);assert(pastedDotted.points.some(p=>p.page===2&&p.rhythmNotationKind===DOTTED_QUARTER_TRIPLET));
const shiftedDotted=dottedPoints.map(p=>({...p,time:p.time+2}));const shiftedDottedPlan=shiftRhythmPlan(dottedPlan,shiftedDotted,2);
assert.equal(dottedMeta.restoreDottedMetadata(localStorage,context,shiftedDottedPlan,shiftedDotted,restoreRhythmPlan(shiftedDottedPlan,shiftedDotted)).draft[0].rhythmNotationKind,DOTTED_QUARTER_TRIPLET);
assert(rhythmNotation(1,true,DOTTED_QUARTER_TRIPLET).svg.includes('>3</text>'));
console.log('PASS: dotted triplet actual palette selection, distinct note/rest glyph, numeric quarter-beat timing, default inheritance, explicit quarter override, copied line, save/reopen and shifted version metadata.');
