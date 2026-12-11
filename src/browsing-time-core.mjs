export const BROWSING_TIME_KEY='flowBrowsingTimeV1';
export const BROWSING_IDLE_MS=180000;
export const BROWSING_SAMPLE_MS=5000;
export const BROWSING_FLUSH_MS=30000;
export const BROWSING_MAX_GAP_MS=15000;
export function browsingDay(time){const d=new Date(time);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
export function browsingDays(time){const d=new Date(time);d.setDate(d.getDate()-1);return [browsingDay(time),browsingDay(d.getTime())];}
export function browsingSegments(start,end){
 const result=[];let cursor=start;
 while(cursor<end){const d=new Date(cursor),next=new Date(d.getFullYear(),d.getMonth(),d.getDate()+1).getTime(),stop=Math.min(end,next);if(stop<=cursor)break;result.push({day:browsingDay(cursor),ms:stop-cursor});cursor=stop;}
 return result;
}
export function browsingUnion(intervals){
 const result=[];
 for(const [start,end] of intervals.map(v=>[...v]).sort((a,b)=>a[0]-b[0]||a[1]-b[1])){const tail=result.at(-1);if(tail&&start<=tail[1])tail[1]=Math.max(tail[1],end);else result.push([start,end]);}
 return result;
}
export function browsingUncovered(start,end,coverage){
 const result=[];let cursor=start;
 for(const [a,b] of coverage){if(b<=cursor)continue;if(a>=end)break;if(a>cursor)result.push([cursor,Math.min(a,end)]);cursor=Math.max(cursor,b);if(cursor>=end)break;}
 if(cursor<end)result.push([cursor,end]);return result;
}
export function browsingRing(milliseconds){
 const minutes=Math.max(0,Number(milliseconds)||0)/60000,complete=minutes>360,lap=Math.min(2,Math.max(0,Math.ceil(minutes/120)-1));
 return {tone:complete?'complete':String(lap),ratio:complete?1:minutes?(minutes-lap*120)/120:0};
}
export function browsingDuration(milliseconds){
 if(milliseconds===null||milliseconds===undefined)return '未统计';
 if(milliseconds>0&&milliseconds<60000)return '不到 1 分钟';
 const minutes=Math.floor(Math.max(0,milliseconds)/60000);
 return minutes<60?minutes+' 分钟':Math.floor(minutes/60)+' 小时'+(minutes%60?' '+minutes%60+' 分钟':'');
}
