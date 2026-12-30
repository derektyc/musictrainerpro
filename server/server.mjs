import {createServer} from 'node:http';
import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {Sessions,normalizeEmail,verifyPassword,isAllowed,scopedCatalogue} from './auth-core.mjs';
import {createGoogle} from './google.mjs';
const ID_RE=/^[A-Za-z0-9_-]{5,200}$/;
const allowedMedia=f=>f.mimeType==='application/pdf'||String(f.mimeType).startsWith('audio/');
const json=(res,status,value)=>{res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(value));};
async function input(req,max=65536){let n=0,chunks=[];for await(const c of req){n+=c.length;if(n>max)throw Object.assign(Error('Too large'),{http:413});chunks.push(c)}try{return JSON.parse(Buffer.concat(chunks))}catch{throw Object.assign(Error('Invalid JSON'),{http:400})}}
export function app({google,origins=['https://derektyc.github.io'],sessions=new Sessions()}){
 const limits=new Map();let pending=0;let syncQueue=Promise.resolve();
 const permitted=(key,max)=>{const now=Date.now();for(const [k,v]of limits){if(v.until<now)limits.delete(k)}if(limits.size>5000&&!limits.has(key))return false;const n=limits.get(key)||{n:0,until:now+15*60000};n.n++;limits.set(key,n);return n.n<=max;}
 return createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Vary','Origin');
  const origin=req.headers.origin;if(origin&&!origins.includes(origin))return json(res,403,{error:'Origin not allowed'});
  if(origin)res.setHeader('Access-Control-Allow-Origin',origin);
  res.setHeader('Access-Control-Allow-Headers','Authorization,Content-Type');
  res.setHeader('Access-Control-Allow-Methods','GET,POST,OPTIONS');
  if(req.method==='OPTIONS'){res.writeHead(204);res.end();return;}
  try{
   const {pathname:path}=new URL(req.url,'https://localhost.invalid');
   if(req.method==='GET'&&path==='/health')return json(res,200,{ok:true});
   if(req.method==='POST'&&path==='/login'){
    let b=await input(req),email=normalizeEmail(b.email);
    if(email.length>254||!permitted('email:'+email,8)||!permitted('net:'+String(req.socket.remoteAddress),120)||pending>=4)return json(res,429,{error:'Try again later.'});
    pending++;try{const roster=await google.roster(),account=roster.get(email);const valid=await verifyPassword(b.password,account?.hash);
    if(!valid||!account?.enabled)return json(res,401,{error:'Invalid email or password'});
    const session=sessions.issue(account);return json(res,200,{...session,email,displayName:account.displayName,role:account.role});}finally{pending--;}
   }
   const token=String(req.headers.authorization||'').replace(/^Bearer /,'');
   const account=await sessions.validate(token,await google.roster());
   if(!account)return json(res,401,{error:'Sign-in required'});
   if(req.method==='POST'&&path==='/logout'){sessions.revoke(token);return json(res,200,{ok:true});}
   if(req.method==='GET'&&path==='/catalogue'){
    const [files,workspace,pro]=await Promise.all([google.list(),google.workspace(),google.pro()]);
    return json(res,200,scopedCatalogue(account,files.filter(allowedMedia),workspace,pro));
   }
   const match=path.match(/^\/media\/([A-Za-z0-9_-]{5,200})(\/metadata)?$/);
   if(req.method==='GET'&&match){
     const id=match[1];if(account.role!=='teacher'&&!account.ids.has(id))return json(res,404,{error:'File unavailable'});
     const f=await google.meta(id);if(!isAllowed(account,f)||!allowedMedia(f))return json(res,404,{error:'File unavailable'});
     if(match[2])return json(res,200,f);
     const upstream=await google.media(id);res.setHeader('Content-Type',f.mimeType);if(f.size)res.setHeader('Content-Length',f.size);
     await pipeline(Readable.fromWeb(upstream.body),res);return;
   }
   if(req.method==='POST'&&path==='/sync'){
    if(account.role!=='teacher')return json(res,403,{error:'Teacher only'});
    const b=await input(req,512000),e=b.entry,track=b.trackId;if(!ID_RE.test(track)||!e||!ID_RE.test(e.pdfId)||!Array.isArray(e.markers)||e.markers.length>5000)return json(res,400,{error:'Invalid mapping'});
    let fields=await Promise.all([google.meta(track),google.meta(e.pdfId)]);if(fields.some(f=>!isAllowed(account,f))||!String(fields[0].mimeType).startsWith('audio/')||fields[1].mimeType!=='application/pdf')return json(res,404,{error:'Mapped files unavailable'});
    const numeric=x=>Number.isFinite(x)&&x>=0;
    if(!['startPage','endPage','startTime','endTime'].every(k=>numeric(e[k]))||!e.markers.every(m=>numeric(m.time)&&Number.isInteger(m.page)&&m.page>0&&numeric(m.progress)&&m.progress<=1))return json(res,400,{error:'Invalid marker'});
    const safe={pdfId:e.pdfId,markers:e.markers.map(({time,page,progress})=>({time,page,progress})),startPage:e.startPage,endPage:e.endPage,startTime:e.startTime,endTime:e.endTime,updatedAt:new Date().toISOString()};
    if(e.derivedFrom){const d=e.derivedFrom;if(!ID_RE.test(d.sourceTrackId)||d.sourceTrackId===track||!Number.isFinite(d.offsetSeconds)||Math.abs(d.offsetSeconds)>600||!['audio-onset-alignment','manual-offset'].includes(d.method))return json(res,400,{error:'Invalid mapping provenance'});const sourceMeta=await google.meta(d.sourceTrackId);if(!isAllowed(account,sourceMeta)||!String(sourceMeta.mimeType).startsWith('audio/'))return json(res,404,{error:'Source audio unavailable'});safe.derivedFrom={sourceTrackId:d.sourceTrackId,sourceName:String(d.sourceName||'').slice(0,512),offsetSeconds:d.offsetSeconds,method:d.method,confidence:Number.isFinite(d.confidence)?Math.min(1,Math.max(0,d.confidence)):null};}
    const write=syncQueue.then(async()=>{const old=await google.pro()||{format:'DT Music Trainer Pro Sync Workspace',version:1,entries:{}};if(old.format!=='DT Music Trainer Pro Sync Workspace'||old.version!==1||!old.entries||Array.isArray(old.entries))throw Error('Unknown manifest');old.entries[track]=safe;await google.saveSync(old);return old});syncQueue=write.catch(()=>{});return json(res,200,await write);
   }
   return json(res,404,{error:'Not found'});
  }catch(e){if(res.headersSent){res.destroy();return;}return json(res,e.http||((e.status===403||e.status===404)?404:503),{error:'Unable to complete request'});}
 })
}
if(process.argv[1]&&import.meta.url===new URL('file://'+process.argv[1]).href){const google=createGoogle();app({google}).listen(Number(process.env.PORT)||8080,'0.0.0.0')}
