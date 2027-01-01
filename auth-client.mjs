// Authenticated beta API. No Drive credentials are sent to the client.
export const AUTH_ENDPOINT='https://script.google.com/macros/s/AKfycby3hkmaRXJ1WDS3Z7VqpjWNZGMS8-qLwCwkZtobGA1XSh51lgPtyrJdcx_GnbWuvgNQ/exec';
const STORE_KEY='dt-mtp-pro-session-v12';
const allowed=new Set(['director','teacher','student']);
export function createAuthClient(endpoint=AUTH_ENDPOINT,fetcher=fetch,stores={local:globalThis.localStorage,session:globalThis.sessionStorage}){
 const url=endpoint.trim();let session=null,remember=false;
 const get=s=>{try{return s?.getItem(STORE_KEY)}catch{return null}};
 const remove=()=>{for(const s of Object.values(stores))try{s?.removeItem(STORE_KEY)}catch{}};
 function persist(){remove();if(!session)return;try{(remember?stores.local:stores.session)?.setItem(STORE_KEY,session.token)}catch{}}
 function forget(){session=null;remember=false;remove()}
 async function request(action,body={},signal){
  if(!url||(!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(url)&&fetcher===fetch))throw Error('Account verification is not configured');
  const res=await fetcher(url,{method:'POST',headers:{'Content-Type':'text/plain;charset=UTF-8'},body:JSON.stringify({action,...(session?{token:session.token}:{}),...body}),credentials:'omit',redirect:'follow',signal});
  if(!res.ok)throw Error('Account service unavailable');let r;try{r=await res.json()}catch{throw Error('Account service returned an unexpected response')}
  if(!r.ok){if(r.expired||r.code==='SESSION_EXPIRED'||r.code==='UNAUTHENTICATED')forget();throw Error(r.error||'Unable to verify account')}return r;
 }
 function accept(r,token){if(!token||!allowed.has(r.role)||!Number.isFinite(r.expires)||r.expires<=Date.now()||typeof r.email!=='string')throw Error('Invalid account response');session={...r,token};persist();return session}
 return {configured:true,supportsMedia:true,supportsManagement:true,get session(){return session&&session.expires>Date.now()?session:null},
 async signIn(email,password,keep=false){forget();remember=!!keep;const r=await request('login',{email,password,remember});return accept(r,r.token)},
 async restore(){let token=get(stores.local);remember=!!token;if(!token)token=get(stores.session);if(!token)return null;session={token};try{return await this.verify()}catch(e){forget();throw e}},
 async verify(){if(!session)throw Error('Sign-in required');const r=await request('session');return accept(r,r.token||session.token)},
 async signOut(){try{if(session)await request('logout')}finally{forget()}},
 async catalogue(){return request('catalogue')},
 async metadata(fileId,signal){const r=await request('metadata',{fileId},signal);return r.file},
 async media(fileId,signal,known){let meta=known||await this.metadata(fileId,signal),total=Number(meta.size),chunkSize=1048576;
 if(!Number.isSafeInteger(total)||total<1)throw Error('Invalid media size');let parts=new Array(Math.ceil(total/chunkSize)),revision=(meta.md5Checksum||meta.modifiedTime)?[meta.md5Checksum||'',meta.modifiedTime||'',String(meta.size||0)].join(':'):null,cursor=0,failed=false;const controller=new AbortController(),abort=()=>controller.abort();if(signal?.aborted)abort();signal?.addEventListener('abort',abort,{once:true});
 async function worker(){while(!failed&&!controller.signal.aborted){let i=cursor++;if(i>=parts.length)return;let offset=i*chunkSize,length=Math.min(chunkSize,total-offset),r=await request('media',{fileId,offset,length,...(revision?{revision}:{})},controller.signal);if(r.offset!==offset||Number(r.total)!==total||!r.data||typeof r.revision!=='string'||revision!==null&&r.revision!==revision)throw Error('Media changed while loading. Refresh and retry.');revision=r.revision;let bytes=Uint8Array.from(atob(r.data),x=>x.charCodeAt(0));if(bytes.length!==length)throw Error('Invalid media chunk');parts[i]=bytes;}}
 try{await Promise.all(Array.from({length:Math.min(3,parts.length)},()=>worker()));if(controller.signal.aborted||parts.some(x=>!x))throw Error('Cancelled');return new Blob(parts,{type:meta.mimeType||'application/octet-stream'})}catch(e){failed=true;controller.abort();throw e}finally{signal?.removeEventListener('abort',abort)}
 },
 async sync(trackId,entry,expectedEntry){const r=await request('sync',{trackId,entry,expectedEntry:expectedEntry??null});return r.pro},
 async accounts(){return (await request('accounts')).accounts},
 async saveAccount(account){return request('saveAccount',account)},
 async students(){return (await request('students')).students},
 async assign(studentEmail,fileIds){return request('assign',{studentEmail,fileIds})},
 async unassign(studentEmail,fileIds){return request('unassign',{studentEmail,fileIds})},
 async director(action,body){return request(action,body)}
 };
}
