import assert from 'node:assert/strict';
import {createBulkSync,manualCandidates,eligibleTarget} from './beta-bulk-sync.mjs';
import {buildCatalogue} from './beta-core.mjs';
const files=[
 {id:'master123',name:'01 Song (full).mp3',mimeType:'audio/mpeg'},
 {id:'target123',name:'02 Different BT.mp3',mimeType:'audio/mpeg'},
 {id:'other123',name:'03 Other track.mp3',mimeType:'audio/mpeg'},
 {id:'pdf123',name:'Score.pdf',mimeType:'application/pdf'},
 {id:'pdf456',name:'Other score.pdf',mimeType:'application/pdf'},
];
const workspace={format:'DT Music Trainer Cloud Workspace',folders:[{id:1,name:'Rock'},{id:2,name:'Alternate folder'}],files:files.map((f,i)=>({id:String(i),driveFileId:f.id,name:f.name,folderId:i===1?2:1,...(i===2?{linkedPdfId:'4'}:{})}))};
const catalogue=buildCatalogue(files,workspace);
const master=catalogue.byId.get('master123'),target=catalogue.byId.get('target123'),other=catalogue.byId.get('other123');
const cfg={pdfId:'pdf123',markers:[{time:1,page:1,progress:.3},{time:12,page:2,progress:.5}],startPage:1,endPage:2,startTime:0,endTime:15};
const entries={master123:cfg};
assert.deepEqual(manualCandidates(catalogue,new Set([master.id]),'different alternate').tracks.map(t=>t.id),[target.id]);
assert.deepEqual(manualCandidates(catalogue,new Set([master.id,target.id]),'different').tracks,[]);
assert.equal(eligibleTarget(master,target,cfg,catalogue,entries),'Different title, folder or instrument');
assert.equal(eligibleTarget(master,target,cfg,catalogue,entries,{manual:true}),'');
assert.equal(eligibleTarget(master,other,cfg,catalogue,entries,{manual:true}),'Different linked PDF');
assert.equal(eligibleTarget(master,{id:'missing123'},cfg,catalogue,entries,{manual:true}),'Audio unavailable');
assert.equal(eligibleTarget(master,master,cfg,catalogue,entries,{manual:true}),'Master track');
assert.equal(eligibleTarget(master,target,cfg,catalogue,{...entries,target123:{pdfId:'pdf456'}},{manual:true}),'Different linked PDF');

// Exercise actual createBulkSync dialog entry point using minimal DOM and fake authenticated server.
class Elem{
 constructor(tag){this.tag=tag;this.children=[];this.value='';this.disabled=false;this.checked=false;this.isConnected=true;this.attrs={};this.textContent='';this.validity={valid:true};}
 append(...nodes){for(const n of nodes){this.children.push(n);if(this.tag==='select'&&!this.value)this.value=n.value;}}
 replaceChildren(...n){this.children=n;}
 setAttribute(k,v){this.attrs[k]=v;}
 focus(){}
}
globalThis.document={createElement:tag=>new Elem(tag)};
globalThis.Option=class {constructor(text,value){this.textContent=text;this.value=value;this.children=[];this.attrs={};}};
let root,confirmCount=0,saveCalls=[],messages=[];
globalThis.confirm=()=>{confirmCount++;return true};
const state={role:'director',account:'qa',catalogue,pro:{entries:structuredClone(entries)}};
let freshEntries=structuredClone(entries);
const authClient={session:true,catalogue:async()=>({files,workspace,pro:{entries:structuredClone(freshEntries)}}),sync:async(id,entry,expected)=>{saveCalls.push({id,entry,expected});freshEntries[id]=entry;return {entries:structuredClone(freshEntries)}}};
const bulk=createBulkSync({state,authClient,fetchMedia:async()=>{throw Error('unexpected media request')},showDialog:(_title,nodes)=>{root=new Elem('root');root.append(...nodes)},closeDialog:()=>{root=null},renderLibrary:()=>{},toast:m=>messages.push(m),refreshCounts:()=>{}});
const all=(node=root)=>[node,...node.children.flatMap(x=>all(x))];
const find=(predicate)=>all().find(predicate);
bulk.reviewAfterSave(master,[]);assert(root,'zero automatic matches still opens review');
find(e=>e.textContent==='+ Add track manually').onclick();
const search=find(e=>e.attrs['aria-label']==='Search authorised audio tracks');
search.value='other track';search.oninput();
assert.equal(find(e=>e.attrs['aria-label']==='Add '+other.name).disabled,true);
search.value='different';search.oninput();
find(e=>e.attrs['aria-label']==='Add '+target.name).onclick();
assert(!find(e=>e.attrs['aria-label']==='Add '+target.name),'added target removed from search');
const targetDelay=find(e=>e.attrs['aria-label']==='Delay seconds for '+target.name);
assert.equal(targetDelay.value,'','manual add requires reviewed delay, not assumed zero');
targetDelay.value='2';targetDelay.oninput();
const save=find(e=>e.attrs['aria-label']==='Save sync for '+target.name);
assert(!save.disabled);
await save.onclick();
assert.equal(saveCalls.length,1);assert.equal(saveCalls[0].id,target.id);assert.deepEqual(saveCalls[0].entry.markers.map(m=>m.time),[3,14]);assert.deepEqual(state.pro.entries.master123,cfg);
assert.equal(confirmCount,0); // single newly synced target: explicit Save action.
// Existing mapping must be unchecked, and replacement explicitly confirmed.
bulk.reviewAfterSave(master,[]);find(e=>e.textContent==='+ Add track manually').onclick();find(e=>e.attrs['aria-label']==='Add '+target.name).onclick();
const include=find(e=>e.attrs['aria-label']==='Include '+target.name);assert(!include.checked);
include.checked=true;include.onchange();const existingSave=find(e=>e.attrs['aria-label']==='Save sync for '+target.name);
await existingSave.onclick();assert.equal(confirmCount,1);assert.equal(saveCalls.length,2);
// A conflicting PDF appears after review: fresh recheck skips writing.
bulk.reviewAfterSave(master,[]);find(e=>e.textContent==='+ Add track manually').onclick();find(e=>e.attrs['aria-label']==='Add '+target.name).onclick();
const includeAgain=find(e=>e.attrs['aria-label']==='Include '+target.name);includeAgain.checked=true;includeAgain.onchange();
freshEntries.target123={...freshEntries.target123,pdfId:'pdf456'};
await find(e=>e.attrs['aria-label']==='Save sync for '+target.name).onclick();assert.equal(saveCalls.length,2);assert(find(e=>e.textContent==='Changed elsewhere — skipped'));
console.log('PASS: authorized name/path search, manual nonmatching audio, self/duplicate exclusion, explicit PDF mismatch, no-sibling post-save dialog, delay input and actual save, overwrite confirmation, fresh conflict skip');
