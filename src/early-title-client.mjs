// Requests for a single title may be shared across readable detail tabs.
import {hotResponse,hotRankingSender} from './hot-ranking-client.mjs';

export function earlyTitleRecord(value,id){
  if(value?.postId!==id || typeof value.earlyTitle!=='string' || !value.earlyTitle.trim() ||
     value.earlyTitle.length>2000 || !Number.isSafeInteger(value.firstObservedAtMs) ||
     value.firstObservedAtMs<=0 || value.firstObservedAtMs>8640000000000000)return null;
  return {postId:id,earlyTitle:value.earlyTitle,firstObservedAtMs:value.firstObservedAtMs};
}

export function earlyTitleSender(sender,runtimeId,id){
  return hotRankingSender(sender,runtimeId)&&earlyTitlePost(sender.url,id);
}
function earlyTitlePost(href,id){
  if(typeof id!=='string'||!/^[1-9]\d{0,15}$/.test(id)||!Number.isSafeInteger(Number(id)))return false;
  try{
    const u=new URL(href);
    return !u.username&&!u.password&&['https://nodeseek.com','https://www.nodeseek.com'].includes(u.origin)
      &&u.pathname.match(/^\/post-([1-9]\d*)-[1-9]\d*\/?$/)?.[1]===id;
  }catch{return false;}
}
export async function earlyTitleAllowed(sender,runtimeId,id,send){
  if(sender?.id!==runtimeId||!Number.isInteger(sender.tab?.id)||sender.tab.id<0||sender.tab.incognito)return false;
  if(sender.frameId===0)return earlyTitleSender(sender,runtimeId,id);
  if(!Number.isInteger(sender.frameId)||sender.frameId<1)return false;
  const blank=sender.url==='about:blank';
  if(blank?!sender.documentId||!sender.origin:!earlyTitlePost(sender.url,id))return false;
  // Verify both the sending document and the open dialog before reads and cache writes.
  const target={frameId:sender.frameId};
  if(sender.documentId)target.documentId=sender.documentId;
  const child=await send(sender.tab.id,{type:'early-title:describe-preview',id},target);
  if(!earlyTitlePost(child?.href,id)||new URL(child.href).origin!==(blank?sender.origin:new URL(sender.url).origin))return false;
  const owner=await send(sender.tab.id,{type:'early-title:confirm-preview',href:child.href},{frameId:0});
  return owner?.confirmed===true;
}

export function earlyTitleClient(storage,fetcher=globalThis.fetch){
  const inflight=new Map();
  const key=id=>'flowEarlyTitleV1:'+id;
  async function lookup(id){
    const name=key(id);
    const local=await storage.get(name).catch(()=>null);
    const cached=earlyTitleRecord(local?.[name],id);
    if(cached)return {record:cached,cached:true};
    const response=await fetcher('https://api.222556.xyz/v1/posts/'+id+'/early-title',{
      method:'GET',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',
      signal:AbortSignal.timeout(8000),headers:{Accept:'application/json'}
    });
    if(response.status!==200)return null;
    const record=earlyTitleRecord(await hotResponse(response,12288),id);
    return record ? {record,cached:false} : null;
  }
  return {
    get(id){
      if(!inflight.has(id))inflight.set(id,lookup(id).catch(()=>null).finally(()=>inflight.delete(id)));
      return inflight.get(id);
    },
    async remember(id,value){
      const record=earlyTitleRecord(value,id);
      if(record)await storage.set({[key(id)]:record});
    }
  };
}
