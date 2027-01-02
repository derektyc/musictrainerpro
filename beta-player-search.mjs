import {sourceMapping} from './beta-bulk-sync.mjs?v=1.7';
export function syncedTracks(catalogue,entries,query=''){
 const words=String(query).normalize('NFKC').toLowerCase().trim().split(/\s+/).filter(Boolean);
 return (catalogue.audio||[]).flatMap(track=>{
  const mapping=sourceMapping(track,catalogue,entries);
  // cfgFor gives precedence to an explicit Pro mapping even when its markers
  // were cleared. Do not mislabel that explicitly-cleared score as synced.
  const direct=entries?.[track.id];
  if(direct?.pdfId===mapping?.pdfId&&!direct?.markers?.length&&!direct?.cursorPoints?.length)return [];
  if(!mapping||!catalogue.byId.has(track.id))return [];
  const pdf=catalogue.byId.get(mapping.pdfId);
  const hay=[track.name,track.folder,track.instrument,track.trackType].join(' ').normalize('NFKC').toLowerCase();
  return pdf?.kind==='pdf'&&words.every(w=>hay.includes(w))?[{track,pdf}]:[];
 }).sort((a,b)=>a.track.name.localeCompare(b.track.name)||String(a.track.folder).localeCompare(String(b.track.folder)));
}
export function createPlayerSearch({state,authClient,$,select}){
 const input=$('transportTitle'),list=$('playerSearchResults'),root=$('playerSearch'),hint=$('playerSearchHint');
 let options=[],active=-1,title='',opened=false;
 const allowed=()=>state.authSession&&!!authClient.session&&state.view==='player';
 function close(){opened=false;active=-1;list.hidden=true;list.replaceChildren();hint.textContent='';input.setAttribute('aria-expanded','false');input.removeAttribute('aria-activedescendant');input.value=title}
 function updateTitle(value=''){title=value;input.title=title||'Search synced tracks';close()}
 function setActive(i){active=i;for(const [index,el] of Array.from(list.children).entries()){el.setAttribute('aria-selected',String(index===active));if(index===active){input.setAttribute('aria-activedescendant',el.id);el.scrollIntoView({block:'nearest'})}}if(active<0)input.removeAttribute('aria-activedescendant')}
 function render(query=''){if(!allowed()){close();return}const matches=syncedTracks(state.catalogue,state.pro.entries,query);options=matches.slice(0,100);list.replaceChildren();active=-1;input.removeAttribute('aria-activedescendant');for(const [{track,pdf},index] of options.map((o,i)=>[o,i])){const li=document.createElement('li');li.id='player-track-option-'+index;li.setAttribute('role','option');li.setAttribute('aria-selected','false');const name=document.createElement('strong');name.textContent=track.name;const meta=document.createElement('small');meta.textContent=[track.folder,pdf.name].filter(Boolean).join(' · ');li.append(name,meta);li.addEventListener('pointerdown',e=>e.preventDefault());li.addEventListener('click',()=>choose(index));list.append(li)}if(!options.length){const empty=document.createElement('li');empty.textContent='No synced tracks found';empty.setAttribute('role','presentation');list.append(empty)}opened=true;list.hidden=false;input.setAttribute('aria-expanded','true');hint.textContent=matches.length>100?'First 100 of '+matches.length+' results. Type to narrow.':matches.length+' synced tracks found'}
 function choose(i){let chosen=options[i];if(!allowed()||!chosen){close();return}const fresh=syncedTracks(state.catalogue,state.pro.entries).find(x=>x.track.id===chosen.track.id&&x.pdf.id===chosen.pdf.id);close();input.blur();if(fresh&&(state.track?.id!==fresh.track.id||state.pdf?.id!==fresh.pdf.id))select(fresh.track,fresh.pdf)}
 function init(){
  input.addEventListener('focus',()=>{if(allowed()){input.select();render('')}});
  input.addEventListener('click',()=>{if(!opened&&allowed())render('')});
  input.addEventListener('input',()=>render(input.value));
  input.addEventListener('keydown',e=>{
   if(e.isComposing)return;
   if(e.key==='Escape'&&opened){e.preventDefault();e.stopPropagation();close();input.blur();return}
   if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();e.stopPropagation();if(!opened)render('');if(options.length)setActive(active<0?(e.key==='ArrowDown'?0:options.length-1):(active+(e.key==='ArrowDown'?1:-1)+options.length)%options.length);return}
   if(e.key==='Enter'&&opened){e.preventDefault();e.stopPropagation();if(active>=0)choose(active);else if(options.length===1)choose(0)}
  });
  input.addEventListener('blur',close);
  document.addEventListener('pointerdown',e=>{if(opened&&!root.contains(e.target))close()});
 }
 return {init,updateTitle,close,focus:()=>input.focus()};
}
