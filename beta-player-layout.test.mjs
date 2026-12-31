// Exercise the real layout toggle in isolation with a synthetic score/player.
// Browser end-to-end checks are handled by integrated QA.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const source=readFileSync(new URL('./beta-app.mjs',import.meta.url),'utf8');
const code=source.slice(source.indexOf('function applyPlayerLayout()'),source.indexOf('function exitPlayer()'));
const anchor={page:3,progress:.45,x:.5,fraction:.5};
const state={view:'player',full:false,zoom:75,markerEdit:true,mode:'jump',markers:[{time:12,page:3,progress:.4}],lastPos:100,dirty:true,inkStrokes:new Map([[3,[{colour:'red'}]]]),track:{id:'synthetic'},rate:1.2};
const before={...state};
let layoutClass=false,drawer=false,aria=null,label='',restored=null,zoom=null,centre=false;
const context={state,document:{body:{classList:{toggle:(name,on)=>{assert.equal(name,'fullscore');layoutClass=on}}}},setFullSyncDrawer:open=>drawer=open,text:(id,t)=>{assert.equal(id,'fullBtn');label=t},$:id=>({setAttribute:(n,v)=>aria=v}),captureScoreAnchor:()=>anchor,cancelJump:()=>{},playerSearch:{close:()=>{}},applyZoom:v=>zoom=v,setCentreSpace:on=>centre=on,refreshEditGuide:()=>{},restoreScoreAnchor:a=>restored=a,layoutTimelineMarkers:()=>{},positionFullSyncDrawer:()=>{},window:{scrollTo:()=>{}}};
runInNewContext(code,context);
context.togglePlayerFullscreen();
assert.equal(state.full,true);assert.equal(layoutClass,true);assert.equal(label,'Exit fullscreen');assert.equal(aria,'true');assert.equal(drawer,true);assert.equal(zoom,75);assert.equal(centre,true);assert.equal(restored,anchor);
context.togglePlayerFullscreen(false);
assert.equal(state.full,false);assert.equal(layoutClass,false);assert.equal(label,'Fullscreen');assert.equal(aria,'false');assert.equal(drawer,false);assert.equal(zoom,75);assert.equal(restored,anchor);
for(const key of ['dirty','markerEdit','markers','track','inkStrokes','rate','zoom'])assert.equal(state[key],before[key]);
state.view='library';context.togglePlayerFullscreen(true);assert.equal(state.full,false);
console.log('Layout toggle retains zoom, anchor, edit state and annotations; mode labels and drawer state correct.');
