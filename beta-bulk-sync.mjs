import {rhythmLineMarkers} from './beta-rhythm-scroll.mjs?v=1.7';
import {shiftRhythmPlan} from './beta-cursor-rhythm.mjs?v=1.1';
import {shiftCursorPoints,normaliseCursorPoints,cursorReuseOffset} from './beta-cursor.mjs?v=20261231-23';
import {songIdentity,audioFeatures,estimateOffset,shiftMapping} from './beta-sync-reuse.mjs?v=1.1';
import {normaliseMarkers,buildCatalogue} from './beta-core.mjs?v=20261229-1';
const folderKey=f=>String(f?.folder||'').normalize('NFKC').trim().toLowerCase().replace(/\s*\/\s*/g,'/');
export function sameSong(a,b){
 const x=songIdentity(a),y=songIdentity(b);
 return !!x.title&&x.title===y.title&&folderKey(a)===folderKey(b)&&(!a.instrument||!b.instrument||a.instrument.toLowerCase()===b.instrument.toLowerCase());
}
export function matchingVersions(track,catalogue){return (catalogue.audio||[]).filter(t=>sameSong(track,t));}
export function sourceMapping(track,catalogue,entries){
 const direct=entries?.[track.id];
 if(direct?.pdfId&&catalogue.byId.get(direct.pdfId)?.kind==='pdf'&&(direct.markers?.length||normaliseCursorPoints(direct.cursorPoints).length))return direct;
 if(direct?.pdfId===track.linkedPdf&&Array.isArray(direct?.markers))return null;
 if(track.linkedPdf&&!track.suggested&&track.legacy?.markers?.length&&catalogue.byId.get(track.linkedPdf)?.kind==='pdf')return {...track.legacy,pdfId:track.linkedPdf};
 return null;
}
export function eligibleTarget(source,target,cfg,catalogue,entries,{manual=false}={}){
 if(source.id===target.id)return 'Master track';
 if(catalogue.byId.get(target.id)?.kind!=='audio')return 'Audio unavailable';
 if(!manual&&!sameSong(source,target))return 'Different title, folder or instrument';
 const explicit=[entries?.[target.id]?.pdfId,(!target.suggested&&target.linkedPdf)].filter(Boolean);
 if(explicit.some(id=>id!==cfg.pdfId))return 'Different linked PDF';
 if(catalogue.byId.get(cfg.pdfId)?.kind!=='pdf')return 'Master PDF unavailable';
 return '';
}
// Only the current authorised catalogue is searchable, never a Drive-wide query.
export function manualCandidates(catalogue,excluded,query='',limit=40){
 const terms=String(query).normalize('NFKC').toLowerCase().trim().split(/\s+/).filter(Boolean);
 const results=(catalogue.audio||[]).filter(t=>t.kind==='audio'&&catalogue.byId.get(t.id)?.kind==='audio'&&!excluded.has(t.id)&&terms.every(term=>(t.name+' '+(t.folder||'')).normalize('NFKC').toLowerCase().includes(term))).sort((a,b)=>(a.name||'').localeCompare(b.name||'','en',{numeric:true,sensitivity:'base'})||(a.folder||'').localeCompare(b.folder||'')||a.id.localeCompare(b.id));
 return {tracks:results.slice(0,limit),total:results.length};
}
export function proposeMapping(source,target,cfg,offset,knownDuration,confidence=null){
 if(!Number.isFinite(offset)||Math.abs(offset)>600)throw Error('Enter a valid delay between -600 and +600 seconds.');
 const legacy=normaliseMarkers(cfg.markers),original=legacy.length?legacy:rhythmLineMarkers(normaliseCursorPoints(cfg.cursorPoints));if(!original.length)throw Error('Master has no saved Rhythm Guide or scroll mapping.');
 const maxTime=Math.max(0,...original.map(m=>m.time),...(cfg.cursorPoints||[]).map(p=>p.time),Number(cfg.endTime)||0),maxPage=Math.max(1,...original.map(m=>m.page),Number(cfg.endPage)||1);
 // For a direct full-to-full copy no media download is needed. Preserve every
 // source marker; for manual offsets use an unbounded inferred end if undecoded.
 let duration=Number(knownDuration)||Math.max(.01,maxTime+Math.max(0,offset));
 const adjusted=shiftMapping({...cfg,markers:original,startTime:Math.max(0,Number(cfg.startTime)||0),endTime:Math.max(Number(cfg.startTime)||0,Number(cfg.endTime)||maxTime)},offset,duration,maxPage);
 if(adjusted.dropped)throw Error(adjusted.dropped+' marker(s) would fall outside the target audio. Review the delay.');
 if(adjusted.endTime<adjusted.startTime)throw Error('Shifted time range is invalid.');
 const cursor=cfg.cursorPoints?shiftCursorPoints(cfg.cursorPoints,offset,duration):null;if(cursor&&!cursor.ok)throw Error('Rhythm Guide point(s) would fall outside target audio. Review the delay.');
 return {pdfId:cfg.pdfId,markers:legacy.length?adjusted.markers:[],...(cursor?{cursorPoints:cursor.points,cursorRhythm:shiftRhythmPlan(cfg.cursorRhythm,cursor.points,offset)}:{}),startPage:adjusted.startPage,endPage:adjusted.endPage,startTime:adjusted.startTime,endTime:adjusted.endTime,updatedAt:new Date().toISOString(),derivedFrom:{sourceTrackId:source.id,sourceName:source.name,offsetSeconds:offset,method:confidence!==null?'audio-onset-alignment':'manual-offset',confidence}};
}
// Cursor-only copies must never overwrite a target's scroll-sync mapping.
export function proposeCursorCopy(sourceCfg,targetCfg,offset,knownDuration){
 if(!sourceCfg?.pdfId||targetCfg&&targetCfg.pdfId!==sourceCfg.pdfId)throw Error('Target must use the same PDF.');
 if(!Number.isFinite(offset)||Math.abs(offset)>600)throw Error('Enter a valid delay between -600 and +600 seconds.');
 const original=normaliseCursorPoints(sourceCfg.cursorPoints);
 if(!original.length)throw Error('Master has no saved Rhythm Guide points.');
 const end=Number(knownDuration)>0?Number(knownDuration):Number(targetCfg?.endTime)>0?Number(targetCfg.endTime):Math.max(.01,Number(sourceCfg.endTime)||original.at(-1).time,original.at(-1).time)+Math.max(0,offset);
 const result=shiftCursorPoints(original,offset,end);
 if(!result.ok)throw Error('Rhythm Guide point(s) would fall outside target audio. Review the delay.');
 return {...(targetCfg||{pdfId:sourceCfg.pdfId,markers:[],startPage:sourceCfg.startPage||1,endPage:sourceCfg.endPage||Math.max(...original.map(p=>p.page)),startTime:0,endTime:end}),cursorPoints:result.points,cursorRhythm:shiftRhythmPlan(sourceCfg.cursorRhythm,result.points,offset)};
}
export async function decodeFeatures(blob,signal){
 if(signal?.aborted)throw Error('Cancelled');
 if(!blob||blob.size>80*1024*1024)throw Error('Track is too large for automatic analysis. Enter a delay manually.');
 const C=globalThis.OfflineAudioContext||globalThis.webkitOfflineAudioContext;
 if(!C)throw Error('Audio analysis is not available in this browser.');
 const offline=new C(1,1,8000),decoded=await offline.decodeAudioData(await blob.arrayBuffer());
 if(signal?.aborted)throw Error('Cancelled');
 return {duration:decoded.duration,features:audioFeatures(Array.from({length:Math.min(2,decoded.numberOfChannels)},(_,i)=>decoded.getChannelData(i)),decoded.sampleRate)};
}
const E=(tag,text,cls)=>{let e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e};
const B=(label,handler,cls='secondary')=>{let b=E('button',label,cls);b.type='button';b.onclick=handler;return b};
const stable=x=>x==null?'null':Array.isArray(x)?'['+x.map(stable).join(',')+']':typeof x==='object'?'{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+stable(x[k])).join(',')+'}':JSON.stringify(x);
const sameValue=(x,y)=>stable(x)===stable(y);
function initialOffset(master,target){return songIdentity(master).version==='full'&&songIdentity(target).version==='full'?0:null;}
export function createBulkSync({state,authClient,fetchMedia,showDialog,closeDialog,renderLibrary,toast,refreshCounts}){
 let active=null;
 function cancel(force=false){if(active?.saving&&!force)return;active?.controller.abort();active=null;closeDialog();}
 function open(tracks,options={}){
  if(state.role!=='director'||!authClient.session)return;
  if(active?.saving){toast('A bulk sync save is already in progress.');return}
  active?.controller.abort();
  const cursorOnly=!!options.cursorOnly;
  const initial=cursorOnly&&tracks.length===1?[...tracks,...matchingVersions(tracks[0],state.catalogue)]:tracks;
  const unique=[...new Map(initial.map(t=>[t.id,t])).values()];
  function mapping(track,catalogue=state.catalogue,entries=state.pro.entries){return sourceMapping(track,catalogue,entries)}
  function targetProblem(source,target,cfg,catalogue,entries,manual){
   const issue=eligibleTarget(source,target,cfg,catalogue,entries,{manual:manual||cursorOnly});
   if(issue)return issue;
   if(cursorOnly&&mapping(target,catalogue,entries)?.pdfId&&mapping(target,catalogue,entries).pdfId!==cfg.pdfId)return 'Different saved PDF';
   return '';
  }
  if(!unique.length){if(!options.afterSave)toast('Select a synced audio track first.');return}
  if(unique.length>40){toast('Select at most 40 matching audio versions per batch.');return}
  let sources=unique.map(t=>({track:t,cfg:sourceMapping(t,state.catalogue,state.pro.entries)})).filter(x=>x.cfg&&(!cursorOnly||normaliseCursorPoints(x.cfg.cursorPoints).length)).sort((a,b)=>Number(songIdentity(b.track).version==='full')-Number(songIdentity(a.track).version==='full')||Number(!!a.cfg.derivedFrom)-Number(!!b.cfg.derivedFrom));
  if(!sources.length){toast(cursorOnly?'Select a track with saved Rhythm Guide points first.':'No selected version has saved sync markers yet. Sync one full track first.');return}
  const master=E('select');master.setAttribute('aria-label','Master synced track');for(const x of sources)master.append(new Option(x.track.name+' · '+(cursorOnly?normaliseCursorPoints(x.cfg.cursorPoints).length+' Rhythm Guide points':(x.cfg.markers?.length||rhythmLineMarkers(normaliseCursorPoints(x.cfg.cursorPoints)).length)+' lines'),x.track.id));
  if(options.masterId&&sources.some(x=>x.track.id===options.masterId))master.value=options.masterId;else if(cursorOnly&&tracks.length===1&&sources.some(x=>x.track.id===tracks[0].id))master.value=tracks[0].id;
 const info=E('p',cursorOnly?'Choose a master with saved Rhythm Guide points, then select target tracks. Existing scroll sync is preserved. Matched timing offsets are suggested automatically; review or enter the delay for each track.':options.afterSave?'Master sync saved. Review the other versions below; automatic count-in detection starts now. Save one or all ready versions without reopening the player.':'Choose an already-synced master. Full-to-full mappings default to zero delay; backing tracks require detected or manually entered delays.','note');
  const summary=E('p','','tiny');summary.setAttribute('role','status');const rowsBox=E('div',null,'bulk-sync-rows');const actions=E('div',null,'actions');
  let analyse=B('Detect backing-track delays',()=>detect(),'secondary'),apply=B('Save All Ready',()=>save(),'primary'),cancelBtn=B('Cancel',()=>cancel());actions.append(analyse,apply,cancelBtn);
  const ctx={controller:new AbortController(),saving:false,analysing:false,rows:[],account:state.account,manualIds:new Set()};active=ctx;
  const picker=E('section',null,'bulk-sync-picker'),togglePicker=B('+ Add track manually',()=>{pickerPanel.hidden=!pickerPanel.hidden;togglePicker.setAttribute('aria-expanded',String(!pickerPanel.hidden));if(!pickerPanel.hidden){refreshPicker();search.focus()}}),pickerPanel=E('div',null,'bulk-sync-picker-panel');
  togglePicker.setAttribute('aria-expanded','false');pickerPanel.hidden=true;
  const search=E('input');search.type='search';search.placeholder='Search track name or folder…';search.setAttribute('aria-label','Search authorised audio tracks');
  const results=E('div',null,'bulk-sync-picker-results'),resultStatus=E('p',null,'tiny');resultStatus.setAttribute('role','status');
  pickerPanel.append(E('p','Choose any authorised audio track. A differing filename is allowed; tracks with a different linked PDF cannot be copied here.','tiny'),search,resultStatus,results);picker.append(togglePicker,pickerPanel);
  function refreshPicker(){
   results.replaceChildren();const {tracks,total}=manualCandidates(state.catalogue,new Set(unique.map(t=>t.id)),search.value);
   resultStatus.textContent=unique.length>=40?'Batch limit reached (40 tracks).':total===0?'No additional tracks match.':total>tracks.length?'Showing '+tracks.length+' of '+total+' matches. Type more to narrow the search.':total+' matching audio track(s)';
   if(unique.length>=40)return;
   for(const t of tracks){
    const problem=targetProblem(ctx.source,t,ctx.cfg,state.catalogue,state.pro.entries,true);
    const row=E('div',null,'bulk-sync-picker-result'),label=E('div');label.append(E('b',t.name),E('div',(t.folder||'Root')+(problem?' · '+problem+' — unavailable':''),'tiny'));
    const add=B('Add',()=>{if(!current()||ctx.saving||ctx.analysing||unique.length>=40||unique.some(x=>x.id===t.id))return;const authorised=state.catalogue.byId.get(t.id);if(!authorised||targetProblem(ctx.source,authorised,ctx.cfg,state.catalogue,state.pro.entries,true))return;unique.push(authorised);ctx.manualIds.add(t.id);appendTrack(authorised);refreshPicker();update()});
    add.disabled=!!problem||ctx.saving||ctx.analysing;add.setAttribute('aria-label','Add '+t.name);
    row.append(label,add);results.append(row);
   }
  }
  search.oninput=refreshPicker;
  const needsDelay=(track)=>cursorOnly?(!ctx.rows.find(r=>r.track.id===track.id)?.input.value):ctx.manualIds.has(track.id)||initialOffset(ctx.source,track)===null;
  function current(){return active===ctx&&!ctx.controller.signal.aborted&&state.role==='director'&&authClient.session&&state.account===ctx.account&&rowsBox.isConnected}
  function update(){let chosen=ctx.rows.filter(r=>r.check.checked&&!r.check.disabled),ready=chosen.filter(r=>r.input.value.trim()!==''&&r.input.validity.valid);
   summary.textContent=chosen.length+' selected · '+ready.length+' ready · '+ctx.rows.filter(r=>r.saved).length+' saved';
   apply.disabled=!!ctx.saving||!!ctx.analysing||!ready.length;apply.textContent='Save All Ready ('+ready.length+')';
   for(const r of ctx.rows){r.saveBtn.disabled=ctx.saving||ctx.analysing||r.saved||r.check.disabled||!r.check.checked||r.input.value.trim()===''||!r.input.validity.valid;}
   analyse.disabled=ctx.saving||ctx.analysing||!ctx.rows.some(r=>!r.check.disabled&&r.check.checked&&needsDelay(r.track));master.disabled=ctx.saving||ctx.analysing;cancelBtn.disabled=ctx.saving;togglePicker.disabled=ctx.saving||ctx.analysing;search.disabled=ctx.saving||ctx.analysing;if(!pickerPanel.hidden)refreshPicker();
  }
  function setup(){
   if(active!==ctx||ctx.saving)return;ctx.controller.abort();ctx.controller=new AbortController();ctx.analysing=false;
   const selected=sources.find(x=>x.track.id===master.value);ctx.source=selected.track;ctx.cfg=structuredClone(selected.cfg);ctx.sourceRevision=structuredClone(state.pro.entries[ctx.source.id]||null);ctx.rows=[];rowsBox.replaceChildren();
   const masterRow=E('div',null,'bulk-sync-master');masterRow.append(E('b',ctx.source.name),E('span','Master · Synced ✓ · '+(cursorOnly?normaliseCursorPoints(ctx.cfg.cursorPoints).length+' Rhythm Guide points':(ctx.cfg.markers?.length||rhythmLineMarkers(normaliseCursorPoints(ctx.cfg.cursorPoints)).length)+' lines'),'tiny'));rowsBox.append(masterRow);
   for(const track of unique)appendTrack(track);update();
  }
  function appendTrack(track){if(track.id===ctx.source.id)return;const manual=ctx.manualIds.has(track.id),problem=targetProblem(ctx.source,track,ctx.cfg,state.catalogue,state.pro.entries,manual),existing=sourceMapping(track,state.catalogue,state.pro.entries),d=cursorOnly?(cursorReuseOffset(ctx.source,ctx.cfg,track,existing)??(!manual?initialOffset(ctx.source,track):null)):manual?null:initialOffset(ctx.source,track),hasCursor=!!normaliseCursorPoints(existing?.cursorPoints).length;
    const row=E('div',null,'bulk-sync-row'),check=E('input');check.type='checkbox';check.setAttribute('aria-label','Include '+track.name);check.disabled=!!problem;check.checked=!problem&&(cursorOnly?(!hasCursor&&(!!existing||!!options.afterSave)):!existing);
    const detail=E('div'),detailStatus=E('div',problem||(cursorOnly?(hasCursor?'Rhythm Guide saved ✓ · select explicitly to replace':(existing?'Legacy scroll saved · no Rhythm Guide':'Ready for a Rhythm Guide · no prior sync')):existing?'Synced ✓ · select explicitly to replace':'Not yet synced'),'tiny');detail.append(E('b',track.name),detailStatus);if(manual)detail.append(E('div','Manually added · '+(track.folder||'Root'),'tiny manual-track-label'));
    const input=E('input');input.type='number';input.step=cursorOnly?'any':'.05';input.min='-600';input.max='600';input.placeholder='Delay (s)';input.setAttribute('aria-label','Delay seconds for '+track.name);input.value=d===null?'':String(d);input.disabled=!!problem;
    const oldOffset=existing?.derivedFrom?.sourceTrackId===ctx.source.id&&Number.isFinite(existing?.derivedFrom?.offsetSeconds)?existing.derivedFrom.offsetSeconds:null;
    const savedLabel=existing?'Synced ✓'+(oldOffset!==null?' · delay '+(oldOffset>=0?'+':'')+oldOffset.toFixed(2)+'s':' · start '+Number(existing.startTime||0).toFixed(2)+'s'):'';
    const label=E('div',problem?'Unavailable':cursorOnly?(d===null?'Needs delay':(d>=0?'+':'')+d.toFixed(2)+'s · existing sync'):existing?savedLabel:d===0?'Full version · 0s':'Needs delay','tiny');if(!cursorOnly&&oldOffset!==null)input.value=String(oldOffset);const saveBtn=B('Save',()=>save(r),'primary');saveBtn.setAttribute('aria-label',(cursorOnly?'Save Rhythm Guide for ':'Save sync for ')+track.name);let r={track,check,input,label,detailStatus,saveBtn,problem,existing,expected:structuredClone(state.pro.entries[track.id]||null),duration:null,estimate:null,saved:false};
    check.onchange=()=>update();input.oninput=()=>{r.estimate=null;label.textContent='Manual delay — review timing';update()};row.append(check,detail,input,label,saveBtn);rowsBox.append(row);ctx.rows.push(r);
  }
  async function detect(){
   if(!current()||ctx.saving||ctx.analysing)return;
   ctx.analysing=true;for(const r of ctx.rows){r.check.disabled=true;r.input.disabled=true}update();
   const sig=ctx.controller.signal,targets=ctx.rows.filter(r=>r.check.checked&&!r.problem&&needsDelay(r.track));
   try{summary.textContent='Reading master audio for count-in analysis…';const masterAudio=await decodeFeatures(await fetchMedia(ctx.source,sig),sig);
    for(let i=0;i<targets.length&&current();i++){const r=targets[i];summary.textContent='Analysing backing track '+(i+1)+' / '+targets.length+'…';r.label.textContent='Analysing…';
     try{const audio=await decodeFeatures(await fetchMedia(r.track,sig),sig);if(!current())return;r.duration=audio.duration;const estimate=estimateOffset(masterAudio.features,audio.features);
      if(estimate.ok){r.estimate=estimate;r.input.value=String(estimate.offset);r.label.textContent='Detected '+(estimate.offset>=0?'+':'')+estimate.offset.toFixed(2)+'s · '+Math.round(estimate.confidence*100)+'% confidence';}
      else{r.estimate=null;r.label.textContent='Uncertain alignment — enter delay manually';}
     }catch(e){if(!current())return;r.estimate=null;r.label.textContent='Could not detect — enter delay manually';}
    }
   }catch(e){if(current())summary.textContent='Automatic detection unavailable: '+e.message}
   finally{if(current()){ctx.analysing=false;for(const r of ctx.rows){r.check.disabled=!!r.problem||r.saved;r.input.disabled=!!r.problem||r.saved}update()}}
  }
  async function save(single=null){
   if(!current()||ctx.analysing||ctx.saving)return;let selected=ctx.rows.filter(r=>(!single||single===r)&&r.check.checked&&!r.check.disabled&&r.input.value.trim()!==''&&r.input.validity.valid);if(!selected.length)return;
   let plans=[];try{for(const r of selected){if(r.input.value.trim()===''||!r.input.validity.valid)throw Error('Enter a valid delay for '+r.track.name);const offset=Number(r.input.value);plans.push({r,entry:cursorOnly?proposeCursorCopy(ctx.cfg,r.existing||(r.expected?.pdfId===ctx.cfg.pdfId?r.expected:null),offset,r.duration):proposeMapping(ctx.source,r.track,ctx.cfg,offset,r.duration,r.estimate?.ok&&Math.abs(r.estimate.offset-offset)<.025?r.estimate.confidence:null)});}}
   catch(e){toast(e.message);return}
   const replacing=selected.filter(r=>cursorOnly?normaliseCursorPoints(r.existing?.cursorPoints).length:r.existing).length;
   if((!single||replacing)&&!confirm((cursorOnly?'Copy Rhythm Guide to ':'Save sync for ')+selected.length+' ready version(s)? '+(replacing?replacing+' existing '+(cursorOnly?'Rhythm Guide':'sync')+' mapping(s) will be replaced. ':'')+(cursorOnly?'All scroll sync lines remain unchanged.':'The master and original files remain unchanged.')))return;
   ctx.saving=true;for(const r of ctx.rows){r.check.disabled=true;r.input.disabled=true}update();
   try{
    // Always reread the source and targets before committing; the server also
    // compares expected target entries on every individual write.
    const fresh=await authClient.catalogue();const freshCatalogue=buildCatalogue(fresh.files,fresh.workspace),freshSource=freshCatalogue.byId.get(ctx.source.id);if(!freshSource||!sameValue(fresh.pro?.entries?.[ctx.source.id],ctx.sourceRevision)||!sameValue(sourceMapping(freshSource,freshCatalogue,fresh.pro?.entries),ctx.cfg))throw Error('The master changed. Close Bulk Sync, refresh and review.');
    if(!current())return;
    let saved=0;for(const {r,entry} of plans){
     if(!current())break;
     const freshTarget=freshCatalogue.byId.get(r.track.id);if(!freshTarget||targetProblem(freshSource,freshTarget,ctx.cfg,freshCatalogue,fresh.pro?.entries,ctx.manualIds.has(r.track.id))||!sameValue(fresh.pro?.entries?.[r.track.id],r.expected)||!sameValue(sourceMapping(freshTarget,freshCatalogue,fresh.pro?.entries),r.existing)){r.label.textContent='Changed elsewhere — skipped';continue}
     summary.textContent='Saving '+(saved+1)+' / '+plans.length+'…';
     try{state.pro=await authClient.sync(r.track.id,entry,r.expected);if(cursorOnly&&!sameValue(state.pro.entries?.[r.track.id]?.cursorPoints,entry.cursorPoints))throw Error('Rhythm Guide points not confirmed');const offset=cursorOnly?Number(r.input.value):entry.derivedFrom.offsetSeconds;r.label.textContent='Saved ✓ · delay '+(offset>=0?'+':'')+offset.toFixed(2)+'s';r.detailStatus.textContent=cursorOnly?'Rhythm Guide saved ✓':'Synced ✓';r.saved=true;r.check.checked=false;saved++;}
     catch(e){r.label.textContent='Not saved — '+e.message;if(!authClient.session)break;}
    }
    refreshCounts();renderLibrary();toast((cursorOnly?'Bulk Copy Rhythm Guide: ':'Bulk Sync: ')+saved+' of '+plans.length+' mappings saved.');
   }catch(e){toast(e.message);summary.textContent=e.message}
   finally{if(active===ctx){ctx.saving=false;for(const r of ctx.rows){r.check.disabled=!!r.problem||r.saved;r.input.disabled=!!r.problem||r.saved}update();cancelBtn.textContent='Close'}}
  }
  master.onchange=setup;showDialog(cursorOnly?'Bulk Copy Rhythm Guide · review versions':options.afterSave?'Sync saved · matching versions':'Bulk Sync · review versions',[info,master,picker,rowsBox,summary,actions],false);setup();if(options.afterSave&&ctx.rows.some(r=>r.check.checked&&!r.problem&&needsDelay(r.track)))detect();
 }
 return {open,cancel,reviewAfterSave:(master,tracks,cursorOnly=false)=>open([master,...tracks],{masterId:master.id,afterSave:true,cursorOnly})};
}
