// Share document concurrency and cooldown; callers opt into independent lane pacing.
export const READING_COOLDOWN_KEY='flowReadingCooldownV1';
export function readingRetryAfter(value,now=Date.now()){
 if(typeof value!=='string'||!value.trim())return 0;
 const seconds=/^\d+(?:\.\d+)?$/.test(value.trim())?Number(value):NaN;
 const until=Number.isFinite(seconds)?now+seconds*1000:Date.parse(value);
 return Number.isFinite(until)?Math.max(now,until):0;
}
export function readingRequests(win,{interval=200,concurrency=3,timeout=15000,now=()=>Date.now(),jitter=()=>Math.random()*1000}={}){
 const request=win.fetch?.bind(win);
 let active=0,limit=Math.max(1,Math.min(3,concurrency)),gap=interval,last=-Infinity,until=0,strikes=0,failures=0,lastFailure=0,probe=false;
 const lanes=Array.from({length:limit},()=>({active:false,last:-Infinity}));
 function networkFailure(){failures=now()-lastFailure<30000?failures+1:1;lastFailure=now();if(failures>=2){probe=true;freeze(now()+Math.min(300000,5000*2**Math.min(failures-2,6)));}}
 const abort=()=>new win.DOMException('读取已取消','AbortError');
 function refresh(){try{const n=JSON.parse(win.localStorage.getItem(READING_COOLDOWN_KEY)||'null');if(Number.isFinite(n?.until))until=Math.max(until,n.until);}catch{}return until;}
 function freeze(deadline){until=Math.max(refresh(),deadline);try{win.localStorage.setItem(READING_COOLDOWN_KEY,JSON.stringify({until}));}catch{}}
 async function wait(ms,signal){if(signal?.aborted)throw abort();await new Promise((resolve,reject)=>{const stop=()=>{win.clearTimeout(timer);reject(abort());},timer=win.setTimeout(()=>{signal?.removeEventListener('abort',stop);resolve();},Math.max(1,ms));signal?.addEventListener('abort',stop,{once:true});});}
 async function read(url,{signal,minInterval=0,rateLimitGap=1000,onWait=()=>{},perLane=false,responseBody=false,requestTimeout=timeout}={}){
  let lane;
  while(true){if(signal?.aborted)throw abort();const independent=perLane&&!strikes&&!probe,available=lanes.filter(l=>!l.active).sort((a,b)=>a.last-b.last),candidate=available[0],previous=independent?(candidate?.last??last):last;
   const delay=Math.max(refresh()-now(),previous+Math.max(minInterval,gap)-now(),0),offline=win.navigator?.onLine===false;
   if(candidate&&active<(probe?1:limit)&&!delay&&!offline){lane=candidate;lane.active=true;active++;last=lane.last=now();break;}
   onWait({until,offline});await wait(offline?500:Math.min(1000,Math.max(10,delay)),signal);
  }
  const controller=new win.AbortController(),cancel=()=>controller.abort();signal?.addEventListener('abort',cancel,{once:true});const timer=win.setTimeout(cancel,Number.isFinite(requestTimeout)&&requestTimeout>0?Math.min(requestTimeout,timeout):timeout);
  try{
   const response=await request(url,{method:'GET',credentials:'same-origin',mode:'same-origin',redirect:'error',signal:controller.signal});
   if(signal?.aborted)throw abort();
   if(!response.ok){const code=response.status,e=Error('页面读取失败（'+code+'）');e.status=code;e.retryable=code===429||code>=500;
    const explicit=readingRetryAfter(response.headers?.get?.('Retry-After'),now());
    if(code===429){strikes++;limit=1;gap=Math.max(gap,Math.min(5000,Math.max(rateLimitGap,minInterval*2)*2**(strikes-1)));const fallback=[30000,60000,120000,300000][Math.min(strikes-1,3)];freeze(explicit||now()+fallback+jitter());}
    else if(code===503||explicit&&code>=500)freeze(explicit||now()+30000+jitter());
    if(code>=500&&code!==503&&!explicit)networkFailure();if(response.headers?.get?.('cf-mitigated')==='challenge'){
     e.message='请先完成原站验证';e.challenge=true;e.retryable=false;
    }
    e.retryAt=until;if(!responseBody)throw e;
   }
   let text='';if(response.body?.getReader){const reader=response.body.getReader(),decoder=new TextDecoder();let bytes=0;while(true){const {value,done}=await reader.read();if(done)break;bytes+=value.byteLength;if(bytes>2097152){await reader.cancel();throw Error('单页内容超过保护上限');}text+=decoder.decode(value,{stream:true});}text+=decoder.decode();}else text=await response.text();
   if(controller.signal.aborted)throw abort();if(new TextEncoder().encode(text).byteLength>2097152)throw Error('单页内容超过保护上限');if(response.ok){failures=0;probe=false;}return responseBody?{text,status:response.status,ok:response.ok,url:response.url||String(url),challenge:response.headers?.get?.('cf-mitigated')==='challenge',retryAt:until}:text;
  }catch(e){if(signal?.aborted)throw abort();if(e.name==='AbortError'||e instanceof TypeError){networkFailure();const retry=Error('网络暂不可用');retry.retryable=true;retry.retryAt=until;throw retry;}throw e;}
  finally{win.clearTimeout(timer);signal?.removeEventListener('abort',cancel);lane.active=false;active--;}
 }
 return {read,readResponse:(url,options={})=>read(url,{...options,responseBody:true}),wait,inspect:()=>({active,limit:probe?1:limit,gap,until:refresh(),strikes}),freeze};
}
