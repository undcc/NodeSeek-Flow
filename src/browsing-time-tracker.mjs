import {BROWSING_IDLE_MS,BROWSING_MAX_GAP_MS} from './browsing-time-core.mjs';
export function browsingTimeTracker({wall=Date.now,mono=()=>performance.now(),idle=BROWSING_IDLE_MS,maxGap=BROWSING_MAX_GAP_MS}={}){
 let last=null,activity=-Infinity,intervals=[];
 function sample(eligible){
  const current={wall:wall(),mono:mono(),eligible};
  if(last?.eligible&&eligible){
   const elapsed=current.mono-last.mono,clock=current.wall-last.wall;
   if(elapsed>0&&elapsed<=maxGap&&clock>0&&Math.abs(clock-elapsed)<=2000){
    const duration=Math.floor(Math.min(elapsed,Math.max(0,activity+idle-last.mono)));
    if(duration>0)intervals.push([Math.round(last.wall),Math.round(last.wall)+duration]);
   }
  }
  last=current;return eligible&&current.mono-activity<idle;
 }
 return {
  sample,
  activity(eligible){sample(eligible);activity=mono();return sample(eligible);},
  stop(){sample(true);last=null;},
  take(){const value=intervals;intervals=[];return value;},
  reset(){last=null;activity=-Infinity;intervals=[];}
 };
}
