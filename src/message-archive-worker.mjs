import {messageArchiveStore} from './message-archive-store.mjs';
import {messageArchiveDB} from './message-archive-db.mjs';
import {pmBackupParse,pmCanonical,pmSameContent,pmDigest} from './message-archive-core.mjs';
export const createMessageArchiveStore=messageArchiveStore;
export const createMessageArchiveDB=messageArchiveDB;
export const messageArchiveBackupParse=pmBackupParse;

async function privateImpact(before,after){
 const key=f=>f.site+'|'+f.account;
 const replacements=new Map(after.map(f=>[key(f),f])),accounts=[];
 let messages=0,changed=0;
 for(const local of before){
  const incoming=replacements.get(key(local));
  const peers=new Map((incoming?.conversations||[]).map(c=>[String(c.peerUid),c]));
  const loss={site:local.site,account:String(local.account),removed:!incoming,conversations:0,messages:0,changed:0,history:0};
  const countMissing=(old,next)=>{
   if(!old?.length)return 0;
   const saved=new Set((next||[]).map(pmCanonical));
   return old.filter(item=>!saved.has(pmCanonical(item))).length;
  };
  const seen=new Set((incoming?.seenNative||[]).map(String));
  loss.seen=[...new Set((local.seenNative||[]).map(String))].filter(uid=>!seen.has(uid)).length;
  loss.tasks=countMissing(local.tasks,incoming?.tasks);
  for(const c of local.conversations){
   const peer=peers.get(String(c.peerUid));
   if(!peer)loss.conversations++;
   for(const [id,versions] of Object.entries(c.versions||{}))loss.history+=countMissing(versions,peer?.versions?.[id]);
   loss.history+=countMissing(c.conflicts,peer?.conflicts);
   const rows=new Map((peer?.response.msgArray||[]).map(m=>[String(m.id),m]));
   for(const m of c.response.msgArray){
    const next=rows.get(String(m.id));
    if(!next)loss.messages++;
    else if(!pmSameContent(next,m)||m.viewed&&!next.viewed)loss.changed++;
   }
  }
  if(loss.conversations||loss.messages||loss.changed||loss.history||loss.tasks||loss.seen)accounts.push(loss);
  messages+=loss.messages;changed+=loss.changed;
 }
 if(!accounts.length)return null;
 const stable=files=>files.map(({exportedAt,...f})=>f).sort((a,b)=>key(a).localeCompare(key(b)));
 const {digest:token}=await pmDigest(JSON.stringify([stable(before),stable(after)]));
 return {accounts,messages,changed,token};
}
export const messageArchiveBackupImpact=privateImpact;
