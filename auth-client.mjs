// Deployment URL of the account verifier only; not a credential. Paste the verified Apps Script /exec URL.
export const AUTH_ENDPOINT='https://script.google.com/macros/s/AKfycbyAuiJQU60wyDe1d31MkJo8S5JSoVFVacIIIFdT7DFqGUgxfNRDTWmg4BO4uspXMjOqNA/exec';
export function createAuthClient(endpoint=AUTH_ENDPOINT,fetcher=fetch){
 const url=endpoint.trim();
 if(url&&!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(url))throw Error('Invalid Apps Script account endpoint');
 let session=null;
 async function request(action,body={}){
  if(!url)throw Error('Account verification is not configured');
  const res=await fetcher(url,{method:'POST',headers:{'Content-Type':'text/plain;charset=UTF-8'},body:JSON.stringify({action,...(session?{token:session.token}:{}),...body}),credentials:'omit',redirect:'follow'});
  if(!res.ok)throw Error('Account service unavailable');
  let result;try{result=await res.json()}catch{throw Error('Account service returned an unexpected response')}
  if(!result.ok){if(result.expired)session=null;throw Error(result.error||'Unable to verify account')}
  return result;
 }
 return {configured:!!url,supportsMedia:false,get session(){return session&&session.expires>Date.now()?session:null},
 async signIn(email,password){session=null;const r=await request('login',{email,password});if(!r.token||!['teacher','student'].includes(r.role)||!Number.isFinite(r.expires))throw Error('Invalid account response');return session=r;},
 async verify(){if(!session)throw Error('Sign-in required');const r=await request('session');session={...session,...r};return session;},
 async signOut(){try{if(session)await request('logout')}finally{session=null}},
 async catalogue(){await this.verify();return {files:[],workspace:null,pro:{format:'DT Music Trainer Pro Sync Workspace',version:1,entries:{}}}},
 async media(){throw Error('Student media delivery is not enabled')},async metadata(){throw Error('Student media delivery is not enabled')},async sync(){throw Error('Use the authorised teacher Google Drive connection to save sync')}};
}
