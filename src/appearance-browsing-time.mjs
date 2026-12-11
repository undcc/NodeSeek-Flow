import {BROWSING_SAMPLE_MS,BROWSING_FLUSH_MS,browsingDays,browsingSegments} from './browsing-time-core.mjs';
import {browsingTimeTracker} from './browsing-time-tracker.mjs';
import {browsingTimeView} from './browsing-time-view.mjs';
export function appearanceBrowsingTime(doc,{accountOf,send=message=>chrome.runtime.sendMessage(message),topLevel=doc.defaultView===doc.defaultView?.top,privateMode=()=>!!doc.defaultView.chrome?.extension?.inIncognitoContext,now=Date.now,mono=()=>doc.defaultView.performance.now(),viewOf=browsingTimeView}={}){
 const win=doc.defaultView,tracker=browsingTimeTracker({wall:now,mono});
 let enabled=false,account=null,generation=0,view=null,data=null,error=false,pending=[],inflight=[],request=null,timer=null,lastFlush=0,active=false,previewDoc=null,lastActivity=-Infinity;
 const events=['pointerdown','pointermove','keydown','wheel','touchstart'];
 const eligible=()=>enabled&&!!account&&!doc.prerendering&&doc.visibilityState==='visible'&&doc.hasFocus()&&accountOf(doc)===account&&doc.documentElement.hasAttribute('data-flow-style');
 const live=(token,owner)=>enabled&&token === generation&&owner===account&&accountOf(doc)===owner;
 function collect(){pending.push(...tracker.take());pending=pending.filter(v=>v[0]>=now()-85000).slice(-128);}
 function paint(){
  if(!view)return;let display=data;
  if(data){const [day,yesterday]=browsingDays(now());display={...data,today:data.day===day?data.today:0,yesterday:data.day===day?data.yesterday:data.day===yesterday?data.today:null};for(const span of [...inflight,...pending])for(const part of browsingSegments(...span))if(part.day===day)display.today+=part.ms;}
  view.update(display,error?'读取失败':!data?'读取中':active?'统计中':'已暂停');
 }
 async function flush(refresh=true){
  if(request||!enabled||!account)return;collect();if(!refresh&&data&&!pending.length&&!error)return;
  const token=generation,owner=account,epoch=data?.generation||'',batch=data?pending:[];if(data)pending=[];inflight=batch;lastFlush=now();
  const job=Promise.resolve().then(async()=>{try{
   if(!live(token,owner))return;
   const response=await send({type:'browsing-time:'+(batch.length?'put':'get'),account:owner,intervals:batch,generation:epoch});
   if(!live(token,owner))return;
   if(!response?.ok)throw Error(response?.error||'browsing_time_read');
   if(response.data?.disabled){reset();return;}
   data=response.data;error=false;
  }catch(failure){if(live(token,owner)){if(failure.message==='browsing_time_generation'){data=null;error=false;pending=[];tracker.reset();active=tracker.activity(eligible());lastFlush=0;}else{error=true;pending=[...batch,...pending].filter(v=>v[0]>=now()-85000).slice(-128);}}}
  finally{if(live(token,owner)){inflight=[];request=null;paint();}}});
  request=job;await job;
 }
 function pulse(){
  if(!enabled)return;
  if(doc.visibilityState==='hidden'){if(now()-lastFlush>=BROWSING_FLUSH_MS)void flush(false);return;}
  if(accountOf(doc)!==account){sync(true);return;}
  active=tracker.sample(eligible());collect();paint();if(now()-lastFlush>=BROWSING_FLUSH_MS)void flush(false);
 }
 function activity(event){if(!event.isTrusted||mono()-lastActivity<1000||!eligible())return;lastActivity=mono();active=tracker.activity(true);collect();paint();}
 function blur(){if(!enabled||previewDoc&&doc.visibilityState==='visible'&&doc.hasFocus())return;tracker.stop();collect();active=false;paint();void flush(false);}
 function focus(){if(!enabled)return;if(accountOf(doc)!==account){sync(true);return;}active=tracker.activity(eligible());collect();paint();void flush();}
 function visibility(){if(doc.visibilityState==='hidden')blur();else focus();}
 function previewChanged(next){
  if(previewDoc===next)return;for(const type of events)previewDoc?.removeEventListener(type,activity,true);
  previewDoc?.defaultView?.removeEventListener('blur',blur);previewDoc?.defaultView?.removeEventListener('focus',focus);previewDoc=null;
  if(enabled&&next&&next!==doc&&next.location?.origin===doc.location.origin){previewDoc=next;for(const type of events)next.addEventListener(type,activity,{capture:true,passive:true});next.defaultView?.addEventListener('blur',blur);next.defaultView?.addEventListener('focus',focus);}
 }
 function reset(){
  generation++;enabled=false;account=null;win.clearInterval(timer);timer=null;tracker.reset();pending=[];inflight=[];request=null;data=null;error=false;active=false;lastActivity=-Infinity;view?.destroy();view=null;
  for(const type of events)doc.removeEventListener(type,activity,true);previewChanged(null);win.removeEventListener('blur',blur);win.removeEventListener('focus',focus);doc.removeEventListener('visibilitychange',visibility);
 }
 function sync(on=true){
  if(!on||!topLevel||privateMode()||new URL(doc.location.href).searchParams.has('flow-userscript')){reset();return;}
  const owner=accountOf(doc);if(owner!==account){reset();account=owner;}
  if(!owner)return;
  if(!enabled){enabled=true;view=viewOf(doc);active=tracker.activity(eligible());for(const type of events)doc.addEventListener(type,activity,{capture:true,passive:true});win.addEventListener('blur',blur);win.addEventListener('focus',focus);doc.addEventListener('visibilitychange',visibility);timer=win.setInterval(pulse,BROWSING_SAMPLE_MS);void flush();}
  const menu=doc.querySelector('#nsk-right-panel-container>.user-card:not(.hover-user-card) .user-head .menu'),link=menu?.querySelector('.Username[href]');
  let matches=false;try{matches=link&&new URL(link.href).origin===doc.location.origin&&new URL(link.href).pathname.replace(/\/$/,'')==='/space/'+owner;}catch{}
  view.mount(matches?menu:null);paint();
 }
 return {sync,reset,previewChanged,flush,confirm:owner=>enabled&&account===owner&&accountOf(doc)===owner,pagehide(){
  if(enabled&&account&&accountOf(doc)===account){tracker.stop();collect();const intervals=[...inflight,...pending];if(intervals.length)void send({type:'browsing-time:put',account,intervals,final:true,generation:data?.generation||''}).catch(()=>{});}
  reset();
 }};
}
