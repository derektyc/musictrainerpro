import test from 'node:test';
import assert from 'node:assert/strict';
import {createAuthClient} from './auth-client.mjs';
test('configured client keeps token in memory, validates HTTP, logout clears it',async()=>{
 assert.equal(createAuthClient('').configured,false);
 const calls=[];let status=200;
 const c=createAuthClient('https://test.example',async(url,opt)=>{calls.push([url,opt]);return new Response(JSON.stringify(status===200?{token:'secret-test',email:'e',role:'student'}:{error:'Sign in again'}),{status,headers:{'Content-Type':'application/json'}})});
 await c.signIn('e','test-only-secret');assert.equal(calls[0][1].headers.Authorization,undefined);
 await c.catalogue();assert.equal(calls[1][1].headers.Authorization,'Bearer secret-test');
 status=401;await assert.rejects(c.catalogue());assert.equal(c.session,null);
});
