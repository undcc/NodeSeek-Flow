import {readAppearance} from './appearance-core.mjs';
import {BROWSING_TIME_KEY,browsingDays,browsingSegments,browsingUnion,browsingUncovered} from './browsing-time-core.mjs';
import {recentHistoryScope} from './recent-history-core.mjs';
export function browsingTimeScope(sender,id,account){
 const scope=recentHistoryScope(sender,id,account);if(!scope)return null;
 const url=new URL(sender.url);return url.searchParams.has('flow-userscript')?null:scope;
}
export const browsingTimeKey=BROWSING_TIME_KEY;
const object=value=>!!value&&typeof value==='object'&&!Array.isArray(value);
const validScope=scope=>/^https:\/\/(www\.)?nodeseek\.com\|(guest|[1-9]\d{0,15})$/.test(scope);
const validTotal=ms=>Number.isSafeInteger(ms)&&ms>=0&&ms<=90000000;
function validate(raw){
 if(raw===undefined)return {version:1,updatedAt:0,scopes:{}};
 if(!object(raw)||raw.version!==1||!Number.isSafeInteger(raw.updatedAt)||raw.updatedAt<0||!object(raw.scopes))throw Error('browsing_time_version');
 if(raw.generation!==undefined&&(typeof raw.generation!=='string'||!/^[-a-z0-9]{36}$/.test(raw.generation)))throw Error('browsing_time_generation');
 for(const [scope,value] of Object.entries(raw.scopes)){
  if(!validScope(scope)||!object(value)||!object(value.days)||!Array.isArray(value.coverage))throw Error('browsing_time_data');
  for(const [day,ms] of Object.entries(value.days))if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||!validTotal(ms))throw Error('browsing_time_data');
  for(const span of value.coverage)if(!Array.isArray(span)||span.length!==2||!span.every(Number.isSafeInteger)||span[0]<0||span[1]<=span[0])throw Error('browsing_time_data');
 }
 return raw;
}
// Only calendar totals travel between installations. Interval deduplication stays local.
function backupDays(day){
 const noon=new Date(day+'T12:00:00Z');
 if(typeof day!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(day)||!Number.isFinite(noon.getTime())||noon.toISOString().slice(0,10)!==day)throw Error('浏览时长日期无效');
 noon.setUTCDate(noon.getUTCDate()-1);
 return [day,noon.toISOString().slice(0,10)];
}
export const browsingTimeBackup={
 read(raw,time){
  const state=validate(raw),dates=browsingDays(time),scopes={};
  for(const [scope,value] of Object.entries(state.scopes)){
   const days=Object.fromEntries(Object.entries(value.days).filter(([day])=>dates.includes(day)));
   if(Object.keys(days).length)scopes[scope]=days;
  }
  return {day:dates[0],scopes};
 },
 parse(data){
  if(!object(data)||!object(data.scopes)||Object.keys(data).some(k=>!['day','scopes'].includes(k)))throw Error('浏览时长格式无效');
  const dates=backupDays(data.day);
  for(const [scope,days] of Object.entries(data.scopes)){
   if(!validScope(scope)||!object(days)||!Object.keys(days).length)throw Error('浏览时长分区无效');
   for(const [day,ms] of Object.entries(days))if(!dates.includes(day)||!validTotal(ms))throw Error('浏览时长记录无效');
  }
  return structuredClone(data);
 },
 patch(data,raw,time,uuid){
  const current=validate(raw),dates=browsingDays(time),replace=backupDays(data.day).filter(d=>dates.includes(d));
  if(!replace.length)return {};
  const scopes={};
  for(const scope of new Set([...Object.keys(current.scopes),...Object.keys(data.scopes)])){
   const days={};
   for(const day of dates){
    const ms=replace.includes(day)?data.scopes[scope]?.[day]:current.scopes[scope]?.days[day];
    if(ms!==undefined)days[day]=ms;
   }
   if(Object.keys(days).length)scopes[scope]={days,coverage:[]};
  }
  return {[BROWSING_TIME_KEY]:{version:1,updatedAt:time,generation:uuid(),scopes}};
 }
};
// Publish the empty generation with the disabled preference.
export async function browsingTimeClearPatch(storage,now=Date.now,uuid=()=>crypto.randomUUID()){
 validate((await storage.get(BROWSING_TIME_KEY))[BROWSING_TIME_KEY]);
 return {[BROWSING_TIME_KEY]:{version:1,updatedAt:now(),generation:uuid(),scopes:{}}};
}
export function browsingTimeStore(storage,{now=Date.now}={}){
 let tail=Promise.resolve();
 async function run(op,scope,message,current){
  if(!['get','put'].includes(op)||!validScope(scope))throw Error('browsing_time_message');
  if((await readAppearance(storage)).showBrowsingStats===false)return {disabled:true};
  const time=now(),raw=(await storage.get(BROWSING_TIME_KEY))[BROWSING_TIME_KEY],state=validate(raw),days=browsingDays(time);
  if(op==='put'&&(message.generation||'')!==(state.generation||''))throw Error('browsing_time_generation');
  if(state.updatedAt>time+2000)throw Error('browsing_time_clock');
  const scopes={};
  for(const [key,value] of Object.entries(state.scopes)){
   const kept=Object.fromEntries(Object.entries(value.days).filter(([day])=>days.includes(day)));
   if(Object.keys(kept).length)scopes[key]={...value,days:kept,coverage:browsingUnion(value.coverage.filter(v=>v[1]>time-120000).map(([a,b])=>[op==='put'?Math.max(a,time-120000):a,b]))};
  }
  const record=scopes[scope]||{days:{},coverage:[]};scopes[scope]=record;
  if(!Object.hasOwn(record.days,days[0]))record.days[days[0]]=0;
  if(op==='put'){
   if(!Array.isArray(message.intervals)||message.intervals.length>128)throw Error('browsing_time_intervals');
   for(const span of message.intervals){
    if(!Array.isArray(span)||span.length!==2||!span.every(Number.isSafeInteger)||span[0]<time-90000||span[1]>time+1000||span[1]<=span[0]||span[1]-span[0]>15000)throw Error('browsing_time_interval');
    const end=Math.min(time,span[1]);if(end<=span[0])continue;
    for(const [start,stop] of browsingUncovered(span[0],end,record.coverage))for(const segment of browsingSegments(start,stop))if(days.includes(segment.day))record.days[segment.day]=(record.days[segment.day]||0)+segment.ms;
    record.coverage=browsingUnion([...record.coverage,[span[0],end]]);
   }
  }
  if(!await current())throw Error('browsing_time_account');
  if(JSON.stringify(scopes)!==JSON.stringify(state.scopes))await storage.set({[BROWSING_TIME_KEY]:{...state,version:1,updatedAt:time,scopes}});
  return {today:record.days[days[0]],yesterday:record.days[days[1]]??null,day:days[0],generation:state.generation||''};
 }
 return {dispatch(op,scope,message={},current=async()=>true){const job=tail.then(()=>run(op,scope,message,current));tail=job.catch(()=>{});return job;}};
}
export function browsingTimeService(api,{now=Date.now}={}){
 const store=browsingTimeStore(api.storage.local,{now}),documents=new Map();
 return {async message(message,sender){
  const scope=browsingTimeScope(sender,api.runtime.id,message.account);if(!scope)throw Error('browsing_time_sender');
  const key=sender.tab.id+'|'+(sender.documentId||''),time=now();
  for(const [id,value] of documents)if(time-value.at>90000)documents.delete(id);
  const current=async()=>{
   const options={frameId:0};if(sender.documentId)options.documentId=sender.documentId;
   let reply;
   try{reply=await api.tabs.sendMessage(sender.tab.id,{type:'browsing-time:confirm',account:message.account},options);}
   catch{const previous=documents.get(key);return !!(message.final===true&&sender.documentId&&previous?.scope===scope&&now()-previous.at<=60000);}
   if(reply?.confirmed!==true){documents.delete(key);return false;}
   documents.delete(key);documents.set(key,{scope,at:now()});if(documents.size>256)documents.delete(documents.keys().next().value);return true;
  };
  return store.dispatch(message.type.split(':')[1],scope,message,current);
 }};
}
