import {ROOT_ID,LIBRARY_ID,TEACHER_EMAIL,parseRoster} from './auth-core.mjs';
const DRIVE='https://www.googleapis.com/drive/v3',UPLOAD='https://www.googleapis.com/upload/drive/v3';
const metadata='http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token';
export function createGoogle({rosterId=process.env.ACCOUNTS_SHEET_ID,fetcher=fetch}={}){
 if(!/^[A-Za-z0-9_-]{5,200}$/.test(rosterId||''))throw Error('Set ACCOUNTS_SHEET_ID');
 if(!process.env.TRAINER_ROOT_ID||!process.env.TRAINER_LIBRARY_ID||!process.env.TEACHER_EMAIL||TEACHER_EMAIL==='teacher@example.test'||!ROOT_ID.match(/^[A-Za-z0-9_-]{5,200}$/)||!LIBRARY_ID.match(/^[A-Za-z0-9_-]{5,200}$/))throw Error('Set server-only TRAINER_ROOT_ID, TRAINER_LIBRARY_ID and TEACHER_EMAIL');
 let token,expires=0;const serviceAccount=process.env.DRIVE_SERVICE_ACCOUNT;
 async function access(){if(Date.now()<expires&&token)return token;
  const r=await fetcher(metadata,{headers:{'Metadata-Flavor':'Google'},signal:AbortSignal.timeout(8000)});
  if(!r.ok)throw Error('Google workload identity unavailable');
  const d=await r.json();
  // Cloud Run metadata OAuth tokens are cloud-platform-scoped, not Drive/Sheets-scoped.
  // Use workload identity and a keyless self-signJwt permission for explicit Google Workspace scopes.
  if(!serviceAccount)throw Error('Set DRIVE_SERVICE_ACCOUNT');
  const now=Math.floor(Date.now()/1000);
  const claims={iss:serviceAccount,scope:'https://www.googleapis.com/auth/drive https://www.googleapis.com/auth/spreadsheets.readonly',aud:'https://oauth2.googleapis.com/token',iat:now,exp:now+3600};
  const signed=await fetcher('https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/'+encodeURIComponent(serviceAccount)+':signJwt',{method:'POST',headers:{Authorization:'Bearer '+d.access_token,'Content-Type':'application/json'},body:JSON.stringify({payload:JSON.stringify(claims)})});
  if(!signed.ok)throw Error('Service identity is not authorized to sign its Google Workspace token');
  const {signedJwt}=await signed.json();
  const exchange=await fetcher('https://oauth2.googleapis.com/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion:signedJwt})});
  if(!exchange.ok)throw Error('Google Workspace identity token rejected');
  const out=await exchange.json();token=out.access_token;expires=Date.now()+(out.expires_in-60)*1000;return token;}
 async function call(url,options={}){const r=await fetcher(url,{...options,headers:{Authorization:'Bearer '+await access(),...options.headers},redirect:'error'});if(!r.ok)throw Object.assign(Error('Storage request failed'),{status:r.status});return r;}
 const asJson=async(url,opt)=> (await call(url,opt)).json();
 const fields='id,name,mimeType,size,modifiedTime,md5Checksum,parents,trashed';
 async function list(parent,name){
  const q="'"+parent+"' in parents and trashed=false"+(name?" and name='"+name+"'":'');
  let result=[],pageToken;do{const params=new URLSearchParams({q,fields:'nextPageToken,files('+fields+')',pageSize:'1000'});if(pageToken)params.set('pageToken',pageToken);
   const d=await asJson(DRIVE+'/files?'+params);result.push(...(d.files||[]));pageToken=d.nextPageToken;}while(pageToken);return result;}
 async function manifest(name){const hits=await list(ROOT_ID,name);if(hits.length>1)throw Error('Duplicate manifest filenames');return hits[0]||null;}
 async function getManifest(name){const f=await manifest(name);return f?asJson(DRIVE+'/files/'+f.id+'?alt=media'):null;}
 async function saveSync(pro){const f=await manifest('DT-Music-Trainer-Pro-Sync-v1.json');
  if(f)return asJson(UPLOAD+'/files/'+f.id+'?uploadType=media&fields=id,modifiedTime',{method:'PATCH',headers:{'content-type':'application/json'},body:JSON.stringify(pro)});
  const b='dt-trainer-boundary';return asJson(UPLOAD+'/files?uploadType=multipart&fields=id,modifiedTime',{method:'POST',headers:{'content-type':'multipart/related; boundary='+b},body:'--'+b+'\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n'+JSON.stringify({name:'DT-Music-Trainer-Pro-Sync-v1.json',parents:[ROOT_ID],mimeType:'application/json'})+'\r\n--'+b+'\r\nContent-Type: application/json\r\n\r\n'+JSON.stringify(pro)+'\r\n--'+b+'--'});
 }
 return {async roster(){const d=await asJson('https://sheets.googleapis.com/v4/spreadsheets/'+rosterId+'/values/Accounts!A%3AE');return parseRoster(d.values)},list:()=>list(LIBRARY_ID),meta:id=>asJson(DRIVE+'/files/'+id+'?fields='+encodeURIComponent(fields)),media:id=>call(DRIVE+'/files/'+id+'?alt=media'),workspace:()=>getManifest('DT-Music-Trainer-Workspace.json'),pro:()=>getManifest('DT-Music-Trainer-Pro-Sync-v1.json'),saveSync};
}
