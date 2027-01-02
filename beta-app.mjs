import {applySwingFeel} from './beta-swing.mjs?v=1.13';
import {createSongbook} from './beta-songbook.mjs?v=1.9';
import {boundaryPair,normaliseBounds,lineOverride,effectiveBounds,changeBounds} from './beta-cursor-bounds.mjs?v=1.9';
import {saveDottedMetadata,restoreDottedMetadata} from './beta-dotted-metadata.mjs?v=1.13';
import {saveVoltaMetadata,restoreVoltaMetadata} from './beta-volta-metadata.mjs?v=1.13';
import {TEMPO_UNITS,normaliseMeter,meterInfo,meterAt,quarterTempo,printedTempo,detectScoreMarkings,saveMeterMetadata,restoreMeterMetadata} from './beta-score-meter.mjs?v=1.9';
import {rhythmLineMarkers,rhythmScrollAt} from './beta-rhythm-scroll.mjs?v=1.7';
import {createScoreCache,scoreRevisionKey} from './beta-score-cache.mjs?v=1.1';
import {RHYTHM_VALUES,RHYTHM_CHOICES,rhythmChoice,DOTTED_QUARTER_TRIPLET,calculateRhythmTimes,rhythmNotation,rhythmPlan,restoreRhythmPlan,shiftRhythmPlan,repeatOrder,fitRhythmTempo,isAlternateRepeat} from './beta-cursor-rhythm.mjs?v=1.13';
import {alignCursorStart} from './beta-cursor-offset.mjs?v=20261231-24';
import {cursorPoseAt,cursorTrailAt} from './beta-cursor-animation.mjs?v=1.9';
import {createCursorDraft,pendingCursorIndex,cursorDraftProgress,planCursorPoint,planSpacedCursorPoint,moveCursorGeometry,cursorGuideAt,makeCursorGuide,inferCursorGuides,setCursorDraftTime,moveCursorDraftPoint,validateCursorDraft,copyCursorLine,pasteCursorLine,moveCursorGroup,spaceCursorGroup,visualSpacingAnchors,visualSpaceCursorGroup,moveCursorGeometryOnly,dragCursorGroup,dragCursorPoint,restoreCursorRowOrder,cursorIdentityMap,cursorReorderMap,cursorAnchorReferences,remapCursorStructure} from './beta-cursor-plan.mjs?v=1.13';
import {normaliseCursorPoints,shiftCursorPoints,findCursorReuseTargets} from './beta-cursor.mjs?v=20261231-23';
import {createPlayerSearch} from './beta-player-search.mjs?v=1.7';
import {createInkHistory,isInkUndoShortcut,createInkUndoHold} from './beta-ink-history.mjs?v=20261231-21';
import {createManagement} from './beta-management.mjs?v=20261231-15';
import {createSyncReuse,inferredPdf} from './beta-sync-reuse.mjs?v=1.7';
import {createBulkSync,matchingVersions} from './beta-bulk-sync.mjs?v=1.13';
import {createSongLibrary} from './beta-library.mjs?v=1.7';
import {ROOT_NAME,LIBRARY_NAME,LEGACY_MANIFEST,PRO_MANIFEST,validId,driveQuote,clamp,seconds,formatTime,normaliseMarkers,buildCatalogue,selectMarkers,defaultLoop,setLoopA,setLoopB,cacheKey} from './beta-core.mjs?v=20261229-1';
import {createAuthClient} from './auth-client.mjs?v=1.1';
const authClient=createAuthClient();
const scoreCache=createScoreCache();let currentScoreKey=null;
const $=id=>document.getElementById(id),audioEl=$('audio'),score=$('scoreview');
const PUBLIC_CLIENT_ID='19844780595-pfas3r99o39m679oabln8p2uehm0deek.apps.googleusercontent.com';
const DRIVE_SCOPE='https://www.googleapis.com/auth/drive.file',API='https://www.googleapis.com/drive/v3',UPLOAD='https://www.googleapis.com/upload/drive/v3';
const PDF_VERSION='6.5.438',PDF_BASE='https://cdn.jsdelivr.net/npm/pdfjs-dist@'+PDF_VERSION+'/';
const DB='dt-mtp-pro-media-v1',STORE='media';
const safely=(fn,otherwise)=>{try{return fn()}catch{return otherwise}};
function preferredZoom(value){const v=Number(value);return Number.isFinite(v)&&v>=25&&v<=175?Math.round(v/5)*5:80}
const prefs={zoom:preferredZoom(safely(()=>localStorage.getItem('dt-mtp-player-zoom-v1'),null)),dark:safely(()=>localStorage.getItem('dt-mtp-dark-score')==='1',false),mode:'jump',cursor:safely(()=>localStorage.getItem('dt-mtp-score-cursor')!=='0',true)};
const state={role:'guest',authSession:false,legacyTeacher:false,token:null,expiry:0,account:null,root:null,library:null,catalogue:{audio:[],pdfs:[],linked:0,byId:new Map()},manifest:null,workspace:null,pro:{format:'DT Music Trainer Pro Sync Workspace',version:1,entries:{}},proFile:null,view:'home',local:false,track:null,pdf:null,markers:[],cursorPoints:[],cursorEdit:false,cursorDirty:false,cursorShiftPending:false,cursorDraft:null,cursorTimedDraft:[],cursorPhase:"placement",cursorSelected:-1,cursorAlignment:null,cursorGuides:[],cursorGuideStage:null,cursorGuideStart:null,cursorRhythmConfig:null,cursorRhythmNeedsGenerate:false,cursorRepeatPick:null,cursorAutoBefore:null,cfg:{},markerEdit:false,dirty:false,auto:true,mode:'jump',zoom:prefs.zoom,full:false,fullSyncOpen:false,drawMode:false,inkTool:'red',inkSize:1,inkStrokes:new Map(),inkGesture:null,scrubbing:false,scrubDirty:false,scrubPointer:null,loop:false,a:0,b:0,countIn:false,countToken:0,rate:1,doc:null,loadingTask:null,pdfObserver:null,pages:new Map(),audioURL:null,pdfToken:0,loadToken:0,activePage:1,lastPos:null,jumpFrame:0,manualPage:1,cacheUse:[],renderQueue:[],activeRenders:0,raf:0};
const inkHistory=createInkHistory();
const inkUndoHold=createInkUndoHold({undo:()=>undoInk(),canContinue:()=>state.view==='player'&&state.role==='director'&&state.drawMode&&!state.markerEdit&&!state.cursorEdit&&!!state.doc&&inkHistory.canUndo&&!$('modal').childElementCount&&!document.hidden&&isInkUndoShortcut({key:'z',ctrlKey:true,target:document.activeElement})});
let dbPromise=null,pdfPromise=null,mediaAbort=null;
let timelineButtons=[],activeTimelineMarker=-1,markerDigits='',markerDigitTimer=0;
function text(id,msg){$(id).textContent=String(msg)}
function toast(msg){$('toast').innerHTML='';const div=document.createElement('div');div.className='toast';div.textContent=msg;$('toast').appendChild(div);setTimeout(()=>div.remove(),3000)}
function btn(label,action,cls='secondary'){const b=document.createElement('button');b.textContent=label;b.className=cls;b.type='button';b.onclick=action;return b}
function node(tag,txt,cls){let e=document.createElement(tag);if(txt!=null)e.textContent=txt;if(cls)e.className=cls;return e}
function showDialog(title,children,allowBackdropClose=true){$('modal').replaceChildren();let outer=node('div',null,'modal'),inner=node('section',null,'dialog');inner.setAttribute('role','dialog');inner.setAttribute('aria-label',title);inner.append(node('h2',title),...children);outer.append(inner);outer.onclick=e=>{if(e.target===outer&&allowBackdropClose)closeDialog()};$('modal').append(outer)}
function closeDialog(){$('modal').replaceChildren()}
function status(msg,error=false){text('libStatus',msg);text('homeHint',msg);text('homeStatus',error?'Blocked':state.account?'Connected':'Offline')}
function mediaStatus(msg,error=false){text('mediaStatus',msg);const status=$('mediaStatus');status.style.color=error?'#fda4af':'';status.title=msg;status.classList.toggle('sr-only-player',!error&&/^Ready\b/.test(msg))}
function showView(which,full=state.full){if(['accounts','students','assignments'].includes(which)&&!management.allowed(which))which='home';if(which!=='player'&&state.view==='player'){playerSearch.updateTitle('');stopMedia();}if(state.view!==which)management.clear();state.view=which;state.full=which==='player'&&!!full;applyPlayerLayout();['home','library','player','accounts','students','assignments'].forEach(v=>$(v+'View').hidden=v!==which);document.querySelector('.mainwrap').classList.toggle('player-active',which==='player');for(const v of ['home','library','player','accounts','students','assignments']){let active=which===v,el=$('nav'+v[0].toUpperCase()+v.slice(1));el.classList.toggle('active',active);if(active)el.setAttribute('aria-current','page');else el.removeAttribute('aria-current')}window.scrollTo(0,0)}
function assertConnected(){if(state.role!=='director')throw Error('Teacher Google Drive access required.');if(authClient.configured&&!state.legacyTeacher){if(!state.authSession||!authClient.session)throw Error('Account session expired. Sign in again.');if(state.role!=='teacher')throw Error('Teacher Google Drive access required.');}if(!state.token||Date.now()>=state.expiry)throw Error('Google Drive session expired. Reconnect using your Google account.')}
async function drive(url,options={}){assertConnected();if(!url.startsWith(API+'/')&&!url.startsWith(UPLOAD+'/'))throw Error('Invalid Drive request');const res=await fetch(url,{...options,headers:{Authorization:'Bearer '+state.token,...options.headers},signal:options.signal});if(!res.ok){if(res.status===401){state.token=null;state.expiry=0;status('Google connection expired. Reconnect to open new files.',true);$('connectDrive').textContent='Reconnect Google Drive';$('connectDrive').disabled=false;throw Error('Drive session expired. Reconnect.')}if(res.status===403||res.status===404)throw Error('This Drive file is not available to the connected account. Check its existing app access.');throw Error('Google Drive request failed ('+res.status+').')}return res}
async function list(q){let items=[],next;do{let params=new URLSearchParams({q:'trashed = false and ('+q+')',fields:'nextPageToken,files(id,name,mimeType,size,modifiedTime,md5Checksum,parents,trashed)',spaces:'drive',pageSize:'1000',orderBy:'name'});if(next)params.set('pageToken',next);let response=await drive(API+'/files?'+params);let d=await response.json();items.push(...(d.files||[]));next=d.nextPageToken}while(next);return items}
async function exact(name,parent,mime){let q="name = '"+driveQuote(name)+"'";if(parent){if(!validId(parent))throw Error('Invalid Drive folder');q+=" and '"+driveQuote(parent)+"' in parents"}if(mime)q+=" and mimeType = '"+mime+"'";let hits=await list(q);if(hits.length>1)throw Error('More than one '+name+' found. Resolve the duplicate names in Drive before continuing.');return hits[0]||null}
async function fileJson(id){if(!validId(id))throw Error('Invalid reference');let r=await drive(API+'/files/'+encodeURIComponent(id)+'?alt=media');return r.json()}
function parsePro(d){if(d?.format!=='DT Music Trainer Pro Sync Workspace'||d.version!==1||!d.entries||Array.isArray(d.entries)||typeof d.entries!=='object')throw Error('Pro sync metadata is not recognised. No data was changed.');return d}
async function connectDrive(){if(authClient.session){try{await loadAccountCatalogue()}catch(e){toast(e.message);status(e.message,true)}}else showAccountLogin()}
function showAccountLogin(){
 if(!confirmLeave())return;const form=node('form',null,'file-pick'),email=node('input'),password=node('input'),el=node('label','Email'),pl=node('label','App password');email.type='email';email.required=true;email.autocomplete='username';password.type='password';password.required=true;password.autocomplete='current-password';el.append(email);pl.append(password);
 const remember=node('input');remember.type='checkbox';remember.id='rememberMe';const rl=node('label','Remember me');rl.htmlFor='rememberMe';rl.style.display='flex';rl.style.gap='10px';rl.prepend(remember);const submit=btn('Sign in',()=>{},'primary');submit.type='submit';const error=node('p','','note');form.append(el,pl,rl,error,submit);
 form.onsubmit=async ev=>{ev.preventDefault();submit.disabled=true;let secret=password.value;password.value='';try{if(authClient.session||state.account)await disconnect();const account=await authClient.signIn(email.value,secret,remember.checked);closeDialog();await activateAccount(account)}catch(e){error.textContent=e.message;toast(e.message);status(e.message,true);submit.disabled=false}finally{secret=''}};
 showDialog('Sign in to Music Trainer Pro',[form,node('p','Only use Remember me on a trusted personal device.','note')]);
}
async function activateAccount(account){state.authSession=true;state.role=account.role;state.account=account.email;state.token=null;state.expiry=0;applyAccountRole();text('accountLabel',account.displayName+' · '+account.role);$('disconnect').hidden=false;showView('home');await loadAccountCatalogue()}
function applyAccountRole(){let director=state.role==='director',staff=director||state.role==='teacher',logged=state.authSession&&!!authClient.session;const label=logged?state.role[0].toUpperCase()+state.role.slice(1)+' workspace':'Welcome';
 text('workspaceLabel',label);for(const item of document.querySelectorAll('.kicker.role-kicker'))item.textContent=label;
 $('teacherGoogle').hidden=true;for(const id of ['localButton','libLocal','fullSyncToggle','markerMode','addMarker','saveMarkers','clearMarkers','drawToggle'])if($(id))$(id).hidden=!director;
 $('navPlayer').hidden=!logged;if($('syncSide'))$('syncSide').hidden=!director;if(!director)setFullSyncDrawer(false);if($('navAccounts'))$('navAccounts').hidden=!director;if($('navStudents'))$('navStudents').hidden=!staff;if($('navAssignments'))$('navAssignments').hidden=!staff;if($('navProgress'))$('navProgress').hidden=true;
 text('connectDrive',logged?'Refresh library':'Sign in');text('homeConnect',logged?'Open library':'Sign in');text('disconnect','Sign out');$('disconnect').hidden=!logged;
}
async function loadAccountCatalogue(){
 if(!state.authSession||!authClient.session)throw Error('Sign in again');status('Checking account…');const expected=state.account,expectedRole=state.role;const account=await authClient.verify();if(!state.authSession||state.account!==expected)return;if(account.email!==expected||account.role!==expectedRole){await disconnect();toast('Permissions changed. Sign in again.');return}const data=await authClient.catalogue();if(!state.authSession||!authClient.session||state.account!==expected||authClient.session.email!==expected)return;
 state.role=account.role;state.account=account.email;state.workspace=data.workspace;state.workspaceRevision=data.workspaceRevision;state.catalogue=buildCatalogue(data.files,data.workspace);state.pro=data.pro||{format:'DT Music Trainer Pro Sync Workspace',version:1,entries:{}};state.manifest=null;state.root=null;state.library=null;state.local=false;
 text('accountLabel',account.displayName+' · '+account.role);$('disconnect').hidden=false;applyAccountRole();status(state.catalogue.audio.length+' audio · '+state.catalogue.pdfs.length+' PDFs');text('trackCount',state.catalogue.audio.length);text('pdfCount',state.catalogue.pdfs.length);text('mappedCount',state.catalogue.audio.filter(t=>t.legacy?.markers?.length||state.pro.entries[t.id]?.markers?.length||state.pro.entries[t.id]?.cursorPoints?.length).length);renderLibrary();
}
async function loadCatalogue(){return loadAccountCatalogue()}
function openDB(){if(!('indexedDB'in window))return Promise.reject(Error('Browser cache unavailable'));if(dbPromise)return dbPromise;dbPromise=new Promise((resolve,reject)=>{let request=indexedDB.open(DB,1);request.onupgradeneeded=()=>{let db=request.result;if(!db.objectStoreNames.contains(STORE)){let store=db.createObjectStore(STORE,{keyPath:'key'});store.createIndex('account','account',{unique:false})}};request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error)});return dbPromise}
async function idbGet(key){let db=await openDB();return new Promise((res,rej)=>{let q=db.transaction(STORE,'readonly').objectStore(STORE).get(key);q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error)})}
async function idbPut(o){let db=await openDB();return new Promise((res,rej)=>{let tx=db.transaction(STORE,'readwrite');tx.objectStore(STORE).put(o);tx.oncomplete=res;tx.onerror=()=>rej(tx.error);tx.onabort=()=>rej(tx.error)})}
async function clearAccountCache(account){if(!account)return;try{let db=await openDB();await new Promise((res,rej)=>{let tx=db.transaction(STORE,'readwrite'),cursor=tx.objectStore(STORE).index('account').openCursor(IDBKeyRange.only(account));cursor.onsuccess=()=>{let c=cursor.result;if(c){c.delete();c.continue()}};tx.oncomplete=res;tx.onerror=()=>rej(tx.error)})}catch{}}
async function disconnect(){state.authSession=false;scoreCache.clear();playerSearch.updateTitle('');management.clear();bulkSync.cancel(true);let account=state.account;stopMedia();try{await authClient.signOut()}catch{}state.authSession=false;state.role='guest';state.token=null;state.expiry=0;state.account=null;state.root=null;state.library=null;state.manifest=null;state.workspace=null;state.catalogue={audio:[],pdfs:[],linked:0,byId:new Map()};state.pro={format:'DT Music Trainer Pro Sync Workspace',version:1,entries:{}};state.proFile=null;text('accountLabel','Not signed in');applyAccountRole();status('Signed out.');['trackCount','pdfCount','mappedCount'].forEach(id=>text(id,'—'));renderLibrary();showView('home');await clearAccountCache(account)}
async function fetchVerifiedMedia(file,signal){
 const account=state.account,session=authClient.session?.token;
 function guard(){if(signal?.aborted||!state.authSession||!authClient.session||authClient.session.token!==session||state.account!==account||!file?.id||!state.catalogue.byId.has(file.id))throw Error('Cancelled or resource unavailable.');}
 guard();
 const meta=await authClient.metadata(file.id,signal);guard();if(meta?.id!==file.id)throw Error('Invalid media metadata.');
 const revision=scoreRevisionKey(account,meta),key=revision?cacheKey(account,meta):null;
 let item;if(key)try{item=await idbGet(key)}catch{}guard();
 if(item?.blob instanceof Blob&&item.blob.size===Number(meta.size)){state.cacheUse.push(file.kind+' cached');return {blob:item.blob,key:revision}}
 mediaStatus('Loading '+file.name+' from your private library…');const blob=await authClient.media(file.id,signal,meta);guard();
 if(key)try{await idbPut({key,account,blob,at:Date.now()});guard();state.cacheUse.push(file.kind+' cached in browser')}catch{guard();state.cacheUse.push(file.kind+' in memory only')}
 return {blob,key:revision};
}
async function fetchMedia(file,signal){return (await fetchVerifiedMedia(file,signal)).blob}
async function downloadResource(file){if(state.role!=='director')return;try{let blob=await fetchMedia(file),url=URL.createObjectURL(blob),a=node('a');a.href=url;a.download=file.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),10000)}catch(e){toast(e.message)}}
const management=createManagement({state,authClient,$,node,btn,toast,nav});
function assignResource(file){if(!management.allowed('assignments'))return;if(nav('assignments',false))management.open('assignments',{fileId:file.id})}
function pdfFor(track){let pro=state.pro.entries?.[track.id];if(state.catalogue.byId.get(pro?.pdfId)?.kind==='pdf')return pro.pdfId;if(track.linkedPdf&&!track.suggested)return track.linkedPdf;return inferredPdf(track,state.catalogue,state.pro.entries)||track.linkedPdf||''}
const syncReuse=createSyncReuse({state,$,fetchMedia,localKey,getDuration:duration,renderMarkers,syncToTime,toast});
const bulkSync=createBulkSync({state,authClient,fetchMedia,showDialog,closeDialog,renderLibrary,toast,refreshCounts:()=>text('mappedCount',state.catalogue.audio.filter(t=>t.legacy?.markers?.length||state.pro.entries[t.id]?.markers?.length||state.pro.entries[t.id]?.cursorPoints?.length).length)});
const songLibrary=createSongLibrary({state,$,drive,exact,fileJson,loadCatalogue,pdfFor,openTrack,idbGet,toast,API,UPLOAD,LEGACY_MANIFEST,authClient,assignResource,downloadResource,matchingVersions,openBulkSync:bulkSync.open});
const songbook=createSongbook({state,$,node,btn,showDialog,closeDialog,toast,anchor:()=>captureScoreAnchor(.5),switchTrack:switchSongbookTrack,jumpTo:r=>restoreScoreAnchor({page:r.page,progress:r.y,x:.5,fraction:.5}),paused:()=>audioEl.paused&&!$('playBtn').textContent.startsWith('Count'),session:()=>authClient.session});

function renderLibrary(){songLibrary.render()}
function localDialog(){if(state.role!=='director')return;let form=node('form',null,'file-pick');let a=node('label','Audio (MP3, WAV, M4A…)'),aInput=document.createElement('input');aInput.type='file';aInput.accept='audio/*,.mp3,.wav,.m4a,.ogg,.flac';aInput.id='localAudio';a.append(aInput);let p=node('label','PDF score'),pInput=document.createElement('input');pInput.type='file';pInput.accept='application/pdf,.pdf';pInput.id='localPDF';p.append(pInput);let actions=node('div',null,'actions'),submit=btn('Open files',()=>{},'primary');submit.type='submit';actions.append(btn('Cancel',closeDialog),submit);form.append(a,p,node('p','Files are read locally in your browser. They are not uploaded or added to Google Drive.','note'),actions);form.onsubmit=e=>{e.preventDefault();let af=aInput.files[0],pf=pInput.files[0];if(!af&&!pf){toast('Choose audio or a PDF.');return}closeDialog();openLocal(af,pf)};showDialog('Open local files', [form])}
function stopMedia(){songbook.reset();state.songbookSwitching=false;state.cursorBounds=null;state.boundaryPick=null;state.boundaryStart=null;clearRhythmSelection();clearPlacementSelection();state.cursorGuideCountPending=null;cursorLineClipboard=null;cursorLineMode=null;cursorLineStart=null;currentScoreKey=null;state.syncedMasterId=null;state.syncedMasterRhythm=false;syncReuse.reset();cancelJump();resetScrub();setDrawMode(false,false);state.inkStrokes.clear();inkHistory.reset();state.inkSize=1;refreshInkTools();setFullSyncDrawer(false);setCentreSpace(false);$('syncCrosshair').hidden=true;state.loadToken++;state.pdfToken++;state.countToken++;mediaAbort?.abort();mediaAbort=null;cancelAnimationFrame(state.raf);state.raf=0;audioEl.pause();audioEl.removeAttribute('src');audioEl.load();if(state.audioURL){URL.revokeObjectURL(state.audioURL);state.audioURL=null}state.pdfObserver?.disconnect();state.pdfObserver=null;state.loadingTask?.destroy()?.catch?.(()=>{});state.loadingTask=null;state.doc=null;state.pages.clear();score.replaceChildren();state.markers=[];state.cursorPoints=[];state.cursorEdit=false;state.cursorDirty=false;state.cursorShiftPending=false;cursorStartDrag=null;state.cursorDraft=null;state.cursorTimedDraft=[];state.cursorPhase='placement';state.cursorSelected=-1;state.cursorAlignment=null;state.cursorGuides=[];state.cursorGuideStage=null;state.cursorGuideStart=null;state.cursorRhythmConfig=null;state.cursorRhythmNeedsGenerate=false;state.cursorRepeatPick=null;state.cursorAutoBefore=null;score.classList.remove('cursor-editing');clearMarkerDigits();renderTimelineMarkers();renderCursorPoints();state.dirty=false;state.markerEdit=false;state.loop=false;state.cacheUse=[];state.activePage=1;state.manualPage=1;state.lastPos=null;state.track=null;state.pdf=null}
function confirmLeave(){return !(state.dirty||state.cursorDirty)||confirm('Leave without saving edited '+(state.dirty&&state.cursorDirty?'sync lines and Rhythm Guide points':state.cursorDirty?'Rhythm Guide points':'sync lines')+'?')}
function cfgFor(track,pdf,localKey){let n=track&&pdf?(state.local?safely(()=>JSON.parse(localStorage.getItem(localKey)),null):state.pro.entries?.[track.id]):null;if(n&&(!track||state.local||n.pdfId===pdf.id))return {...n,markers:normaliseMarkers(n.markers)};if(track?.legacy&&pdf&&track.linkedPdf===pdf.id)return {...track.legacy,markers:normaliseMarkers(track.legacy.markers)};return {startPage:1,endPage:0,startTime:0,endTime:0,markers:[]}}
async function openTrack(track,pdf,fullscreen=false){if(state.savingSync){toast('Wait for sync saving to finish.');return}if(!state.authSession||!authClient.session){showAccountLogin();return}if(!confirmLeave())return;stopMedia();state.local=false;state.track=track;state.pdf=pdf;state.cfg=cfgFor(track,pdf);state.markers=state.cfg.markers||[];state.cursorPoints=normaliseCursorPoints(state.cfg.cursorPoints);await openMedia(track?signal=>fetchMedia(track,signal):null,pdf?signal=>fetchVerifiedMedia(pdf,signal):null,fullscreen)}
// Switch just the audio and its particular sync configuration, retaining the open PDF.
async function switchSongbookTrack(track,section,visibleAnchor,nextSection){
 if(!state.authSession||!authClient.session||!audioEl.paused||state.local||!state.doc||!state.pdf||state.cursorDirty||state.dirty||state.cursorEdit||state.markerEdit||state.drawMode||state.savingSync||state.songbookSwitching)return;
 const pdf=state.pdf,doc=state.doc;if(state.catalogue.byId.get(track.id)?.kind!=='audio')return;
 const anchor=visibleAnchor||{page:section.page,progress:section.y,x:.5,fraction:.5};
 const oldTrack=state.track,oldCfg=state.cfg,oldMarkers=state.markers,oldPoints=state.cursorPoints,oldUrl=state.audioURL,oldAuto=state.auto,oldPosition=position();
 cancelCount();cancelJump();resetScrub();resetCursorHop();syncReuse.reset();state.songbookSwitching=true;
 const token=++state.loadToken;mediaAbort?.abort();mediaAbort=new AbortController();const signal=mediaAbort.signal;
 const current=()=>token===state.loadToken&&!signal.aborted&&state.doc===doc&&state.pdf?.id===pdf.id&&!!authClient.session;
 // Keep old audio and mappings until the selected resource is obtained and verified.
 $('playBtn').disabled=true;mediaStatus('Loading '+track.name+'…');
 let newUrl=null;
 try{
  const blob=await fetchMedia(track,signal);if(!current())return;
  const cfg=cfgFor(track,pdf);const markers=normaliseMarkers(cfg.markers||[],Infinity,doc.numPages),points=normaliseCursorPoints(cfg.cursorPoints,Infinity,doc.numPages);
  if(!markers.length&&!points.length){cfg.startPage=section.page;cfg.endPage=nextSection?Math.max(section.page,nextSection.page-(nextSection.y===0?1:0)):doc.numPages}
  state.track=track;state.cfg=cfg;state.markers=markers;state.cursorPoints=points;
  newUrl=URL.createObjectURL(blob);state.audioURL=newUrl;audioEl.src=newUrl;audioEl.load();
  await waitMetadata(token,signal);if(!current())return;
  if(oldUrl)URL.revokeObjectURL(oldUrl);newUrl=null;
  state.cfg.endTime=state.cfg.endTime||duration();state.markers=normaliseMarkers(state.markers,duration(),doc.numPages);state.cursorPoints=normaliseCursorPoints(state.cursorPoints,duration(),doc.numPages);
  state.loop=false;state.a=0;state.b=duration();state.lastPos=null;state.syncedMasterId=null;state.syncedMasterRhythm=false;
  state.cursorDraft=null;state.cursorTimedDraft=[];state.cursorAlignment=null;state.cursorGuides=[];state.cursorSelected=-1;state.cursorRhythmConfig=null;state.cursorRhythmNeedsGenerate=false;state.cursorRepeatPick=null;
  state.auto=oldAuto;audioEl.playbackRate=state.rate;audioEl.preservesPitch=true;audioEl.webkitPreservesPitch=true;
  text('playerTitle',track.name);playerSearch.updateTitle(track.name);mediaStatus('Ready · '+formatTime(duration())+' · '+doc.numPages+' pages');
  setCentreSpace(state.mode==='jump'&&(state.markers.length>0||state.cursorPoints.length>0),true);
  updateLoopUI();renderMarkers();restoreScoreAnchor(anchor);rememberPlayerAnchor(true);updateControls();startFrame();
 }catch(e){
  if(!current())return;
  state.track=oldTrack;state.cfg=oldCfg;state.markers=oldMarkers;state.cursorPoints=oldPoints;state.audioURL=oldUrl;
  if(oldUrl&&newUrl){audioEl.src=oldUrl;audioEl.load();try{await waitMetadata(token,signal);audioEl.currentTime=oldPosition}catch{}}
  mediaStatus('Songbook switch failed: '+e.message,true);restoreScoreAnchor(anchor);renderMarkers();updateControls();throw e;
 }finally{if(newUrl)URL.revokeObjectURL(newUrl);if(current()){state.songbookSwitching=false;renderMarkers();updateControls()}else if(oldUrl)URL.revokeObjectURL(oldUrl)}
}
function localKey(af,pf){return 'dt-mtp-local-sync:'+JSON.stringify([af?.name,af?.size,af?.lastModified,pf?.name,pf?.size,pf?.lastModified])}
async function openLocal(af,pf){if(!confirmLeave())return;stopMedia();state.local=true;state.track=af?{id:'local-audio',name:af.name}:null;state.pdf=pf?{id:'local-pdf',name:pf.name}:null;state.localKey=localKey(af,pf);state.cfg=cfgFor(state.track,state.pdf,state.localKey);state.markers=state.cfg.markers||[];state.cursorPoints=normaliseCursorPoints(state.cfg.cursorPoints);await openMedia(af?async()=>af:null,pf?async()=>({blob:pf,key:null}):null)}
async function openMedia(getAudio,getScore,fullscreen=false){let token=++state.loadToken;mediaAbort=new AbortController();let signal=mediaAbort.signal;state.zoom=prefs.zoom;state.auto=true;state.loop=false;state.rate=1;state.countIn=false;audioEl.playbackRate=1;audioEl.preservesPitch=true;audioEl.webkitPreservesPitch=true;$('speed').value='1';text('playerTitle',state.track?.name||state.pdf?.name||'Practice player');const title=state.track?.name||state.pdf?.name||'Practice player';playerSearch.updateTitle(title);text('playerSubtitle',state.local?'Local playback · no cloud upload':'Private library playback');text('scoreTitle',state.pdf?.name||'Audio-only lesson');text('cacheStatus','');text('duration','0:00');text('cur','0:00');$('seek').value=0;$('seek').max=0;$('seek').disabled=true;$('playBtn').disabled=true;text('pageLabel','Preparing score…');showView('player',fullscreen);applyZoom(state.zoom);applyScoreTheme();setMode(prefs.mode,false);updateLoopUI();renderMarkers();mediaStatus('Preparing audio and score…');score.replaceChildren(node('div','Loading score files…','empty'));
const current=()=>token===state.loadToken&&!signal.aborted;
 const audioJob=(async()=>{if(!getAudio){text('duration','PDF only');return null}const blob=await getAudio(signal);if(!current())return null;state.audioURL=URL.createObjectURL(blob);audioEl.src=state.audioURL;audioEl.load();await waitMetadata(token,signal);if(!current())return null;updateControls();startFrame();return blob})();
 const scoreJob=(async()=>{if(!getScore){score.replaceChildren(node('div','Audio only — no PDF selected.','empty'));text('pageLabel','No PDF selected');return null}const {blob,key}=await getScore(signal);if(!current())return null;await loadPDF(blob,token,key);if(!current())return null;renderMarkers();renderCursorPoints();syncToTime(true);rememberPlayerAnchor(true);updateControls();return blob})();
 const jobs=await Promise.allSettled([audioJob,scoreJob]);if(!current())return;
 const errors=jobs.filter(j=>j.status==='rejected');
 if(errors.length){const message=errors.map(j=>j.reason?.message||'Unable to load media').join('; ');mediaStatus('Unable to open media: '+message,true);toast(message);if(jobs[1].status==='rejected'&&!state.doc)score.replaceChildren(node('div','Unable to open PDF score.','empty'))}
 state.cfg.endPage=clamp(state.cfg.endPage||state.doc?.numPages||1,1,state.doc?.numPages||1);state.cfg.startPage=clamp(state.cfg.startPage||1,1,state.cfg.endPage);state.cfg.endTime=state.cfg.endTime||duration();state.markers=normaliseMarkers(state.markers,duration()||Infinity,state.doc?.numPages||Infinity);state.cursorPoints=normaliseCursorPoints(state.cursorPoints,duration()||Infinity,state.doc?.numPages||Infinity);renderMarkers();renderCursorPoints();
 if(!errors.length)mediaStatus('Ready · '+(state.track?'audio '+formatTime(duration()):'PDF only')+(state.doc?' · '+state.doc.numPages+' pages':''));
 text('cacheStatus',state.local?'Local browser files':state.cacheUse.join(' · '));syncToTime(true);rememberPlayerAnchor(true);updateControls();startFrame();songbook.load();if(!errors.length&&state.role==='director')syncReuse.prepare(jobs[0].value,jobs[1].value,signal)
}
function waitMetadata(token,signal){return new Promise((resolve,reject)=>{let timeout=setTimeout(()=>done(Error('Audio metadata timed out. Check audio format.')),15000);function done(err){clearTimeout(timeout);audioEl.removeEventListener('loadedmetadata',ok);audioEl.removeEventListener('error',bad);signal?.removeEventListener('abort',abort);err?reject(err):resolve()}function abort(){done(Error('Cancelled'))}function ok(){if(token!==state.loadToken||signal?.aborted)return abort();if(!Number.isFinite(audioEl.duration)||audioEl.duration<=0)return done(Error('Unsupported or invalid audio duration'));done()}function bad(){done(Error('Audio format could not be played by this browser.'))}audioEl.addEventListener('loadedmetadata',ok,{once:true});audioEl.addEventListener('error',bad,{once:true});signal?.addEventListener('abort',abort,{once:true});if(signal?.aborted)abort();else if(audioEl.readyState>=1)ok()})}
async function pdfLib(){if(!pdfPromise)pdfPromise=import(PDF_BASE+'legacy/build/pdf.mjs').then(x=>{x.GlobalWorkerOptions.workerSrc=PDF_BASE+'legacy/build/pdf.worker.mjs';return x}).catch(e=>{pdfPromise=null;throw Error('PDF renderer could not load; check browser connection. '+e.message)});return pdfPromise}
async function loadPDF(blob,token,key=null){let bytes=new Uint8Array(await blob.arrayBuffer()),lib=await pdfLib();if(token!==state.loadToken)return;let docToken=++state.pdfToken;let task=lib.getDocument({data:bytes,isEvalSupported:false,enableXfa:false,cMapUrl:PDF_BASE+'cmaps/',cMapPacked:true,standardFontDataUrl:PDF_BASE+'standard_fonts/',wasmUrl:PDF_BASE+'wasm/'});state.loadingTask=task;let doc=await task.promise;if(token!==state.loadToken||docToken!==state.pdfToken){await doc.destroy();return}// Lock each page's true aspect ratio before building the scroll layout. Mixed-size PDFs
// otherwise shift unrelated visible pages as lazy-rendered canvases acquire dimensions.
let aspects=scoreCache.getAspects(key,doc.numPages);if(!aspects){aspects=new Array(doc.numPages+1);for(let start=1;start<=doc.numPages;start+=8){let ids=Array.from({length:Math.min(8,doc.numPages-start+1)},(_,k)=>start+k);await Promise.all(ids.map(async i=>{let page=await doc.getPage(i),vp=page.getViewport({scale:1});aspects[i]=vp.width/vp.height}));if(token!==state.loadToken||docToken!==state.pdfToken)return}scoreCache.putAspects(key,aspects)}
if(token!==state.loadToken||docToken!==state.pdfToken)return;state.doc=doc;currentScoreKey=key;score.replaceChildren();state.pages.clear();for(let i=1;i<=doc.numPages;i++){let ar=aspects[i];let div=node('div',null,'pdfsheet loading');div.dataset.page=String(i);div.style.setProperty('--aspect',ar);let canvas=document.createElement('canvas');canvas.width=1;canvas.height=Math.round(1/ar)||1;canvas.setAttribute('aria-label','Score page '+i);let mark=node('div',null,'pdf-marker');mark.hidden=true;let ink=document.createElementNS(INK_NS,'svg');ink.classList.add('pdf-ink');ink.setAttribute('aria-hidden','true');ink.setAttribute('preserveAspectRatio','none');div.append(canvas,ink,mark);div.onclick=e=>onScoreTap(e,i);div.onpointerdown=e=>beginInk(e,i);div.onpointermove=e=>{moveInk(e,i);previewCursorPoint(e,i)};div.onpointerleave=hideCursorPreview;div.onpointerup=finishInk;div.onpointercancel=finishInk;div.onlostpointercapture=finishInk;score.append(div);let entry={div,canvas,mark,ink,inkHeight:1000/ar,rendered:false,rendering:false};state.pages.set(i,entry);setInkAspect(i,ar)}
state.pdfObserver=new IntersectionObserver(entries=>{entries.filter(e=>e.isIntersecting).forEach(e=>renderPage(Number(e.target.dataset.page),docToken))},{root:score,rootMargin:'350px 0px'});for(let p of state.pages.values())state.pdfObserver.observe(p.div);await renderPage(1,docToken);if(token!==state.loadToken||docToken!==state.pdfToken)return;text('pageLabel','Page 1 / '+doc.numPages);applyZoom(state.zoom);applyScoreTheme()}
async function renderPage(i,docToken=state.pdfToken){let p=state.pages.get(i);if(!p||p.rendered||p.rendering||docToken!==state.pdfToken||!state.doc)return;let doc=state.doc,key=currentScoreKey;p.rendering=true;try{if(scoreCache.draw(key,i,p.canvas)){p.rendered=true;p.div.classList.remove('loading');return}let page=await doc.getPage(i);if(docToken!==state.pdfToken)return;let raw=page.getViewport({scale:1}),scale=Math.min(2.5,1600/raw.width,Math.sqrt(3000000/(raw.width*raw.height))),vp=page.getViewport({scale});p.div.style.setProperty('--aspect',raw.width/raw.height);setInkAspect(i,raw.width/raw.height);p.canvas.width=Math.ceil(vp.width);p.canvas.height=Math.ceil(vp.height);await page.render({canvasContext:p.canvas.getContext('2d'),viewport:vp}).promise;if(docToken!==state.pdfToken)return;scoreCache.put(key,i,p.canvas);p.rendered=true;p.div.classList.remove('loading')}catch(e){if(docToken===state.pdfToken){p.div.classList.remove('loading');p.div.append(node('div','Page '+i+' rendering error: '+e.message,'note'));mediaStatus('Some PDF pages could not render.',true)}}finally{p.rendering=false}}
function duration(){return Number.isFinite(audioEl.duration)?audioEl.duration:0}
function position(){return Number.isFinite(audioEl.currentTime)?audioEl.currentTime:0}
function canPlay(){return !state.songbookSwitching&&!!state.audioURL&&audioEl.readyState>=1&&duration()>0}
function fmt(v){return formatTime(v)}
function updateControls(){songbook.syncControls();let d=duration(),p=position();$('drawToggle').disabled=!state.doc;$('playBtn').disabled=!canPlay();text('playBtn',audioEl.paused?'▶ Play':'Ⅱ Pause');$('seek').disabled=!canPlay();$('seek').max=d||0;if(!state.scrubbing)$('seek').value=p;text('cur',fmt(state.scrubbing?Number($('seek').value):p));text('duration',state.track?fmt(d):state.pdf?'PDF only':'0:00');updateTimelineMarker(p);updateScoreCursor();['rewind','stop','forward','loopBtn','countBtn'].forEach(id=>$(id).disabled=!canPlay());$('prevPage').disabled=!state.doc||state.activePage<=1;$('nextPage').disabled=!state.doc||state.activePage>=state.doc.numPages;$('autoBtn').classList.toggle('pressed',state.auto);text('autoBtn',state.auto?'Auto-sync on':'Auto-sync off');$('countBtn').classList.toggle('pressed',state.countIn);$('countTempoWrap').classList.toggle('hide',!state.countIn)}
function startFrame(){cancelAnimationFrame(state.raf);let last=0;function frame(ts){if(state.view!=='player')return;if(state.loop&&!audioEl.paused&&position()>=state.b-.015)audioEl.currentTime=state.a;if(ts-last>=60){last=ts;updateControls();if(!audioEl.paused)syncToTime(false)}else if(!audioEl.paused){updateScoreCursor();if(rhythmPlaybackRows().length)syncToTime(false)}state.raf=requestAnimationFrame(frame)}state.raf=requestAnimationFrame(frame)}
function resetScrub(){state.scrubbing=false;state.scrubDirty=false;state.scrubPointer=null}
function beginScrub(e){if(!canPlay()||(e.pointerType==='mouse'&&e.button!==0))return;state.scrubbing=true;state.scrubDirty=false;state.scrubPointer=e.pointerId}
function handleSeekInput(e){if(state.scrubbing){state.scrubDirty=true;text('cur',fmt(Number(e.target.value)));return}seekTo(Number(e.target.value),true)}
function finishScrub(e){if(!state.scrubbing||(e?.pointerId!=null&&state.scrubPointer!=null&&e.pointerId!==state.scrubPointer))return;let changed=state.scrubDirty,v=Number($('seek').value);resetScrub();if(changed)seekTo(v,true);else updateControls()}
function seekTo(value,force=false){if(!canPlay())return;resetCursorHop();let v=clamp(seconds(value),0,duration());if(state.loop&&!audioEl.paused)v=clamp(v,state.a,Math.max(state.a,state.b-.03));audioEl.currentTime=v;state.lastPos=null;updateControls();syncToTime(force||true)}
function cancelCount(){state.countToken++;if(audioEl.paused)text('playBtn','▶ Play')}
let clickCtx=null;
function tapClick(accent){try{if(!clickCtx)clickCtx=new (window.AudioContext||window.webkitAudioContext)();clickCtx.resume();let osc=clickCtx.createOscillator(),gain=clickCtx.createGain();osc.type='sine';osc.frequency.setValueAtTime(accent?1000:750,clickCtx.currentTime);gain.gain.setValueAtTime(.09,clickCtx.currentTime);gain.gain.exponentialRampToValueAtTime(.001,clickCtx.currentTime+.04);osc.connect(gain);gain.connect(clickCtx.destination);osc.start();osc.stop(clickCtx.currentTime+.045)}catch{}}
async function togglePlay(){if(!canPlay())return;if(!audioEl.paused){audioEl.pause();cancelCount();updateControls();return}if($('playBtn').textContent.startsWith('Count')){cancelCount();return}if(position()>=duration()-.02)seekTo(state.loop?state.a:0,true);if(state.loop&&(position()<state.a||position()>=state.b))seekTo(state.a,true);let token=++state.countToken;if(state.countIn){let bpm=clamp(Number($('countTempo').value)||120,30,300)*state.rate;for(let i=1;i<=4;i++){if(token!==state.countToken||state.view!=='player')return;text('playBtn','Count '+i+'/4');tapClick(i===1);await new Promise(r=>setTimeout(r,60000/bpm))}}if(token!==state.countToken||state.view!=='player')return;try{await audioEl.play();updateControls();startFrame()}catch(e){toast('Playback could not start: '+e.message);updateControls()}}
function stopPlayback(){cancelCount();audioEl.pause();seekTo(state.loop?state.a:0,true);updateControls()}
function setRate(){state.rate=Number($('speed').value)||1;audioEl.preservesPitch=true;audioEl.webkitPreservesPitch=true;audioEl.playbackRate=state.rate}
function toggleLoop(){if(!canPlay())return;if(state.cursorEdit&&state.cursorPhase==='timing'){toast('A–B loop is disabled during Rhythm Guide timing.');return}state.loop=!state.loop;if(state.loop)Object.assign(state,defaultLoop(position(),duration()));updateLoopUI();if(state.loop&&position()>=state.b)seekTo(state.a,true)}
function setA(v){state.a=setLoopA(v,state.b);if(!audioEl.paused&&position()<state.a)seekTo(state.a,true);updateLoopUI()}
function setB(v){state.b=setLoopB(v,state.a,duration());if(!audioEl.paused&&position()>=state.b)seekTo(state.a,true);updateLoopUI()}
function updateLoopUI(){$('loopControls').classList.toggle('hide',!state.loop);$('loopBtn').classList.toggle('pressed',state.loop);text('loopBtn',state.loop?'A–B loop on':'A–B loop');let d=duration()||1;$('rangeA').max=d;$('rangeB').max=d;$('rangeA').value=state.a;$('rangeB').value=state.b;text('loopInfo','A '+fmt(state.a)+' · B '+fmt(state.b)+' · '+(state.b-state.a).toFixed(1)+'s');let l=state.a/d*100,r=state.b/d*100;$('loopShade').style.left=l+'%';$('loopShade').style.width=Math.max(0,r-l)+'%';$('flagA').style.left=l+'%';$('flagB').style.left=r+'%'}
function applyZoom(v){state.zoom=clamp(Math.round(v/5)*5,25,175);score.style.setProperty('--score-width',state.zoom+'%');$('zoomRange').value=state.zoom;text('zoomValue',state.zoom+'%')}
function setZoom(v,remember=true,anchor=captureScoreAnchor(.5)){resetCursorHop();cancelJump();applyZoom(v);if(remember){prefs.zoom=state.zoom;safely(()=>localStorage.setItem('dt-mtp-player-zoom-v1',String(prefs.zoom)))}state.lastPos=null;refreshEditGuide();if(!restoreScoreAnchor(anchor)&&state.auto)syncToTime(true);rememberPlayerAnchor(true)}
function fitPage(){const anchor=captureScoreAnchor(.5);let p=state.pages.get(anchor?.page||state.activePage);if(!p)return;const r=p.div.getBoundingClientRect(),available=Math.max(1,score.clientHeight-16);const best=clamp(Math.floor((state.zoom*available/Math.max(1,r.height))/5)*5,25,100);setZoom(best,true,anchor)}
function applyScoreTheme(){score.classList.toggle('score-dark',prefs.dark);text('scoreThemeBtn',prefs.dark?'Light theme':'Dark theme');$('scoreThemeBtn').classList.toggle('pressed',prefs.dark);$('scoreThemeBtn').setAttribute('aria-pressed',String(prefs.dark))}
function toggleScoreTheme(){prefs.dark=!prefs.dark;safely(()=>localStorage.setItem('dt-mtp-dark-score',prefs.dark?'1':'0'));applyScoreTheme()}
// Saved Rhythm Guide points drive both ball playback and score scrolling.
let lineCursorElement=null,lineCursorPage=null,lineCursorPose=null,lineCursorTrail=[],lineCursorTime=null,lineCursorTrailFloor=-Infinity;
function clearCursorTrail(){for(const dot of lineCursorTrail)dot.remove();lineCursorTrail=[]}
function resetCursorHop(){lineCursorPose=null;lineCursorTime=null;lineCursorTrailFloor=-Infinity;clearCursorTrail()}
function renderCursorTrail(page,pose,trail){
 // Join recent audio-clock samples with thin, tapering line segments. No
 // repeated ball silhouettes, and no line crosses a different PDF page.
 const rect=page.getBoundingClientRect(),w=rect.width,h=rect.height;
 if(!w||!h||!trail.length){clearCursorTrail();return}
 const pos=p=>({x:Math.max(7,Math.min(w-7,p.x*w)),y:Math.max(7,Math.min(h-7,p.y*h))-p.lift});
 const segs=[];let from=pos(pose);
 for(const p of trail){
  if(p.page!==pose.page)break;
  const to=pos(p),dx=to.x-from.x,dy=to.y-from.y,length=Math.hypot(dx,dy);
  if(length>.2)segs.push({from,dx,dy,length,opacity:p.opacity,scale:p.scale});
  from=to;
 }
 while(lineCursorTrail.length>segs.length)lineCursorTrail.pop().remove();
 for(let i=0;i<segs.length;i++){
  const seg=segs[i];let line=lineCursorTrail[i];
  if(!line){line=node('div',null,'pdf-cursor-trail-line');line.setAttribute('aria-hidden','true');page.append(line);lineCursorTrail.push(line)}
  line.style.left=seg.from.x.toFixed(2)+'px';line.style.top=seg.from.y.toFixed(2)+'px';
  line.style.width=(seg.length+.4).toFixed(2)+'px';line.style.height=(1.1+seg.scale*1.15).toFixed(2)+'px';
  line.style.opacity=String(Math.min(.65,seg.opacity*1.35));
  line.style.transform='translateY(-50%) rotate('+Math.atan2(seg.dy,seg.dx)+'rad)';
 }
}
function cursorReady(){return !!(state.doc&&state.track&&state.pdf&&canPlay())}
function updateScoreCursor(){
 const available=cursorReady(),button=$('scoreCursorBtn');button.disabled=!available;button.setAttribute('aria-pressed',String(prefs.cursor));button.classList.toggle('pressed',prefs.cursor);
 const label=prefs.cursor?'Rhythm Guide on':'Show Rhythm Guide';if(button.textContent!==label)button.textContent=label;
 const timing=state.cursorEdit&&state.cursorPhase==='timing';
 const points=timing?state.cursorTimedDraft:state.cursorShiftPending?state.cursorDraft:state.cursorPoints,time=position();
 const enabled=available&&(prefs.cursor||timing)&&!state.markerEdit&&(!state.cursorEdit||timing);
 const animate=!timing&&!audioEl.paused&&!audioEl.seeking&&!state.scrubbing&&!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
 const pose=enabled?cursorPoseAt(points,time,audioEl.playbackRate||state.rate||1,animate):null;
 const page=pose&&state.pages.get(pose.page);
 if(!page){resetCursorHop();lineCursorElement?.remove();lineCursorPage=null;return}
 if(!lineCursorElement){lineCursorElement=node('div',null,'pdf-playback-cursor');lineCursorElement.setAttribute('aria-hidden','true')}
 const samePage=lineCursorPage===page.div&&lineCursorElement.isConnected;
 if(!samePage){clearCursorTrail();page.div.append(lineCursorElement);lineCursorPage=page.div;lineCursorPose=null;lineCursorTrailFloor=time}
 // Discontinuous audio clock or a mode/seek/pause change starts a new trail.
 if(!animate||lineCursorTime===null||time<lineCursorTime||time-lineCursorTime>.35*Math.max(1,audioEl.playbackRate||state.rate||1)){clearCursorTrail();lineCursorTrailFloor=time}
 lineCursorTime=time;
 // Recompute position from the live audio clock on every animation frame.
 // No queued animation can keep the dot behind its saved timestamp.
 if(!lineCursorPose||pose.x!==lineCursorPose.x||pose.y!==lineCursorPose.y||pose.lift!==lineCursorPose.lift){
  lineCursorElement.style.left='clamp(7px, '+Number((pose.x*100).toFixed(5))+'%, calc(100% - 7px))';
  lineCursorElement.style.top='clamp(7px, '+Number((pose.y*100).toFixed(5))+'%, calc(100% - 7px))';
  lineCursorElement.style.transform='translate(-50%, -50%) translateY('+(-pose.lift)+'px)';
  lineCursorPose=pose;
 }
 if(animate)renderCursorTrail(page.div,pose,cursorTrailAt(points,time,audioEl.playbackRate||state.rate||1,lineCursorTrailFloor,state.cfg?.cursorRhythm?.bpm??null));
 else clearCursorTrail();
}
function toggleScoreCursor(){prefs.cursor=!prefs.cursor;safely(()=>localStorage.setItem('dt-mtp-score-cursor',prefs.cursor?'1':'0'));updateScoreCursor()}
let cursorPreviewElement=null,cursorSuppressClickUntil=0;
function hideCursorPreview(){cursorPreviewElement?.remove();cursorPreviewElement=null}
function cursorGeometry(event,page){const r=state.pages.get(page)?.div.getBoundingClientRect();if(!r||!r.width||!r.height)return null;return {page,x:clamp((event.clientX-r.left)/r.width,0,1),y:clamp((event.clientY-r.top)/r.height,0,1)}}
function placementAllowed(){return state.role==='director'&&state.cursorEdit&&state.cursorPhase==='placement'&&!state.savingSync&&!state.markerEdit&&!state.dirty&&cursorReady()}
function cursorBoundsKey(){return 'dt-mtp-rhythm-bounds-v1:'+JSON.stringify([state.account||'local',state.local?state.localKey:state.pdf?.id])}
function readCursorBounds(){try{return normaliseBounds(JSON.parse(localStorage.getItem(cursorBoundsKey())||'null'))}catch{return normaliseBounds(null)}}
function cursorBounds(){const key=cursorBoundsKey();if(state.cursorBoundsLoadedKey!==key||!state.cursorBounds){state.cursorBoundsLoadedKey=key;state.cursorBounds=readCursorBounds()}return state.cursorBounds}
function setCursorBounds(config){
 state.cursorBounds=config;state.cursorBoundsLoadedKey=cursorBoundsKey();
 try{localStorage.setItem(cursorBoundsKey(),JSON.stringify(config))}catch{toast('Guideline settings are available for this session only.')}
}
function geometryBounds(){return {start:0,end:1}}
function restrictGeometry(g){return {...g,x:clamp(g.x,0,1)}}
function rebuildCursorGuides(){
 const config=cursorBounds();state.cursorGuides=inferCursorGuides(cursorDraft()).map(g=>({...g,...effectiveBounds(config,g)}));
 for(const r of config.rows){state.cursorGuides=state.cursorGuides.filter(g=>g.page!==r.page||Math.abs(g.y-r.y)>.008);state.cursorGuides.push({...r,explicit:true})}
 if(state.cursorAlignment){const b=effectiveBounds(config,state.cursorAlignment);state.cursorAlignment={...state.cursorAlignment,...b,explicit:!!lineOverride(config,state.cursorAlignment)}}
}
function updateBoundary(operation,location,pair){
 const result=changeBounds(cursorBounds(),operation,location,pair,cursorDraft());
 if(!result.ok){toast(result.error);cursorEditorStatus(result.error);return false}
 setCursorBounds(result.bounds);rebuildCursorGuides();renderCursorPoints();return true;
}
function beginBoundaryPick(kind){
 if(!placementAllowed())return;
 clearPlacementSelection();state.cursorGuideCountPending=null;cursorLineMode=null;cursorLineStart=null;state.cursorGuideStage=null;state.cursorGuideStart=null;
 state.boundaryPick=kind;state.boundaryStart=null;renderCursorPoints();
}
function cancelBoundaryPick(){state.boundaryPick=null;state.boundaryStart=null;renderCursorPoints()}
function clearCurrentLineBoundary(){
 if(!placementAllowed())return;const p=cursorDraft()[state.cursorSelected]||state.cursorAlignment;
 if(!lineOverride(cursorBounds(),p)){toast('Select a ball or an aligned line with an override.');return}
 if(updateBoundary('clear-line',p,null))cursorEditorStatus('Line override removed. This line now uses the global guidelines.');
}
function activeCursorGuide(g){
 const row=(state.cursorGuides||[]).filter(r=>r.page===g.page&&Math.abs(r.y-g.y)<=.035).sort((a,b)=>Math.abs(a.y-g.y)-Math.abs(b.y-g.y))[0]||
 ((state.cursorAlignment?.page===g.page&&Math.abs(g.y-state.cursorAlignment.y)<=.045)?state.cursorAlignment:null);
 return row||null;
}
function renderBoundaryControls(editing,placement,canEdit){
 const config=cursorBounds(),show=editing&&placement,global=config.global;
 $('cursorBoundaryTools').hidden=!show;
 for(const id of ['cursorGlobalBounds','cursorGlobalRow'])$(id).disabled=!canEdit||!show;
 $('cursorGlobalRow').disabled=!canEdit||!global;
 $('cursorResetGlobal').disabled=!canEdit||!global;
 $('cursorResetLine').disabled=!canEdit||!lineOverride(config,cursorDraft()[state.cursorSelected]||state.cursorAlignment);
 $('cursorCancelBounds').hidden=!state.boundaryPick;
 text('cursorBoundaryStatus',state.boundaryPick==='global-start'?'Click the left vertical guideline anywhere on the score.':state.boundaryPick==='global-end'?'Click the right vertical guideline.':state.boundaryPick==='global-row'?'Click the staff line to use the global guidelines as optional anchors.':(global?'Global '+(global.start*100).toFixed(1)+'% – '+(global.end*100).toFixed(1)+'%':'No global guidelines')+' · '+config.rows.length+' line override(s).');
 for(const page of state.pages.values())page.div.querySelectorAll('.pdf-cursor-boundary').forEach(e=>e.remove());
 if(!show)return;
 function draw(page,x,y,kind){const bar=node('div',null,'pdf-cursor-boundary '+kind);bar.style.left=x*100+'%';if(y!=null)bar.style.top=y*100+'%';bar.setAttribute('aria-hidden','true');page.div.append(bar)}
 if(global)for(const page of state.pages.values()){draw(page,global.start,null,'global');draw(page,global.end,null,'global')}
 if(state.boundaryPick==='global-end'&&state.boundaryStart!=null)for(const page of state.pages.values())draw(page,state.boundaryStart,null,'preview');
 for(const r of config.rows){const p=state.pages.get(r.page);if(p){draw(p,r.start,r.y,'override');draw(p,r.end,r.y,'override')}}
}
function previewCursorPoint(event,page){
 if(state.visualSpacing){previewVisualSpacing(event,page);return}
 if(!placementAllowed()||state.boundaryPick||cursorLineMode||placementMultiMode||state.cursorDrag||state.cursorGuideStage==='start'){hideCursorPreview();return}
 const g=cursorGeometry(event,page);if(!g){hideCursorPreview();return}
 const guide=state.cursorGuideStage==='end'?state.cursorGuideStart:activeCursorGuide(g);
 if(!guide||guide.page!==page){hideCursorPreview();return}
 const div=state.pages.get(page).div;
 if(!cursorPreviewElement){cursorPreviewElement=node('div',null,'pdf-cursor-preview');cursorPreviewElement.setAttribute('aria-hidden','true')}
 if(cursorPreviewElement.parentNode!==div)div.append(cursorPreviewElement);
 cursorPreviewElement.style.left=g.x*100+'%';cursorPreviewElement.style.top=guide.y*100+'%';
}
function startCursorGuide(){
 if(!placementAllowed())return;state.boundaryPick=null;state.boundaryStart=null;clearPlacementSelection();state.cursorGuideCountPending=null;cursorLineMode=null;cursorLineStart=null;state.cursorGuideStage='start';state.cursorGuideStart=null;state.cursorAlignment=null;renderCursorPoints();cursorEditorStatus('Click the left start of the line, then the right end. No beats are created yet.');
}
let placementSelection=[],placementAnchor=-1,placementMultiMode=false;
function clearPlacementSelection(){placementSelection=[];placementAnchor=-1;placementMultiMode=false;state.visualSpacing=null}
function placementPointSelected(index){return placementSelection.length?placementSelection.includes(index):state.cursorSelected===index}
function placementIndexes(){return placementSelection.length?[...placementSelection]:cursorDraft()[state.cursorSelected]?[state.cursorSelected]:[]}
function placementSelectionAllowed(){return placementAllowed()&&!cursorLineMode&&!state.boundaryPick&&!state.cursorGuideStage&&!state.cursorGuideCountPending&&!state.visualSpacing}
function selectPlacementPoint(index,event={}){
 if(!placementSelectionAllowed()||!cursorDraft()[index])return;
 const modified=event.shiftKey||event.ctrlKey||event.metaKey||placementMultiMode;
 if(modified){
  event.preventDefault?.();
  const previous=placementSelection.length?[...placementSelection]:placementMultiMode?[]:placementIndexes();
  if(event.shiftKey){const first=placementAnchor>=0?placementAnchor:state.cursorSelected>=0?state.cursorSelected:index;placementAnchor=first;placementSelection=Array.from({length:Math.abs(index-first)+1},(_,i)=>Math.min(first,index)+i);if(event.ctrlKey||event.metaKey)placementSelection=[...new Set([...previous,...placementSelection])].sort((a,b)=>a-b)}
  else{placementSelection=previous.includes(index)?previous.filter(i=>i!==index):[...previous,index].sort((a,b)=>a-b);placementAnchor=index}
  state.cursorSelected=placementSelection.includes(index)?index:placementSelection.at(-1)??-1;
 }else{clearPlacementSelection();state.cursorSelected=index;placementAnchor=index}
 const ids=placementIndexes();if(ids.length>1){const xs=ids.map(i=>cursorDraft()[i].x).sort((a,b)=>a-b);$('cursorGroupGap').value=String(Math.max(.1,Number(((xs.at(-1)-xs[0])*100/(xs.length-1)).toFixed(2))))}
 renderCursorPoints();
}
function togglePlacementMulti(){if(!placementSelectionAllowed())return;if(placementMultiMode){clearPlacementSelection()}else{clearPlacementSelection();placementMultiMode=true;state.cursorSelected=-1}renderCursorPoints()}
function deselectPlacement(){clearPlacementSelection();state.cursorSelected=-1;renderCursorPoints()}
function applyGroupSpacing(){
 if(!placementSelectionAllowed())return;const ids=placementIndexes(),result=spaceCursorGroup(cursorDraft(),ids,Number($('cursorGroupGap').value),geometryBounds);
 if(!result.ok){toast(result.error);return}
 commitCursorDraft(result.points,state.cursorSelected,true);cursorEditorStatus('Adjusted spacing of '+ids.length+' balls. Timing and rhythm unchanged.');
}
function dragCursorDot(dot,event,index){
 if(cursorLineMode||state.visualSpacing)return;
 if(!placementAllowed()||state.boundaryPick||state.cursorGuideStage||state.cursorGuideCountPending||event.button!==0)return;
 event.preventDefault();event.stopPropagation();const p=cursorDraft()[index];if(!p)return;
 // Ctrl/Cmd clicks change selection. Shift-click retains range selection.
 // Normal dragging stays horizontally aligned; hold Alt for free positioning.
 const modified=event.ctrlKey||event.metaKey;
 const ids=placementIndexes(),group=ids.length>1&&ids.includes(index)&&!modified;
 const startX=event.clientX,startY=event.clientY,rect=state.pages.get(p.page).div.getBoundingClientRect(),base=cursorDraft();state.cursorDrag=true;let moved=false,groupResult=null,singleResult=null;
 const dots=new Map();
 if(group)for(const page of state.pages.values())for(const element of page.div.querySelectorAll('.pdf-cursor-draft')){const i=Number(element.dataset.point)-1;if(ids.includes(i))dots.set(i,element)}
 const move=e=>{if(modified)return;if(Math.hypot(e.clientX-startX,(e.clientY??startY)-startY)>3)moved=true;if(!moved)return;
  const free=!!(e.altKey??event.altKey),guides=state.cursorGuides||[];
  if(group){groupResult=dragCursorGroup(base,ids,(e.clientX-startX)/rect.width,((e.clientY??startY)-startY)/rect.height,guides,free);if(groupResult.ok)for(const [i,element] of dots){element.style.left=groupResult.points[i].x*100+'%';element.style.top=groupResult.points[i].y*100+'%'}}
  else{const g=cursorGeometry(e,p.page);if(!g)return;singleResult=dragCursorPoint(base,index,g,guides,free);if(singleResult.ok){const point=singleResult.points[index];dot.style.left=point.x*100+'%';dot.style.top=point.y*100+'%'}}
 };
 const cleanup=()=>{state.cursorDrag=false;dot.removeEventListener('pointermove',move);dot.removeEventListener('pointerup',finish);dot.removeEventListener('pointercancel',cancel)};
 const finish=e=>{e.stopPropagation();cursorSuppressClickUntil=Date.now()+250;cleanup();if(!placementAllowed()||cursorDraft()!==base){renderCursorPoints();return}
  if(moved&&group){if(groupResult?.ok&&ids.some(i=>Math.abs(groupResult.points[i].x-base[i].x)>1e-10||Math.abs(groupResult.points[i].y-base[i].y)>1e-10)){commitCursorDraft(groupResult.points,state.cursorSelected,true);cursorEditorStatus('Moved '+ids.length+' balls together. Timing and spacing unchanged.')}else{renderCursorPoints();if(groupResult&&!groupResult.ok)toast(groupResult.error)}}
  else if(moved&&!group){if(singleResult?.ok){commitCursorDraft(singleResult.points,singleResult.index);cursorEditorStatus('Point moved. Its timing and rhythm are unchanged.')}else{renderCursorPoints();if(singleResult)toast(singleResult.error)}}
  else selectPlacementPoint(index,event)
 };
 const cancel=e=>{cleanup();renderCursorPoints()};
 dot.setPointerCapture(event.pointerId);dot.addEventListener('pointermove',move);dot.addEventListener('pointerup',finish);dot.addEventListener('pointercancel',cancel);
}
let cursorLineClipboard=null,cursorLineMode=null,cursorLineStart=null;
function lineCopyAllowed(){return state.role==='director'&&state.cursorEdit&&['placement','rhythm'].includes(state.cursorPhase)&&!state.savingSync&&!state.markerEdit&&!state.dirty&&cursorReady()}
function cancelLinePick(){cursorLineMode=null;cursorLineStart=null;renderCursorPoints()}
function beginCopyLine(){if(!lineCopyAllowed()||!cursorDraft().length)return;clearRhythmSelection();clearPlacementSelection();state.boundaryPick=null;cursorLineMode='copy';cursorLineStart=null;state.cursorGuideCountPending=null;state.cursorGuideStage=null;state.cursorRepeatPick=null;renderCursorPoints()}
function beginPasteLine(){if(!lineCopyAllowed()||!cursorLineClipboard)return;clearRhythmSelection();clearPlacementSelection();state.boundaryPick=null;cursorLineMode='paste-start';cursorLineStart=null;state.cursorGuideCountPending=null;state.cursorGuideStage=null;state.cursorRepeatPick=null;renderCursorPoints()}
function pickCopyLine(index){
 if(cursorLineMode!=='copy'||!lineCopyAllowed())return false;
 const r=copyCursorLine(cursorDraft(),index);if(!r.ok){toast(r.error);return true}
 cursorLineClipboard=r;cursorLineMode=null;cursorLineStart=null;state.cursorSelected=index;renderCursorPoints();cursorEditorStatus('Copied '+r.beats.length+' beats. Choose Paste line and click the destination anchors.');return true
}
function handleLinePick(event,page){
 if(!cursorLineMode||!lineCopyAllowed())return false;
 const g=cursorGeometry(event,page);if(!g)return true;
 if(cursorLineMode==='copy'){const pts=cursorDraft();let nearest=-1,best=.025;for(let i=0;i<pts.length;i++){const p=pts[i];if(p.page!==page)continue;const dist=Math.abs(p.y-g.y);if(dist<best){best=dist;nearest=i}}if(nearest<0)toast('Click a beat on the line you want to copy.');else pickCopyLine(nearest);return true}
 if(cursorLineMode==='paste-start'){cursorLineStart=g;cursorLineMode='paste-end';renderCursorPoints();return true}
 if(!cursorLineStart)return true;
 const cfg=rhythmConfig(),r=pasteCursorLine(cursorDraft(),cursorLineClipboard,cursorLineStart,g,cfg.repeats||[]);
 if(!r.ok){toast(r.error);if(r.error.includes('destination line')||r.error.includes('repeat range')){cursorLineStart=null;cursorLineMode='paste-start';renderCursorPoints()}return true}
 if(!commitCursorDraft(r.points,r.index))return true;
 cursorLineMode='paste-start';cursorLineStart=null;state.cursorRhythmNeedsGenerate=true;
 state.cursorGuides=[...(state.cursorGuides||[]),r.guide];state.cursorAlignment=r.guide;renderCursorPoints();cursorEditorStatus('Pasted '+r.count+' beats. Select the next line’s first and last beat, or choose Done pasting.');return true
}
function repairSelectedRow(){
 if(!lineCopyAllowed()||cursorLineMode||state.cursorRepeatPick||state.boundaryPick||state.visualSpacing||state.cursorGuideStage)return;
 const result=restoreCursorRowOrder(cursorDraft(),state.cursorSelected);
 if(!result.ok){toast(result.error);return}
 if(!confirm('Restore left-to-right numbering for this row? '+result.count+' ball positions will be corrected. Timing and rhythmic values will stay attached to their original numbers.'))return;
 commitCursorDraft(result.points,state.cursorSelected);cursorEditorStatus('Corrected '+result.count+' ball positions. Their numbers, timings and rhythm remain unchanged.');
}
function renderLineCopyTools(editing,canEdit,points){
 const visible=editing&&['placement','rhythm'].includes(state.cursorPhase);
 $('cursorLineTools').hidden=!visible;$('cursorCopyLine').disabled=!canEdit||!points.length;$('cursorRepairRow').disabled=!canEdit||state.cursorSelected<0||!!cursorLineMode||!!state.cursorRepeatPick||!!state.boundaryPick||!!state.visualSpacing||!!state.cursorGuideStage;
 const pasting=cursorLineMode==='paste-start'||cursorLineMode==='paste-end';
 $('cursorPasteLine').disabled=!canEdit||!cursorLineClipboard;$('cursorPasteLine').classList.toggle('pressed',pasting);$('cursorPasteLine').setAttribute('aria-pressed',String(pasting));$('cursorCancelLine').hidden=!cursorLineMode;text('cursorCancelLine',pasting?'Done pasting':'Cancel');
 text('cursorLineStatus',cursorLineMode==='copy'?'Click any beat on the source line.':cursorLineMode==='paste-start'?'Paste active · Click the first beat of the next empty line, or Done pasting.':cursorLineMode==='paste-end'?'Click the last beat on the same page. Paste stays active for the next line.':cursorLineClipboard?cursorLineClipboard.beats.length+' beats copied. Paste to another line as often as needed.':'Copy a line of beats, then paste its spacing and notation on a new line.');
}
function cursorDraft(){return state.cursorDraft??state.cursorPoints}
function cursorEditorStatus(message){text('cursorSaveStatus',message)}
function hasNavigationMarks(){return !!(state.cursorRhythmConfig?.repeats?.length||state.cursorRhythmConfig?.coda)}
function commitCursorDraft(points,selected=state.cursorSelected,keepPlacement=false,edit={}){
 const previous=cursorDraft(),cfg=state.cursorRhythmConfig,structural=previous.length!==points.length||!!edit.indexMap||!!edit.removeRepeats?.length||!!edit.removeCoda;
 // Geometry-only edits preserve the source sequence and number. For insert,
 // delete or explicit reorder, remap each anchor by its original point identity.
 // The configuration is changed only after every anchor and playback route validates.
 if(structural&&cfg){
  if(hasNavigationMarks()){
   const mapped=remapCursorStructure(cfg,edit.indexMap||cursorIdentityMap(previous,points),points.length,edit);
   if(!mapped.ok){toast(mapped.error);cursorEditorStatus(mapped.error);return false}
   if(!repeatOrder(points.length,mapped.repeats,mapped.coda)){const error='That edit would invalidate the repeat or jump order, or exceed 5,000 playback points. Choose another position.';toast(error);cursorEditorStatus(error);return false}
   if(cfg.repeats||mapped.repeats.length)cfg.repeats=mapped.repeats;
   if(mapped.coda)cfg.coda=mapped.coda;else if(cfg.coda)delete cfg.coda;
  }
  if(points.length)state.cursorRhythmNeedsGenerate=true;else{state.cursorRhythmConfig=null;state.cursorRhythmNeedsGenerate=false}
 }
 clearRhythmSelection();state.visualSpacing=null;if(!keepPlacement)clearPlacementSelection();
 // Structural edits change subsequent rhythmic timing; preserve the old times
 // until the user explicitly generates the new sequence. Geometry remains safe.
 if(state.cursorPhase==='placement'&&cfg&&points.length){
  const check=calculateRhythmTimes(points,{...cfg,duration:duration()});
  if(!check.ok||points.some((p,i)=>p.rhythmSkipped===true&&check.points[i].rhythmSkipped===true?false:!Number.isFinite(p.time)||Math.abs(p.time-check.points[i].time)>.00002))state.cursorRhythmNeedsGenerate=true;
 }
 state.cursorDraft=points;state.cursorTimedDraft=points.filter(p=>Number.isFinite(p.time));state.cursorSelected=clamp(selected,-1,points.length-1);state.cursorDirty=true;renderCursorPoints();return true;
}
function deletePlannedCursor(index){
 if(state.role!=='director'||!state.cursorEdit||state.savingSync||state.markerEdit||state.dirty||!cursorReady()||!['placement','timing'].includes(state.cursorPhase)||!cursorDraft()[index])return false;
 if(state.cursorPhase==='timing'&&hasNavigationMarks())return false;
 const previous=cursorDraft(),refs=cursorAnchorReferences(state.cursorRhythmConfig,index);
 if(refs.repeats.length||refs.coda){
  const affected=[...refs.repeats.map(({range:r})=>(isAlternateRepeat(r)?'alternate endings':'repeat')+' #'+(r.first+1)+'–#'+(r.last+1)),...(refs.coda?['D.S. al Coda']:[])];
  if(!confirm('Ball #'+(index+1)+' anchors '+affected.join(' and ')+'. Delete this ball and remove only the indicated '+(affected.length===1?'navigation section':'navigation sections')+'? All other repeats/jumps stay. Cancel to keep the anchor and adjust its position instead.'))return false;
 }
 const next=previous.filter((_,i)=>i!==index);
 if(!commitCursorDraft(next,Math.min(index,next.length-1),false,{removeRepeats:refs.repeats.map(r=>r.number),removeCoda:refs.coda}))return false;
 cursorEditorStatus(state.cursorRhythmConfig&&next.length?'Ball removed. Remaining repeat/jump anchors preserved; regenerate rhythm timings before saving.':'Ball removed. All other timings preserved.');
 return true;
}
function rhythmConfig(){
 if(!state.cursorRhythmConfig)state.cursorRhythmConfig={bpm:120,start:Number.isFinite(cursorDraft()[0]?.time)?cursorDraft()[0].time:0,defaultBeats:1};
 return state.cursorRhythmConfig;
}
function meterStorageContext(){return JSON.stringify([state.account||'local',state.local?state.localKey:state.pdf?.id])}
function rhythmResult(){return calculateRhythmTimes(cursorDraft(),{...rhythmConfig(),duration:duration()})}
function rhythmAllowed(){return state.role==='director'&&state.cursorEdit&&state.cursorPhase==='rhythm'&&!state.savingSync&&!state.markerEdit&&!state.dirty&&cursorReady()}
function rhythmOption(select,value,includeDefault=false,kind=null){
 select.replaceChildren();
 if(includeDefault){let option=document.createElement('option');option.value='';option.textContent='Default';select.append(option)}
 for(const [beats,label,notationKind] of RHYTHM_CHOICES){const option=document.createElement('option');option.value=notationKind||String(beats);option.textContent=label;select.append(option)}
 select.value=value==null?'':kind===DOTTED_QUARTER_TRIPLET&&value===1?kind:String(value);
}
function updateRhythmConfig(key,value){
 if(!rhythmAllowed())return;
 if(key==='defaultBeats'){const choice=rhythmChoice(String(value));rhythmConfig().defaultBeats=choice.rhythmBeats;rhythmConfig().defaultNotationKind=choice.rhythmNotationKind}else rhythmConfig()[key]=value;state.cursorRhythmNeedsGenerate=true;state.cursorDirty=true;renderCursorPoints();
}
// Score meter is not itself a speed change: note values stay quarter-based
// in the saved plan, so 6/8 with dotted-quarter = 80 is stored as quarter = 120.
// Optional display meter/printed beat units are remembered in this browser.
function tempoUnitOptions(select,value){
 select.replaceChildren();
 for(const [unit,label] of TEMPO_UNITS){const o=document.createElement('option');o.value=String(unit);o.textContent=label;select.append(o)}
 select.value=String(value||1);
}
function meterSummary(info){
 const label=TEMPO_UNITS.find(([u])=>u===info.pulse)?.[1]||'note';
 return info.signature+' · '+info.pulses+' '+label.toLowerCase()+(info.pulses===1?' pulse':' pulses')+' per bar';
}
function setBasePrintedTempo(value,unit){
 if(!rhythmAllowed())return;
 const bpm=quarterTempo(value,unit);
 if(bpm===null){toast('Enter a printed tempo in range; its quarter-note equivalent must be 20–400 BPM.');renderCursorPoints();return}
 const cfg=rhythmConfig();cfg.rhythmTempoUnit=unit;updateRhythmConfig('bpm',bpm);
}
function setBaseMeter(value){
 if(!rhythmAllowed())return;
 const meter=normaliseMeter(value);if(!meter){toast('Use a time signature such as 4/4, 3/4 or 6/8.');renderCursorPoints();return}
 rhythmConfig().rhythmMeter=meter;state.cursorDirty=true;renderCursorPoints();
}
function setPointMeter(index,value){
 if(!rhythmAllowed()||!cursorDraft()[index])return;
 const meter=value===''?null:normaliseMeter(value);if(value!==''&&!meter){toast('Use a time signature such as 4/4, 3/4 or 6/8.');renderCursorPoints();return}
 state.cursorDraft=cursorDraft().map((p,i)=>i===index?{...p,rhythmMeter:meter}:p);
 state.cursorDirty=true;renderCursorPoints();
}
function setPointPrintedTempo(index,value,unit){
 if(!rhythmAllowed()||!cursorDraft()[index])return;
 const text=String(value).trim(),bpm=text===''?null:quarterTempo(Number(text),unit);
 if(text!==''&&bpm===null){toast('Tempo must have a quarter-note equivalent of 20–400 BPM.');renderCursorPoints();return}
 setRhythmPoint(index,{rhythmTempo:bpm,rhythmTempoUnit:unit});
}
let scoreMarkingScan=null;
async function readScoreMarkings(pageOverride=null){
 if(!rhythmAllowed())return;
 const doc=state.doc,page=Number.isInteger(pageOverride)?pageOverride:state.activePage||cursorDraft()[state.cursorSelected]?.page||1;
 const request={doc,page,pending:true,token:state.loadToken};scoreMarkingScan=request;renderScoreMarkings(true);
 try{const pdfPage=await doc.getPage(page),content=await pdfPage.getTextContent();
  if(scoreMarkingScan!==request||state.doc!==doc||state.loadToken!==request.token)return;
  Object.assign(request,detectScoreMarkings(content.items||[]),{pending:false});
 }catch(e){if(scoreMarkingScan!==request||state.doc!==doc||state.loadToken!==request.token)return;Object.assign(request,{pending:false,error:true});}
 if(rhythmAllowed())renderScoreMarkings(true);
}
function renderScoreMarkings(canEdit){
 if(scoreMarkingScan&&scoreMarkingScan.doc!==state.doc)scoreMarkingScan=null;
 const output=$('cursorScoreSuggestions'),scan=scoreMarkingScan;
 $('cursorReadScore').disabled=!canEdit||!!(scan?.doc===state.doc&&scan.pending);
 output.replaceChildren();
 if(!scan||scan.doc!==state.doc||scan.token!==state.loadToken){output.append(node('p','Read the visible score page to suggest printed tempo and meter; you choose whether to apply them.','tiny'));return}
 if(scan.pending){output.append(node('p','Reading page '+scan.page+'…','tiny'));return}
 if(scan.error){output.append(node('p','Could not read PDF text. Enter tempo and time signature manually.','tiny'));return}
 if(!scan.tempos.length&&!scan.meters.length){output.append(node('p','Page '+scan.page+': no readable tempo/meter marking found. Scanned scores may need manual entry.','tiny'));return}
 output.append(node('p','Page '+scan.page+' suggestions (review against the score). Click to apply to the draft, or leave unchanged.','tiny'));
 const index=state.cursorSelected;
 const applyAtPoint=canEdit&&index>=0&&selectedRhythmIndexes().length===1&&cursorDraft()[index]?.page===scan.page;
 for(const t of scan.tempos){
  const row=node('div',null,'actions'),unit=TEMPO_UNITS.find(([u])=>u===t.unit)?.[1]||'Quarter note';
  row.append(node('span',unit+' = '+t.bpm+' BPM','tiny'));
  const base=btn('Set starting tempo',()=>setBasePrintedTempo(t.bpm,t.unit));base.disabled=!canEdit;row.append(base);
  if(applyAtPoint)row.append(btn('Set at #'+(index+1),()=>setPointPrintedTempo(index,String(t.bpm),t.unit)));
  output.append(row);
 }
 for(const m of scan.meters){
  const row=node('div',null,'actions');row.append(node('span',m.signature+' time','tiny'));
  const base=btn('Set starting meter',()=>setBaseMeter(m.signature));base.disabled=!canEdit;row.append(base);
  if(applyAtPoint)row.append(btn('Set at #'+(index+1),()=>setPointMeter(index,m.signature)));
  output.append(row);
 }
}
// Selection is editor-only. Never retain indexes after a geometry/order change.
let rhythmSelection=[],rhythmAnchor=-1,rhythmMultiMode=false;
function clearRhythmSelection(){rhythmSelection=[];rhythmAnchor=-1;rhythmMultiMode=false}
function selectedRhythmIndexes(){return rhythmSelection.length?rhythmSelection:cursorDraft()[state.cursorSelected]?[state.cursorSelected]:[]}
function rhythmPointSelected(i){return rhythmSelection.length?rhythmSelection.includes(i):state.cursorSelected===i}
function selectRhythmPoint(index,event={},anchor=null){
 if(!rhythmAllowed()||!cursorDraft()[index])return;
 if(event.shiftKey||event.ctrlKey||event.metaKey||rhythmMultiMode){
  event.preventDefault?.();
  const previous=rhythmSelection.length?[...rhythmSelection]:rhythmMultiMode?[]:selectedRhythmIndexes();
  if(event.shiftKey){
   const first=rhythmAnchor>=0?rhythmAnchor:state.cursorSelected>=0?state.cursorSelected:index;
   rhythmAnchor=first;
   rhythmSelection=Array.from({length:Math.abs(index-first)+1},(_,i)=>Math.min(first,index)+i);
   if(event.ctrlKey||event.metaKey)rhythmSelection=[...new Set([...previous,...rhythmSelection])].sort((a,b)=>a-b);
  }else{
   rhythmSelection=previous.includes(index)?previous.filter(i=>i!==index):[...previous,index].sort((a,b)=>a-b);
   rhythmAnchor=index;
  }
  state.cursorSelected=rhythmSelection.includes(index)?index:rhythmSelection.at(-1)??-1;
  renderCursorPoints();return;
 }
 clearRhythmSelection();rhythmAnchor=index;state.cursorSelected=index;
 if(anchor)openRhythmPalette(index,anchor);else renderCursorPoints();
}
function setRhythmPoints(indexes,values){
 if(!rhythmAllowed())return;
 const selected=new Set(indexes.filter(i=>Number.isInteger(i)&&cursorDraft()[i]));
 if(!selected.size)return;
 if(Object.prototype.hasOwnProperty.call(values,'rhythmBeats')&&!Object.prototype.hasOwnProperty.call(values,'rhythmNotationKind'))values={...values,rhythmNotationKind:null};
 state.cursorDraft=cursorDraft().map((p,i)=>selected.has(i)?{...p,...values}:p);
 state.cursorRhythmNeedsGenerate=true;state.cursorDirty=true;renderCursorPoints();
 if(selected.size>1)cursorEditorStatus('Updated '+selected.size+' selected beats. Generate timings before saving.');
}
function setRhythmPoint(index,values){
 if(!rhythmAllowed()||!cursorDraft()[index])return;
 clearRhythmSelection();state.cursorSelected=index;rhythmAnchor=index;setRhythmPoints([index],values);
}
function hideRhythmPalette(){const p=$('rhythmPalette');p.hidden=true;p.replaceChildren()}
function openRhythmPalette(index,anchor,indexes=[index]){
 if(!rhythmAllowed()||!cursorDraft()[index]||!indexes.length)return;
 renderCursorPoints();
 const palette=$('rhythmPalette'),point=cursorDraft()[index],cfg=rhythmConfig(),targets=[...indexes];
 const apply=values=>setRhythmPoints(targets,values);
 const render=rest=>{palette.replaceChildren();const head=node('div',null,'rhythm-palette-head');head.append(node('b',targets.length>1?targets.length+' beats selected · choose duration':'Point '+(index+1)+' · choose duration'),btn('×',hideRhythmPalette));palette.append(head);const modes=node('div',null,'rhythm-palette-modes');for(const [r,l] of [[false,'Notes'],[true,'Rests']]){const b=btn(l,()=>render(r));b.setAttribute('aria-pressed',String(r===rest));b.classList.toggle('pressed',r===rest);modes.append(b)}palette.append(modes);const grid=node('div',null,'rhythm-palette-grid');for(const [beats,,kind] of RHYTHM_CHOICES){const icon=rhythmNotation(beats,rest,kind),b=btn('',()=>apply({rhythmBeats:beats,rhythmRest:rest,rhythmNotationKind:kind}));b.innerHTML=icon.svg;b.append(node('span',icon.label.replace(/ (note|rest)$/,'')));b.setAttribute('aria-label',icon.label);b.title=icon.label;b.classList.toggle('pressed',targets.every(i=>(cursorDraft()[i].rhythmBeats??cfg.defaultBeats)===beats&&((cursorDraft()[i].rhythmBeats==null?cfg.defaultNotationKind:cursorDraft()[i].rhythmNotationKind)||null)===kind&&!!cursorDraft()[i].rhythmRest===rest));grid.append(b)}palette.append(grid);palette.append(btn('Use default',()=>apply({rhythmBeats:null,rhythmRest:false})));};
 render(!!point.rhythmRest);palette.hidden=false;const r=score.getBoundingClientRect(),p=palette.getBoundingClientRect();palette.style.left=clamp(anchor.left-r.left,4,Math.max(4,r.width-p.width-4))+'px';palette.style.top=clamp(anchor.bottom-r.top+6>r.height-p.height-4?anchor.top-r.top-p.height-6:anchor.bottom-r.top+6,4,Math.max(4,r.height-p.height-4))+'px';
}
function toggleRhythmMulti(){if(!rhythmAllowed())return;clearRhythmSelection();rhythmMultiMode=true;state.cursorSelected=-1;renderCursorPoints()}
function resetRhythmMulti(){clearRhythmSelection();state.cursorSelected=-1;renderCursorPoints()}
function applySelectedRhythm(){if(!rhythmAllowed()||cursorLineMode||state.cursorRepeatPick)return;const indexes=selectedRhythmIndexes();if(indexes.length)openRhythmPalette(indexes[0],$('cursorRhythmChoose').getBoundingClientRect(),indexes)}
function beginRepeatPick(alternate=false){
 if(!rhythmAllowed())return;
 clearRhythmSelection();cursorLineMode=null;cursorLineStart=null;
 state.cursorRepeatPick=alternate==='coda'?{kind:'coda',segno:null,ds:null,toCoda:null,coda:null}:alternate===true?{kind:'alternate',first:null,firstEnding:null,secondEnding:null,last:null}:{first:null,last:null};
 renderCursorPoints();
}
function chooseRepeatBeat(index){
 if(!state.cursorRepeatPick)return false;
 if(!rhythmAllowed())return true;
 const pick=state.cursorRepeatPick;
 if(pick.kind==='coda'){
  if(pick.segno===null)pick.segno=index;
  else if(pick.ds===null){if(index<=pick.segno){toast('Choose D.S. after the Segno beat.');return true}pick.ds=index;}
  else if(pick.toCoda===null){if(index<pick.segno||index>=pick.ds){toast('Choose To Coda between Segno and D.S.');return true}pick.toCoda=index;}
  else{if(index<=pick.ds){toast('Choose the Coda first beat after D.S.');return true}pick.coda=index;}
  renderCursorPoints();return true;
 }
 if(pick.first===null){pick.first=index;renderCursorPoints();return true}
 if(pick.kind==='alternate'){
  if(pick.firstEnding===null){
   if(index<=pick.first){toast('Choose the first ending after the repeat start.');return true}
   pick.firstEnding=index;renderCursorPoints();return true;
  }
  if(index<=pick.firstEnding){toast('Choose the second ending after the first ending starts.');return true}
  pick.secondEnding=index;pick.last=index;renderCursorPoints();return true;
 }
 if(index<pick.first){toast('Choose the last beat at or after the first beat.');return true}
 pick.last=index;renderCursorPoints();return true;
}
function applyRepeatSection(){
 if(!rhythmAllowed())return;
 const pick=state.cursorRepeatPick,alternate=pick?.kind==='alternate',plays=alternate?2:Number($('cursorRepeatPlays').value);
 if(pick?.kind==='coda'){
  if(pick.coda==null)return;
  const cfg=rhythmConfig(),{segno,toCoda,ds,coda}=pick,route={segno,toCoda,ds,coda};
  if(!repeatOrder(cursorDraft().length,cfg.repeats||[],route)){toast('D.S. al Coda conflicts with a repeat. Repeats cannot cross D.S./Coda or lie in the skipped section; alternate endings cannot overlap the returning Segno–To Coda section.');return}
  cfg.coda=route;state.cursorRepeatPick=null;state.cursorRhythmNeedsGenerate=true;state.cursorDirty=true;renderCursorPoints();return;
 }
 if(pick?.first==null||pick.last==null||alternate&&pick.secondEnding==null)return;
 const cfg=rhythmConfig(),next={first:pick.first,last:pick.last,plays,...(alternate?{firstEnding:pick.firstEnding,secondEnding:pick.secondEnding}:{})};
 const repeats=[...(cfg.repeats||[]),next].sort((a,b)=>a.first-b.first);
 if(!repeatOrder(cursorDraft().length,repeats,cfg.coda??null)){toast(cfg.coda?'This repeat conflicts with D.S. al Coda or another repeat; remove the conflicting route or choose a different range.':'Repeat ranges cannot overlap. Remove the conflicting repeat first, or choose a different range (max 5,000 playback points).');return}
 cfg.repeats=repeats;state.cursorRepeatPick=null;state.cursorRhythmNeedsGenerate=true;state.cursorDirty=true;renderCursorPoints();
}
function renderRepeatControls(canEdit){
 const cfg=rhythmConfig(),pick=state.cursorRepeatPick,repeats=cfg.repeats||[],alt=pick?.kind==='alternate',codaPick=pick?.kind==='coda';
 $('cursorRepeatStart').disabled=!canEdit;$('cursorAlternateStart').disabled=!canEdit;$('cursorCodaStart').disabled=!canEdit;text('cursorCodaStart',cfg.coda?'Replace D.S. al Coda':'D.S. al Coda');$('cursorRepeatApply').disabled=!canEdit||(codaPick?pick.coda==null:pick?.first==null||pick.last==null);$('cursorRepeatCancel').hidden=!pick;
 $('cursorRepeatPlaysLabel').hidden=alt||codaPick;text('cursorRepeatApply',codaPick?'Apply D.S. al Coda':alt?'Apply alternate endings':'Apply repeat');
 const hint=codaPick?(pick.segno===null?'1/4 · Click Segno: first beat to return to.':pick.ds===null?'2/4 · Click the beat immediately BEFORE D.S. al Coda.':pick.toCoda===null?'3/4 · Go back and click the beat immediately BEFORE To Coda.':pick.coda===null?'4/4 · Click Coda: first beat of the ending.':'D.S. after #'+(pick.ds+1)+' → Segno #'+(pick.segno+1)+' → To Coda after #'+(pick.toCoda+1)+' → Coda #'+(pick.coda+1)+'. Apply to confirm.'):alt?(pick.first===null?'Click the repeat start on the PDF.':pick.firstEnding===null?'Repeat start #'+(pick.first+1)+'; click the first beat of ending 1.':pick.secondEnding===null?'Ending 1 starts #'+(pick.firstEnding+1)+'; click the first beat of ending 2.':'Repeat #'+(pick.first+1)+' → ending 1 #'+(pick.firstEnding+1)+' → repeat main → ending 2 #'+(pick.secondEnding+1)+'. Apply to confirm.'):
  pick?(pick.first===null?'Click the first beat on the PDF.':pick.last===null?'First #'+(pick.first+1)+'; click the last beat.':'Beats #'+(pick.first+1)+'–#'+(pick.last+1)+' selected. Enter total plays and apply.'):'Choose a repeat, alternate endings, or D.S. al Coda across any rows/pages.';
 text('cursorRepeatStatus',hint);
 const list=$('cursorRepeatList');list.replaceChildren();
 for(let i=0;i<repeats.length;i++){
  const r=repeats[i],row=node('div',null,'actions'),label=isAlternateRepeat(r)?
   'Alternate · main #'+(r.first+1)+'–#'+r.firstEnding+' · ending 1 #'+(r.firstEnding+1)+'–#'+r.secondEnding+' · ending 2 starts #'+(r.secondEnding+1):
   '#'+(r.first+1)+'–#'+(r.last+1)+' · '+r.plays+'×';
  row.append(node('span',label,'tiny'),btn('Remove',()=>{if(!rhythmAllowed())return;cfg.repeats=cfg.repeats.filter((_,j)=>i!==j);state.cursorRhythmNeedsGenerate=true;state.cursorDirty=true;renderCursorPoints()}));list.append(row);
 }
 if(cfg.coda){
  const r=cfg.coda,row=node('div',null,'actions');
  row.append(node('span','D.S. al Coda · Segno #'+(r.segno+1)+' · D.S. after #'+(r.ds+1)+' · To Coda after #'+(r.toCoda+1)+' · Coda #'+(r.coda+1),'tiny'),btn('Remove D.S.',()=>{if(!rhythmAllowed())return;delete cfg.coda;state.cursorRhythmNeedsGenerate=true;state.cursorDirty=true;renderCursorPoints()}));list.append(row);
 }
}
function codaAnchorAt(index){
 const route=state.cursorRepeatPick?.kind==='coda'?state.cursorRepeatPick:state.cursorRhythmConfig?.coda;
 if(!route)return [];
 return [['segno','Segno'],['ds','D.S.'],['toCoda','To Coda'],['coda','Coda']].filter(([key])=>route[key]===index).map(([,label])=>label);
}
function repeatEndingAt(index){
 const ranges=[...(state.cursorRhythmConfig?.repeats||[]),state.cursorRepeatPick].filter(Boolean);
 for(const r of ranges){
  if(r.firstEnding===index)return 'first-ending';
  if(r.secondEnding===index)return 'second-ending';
 }
 return '';
}
function changeSwingFeel(selectedOnly){
 if(!rhythmAllowed()||cursorLineMode||state.cursorRepeatPick)return;
 const selected=selectedOnly?selectedRhythmIndexes():null;
 const feel=$('cursorSwingFeel').value;
 const result=applySwingFeel(cursorDraft(),{feel,defaultBeats:rhythmConfig().defaultBeats,selected,repeats:rhythmConfig().repeats||[],coda:rhythmConfig().coda??null});
 if(!result.ok){toast(result.error);return}
 state.cursorDraft=result.points;state.cursorRhythmNeedsGenerate=true;state.cursorDirty=true;renderCursorPoints();
 cursorEditorStatus('Changed '+result.count+' eighth-note pair(s). Generate timings, then save.');
}
function renderRhythmControls(active,canEdit,points){
 $('cursorRhythmTools').hidden=!active;
 if(!active)return null;
 renderRepeatControls(canEdit);const cfg=rhythmConfig(),result=rhythmResult();
 const multi=selectedRhythmIndexes(),busy=!!cursorLineMode||!!state.cursorRepeatPick;
 $('cursorSwingFeel').disabled=!canEdit||busy;
 $('cursorSwingAll').disabled=!canEdit||busy||$('cursorSwingFeel').value==='straight';
 $('cursorSwingSelection').disabled=!canEdit||busy||multi.length<2;
 $('cursorRhythmMulti').disabled=!canEdit||busy;$('cursorRhythmMulti').classList.toggle('pressed',rhythmMultiMode);$('cursorRhythmMulti').setAttribute('aria-pressed',String(rhythmMultiMode));
 $('cursorRhythmChoose').disabled=!canEdit||busy||!multi.length;text('cursorRhythmChoose','Choose rhythm ('+multi.length+')');$('cursorRhythmDeselect').disabled=!canEdit||(!rhythmMultiMode&&!multi.length);
 const meter=meterInfo(cfg.rhythmMeter)||meterInfo('4/4');
 $('cursorRhythmBpm').value=Number.isFinite(cfg.bpm)?printedTempo(cfg.bpm,cfg.rhythmTempoUnit):'';
 tempoUnitOptions($('cursorRhythmUnit'),cfg.rhythmTempoUnit);$('cursorRhythmMeter').value=meter.signature;
 $('cursorRhythmMeter').disabled=!canEdit;$('cursorRhythmUnit').disabled=!canEdit;$('cursorRhythmBpm').disabled=!canEdit;
 $('cursorMeterPulse').disabled=!canEdit;text('cursorMeterHint',meterSummary(meter)+'. Changing meter alone keeps existing note timing. Use the meter pulse to set the default duration.');
 renderScoreMarkings(canEdit);
 $('cursorRhythmStart').value=Number.isFinite(cfg.start)?cfg.start:'';
 rhythmOption($('cursorRhythmDefault'),cfg.defaultBeats,false,cfg.defaultNotationKind);
 $('cursorRhythmGenerate').disabled=!canEdit||!result.ok||!!state.cursorRepeatPick;
 $('cursorRhythmPlayhead').disabled=!canEdit;
 $('cursorRhythmReset').disabled=!canEdit;
 text('cursorRhythmPreview',result.ok?points.length+' unique points · '+result.playbackPoints.length+' playback points · '+result.beats.toFixed(2).replace(/\.00$/,'')+' quarter-note beats · starts '+result.points[0].time.toFixed(2)+'s · last point '+result.playbackPoints.at(-1).time.toFixed(2)+'s. Generate to apply timings.':result.error);
 return result;
}
function calibrateRhythmTiming(){
 if(!rhythmAllowed()||audioEl.seeking||state.scrubbing)return;
 if(!audioEl.paused){toast('Pause at the onset of the selected beat first.');return}
 const selected=state.cursorSelected;
 const fit=fitRhythmTempo(cursorDraft(),rhythmConfig(),selected,position(),duration());
 if(!fit.ok){toast(fit.error);return}
 state.cursorRhythmConfig=fit.cfg;state.cursorDraft=fit.points;state.cursorRhythmNeedsGenerate=true;state.cursorDirty=true;renderCursorPoints();
 cursorEditorStatus('Tempo calibrated to '+fit.cfg.bpm.toFixed(4)+' BPM at point #'+(selected+1)+'. Generate timings, review, then save.');
}
function generateRhythmTiming(){
 if(!rhythmAllowed())return;
 if(state.cursorRepeatPick){toast('Apply or cancel the repeat selection first.');return}
 const result=rhythmResult();if(!result.ok){toast(result.error);return}
 const changed=cursorDraft().filter((p,i)=>Number.isFinite(p.time)&&Math.abs(p.time-result.points[i].time)>1e-6).length;
 if(changed&&!confirm('Replace '+changed+' previously recorded Rhythm Guide timestamp(s) with tempo-generated timing? Other versions and scroll markers are unchanged until you save.'))return;
 cursorLineMode=null;cursorLineStart=null;state.cursorRhythmNeedsGenerate=false;commitCursorDraft(result.points,Math.max(0,state.cursorSelected));cursorEditorStatus('Generated '+result.playbackPoints.length+' playback timings. Review, then Save Rhythm Guide & reuse.');
}
function renderCursorPoints(){
 hideRhythmPalette();
 const ready=cursorReady(),editing=state.cursorEdit,canEdit=state.role==='director'&&ready&&!state.markerEdit&&!state.dirty&&!state.savingSync;
 const points=cursorDraft(),skipped=state.cursorRhythmConfig?.coda?points.filter(p=>p.rhythmSkipped).length:0,progress=cursorDraftProgress(points),pending=Math.max(0,progress.pending-skipped),next=pendingCursorIndex(points),placement=state.cursorPhase==='placement',rhythm=state.cursorPhase==='rhythm',selected=points[state.cursorSelected];
 renderBoundaryControls(editing,placement,canEdit);
 text('cursorCount',progress.timed+'/'+(progress.total-skipped)+' timed'+(skipped?' · '+skipped+' skipped':''));text('cursorEdit',editing?'Finish Rhythm Guide edit':'Edit Rhythm Guide');
 $('cursorEdit').disabled=!canEdit||state.cursorShiftPending;$('cursorEdit').classList.toggle('pressed',editing);$('cursorSave').disabled=!canEdit||!state.cursorDirty||!!state.cursorRepeatPick||(pending>0||state.cursorRhythmNeedsGenerate);text('cursorSave',state.cursorShiftPending?'Save offset':'Save guide & reuse');$('cursorClear').disabled=!canEdit||!editing||!points.length;
 const tools=$('cursorPassTools');tools.hidden=!editing;renderLineCopyTools(editing,canEdit,points);
 $('cursorGuideCountTools').hidden=!(editing&&canEdit&&placement&&state.cursorGuideCountPending&&!state.visualSpacing);
 $('cursorPlacement').classList.toggle('pressed',placement);$('cursorTiming').classList.toggle('pressed',!placement&&!rhythm);$('cursorRhythm').classList.toggle('pressed',rhythm);$('cursorRhythm').disabled=!canEdit||!points.length;$('cursorPlacement').disabled=!canEdit;$('cursorTiming').disabled=!canEdit||!points.length||hasNavigationMarks();$('cursorTiming').title=hasNavigationMarks()?'Manual timing is unavailable while repeats or jumps are defined. Use Rhythm notation and Generate.':'';
 $('cursorAlignment').disabled=!canEdit||!placement;$('cursorAlignment').hidden=!placement;
 $('cursorGuide').hidden=!placement;$('cursorGuide').disabled=!canEdit||!placement;
 text('cursorAlignmentStatus',placement?(state.cursorGuideStage==='start'?'Click line start':state.cursorGuideStage==='end'?'Click line end':state.cursorAlignment?'Aligned to row · P'+state.cursorAlignment.page:'Choose Set line guide, or click an existing row.'):'');
 $('cursorSpacingTools').hidden=!editing||!placement;$('cursorSpacing').disabled=!canEdit||!placement;$('cursorSpaceNext').disabled=!canEdit||!placement||placementMultiMode||!!state.visualSpacing||!state.cursorAlignment||!points.length;
 const groupIds=placementIndexes(),groupAllowed=editing&&placement&&canEdit&&placementSelectionAllowed();
 $('cursorGroupTools').hidden=!editing||!placement;$('cursorGroupMulti').disabled=!groupAllowed;$('cursorGroupMulti').classList.toggle('pressed',placementMultiMode);$('cursorGroupMulti').setAttribute('aria-pressed',String(placementMultiMode));$('cursorGroupDeselect').disabled=!groupAllowed||(!groupIds.length&&!placementMultiMode);
 $('cursorGroupGap').disabled=!groupAllowed||groupIds.length<2;$('cursorGroupApply').disabled=!groupAllowed||groupIds.length<2;text('cursorGroupStatus',groupIds.length+' selected · drag along their own guidelines; hold Alt to move freely. Spacing applies on the same line.');
 $('cursorGroupVisualSpacing').disabled=!groupAllowed||groupIds.length<2;
 $('cursorGroupSpacingOptions').hidden=groupIds.length<2;
 $('cursorGroupStatus').hidden=!groupIds.length;
 $('cursorRhythmReset').hidden=!rhythm;
 $('cursorPointDetails').hidden=!editing;
 $('cursorMarkNext').hidden=placement||rhythm;$('cursorMarkNext').disabled=!canEdit||next<0;text('cursorMarkNext',next<0?'All points timed':'Mark next point (T) · #'+(next+1));
 $('cursorRecordSelected').hidden=placement||rhythm;$('cursorRecordSelected').disabled=!canEdit||!selected;
 $('cursorResetTimes').hidden=placement||rhythm;$('cursorResetTimes').disabled=!canEdit||!progress.timed;
 const rhythmPreview=renderRhythmControls(editing&&rhythm,canEdit,points);
 text('cursorProgress',rhythm?'Click notes to edit, then Generate timings.':placement?progress.total+' balls placed · Click to add, drag to adjust.':progress.timed+' of '+progress.total+' timed'+(next>=0?' · Next #'+(next+1):' · Ready to save')+'.');
 score.classList.toggle('cursor-editing',editing&&placement);const list=$('cursorPointList');list.hidden=!editing;list.replaceChildren();
 hideCursorPreview();
 for(const page of state.pages.values()){page.div.querySelectorAll('.pdf-cursor-draft').forEach(e=>e.remove());page.div.querySelectorAll('.pdf-cursor-guide').forEach(e=>e.remove())}
 if(editing&&placement)for(const guide of state.cursorGuides||[]){const page=state.pages.get(guide.page);if(!page||!guide.explicit)continue;const line=node('div',null,'pdf-cursor-guide');line.style.left=guide.start*100+'%';line.style.width=(guide.end-guide.start)*100+'%';line.style.top=guide.y*100+'%';page.div.append(line)}
 renderVisualSpacing(editing&&placement&&canEdit);
 if(editing)points.forEach((point,i)=>{
  const row=node('div',null,'cursor-point-row cursor-plan-row');if(rhythm?rhythmPointSelected(i):placement?placementPointSelected(i):i===state.cursorSelected)row.classList.add('selected');
  const choose=btn('#'+(i+1)+' · P'+point.page+' · '+(point.rhythmSkipped?'Skipped':point.time===null?'Pending':point.time.toFixed(2)+'s'),e=>{if(pickCopyLine(i)||cursorLineMode||rhythm&&chooseRepeatBeat(i))return;if(rhythm)selectRhythmPoint(i,e);else if(placement)selectPlacementPoint(i,e);else{state.cursorSelected=i;renderCursorPoints()}});choose.setAttribute('aria-pressed',String(rhythm?rhythmPointSelected(i):placement?placementPointSelected(i):i===state.cursorSelected));choose.disabled=!canEdit;
  const seek=btn('Seek',()=>seekTo(point.time,true));seek.disabled=point.time===null;
  const up=btn('↑',()=>movePlannedCursor(i,i-1)),down=btn('↓',()=>movePlannedCursor(i,i+1)),del=btn('×',()=>{if(canEdit)deletePlannedCursor(i)},'danger');
  up.title='Move point earlier (moved point needs timing)';down.title='Move point later (moved point needs timing)';up.disabled=!canEdit||!placement||i===0;down.disabled=!canEdit||!placement||i===points.length-1;del.disabled=!canEdit;
  if(rhythm){
   row.classList.add('cursor-rhythm-row');
   const value=document.createElement('select');value.setAttribute('aria-label','Rhythm for point '+(i+1));rhythmOption(value,point.rhythmBeats,true,point.rhythmNotationKind);value.disabled=!canEdit;
   value.onchange=()=>setRhythmPoint(i,rhythmChoice(value.value));
   const forecast=node('span',rhythmPreview?.ok?(rhythmPreview.points[i].time===null?'Skipped':'→ '+rhythmPreview.points[i].time.toFixed(2)+'s'):'—','tiny');
   row.append(choose,value,forecast);
  }else row.append(choose,seek,up,down,del);list.append(row);
  const page=state.pages.get(point.page);if(page){const dot=node('div',null,'pdf-cursor-draft');if(point.rhythmSkipped)dot.classList.add('coda-skipped');else if(point.time===null)dot.classList.add('pending');if(rhythm?rhythmPointSelected(i):placement?placementPointSelected(i):i===state.cursorSelected||i===next)dot.classList.add('selected');dot.dataset.point=String(i+1);dot.style.left=point.x*100+'%';dot.style.top=point.y*100+'%';dot.setAttribute('aria-hidden','true');if(rhythm&&canEdit){const icon=rhythmNotation(point.rhythmBeats??rhythmConfig().defaultBeats,!!point.rhythmRest,point.rhythmBeats==null?rhythmConfig().defaultNotationKind:point.rhythmNotationKind);dot.classList.add('pdf-rhythm-notation');dot.innerHTML=icon.svg;dot.setAttribute('aria-hidden','false');dot.setAttribute('role','button');dot.setAttribute('aria-pressed',String(rhythmPointSelected(i)));dot.setAttribute('tabindex','0');dot.setAttribute('aria-label','Edit rhythm point '+(i+1)+': '+icon.label);dot.title=icon.label;if((state.cursorRhythmConfig?.repeats||[]).some(r=>i>=r.first&&i<=r.last)||state.cursorRepeatPick?.first===i||state.cursorRepeatPick?.last===i)dot.classList.add('repeat-beat');const ending=repeatEndingAt(i);if(ending){dot.classList.add(ending);dot.title=icon.label+' · '+(ending==='first-ending'?'First ending begins':'Second ending begins')}const anchors=codaAnchorAt(i);if(anchors.length){dot.classList.add('coda-anchor');dot.dataset.codaLabel=anchors.join(' / ');dot.title+=' · '+anchors.join(' / ');}dot.onclick=e=>{e.stopPropagation();if(!pickCopyLine(i)&&!handleLinePick(e,point.page)&&!chooseRepeatBeat(i))selectRhythmPoint(i,e,dot.getBoundingClientRect())};dot.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();if(!pickCopyLine(i)&&!cursorLineMode&&!chooseRepeatBeat(i))selectRhythmPoint(i,e,dot.getBoundingClientRect())}}}else if(placement&&canEdit){dot.setAttribute('aria-hidden','false');dot.setAttribute('role','button');dot.setAttribute('tabindex','0');dot.setAttribute('aria-pressed',String(placementPointSelected(i)));dot.setAttribute('aria-label','Select ball '+(i+1)+' on page '+point.page);const anchor=cursorAnchorReferences(state.cursorRhythmConfig,i);dot.title='Drag along row · Alt-drag to move freely'+(anchor.repeats.length||anchor.coda?' · Repeat/jump anchor (deletion requires confirmation)':'');if(anchor.repeats.length||anchor.coda)dot.classList.add('rhythm-anchor-ball');dot.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();if(pickCopyLine(i)||cursorLineMode)return;selectPlacementPoint(i,e)}};dot.onpointerdown=e=>dragCursorDot(dot,e,i);dot.onclick=e=>{e.stopPropagation();if(pickCopyLine(i)||handleLinePick(e,point.page))return;if(state.cursorGuideStage||state.boundaryPick||state.visualSpacing)addCursorPoint(e,point.page)};dot.oncontextmenu=e=>{e.preventDefault();e.stopPropagation();if(cursorLineMode||state.visualSpacing)return;deletePlannedCursor(i)}}page.div.append(dot)}
 });
 const details=$('cursorSelectedFields');details.hidden=!editing||!selected||(rhythm&&selectedRhythmIndexes().length>1)||(placement&&groupIds.length>1);details.replaceChildren();
 if(editing&&selected&&(!rhythm||selectedRhythmIndexes().length<=1)&&(!placement||groupIds.length<=1)){
  const index=state.cursorSelected;
  const adjust=(k,v)=>{if(!canEdit||!Number.isFinite(v)||state.visualSpacing)return;const geometry=restrictGeometry({...cursorDraft()[index],[k]:v});const result=moveCursorGeometryOnly(cursorDraft(),index,geometry);if(result.ok)commitCursorDraft(result.points,result.index);else toast(result.error)};
  if(rhythm){
   const t=node('label','Tempo change at point #'+(index+1)+' (optional BPM)','tiny'),input=document.createElement('input'),unit=document.createElement('select');
   const pointUnit=selected.rhythmTempoUnit||rhythmConfig().rhythmTempoUnit||1;
   input.type='number';input.min=20;input.max=400;input.step='any';input.value=selected.rhythmTempo==null?'':printedTempo(selected.rhythmTempo,pointUnit);input.placeholder='Keep previous tempo';input.setAttribute('aria-label','Tempo change at selected point');input.disabled=!canEdit;
   unit.setAttribute('aria-label','Tempo beat unit at selected point');tempoUnitOptions(unit,pointUnit);unit.disabled=!canEdit;
   input.onchange=()=>setPointPrintedTempo(index,input.value,Number(unit.value));unit.onchange=()=>setPointPrintedTempo(index,input.value,Number(unit.value));t.append(input);const unitLabel=node('label','Tempo beat unit at point','tiny');unitLabel.append(unit);details.append(t,unitLabel);
   const current=meterAt(cursorDraft(),index,rhythmConfig().rhythmMeter),meter=node('label','Meter change at point #'+(index+1)+' (optional)','tiny'),mInput=document.createElement('input');
   mInput.type='text';mInput.value=selected.rhythmMeter||'';mInput.placeholder='Keep '+current.signature;mInput.setAttribute('aria-label','Time signature change at selected point');mInput.disabled=!canEdit;mInput.onchange=()=>setPointMeter(index,mInput.value.trim());meter.append(mInput);
   const pulse=btn('Set this beat to meter pulse',()=>setRhythmPoint(index,{rhythmBeats:current.pulse}));pulse.disabled=!canEdit||!RHYTHM_VALUES.some(([v])=>v===current.pulse);
   details.append(meter,node('span',meterSummary(current),'tiny'),pulse);
   const calibrate=btn('Match selected beat to playhead',calibrateRhythmTiming);calibrate.disabled=!canEdit||index===0||!!selected.rhythmSkipped;
   calibrate.title='Set the first beat correctly, then select a later beat and pause at its onset (first occurrence for repeats). Recalculates tempo without moving score points.';
   details.append(calibrate,node('span','For timing drift: select a later beat and pause at its actual onset, then match and Generate timings. First beat stays fixed.','tiny'));
   const clear=btn('Clear tempo change',()=>setRhythmPoint(index,{rhythmTempo:null,rhythmTempoUnit:null}));clear.disabled=selected.rhythmTempo==null;details.append(clear);
  }else if(placement)details.append(field('Page',selected.page,1,state.doc.numPages,1,v=>adjust('page',clamp(Math.round(v),1,state.doc.numPages))),field('X %',(selected.x*100).toFixed(2),0,100,'.1',v=>adjust('x',clamp(v/100,0,1))),field('Y %',(selected.y*100).toFixed(2),0,100,'.1',v=>adjust('y',clamp(v/100,0,1))));
  else {const t=node('label','Time (seconds)','tiny'),input=document.createElement('input');input.type='number';input.min=0;input.max=duration();input.step='.01';input.value=selected.time===null?'':selected.time.toFixed(3);input.setAttribute('aria-label','Selected Rhythm Guide time (seconds)');input.onchange=()=>{if(input.value.trim()!=='')recordPlannedCursor(index,Number(input.value));else renderCursorPoints()};t.append(input);details.append(t);const reset=btn('Clear selected time',()=>{if(!canEdit||hasNavigationMarks())return;const copy=cursorDraft().map((p,i)=>i===index?{...p,time:null}:p);commitCursorDraft(copy,index)});reset.disabled=!canEdit||selected.time===null;details.append(reset)}
 }
 renderCursorStartMarker();updateScoreCursor();
}
function setCursorPass(pass){
 if(state.role!=='director'||!state.cursorEdit||state.savingSync||!cursorReady()||(pass!=='placement'&&!cursorDraft().length))return;
 if(pass==='timing'&&hasNavigationMarks()){toast('Manual timing is unavailable while repeats or jumps are defined. Use Rhythm notation and Generate. Position editing remains available.');return}
 clearRhythmSelection();clearPlacementSelection();state.cursorRepeatPick=null;state.cursorGuideCountPending=null;cursorLineMode=null;cursorLineStart=null;state.cursorPhase=pass;state.boundaryPick=null;state.boundaryStart=null;
 if(pass==='placement'){audioEl.pause();cancelCount();cancelJump();state.auto=false;state.cursorAlignment=null;state.cursorGuideStage=null;state.cursorGuideStart=null;if(!state.cursorGuides?.length)rebuildCursorGuides();}
 else if(pass==='rhythm'){audioEl.pause();cancelCount();cancelJump();state.auto=false;if(state.cursorSelected<0)state.cursorSelected=0;rhythmConfig();}
 else {if(state.loop){state.loop=false;updateLoopUI();toast('A–B loop disabled for Rhythm Guide timing.')}state.auto=true;const next=pendingCursorIndex(cursorDraft());if(next>=0)state.cursorSelected=next;syncToTime(true);}
 renderCursorPoints();updateControls();
 if(pass==='rhythm'&&typeof state.doc?.getPage==='function'&&!(scoreMarkingScan?.doc===state.doc&&scoreMarkingScan.token===state.loadToken))void readScoreMarkings(cursorDraft()[0]?.page||state.cfg?.startPage||1);
 cursorEditorStatus(pass==='placement'?'Set a line guide or click anywhere on the score. Drag along each ball’s guideline; hold Alt for free positioning. R repeats spacing.':pass==='rhythm'?'Set BPM and the first beat time. Assign rhythmic durations (rests count too), then Generate timings.':'Play audio; press T at each planned point. Seek or pause for corrections. Existing legacy markers are preserved as a fallback.');
}
function toggleCursorEdit(){
 if(state.role!=='director'||!cursorReady()||state.savingSync||state.cursorShiftPending)return;
 if(state.markerEdit||state.dirty){toast('Save and exit sync line editing first.');return}
 if(!state.cursorEdit){
  if(state.drawMode)setDrawMode(false,false);
  if(state.cursorDraft===null){const restored=restoreDottedMetadata(localStorage,meterStorageContext(),state.cfg?.cursorRhythm,state.cursorPoints,restoreMeterMetadata(localStorage,meterStorageContext(),state.cfg?.cursorRhythm,state.cursorPoints,restoreVoltaMetadata(localStorage,meterStorageContext(),state.cfg?.cursorRhythm,state.cursorPoints,restoreRhythmPlan(state.cfg?.cursorRhythm,state.cursorPoints))));state.cursorDraft=restored?.draft??createCursorDraft(state.cursorPoints);state.cursorRhythmConfig=restored?.cfg??null;state.cursorRhythmNeedsGenerate=false;state.cursorTimedDraft=state.cursorDraft.filter(p=>Number.isFinite(p.time))}
  state.cursorAutoBefore=state.auto;state.cursorEdit=true;setCursorPass(state.cursorRhythmConfig&&state.cursorDraft.length?'rhythm':'placement');
 }else{
  state.cursorEdit=false;state.boundaryPick=null;state.boundaryStart=null;clearRhythmSelection();clearPlacementSelection();state.cursorGuideCountPending=null;cursorLineMode=null;cursorLineStart=null;if(state.cursorAutoBefore!==null)state.auto=state.cursorAutoBefore;state.cursorAutoBefore=null;renderCursorPoints();renderTimelineMarkers();updateControls();if(state.auto)syncToTime(true);
  cursorEditorStatus(state.cursorDirty?'Unsaved Rhythm Guide draft. Reopen editor to continue; all points must be timed before saving.':'Rhythm Guide mapping ready.');
 }
}
function cancelGuideCount(){state.visualSpacing=null;state.cursorGuideCountPending=null;renderCursorPoints();cursorEditorStatus('Line guide ready. Add or edit beats manually.')}
function fillGuideCount(){
 if(!placementAllowed()||!state.cursorGuideCountPending)return;
 const guide=state.cursorGuideCountPending,count=Number($('cursorGuideCount').value);
 if(!Number.isInteger(count)||count<1||count>5000-cursorDraft().length){toast('Enter a whole number from 1 to '+(5000-cursorDraft().length)+'.');return}
 const beats=Array.from({length:count},(_,i)=>({fraction:count===1?0:i/(count-1),rhythmBeats:null,rhythmRest:false}));
 const cfg=rhythmConfig(),result=pasteCursorLine(cursorDraft(),{beats},{page:guide.page,x:guide.start,y:guide.y},{page:guide.page,x:guide.end,y:guide.y},cfg.repeats||[]);
 if(!result.ok){toast(result.error);return}
 if(!commitCursorDraft(result.points,result.index))return;
 state.cursorGuideCountPending=null;state.cursorRhythmNeedsGenerate=true;renderCursorPoints();cursorEditorStatus('Placed '+count+' evenly spaced beats. Set rhythm notation and generate timings.');
}
function startVisualSpacing(kind){
 if(!placementAllowed())return;
 let guide,ids=[],count;
 if(kind==='new'){
  guide=state.cursorGuideCountPending;count=Number($('cursorGuideCount').value);
  if(!guide||!Number.isInteger(count)||count<1||count>5000-cursorDraft().length){toast('Enter a valid whole number of balls first.');return}
 }else{
  if(!placementSelectionAllowed())return;ids=placementIndexes();
  if(ids.length<2)return;const first=cursorDraft()[ids[0]];
  if(ids.some(i=>cursorDraft()[i].page!==first.page||Math.abs(cursorDraft()[i].y-first.y)>1e-8)){toast('Select balls on the same row.');return}
  guide={page:first.page,y:first.y};count=ids.length;
 }
 state.visualSpacing={kind,guide,ids,count,base:cursorDraft(),first:null,result:null,locked:false};
 renderCursorPoints();
}
function cancelVisualSpacing(){state.visualSpacing=null;renderCursorPoints();cursorEditorStatus('Spacing cancelled. No balls were changed.')}
function visualSpacingResult(second){
 const m=state.visualSpacing;if(!m?.first)return null;
 if(m.kind==='group')return visualSpaceCursorGroup(m.base,m.ids,m.first,second);
 const anchors=visualSpacingAnchors(m.first,second,m.count);
 if(!anchors.ok)return anchors;
 const beats=anchors.points.map((_,i)=>({fraction:m.count===1?0:i/(m.count-1),rhythmBeats:null,rhythmRest:false}));
 // pasteCursorLine requires distinct anchors even for a single ball; use an
 // arbitrary in-page anchor while only its first point is created.
 if(m.count===1){
  if(m.base.some(p=>p.page===m.guide.page&&Math.abs(p.y-m.guide.y)<=.008))return {ok:false,error:'This line already has points. Select its balls to adjust spacing instead.'};
  const p=planCursorPoint(m.base,m.first,{page:m.guide.page,y:m.guide.y});
  return p.ok?{...p,preview:anchors.points}:p;
 }
 const result=pasteCursorLine(m.base,{beats},m.first,{...m.first,x:anchors.last},state.cursorRhythmConfig?.repeats||[],.001);
 return result.ok?{...result,preview:anchors.points,gap:anchors.gap}:result;
}
function paintVisualSpacing(){
 for(const p of state.pages.values())p.div.querySelectorAll('.pdf-spacing-ghost').forEach(e=>e.remove());
 const m=state.visualSpacing;if(!m)return;
 for(const point of m.result?.ok?m.result.preview:(m.first?[m.first]:[])){
  const page=state.pages.get(point.page);if(!page)continue;
  const dot=node('div',null,'pdf-spacing-ghost');dot.style.left=point.x*100+'%';dot.style.top=point.y*100+'%';dot.setAttribute('aria-hidden','true');page.div.append(dot);
 }
 $('cursorSpacingConfirm').disabled=!m.locked||!m.result?.ok;
 text('cursorVisualSpacingStatus',m.result&&!m.result.ok?m.result.error:m.locked?'Preview ready · '+m.count+' balls. Confirm to apply or cancel.':m.first?'Move the pointer to preview spacing, then click the second ball position.':'Click the first ball position on the selected row.');
}
function renderVisualSpacing(visible){
 const m=state.visualSpacing;$('cursorVisualSpacingTools').hidden=!visible||!m;
 if(!visible||!m){for(const p of state.pages.values())p.div.querySelectorAll('.pdf-spacing-ghost').forEach(e=>e.remove());return}
 paintVisualSpacing();
}
function previewVisualSpacing(event,page){
 const m=state.visualSpacing;if(!placementAllowed()||!m?.first||m.locked||m.count===1||page!==m.guide.page)return;
 const g=cursorGeometry(event,page);if(!g)return;
 m.result=visualSpacingResult(g);paintVisualSpacing();
}
function pickVisualSpacing(g){
 const m=state.visualSpacing;if(!m||!placementAllowed())return;
 if(g.page!==m.guide.page){toast('Choose positions on the selected score page.');return}
 if(m.locked){return} // use Confirm, or cancel and pick again
 if(!m.first){m.first={page:m.guide.page,y:m.guide.y,x:g.x};if(m.count===1){m.result=visualSpacingResult(m.first);m.locked=!!m.result?.ok}}
 else{m.result=visualSpacingResult(g);m.locked=!!m.result?.ok;}
 paintVisualSpacing();
}
function confirmVisualSpacing(){
 const m=state.visualSpacing;if(!placementAllowed()||!m?.locked||!m.result?.ok)return;
 if(m.base!==cursorDraft()){cancelVisualSpacing();toast('The draft changed. Pick spacing again.');return}
 const r=m.result;
 if(m.kind==='new'){rhythmConfig();if(!commitCursorDraft(r.points,r.index))return;state.cursorAlignment={page:m.guide.page,y:m.guide.y};state.cursorGuideCountPending=null;state.cursorRhythmNeedsGenerate=true;renderCursorPoints();cursorEditorStatus('Placed '+m.count+' balls from the two visual anchors. Set rhythm notation next.')}
 else{commitCursorDraft(r.points,state.cursorSelected,true);$('cursorGroupGap').value=String(Number((r.gap*100).toFixed(3)));cursorEditorStatus('Updated visual spacing for '+m.count+' balls. Rhythm and timing unchanged.')}
}
function prepareBoundaryRow(guide){
  state.cursorAlignment=guide;state.cursorGuideStage=null;state.cursorGuideStart=null;state.boundaryPick=null;state.boundaryStart=null;
  // Do not overwrite an existing row or silently remove saved timing.
  const empty=!cursorDraft().some(p=>p.page===guide.page&&Math.abs(p.y-guide.y)<=.008);
  state.cursorGuideCountPending=empty&&cursorDraft().length<5000?guide:null;
  if(state.cursorGuideCountPending){$('cursorGuideCount').max=String(5000-cursorDraft().length);$('cursorGuideCount').value=String(Math.min(4,5000-cursorDraft().length));}
  renderCursorPoints();
  if(state.cursorGuideCountPending){cursorEditorStatus('How many balls on this line? Enter a count or choose Place manually.');$('cursorGuideCount').focus?.();$('cursorGuideCount').select?.();}
  else cursorEditorStatus('Line guide ready. Existing beats are preserved; add or edit them in any order.');

}
function addCursorPoint(event,page){
 if(!placementAllowed()||Date.now()<cursorSuppressClickUntil)return;
 const g=cursorGeometry(event,page);if(!g)return;
 if(state.visualSpacing){pickVisualSpacing(g);return}
 if(placementMultiMode)return;
 if(state.boundaryPick==='global-start'){state.boundaryStart=g.x;state.boundaryPick='global-end';renderCursorPoints();return}
 if(state.boundaryPick==='global-end'){const pair=boundaryPair(state.boundaryStart,g.x);if(!pair){toast('Choose two distinct vertical guidelines.');return}if(updateBoundary('global',null,pair)){state.boundaryPick=null;state.boundaryStart=null;renderCursorPoints();cursorEditorStatus('Global reference guidelines saved for this PDF.')}return}
 if(state.boundaryPick==='global-row'){const pair=cursorBounds().global;if(!pair)return;const existing=(state.cursorGuides||[]).find(r=>r.page===page&&Math.abs(r.y-g.y)<=.008),row={page,y:existing?.y??g.y};if(!updateBoundary('clear-line',row,null))return;const guide={...row,...pair,explicit:true};state.cursorGuides=[...(state.cursorGuides||[]).filter(r=>r.page!==page||Math.abs(r.y-row.y)>.008),guide];prepareBoundaryRow(guide);return}

 if(state.cursorGuideStage==='start'){state.cursorGuideStart=g;state.cursorGuideStage='end';renderCursorPoints();return}
 if(state.cursorGuideStage==='end'){
  const guide=makeCursorGuide(state.cursorGuideStart,g);if(!guide){toast('Choose a different end position on the same page.');return}
  const old=state.cursorGuides||[];const nearby=old.filter(r=>r.page===guide.page&&Math.abs(r.y-guide.y)<=.012).sort((a,b)=>Math.abs(a.y-guide.y)-Math.abs(b.y-guide.y))[0];if(nearby)guide.y=nearby.y;guide.explicit=true;
  if(!updateBoundary('line',guide,{start:guide.start,end:guide.end}))return;
  state.cursorGuides=[...(state.cursorGuides||[]).filter(r=>r.page!==guide.page||Math.abs(r.y-guide.y)>.005),guide];
  prepareBoundaryRow(guide);
  return
 }
 state.cursorGuideCountPending=null;
 if(cursorDraft().length>=5000){toast('Rhythm Guide point limit reached. Remove a point first.');return}
 const guide=activeCursorGuide(g)||((state.cursorAlignment?.page===page&&!state.cursorAlignment.explicit)?state.cursorAlignment:null);
 const planned=planCursorPoint(cursorDraft(),g,guide);
 if(!planned.ok){toast(planned.error);return}
 state.cursorAlignment=planned.alignment;
 if(!guide)state.cursorGuides=[...(state.cursorGuides||[]),{...planned.alignment,...geometryBounds(planned.alignment)}];
 if(!commitCursorDraft(planned.points,planned.index))return;
 cursorEditorStatus('Planned point #'+(planned.index+1)+' · timestamp pending. Other timings unchanged.');
}
function addSpacedCursorPoint(){
 if(state.role!=='director'||!state.cursorEdit||state.cursorPhase!=='placement'||state.savingSync||cursorLineMode||state.boundaryPick||state.visualSpacing||placementMultiMode||!cursorReady())return;
 const result=planSpacedCursorPoint(cursorDraft(),state.cursorAlignment?{...state.cursorAlignment,...geometryBounds(state.cursorAlignment)}:null,Number($('cursorSpacing').value));
 if(!result.ok){cursorEditorStatus(result.error);toast(result.error);return}
 state.cursorAlignment=result.alignment;if(!commitCursorDraft(result.points,result.index))return;
 cursorEditorStatus('Planned point #'+(result.index+1)+' · position saved in draft, timestamp pending.');
}
function movePlannedCursor(index,to){
 if(state.role!=='director'||!state.cursorEdit||state.cursorPhase!=='placement'||state.savingSync)return;
 const points=cursorDraft(),moved=moveCursorDraftPoint(points,index,to);if(moved!==points&&commitCursorDraft(moved,to,false,{indexMap:cursorReorderMap(points.length,index,to)})){cursorEditorStatus(hasNavigationMarks()?'Ball reordered. Repeat/jump anchors preserved; generate timings before saving.':'Point reordered. Its timestamp must be recorded again.')}
}
function recordPlannedCursor(index,time=position()){
 if(state.role!=='director'||!state.cursorEdit||state.cursorPhase!=='timing'||state.savingSync||!cursorReady()||hasNavigationMarks())return;
 if(state.loop||state.scrubbing||audioEl.seeking||$('playBtn').textContent.startsWith('Count')){toast('Wait for seeking or count-in to finish before marking a point.');return}
 const result=setCursorDraftTime(cursorDraft(),index,time,duration());if(!result.ok){cursorEditorStatus(result.error);toast(result.error);return}
 if(state.cursorRhythmConfig){state.cursorRhythmNeedsGenerate=false;state.cursorRhythmConfig=null}
 const next=pendingCursorIndex(result.points);commitCursorDraft(result.points,next<0?index:next);
 cursorEditorStatus('Point #'+(index+1)+' timed at '+time.toFixed(2)+'s. '+(next<0?'All points timed. Save Rhythm Guide & reuse.':'Next: #'+(next+1)+'.'));
}
function markNextCursor(){const next=pendingCursorIndex(cursorDraft());if(next>=0)recordPlannedCursor(next)}
function clearCursorPoints(){if(state.role==='director'&&state.cursorEdit&&!state.savingSync&&cursorDraft().length&&confirm('Clear all Rhythm Guide points and any repeats/jumps for this track? Previously saved legacy scrolling will be used instead.')){state.cursorGuideCountPending=null;cursorLineMode=null;cursorLineStart=null;state.cursorAlignment=null;state.cursorGuides=[];state.cursorRhythmNeedsGenerate=false;state.cursorRhythmConfig=null;state.cursorRepeatPick=null;commitCursorDraft([],-1)}}
async function saveCursorPoints(){
 if(state.role!=='director'||state.savingSync||!state.cursorDirty||state.dirty||state.markerEdit||state.cursorRepeatPick||!cursorReady())return;
 const sourceDraft=cursorDraft();const validated=state.cursorRhythmConfig?.coda?validateCursorDraft(sourceDraft.filter(p=>!p.rhythmSkipped),duration(),state.doc.numPages):validateCursorDraft(cursorDraft(),duration(),state.doc.numPages);if(!validated.ok){cursorEditorStatus(validated.error);toast(validated.error);return}
 if(state.cursorRhythmNeedsGenerate){toast('Generate the edited rhythm timings before saving.');return}
 let points=validated.points;const id=state.track.id,source=state.track,pdfId=state.pdf.id;
 if(!state.cursorShiftPending&&(state.cursorRhythmConfig?.repeats?.length||state.cursorRhythmConfig?.coda)){const r=rhythmResult();if(!r.ok){toast(r.error);return}points=r.playbackPoints.map(({time,page,x,y})=>({time,page,x,y}))}
 const existing=state.local?null:state.pro.entries[id]||null;const base=existing?.pdfId===pdfId?existing:{...state.cfg,pdfId,markers:state.markers,startPage:state.cfg.startPage||1,endPage:state.cfg.endPage||state.doc.numPages,startTime:state.cfg.startTime||0,endTime:state.cfg.endTime||duration()};
 const plan=state.cursorShiftPending?shiftRhythmPlan(state.cfg.cursorRhythm,points,points[0]?.time-state.cursorPoints[0]?.time):rhythmPlan(cursorDraft(),state.cursorRhythmConfig);
 if(!state.cursorShiftPending&&state.cursorRhythmConfig&&!plan){toast('Rhythm notation does not match the timestamps. Generate timings again before saving.');return}
 const entry={pdfId,cursorRhythm:plan,markers:base.markers,startPage:base.startPage,endPage:base.endPage,startTime:base.startTime,endTime:base.endTime,cursorPoints:points,...(base.derivedFrom?{derivedFrom:base.derivedFrom}:{})};
 const offsetOnly=state.cursorShiftPending;
 const matches=state.local||offsetOnly?[]:findCursorReuseTargets(source,entry,state.catalogue,state.pro.entries).map(t=>({...t,expected:state.pro.entries[t.track.id]||null}));
 const existingMaps=matches.filter(t=>t.hasCursorPoints);
 const overwrite=!existingMaps.length||confirm('Also replace existing Rhythm Guide points for '+existingMaps.length+' matched version(s)? Existing legacy scroll sync lines are preserved.');
 const selected=matches.filter(t=>!t.hasCursorPoints||overwrite);
 state.savingSync=true;renderCursorPoints();text('cursorSaveStatus','Saving Rhythm Guide points…');
 try{
  if(state.local){localStorage.setItem(state.localKey,JSON.stringify({...entry,updatedAt:new Date().toISOString()}));state.cfg={...state.cfg,...entry}}
  else {
   if(!state.authSession||!authClient.session||!authClient.supportsMedia)throw Error('Sign in to save shared Rhythm Guide mappings.');
   const saved=await authClient.sync(id,entry,existing);
   if(JSON.stringify(saved.entries?.[id]?.cursorPoints)!==JSON.stringify(points))throw Error('Rhythm Guide points were not confirmed by the library service. Refresh and retry.');
   if(plan&&JSON.stringify(saved.entries?.[id]?.cursorRhythm)!==JSON.stringify(plan))throw Error('Rhythm notation was not confirmed by the library service.');
   state.pro=saved;state.cfg={...state.cfg,...saved.entries[id],cursorRhythm:saved.entries[id].cursorRhythm??null};
  }
  const meterStored=offsetOnly||saveMeterMetadata(localStorage,meterStorageContext(),plan,points,state.cursorRhythmConfig,cursorDraft());
  const voltaStored=offsetOnly||saveVoltaMetadata(localStorage,meterStorageContext(),plan,points,state.cursorRhythmConfig,cursorDraft());
  const dottedStored=offsetOnly||saveDottedMetadata(localStorage,meterStorageContext(),plan,points,state.cursorRhythmConfig,cursorDraft());
  clearRhythmSelection();clearPlacementSelection();cursorLineMode=null;cursorLineStart=null;state.cursorGuideCountPending=null;state.cursorDirty=false;state.cursorShiftPending=false;state.cursorEdit=false;state.cursorPoints=points;state.cursorDraft=null;state.cursorTimedDraft=[];state.cursorAlignment=null;state.cursorGuides=[];state.cursorGuideStage=null;state.cursorGuideStart=null;state.cursorRhythmConfig=null;state.cursorRhythmNeedsGenerate=false;state.cursorRepeatPick=null;state.cursorSelected=-1;if(state.cursorAutoBefore!==null)state.auto=state.cursorAutoBefore;state.cursorAutoBefore=null;state.lastPos=null;let reused=0,failed=[];
  for(const target of selected){
   const cfg=target.cfg,expected=target.expected,shift=shiftCursorPoints(points,target.offset,cfg.endTime>0?cfg.endTime:Infinity);
   if(!shift.ok){failed.push(target.track.name+' (points outside saved timing range)');continue}
   const targetEntry={pdfId,cursorRhythm:shiftRhythmPlan(plan,shift.points,target.offset),markers:cfg.markers,startPage:cfg.startPage||1,endPage:Math.max(cfg.startPage||1,cfg.endPage||state.doc.numPages),startTime:cfg.startTime||0,endTime:cfg.endTime||Math.max(0,...cfg.markers.map(m=>m.time)),cursorPoints:shift.points,...(cfg.derivedFrom?{derivedFrom:cfg.derivedFrom}:{})};
   try{
    const next=await authClient.sync(target.track.id,targetEntry,expected);
    if(JSON.stringify(next.entries?.[target.track.id]?.cursorPoints)!==JSON.stringify(shift.points))throw Error('Not confirmed');
    state.pro=next;reused++;
   }catch(e){failed.push(target.track.name+' ('+e.message+')')}
  }
  if(!offsetOnly&&!state.local&&points.length&&matchingVersions(state.track,state.catalogue).some(t=>t.id!==id&&!state.pro.entries[t.id]?.cursorPoints?.length)){state.syncedMasterId=id;state.syncedMasterRhythm=true;}
  text('cursorSaveStatus','Saved '+points.length+' Rhythm Guide points. '+reused+' matched version(s) updated.'+(matches.length-selected.length?' '+(matches.length-selected.length)+' existing Rhythm Guide mapping(s) kept.':'')+(failed.length?' Skipped: '+failed.join('; '):'')+(!meterStored?' This browser could not remember meter and beat-unit display settings. Shared timings were saved.':'')+(!voltaStored?' This browser could not remember unique repeat/jump editor points. Shared playback timing was saved.':'')+(!dottedStored?' This browser could not remember dotted-triplet display notation. Shared playback timing was saved.':''));
  toast(!voltaStored?'Playback saved, but this browser could not remember the repeat/jump editor structure.':offsetOnly?'Rhythm Guide and scrolling offset saved for this track.':'Rhythm Guide points saved · '+reused+' other version(s) updated'+(failed.length?' · '+failed.length+' skipped':''));
 }catch(e){text('cursorSaveStatus','Rhythm Guide not saved: '+e.message);toast(e.message)}
 finally{state.savingSync=false;renderCursorPoints();renderMarkers();if(state.auto)syncToTime(true);if(!state.local){renderLibrary();text('mappedCount',state.catalogue.audio.filter(t=>t.legacy?.markers?.length||state.pro.entries[t.id]?.markers?.length||state.pro.entries[t.id]?.cursorPoints?.length).length)}}
}
function captureScoreAnchor(fraction=.5){if(!state.doc||!score.clientHeight)return null;const v=score.getBoundingClientRect(),y=v.top+score.clientHeight*fraction,x=v.left+score.clientWidth/2;let result=null,best=Infinity;for(const [page,p] of state.pages){if(p.div.hidden)continue;let r=p.div.getBoundingClientRect();if(r.height<=0||r.width<=0)continue;let distance=Math.max(r.top-y,y-r.bottom,0);if(distance<best){best=distance;result={page,progress:clamp((y-r.top)/r.height,0,1),x:clamp((x-r.left)/r.width,0,1),fraction};if(distance===0)break}}return result}
function restoreScoreAnchor(anchor){if(!anchor||!state.doc)return false;let p=state.pages.get(anchor.page);if(!p)return false;state.activePage=anchor.page;if(state.mode==='page')for(const [i,item] of state.pages)item.div.hidden=i!==anchor.page;let r=p.div.getBoundingClientRect(),v=score.getBoundingClientRect();if(!r.height)return false;score.scrollTop=clamp(pageTop(anchor.page)+r.height*anchor.progress-score.clientHeight*anchor.fraction,0,Math.max(0,score.scrollHeight-score.clientHeight));score.scrollLeft=clamp(r.left-v.left+score.scrollLeft+r.width*anchor.x-score.clientWidth/2,0,Math.max(0,score.scrollWidth-score.clientWidth));text('pageLabel','Page '+anchor.page+' / '+state.doc.numPages);renderPage(anchor.page);updateControls();return true}
// Track the last score-centre anchor while the viewport is stable. Resize
// callbacks fire after layout has changed; do not replace the pre-resize
// logical anchor until it is restored in the new viewport.
let playerViewport=null;
function rememberPlayerAnchor(force=false){
 if(state.view!=='player'||!state.doc||!score.clientHeight||!score.clientWidth){playerViewport=null;return}
 const width=score.clientWidth,height=score.clientHeight,token=state.pdfToken;
 if(!force&&playerViewport?.token===token&&(playerViewport.width!==width||playerViewport.height!==height))return;
 playerViewport={width,height,token,anchor:captureScoreAnchor(.5)};
}
function positionFullSyncDrawer(){
 if(state.view!=='player'||!state.fullSyncOpen)return;
 const grid=document.querySelector('#playerView .playergrid'),bounds=grid.getBoundingClientRect(),head=document.querySelector('#playerPanel .playhead').getBoundingClientRect(),transport=document.querySelector('#playerPanel .transport').getBoundingClientRect();
 grid.style.setProperty('--sync-drawer-top',Math.max(6,head.bottom-bounds.top+6)+'px');
 grid.style.setProperty('--sync-drawer-bottom',Math.max(6,bounds.bottom-transport.top+6)+'px');
}
function setFullSyncDrawer(open){
 const next=!!(open&&state.view==='player'&&state.role==='director'),changed=next!==state.fullSyncOpen&&state.view==='player'&&!!state.doc;
 const anchor=changed?captureScoreAnchor(.5):null;
 if(changed){resetCursorHop();cancelJump()}
 state.fullSyncOpen=next;
 document.body.classList.toggle('sync-drawer-open',state.fullSyncOpen);
 $('fullSyncToggle').setAttribute('aria-expanded',String(state.fullSyncOpen));
 positionFullSyncDrawer();
 if(changed){
  setCentreSpace(state.markerEdit||state.mode==='jump'&&(state.markers.length>0||!!state.cursorPoints?.length));refreshEditGuide();
  if(anchor)restoreScoreAnchor(anchor);
  state.lastPos=null;rememberPlayerAnchor(true);layoutTimelineMarkers();
 }
}
function applyPlayerLayout(){
 document.body.classList.toggle('player-workspace',state.view==='player');
 document.body.classList.toggle('fullscore',state.full);
 if(state.view!=='player'||state.role!=='director')setFullSyncDrawer(false);
 text('fullBtn',state.full?'Exit fullscreen':'Fullscreen');
 $('fullBtn').setAttribute('aria-pressed',String(state.full));
 $('fullBtn').title=state.full?'Return to workspace (F or Esc)':'Enter fullscreen (F)';
}
function resizePlayerLayout(){
 if(state.view!=='player')return;
 const width=score.clientWidth,height=score.clientHeight,previous=playerViewport;
 if(width>0&&height>0&&state.doc&&previous?.token===state.pdfToken&&(width!==previous.width||height!==previous.height)){
  cancelJump();
  setCentreSpace(state.markerEdit||state.mode==='jump'&&(state.markers.length>0||!!state.cursorPoints?.length));
  refreshEditGuide();
  if(previous.anchor)restoreScoreAnchor(previous.anchor);
  state.lastPos=null;
 }
 rememberPlayerAnchor(true);layoutTimelineMarkers();positionFullSyncDrawer();
}
function togglePlayerFullscreen(full=!state.full){
 if(state.view!=='player'||state.full===full)return;
 const anchor=captureScoreAnchor(.5);resetCursorHop();cancelJump();playerSearch.close();state.full=full;applyPlayerLayout();
 // Keep the same docked drawer state and logical score centre in either layout.
 applyZoom(state.zoom);setCentreSpace(state.markerEdit||state.mode==='jump'&&(state.markers.length>0||!!state.cursorPoints?.length));refreshEditGuide();
 if(anchor)restoreScoreAnchor(anchor);
 rememberPlayerAnchor(true);state.lastPos=null;layoutTimelineMarkers();positionFullSyncDrawer();
 window.scrollTo(0,0);
}
function exitPlayer(){if(state.view==='player')nav('library')}
function pageTop(i){let p=state.pages.get(i);return p?p.div.getBoundingClientRect().top-score.getBoundingClientRect().top+score.scrollTop:0}
// Sync jump is now the only automatic mode. Ignore older stored scroll preferences.
function setMode(){cancelJump();state.mode='jump';score.classList.remove('page-mode');for(const p of state.pages.values())p.div.hidden=false;state.lastPos=null;refreshEditGuide();syncToTime(true)}
function focusPage(i,progress=0,sync=true){if(!state.doc)return;i=clamp(Math.floor(i),1,state.doc.numPages);let changed=i!==state.activePage;state.activePage=i;let p=state.pages.get(i);if(!p)return;if(state.mode==='page'){for(const [n,v] of state.pages)v.div.hidden=n!==i;if(changed||!sync)score.scrollTop=0}else if(!sync){score.scrollTop=Math.max(0,pageTop(i)-8)}text('pageLabel','Page '+i+' / '+state.doc.numPages);for(const v of state.pages.values())v.mark.hidden=true;if(sync&&state.track&&state.markerEdit){p.mark.hidden=false;p.mark.style.top=(clamp(progress,0,1)*100)+'%'}renderPage(i);updateControls()}
function cancelJump(){if(state.jumpFrame)cancelAnimationFrame(state.jumpFrame);state.jumpFrame=0}
function moveScore(target,animate){cancelJump();let from=score.scrollTop;if(!animate||Math.abs(target-from)<3||matchMedia('(prefers-reduced-motion: reduce)').matches){score.scrollTop=target;return}let began=performance.now();function step(now){let t=clamp((now-began)/1500,0,1),eased=1-Math.pow(1-t,3);score.scrollTop=from+(target-from)*eased;state.jumpFrame=t<1?requestAnimationFrame(step):0}state.jumpFrame=requestAnimationFrame(step)}
function rhythmPlaybackRows(){
 if(state.markerEdit)return [];
 const points=state.cursorEdit&&state.cursorPhase==='timing'?state.cursorTimedDraft:state.cursorShiftPending?state.cursorDraft:state.cursorPoints;
 return rhythmLineMarkers(points);
}
function timelineMapping(){const rows=state.markerEdit?[]:rhythmLineMarkers(state.cursorShiftPending?state.cursorDraft:state.cursorPoints);return rows.length?rows:state.markers}
function syncToTime(force=false){
 if(state.songbookSwitching||!state.doc||!state.track||!canPlay()||!state.auto||state.markerEdit||state.inkGesture)return;
 const rows=rhythmPlaybackRows();
 if(rows.length){
  cancelJump();setCentreSpace(true);
  const animate=!force&&!audioEl.paused&&!audioEl.seeking&&!state.scrubbing&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
  const {row,next,ratio}=rhythmScrollAt(rows,position(),audioEl.playbackRate||state.rate,animate);
  if(state.activePage!==row.page)focusPage(row.page,row.progress,true);
  const targetFor=r=>{const p=state.pages.get(r.page);return p?clamp(pageTop(r.page)+p.div.offsetHeight*r.progress-score.clientHeight*.5,0,Math.max(0,score.scrollHeight-score.clientHeight)):score.scrollTop};
  const from=targetFor(row),target=next?from+(targetFor(next)-from)*ratio:from;
  if(force||Math.abs(score.scrollTop-target)>.5)score.scrollTop=target;
  state.lastPos=target;return;
 }
 let loc=selectMarkers({markers:state.markers,time:position(),duration:duration(),startPage:state.cfg.startPage||1,endPage:state.cfg.endPage||state.doc.numPages,startTime:state.cfg.startTime||0,endTime:state.cfg.endTime||duration(),pageCount:state.doc.numPages});
 let jump=state.mode==='jump'&&state.markers.length>0;
 setCentreSpace(jump);focusPage(loc.page,loc.progress,true);if(state.mode==='page')return;
 let p=state.pages.get(loc.page),target=pageTop(loc.page)+p.div.offsetHeight*loc.progress-score.clientHeight*(jump?.5:.23);
 if(jump){target=clamp(target,0,Math.max(0,score.scrollHeight-score.clientHeight));if(force||state.lastPos===null||Math.abs(state.lastPos-target)>2){state.lastPos=target;moveScore(target,!force&&!audioEl.paused)}return}
 if(loc.next){let n=state.pages.get(loc.next.page);if(n){let t2=pageTop(loc.next.page)+n.div.offsetHeight*loc.next.progress-score.clientHeight*.23;if(t2>=target)target=target+(t2-target)*loc.ratio}}
 if(force||Math.abs(score.scrollTop-target)>2)score.scrollTop=Math.max(0,Math.min(score.scrollHeight-score.clientHeight,target))
}
function manualPage(delta){if(!state.doc)return;cancelJump();state.auto=false;let current=state.mode==='page'?state.activePage:(captureScoreAnchor()?.page||state.activePage);focusPage(current+delta,0,false);updateControls();songbook.noteScroll()}
// Freehand annotations exist only for the currently opened player. Never store in Drive or browser storage.
const INK_NS='http://www.w3.org/2000/svg',INK_WIDTHS=[2,4,6,10,16],INK_COLOURS={red:'#dc2626',black:'#080808',white:'#ffffff'};
function setInkAspect(page,aspect){let p=state.pages.get(page);if(!p)return;p.inkHeight=1000/Math.max(.01,aspect);p.ink.setAttribute('viewBox','0 0 1000 '+p.inkHeight);for(let stroke of state.inkStrokes.get(page)||[])paintInk(page,stroke)}
function paintInk(page,stroke){let p=state.pages.get(page);if(!p||!stroke.points.length)return;if(!stroke.path){stroke.path=document.createElementNS(INK_NS,'path');stroke.path.setAttribute('data-colour',stroke.colour);stroke.path.setAttribute('stroke',INK_COLOURS[stroke.colour]);stroke.path.setAttribute('stroke-width',String(stroke.width));stroke.path.setAttribute('stroke-linecap','round');stroke.path.setAttribute('stroke-linejoin','round');stroke.path.setAttribute('fill','none');p.ink.append(stroke.path)}let coords=stroke.points.map(q=>[(q.x*1000).toFixed(2),(q.y*p.inkHeight).toFixed(2)]);let d=coords.map((q,i)=>(i?'L':'M')+q.join(' ')).join(' ');if(coords.length===1)d+=' l .01 0';stroke.path.setAttribute('d',d)}
function inkPoint(event,page){let r=state.pages.get(page).ink.getBoundingClientRect();return {x:clamp((event.clientX-r.left)/Math.max(1,r.width),0,1),y:clamp((event.clientY-r.top)/Math.max(1,r.height),0,1)}}
function distanceToSegment(q,a,b,w,h){let ax=(a.x-q.x)*w,ay=(a.y-q.y)*h,bx=(b.x-q.x)*w,by=(b.y-q.y)*h,dx=bx-ax,dy=by-ay,t=clamp(-(ax*dx+ay*dy)/(dx*dx+dy*dy||1),0,1);return Math.hypot(ax+t*dx,ay+t*dy)}
function eraseInkAt(page,q){let p=state.pages.get(page),list=state.inkStrokes.get(page)||[],r=p.ink.getBoundingClientRect();let kept=[];for(let stroke of list){let radius=Math.max(10,INK_WIDTHS[state.inkSize]*1.25)+stroke.width*r.width/2000,hit=stroke.points.some((a,i)=>distanceToSegment(q,a,stroke.points[i+1]||a,r.width,r.height)<=radius);if(hit)stroke.path?.remove();else kept.push(stroke)}state.inkStrokes.set(page,kept)}
function beginInk(e,page){let p=state.pages.get(page);if(!state.drawMode||state.inkGesture||!p?.rendered||(e.pointerType==='mouse'&&e.button!==0))return;e.preventDefault();e.stopPropagation();cancelJump();let point=inkPoint(e,page),gesture={page,pointer:e.pointerId,mode:state.inkTool,stroke:null,before:inkHistory.capture(state.inkStrokes,[page])};state.inkGesture=gesture;try{p.div.setPointerCapture(e.pointerId)}catch{}if(gesture.mode==='eraser')eraseInkAt(page,point);else{let stroke={colour:gesture.mode,width:INK_WIDTHS[state.inkSize],points:[point],path:null};gesture.stroke=stroke;let list=state.inkStrokes.get(page)||[];list.push(stroke);state.inkStrokes.set(page,list);paintInk(page,stroke)}}
function moveInk(e,page){let g=state.inkGesture;if(!g||g.page!==page||g.pointer!==e.pointerId)return;e.preventDefault();e.stopPropagation();let events=e.getCoalescedEvents?.()||[],points=events.length?events:[e];for(let sample of points){let q=inkPoint(sample,page);if(g.mode==='eraser'){eraseInkAt(page,q);continue}let a=g.stroke.points.at(-1);if(g.stroke.points.length<6000&&Math.hypot(q.x-a.x,q.y-a.y)>.0004)g.stroke.points.push(q)}if(g.stroke)paintInk(page,g.stroke)}
function finishInk(e,resume=true){let g=state.inkGesture;if(!g||(e?.pointerId!=null&&e.pointerId!==g.pointer))return;if(e?.type==='pointerup')moveInk(e,g.page);state.inkGesture=null;inkHistory.record(g.before,state.inkStrokes);refreshInkUndo();let p=state.pages.get(g.page);try{if(p?.div.hasPointerCapture(g.pointer))p.div.releasePointerCapture(g.pointer)}catch{}if(resume&&!audioEl.paused&&state.auto){state.lastPos=null;syncToTime(true)}}
// Native mouse cursor, with a centred dot matching the selected pen size and colour.
// Dual outlines make a white or black pen visible on both score themes.
function inkPointerCss(tool,size){
 const erasing=tool==='eraser',diameter=erasing?Math.max(20,INK_WIDTHS[size]*2.5):INK_WIDTHS[size],radius=diameter/2;
 const fill=erasing?'none':INK_COLOURS[tool]||INK_COLOURS.red;
 const extent=Math.ceil(Math.max(32,diameter+8)/2)*2,center=extent/2;
 const svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+extent+'" height="'+extent+'" viewBox="0 0 '+extent+' '+extent+'"><circle cx="'+center+'" cy="'+center+'" r="'+(radius+1.25)+'" fill="none" stroke="#ffffff" stroke-width="1.5"/><circle cx="'+center+'" cy="'+center+'" r="'+(radius+.6)+'" fill="none" stroke="#111111" stroke-width="1"/><circle cx="'+center+'" cy="'+center+'" r="'+radius+'" fill="'+fill+'" /></svg>';
 return 'url("data:image/svg+xml,'+encodeURIComponent(svg)+'") '+center+' '+center+', default';
}
function refreshInkTools(){if(!state.drawMode)inkUndoHold.stop();score.style.setProperty('--ink-pointer',inkPointerCss(state.inkTool,state.inkSize));score.classList.toggle('ink-mode',state.drawMode);score.classList.toggle('ink-erasing',state.drawMode&&state.inkTool==='eraser');$('drawTools').hidden=!state.drawMode;$('drawToggle').setAttribute('aria-pressed',String(state.drawMode));for(let [id,tool]of [['inkRed','red'],['inkBlack','black'],['inkWhite','white'],['inkEraser','eraser']])$(id).setAttribute('aria-pressed',String(state.inkTool===tool));$('inkSize').value=String(state.inkSize);refreshInkUndo()}
function setDrawMode(on,resume=true){if(on&&state.role!=='director')return;if(on&&state.cursorEdit){toast('Finish Rhythm Guide editing before drawing.');return}if(on&&(!state.doc||state.markerEdit)){if(state.markerEdit)toast('Exit sync editing before drawing on the score.');return}if(!on)finishInk(null,resume);state.drawMode=!!on;refreshInkTools()}
function selectInkTool(tool){state.inkTool=tool;refreshInkTools()}
function refreshInkUndo(){$('inkUndo').disabled=!inkHistory.canUndo}
function undoInk(){if(state.role!=='director'||!state.drawMode||!state.doc||state.markerEdit)return false;finishInk(null,false);const changed=inkHistory.undo(state.inkStrokes,(page,restored,current)=>{const p=state.pages.get(page);if(!p)return;const restoredSet=new Set(restored);for(const stroke of current)if(!restoredSet.has(stroke))stroke.path?.remove();for(const stroke of restored){if(stroke.path?.parentNode!==p.ink)paintInk(page,stroke);if(stroke.path)p.ink.append(stroke.path)}});refreshInkUndo();return changed}
function clearInk(){if(![...state.inkStrokes.values()].some(x=>x.length))return;if(!confirm('Clear all temporary drawings on this score? You can undo this action.'))return;finishInk(null,false);let before=inkHistory.capture(state.inkStrokes);for(let list of state.inkStrokes.values())for(let s of list)s.path?.remove();state.inkStrokes.clear();inkHistory.record(before,state.inkStrokes);refreshInkUndo()}
function onScoreTap(event,i){if(state.cursorEdit&&!state.drawMode){if(!handleLinePick(event,i))addCursorPoint(event,i);return}if(state.drawMode||!state.doc||!state.track||!state.markerEdit||!canPlay())return;let rect=state.pages.get(i).div.getBoundingClientRect();let progress=clamp((event.clientY-rect.top)/Math.max(1,rect.height),0,1);putMarker({time:position(),page:i,progress})}
function putMarker(m){state.markers=normaliseMarkers([...state.markers,m],duration(),state.doc?.numPages||Infinity);state.dirty=true;renderMarkers();focusPage(m.page,m.progress,true);toast('Marked '+fmt(m.time)+' · page '+m.page)}
function setCentreSpace(active,preserve=false){let before=Number.parseFloat(score.style.getPropertyValue('--centre-space'))||0,next=active?Math.ceil(score.clientHeight/2):0,top=score.scrollTop;if(before===next)return;score.style.setProperty('--centre-space',next+'px');if(preserve)score.scrollTop=top+next-before}
function refreshEditGuide(){let guide=$('syncCrosshair'),visible=state.markerEdit&&!!state.doc&&!!state.track;guide.hidden=!visible;if(!visible)return;setCentreSpace(true,true);guide.style.top=score.clientHeight/2+'px';guide.style.width=score.clientWidth+'px'}
function markAtPlayhead(){if(!state.doc||!state.markerEdit||!canPlay())return;refreshEditGuide();const box=score.getBoundingClientRect(),y=box.top+score.clientHeight/2;for(let [i,p]of state.pages){if(p.div.hidden)continue;let r=p.div.getBoundingClientRect();if(r.top<=y&&r.bottom>=y){putMarker({time:position(),page:i,progress:clamp((y-r.top)/r.height,0,1)});return}}toast('Align the crosshair on a PDF page before marking.')}
function toggleMarkerMode(){if(state.role!=='director')return;if(!state.markerEdit&&$('legacySync'))$('legacySync').open=true;if(state.cursorEdit||state.cursorDirty){toast('Save and finish Rhythm Guide editing before editing sync lines.');return}if(!state.markerEdit&&state.drawMode)setDrawMode(false,false);state.markerEdit=!state.markerEdit;if(state.markerEdit){cancelJump();state.auto=false;text('syncInfo','Editing · align the score with the centre crosshair and press Q (or Mark at playhead), or tap any score position.')}else{text('syncInfo',state.markers.length?'Mapped sync markers ready.':'No markers. Time-based scrolling will be used.');state.auto=true;syncToTime(true)}renderMarkers();updateControls()}
function field(label,value,min,max,step,onchange){let l=node('label',label,'tiny');l.style.margin='0';let f=document.createElement('input');f.type='number';f.min=min;f.max=max;f.step=step;f.value=value;f.setAttribute('aria-label',label);f.onchange=()=>onchange(Number(f.value));l.append(f);return l}
// The timeline uses the normalized chronological marker list, not separate saved data.
let cursorStartDrag=null,suppressCursorStartClick=false;
function canShiftCursorStart(){
 return state.role==='director'&&cursorReady()&&state.cursorPoints.length>0&&!state.cursorEdit&&!state.markerEdit&&!state.dirty&&!state.savingSync&&(!state.cursorDirty||state.cursorShiftPending);
}
function shownCursorStart(){return (state.cursorShiftPending?state.cursorDraft:state.cursorPoints)?.[0]?.time}
function renderCursorStartMarker(){
 const lane=$('cursorStartLane'),marker=$('cursorStartMarker'),actions=$('cursorOffsetActions'),time=shownCursorStart(),d=duration();
 lane.hidden=!cursorReady()||!Number.isFinite(time);
 actions.hidden=!state.cursorShiftPending||lane.hidden;
 if(lane.hidden)return;
 const width=lane.clientWidth;
 if(width)marker.style.left=clamp(8+time/d*Math.max(0,width-16),11,Math.max(11,width-11))+'px';
 const editable=canShiftCursorStart();
 marker.classList.toggle('can-drag',editable);marker.classList.toggle('pending',state.cursorShiftPending);
 marker.title='Rhythm Guide start · '+time.toFixed(2)+'s'+(editable?' · drag or use Left/Right to adjust all Rhythm Guide timing':' · click to seek');
 marker.setAttribute('aria-label',marker.title);
 if(state.cursorShiftPending){const shift=time-state.cursorPoints[0].time;text('cursorOffsetStatus','Rhythm Guide '+time.toFixed(2)+'s · '+(shift>=0?'+':'')+shift.toFixed(2)+'s (unsaved)')}
 $('cursorOffsetSave').disabled=state.savingSync||!editable;$('cursorOffsetCancel').disabled=state.savingSync;
}
function previewCursorStart(time){
 if(!canShiftCursorStart())return;
 const result=alignCursorStart(state.cursorPoints,time,duration());if(!result)return;
 if(Math.abs(result.offset)<1e-7){state.cursorShiftPending=false;state.cursorDirty=false;state.cursorDraft=null;state.cursorTimedDraft=[]}
 else{state.cursorShiftPending=true;state.cursorDirty=true;state.cursorDraft=result.points;state.cursorTimedDraft=result.points}
 resetCursorHop();renderCursorStartMarker();renderTimelineMarkers();updateScoreCursor();if(state.auto)syncToTime(true);
}
function beginCursorStartDrag(e){
 if(!canShiftCursorStart()||(e.pointerType==='mouse'&&e.button!==0))return;
 e.preventDefault();e.stopPropagation();suppressCursorStartClick=false;
 const marker=$('cursorStartMarker');marker.focus({preventScroll:true});const width=$('cursorStartLane').clientWidth;
 cursorStartDrag={id:e.pointerId,x:e.clientX,start:shownCursorStart(),width:Math.max(1,width-16),moved:false,token:state.loadToken};
 marker.setPointerCapture(e.pointerId);
}
function moveCursorStartDrag(e){
 const drag=cursorStartDrag;if(!drag||e.pointerId!==drag.id||drag.token!==state.loadToken)return;
 const dx=e.clientX-drag.x;if(!drag.moved&&Math.abs(dx)<3)return;
 drag.moved=true;suppressCursorStartClick=true;$('cursorStartMarker').classList.add('dragging');
 previewCursorStart(Math.round((drag.start+dx/drag.width*duration())*100)/100);
}
function endCursorStartDrag(e,discard=false){
 const drag=cursorStartDrag;if(!drag||(e?.pointerId!=null&&e.pointerId!==drag.id))return;
 cursorStartDrag=null;$('cursorStartMarker').classList.remove('dragging');
 if(discard&&drag.token===state.loadToken&&drag.moved)previewCursorStart(drag.start);
 if(drag.moved){renderCursorPoints();cursorEditorStatus(state.cursorShiftPending?'Rhythm Guide offset preview. Save offset to keep this timing.':'Rhythm Guide timing restored.')}
 setTimeout(()=>{suppressCursorStartClick=false},0);
}
function resetCursorOffset(){
 if(!state.cursorShiftPending||state.savingSync)return;
 state.cursorShiftPending=false;state.cursorDirty=false;state.cursorDraft=null;state.cursorTimedDraft=[];resetCursorHop();renderCursorPoints();renderTimelineMarkers();if(state.auto)syncToTime(true);cursorEditorStatus('Original Rhythm Guide timing restored.');
}
function renderTimelineMarkers(){
 const lane=$('timelineMarkerLane'),rail=$('timelineMarkers');rail.replaceChildren();timelineButtons=[];activeTimelineMarker=-1;
 lane.hidden=!canPlay()||!state.doc||!timelineMapping().length;
 renderCursorStartMarker();if(lane.hidden)return;
 for(let [i,m] of timelineMapping().entries()){
  const b=btn(String(i+1),()=>{clearMarkerDigits();jumpToMarker(i+1)},'timeline-marker');
  b.title='Marker '+(i+1)+' · '+m.time.toFixed(2)+'s · Page '+m.page;
  b.setAttribute('aria-label','Sync marker '+(i+1)+', '+m.time.toFixed(2)+' seconds, page '+m.page);
  rail.append(b);timelineButtons.push(b);
 }
 layoutTimelineMarkers();updateTimelineMarker(position());
}
function layoutTimelineMarkers(){
 renderCursorStartMarker();const rail=$('timelineMarkers'),width=rail.clientWidth,d=duration();if(!width||!d||!timelineButtons.length)return;
 const lanes=[];
 for(let [i,b] of timelineButtons.entries()){
  const w=Math.max(20,12+String(i+1).length*7),x=clamp(8+timelineMapping()[i].time/d*Math.max(0,width-16),w/2+1,Math.max(w/2+1,width-w/2-1));
  let row=lanes.findIndex(right=>right+3<=x-w/2);if(row<0)row=lanes.length;
  lanes[row]=x+w/2;b.style.width=w+'px';b.style.left=x+'px';b.style.top=(row*23+1)+'px';
 }
 rail.style.height=Math.max(23,lanes.length*23)+'px';
}
function updateTimelineMarker(time){
 if(!timelineButtons.length)return;
 let lo=0,hi=timelineButtons.length;while(lo<hi){const mid=(lo+hi)>>1;if(timelineMapping()[mid].time<=time+.001)lo=mid+1;else hi=mid}
 const next=lo-1;if(next===activeTimelineMarker)return;
 if(activeTimelineMarker>=0){timelineButtons[activeTimelineMarker]?.classList.remove('current');timelineButtons[activeTimelineMarker]?.removeAttribute('aria-current')}
 activeTimelineMarker=next;
 if(next>=0){timelineButtons[next]?.classList.add('current');timelineButtons[next]?.setAttribute('aria-current','true')}
}
function jumpToMarker(n){
 if(!canPlay()||!state.doc||state.view!=='player'||!Number.isInteger(n)||n<1||n>timelineMapping().length)return false;
 const m=timelineMapping()[n-1];cancelCount();resetScrub();cancelJump();
 // A marker outside the active loop must not be clamped back inside or immediately loop back.
 if(state.loop&&(m.time<state.a||m.time>=state.b-.03)){state.loop=false;updateLoopUI()}
 audioEl.currentTime=clamp(m.time,0,duration());state.lastPos=null;
 const centred=state.mode==='jump'||state.markerEdit;setCentreSpace(centred);
 focusPage(m.page,m.progress,true);
 if(state.mode!=='page'){
  const p=state.pages.get(m.page);if(p){const target=clamp(pageTop(m.page)+p.div.offsetHeight*m.progress-score.clientHeight*(centred?.5:.23),0,Math.max(0,score.scrollHeight-score.clientHeight));state.lastPos=target;moveScore(target,false)}
 }
 updateControls();return true;
}
function clearMarkerDigits(){clearTimeout(markerDigitTimer);markerDigitTimer=0;markerDigits='';$('markerKeyHint').hidden=true}
function commitMarkerDigits(){const value=Number(markerDigits);clearMarkerDigits();if(!jumpToMarker(value))toast('No sync marker '+value)}
function handleMarkerKey(key){
 const count=timelineMapping().length;if(!canPlay()||!state.doc||!count)return false;
 if(key==='Enter'&&markerDigits){commitMarkerDigits();return true}
 if(!/^\d$/.test(key))return false;
 if(!markerDigits&&key==='0')return false;
 clearTimeout(markerDigitTimer);markerDigits+=key;
 const n=Number(markerDigits),prefixPossible=n*10<=count;
 if(markerDigits.length===1&&n<=count&&!prefixPossible){commitMarkerDigits();return true}
 if(n>count||markerDigits.length>String(count).length){commitMarkerDigits();return true}
 const hint=$('markerKeyHint');hint.hidden=false;hint.textContent='Marker '+markerDigits+' · Enter to jump';
 // Ambiguous one-digit prefix waits briefly for another digit, then acts normally.
 // Multi-digit selections require Enter; a longer timeout cancels without movement.
 markerDigitTimer=setTimeout(()=>{if(state.view!=='player'||$('modal').childElementCount){clearMarkerDigits();return}if(markerDigits.length===1)commitMarkerDigits();else clearMarkerDigits()},markerDigits.length===1?650:4000);
 return true;
}
function renderMarkers(){clearMarkerDigits();renderTimelineMarkers();renderCursorPoints();let list=$('markerList');list.replaceChildren();list.hidden=!state.markerEdit;refreshEditGuide();if(!state.markerEdit)for(const v of state.pages.values())v.mark.hidden=true;text('syncCount',timelineMapping().length+' lines');text('markerMode',state.markerEdit?'Exit sync edit':'Edit sync');$('markerMode').disabled=!state.track||!state.pdf;$('markerMode').classList.toggle('pressed',state.markerEdit);$('addMarker').disabled=!state.markerEdit||!canPlay();$('saveMarkers').disabled=!state.track||!state.pdf||!state.dirty;$('clearMarkers').disabled=!state.markers.length||!state.markerEdit;
if(state.track&&state.pdf){let message=node('p',state.markerEdit?'Edit time (seconds), page and vertical position (%).':'Saved mapping controls the scroll path.','marker-caption');list.append(message);state.markers.forEach((m,i)=>{let row=node('div',null,'marker-edit');if(state.markerEdit){const change=(k,v)=>{state.markers[i][k]=k==='progress'?clamp(v/100,0,1):k==='page'?clamp(Math.floor(v),1,state.doc.numPages):clamp(v,0,duration());state.markers=normaliseMarkers(state.markers,duration(),state.doc.numPages);state.dirty=true;renderMarkers()};row.append(field('Time #'+(i+1),m.time.toFixed(1),0,duration(),'.1',v=>change('time',v)),field('Page',m.page,1,state.doc?.numPages||1,1,v=>change('page',v)),field('Y %',Math.round(m.progress*100),0,100,1,v=>change('progress',v)),btn('×',()=>{state.markers.splice(i,1);state.dirty=true;renderMarkers()},'danger'))}else{row.style.gridTemplateColumns='1fr auto';row.append(node('span',fmt(m.time)+' · P'+m.page+' · '+Math.round(m.progress*100)+'%'),btn('Seek',()=>seekTo(m.time,true)))}list.append(row)});
if(state.markerEdit&&state.doc){let range=node('div',null,'fields');range.append(field('Start page',state.cfg.startPage||1,1,state.doc.numPages,1,v=>{state.cfg.startPage=clamp(Math.floor(v),1,state.cfg.endPage||state.doc.numPages);state.dirty=true;renderMarkers()}),field('End page',state.cfg.endPage||state.doc.numPages,1,state.doc.numPages,1,v=>{state.cfg.endPage=clamp(Math.floor(v),state.cfg.startPage||1,state.doc.numPages);state.dirty=true;renderMarkers()}));let range2=node('div',null,'fields');range2.append(field('Start seconds',state.cfg.startTime||0,0,duration(),'.1',v=>{state.cfg.startTime=clamp(v,0,Math.max(0,(state.cfg.endTime||duration())-.1));state.dirty=true;renderMarkers()}),field('End seconds',state.cfg.endTime||duration(),0,duration(),'.1',v=>{state.cfg.endTime=clamp(v,Math.min(duration(),(state.cfg.startTime||0)+.1),duration());state.dirty=true;renderMarkers()}));list.append(node('p','Fallback range (used only without markers)','marker-caption'),range,range2)}}
if(!state.markerEdit)text('syncInfo',state.cursorPoints.length?'Rhythm Guide controls scrolling, even when the ball is hidden.':state.markers.length?'Legacy scroll mapping (fallback until you save a Rhythm Guide).':'Map the Rhythm Guide to enable unified scrolling. Unmapped scores use time-based scrolling.')}
async function saveSync(){if(state.role!=='director'||state.savingSync)return;if(state.cursorDirty){toast('Save Rhythm Guide points separately before saving sync lines.');return}if(!state.track||!state.pdf||!state.doc)return;const entry={pdfId:state.pdf.id,markers:normaliseMarkers(state.markers,duration(),state.doc.numPages),...(state.cfg.cursorPoints?{cursorPoints:normaliseCursorPoints(state.cfg.cursorPoints),cursorRhythm:restoreRhythmPlan(state.cfg.cursorRhythm,normaliseCursorPoints(state.cfg.cursorPoints))?state.cfg.cursorRhythm:null}:{}),startPage:state.cfg.startPage||1,endPage:state.cfg.endPage||state.doc.numPages,startTime:state.cfg.startTime||0,endTime:state.cfg.endTime||duration(),updatedAt:new Date().toISOString(),...((state.reuseProvenance||state.cfg.derivedFrom)?{derivedFrom:state.reuseProvenance||state.cfg.derivedFrom}: {})};state.savingSync=true;$('saveMarkers').disabled=true;text('syncSaveStatus','Saving…');try{if(state.local){localStorage.setItem(state.localKey,JSON.stringify(entry));text('syncSaveStatus','Saved to this browser only.')}else if(state.authSession&&authClient.supportsMedia){state.pro=await authClient.sync(state.track.id,entry,state.pro.entries[state.track.id]||null);text('syncSaveStatus','Saved to authorised library sync metadata.')}else{assertConnected();let meta=await exact(PRO_MANIFEST,state.root.id);let current=meta?parsePro(await fileJson(meta.id)):{format:'DT Music Trainer Pro Sync Workspace',version:1,entries:{}};if(state.reuseProvenance&&JSON.stringify(current.entries[state.track.id]||null)!==JSON.stringify(state.pro.entries[state.track.id]||null))throw Error('Target sync was changed on another device. Refresh and review before saving.');current.entries[state.track.id]=entry;let data=new Blob([JSON.stringify(current)],{type:'application/json'});if(meta){let check=await exact(PRO_MANIFEST,state.root.id);if(!check||check.id!==meta.id||check.modifiedTime!==meta.modifiedTime)throw Error('Sync metadata changed on another device. Refresh catalogue before saving.');await drive(UPLOAD+'/files/'+encodeURIComponent(meta.id)+'?uploadType=media&fields=id,modifiedTime',{method:'PATCH',headers:{'Content-Type':'application/json'},body:data})}else{let boundary='dtpro_'+crypto.randomUUID().replaceAll('-',''),metaJson=JSON.stringify({name:PRO_MANIFEST,mimeType:'application/json',parents:[state.root.id]}),body=new Blob(['--'+boundary+'\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n'+metaJson+'\r\n--'+boundary+'\r\nContent-Type: application/json\r\n\r\n',data,'\r\n--'+boundary+'--'],{type:'multipart/related; boundary='+boundary});await drive(UPLOAD+'/files?uploadType=multipart&fields=id,modifiedTime',{method:'POST',headers:{'Content-Type':'multipart/related; boundary='+boundary},body})}state.pro=current;state.proFile=await exact(PRO_MANIFEST,state.root.id);text('syncSaveStatus','Saved in separate Pro sync metadata. Original files untouched.')}state.dirty=false;state.cfg={...entry};if(!state.local&&entry.markers.length){state.syncedMasterId=state.track.id;state.syncedMasterRhythm=false;}toast('Sync mapping saved');if(state.markerEdit)toggleMarkerMode();else renderMarkers()}catch(e){text('syncSaveStatus','Not saved: '+e.message);toast(e.message);$('saveMarkers').disabled=false}finally{state.savingSync=false;renderCursorPoints()}}
const playerSearch=createPlayerSearch({state,authClient,$,select:async(track,pdf)=>{
 if(state.savingSync){toast('Wait for sync saving to finish.');return}
 if(!state.authSession||!authClient.session||!state.catalogue.byId.has(track.id)||!state.catalogue.byId.has(pdf.id))return;
 if(state.role==='director'&&!state.local&&state.syncedMasterId===state.track?.id){const master=state.catalogue.byId.get(state.syncedMasterId),versions=master?matchingVersions(master,state.catalogue):[];if(master){if(!confirmLeave())return;audioEl.pause();state.syncedMasterId=null;const rhythm=!!state.syncedMasterRhythm;state.syncedMasterRhythm=false;bulkSync.reviewAfterSave(master,versions,rhythm);toast('Review matching versions, then select your next track.');return}}
 await openTrack(track,pdf,state.full)
}});
function openEmptyPlayer(){
 if(!state.authSession||!authClient.session){showAccountLogin();return false}
 if(state.view==='player'){if(state.full)togglePlayerFullscreen(false);return true}
 if(state.savingSync||!confirmLeave())return false;
 stopMedia();state.local=false;state.cfg={};state.auto=true;state.countIn=false;state.rate=1;state.zoom=prefs.zoom;
 text('playerTitle','Lesson player');text('playerSubtitle','Select a synced track');playerSearch.updateTitle('');text('scoreTitle','Select a synced track');text('pageLabel','No PDF selected');text('cacheStatus','');mediaStatus('Choose a synced track from the search field below.');$('speed').value='1';
 score.replaceChildren(node('div','Search for a synced song in the player below to begin.','empty'));
 showView('player',false);applyZoom(state.zoom);applyScoreTheme();setMode(prefs.mode,false);updateLoopUI();renderMarkers();updateControls();return true;
}
function nav(which,loadManagement=true){if(which==='player')return openEmptyPlayer();if(state.savingSync){toast('Wait for sync saving to finish.');return}if(!confirmLeave())return false;if(['accounts','students','assignments'].includes(which)&&!management.allowed(which))return false;const returning=state.view==='player'&&which==='library';const master=returning&&state.role==='director'&&!state.local&&state.syncedMasterId===state.track?.id?state.catalogue.byId.get(state.syncedMasterId):null;const rhythm=!!state.syncedMasterRhythm;showView(which);if(returning)renderLibrary();if(master){bulkSync.reviewAfterSave(master,matchingVersions(master,state.catalogue),rhythm)}if(loadManagement&&['accounts','students','assignments'].includes(which))management.open(which);return true}
$('navHome').onclick=()=>nav('home');$('navLibrary').onclick=()=>nav('library');$('navPlayer').onclick=()=>nav('player');$('connectDrive').onclick=()=>connectDrive();$('homeConnect').onclick=()=>state.authSession&&authClient.session?nav('library'):connectDrive();$('teacherGoogle').onclick=()=>{};$('navAccounts').onclick=()=>nav('accounts');$('navStudents').onclick=()=>nav('students');$('navAssignments').onclick=()=>nav('assignments');$('disconnect').onclick=()=>{if(state.savingSync){toast('Wait for saving to finish.');return}if(confirmLeave())disconnect()};$('localButton').onclick=localDialog;$('libLocal').onclick=localDialog;$('refreshLibrary').onclick=()=>{if(state.token||state.authSession)loadCatalogue().catch(e=>toast(e.message));else connectDrive()};$('search').oninput=songLibrary.scheduleSearch;$('instrument').onchange=renderLibrary;$('backToLibrary').onclick=()=>nav('library');
$('cursorGlobalBounds').onclick=()=>beginBoundaryPick('global-start');$('cursorGlobalRow').onclick=()=>beginBoundaryPick('global-row');$('cursorCancelBounds').onclick=cancelBoundaryPick;$('cursorResetGlobal').onclick=()=>{if(placementAllowed()&&updateBoundary('global',null,null))cursorEditorStatus('Global guidelines cleared. Line overrides are kept.')};$('cursorResetLine').onclick=clearCurrentLineBoundary;
$('cursorGuideVisualSpacing').onclick=()=>startVisualSpacing('new');$('cursorGroupVisualSpacing').onclick=()=>startVisualSpacing('group');$('cursorSpacingConfirm').onclick=confirmVisualSpacing;$('cursorSpacingCancel').onclick=cancelVisualSpacing;
$('cursorGroupMulti').onclick=togglePlacementMulti;$('cursorGroupDeselect').onclick=deselectPlacement;$('cursorGroupApply').onclick=applyGroupSpacing;$('cursorGroupGap').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();e.stopPropagation();applyGroupSpacing()}};
$('cursorRhythmMulti').onclick=()=>rhythmMultiMode?resetRhythmMulti():toggleRhythmMulti();$('cursorRhythmChoose').onclick=applySelectedRhythm;$('cursorRhythmDeselect').onclick=resetRhythmMulti;
$('cursorCopyLine').onclick=beginCopyLine;$('cursorPasteLine').onclick=beginPasteLine;$('cursorCancelLine').onclick=cancelLinePick;$('cursorGuideFill').onclick=fillGuideCount;$('cursorGuideSkip').onclick=cancelGuideCount;$('cursorGuideCount').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();e.stopPropagation();fillGuideCount()}else if(e.key==='Escape'){e.preventDefault();e.stopPropagation();cancelGuideCount()}};
$('playBtn').onclick=togglePlay;$('stop').onclick=stopPlayback;$('rewind').onclick=()=>seekTo(position()-5,true);$('forward').onclick=()=>seekTo(position()+5,true);$('seek').onpointerdown=beginScrub;$('seek').oninput=handleSeekInput;$('seek').onchange=finishScrub;$('seek').onblur=finishScrub;window.addEventListener('pointerup',finishScrub);window.addEventListener('pointercancel',finishScrub);window.addEventListener('blur',finishScrub);$('speed').onchange=setRate;$('autoBtn').onclick=()=>{state.auto=!state.auto;if(!state.auto)cancelJump();if(state.auto&&state.markerEdit)state.markerEdit=false;updateControls();renderMarkers();if(state.auto)syncToTime(true)};$('loopBtn').onclick=toggleLoop;$('rangeA').oninput=e=>setA(Number(e.target.value));$('rangeB').oninput=e=>setB(Number(e.target.value));$('setA').onclick=()=>setA(position());$('setB').onclick=()=>setB(position());$('jumpA').onclick=()=>seekTo(state.a,true);$('countBtn').onclick=()=>{state.countIn=!state.countIn;updateControls();if(state.countIn)toast('Count-in: 4 beats. Set the BPM next to the button.')};$('zoomOut').onclick=()=>setZoom(state.zoom-5);$('zoomIn').onclick=()=>setZoom(state.zoom+5);$('zoomRange').oninput=e=>setZoom(Number(e.target.value));$('fitWidth').onclick=()=>setZoom(100);$('fitPage').onclick=fitPage;$('fullBtn').onclick=()=>togglePlayerFullscreen();$('exitPlayerBtn').onclick=exitPlayer;$('fullSyncToggle').onclick=()=>setFullSyncDrawer(!state.fullSyncOpen);$('closeFullSync').onclick=()=>setFullSyncDrawer(false);$('scoreThemeBtn').onclick=toggleScoreTheme;$('scoreCursorBtn').onclick=toggleScoreCursor;$('drawToggle').onclick=()=>setDrawMode(!state.drawMode);$('inkRed').onclick=()=>selectInkTool('red');$('inkBlack').onclick=()=>selectInkTool('black');$('inkWhite').onclick=()=>selectInkTool('white');$('inkEraser').onclick=()=>selectInkTool('eraser');$('inkSize').onchange=e=>{state.inkSize=clamp(Number(e.target.value)||0,0,INK_WIDTHS.length-1);refreshInkTools()};$('inkUndo').onclick=undoInk;$('inkClear').onclick=clearInk;$('inkDone').onclick=()=>setDrawMode(false);$('prevPage').onclick=()=>manualPage(-1);$('nextPage').onclick=()=>manualPage(1);$('cursorEdit').onclick=toggleCursorEdit;$('cursorPlacement').onclick=()=>setCursorPass('placement');$('cursorTiming').onclick=()=>setCursorPass('timing');$('cursorRhythm').onclick=()=>setCursorPass('rhythm');$('cursorRhythmBpm').onchange=e=>updateRhythmConfig('bpm',e.target.value===''?NaN:Number(e.target.value));$('cursorRhythmStart').onchange=e=>updateRhythmConfig('start',e.target.value===''?NaN:Number(e.target.value));$('cursorRhythmDefault').onchange=e=>updateRhythmConfig('defaultBeats',e.target.value);$('cursorRhythmPlayhead').onclick=()=>updateRhythmConfig('start',position());$('cursorRhythmGenerate').onclick=generateRhythmTiming;$('cursorRepeatStart').onclick=beginRepeatPick;$('cursorRepeatApply').onclick=applyRepeatSection;$('cursorRepeatCancel').onclick=()=>{state.cursorRepeatPick=null;renderCursorPoints()};$('cursorRhythmReset').onclick=()=>{if(rhythmAllowed()&&confirm('Reset all rhythmic durations and tempo changes to the default? Recorded timestamps stay until you Generate timings.')){state.cursorDraft=cursorDraft().map(p=>({...p,rhythmBeats:null,rhythmRest:false,rhythmTempo:null,rhythmNotationKind:null}));state.cursorRhythmNeedsGenerate=true;renderCursorPoints()}};$('cursorGuide').onclick=startCursorGuide;$('cursorAlignment').onclick=()=>{if(state.cursorEdit&&state.cursorPhase==='placement'&&!state.savingSync){state.cursorAlignment=null;state.cursorGuideStage=null;state.cursorGuideStart=null;renderCursorPoints()}};$('cursorSpaceNext').onclick=addSpacedCursorPoint;$('cursorSpacing').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();$('cursorSpacing').blur()}});$('cursorMarkNext').onclick=markNextCursor;$('cursorRecordSelected').onclick=()=>recordPlannedCursor(state.cursorSelected);$('cursorResetTimes').onclick=()=>{if(state.role==='director'&&state.cursorEdit&&state.cursorPhase==='timing'&&!state.savingSync&&!hasNavigationMarks()&&confirm('Clear every Rhythm Guide timestamp and record again? The planned positions and saved scroll sync lines stay unchanged.')){commitCursorDraft(cursorDraft().map(p=>({...p,time:null})),0);cursorEditorStatus('All draft timestamps cleared. Start recording at point #1.')}};$('cursorSave').onclick=saveCursorPoints;$('cursorClear').onclick=clearCursorPoints;$('markerMode').onclick=toggleMarkerMode;$('addMarker').onclick=markAtPlayhead;$('clearMarkers').onclick=()=>{if(!state.cursorEdit&&!state.cursorDirty&&state.role==='director'&&confirm('Clear the current Pro marker list? This does not alter the old Trainer.')){state.markers=[];state.dirty=true;renderMarkers()}};$('saveMarkers').onclick=saveSync;
$('cursorRepairRow').onclick=repairSelectedRow;
$('cursorSwingFeel').onchange=()=>renderCursorPoints();$('cursorSwingAll').onclick=()=>changeSwingFeel(false);$('cursorSwingSelection').onclick=()=>changeSwingFeel(true);
$('cursorRhythmBpm').onchange=e=>setBasePrintedTempo(Number(e.target.value),Number($('cursorRhythmUnit').value));
$('cursorRhythmUnit').onchange=e=>setBasePrintedTempo(Number($('cursorRhythmBpm').value),Number(e.target.value));
$('cursorRhythmMeter').onchange=e=>setBaseMeter(e.target.value);
$('cursorMeterPulse').onclick=()=>{const m=meterInfo(rhythmConfig().rhythmMeter||'4/4');if(m&&RHYTHM_VALUES.some(([v])=>v===m.pulse))updateRhythmConfig('defaultBeats',m.pulse)};
$('cursorReadScore').onclick=()=>readScoreMarkings();
$('cursorAlternateStart').onclick=()=>beginRepeatPick(true);$('cursorCodaStart').onclick=()=>beginRepeatPick('coda');
const cursorStartMarker=$('cursorStartMarker');
cursorStartMarker.onpointerdown=beginCursorStartDrag;cursorStartMarker.onpointermove=moveCursorStartDrag;cursorStartMarker.onpointerup=e=>endCursorStartDrag(e);cursorStartMarker.onpointercancel=e=>endCursorStartDrag(e,true);cursorStartMarker.onlostpointercapture=e=>endCursorStartDrag(e,true);
cursorStartMarker.onclick=()=>{if(!suppressCursorStartClick&&Number.isFinite(shownCursorStart()))seekTo(shownCursorStart(),true)};
cursorStartMarker.onkeydown=e=>{if(canShiftCursorStart()&&['ArrowLeft','ArrowRight'].includes(e.key)){e.stopPropagation();e.preventDefault();previewCursorStart(shownCursorStart()+(e.key==='ArrowLeft'?-1:1)*(e.shiftKey?.01:.05));renderCursorPoints()}else if(e.key==='Enter'){e.stopPropagation();e.preventDefault();if(Number.isFinite(shownCursorStart()))seekTo(shownCursorStart(),true)}};
$('cursorOffsetSave').onclick=saveCursorPoints;$('cursorOffsetCancel').onclick=resetCursorOffset;
window.addEventListener('blur',()=>endCursorStartDrag(null,true));
audioEl.addEventListener('play',()=>{updateControls();startFrame()});audioEl.addEventListener('pause',()=>{updateControls();if(rhythmPlaybackRows().length)syncToTime(true)});audioEl.addEventListener('timeupdate',()=>{if(state.loop&&!audioEl.paused&&position()>=state.b)audioEl.currentTime=state.a;updateControls()});audioEl.addEventListener('ended',()=>{if(state.loop&&canPlay()){audioEl.currentTime=state.a;audioEl.play().catch(()=>{});}updateControls()});audioEl.addEventListener('seeking',resetCursorHop);audioEl.addEventListener('seeked',()=>{resetCursorHop();updateScoreCursor();syncToTime(true)});
function stepSpeed(delta){if(!canPlay())return;let s=$('speed');s.selectedIndex=clamp(s.selectedIndex+delta,0,s.options.length-1);setRate()}
score.addEventListener('scroll',hideRhythmPalette,{passive:true});
window.addEventListener('resize',hideRhythmPalette);
document.addEventListener('pointerdown',e=>{if(!$('rhythmPalette').hidden&&!e.target.closest?.('#rhythmPalette,.pdf-rhythm-notation'))hideRhythmPalette()});
document.addEventListener('keydown',e=>{
 if(state.view!=='player'||$('modal').childElementCount){inkUndoHold.stop();return}
 if(state.drawMode&&!state.markerEdit&&!state.cursorEdit&&isInkUndoShortcut(e)){e.preventDefault();inkUndoHold.start(e);return}
 inkUndoHold.stop();
 if(e.ctrlKey||e.altKey||e.metaKey)return;
 if(e.key==='Escape'&&state.visualSpacing){e.preventDefault();cancelVisualSpacing();return}
 if(e.key==='Escape'&&!$('rhythmPalette').hidden){e.preventDefault();hideRhythmPalette();return}
 if(e.key==='Escape'&&state.full){e.preventDefault();if(markerDigits){clearMarkerDigits();return}togglePlayerFullscreen(false);return}
 const target=e.target,key=e.key.toLowerCase(),isSeek=target?.id==='seek';
 if(e.isComposing||target?.isContentEditable||target?.closest?.('[contenteditable="true"]')||(!isSeek&&['INPUT','TEXTAREA','SELECT'].includes(target?.tagName))||state.scrubbing)return;
 if(!e.repeat&&handleMarkerKey(e.key)){e.preventDefault();return}
 if(e.repeat&&/^\d$/.test(e.key)&&timelineMapping().length){e.preventDefault();return}
 if(markerDigits)clearMarkerDigits();
 if(e.code==='Space'||key===' '){e.preventDefault();if(!e.repeat)togglePlay();return}
 switch(key){
  case 's':e.preventDefault();if(!e.repeat)stopPlayback();break;
  case 'arrowleft':e.preventDefault();seekTo(position()-5,true);break;
  case 'arrowright':e.preventDefault();seekTo(position()+5,true);break;
  case 'r':if(state.cursorEdit&&state.cursorPhase==='placement'){e.preventDefault();if(!e.repeat)addSpacedCursorPoint()}break;
  case 't':if(state.cursorEdit&&state.cursorPhase==='timing'){e.preventDefault();if(!e.repeat)markNextCursor()}break;
  case 'q':if(state.markerEdit&&!isSeek){e.preventDefault();if(!e.repeat)markAtPlayhead()}break;
  case 'c':e.preventDefault();if(!e.repeat)$('countBtn').click();break;
  case 'arrowup':e.preventDefault();manualPage(-1);break;
  case 'arrowdown':e.preventDefault();manualPage(1);break;
  case '+':case '=':case 'add':e.preventDefault();stepSpeed(1);break;
  case '-':case '_':case 'subtract':e.preventDefault();stepSpeed(-1);break;
  case 'f':e.preventDefault();if(!e.repeat)togglePlayerFullscreen();break;
 }
});
document.addEventListener('keyup',e=>inkUndoHold.release(e));
document.addEventListener('visibilitychange',()=>{if(document.hidden)inkUndoHold.stop()});
window.addEventListener('beforeunload',e=>{if(state.dirty||state.cursorDirty||state.savingSync){e.preventDefault();e.returnValue=''}});
document.addEventListener('focusin',e=>{if(!isInkUndoShortcut({key:'z',ctrlKey:true,target:e.target}))inkUndoHold.stop();if(e.target?.id!=='seek'&&(['INPUT','SELECT','TEXTAREA'].includes(e.target?.tagName)||e.target?.isContentEditable))clearMarkerDigits()});
window.addEventListener('blur',()=>{inkUndoHold.stop();clearMarkerDigits()});
score.addEventListener('scroll',()=>rememberPlayerAnchor(),{passive:true});
score.addEventListener('wheel',()=>songbook.noteScroll(),{passive:true});
score.addEventListener('touchmove',()=>songbook.noteScroll(),{passive:true});
score.addEventListener('pointerdown',e=>{if(e.target===score&&e.clientX>=score.getBoundingClientRect().right-24)songbook.noteScroll()},{passive:true});
score.addEventListener('scroll',()=>songbook.scroll(),{passive:true});


window.addEventListener('resize',resizePlayerLayout,{passive:true});
if(typeof ResizeObserver==='function'){let markerWidth=0;const markerObserver=new ResizeObserver(entries=>{let w=entries[0].contentRect.width;if(w!==markerWidth){markerWidth=w;layoutTimelineMarkers()}});markerObserver.observe($('timelineMarkers'));const cursorLaneObserver=new ResizeObserver(renderCursorStartMarker);cursorLaneObserver.observe($('cursorStartLane'));const drawerObserver=new ResizeObserver(()=>positionFullSyncDrawer());drawerObserver.observe(document.querySelector('#playerPanel .playhead'));drawerObserver.observe(document.querySelector('#playerPanel .transport'));const viewportObserver=new ResizeObserver(resizePlayerLayout);viewportObserver.observe(score)}
playerSearch.init();syncReuse.init();songLibrary.init();showView('home');applyScoreTheme();updateControls();renderLibrary();applyAccountRole();

(async()=>{try{const account=await authClient.restore();if(account)await activateAccount(account)}catch(e){status(e.message,true);toast('Please sign in again.')}})();

let identityCheckRunning=false;
setInterval(async()=>{if(!state.authSession||identityCheckRunning)return;if(!authClient.session){await disconnect();toast('Session expired. Sign in again.');return}identityCheckRunning=true;try{const current=await authClient.verify();if(current.role!==state.role||current.email!==state.account){await disconnect();toast('Permissions changed. Sign in again.')}}catch(e){if(!authClient.session){await disconnect();toast('Session ended. Sign in again.')}}finally{identityCheckRunning=false}},60000);
