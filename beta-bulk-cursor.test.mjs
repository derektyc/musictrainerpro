import assert from 'node:assert/strict';
import {createBulkSync,proposeCursorCopy} from './beta-bulk-sync.mjs';
import {cursorReuseOffset} from './beta-cursor.mjs';
import {buildCatalogue} from './beta-core.mjs';
const files=[
{id:'master123',name:'Example (full).wav',mimeType:'audio/wav'},
{id:'backing123',name:'Example (bt click).wav',mimeType:'audio/wav'},
{id:'manual123',name:'Alternate filename.wav',mimeType:'audio/wav'},
{id:'existing123',name:'Example (bt no click).wav',mimeType:'audio/wav'},
{id:'unsynced123',name:'Example (full without vocals).wav',mimeType:'audio/wav'},
{id:'wrong123',name:'Different score.wav',mimeType:'audio/wav'},
{id:'pdf123',name:'Score.pdf',mimeType:'application/pdf'},
{id:'pdf456',name:'Other.pdf',mimeType:'application/pdf'}];
const workspace={format:'DT Music Trainer Cloud Workspace',folders:[],files:files.map((f,i)=>({id:String(i),driveFileId:f.id,name:f.name,...(i<6?{linkedPdfId:i===5?'7':'6'}:{})}))};
const catalogue=buildCatalogue(files,workspace);
const master=catalogue.byId.get('master123'),backing=catalogue.byId.get('backing123'),manual=catalogue.byId.get('manual123'),existing=catalogue.byId.get('existing123'),unsynced=catalogue.byId.get('unsynced123'),wrong=catalogue.byId.get('wrong123');
const cfg={pdfId:'pdf123',markers:[{time:1,page:1,progress:.3},{time:12,page:2,progress:.5}],startPage:1,endPage:2,startTime:0,endTime:15,cursorPoints:[{time:1,page:1,x:.2,y:.3},{time:5,page:1,x:.6,y:.3}]};
const {cursorPoints,...scroll}=cfg;
const backingMap={...scroll,markers:scroll.markers.map(p=>({...p,time:p.time+2.123})),endTime:18};
const manualMap={...scroll,markers:[{time:3,page:1,progress:.4}],endTime:20};
const existingMap={...backingMap,cursorPoints:[{time:2,page:1,x:.1,y:.1}]};
const entries={master123:cfg,backing123:backingMap,manual123:manualMap,existing123:existingMap,wrong123:{...scroll,pdfId:'pdf456'}};
assert(Math.abs(cursorReuseOffset(master,cfg,backing,backingMap)-2.123)<1e-9);
assert.equal(cursorReuseOffset(master,cfg,manual,manualMap),null);
assert.throws(()=>proposeCursorCopy(cfg,backingMap,99));assert.throws(()=>proposeCursorCopy(cfg,{...backingMap,endTime:3},0));assert.throws(()=>proposeCursorCopy(cfg,backingMap,0,3));const newMap=proposeCursorCopy(cfg,null,2,18);assert.deepEqual(newMap.markers,[]);assert.deepEqual(newMap.cursorPoints.map(p=>p.time),[3,7]);assert.equal(newMap.pdfId,'pdf123');assert.throws(()=>proposeCursorCopy(cfg,entries.wrong123,0));
class Elem{
 constructor(tag){this.tag=tag;this.children=[];this.value='';this.disabled=false;this.checked=false;this.isConnected=true;this.attrs={};this.textContent='';this.validity={valid:true};}
 append(...nodes){for(const n of nodes){this.children.push(n);if(this.tag==='select'&&!this.value)this.value=n.value;}}
 replaceChildren(...n){this.children=n;}
 setAttribute(k,v){this.attrs[k]=v;}
 focus(){}
}
globalThis.document={createElement:tag=>new Elem(tag)};globalThis.Option=class{constructor(text,value){this.textContent=text;this.value=value;this.children=[];this.attrs={}}};
let root,saveCalls=[],messages=[],confirms=[];globalThis.confirm=m=>{confirms.push(m);return true};
const state={role:'director',account:'qa',catalogue,pro:{entries:structuredClone(entries)}};let freshEntries=structuredClone(entries);
const authClient={session:true,catalogue:async()=>({files,workspace,pro:{entries:structuredClone(freshEntries)}}),sync:async(id,entry,expected)=>{saveCalls.push({id,entry,expected});freshEntries[id]=entry;return {entries:structuredClone(freshEntries)}}};
const bulk=createBulkSync({state,authClient,fetchMedia:async()=>{throw Error('unexpected media request')},showDialog:(_title,nodes)=>{root=new Elem('root');root.append(...nodes)},closeDialog:()=>{root=null},renderLibrary:()=>{},toast:m=>messages.push(m),refreshCounts:()=>{}});
const all=(node=root)=>[node,...node.children.flatMap(x=>all(x))];const find=p=>all().find(p);const field=(label)=>find(e=>e.attrs['aria-label']===label);
bulk.open([master],{cursorOnly:true});assert(root);assert(field('Include '+backing.name).checked);assert(!field('Include '+existing.name).checked);assert(!field('Include '+unsynced.name).disabled);assert(!field('Include '+unsynced.name).checked);assert(!field('Delay seconds for '+backing.name));assert(!find(e=>e.textContent==='Detect backing-track delays'));
find(e=>e.textContent==='+ Add track manually').onclick();const search=field('Search authorised audio tracks');search.value='different score';search.oninput();assert(field('Add '+wrong.name).disabled);search.value='alternate';search.oninput();field('Add '+manual.name).onclick();assert(!field('Delay seconds for '+manual.name));assert(field('Include '+manual.name).checked);
await find(e=>e.textContent==='Save All Ready (2)').onclick();assert.equal(saveCalls.length,2);assert.deepEqual(state.pro.entries.master123,cfg);assert.deepEqual(state.pro.entries.backing123.markers,backingMap.markers);assert.deepEqual(state.pro.entries.manual123.markers,manualMap.markers);assert.deepEqual(state.pro.entries.manual123.cursorPoints,cfg.cursorPoints);assert.deepEqual(state.pro.entries.backing123.cursorPoints,cfg.cursorPoints);assert.deepEqual(state.pro.entries.existing123,existingMap);assert(confirms[0].includes('All scroll sync lines remain unchanged'));
bulk.open([master,existing],{cursorOnly:true});const checkbox=field('Include '+existing.name);checkbox.checked=true;checkbox.onchange();await field('Save Rhythm Guide for '+existing.name).onclick();assert(confirms.at(-1).includes('existing Rhythm Guide'));assert.equal(saveCalls.length,3);assert.deepEqual(state.pro.entries.existing123.markers,existingMap.markers);
bulk.open([master,existing],{cursorOnly:true});const changed=field('Include '+existing.name);changed.checked=true;changed.onchange();freshEntries.existing123={...freshEntries.existing123,endTime:22};await field('Save Rhythm Guide for '+existing.name).onclick();assert.equal(saveCalls.length,3);assert(find(e=>e.textContent==='Changed elsewhere — skipped'));
// After-save review also omits analysis, and all new selected tracks ready immediately.
bulk.reviewAfterSave(master,[unsynced],true);assert(!find(e=>e.textContent==='Detect backing-track delays'));assert(field('Include '+unsynced.name).checked);await field('Save Rhythm Guide for '+unsynced.name).onclick();assert.equal(saveCalls.length,4);assert.deepEqual(state.pro.entries.unsynced123.cursorPoints,cfg.cursorPoints);assert.deepEqual(state.pro.entries.unsynced123.markers,[]);
state.role='teacher';root=null;bulk.open([master],{cursorOnly:true});assert.equal(root,null);
console.log('PASS: manual cursor-only batch, original timestamps without delay UI/detection, same PDF, missing sync, no overwrite by default, unchanged scroll sync and master, replacement confirmation, concurrency guard and director role');
