// Set the verified HTTPS server endpoint only after the owner provisions and tests it.
export const AUTH_ENDPOINT='';
export function createAuthClient(endpoint=AUTH_ENDPOINT,fetcher=fetch){
 const url=endpoint.replace(/\/+$/,'');
 if(url&&!/^https:\/\/[A-Za-z0-9.-]+(?::\d+)?$/.test(url))throw Error('Invalid auth endpoint');
 let session=null;
 async function request(path,{method='GET',body,signal,binary=false}={}){
  if(!url)throw Error('Account service not configured');
  const response=await fetcher(url+path,{method,headers:{...(session?{Authorization:'Bearer '+session.token}:{}),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),cache:'no-store',signal});
  if(!response.ok){if(response.status===401)session=null;let d=await response.json().catch(()=>({}));throw Error(d.error||'Account service unavailable')}
  return binary?response.blob():response.json();
 }
 return {configured:!!url,get session(){return session},async signIn(email,password){session=await request('/login',{method:'POST',body:{email,password}});return session},async signOut(){try{if(session)await request('/logout',{method:'POST',body:{}})}finally{session=null}},catalogue:()=>request('/catalogue'),media:(id,signal)=>request('/media/'+encodeURIComponent(id),{signal,binary:true}),metadata:(id,signal)=>request('/media/'+encodeURIComponent(id)+'/metadata',{signal}),sync:(trackId,entry)=>request('/sync',{method:'POST',body:{trackId,entry}})};
}
