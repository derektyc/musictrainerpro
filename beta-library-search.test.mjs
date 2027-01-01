import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {libraryModel,librarySyncStatus} from './beta-library.mjs';
import {inferredPdf,songIdentity} from './beta-sync-reuse.mjs';
// Reference title-only search and original PDF inference for parity testing.
function normFolder(f){return String(f||'').normalize('NFKC').trim().toLowerCase().replace(/\s*\/\s*/g,'/')}
const id=x=>x==null||x===''?null:String(x);
const alpha=(a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true,sensitivity:'base'});
function original(catalogue,workspace){
 const folders=(workspace?.folders||[]).map(f=>({...f,key:id(f.id),parent:id(f.parentId)})).filter(f=>f.key!=null);
 const map=new Map(folders.map(f=>[f.key,f])),records=new Map((workspace?.files||[]).map(f=>[f.driveFileId,f]));
 const files=[...catalogue.audio,...catalogue.pdfs].map(f=>({...f,parent:map.has(id(records.get(f.id)?.folderId))?id(records.get(f.id).folderId):null,record:records.get(f.id)}));
 const chain=k=>{let p=[],seen=new Set;while(k!=null&&map.has(k)&&!seen.has(k)){seen.add(k);let f=map.get(k);p.unshift(f);k=f.parent}return p};
 const within=(k,scope)=>scope===null||k===scope||chain(k).some(f=>f.key===scope);
 const path=k=>['Library',...chain(k).map(f=>f.name)].join(' / ');
 function visible(scope,q='',instrument=''){
  q=q.trim().toLowerCase();let match=f=>!q||f.name.toLowerCase().includes(q);
  return {folders:q?[]:folders.filter(f=>f.parent===scope).sort(alpha),files:files.filter(f=>(q?within(f.parent,scope):f.parent===scope)&&(!instrument||f.instrument===instrument)&&match(f)).sort(alpha)};
 }
 return {folders,map,files,chain,within,path,visible};
}
function originalPdf(target,catalogue,entries){
 if(!target||songIdentity(target).version!=='backing')return '';
 const title=songIdentity(target).title;
 const candidates=(catalogue.audio||[]).filter(s=>s.id!==target.id&&songIdentity(s).title===title&&songIdentity(s).version==='full'&&normFolder(s.folder)===normFolder(target.folder));
 let ids=new Set();
 for(let s of candidates){let cfg=entries?.[s.id];let pid=cfg?.markers?.length?cfg.pdfId:s.legacy?.markers?.length?s.linkedPdf:null;if(pid&&catalogue.byId?.get(pid)?.kind==='pdf')ids.add(pid)}
 return ids.size===1?[...ids][0]:'';
}

const q=[],folders=[{id:1,name:'Drums',parentId:null},...Array.from({length:19},(_,i)=>({id:i+2,name:'Grade '+(i+1),parentId:1}))],files=[];
const pdfs=Array.from({length:19},(_,i)=>({id:'pdf'+String(i).padStart(4,'0'),name:'Rockschool Score '+i+'.pdf',kind:'pdf',mimeType:'application/pdf',folder:'Drums / Grade '+(i+1)}));
const audio=Array.from({length:930},(_,i)=>({id:'audio'+String(i).padStart(4,'0'),name:'Rockschool Song '+Math.floor(i/3)+' '+['(full)','(bt click)','(bt no click)'][i%3]+'.mp3',kind:'audio',mimeType:'audio/mpeg',instrument:i%4===0?'Guitar':'Drums',trackType:i%3===0?'Full':'Backing',folder:'Drums / Grade '+(Math.floor(i/3)%19+1)}));
pdfs.forEach((f,i)=>files.push({id:i+1,folderId:i+2,name:f.name,driveFileId:f.id}));audio.forEach((f,i)=>files.push({id:100+i,folderId:Math.floor(i/3)%19+2,name:f.name,driveFileId:f.id}));
const cat={audio,pdfs,byId:new Map([...audio,...pdfs].map(f=>[f.id,f]))},workspace={format:'DT Music Trainer Cloud Workspace',version:2,folders,files},entries={};
for(let i=0;i<audio.length;i+=3)entries[audio[i].id]={pdfId:pdfs[Math.floor(i/3)%19].id,markers:[{time:1,page:1,progress:.5}]};
const queries=['r','ro','roc','rock','rockschool','rockschool song','rockschool song 2','Grade 2','backing','guitar','missing','','SCORE','RocKSCHooL', '  drums  '];
const now=libraryModel(cat,workspace);
const signature=r=>JSON.stringify({folders:r.folders.map(f=>f.key),files:r.files.map(f=>f.id)});
for(let scope of [null,'1','2','11'])for(let query of queries)for(let instrument of ['', 'Guitar','Drums'])assert.equal(signature(now.visible(scope,query,instrument)),signature(original(cat,workspace).visible(scope,query,instrument)),JSON.stringify({scope,query,instrument}));
assert.equal(now.visible(null,'Rockschool').files.length,949);
assert.equal(now.visible(null,'Grade 2').files.length,0,'folder-only match excluded');
assert.equal(now.visible(null,'drums').files.length,0,'instrument and folder metadata excluded');
assert.equal(now.visible(null,'backing').files.length,0,'track type metadata excluded');
assert.equal(now.visible(null,'Grade 2').folders.length,0,'search returns files only');
assert.equal(now.visible('1','').folders.length,19,'clearing search restores normal folder navigation');
assert.equal(now.visible('2','Rockschool').files.length,52,'scope searches actual file names within descendants');
assert.equal(now.visible(null,'Rockschool','Guitar').files.every(f=>f.instrument==='Guitar'),true,'separate instrument filter remains functional');
let t=performance.now();for(let query of queries)original(cat,workspace).visible(null,query);let old=performance.now()-t;
t=performance.now();for(let query of queries)now.visible(null,query);let next=performance.now()-t;
t=performance.now();const oldP=audio.map(f=>originalPdf(f,cat,entries));const oldPdfMs=performance.now()-t;
t=performance.now();const newP=audio.map(f=>inferredPdf(f,cat,entries));const newPdfMs=performance.now()-t;assert.deepEqual(oldP,newP);
entries[audio[0].id].pdfId=pdfs[18].id;assert.equal(inferredPdf(audio[1],cat,entries),pdfs[18].id,'sync updates reflected immediately');
console.log('949 entries: 180 scoped/instrument/keyword parity comparisons passed. Title-only search and ordering match reference.');
console.log('15 queries from rebuild on each keystroke',old.toFixed(2),'ms; indexed snapshot',next.toFixed(2),'ms. PDF inference 930 tracks',oldPdfMs.toFixed(2),'ms →',newPdfMs.toFixed(2),'ms. CPU only, no browser render.');

// Explicitly check saved scroll/cursor independence, alternate PDF, missing
// score and legacy fallback; selecting an empty Pro map never resurrects legacy sync.
const testTrack={id:'audio0000',linkedPdf:'pdf0000',legacy:{markers:[{time:1,page:1,progress:.5}]}};
const savedMarker=[{time:1,page:1,progress:.5}],savedCursor=[{time:1,page:1,x:.2,y:.3}];
const sync=(entry,pdf='pdf0000')=>librarySyncStatus(testTrack,pdf,cat,entry?{audio0000:entry}:{});
assert.deepEqual(sync(null),{scroll:true,cursor:false});
assert.deepEqual(sync({pdfId:'pdf0000',markers:savedMarker,cursorPoints:savedCursor}),{scroll:true,cursor:true});
assert.deepEqual(sync({pdfId:'pdf0000',markers:savedMarker,cursorPoints:[]}),{scroll:true,cursor:false});
assert.deepEqual(sync({pdfId:'pdf0000',markers:[],cursorPoints:savedCursor}),{scroll:false,cursor:true});
assert.deepEqual(sync({pdfId:'pdf0000',markers:[]}),{scroll:false,cursor:false});
assert.deepEqual(sync({pdfId:'pdf0000',markers:savedMarker,cursorPoints:savedCursor},'pdf0001'),{scroll:false,cursor:false});
assert.deepEqual(sync({pdfId:'pdf0000',markers:savedMarker,cursorPoints:savedCursor},''),{scroll:false,cursor:false});
assert.deepEqual(sync({pdfId:'pdf0001',markers:savedMarker,cursorPoints:savedCursor}),{scroll:true,cursor:false});
assert.deepEqual(sync({pdfId:'pdf0000',markers:savedMarker,cursorPoints:[{time:null,page:1,x:.2,y:.3}]}),{scroll:true,cursor:false});
console.log('PASS: independent scroll/cursor badges, matching PDF, explicit clear, legacy fallback and invalid cursor protection.');
