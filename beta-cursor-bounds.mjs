// Editing-only bounds are normalized to each page, independent of zoom.
const EPS=1e-8,ROW_TOL=.008;
const num=x=>typeof x==='number'&&Number.isFinite(x);
export function boundaryPair(a,b){
 if(!num(a)||!num(b)||a<0||a>1||b<0||b>1||Math.abs(a-b)<.005)return null;
 return {start:Math.min(a,b),end:Math.max(a,b)};
}
export function normaliseBounds(value){
 const global=boundaryPair(value?.global?.start,value?.global?.end),rows=[];
 for(const row of Array.isArray(value?.rows)?value.rows:[]){
  const pair=boundaryPair(row?.start,row?.end);
  if(!pair||!Number.isInteger(row.page)||row.page<1||!num(row.y)||row.y<0||row.y>1)continue;
  const match=rows.findIndex(r=>r.page===row.page&&Math.abs(r.y-row.y)<=ROW_TOL);
  if(match>=0)rows.splice(match,1);
  rows.push({page:row.page,y:row.y,...pair});
 }
 return {global,rows};
}
export function lineOverride(bounds,point){
 if(!point)return null;
 return (bounds?.rows||[]).filter(r=>r.page===point.page&&Math.abs(r.y-point.y)<=ROW_TOL).sort((a,b)=>Math.abs(a.y-point.y)-Math.abs(b.y-point.y))[0]||null;
}
export function effectiveBounds(bounds,point){
 const r=lineOverride(bounds,point)||bounds?.global;
 return r?{start:r.start,end:r.end}:{start:0,end:1};
}
export function insideBounds(bounds,point){
 const b=effectiveBounds(bounds,point);
 return !!point&&num(point.x)&&point.x>=b.start-EPS&&point.x<=b.end+EPS;
}
export function boundsConflict(bounds,points){
 return (points||[]).findIndex(p=>!insideBounds(bounds,p));
}
export function changeBounds(config,operation,location,pair,points=[]){
 const old=normaliseBounds(config),next=normaliseBounds(old);
 if(operation==='global')next.global=pair;
 else if(operation==='line'||operation==='clear-line'){
  if(!location||!Number.isInteger(location.page)||location.page<1||!num(location.y)||location.y<0||location.y>1)return {ok:false,error:'Select a score line first.'};
  next.rows=next.rows.filter(r=>r.page!==location.page||Math.abs(r.y-location.y)>ROW_TOL);
  if(operation==='line'&&pair)next.rows.push({page:location.page,y:location.y,...pair});
 }else return {ok:false,error:'Unknown boundary change.'};
 const safe=normaliseBounds(next);
 if(boundsConflict(safe,points)>=0)return {ok:false,error:'Existing balls would be outside these boundaries. Widen the limits or reposition those balls first.'};
 return {ok:true,bounds:safe};
}
export function clampToBounds(bounds,point){
 const {start,end}=effectiveBounds(bounds,point);
 return {...point,x:Math.max(start,Math.min(end,point.x))};
}
