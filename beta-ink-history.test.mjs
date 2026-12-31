import assert from 'node:assert/strict';
import {createInkHistory,isInkUndoShortcut} from './beta-ink-history.mjs';
const h=createInkHistory(),strokes=new Map(),a={colour:'red',points:[{x:.1,y:.1}]},b={colour:'black',points:[{x:.2,y:.2}]},c={colour:'white',points:[{x:.3,y:.3}]};
assert.equal(h.canUndo,false);assert.equal(h.undo(strokes),false);
let snap=h.capture(strokes,[1]);strokes.set(1,[a]);assert.equal(h.record(snap,strokes),true);
snap=h.capture(strokes,[1]);strokes.get(1).push(b);assert.equal(h.record(snap,strokes),true);
snap=h.capture(strokes,[2]);strokes.set(2,[c]);assert.equal(h.record(snap,strokes),true);
assert(h.undo(strokes));assert(!strokes.has(2));assert.deepEqual(strokes.get(1),[a,b]);
snap=h.capture(strokes,[2]);strokes.set(2,[c]);h.record(snap,strokes);
// A single eraser gesture removes two strokes, one undo restores their original order.
snap=h.capture(strokes,[1]);strokes.set(1,[b]);strokes.set(1,[]);assert(h.record(snap,strokes));assert(h.undo(strokes));assert.deepEqual(strokes.get(1),[a,b]);
snap=h.capture(strokes,[1]);assert.equal(h.record(snap,strokes),false,'empty eraser gesture must not consume undo');
snap=h.capture(strokes);strokes.clear();h.record(snap,strokes);
assert(h.undo(strokes));assert.deepEqual(strokes.get(1),[a,b]);assert.deepEqual(strokes.get(2),[c]);
let affected=[];assert(h.undo(strokes,(page,restored,current)=>affected.push({page,restored,current})));assert.equal(affected[0].page,2);assert(!strokes.has(2));assert.deepEqual(strokes.get(1),[a,b]);
h.reset();assert.equal(h.canUndo,false);assert.equal(h.undo(strokes),false);
// History bounded without copying stroke points.
let bounded=createInkHistory(2),m=new Map();for(let i=0;i<3;i++){let old=bounded.capture(m,[1]);m.set(1,[...(m.get(1)||[]),{i}]);bounded.record(old,m)}bounded.undo(m);bounded.undo(m);assert.equal(m.get(1).length,1);assert.equal(bounded.undo(m),false);
const shortcut={key:'z',ctrlKey:true,target:{tagName:'BUTTON'}};
assert(isInkUndoShortcut(shortcut));assert(isInkUndoShortcut({...shortcut,target:{tagName:'SELECT',id:'inkSize'}}));assert(isInkUndoShortcut({...shortcut,ctrlKey:false,metaKey:true}));
assert(!isInkUndoShortcut({...shortcut,shiftKey:true}));assert(!isInkUndoShortcut({...shortcut,target:{tagName:'INPUT',type:'text'}}));assert(!isInkUndoShortcut({...shortcut,target:{tagName:'TEXTAREA'}}));assert(!isInkUndoShortcut({...shortcut,target:{isContentEditable:true}}));assert(!isInkUndoShortcut({...shortcut,isComposing:true}));assert(!isInkUndoShortcut({...shortcut,key:'q'}));
console.log('Temporary annotation history: draw, multi-page, erase, clear, no-op, ordering, cap/reset and Ctrl/Cmd+Z guards passed.');
