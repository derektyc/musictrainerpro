// Songbook navigation metadata is separate from the saved track sync entries.
// All track IDs must belong to the caller's authorised catalogue.
import {songIdentity} from './beta-sync-reuse.mjs?v=1.1';
import {sameSong} from './beta-bulk-sync.mjs?v=1.7';
const norm=s=>String(s||'').normalize('NFKC').toLowerCase().trim().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const clean=s=>String(s||'').trim().slice(0,200);
export function location(page,y=0){return {page:Math.max(1,Math.floor(Number(page)||1)),y:Math.max(0,Math.min(.99999,Number(y)||0))}}
const scalar=a=>a.page-1+a.y;
export function permittedTrack(track,pdf,catalogue,entries){
 if(!track||!pdf||catalogue.byId.get(pdf.id)?.kind!=='pdf'||catalogue.byId.get(track.id)?.kind!=='audio')return false;
 const explicit=entries?.[track.id]?.pdfId||(!track.suggested&&track.linkedPdf);
 return !explicit||explicit===pdf.id;
}
export function songGroups(pdf,catalogue,entries){
 const groups=[],byTitle=new Map();
 for(const track of catalogue.audio||[]){
  if(!permittedTrack(track,pdf,catalogue,entries))continue;
  const title=songIdentity(track).title,key=JSON.stringify([title,norm(track.folder)]),bucket=byTitle.get(key)||[];let group=bucket.find(g=>sameSong(g.tracks[0],track));
  if(!group){group={label:track.name.replace(/\.[^./]+$/,''),tracks:[]};groups.push(group);bucket.push(group);byTitle.set(key,bucket)}
  group.tracks.push(track);
 }
 return groups;
}
export function variantKind(track){
 const s=norm((track?.name||'')+' '+(track?.trackType||''));
 if(/\b(?:full|complete)\b/.test(s)){
  if(/\b(?:without|no) vocals?\b|\binstrumental\b/.test(s))return 'full-instrumental';
  if(/\bwith vocals?\b|\bvocals?\b/.test(s))return 'full-vocals';
  return 'full';
 }
 if(songIdentity(track).version==='backing'){if(/\b(?:no|without) click\b/.test(s))return 'backing-no-click';if(/\bclick\b/.test(s))return 'backing-click';return 'backing'}
 return 'other';
}
export function chooseVariant(section,preferred,catalogue,fallbackId=null){
 const tracks=section?.trackIds.map(id=>catalogue.byId.get(id)).filter(t=>t?.kind==='audio')||[];
 return tracks.find(t=>variantKind(t)===preferred&&t.id===fallbackId)||tracks.find(t=>variantKind(t)===preferred)||tracks.find(t=>t.id===fallbackId)||tracks.find(t=>(preferred.startsWith('full')&&variantKind(t).startsWith('full'))||(preferred.startsWith('backing')&&variantKind(t).startsWith('backing')))||tracks[0]||null;
}
export function normalizeSections(rows,pdf,catalogue,entries,pageCount){
 if(!Array.isArray(rows))return [];
 const used=new Set(),anchors=new Set(),out=[];
 for(const raw of rows){
  if(!raw||!Number.isInteger(Number(raw.page))||Number(raw.page)<1||Number(raw.page)>pageCount||!Number.isFinite(Number(raw.y))||Number(raw.y)<0||Number(raw.y)>=1)continue;
  const loc=location(raw.page,raw.y),anchor=scalar(loc).toFixed(5);
  if(anchors.has(anchor))continue;
  const ids=[...new Set(Array.isArray(raw.trackIds)?raw.trackIds:[])].filter(id=>!used.has(id)&&permittedTrack(catalogue.byId.get(id),pdf,catalogue,entries));
  if(!ids.length)continue;
  ids.forEach(id=>used.add(id));anchors.add(anchor);
  out.push({...loc,label:clean(raw.label)||catalogue.byId.get(ids[0]).name,trackIds:ids});
 }
 return out.sort((a,b)=>scalar(a)-scalar(b));
}
export function sectionAt(sections,anchor){
 if(!anchor||!sections.length)return null;
 const x=scalar(location(anchor.page,anchor.progress??anchor.y));
 let found=null;for(const row of sections){if(scalar(row)<=x+.004)found=row;else break}return found;
}
export function startOfMapping(track,pdf,entries){
 const direct=entries?.[track.id];
 const cfg=direct?.pdfId===pdf.id?direct:(track.linkedPdf===pdf.id&&!track.suggested?track.legacy:null);
 if(!cfg)return null;
 const points=(cfg.cursorPoints||[]).filter(p=>Number.isFinite(p.time)&&p.page>0&&Number.isFinite(p.y)).sort((a,b)=>a.time-b.time);
 if(points.length)return location(points[0].page,points[0].y);
 const marks=(cfg.markers||[]).filter(p=>p.page>0&&Number.isFinite(p.progress)).sort((a,b)=>a.time-b.time);
 if(marks.length)return location(marks[0].page,marks[0].progress);
 if(Number(cfg.startPage)>1||Number(cfg.endPage)>0)return location(cfg.startPage,0);
 return null;
}
export function inferredSections(pdf,catalogue,entries,pageCount){
 const raw=[];
 for(const g of songGroups(pdf,catalogue,entries)){
  const starts=g.tracks.map(t=>startOfMapping(t,pdf,entries)).filter(Boolean);if(!starts.length)continue;
  // Versions normally begin at the same score coordinate. Conflicting maps are
  // ambiguous and require explicit director confirmation rather than guessing.
  if(Math.max(...starts.map(scalar))-Math.min(...starts.map(scalar))>.03)continue;
  const anchor=starts.sort((a,b)=>scalar(a)-scalar(b))[0];
  raw.push({...anchor,label:g.label,trackIds:g.tracks.map(t=>t.id)});
 }
 const conflicts=new Set();
 for(let i=0;i<raw.length;i++)for(let j=i+1;j<raw.length;j++)if(Math.abs(scalar(raw[i])-scalar(raw[j]))<.025){conflicts.add(i);conflicts.add(j)}
 return normalizeSections(raw.filter((_,i)=>!conflicts.has(i)),pdf,catalogue,entries,pageCount);
}
export async function suggestHeadings(doc,pdf,catalogue,entries,check=()=>true){
 const groups=songGroups(pdf,catalogue,entries).filter(g=>norm(songIdentity(g.tracks[0]).title).length>=3),byTitle=new Map;
 for(const g of groups){const title=norm(songIdentity(g.tracks[0]).title);if(byTitle.has(title))byTitle.set(title,null);else byTitle.set(title,g)}
 const matches=new Map(); // exact, unique text lines near page top; no guesswork on scans
 for(let i=1;i<=doc.numPages&&check();i++){
  let p;try{p=await doc.getPage(i);const vp=p.getViewport({scale:1}),t=await p.getTextContent();
   if(!check())return [];
   for(const item of t.items||[]){
    if(typeof item.str!=='string'||!item.transform)continue;
    const group=byTitle.get(norm(item.str));if(!group)continue;
    const [,y]=vp.convertToViewportPoint(item.transform[4],item.transform[5]);if(y/vp.height>.38)continue;
    const id=group.tracks[0].id,row={...location(i,Math.max(0,y/vp.height-.035)),label:group.label,trackIds:group.tracks.map(t=>t.id)};
    if(matches.has(id))matches.set(id,null);else matches.set(id,row);
   }
  }catch{/* unreadable/scanned page: manual mapping remains available */}
 }
 return normalizeSections([...matches.values()].filter(Boolean),pdf,catalogue,entries,doc.numPages);
}
export function songbookKey(account,pdf){return 'dt-mtp-songbook-v1:'+JSON.stringify([account,pdf.id,pdf.md5Checksum||pdf.modifiedTime||''])}
export function createSongbook({state,$,node,btn,showDialog,closeDialog,toast,anchor,switchTrack,jumpTo,paused,session,storage=globalThis.localStorage}){
 let sections=[],enabled=false,preferred='other',context='',timer=0,gestureUntil=0,changing=false;
 const controls=$('songbookTools'),select=$('songbookVariant'),song=$('songbookSong'),toggle=$('songbookToggle'),map=$('songbookMap');
 const can=()=>state.view==='player'&&!!state.pdf&&!state.local&&!!state.doc&&!!state.account&&!!session()&&state.catalogue.byId.get(state.pdf.id)?.kind==='pdf';
 const cleanEditor=()=>!state.savingSync&&!state.cursorEdit&&!state.cursorDirty&&!state.markerEdit&&!state.dirty&&!state.drawMode&&!state.inkGesture&&!state.scrubbing;
 const activeSection=()=>sections.find(r=>r.trackIds.includes(state.track?.id));
 const localKey=()=>songbookKey(state.account,state.pdf);
 const read=()=>{try{return JSON.parse(storage.getItem(localKey()))}catch{return null}};
 function render(){
  const ready=can();controls.hidden=!ready||(sections.length<2&&state.role!=='director');if(!ready)return;
  map.hidden=state.role!=='director';toggle.disabled=!sections.length&&state.role!=='director';toggle.setAttribute('aria-pressed',String(enabled));toggle.textContent=enabled?'Songbook on':'Songbook off';
  map.textContent='Edit song map';const r=activeSection();
  song.hidden=!enabled||!sections.length;select.hidden=!enabled||!r;
  song.replaceChildren();if(!r)song.append(new Option('Choose a song…',''));
  sections.forEach((x,i)=>song.append(new Option('P'+x.page+' · '+x.label,String(i))));song.value=r?String(sections.indexOf(r)):'';
  select.replaceChildren();if(r){for(const id of r.trackIds){const track=state.catalogue.byId.get(id);if(track)select.append(new Option(track.name,id))}select.value=state.track?.id||''}
  syncControls();
 }
 function syncControls(){song.disabled=select.disabled=changing||!paused()||!cleanEditor();map.disabled=changing||!paused()||!cleanEditor();toggle.disabled=changing||!paused()||!cleanEditor()||(!sections.length&&state.role!=='director')}
 function reset(){clearTimeout(timer);gestureUntil=0;changing=false;sections=[];enabled=false;context='';preferred='other';controls.hidden=true}
 function load(){if(!can()){render();return}const key=localKey();if(context!==key){context=key;const saved=read();sections=normalizeSections((state.role==='director'?saved?.sections:null)??inferredSections(state.pdf,state.catalogue,state.pro.entries,state.doc.numPages),state.pdf,state.catalogue,state.pro.entries,state.doc.numPages);enabled=!!saved?.enabled&&sections.length>=(state.role==='director'?1:2);preferred=state.track?variantKind(state.track):'other';}render()}
 function persist(){try{storage.setItem(localKey(),JSON.stringify({...(state.role==='director'?{sections}:{}),enabled}));return true}catch{return false}}
 async function choose(r,variant=null,nav=true){
  if(!can()||!enabled||!cleanEditor()||!paused()||changing||!r)return;
  const pdf=state.pdf,ctx=context;const track=variant?state.catalogue.byId.get(variant):chooseVariant(r,preferred,state.catalogue,state.track?.id);
  if(!permittedTrack(track,pdf,state.catalogue,state.pro.entries)||!r.trackIds.includes(track.id))return;
  const before=anchor();if(variant)preferred=variantKind(track);
  if(track.id===state.track?.id){if(nav)jumpTo(r);return}
  changing=true;render();
  try{await switchTrack(track,r,nav?null:before,sections[sections.indexOf(r)+1]||null)}catch(e){toast(e.message)}
  finally{if(context===ctx){changing=false;gestureUntil=0;render()}}
 }
 function schedule(){clearTimeout(timer);timer=setTimeout(()=>{if(Date.now()>gestureUntil||!can()||!enabled||!paused()||!cleanEditor()||changing)return;const a=anchor(),r=sectionAt(sections,a);if(r&&r!==activeSection())void choose(r,null,false)},140)}
 function noteScroll(){if(!can()||!enabled||!paused()||!cleanEditor()||changing)return;gestureUntil=Date.now()+700;schedule()}
 function scroll(){if(Date.now()<=gestureUntil)schedule()}
 function openMap(){
  if(!can()||state.role!=='director'||!paused()||!cleanEditor()){toast('Pause playback and finish editing before mapping a songbook.');return}
  const pdf=state.pdf,doc=state.doc,ctx=context;let draft=structuredClone(sections),token=0;
  const rows=node('div',null,'songbook-map-rows'),msg=node('p','The map is saved for this account, PDF revision and browser. Existing sync mappings stay unchanged.','tiny');
  const groups=songGroups(pdf,state.catalogue,state.pro.entries),filter=node('input');filter.type='search';filter.placeholder='Search song title';filter.setAttribute('aria-label','Search authorised songbook tracks');
  const candidates=node('select');candidates.setAttribute('aria-label','Song to add');
  const refresh=()=>{const query=norm(filter.value);const selected=candidates.value;candidates.replaceChildren();for(const [i,g] of groups.entries())if(!query||g.tracks.some(t=>norm(t.name).includes(query)))candidates.append(new Option(g.label+' ('+g.tracks.length+' version'+(g.tracks.length===1?'':'s')+')',String(i)));if([...candidates.options].some(o=>o.value===selected))candidates.value=selected;};
  filter.oninput=refresh;refresh();
  const current=()=>can()&&state.role==='director'&&context===ctx&&state.doc===doc&&rows.isConnected;
  function renderRows(){
   rows.replaceChildren();draft.forEach((r,i)=>{
    const row=node('div',null,'songbook-map-row'),title=node('input');title.setAttribute('aria-label','Song '+(i+1)+' label');title.value=r.label;title.oninput=()=>r.label=title.value;
    const page=node('input');page.type='number';page.min=1;page.max=doc.numPages;page.step=1;page.value=r.page;page.setAttribute('aria-label','Song '+(i+1)+' starting page');page.onchange=()=>r.page=Number(page.value);
    const pos=node('input');pos.type='number';pos.min=0;pos.max=99.9;pos.step=.1;pos.value=(r.y*100).toFixed(1);pos.setAttribute('aria-label','Song '+(i+1)+' starting position percent');pos.onchange=()=>r.y=Number(pos.value)/100;
    const names=node('div',r.trackIds.map(id=>state.catalogue.byId.get(id)?.name).filter(Boolean).join(' · '),'tiny');
    const f=node('div',null,'actions');f.append(title,page,pos,btn('Remove',()=>{draft.splice(i,1);renderRows()},'danger'));
    const extras=node('select');extras.setAttribute('aria-label','Add or remove track variants for song '+(i+1));extras.append(new Option('Edit track versions…',''));for(const t of state.catalogue.audio||[])if(permittedTrack(t,pdf,state.catalogue,state.pro.entries))extras.append(new Option((r.trackIds.includes(t.id)?'✓ Remove ':'Add ')+t.name,t.id));extras.onchange=()=>{const id=extras.value;if(!id)return;if(r.trackIds.includes(id))r.trackIds=r.trackIds.filter(x=>x!==id);else{for(const other of draft)if(other!==r)other.trackIds=other.trackIds.filter(x=>x!==id);r.trackIds.push(id)}renderRows()};row.append(f,names,extras);rows.append(row)
   });if(!draft.length)rows.append(node('p','No songs mapped. Add a song at the current PDF position or suggest from headings.','note'));
  }
  const add=btn('Add at current score centre',()=>{const g=groups[Number(candidates.value)];if(!g)return;const a=anchor()||{page:1,progress:0};const ids=g.tracks.map(t=>t.id);if(draft.some(r=>r.trackIds.some(id=>ids.includes(id)))){toast('This song is already mapped. Adjust its page/position below.');return}draft.push({...location(a.page,a.progress),label:g.label,trackIds:ids});renderRows()});
  const detect=btn('Suggest from PDF headings',async()=>{const request=++token;detect.disabled=true;msg.textContent='Looking for exact song titles in PDF text…';const matches=await suggestHeadings(doc,pdf,state.catalogue,state.pro.entries,()=>current()&&request===token);if(!current()||token!==request)return;let added=0;for(const r of matches){if(!draft.some(x=>x.trackIds.some(id=>r.trackIds.includes(id))||Math.abs(scalar(x)-scalar(r))<.025)){draft.push(r);added++}}detect.disabled=false;msg.textContent=added?'Added '+added+' proposed heading match(es). Review each page and position before saving.':'No new unique heading matches found. Add manually; scanned scores may have no searchable text.';renderRows()});
  const save=btn('Save song map',()=>{if(!current())return;const result=normalizeSections(draft,pdf,state.catalogue,state.pro.entries,doc.numPages);if(result.length!==draft.length||result.reduce((n,x)=>n+x.trackIds.length,0)!==draft.reduce((n,x)=>n+x.trackIds.length,0)){msg.textContent='Every section needs a unique valid start position and at least one track; a track can only belong to one section.';return}sections=result;enabled=sections.length>0;const ok=persist();closeDialog();render();toast(ok?'Songbook mapping saved in this browser.':'Song map available for this session; browser storage was unavailable.')},'primary');
  renderRows();showDialog('Songbook · map each song',[node('p','Scroll to a song, then reopen this map to add its start. Page and position (% from top) can be edited here. Each track keeps its own saved Rhythm Guide.','note'),filter,candidates,add,detect,msg,rows,node('div',null,'actions')]);const actions=rows.nextElementSibling;actions.append(btn('Cancel',closeDialog),save)
 }
 toggle.onclick=()=>{if(!can())return;if(!sections.length){openMap();return}enabled=!enabled;persist();render()};
 map.onclick=openMap;song.onchange=()=>{if(song.value!=='')void choose(sections[Number(song.value)],null,true)};select.onchange=()=>{const r=activeSection();if(r)void choose(r,select.value,false)};
 return {load,render,syncControls,reset,noteScroll,scroll,openMap,get enabled(){return enabled},get section(){return activeSection()}};
}
