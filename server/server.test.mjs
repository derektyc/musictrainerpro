import test from 'node:test';
import {webcrypto} from 'node:crypto';
import assert from 'node:assert/strict';
import {app} from './server.mjs';
import {hashPassword,verifyPassword,parseRoster,LIBRARY_ID,TEACHER_EMAIL,scopedCatalogue} from './auth-core.mjs';
test('scope, authentication, revoked account, media and teacher authorization',async t=>{
 const password='this-is-test-only-123',hash=await hashPassword(password),other=await hashPassword(password);
 assert.notEqual(hash,other);assert(await verifyPassword(password,hash));assert(!await verifyPassword('wrong password',hash));
 const mk=(id,mimeType,parents=[LIBRARY_ID])=>({id,mimeType,parents,size:'4',name:id});
 const list=[mk('audioA','audio/wav'),mk('scoreA','application/pdf'),mk('audioB','audio/wav'),mk('offscope','audio/wav',['outsider'])];
 const workspace={format:'DT Music Trainer Cloud Workspace',files:[{id:'recA',driveFileId:'audioA',linkedPdfId:'recB'},{id:'recB',driveFileId:'audioB'}],folders:[]};
 let rows=[['email','password_hash','enabled','display_name','assigned_file_ids'],[TEACHER_EMAIL,hash,true,'Teacher',''],['test@example.test',other,true,'Student','audioA,scoreA,offscope']];
 let saved;const google={roster:async()=>parseRoster(rows),list:async()=>list,workspace:async()=>workspace,pro:async()=>({format:'DT Music Trainer Pro Sync Workspace',version:1,entries:{audioA:{pdfId:'scoreA'},audioB:{pdfId:'scoreA'}}}),meta:async id=>list.find(f=>f.id===id),media:async()=>new Response(new Uint8Array([1,2,3,4])),saveSync:async v=>saved=v};
 const server=app({google});await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>server.close());const url='http://127.0.0.1:'+server.address().port;
 const req=(path,token,body)=>fetch(url+path,{headers:{...(token?{Authorization:'Bearer '+token}:{}),...(body?{'Content-Type':'application/json'}:{})},...(body?{method:'POST',body:JSON.stringify(body)}:{})});
 assert.equal((await req('/catalogue')).status,401);assert.equal((await req('/login',null,{email:'test@example.test',password:'no'})).status,401);
 const student=await(await req('/login',null,{email:'test@example.test',password})).json();assert.equal(student.role,'student');
 const cat=await(await req('/catalogue',student.token)).json();assert.deepEqual(cat.files.map(f=>f.id),['audioA','scoreA']);assert.equal(cat.workspace.files[0].linkedPdfId,null);assert.deepEqual(Object.keys(cat.pro.entries),['audioA']);
 assert.equal((await req('/media/audioB',student.token)).status,404);assert.equal((await req('/media/offscope',student.token)).status,404);
 assert.deepEqual(new Uint8Array(await(await req('/media/audioA',student.token)).arrayBuffer()),new Uint8Array([1,2,3,4]));
 assert.equal((await req('/sync',student.token,{trackId:'audioA'})).status,403);
 const teacher=await(await req('/login',null,{email:TEACHER_EMAIL,password})).json();assert.equal(teacher.role,'teacher');
 assert.equal((await req('/media/offscope',teacher.token)).status,404);
 assert.equal((await req('/sync',teacher.token,{trackId:'audioA',entry:{pdfId:'scoreA',startPage:1,endPage:1,startTime:0,endTime:10,markers:[{time:0,page:1,progress:.1}]}})).status,200);assert(saved.entries.audioA);
 rows[2][2]=false;assert.equal((await req('/catalogue',student.token)).status,401);
 assert.equal((await req('/logout',teacher.token,{})).status,200);assert.equal((await req('/catalogue',teacher.token)).status,401);
});

test('browser-generated salted PBKDF2 hashes verify on the server',async()=>{
 const password='test-unique-app-password',salt=webcrypto.getRandomValues(new Uint8Array(16));
 const key=await webcrypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveBits']);
 const digest=await webcrypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt,iterations:600000},key,256);
 const hash='pbkdf2-v1$'+Buffer.from(salt).toString('base64url')+'$'+Buffer.from(digest).toString('base64url');
 assert(await verifyPassword(password,hash));assert(!await verifyPassword('not-the-password',hash));
});
