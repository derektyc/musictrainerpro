import {hashPassword} from './auth-core.mjs';
import {createInterface} from 'node:readline/promises';
import {stdin,stdout} from 'node:process';
process.stderr.write('Enter a unique app password via hidden terminal prompt. Do not reuse your Google password.\n');
if(!stdin.isTTY){throw Error('Run interactively in a private terminal.')}
const rl=createInterface({input:stdin,output:stdout,terminal:true});
const orig=rl._writeToOutput.bind(rl);let hide=false;
rl._writeToOutput=s=>{if(!hide)orig(s)};
try{stdout.write('App password: ');hide=true;const p=await rl.question('');hide=false;stdout.write('\n');const digest=await hashPassword(p);stdout.write(digest+'\n')}finally{ rl.close();}
