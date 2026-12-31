// Quarter-note beat units. Rests consume the same duration as notes.
// Calculate from the original tempo and accumulated rhythmic values, never
// from rounded per-beat timestamps. Saved cursor geometry is independent.
export const RHYTHM_VALUES=[
 [4,'Whole (4 beats)'],[3,'Dotted half (3)'],[2,'Half (2)'],[1.5,'Dotted quarter (1½)'],[1,'Quarter (1)'],[.75,'Dotted eighth (¾)'],[2/3,'Quarter triplet (⅔)'],[.5,'Eighth (½)'],[1/3,'Eighth triplet (⅓)'],[.375,'Dotted 16th (⅜)'],[.25,'16th (¼)'],[1/6,'16th triplet (⅙)'],[.125,'32nd (⅛)']
];
export function calculateRhythmTimes(points,{bpm,start,duration,defaultBeats=1}){
 const invalid=error=>({ok:false,error});
 if(!points.length)return invalid('Place at least one cursor point first.');
 if(!Number.isFinite(bpm)||bpm<20||bpm>400)return invalid('Tempo must be 20–400 BPM.');
 if(!Number.isFinite(start)||start<0||start>duration)return invalid('First beat must be within the audio duration.');
 if(!Number.isFinite(defaultBeats)||defaultBeats<=0||defaultBeats>64)return invalid('Choose a positive default duration.');
 let tempo=bpm,clock=start,beats=0,last=-Infinity;const mapped=[];
 for(let i=0;i<points.length;i++){
  const point=points[i],length=point.rhythmBeats??defaultBeats;
  if(!Number.isFinite(length)||length<1/64||length>64)return invalid('Invalid duration at point #'+(i+1)+'.');
  if(point.rhythmTempo!=null){
   tempo=point.rhythmTempo;
   if(!Number.isFinite(tempo)||tempo<20||tempo>400)return invalid('Invalid tempo at point #'+(i+1)+'.');
  }
  const time=Number(clock.toFixed(6));
  if(time>duration+1e-7||time<=last)return invalid('Point #'+(i+1)+' falls outside the audio or overlaps another point. Check the tempo, rests and first beat.');
  mapped.push({...point,time:Math.min(time,duration)});last=time;clock+=60/tempo*length;beats+=length;
 }
 return {ok:true,points:mapped,end:clock,beats};
}
