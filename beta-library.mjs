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
 const {state,$,drive,exact,fileJson,loadCatalogue,pdfFor,openTrack,idbGet,toast,API,UPLOAD,LEGACY_MANIFEST}=ctx;
 let scope=null,selection=new Map(),busy=false,lastAccount=null,visible=[];
 const key=e=>e.type+':'+e.key;
 const canManage=()=>!!(state.account&&state.library&&state.manifest&&workspaceOK(state.workspace)&&state.token&&state.role!=='student');
 function assertManage(){if(!canManage())throw Error('Teacher Google Drive access and a valid original workspace are required.')}
 function selected(){return [...selection.values()]}
 async function writeWorkspace(mutator){
  assertManage();if(busy)throw Error('Another library update is running');busy=true;render();
  try{
   const meta=await exact(LEGACY_MANIFEST,state.root.id);if(!meta||meta.id!==state.manifest.id)throw Error('Original workspace changed or missing. Refresh first.');
   const w=await fileJson(meta.id);if(!workspaceOK(w))throw Error('Invalid workspace metadata. Nothing changed.');
   const check=await exact(LEGACY_MANIFEST,state.root.id);if(!check||check.id!==meta.id||check.modifiedTime!==meta.modifiedTime)throw Error('Workspace changed on another device. Refresh before continuing.');
   await mutator(w);
   const now=await exact(LEGACY_MANIFEST,state.root.id);if(!now||now.id!==meta.id||now.modifiedTime!==meta.modifiedTime)throw Error('Workspace changed on another device. Refresh and check for any staged uploads before retrying.');
   await drive(UPLOAD+'/files/'+encodeURIComponent(meta.id)+'?uploadType=media&fields=id,modifiedTime',{method:'PATCH',headers:{'Content-Type':'application/json'},body:new Blob([JSON.stringify(w)],{type:'application/json'})});
   selection.clear();await loadCatalogue();toast('Library updated');
  }catch(e){toast(e.message);throw e}
  finally{busy=false;render()}
 }
 async function action(fn){try{await fn()}catch(e){toast(e.message)}}
 function ensureRecord(w,e){if(e.type!=='file')return;let f=state.catalogue.byId.get(e.key);if(!f||!validId(f.id))throw Error('File is no longer available. Refresh library.');if(!w.files.some(x=>x.driveFileId===e.key))fileRecord(w,f,null)}
 function create(){let n=prompt('New folder name');if(n?.trim())action(()=>writeWorkspace(w=>folderCreate(w,scope,n)))}
 function rename(e){let f=e.type==='folder'?model().map.get(e.key):state.catalogue.byId.get(e.key);let n=prompt('Rename '+e.type,f?.name||'');if(n?.trim())action(()=>writeWorkspace(w=>{ensureRecord(w,e);renameItem(w,e,n)}))}
 function editMeta(e,field){let f=state.catalogue.byId.get(e.key);let val=prompt(field==='instrument'?'Instrument (blank = automatic)':'Track version (blank = automatic)',f?.[field]||'');if(val!==null)action(()=>writeWorkspace(w=>{ensureRecord(w,e);w.files.find(x=>x.driveFileId===e.key)[field]=val.trim()}))}
 function model(){return libraryModel(state.catalogue,state.workspace)}
 function move(entries){if(!entries.length)return;let m=model(),opts=[{key:null,name:'Library'},...m.folders.map(f=>({key:f.key,name:m.path(f.key)})).sort(alpha)];let dialog=el('div',null,'library-move-dialog'),select=el('select');select.setAttribute('aria-label','Destination folder');for(let o of opts)select.append(new Option(o.name,o.key??''));let submit=button('Move selected',()=>{let d=select.value||null;dialog.remove();action(()=>writeWorkspace(w=>{entries.forEach(e=>ensureRecord(w,e));moveItems(w,entries,d)}))},'primary');dialog.append(el('b','Choose destination'),select,button('Cancel',()=>dialog.remove()),submit);$('libraryMove').replaceChildren(dialog)}
 function remove(entries){if(!entries.length)return;let w=structuredClone(state.workspace);try{entries.forEach(e=>ensureRecord(w,e));let plan=deletePlan(w,entries);if(!confirm('Move '+plan.assetIds.size+' file(s) to Google Drive Trash and remove '+plan.folderIds.size+' logical folder(s)? This changes the shared original Library. Files can be restored from Drive Trash.'))return;action(()=>writeWorkspace(async fresh=>{entries.forEach(e=>ensureRecord(fresh,e));let p=deletePlan(fresh,entries);if(p.assetIds.size!==plan.assetIds.size||p.folderIds.size!==plan.folderIds.size||[...p.assetIds].some(v=>!plan.assetIds.has(v)))throw Error('Contents changed. Review selection again.');for(let asset of p.assetIds){if(!state.catalogue.byId.has(asset))throw Error('A selected file is outside the available Library. Refresh first.');let meta=await(await drive(API+'/files/'+encodeURIComponent(asset)+'?fields=id,parents,trashed')).json();if(!meta.parents?.includes(state.library.id)||meta.trashed)throw Error('File has moved. Refresh the Library before deleting.')}for(let asset of p.assetIds)await drive(API+'/files/'+encodeURIComponent(asset)+'?fields=id,trashed',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({trashed:true})});applyDelete(fresh,p)}))}catch(e){toast(e.message)}}
 async function upload(items){if(!items.length)return;let valid=items.filter(x=>kind({name:x.file.name,mime:x.file.type}));if(!valid.length){toast('No audio or PDF files selected');return}
 if(!confirm('Upload '+valid.length+' audio/PDF file(s) into '+model().path(scope)+'? Identical names within each logical folder will be skipped.'))return;
 action(()=>writeWorkspace(async w=>{let added=0,skipped=0;for(let {file,path} of valid){let dest=uploadPath(w,scope,path||file.name),name=clean(file.name);
 if(w.files.some(f=>id(f.folderId)===dest&&equalName(f.name,name))||(!dest&&state.catalogue.byId&&[...state.catalogue.byId.values()].some(f=>!w.files.some(r=>r.driveFileId===f.id)&&equalName(f.name,name)))){skipped++;continue}
 let mime=file.type||(name.toLowerCase().endsWith('.pdf')?'application/pdf':'audio/mpeg'),boundary='dtlib_'+crypto.randomUUID().replaceAll('-',''),meta={name,mimeType:mime,parents:[state.library.id]},body=new Blob(['--'+boundary+'\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n'+JSON.stringify(meta)+'\r\n--'+boundary+'\r\nContent-Type: '+mime+'\r\n\r\n',file,'\r\n--'+boundary+'--'],{type:'multipart/related; boundary='+boundary});
 let asset=await (await drive(UPLOAD+'/files?uploadType=multipart&fields=id,name,mimeType,size,parents,modifiedTime',{method:'POST',headers:{'Content-Type':'multipart/related; boundary='+boundary},body})).json();if(!validId(asset.id))throw Error('Drive upload did not return a valid file ID; refresh before retrying.');fileRecord(w,{...asset,size:asset.size??file.size,mimeType:asset.mimeType||mime},dest);added++;$('librarySelection').textContent='Uploaded '+added+' / '+valid.length;
 }toast(added+' uploaded, '+skipped+' already present.')}))
 }
 async function dropItems(e){let entries=[...e.dataTransfer.items].map(x=>x.webkitGetAsEntry?.()).filter(Boolean),result=[];async function visit(entry,prefix){if(entry.isFile){const f=await new Promise((res,rej)=>entry.file(res,rej));result.push({file:f,path:prefix+f.name})}else if(entry.isDirectory){let r=entry.createReader(),batch;do{batch=await new Promise((res,rej)=>r.readEntries(res,rej));for(let x of batch)await visit(x,prefix+entry.name+'/')}while(batch.length)}}if(entries.length){for(let ent of entries)await visit(ent,'')}else result=[...e.dataTransfer.files].map(file=>({file,path:file.name}));return result}
 function navigate(k){scope=k;selection.clear();$('search').value='';render()}
 function refreshBar(){let n=selection.size;$('librarySelection').textContent=n?n+' selected':visible.length+' items';$('libraryBulkMove').disabled=busy||!n;$('libraryBulkDelete').disabled=busy||!n;$('librarySelectAll').disabled=busy||!visible.length;$('libraryClear').disabled=!n;}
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
 row(e,f.kind==='audio'?'♫':'▤',f.name,meta,main,f.kind==='audio'?[button('Instrument',()=>editMeta(e,'instrument')),button('Version',()=>editMeta(e,'trackType'))]:[]);
 if(state.account)idbGet(cacheKey(state.account,f)).then(rec=>{if(rec?.blob&&meta.isConnected)meta.textContent=meta.textContent.replace('Google Drive','Cached in browser')}).catch(()=>{});
 }
 if(!visible.length)rows.append(el('div',state.account?(q?'No matching files or folders in this scope.':'This folder is empty.'):'Connect Google Drive to load your library.','empty'));refreshBar();
 }
 function init(){ $('libraryNewFolder').onclick=create;let up=$('libraryUpload'),folder=$('libraryFolderUpload');$('libraryFilesBtn').onclick=()=>up.click();$('libraryFolderBtn').onclick=()=>folder.click();for(let x of [up,folder])x.onchange=()=>{upload([...x.files].map(file=>({file,path:file.webkitRelativePath||file.name})));x.value=''};let dz=$('libraryDrop');dz.ondragover=e=>{if(canManage()&&!busy){e.preventDefault();dz.classList.add('drag-active')}};dz.ondragleave=()=>dz.classList.remove('drag-active');dz.ondrop=e=>{e.preventDefault();dz.classList.remove('drag-active');if(canManage()&&!busy)action(async()=>upload(await dropItems(e)))};$('librarySelectAll').onclick=()=>{for(let e of visible)selection.set(key(e),e);render()};$('libraryClear').onclick=()=>{selection.clear();render()};$('libraryBulkMove').onclick=()=>move(selected());$('libraryBulkDelete').onclick=()=>remove(selected());}
 return {render,init};
}
