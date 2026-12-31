import {songIdentity,audioFeatures,estimateOffset,shiftMapping} from './beta-sync-reuse.mjs?v=20261231-13';
import {normaliseMarkers,buildCatalogue} from './beta-core.mjs?v=20261229-1';
const folderKey=f=>String(f?.folder||'').normalize('NFKC').trim().toLowerCase().replace(/\s*\/\s*/g,'/');
export function sameSong(a,b){
 const x=songIdentity(a),y=songIdentity(b);
 return !!x.title&&x.title===y.title&&folderKey(a)===folderKey(b)&&(!a.instrument||!b.instrument||a.instrument.toLowerCase()===b.instrument.toLowerCase());
}
export function matchingVersions(track,catalogue){return (catalogue.audio||[]).filter(t=>sameSong(track,t));}
export function sourceMapping(track,catalogue,entries){
 const direct=entries?.[track.id];
 if(direct?.pdfId&&direct.markers?.length&&catalogue.byId.get(direct.pdfId)?.kind==='pdf')return direct;
 if(track.linkedPdf&&!track.suggested&&track.legacy?.markers?.length&&catalogue.byId.get(track.linkedPdf)?.kind==='pdf')return {...track.legacy,pdfId:track.linkedPdf};
 return null;
}
export function eligibleTarget(source,target,cfg,catalogue,entries){
 if(source.id===target.id)return 'Master track';
 if(!sameSong(source,target))return 'Different title, folder or instrument';
 const explicit=entries?.[target.id]?.pdfId||(!target.suggested&&target.linkedPdf);
 if(explicit&&explicit!==cfg.pdfId)return 'Different linked PDF';
 if(catalogue.byId.get(cfg.pdfId)?.kind!=='pdf')return 'Master PDF unavailable';
 return '';
}
export function proposeMapping(source,target,cfg,offset,knownDuration,confidence=null){
 if(!Number.isFinite(offset)||Math.abs(offset)>600)throw Error('Enter a valid delay between -600 and +600 seconds.');
 const original=normaliseMarkers(cfg.markers);if(!original.length)throw Error('Master has no saved sync markers.');
 const maxTime=Math.max(0,...original.map(m=>m.time),Number(cfg.endTime)||0),maxPage=Math.max(1,...original.map(m=>m.page),Number(cfg.endPage)||1);
 // For a direct full-to-full copy no media download is needed. Preserve every
 // source marker; for manual offsets use an unbounded inferred end if undecoded.
 let duration=Number(knownDuration)||Math.max(.01,maxTime+Math.max(0,offset));
 const adjusted=shiftMapping({...cfg,startTime:Math.max(0,Number(cfg.startTime)||0),endTime:Math.max(Number(cfg.startTime)||0,Number(cfg.endTime)||maxTime)},offset,duration,maxPage);
 if(adjusted.dropped)throw Error(adjusted.dropped+' marker(s) would fall outside the target audio. Review the delay.');
 if(adjusted.endTime<adjusted.startTime)throw Error('Shifted time range is invalid.');
 return {pdfId:cfg.pdfId,markers:adjusted.markers,startPage:adjusted.startPage,endPage:adjusted.endPage,startTime:adjusted.startTime,endTime:adjusted.endTime,updatedAt:new Date().toISOString(),derivedFrom:{sourceTrackId:source.id,sourceName:source.name,offsetSeconds:offset,method:confidence!==null?'audio-onset-alignment':'manual-offset',confidence}};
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
  const unique=[...new Map(tracks.map(t=>[t.id,t])).values()];
  if(unique.length<2){if(!options.afterSave)toast('Select at least two matching audio versions.');return}
  if(unique.length>40){toast('Select at most 40 matching audio versions per batch.');return}
  let sources=unique.map(t=>({track:t,cfg:sourceMapping(t,state.catalogue,state.pro.entries)})).filter(x=>x.cfg).sort((a,b)=>Number(songIdentity(b.track).version==='full')-Number(songIdentity(a.track).version==='full')||Number(!!a.cfg.derivedFrom)-Number(!!b.cfg.derivedFrom));
  if(!sources.length){toast('No selected version has saved sync markers yet. Sync one full track first.');return}
  const master=E('select');master.setAttribute('aria-label','Master synced track');for(const x of sources)master.append(new Option(x.track.name+' · '+x.cfg.markers.length+' markers',x.track.id));
  if(options.masterId&&sources.some(x=>x.track.id===options.masterId))master.value=options.masterId;
 const info=E('p',options.afterSave?'Master sync saved. Review the other versions below; automatic count-in detection starts now. Save one or all ready versions without reopening the player.':'Choose an already-synced master. Full-to-full mappings default to zero delay; backing tracks require detected or manually entered delays.','note');
  const summary=E('p','','tiny');summary.setAttribute('role','status');const rowsBox=E('div',null,'bulk-sync-rows');const actions=E('div',null,'actions');
  let analyse=B('Detect backing-track delays',()=>detect(),'secondary'),apply=B('Save All Ready',()=>save(),'primary'),cancelBtn=B('Cancel',()=>cancel());actions.append(analyse,apply,cancelBtn);
  const ctx={controller:new AbortController(),saving:false,analysing:false,rows:[],account:state.account};active=ctx;
  function current(){return active===ctx&&!ctx.controller.signal.aborted&&state.role==='director'&&authClient.session&&state.account===ctx.account&&rowsBox.isConnected}
  function update(){let chosen=ctx.rows.filter(r=>r.check.checked&&!r.check.disabled),ready=chosen.filter(r=>r.input.value.trim()!==''&&r.input.validity.valid);
   summary.textContent=chosen.length+' selected · '+ready.length+' ready · '+ctx.rows.filter(r=>r.saved).length+' saved';
   apply.disabled=!!ctx.saving||!!ctx.analysing||!ready.length;apply.textContent='Save All Ready ('+ready.length+')';
   for(const r of ctx.rows){r.saveBtn.disabled=ctx.saving||ctx.analysing||r.saved||r.check.disabled||!r.check.checked||r.input.value.trim()===''||!r.input.validity.valid;}
   analyse.disabled=ctx.saving||ctx.analysing||!ctx.rows.some(r=>!r.check.disabled&&r.check.checked&&initialOffset(ctx.source,r.track)===null);master.disabled=ctx.saving||ctx.analysing;cancelBtn.disabled=ctx.saving;
  }
  function setup(){
   if(active!==ctx||ctx.saving)return;ctx.controller.abort();ctx.controller=new AbortController();ctx.analysing=false;
   const selected=sources.find(x=>x.track.id===master.value);ctx.source=selected.track;ctx.cfg=structuredClone(selected.cfg);ctx.sourceRevision=structuredClone(state.pro.entries[ctx.source.id]||null);ctx.rows=[];rowsBox.replaceChildren();
   const masterRow=E('div',null,'bulk-sync-master');masterRow.append(E('b',ctx.source.name),E('span','Master · Synced ✓ · '+ctx.cfg.markers.length+' markers','tiny'));rowsBox.append(masterRow);
   for(const track of unique){if(track.id===ctx.source.id)continue;const problem=eligibleTarget(ctx.source,track,ctx.cfg,state.catalogue,state.pro.entries),existing=sourceMapping(track,state.catalogue,state.pro.entries),d=initialOffset(ctx.source,track);
    const row=E('div',null,'bulk-sync-row'),check=E('input');check.type='checkbox';check.setAttribute('aria-label','Include '+track.name);check.disabled=!!problem;check.checked=!problem&&!existing;
    const detail=E('div'),detailStatus=E('div',problem||(existing?'Synced ✓ · select explicitly to replace':'Not yet synced'),'tiny');detail.append(E('b',track.name),detailStatus);
    const input=E('input');input.type='number';input.step='.05';input.min='-600';input.max='600';input.placeholder='Delay (s)';input.setAttribute('aria-label','Delay seconds for '+track.name);input.value=d===null?'':String(d);input.disabled=!!problem;
    const oldOffset=existing?.derivedFrom?.sourceTrackId===ctx.source.id&&Number.isFinite(existing?.derivedFrom?.offsetSeconds)?existing.derivedFrom.offsetSeconds:null;
    const savedLabel=existing?'Synced ✓'+(oldOffset!==null?' · delay '+(oldOffset>=0?'+':'')+oldOffset.toFixed(2)+'s':' · start '+Number(existing.startTime||0).toFixed(2)+'s'):'';
    const label=E('div',problem?'Unavailable':existing?savedLabel:d===0?'Full version · 0s':'Needs delay','tiny');if(oldOffset!==null)input.value=String(oldOffset);const saveBtn=B('Save',()=>save(r),'primary');saveBtn.setAttribute('aria-label','Save sync for '+track.name);let r={track,check,input,label,detailStatus,saveBtn,problem,existing,expected:structuredClone(state.pro.entries[track.id]||null),duration:null,estimate:null,saved:false};
    check.onchange=()=>update();input.oninput=()=>{r.estimate=null;label.textContent='Manual delay — review timing';update()};row.append(check,detail,input,label,saveBtn);rowsBox.append(row);ctx.rows.push(r);
   }update();
  }
  async function detect(){
   if(!current()||ctx.saving||ctx.analysing)return;
   ctx.analysing=true;for(const r of ctx.rows){r.check.disabled=true;r.input.disabled=true}update();
   const sig=ctx.controller.signal,targets=ctx.rows.filter(r=>r.check.checked&&!r.problem&&initialOffset(ctx.source,r.track)===null);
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
   let plans=[];try{for(const r of selected){if(r.input.value.trim()===''||!r.input.validity.valid)throw Error('Enter a valid delay for '+r.track.name);const offset=Number(r.input.value);plans.push({r,entry:proposeMapping(ctx.source,r.track,ctx.cfg,offset,r.duration,r.estimate?.ok&&Math.abs(r.estimate.offset-offset)<.025?r.estimate.confidence:null)});}}
   catch(e){toast(e.message);return}
   const replacing=selected.filter(r=>r.existing).length;
   if((!single||replacing)&&!confirm('Save sync for '+selected.length+' ready version(s)? '+(replacing?replacing+' existing mapping(s) will be replaced. ':'')+'The master and original files remain unchanged.'))return;
   ctx.saving=true;for(const r of ctx.rows){r.check.disabled=true;r.input.disabled=true}update();
   try{
    // Always reread the source and targets before committing; the server also
    // compares expected target entries on every individual write.
    const fresh=await authClient.catalogue();const freshCatalogue=buildCatalogue(fresh.files,fresh.workspace),freshSource=freshCatalogue.byId.get(ctx.source.id);if(!freshSource||!sameValue(fresh.pro?.entries?.[ctx.source.id],ctx.sourceRevision)||!sameValue(sourceMapping(freshSource,freshCatalogue,fresh.pro?.entries),ctx.cfg))throw Error('The master changed. Close Bulk Sync, refresh and review.');
    if(!current())return;
    let saved=0;for(const {r,entry} of plans){
     if(!current())break;
     const freshTarget=freshCatalogue.byId.get(r.track.id);if(!freshTarget||eligibleTarget(freshSource,freshTarget,ctx.cfg,freshCatalogue,fresh.pro?.entries)||!sameValue(fresh.pro?.entries?.[r.track.id],r.expected)||!sameValue(sourceMapping(freshTarget,freshCatalogue,fresh.pro?.entries),r.existing)){r.label.textContent='Changed elsewhere — skipped';continue}
     summary.textContent='Saving '+(saved+1)+' / '+plans.length+'…';
     try{state.pro=await authClient.sync(r.track.id,entry,r.expected);r.label.textContent='Saved ✓ · delay '+(entry.derivedFrom.offsetSeconds>=0?'+':'')+entry.derivedFrom.offsetSeconds.toFixed(2)+'s';r.detailStatus.textContent='Synced ✓';r.saved=true;r.check.checked=false;saved++;}
     catch(e){r.label.textContent='Not saved — '+e.message;if(!authClient.session)break;}
    }
    refreshCounts();renderLibrary();toast('Bulk Sync: '+saved+' of '+plans.length+' mappings saved.');
   }catch(e){toast(e.message);summary.textContent=e.message}
   finally{if(active===ctx){ctx.saving=false;for(const r of ctx.rows){r.check.disabled=!!r.problem||r.saved;r.input.disabled=!!r.problem||r.saved}update();cancelBtn.textContent='Close'}}
  }
  master.onchange=setup;showDialog(options.afterSave?'Sync saved · matching versions':'Bulk Sync · review versions',[info,master,rowsBox,summary,actions],false);setup();if(options.afterSave&&ctx.rows.some(r=>r.check.checked&&!r.problem&&initialOffset(ctx.source,r.track)===null))detect();
 }
 return {open,cancel,reviewAfterSave:(master,tracks)=>open(tracks,{masterId:master.id,afterSave:true})};
}
