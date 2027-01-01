// Synthetic test executes actual layout, drawer and resize helpers.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const source=readFileSync(new URL('./beta-app.mjs',import.meta.url),'utf8');
const code=source.slice(source.indexOf('let playerViewport=null;'),source.indexOf('function exitPlayer()'));
const anchor={page:3,progress:.45,x:.5,fraction:.5};
const state={view:'player',role:'director',full:false,fullSyncOpen:false,zoom:75,doc:{numPages:4},pdfToken:1,markerEdit:true,mode:'jump',markers:[{time:12,page:3,progress:.4}],lastPos:100,dirty:true,inkStrokes:new Map([[3,[{colour:'red'}]]]),track:{id:'synthetic'},rate:1.2};
const before={...state};const classes=new Map(),attributes=new Map(),gridStyles=new Map();
let label='',restored=null,zoom=null,centre=false,captured=anchor;
const score={clientWidth:1600,clientHeight:720};
const grid={getBoundingClientRect:()=>({top:83,bottom:960}),style:{setProperty:(k,v)=>gridStyles.set(k,v)}};
const header={getBoundingClientRect:()=>({bottom:127})},transport={getBoundingClientRect:()=>({top:900})};
const context={state,score,document:{body:{classList:{toggle:(name,on)=>{classes.set(name,on);if(name==='sync-drawer-open')score.clientWidth=on?1263:1600;}}},querySelector:sel=>sel.includes('.playergrid')?grid:sel.includes('.playhead')?header:transport},text:(id,t)=>{assert.equal(id,'fullBtn');label=t},$:id=>({setAttribute:(n,v)=>attributes.set(id+':'+n,v)}),captureScoreAnchor:()=>captured,cancelJump:()=>{},resetCursorHop:()=>{},playerSearch:{close:()=>{}},applyZoom:v=>zoom=v,setCentreSpace:on=>centre=on,refreshEditGuide:()=>{},restoreScoreAnchor:a=>restored=a,layoutTimelineMarkers:()=>{},window:{scrollTo:()=>{}}};
runInNewContext(code,context);
context.applyPlayerLayout();assert.equal(classes.get('player-workspace'),true);assert.equal(classes.get('fullscore'),false);
context.setFullSyncDrawer(true);
assert.equal(state.fullSyncOpen,true);assert.equal(attributes.get('fullSyncToggle:aria-expanded'),'true');
assert.equal(gridStyles.get('--sync-drawer-top'),'50px');assert.equal(gridStyles.get('--sync-drawer-bottom'),'66px');
assert.equal(score.clientWidth,1263);assert.equal(restored,anchor);
context.togglePlayerFullscreen();
assert.equal(state.full,true);assert.equal(classes.get('fullscore'),true);assert.equal(label,'Exit fullscreen');assert.equal(attributes.get('fullBtn:aria-pressed'),'true');assert.equal(state.fullSyncOpen,true);assert.equal(zoom,75);assert.equal(centre,true);assert.equal(restored,anchor);
context.togglePlayerFullscreen(false);
assert.equal(state.full,false);assert.equal(classes.get('fullscore'),false);assert.equal(label,'Fullscreen');assert.equal(state.fullSyncOpen,true);assert.equal(zoom,75);assert.equal(restored,anchor);
context.setFullSyncDrawer(false);assert.equal(state.fullSyncOpen,false);assert.equal(score.clientWidth,1600);
context.togglePlayerFullscreen();assert.equal(state.fullSyncOpen,false);context.togglePlayerFullscreen(false);
context.rememberPlayerAnchor(true);score.clientWidth=1300;score.clientHeight=500;captured={page:4,progress:.8,x:.7,fraction:.5};
// A resize-generated scroll event before ResizeObserver must not overwrite the old logical anchor.
context.rememberPlayerAnchor();restored=null;context.resizePlayerLayout();assert.equal(restored,anchor);
for(const key of ['dirty','markerEdit','markers','track','inkStrokes','rate','zoom'])assert.equal(state[key],before[key]);
state.role='teacher';context.setFullSyncDrawer(true);assert.equal(state.fullSyncOpen,false);
state.view='library';context.applyPlayerLayout();context.togglePlayerFullscreen(true);assert.equal(state.full,false);assert.equal(classes.get('player-workspace'),false);
assert.match(source,/async function openMedia\([^]*?state\.zoom=prefs\.zoom;/);
assert.match(source,/function openEmptyPlayer\([^]*?state\.zoom=prefs\.zoom;/);
assert(!code.includes('state.zoom=80'));
const css=readFileSync(new URL('./beta-style.css',import.meta.url),'utf8');
assert.match(css,/sync-drawer-open #playerView \.score-region\{margin-right:var\(--sync-dock-space\)\}/);assert.match(css,/width:calc\(var\(--sync-dock-space\) - 12px\)/);
console.log('Docked/fullscreen layout, non-overlapping drawer, anchor restoration, role guards and saved zoom passed.');

// First-time default and invalid values are deterministic; adjustments persist globally.
const zoomFn=source.match(/function preferredZoom\(value\)\{[^}]+\}/)[0];
const preferredZoom=new Function(zoomFn+';return preferredZoom')();
for(const input of [null,'','invalid','0','250',Infinity])assert.equal(preferredZoom(input),80);
assert.equal(preferredZoom('65'),65);assert.equal(preferredZoom(92),90);
assert.match(source,/prefs\.zoom=state\.zoom;safely\(\(\)=>localStorage\.setItem\('dt-mtp-player-zoom-v1'/);
assert.match(source,/async function openTrack\([^)]*fullscreen=false/);
assert.match(source,/async function openMedia\([^)]*fullscreen=false/);
