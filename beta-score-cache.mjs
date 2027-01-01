// Private, bounded session-memory render cache. Callers must authorize a fresh
// metadata revision before deriving a key. No local files or annotations stored.
export function scoreRevisionKey(account,meta){
 if(!account||!meta?.id||(!meta.md5Checksum&&!meta.modifiedTime))return null;
 return JSON.stringify([account,meta.id,meta.md5Checksum||'',meta.modifiedTime||'',String(meta.size||'')]);
}
export function createScoreCache({maxBytes=48*1024*1024,maxDocs=24,copyCanvas=src=>{
 const canvas=document.createElement('canvas');canvas.width=src.width;canvas.height=src.height;canvas.getContext('2d').drawImage(src,0,0);return canvas;
}}={}){
 const aspects=new Map(),pages=new Map();let bytes=0;
 function touch(map,key){const item=map.get(key);if(item){map.delete(key);map.set(key,item)}return item}
 function evict(key){let item=pages.get(key);if(!item)return;bytes-=item.bytes;pages.delete(key);item.canvas.width=0;item.canvas.height=0}
 function getAspects(key,count){const a=key&&touch(aspects,key);return a?.length===count+1?a.slice():null}
 function putAspects(key,a){if(!key||a.length>3001)return;aspects.delete(key);aspects.set(key,a.slice());while(aspects.size>maxDocs)aspects.delete(aspects.keys().next().value)}
 function keyFor(key,page){return JSON.stringify([key,page])}
 function draw(key,page,target){if(!key)return false;const item=touch(pages,keyFor(key,page));if(!item)return false;try{target.width=item.canvas.width;target.height=item.canvas.height;target.getContext('2d').drawImage(item.canvas,0,0);return true}catch{evict(keyFor(key,page));return false}}
 function put(key,page,source){if(!key)return;const cost=source.width*source.height*4;if(!Number.isSafeInteger(cost)||cost<=0||cost>maxBytes)return;const k=keyFor(key,page);evict(k);while(bytes+cost>maxBytes&&pages.size)evict(pages.keys().next().value);try{const canvas=copyCanvas(source);pages.set(k,{canvas,bytes:cost});bytes+=cost}catch{}}
 function clear(){for(const k of pages.keys())evict(k);aspects.clear()}
 return {getAspects,putAspects,draw,put,clear,stats:()=>({bytes,pages:pages.size,docs:aspects.size})}
}
