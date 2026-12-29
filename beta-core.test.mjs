import assert from 'node:assert/strict';
import {buildCatalogue,normaliseTitle,normaliseMarkers,selectMarkers,defaultLoop,setLoopA,setLoopB,validId,cacheKey,driveQuote} from './beta-core.mjs';
const files=[{id:'audio_123',name:'Song backing.mp3',mimeType:'audio/mpeg'},{id:'score_123',name:'Song.pdf',mimeType:'application/pdf'},{id:'unused_1',name:'Other.wav',mimeType:'audio/wav'},{id:'unknown',name:'other.txt',mimeType:'text/plain'}];
const manifest={format:'DT Music Trainer Cloud Workspace',folders:[{id:1,name:'Guitar'}],files:[{id:10,driveFileId:'audio_123',name:'Lesson.mp3',instrument:'Guitar',folderId:1,linkedPdfId:11,pdfCheckpoints:[{time:3,page:1,progress:.4},{time:10,page:2,progress:.1}]},{id:11,driveFileId:'score_123',name:'Lesson.pdf',folderId:1}]};
const c=buildCatalogue(files,manifest);assert.equal(c.audio.length,2);assert.equal(c.pdfs.length,1);assert.equal(c.audio.find(x=>x.id==='audio_123').linkedPdf,'score_123');assert.equal(c.audio.find(x=>x.id==='audio_123').legacy.markers[1].page,2);assert.equal(c.audio.find(x=>x.id==='audio_123').folder,'Guitar');assert.equal(c.byId.has('unknown'),false);
const fallback=buildCatalogue([{id:'track_abc',name:'Song (backing track).mp3',mimeType:'audio/mpeg'},{id:'pdf_abc',name:'Song.pdf',mimeType:'application/pdf'}]);assert.equal(fallback.audio[0].linkedPdf,'pdf_abc');assert.equal(fallback.audio[0].suggested,true);
const ambiguous=buildCatalogue([{id:'track_abc',name:'Song.mp3'},{id:'pdf_abc',name:'Song.pdf'},{id:'pdf_xyz',name:'Song.pdf'}]);assert.equal(ambiguous.audio[0].linkedPdf,undefined);
assert.equal(normaliseTitle('01 - Song (backing track).mp3'),'song');
assert.deepEqual(normaliseMarkers([{time:4,page:2,progress:2},{time:-3,page:0,progress:-1}],20,3),[{time:0,page:1,progress:0},{time:4,page:2,progress:1}]);
let m=selectMarkers({markers:[{time:0,page:1,progress:.1},{time:10,page:2,progress:.5}],time:5,duration:20,pageCount:2});assert.equal(m.page,1);assert.equal(m.ratio,.5);m=selectMarkers({markers:[{time:0,page:1,progress:.1},{time:10,page:2,progress:.5}],time:10,duration:20,pageCount:2});assert.equal(m.page,2);
m=selectMarkers({markers:[],time:15,duration:30,startPage:2,endPage:4,startTime:0,endTime:30,pageCount:6});assert.equal(m.page,3);assert.equal(m.progress,.5);
assert.deepEqual(defaultLoop(29,30),{a:20,b:30});assert.equal(setLoopA(10,5),4.75);assert.equal(setLoopB(0,5,10),5.25);
assert.equal(validId('../bad'),false);assert.notEqual(cacheKey('a',{id:'file',modifiedTime:'t1'}),cacheKey('b',{id:'file',modifiedTime:'t1'}));assert.notEqual(cacheKey('a',{id:'file',modifiedTime:'t1'}),cacheKey('a',{id:'file',modifiedTime:'t2'}));assert.equal(driveQuote("a'b"),"a\\'b");console.log('All catalogue, checkpoint, loop and cache-key unit tests passed.');

// Jump mode uses the current marker's coordinates (never the interpolated ratio).
const jumpMarkers=[{time:0,page:1,progress:0},{time:5,page:1,progress:.6},{time:10,page:2,progress:1}];
const jumpAt=t=>{const {page,progress}=selectMarkers({markers:jumpMarkers,time:t,duration:15,pageCount:2});return {page,progress}};
assert.deepEqual(jumpAt(4.999),{page:1,progress:0});
assert.deepEqual(jumpAt(5),{page:1,progress:.6});
assert.deepEqual(jumpAt(9.999),{page:1,progress:.6});
assert.deepEqual(jumpAt(10),{page:2,progress:1});
assert.deepEqual(jumpAt(2),{page:1,progress:0});
console.log('Centred jump checkpoint boundary tests passed.');
