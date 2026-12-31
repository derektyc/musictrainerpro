// In-memory undo history for temporary PDF annotations only.
// Strokes are immutable once a pointer gesture completes; retain references, not copies
// of every point. Deltas preserve the original drawing order when erasing/clearing.
export function createInkHistory(limit=100){
 const undoStack=[];
 function capture(strokes,pages=strokes.keys()){
  return new Map([...pages].map(page=>[page,[...(strokes.get(page)||[])]]));
 }
 function record(before,strokes){
  const changed=[];
  for(const [page,previous] of before){
   const next=strokes.get(page)||[],oldSet=new Set(previous),newSet=new Set(next);
   const removed=previous.map((stroke,index)=>({stroke,index})).filter(x=>!newSet.has(x.stroke));
   const added=next.filter(stroke=>!oldSet.has(stroke));
   if(removed.length||added.length)changed.push({page,removed,added});
  }
  if(!changed.length)return false;
  undoStack.push(changed);if(undoStack.length>limit)undoStack.shift();
  return true;
 }
 function undo(strokes,onPage=()=>{}){
  const changed=undoStack.pop();if(!changed)return false;
  for(const {page,removed,added} of changed){
   const current=strokes.get(page)||[],addSet=new Set(added),restored=current.filter(stroke=>!addSet.has(stroke));
   for(const {stroke,index} of removed)restored.splice(index,0,stroke);
   if(restored.length)strokes.set(page,restored);else strokes.delete(page);
   onPage(page,restored,current);
  }
  return true;
 }
 return {capture,record,undo,reset:()=>{undoStack.length=0},get canUndo(){return undoStack.length>0}};
}
export function isInkUndoShortcut(e){
 const target=e.target,tag=target?.tagName;
 const textInput=tag==='TEXTAREA'||(tag==='INPUT'&&!['range','checkbox','radio','button','color'].includes(String(target.type||'text').toLowerCase()));
 return String(e.key||'').toLowerCase()==='z'&&(e.ctrlKey||e.metaKey)&&!e.altKey&&!e.shiftKey&&!e.isComposing&&!target?.isContentEditable&&!target?.closest?.('[contenteditable="true"]')&&!textInput;
}
