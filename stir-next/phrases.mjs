import {create,step,line} from './plan.mjs';
export const lines=['Check ingredients and say “start cooking”.','Everything is ready.','Using fresh coriander instead of parsley.','No timers running.','Onion timer started. 5 minutes remaining','Onion timer reset to 2 minutes.','Onion timer cleared.','Onion timer ended. Check the food.'];
for(const n of [2,1,3,4,5,6,7,8]){
 const s=create();s.n=n;
 lines.push('Serves '+n+'. '+line(s,6)+' and '+line(s,5)+'.');
 for(let i=0;i<8;i++)lines.push(line(s,i));
 for(const swap of [false,true]){
  s.swap=swap;
  for(let i=0;i<5;i++){s.index=i;lines.push(step(s).text,step(s).tip)}
 }
}
// Append to preserve every previously cached phrase ID.
lines.push('How about Shakshuka? Say “yes” to try it, or “two” for Guacamole.','Say “one” for Shakshuka or “two” for Guacamole.','Onion timer started. 3 minutes remaining');
