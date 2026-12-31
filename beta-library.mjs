// Original Trainer workspace-compatible library. All asset IDs remain stable.
import {kind,validId,cacheKey,buildCatalogue} from './beta-core.mjs?v=20261229-1';
const id=x=>x==null||x===''?null:String(x);
const alpha=(a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true,sensitivity:'base'});
const clean=s=>{s=String(s||'').trim();if(!s||/[\/\\\0]/.test(s)||s==='.'||s==='..')throw Error('Enter a valid name without slashes.');return s};
const equalName=(a,b)=>String(a).localeCompare(String(b),undefined,{sensitivity:'base'})===0;
export const workspaceOK=w=>w?.format==='DT Music Trainer Cloud Workspace'&&Array.isArray(w.files)&&Array.isArray(w.folders);
export function libraryModel(catalogue,workspace){
 const folders=(workspace?.folders||[]).map(f=>({...f,key:id(f.id),parent:id(f.parentId)})).filter(f=>f.key!=null);
 const map=new Map(folders.map(f=>[f.key,f])),records=new Map((workspace?.files||[]).map(f=>[f.driveFileId,f]));
 const files=[...catalogue.audio,...catalogue.pdfs].map(f=>({...f,parent:map.has(id(records.get(f.id)?.folderId))?id(records.get(f.id).folderId):null,record:records.get(f.id)}));
 const chain=k=>{let p=[],seen=new Set;while(k!=null&&map.has(k)&&!seen.has(k)){seen.add(k);let f=map.get(k);p.unshift(f);k=f.parent}return p};
 const within=(k,scope)=>scope===null||k===scope||chain(k).some(f=>f.key===scope);
 const path=k=>['Library',...chain(k).map(f=>f.name)].join(' / ');
 function visible(scope,q='',instrument=''){
  q=q.trim().toLowerCase();let match=(f,folder)=>!q||[f.name,folder, f.instrument,f.trackType].join(' ').toLowerCase().includes(q);
  return {folders:folders.filter(f=>(q?f.key!==scope&&within(f.parent,scope):f.parent===scope)&&match(f,path(f.parent))).sort(alpha),files:files.filter(f=>(q?within(f.parent,scope):f.parent===scope)&&(!instrument||f.instrument===instrument)&&match(f,path(f.parent))).sort(alpha)};
 }
 return {folders,map,files,chain,within,path,visible};
}
function nextId(items){const n=Math.max(0,...items.map(x=>Number(x.id)).filter(Number.isSafeInteger))+1;if(!Number.isSafeInteger(n))throw Error('No safe record ID available');return n}
function ensureUnique(items,parent,name,exclude=null){if(items.some(x=>id(x.id)!==exclude&&id(x.parentId??x.folderId)===id(parent)&&equalName(x.name,name)))throw Error('This folder already contains an item named '+name)}
export function folderCreate(w,parent,name){
 name=clean(name); if(parent!=null&&!w.folders.some(f=>id(f.id)===id(parent)))throw Error('Destination folder not found');
 ensureUnique(w.folders,parent,name);const f={id:nextId(w.folders),name,parentId:parent==null?null:w.folders.find(x=>id(x.id)===id(parent)).id};w.folders.push(f);return f;
}
export function fileRecord(w,asset,parent){
 let rec=w.files.find(f=>f.driveFileId===asset.id); if(rec)return rec;
 let folder=parent==null?null:w.folders.find(x=>id(x.id)===id(parent));if(parent!=null&&!folder)throw Error('Destination folder not found');
 const t=kind(asset);if(!t)throw Error('Only audio or PDF is supported');
 rec={id:nextId(w.files),name:clean(asset.name),type:t==='audio'?'mp3':'pdf',size:Number(asset.size)||0,mime:asset.mimeType||'',folderId:folder?.id??null,createdAt:Date.now(),driveFileId:asset.id,instrument:'',trackType:'',linkedPdfId:null,pdfStartPage:1,pdfEndPage:1,pdfStartTime:0,pdfEndTime:0,pdfPopupEnabled:true,pdfScrollMode:'simple',pdfCheckpoints:[]};
 ensureUnique(w.files,rec.folderId,rec.name);w.files.push(rec);return rec;
}
export function renameItem(w,entry,name){name=clean(name);const items=entry.type==='folder'?w.folders:w.files;const rec=items.find(f=>entry.type==='folder'?id(f.id)===entry.key:f.driveFileId===entry.key);if(!rec)throw Error('Item not found');ensureUnique(items,rec.parentId??rec.folderId,name,id(rec.id));rec.name=name;}
export function moveItems(w,entries,dest){
 const model=libraryModel({audio:[],pdfs:[]},w);let d=dest==null?null:w.folders.find(x=>id(x.id)===id(dest));if(dest!=null&&!d)throw Error('Destination folder not found');
 const target=d?.id??null;
 // Move selected ancestors only, to preserve nested structures.
 const pickedFolders=new Set(entries.filter(x=>x.type==='folder').map(x=>x.key));
 for(const x of entries){const list=x.type==='folder'?w.folders:w.files;let rec=list.find(f=>x.type==='folder'?id(f.id)===x.key:f.driveFileId===x.key);if(!rec)throw Error('Item not found');
 const par=id(rec.parentId??rec.folderId);if(model.chain(par).some(f=>pickedFolders.has(f.key)))continue;
 if(x.type==='folder'&&dest!=null&&model.within(id(dest),x.key))throw Error('Cannot move a folder into itself or its descendant');
 ensureUnique(list,target,rec.name,id(rec.id));rec[x.type==='folder'?'parentId':'folderId']=target;
 }
}
export function deletePlan(w,entries){
 const model=libraryModel({audio:[],pdfs:[]},w),selected=new Set(entries.filter(x=>x.type==='folder').map(x=>x.key)),folders=w.folders.filter(f=>[...selected].some(s=>model.within(id(f.id),s))),folderIds=new Set(folders.map(f=>id(f.id))),direct=new Set(entries.filter(x=>x.type==='file').map(x=>x.key)),files=w.files.filter(f=>folderIds.has(id(f.folderId))||direct.has(f.driveFileId));
 return {folderIds,assetIds:new Set(files.map(f=>f.driveFileId).filter(validId)),recordIds:new Set(files.map(f=>id(f.id)))};
}
export function applyDelete(w,plan){w.folders=w.folders.filter(f=>!plan.folderIds.has(id(f.id)));w.files=w.files.filter(f=>!plan.recordIds.has(id(f.id)));for(let f of w.files){if(plan.recordIds.has(id(f.linkedPdfId)))f.linkedPdfId=null;}return w}
export function uploadPath(w,scope,path){let cur=scope,parts=String(path).split('/').filter(Boolean);parts.pop();for(let part of parts){part=clean(part);let f=w.folders.find(x=>id(x.parentId)===id(cur)&&equalName(x.name,part));if(!f)f=folderCreate(w,cur,part);cur=id(f.id)}return cur;}
function bytes(n){n=Number(n)||0;return n>=1e9?(n/1e9).toFixed(1)+' GB':n>=1e6?(n/1e6).toFixed(1)+' MB':Math.ceil(n/1024)+' KB'}
function el(tag,s,cls){const n=document.createElement(tag);if(s!=null)n.textContent=s;if(cls)n.className=cls;return n}
function button(s,cb,cls='secondary'){let b=el('button',s,cls);b.type='button';b.onclick=cb;return b}
export function createSongLibrary(ctx){
 const {state,$,drive,exact,fileJson,loadCatalogue,pdfFor,openTrack,idbGet,toast,API,UPLOAD,LEGACY_MANIFEST,authClient,assignResource,downloadResource,matchingVersions,openBulkSync}=ctx;
 let scope=null,selection=new Map(),busy=false,lastAccount=null,visible=[];
 const key=e=>e.type+':'+e.key;
 const canManage=()=>!!(state.account&&state.role==='director'&&state.authSession&&authClient.session&&workspaceOK(state.workspace)&&authClient.supportsManagement);
 function assertManage(){if(!canManage())throw Error('Teacher Google Drive access and a valid original workspace are required.')}
 function selected(){return [...selection.values()]}
 async function action(fn){if(!canManage()){toast('Director access required.');return}if(busy)return;busy=true;render();try{await fn();selection.clear();await loadCatalogue();toast('Library updated')}catch(e){toast(e.message)}finally{busy=false;render()}}
 function payload(entries){return entries.map(x=>({type:x.type,id:x.key}))}
 async function mutate(operation,extra){await authClient.director('libraryMutate',{operation,expectedRevision:state.workspaceRevision,...extra})}
 function model(){return libraryModel(state.catalogue,state.workspace)}
 function create(){let name=prompt('New folder name');if(name?.trim())action(()=>mutate('createFolder',{name,parentId:scope}))}
 function rename(e){let f=e.type==='folder'?model().map.get(e.key):state.catalogue.byId.get(e.key);let name=prompt('Rename '+e.type,f?.name||'');if(name?.trim())action(()=>mutate('rename',{items:payload([e]),name}))}
 function editMeta(e,field){let f=state.catalogue.byId.get(e.key);let value=prompt(field==='instrument'?'Instrument (blank = automatic)':'Track version (blank = automatic)',f?.[field]||'');if(value!==null)action(()=>mutate('metadata',{items:payload([e]),field,value:value.trim()}))}
 function move(entries){if(!entries.length||!canManage())return;let m=model(),opts=[{key:null,name:'Library'},...m.folders.map(f=>({key:f.key,name:m.path(f.key)})).sort(alpha)];let dialog=el('div',null,'library-move-dialog'),select=el('select');select.setAttribute('aria-label','Destination folder');for(let o of opts)select.append(new Option(o.name,o.key??''));let submit=button('Move selected',()=>{let d=select.value||null;dialog.remove();action(()=>mutate('move',{items:payload(entries),parentId:d}))},'primary');dialog.append(el('b','Choose destination'),select,button('Cancel',()=>dialog.remove()),submit);$('libraryMove').replaceChildren(dialog)}
 function remove(entries){if(!entries.length||!canManage())return;try{let plan=deletePlan(state.workspace,entries);for(let e of entries)if(e.type==='file')plan.assetIds.add(e.key);if(!confirm('Move '+plan.assetIds.size+' file(s) to Google Drive Trash and remove '+plan.folderIds.size+' logical folder(s)? This changes the shared original Library.'))return;action(()=>mutate('delete',{items:payload(entries),confirmFileIds:[...plan.assetIds]}))}catch(e){toast(e.message)}}
 async function encode(file){let bytes=new Uint8Array(await file.arrayBuffer()),parts=[];for(let i=0;i<bytes.length;i+=16384)parts.push(String.fromCharCode(...bytes.subarray(i,i+16384)));return btoa(parts.join(''))}
 async function upload(items){if(!items.length||!canManage())return;let valid=items.filter(x=>kind({name:x.file.name,mime:x.file.type}));if(!valid.length){toast('No audio or PDF files selected');return}
 if(valid.some(x=>x.file.size>4*1024*1024)){toast('Beta upload limit is 4 MB per file. Add bigger files directly to the existing Google Drive library.');return}
 if(valid.some(x=>x.path?.includes('/'))){toast('Folder uploads are not supported yet. Select individual files or use Google Drive.');return}
 if(!confirm('Upload '+valid.length+' audio/PDF file(s) into '+model().path(scope)+'?'))return;
 action(async()=>{for(const {file} of valid){await authClient.director('libraryUpload',{name:file.name,mimeType:file.type||(file.name.toLowerCase().endsWith('.pdf')?'application/pdf':'audio/mpeg'),data:await encode(file),parentId:scope,expectedRevision:state.workspaceRevision});const current=await authClient.catalogue();state.workspaceRevision=current.workspaceRevision;state.workspace=current.workspace}});
 }
 async function dropItems(e){let entries=[...e.dataTransfer.items].map(x=>x.webkitGetAsEntry?.()).filter(Boolean),result=[];async function visit(entry,prefix){if(entry.isFile){const f=await new Promise((res,rej)=>entry.file(res,rej));result.push({file:f,path:prefix+f.name})}else if(entry.isDirectory){let r=entry.createReader(),batch;do{batch=await new Promise((res,rej)=>r.readEntries(res,rej));for(let x of batch)await visit(x,prefix+entry.name+'/')}while(batch.length)}}if(entries.length){for(let ent of entries)await visit(ent,'')}else result=[...e.dataTransfer.files].map(file=>({file,path:file.name}));return result}
 function navigate(k){scope=k;selection.clear();$('search').value='';render()}
 function audioSelection(){return selected().filter(e=>e.type==='file').map(e=>state.catalogue.byId.get(e.key)).filter(f=>f?.kind==='audio')}
 function selectMatching(anchor){if(!canManage()||!anchor)return;let matches=matchingVersions(anchor,state.catalogue);selection.clear();for(let f of matches){let e={type:'file',key:f.id};selection.set(key(e),e)}render();toast(matches.length+' matching version(s) selected')}
 function refreshBar(){let n=selection.size;$('librarySelection').textContent=n?n+' selected':visible.length+' items';$('libraryBulkMove').disabled=busy||!n;$('libraryBulkDelete').disabled=busy||!n;$('librarySelectAll').disabled=busy||!visible.length;$('libraryClear').disabled=!n;let count=audioSelection().length;$('libraryMatchVersions').disabled=busy||!count;$('libraryBulkSync').disabled=busy||count<2;}
 function render(){
 let m=model();if(lastAccount!==state.account){lastAccount=state.account;scope=null;selection.clear()}if(scope!=null&&!m.map.has(scope))scope=null;
 let current=$('instrument').value,insts=[...new Set(state.catalogue.audio.map(f=>f.instrument).filter(Boolean))].sort();$('instrument').replaceChildren(new Option('All instruments',''),...insts.map(x=>new Option(x,x)));$('instrument').value=insts.includes(current)?current:'';
 $('audioBadge').textContent=state.catalogue.audio.length+' audio';$('pdfBadge').textContent=state.catalogue.pdfs.length+' PDFs';$('libraryManage').hidden=!canManage();$('libraryBulk').hidden=!canManage();$('libraryDrop').hidden=!canManage();$('search').placeholder='Search '+m.path(scope)+' and subfolders…';
 for(let b of $('libraryManage').querySelectorAll('button,input'))b.disabled=busy;
 let bc=$('libraryBreadcrumb');bc.replaceChildren(button('Library',()=>navigate(null),'linkbtn'));for(let f of m.chain(scope)){bc.append(el('span','›','muted'),button(f.name,()=>navigate(f.key),'linkbtn'))}
 const q=$('search').value,{folders,files}=m.visible(scope,q,$('instrument').value),rows=$('audioRows');rows.replaceChildren();visible=[];
 function row(e,icon,name,meta,main,extra=[]){let div=el('div',null,'library-row'),check=document.createElement('input');check.type='checkbox';check.setAttribute('aria-label','Select '+name);check.checked=selection.has(key(e));check.hidden=!canManage();check.disabled=busy;check.onchange=()=>{if(check.checked)selection.set(key(e),e);else selection.delete(key(e));refreshBar();div.classList.toggle('selected-row',check.checked)};div.classList.toggle('selected-row',check.checked);let detail=el('div',null,'library-row-detail');detail.append(el('b',name),meta);let controls=el('div',null,'actions');controls.append(...main);if(canManage())controls.append(...extra,button('Move',()=>move([e])),button('Rename',()=>rename(e)),button('Delete',()=>remove([e]),'danger'));for(let b of controls.querySelectorAll('button,select'))b.disabled=busy;div.append(check,el('span',icon,'library-icon'),detail,controls);visible.push(e);rows.append(div);return div}
 for(let f of folders){let e={type:'folder',key:f.key};row(e,'📁',f.name,el('small',q?m.path(f.parent):'Folder','muted'),[button('Open',()=>navigate(f.key),'primary')])}
 for(let f of files){let e={type:'file',key:f.id},meta=el('small',[f.kind==='audio'?'Audio':'PDF',bytes(f.size),f.instrument,f.trackType,q?m.path(f.parent):null].filter(Boolean).join(' · ')+' · Google Drive','muted'),main=[];
 if(f.kind==='audio'){let select=el('select');select.setAttribute('aria-label','Score for '+f.name);select.append(new Option('No PDF — audio only',''),...state.catalogue.pdfs.map(p=>new Option(p.folder?p.name+' · '+p.folder:p.name,p.id)));select.value=pdfFor(f);main.push(select,button('Load in Player',()=>openTrack(f,state.catalogue.byId.get(select.value)||null),'primary'))}else main.push(button('Open PDF',()=>openTrack(null,f),'primary'));
 if(f.kind==='audio'&&canManage()){let synced=state.pro.entries?.[f.id]?.markers?.length||f.legacy?.markers?.length;meta.textContent+=' · '+(synced?'Synced':'Not synced');main.push(button('Match versions',()=>selectMatching(f)))}
 if(['director','teacher'].includes(state.role)&&state.authSession)main.push(button('Assign',()=>assignResource(f)));if(state.role==='director'&&state.authSession)main.push(button('Download',()=>downloadResource(f)));row(e,f.kind==='audio'?'♫':'▤',f.name,meta,main,f.kind==='audio'?[button('Instrument',()=>editMeta(e,'instrument')),button('Version',()=>editMeta(e,'trackType'))]:[]);
 if(state.account)idbGet(cacheKey(state.account,f)).then(rec=>{if(rec?.blob&&meta.isConnected)meta.textContent=meta.textContent.replace('Google Drive','Cached in browser')}).catch(()=>{});
 }
 if(!visible.length)rows.append(el('div',state.account?(q?'No matching files or folders in this scope.':'This folder is empty.'):'Sign in to load your library.','empty'));refreshBar();
 }
 function init(){ $('libraryFolderBtn').hidden=true; $('libraryNewFolder').onclick=create;let up=$('libraryUpload'),folder=$('libraryFolderUpload');$('libraryFilesBtn').onclick=()=>up.click();$('libraryFolderBtn').onclick=()=>folder.click();for(let x of [up,folder])x.onchange=()=>{upload([...x.files].map(file=>({file,path:file.webkitRelativePath||file.name})));x.value=''};let dz=$('libraryDrop');dz.ondragover=e=>{if(canManage()&&!busy){e.preventDefault();dz.classList.add('drag-active')}};dz.ondragleave=()=>dz.classList.remove('drag-active');dz.ondrop=e=>{e.preventDefault();dz.classList.remove('drag-active');if(canManage()&&!busy)action(async()=>upload(await dropItems(e)))};$('librarySelectAll').onclick=()=>{for(let e of visible)selection.set(key(e),e);render()};$('libraryClear').onclick=()=>{selection.clear();render()};$('libraryBulkMove').onclick=()=>move(selected());$('libraryBulkDelete').onclick=()=>remove(selected());$('libraryMatchVersions').onclick=()=>selectMatching(audioSelection()[0]);$('libraryBulkSync').onclick=()=>{if(canManage())openBulkSync(audioSelection())};}
 return {render,init};
}
