import {randomBytes,scrypt as scryptCb,pbkdf2 as pbkdf2Cb,timingSafeEqual,createHash} from 'node:crypto';
import {promisify} from 'node:util';
const scrypt=promisify(scryptCb),pbkdf2=promisify(pbkdf2Cb);
const TEXT=/^[A-Za-z0-9_-]{5,200}$/;
export const TEACHER_EMAIL=process.env.TEACHER_EMAIL||'teacher@example.test';
export const ROOT_ID=process.env.TRAINER_ROOT_ID||'test-root-folder';
export const LIBRARY_ID=process.env.TRAINER_LIBRARY_ID||'test-library-folder';
const dummyHash='scrypt-v1$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';
export const normalizeEmail=x=>String(x||'').trim().toLowerCase();
export async function hashPassword(password,salt=randomBytes(16)){
 if(typeof password!=='string'||password.length<12||password.length>128)throw Error('Use an app-specific password of 12–128 characters.');
 const key=await scrypt(password,salt,32,{N:16384,r:8,p:1,maxmem:64*1024**2});
 return ['scrypt-v1',salt.toString('base64url'),key.toString('base64url')].join('$');
}
export async function verifyPassword(password,hash){
 const pbValid=typeof hash==='string'&&/^pbkdf2-v1\$[A-Za-z0-9_-]{22}\$[A-Za-z0-9_-]{43}$/.test(hash);
 const valid=typeof hash==='string'&&/^scrypt-v1\$[A-Za-z0-9_-]{22}\$[A-Za-z0-9_-]{43}$/.test(hash);
 const [,salt,key]=(valid||pbValid?hash:dummyHash).split('$');
 const acceptable=typeof password==='string'&&password.length>=12&&password.length<=128;
 const actual=pbValid?await pbkdf2(acceptable?password:'invalid-password-placeholder',Buffer.from(salt,'base64url'),600000,32,'sha256'):await scrypt(acceptable?password:'invalid-password-placeholder',Buffer.from(salt,'base64url'),32,{N:16384,r:8,p:1,maxmem:64*1024**2});
 return timingSafeEqual(actual,Buffer.from(key,'base64url'))&&(valid||pbValid)&&acceptable;
}
// Accounts sheet: email,password_hash,enabled,display_name,assigned_file_ids (comma/newline-separated).
export function parseRoster(values){
 const map=new Map(), duplicate=new Set();
 for(const row of (values||[]).slice(1)){
  const [raw,hash,enabled,name,assigned]=row,e=normalizeEmail(raw);
  if(!e||!e.includes('@'))continue;
  if(map.has(e)){duplicate.add(e);continue}
  map.set(e,{email:e,hash:String(hash||''),enabled:String(enabled).trim().toLowerCase()==='true',displayName:String(name||e),role:e===TEACHER_EMAIL?'teacher':'student',ids:new Set(String(assigned||'').split(/[,\s]+/).filter(id=>TEXT.test(id)))});
 }
 for(const e of duplicate)map.delete(e);
 return map;
}
export function isAllowed(account,file){
 return !!account?.enabled && file && !file.trashed && file.parents?.length===1 && file.parents[0]===LIBRARY_ID && TEXT.test(file.id) && (account.role==='teacher'||account.ids.has(file.id));
}
export function scopedCatalogue(account,files,manifest,pro){
 const visible=files.filter(f=>isAllowed(account,f));
 const ids=new Set(visible.map(f=>f.id));
 const all=Array.isArray(manifest?.files)?manifest.files:[];
 const filtered=all.filter(f=>ids.has(f.driveFileId));
 const workspace=account.role==='teacher'?manifest:manifest?{format:manifest.format,version:manifest.version,files:filtered,folders:[]}:null;
 // Prevent unrelated metadata/paths from leaking to students.
 if(account.role!=='teacher'&&workspace){const allowedLegacy=new Set(filtered.map(f=>String(f.id)));const folders=new Map((manifest.folders||[]).map(f=>[String(f.id),f]));for(const f of filtered){let id=String(f.folderId),seen=new Set();while(folders.has(id)&&!seen.has(id)){seen.add(id);const folder=folders.get(id);if(!workspace.folders.some(item=>String(item.id)===id))workspace.folders.push({id:folder.id,name:folder.name,parentId:folder.parentId});id=String(folder.parentId)}}
 workspace.files=filtered.map(f=>({...f,linkedPdfId:allowedLegacy.has(String(f.linkedPdfId))?f.linkedPdfId:null}));}
 const entries=Object.fromEntries(Object.entries(pro?.entries||{}).filter(([id,e])=>ids.has(id)&&(!e.pdfId||ids.has(e.pdfId))).map(([id,e])=>[id,account.role==='teacher'?e:({...e,derivedFrom:undefined})]));
 return {files:visible,workspace,pro:{format:'DT Music Trainer Pro Sync Workspace',version:1,entries}};
}
export class Sessions {
 constructor({ttl=8*3600000,clock=Date.now}={}){this.entries=new Map();this.ttl=ttl;this.clock=clock;}
 issue(account){this.sweep();if(this.entries.size>=1000)throw Error('Too many active sessions');const token=randomBytes(32).toString('base64url');this.entries.set(this.digest(token),{email:account.email,hash:account.hash,expires:this.clock()+this.ttl});return {token,expires:this.clock()+this.ttl};}
 digest(token){return createHash('sha256').update(token).digest('hex')}
 sweep(){for(const [key,s] of this.entries)if(s.expires<=this.clock())this.entries.delete(key)}
 async validate(token,roster){if(!token||!/[A-Za-z0-9_-]{43}/.test(token)||token.length!==43)return null;this.sweep();const s=this.entries.get(this.digest(token)),account=s&&roster.get(s.email);if(!account?.enabled||account.hash!==s.hash)return null;return account;}
 revoke(token){if(token)this.entries.delete(this.digest(token))}
}
