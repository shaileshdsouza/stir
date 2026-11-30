// Display times are projections of an absolute deadline, never decrementing counters.
export const COUNTDOWN_LIMITS=Object.freeze({
 sourceSeconds:7*24*60*60,
 realSeconds:7*24*60*60,
 drySeconds:7*24*60*60/60,
 dryScale:60
});

const finite=value=>typeof value==='number'&&Number.isFinite(value);
const validTime=value=>finite(value)&&Math.abs(value)<=Number.MAX_SAFE_INTEGER;

export function createCountdownDeadline(sourceSeconds,{dry=false,now=Date.now()}={}){
 if(!finite(sourceSeconds)||sourceSeconds<=0||sourceSeconds>COUNTDOWN_LIMITS.sourceSeconds||!validTime(now))return null;
 // Ten milliseconds in simulation should still display one second until it really expires.
 const elapsedMs=Math.ceil(sourceSeconds*1000/(dry?COUNTDOWN_LIMITS.dryScale:1));
 const limit=(dry?COUNTDOWN_LIMITS.drySeconds:COUNTDOWN_LIMITS.realSeconds)*1000;
 const deadline=now+elapsedMs;
 return elapsedMs>0&&elapsedMs<=limit&&validTime(deadline)?deadline:null;
}

export function spokenRemaining(remainingSeconds){
 if(!Number.isSafeInteger(remainingSeconds)||remainingSeconds<0)return null;
 const hours=Math.floor(remainingSeconds/3600),minutes=Math.floor(remainingSeconds%3600/60),seconds=remainingSeconds%60;
 const units=[[hours,'hour'],[minutes,'minute'],[seconds,'second']].filter(([n])=>n>0).map(([n,label])=>n+' '+label+(n===1?'':'s'));
 if(!units.length)return 'No time remaining';
 if(units.length===1)return units[0]+' remaining';
 return units.slice(0,-1).join(', ')+' and '+units.at(-1)+' remaining';
}

/** Counts every partial second as one remaining; exact deadline is the first expired instant. */
export function countdown(deadlineMs,nowMs=Date.now()){
 if(!validTime(deadlineMs)||!validTime(nowMs))return null;
 const expired=deadlineMs<=nowMs;
 const remainingSeconds=expired?0:Math.ceil((deadlineMs-nowMs)/1000);
 const minutes=String(Math.floor(remainingSeconds/60)).padStart(2,'0');
 const seconds=String(remainingSeconds%60).padStart(2,'0');
 return {remainingSeconds,display:minutes+':'+seconds,spoken:spokenRemaining(remainingSeconds),expired};
}
