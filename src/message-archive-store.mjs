import {pmId,pmScope,pmClone,pmCanonical,pmTime,pmMerge,pmSameContent,pmArchiveFile,pmValidateFile,pmBackupParse,pmJSON,pmDigest,pmVerify} from './message-archive-core.mjs';

import {BACKUP_SET_LIMIT,storageFailure} from './backup-limits.mjs';

function sameValue(a,b){
 if(a===b)return true;
 if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
 const keys=Object.keys(a);
 return keys.length===Object.keys(b).length&&keys.every(k=>Object.hasOwn(b,k)&&sameValue(a[k],b[k]));
}
function newerTask(old,next){
 if(next.startUid!==old.startUid||next.endUid!==old.endUid)return false;
 for(const key of ['lastCheckedUid','revision','attempts']){
  const a=Number(old[key]||0),b=Number(next[key]||0);
  if(a!==b)return b>a;
 }
 const terminal=t=>['ended','completed'].includes(t.status);
 if(terminal(old)!==terminal(next))return terminal(next);
 return (pmTime(next.updatedAt)||0)>(pmTime(old.updatedAt)||0);
}
export function messageArchiveStore(db,{now=()=>new Date().toISOString(),uuid=()=>crypto.randomUUID(),producer='flow',locks=globalThis.navigator?.locks}={}){
 let tail=Promise.resolve();
 const serial=fn=>{const next=tail.then(()=>locks?locks.request('flow-private-message-store-v1',fn):fn());tail=next.catch(()=>{});return next.catch(error=>{throw storageFailure(error);});};
 const metaKey=scope=>'account:'+scope,bodyKey=(scope,peer)=>'conversation:'+scope+':'+peer;
 const many=keys=>db.getMany?db.getMany(keys):Promise.all(keys.map(key=>db.get(key)));
 const compact=producer==='recovery'&&db.checkpoint&&db.saveCheckpoint;
 function directory(raw){
  if(raw?.version!==1||!Array.isArray(raw.entries)||!Array.isArray(raw.tasks)||!Array.isArray(raw.seenNative))throw Error('私信目录格式不受支持');
  return raw;
 }
 // Restore can reuse a revision. Body versions are regenerated on replacement.
 async function catalogToken(m){
  if(m.entries.some(row=>!row.bodyVersion))return null;
  return (await pmDigest(JSON.stringify([m.tasks.length,m.entries.map(row=>[row.uid,row.bodyVersion])]))).digest;
 }
 async function meta(scope){
  const raw=await db.get(metaKey(scope)),cursor=compact?await db.checkpoint(scope):null;
  if(raw===undefined){
   if(cursor||(db.keys&&(await db.keys('conversation:'+scope+':')).length))throw Error('私信目录缺失，请保留数据');
   return {version:1,revision:0,entries:[],seenNative:[],tasks:[]};
  }
  const m=directory(raw);
  if(cursor!==null&&cursor!==undefined&&(!Number.isSafeInteger(cursor.revision)||cursor.scope!==scope||!cursor.task))throw Error('任务断点无效，请保留存储');
  if(cursor&&cursor.revision>m.revision){
   const index=m.tasks.findIndex(t=>t.id===m.activeTaskId);
   if(index<0||cursor.scope!==scope||cursor.task?.id!==m.activeTaskId||cursor.task.lastCheckedUid<m.tasks[index].lastCheckedUid)throw Error('断点与私信目录不一致，请保留数据');
   m.tasks[index]=cursor.task;m.revision=cursor.revision;
  }
  return m;
 }
 function consistent(c,row){
  if(!c||!row||pmId(c.peerUid)!==pmId(row.uid)||c.response?.msgArray?.length!==row.messageCount)throw Error('私信正文缺失或与目录不一致，请保留数据');
  return c;
 }
 async function file(scope,previous=false){
  const [site,account]=scope.split('|');pmScope(site,account);
  const headOnly=previous==='head'&&compact;
  if(previous&&!headOnly&&!db.previous)throw Error('没有可读取的上一份清单');
  const m=headOnly?directory(await db.get(metaKey(scope))):previous?directory((await db.previous([metaKey(scope)]))[0]):await meta(scope);
  const keys=m.entries.map(row=>bodyKey(scope,row.uid));
  const rows=await (previous&&!headOnly?db.previous(keys):many(keys));
  const conversations=m.entries.map((row,i)=>consistent(rows[i],row));
  return pmArchiveFile({site,account,conversations,tasks:m.tasks,seenNative:m.seenNative,producer,exportedAt:now()});
 }
 const encoder=new TextEncoder(),size=value=>encoder.encode(JSON.stringify(value)).length;
 const legacySizes=new Map();
 // Adopt measured legacy sizes only on an actual directory write.
 function retainSizes(scope,m){
  const memo=legacySizes.get(scope);
  if(memo?.revision!==m.revision||!memo?.values.size)return;
  for(const row of m.entries)if(row.bytes==null&&memo.values.has(row.uid))row.bytes=memo.values.get(row.uid);
 }
 function entry(c){const messages=c.response.msgArray,last=messages.at(-1);return {uid:pmId(c.peerUid),bytes:size(c),bodyVersion:crypto.randomUUID(),name:c.response.talkTo.member_name,avatar:'',lastMessage:pmTime(last?.created_at)||0,messageCount:messages.length,opened:c.opened,recovered:c.recovered,...(c.pendingRecovery?{pendingRecovery:true}:{}),firstSeen:c.firstSeen,excerpt:last?.content||'',coverage:c.coverage};}
 function classify(c,eligible){
  delete c.pendingRecovery;c.recovered=eligible&&!c.opened;c.opened=!c.recovered;
 }
 function mergedCoverage(previous,incoming){
  // An archive is the union of many reads. Only an observed window has a response count.
  const local=previous?.coverage,source=incoming.coverage;
  const count=[local?.lastResponseCount,source?.lastResponseCount].find(n=>Number.isSafeInteger(n)&&n>=0);
  return {...source,...local,history:'unknown',observedLimit:100,lastResponseCount:count??null,
   mayBeTruncated:!!(local?.mayBeTruncated||source?.mayBeTruncated||count>=100)};
 }
 async function merge(scope,incoming,{live=false,supplement=false,nativeUids=[],nativeKnown=nativeUids.length>0,knownUids=[],trustedRestore=false,task=null,review=false,revision,offset=0,syncWrite=null,collect}={}){
  const account=scope.split('|')[1];pmValidateFile(incoming,scope);
  const original=await meta(scope),m=pmClone(original),seen=new Set([...m.seenNative,...incoming.seenNative,...nativeUids].map(pmId));
  if(revision!==undefined&&revision!==m.revision)throw Error('本地记录已变化，请重新选择文件核对');
  const known=new Set(knownUids.map(pmId)),indices=new Map(m.entries.map((e,i)=>[e.uid,i])),writes=[];
  const result={added:0,duplicates:0,changed:0,conflicts:0,recovered:0,statusUpdates:0};
  const details=[];let addedPeers=0;
  const keys=incoming.conversations.map(c=>bodyKey(scope,pmId(c.peerUid)));
  let bodies;
  for(const [position,c] of incoming.conversations.entries()){
   if(position%128===0)bodies=await many(keys.slice(position,position+128));
   const peer=pmId(c.peerUid),previous=bodies[position%128],index=indices.get(peer);
   if(index!==undefined)consistent(previous,m.entries[index]);
   else if(previous)throw Error('本地私信目录不完整，请保留数据');
   const settle=previous?.pendingRecovery&&nativeKnown&&!live;
   const freshWindow=live&&!supplement&&previous?.coverage?.lastResponseCount!==c.response.msgArray.length;
   if(previous&&!settle&&!freshWindow&&sameValue(live?previous.response:previous,live?c.response:c)){
    result.duplicates+=c.response.msgArray.length;
    continue;
   }
   const eligible=(!previous||settle)&&!known.has(peer)&&!seen.has(peer);
   let response=c.response;
   if(live&&supplement&&previous){
    const saved=new Set(previous.response.msgArray.map(row=>pmId(row.id)));
    response={...previous.response,msgArray:c.response.msgArray.filter(row=>!saved.has(pmId(row.id)))};
    result.duplicates+=c.response.msgArray.length-response.msgArray.length;
   }
   const merged=pmMerge(previous,response,account,{live,recovered:eligible&&nativeKnown,now:now()}),next=merged.conversation;
   if(settle)classify(next,eligible);
   for(const key of ['added','duplicates','changed','conflicts','statusUpdates'])result[key]+=merged[key];
   if(!previous&&trustedRestore&&incoming.producer==='flow'){
    next.opened=c.opened;next.recovered=eligible&&c.recovered;next.firstSeen=c.firstSeen;next.updatedAt=c.updatedAt;
   }
   if(!previous&&!live&&eligible&&(incoming.producer==='recovery'||c.pendingRecovery)){
    if(!nativeKnown){next.opened=false;next.recovered=false;next.pendingRecovery=true;}
    else if(c.pendingRecovery)classify(next,true);
   }
   if(!next.response.msgArray.length&&!previous)continue;
   if((!previous||settle)&&next.recovered&&!next.opened)result.recovered++;
   if(!previous){
    if(!known.has(peer))addedPeers++;
   }
   if(review){
    if(merged.conflicts){
     const old=new Map(previous.response.msgArray.map(x=>[pmId(x.id),x]));
     let at=result.conflicts-merged.conflicts;
     for(const msg of c.response.msgArray){
      const id=pmId(msg.id),prior=old.get(id);
      if(prior&&!pmSameContent(prior,msg)&&at++>=offset){
       const detail={peerUid:peer,id,local:prior,incoming:msg};
       if(details.length<20)details.push(detail);
       collect?.(detail);
      }
     }
    }
    continue;
   }
   for(const [id,versions]of Object.entries(c.versions||{})){const target=next.versions[id]??=[];for(const v of versions)if(!target.some(t=>pmCanonical(t)===pmCanonical(v)))target.push(pmClone(v));}
   for(const conflict of c.conflicts||[])if(!next.conflicts.some(x=>pmCanonical(x)===pmCanonical(conflict)))next.conflicts.push(pmClone(conflict));
   for(const v of c.responseVersions||[]){next.responseVersions??=[];if(!next.responseVersions.some(x=>pmCanonical(x)===pmCanonical(v)))next.responseVersions.push(pmClone(v));}
   if(!live||supplement&&previous)next.coverage=mergedCoverage(previous,c);
   if(previous&&sameValue(previous,next))continue;
   if(index===undefined)m.entries.push(entry(next));else m.entries[index]=entry(next);
   writes.push({key:keys[position],data:next});
  }
  if(review)return {...result,sessions:nativeKnown?result.recovered:addedPeers,details,revision:m.revision,conversations:keys.length};
  m.seenNative=[...seen];
  for(const t of incoming.tasks){
   if(!t||typeof t.id!=='string')continue;
   const index=m.tasks.findIndex(old=>old.id===t.id);
   if(index<0)m.tasks.push(pmClone(t));
   else if(newerTask(m.tasks[index],t))m.tasks[index]=pmClone(t);
  }
  if(task)updateTask(m,task);
  if(!writes.length&&sameValue(original,m)){
   if(syncWrite)await db.atomic([syncWrite]);
   return {...result,revision:m.revision,unchanged:true,entries:m.entries};
  }
  if(syncWrite)writes.push(syncWrite);
  retainSizes(scope,m);m.revision++;writes.push({key:metaKey(scope),data:m});await db.atomic(writes);
  return {...result,revision:m.revision,entries:m.entries};
 }
 const syncKey=scope=>'sync:'+scope;
 async function syncState(scope){
  const state=await db.get(syncKey(scope));
  if(state===undefined)return {version:1,reads:{},pending:{}};
  if(state?.version!==1||!state.reads||!state.pending)throw Error('私信同步记录无效');
  return pmClone(state);
 }
 const outgoing=(rows,account)=>rows.filter(m=>String(m.sender_id)===account);
 const latestId=rows=>rows.reduce((id,m)=>BigInt(m.id)>BigInt(id)?String(m.id):id,'0');
 function validStamp(at,time){
  if(!Number.isFinite(at)||at<=0)throw Error('私信同步时间无效');
  return Math.min(time,at);
 }
 const syncLifetime=10*60*1000;
 function prunePending(state,time){
  let changed=false;
  for(const [uid,p] of Object.entries(state.pending)){
   if(time-p.at>=syncLifetime){delete state.pending[uid];changed=true;}
   else if(p.at>time){p.at=time;changed=true;}
  }
  return changed;
 }
 async function pendingSync(scope,uid){
  const state=await syncState(scope),changed=prunePending(state,Date.now());
  const item=uid&&state.pending[uid];
  // Reserve before the request, including empty, failed or interrupted reads.
  if(item){
   item.attempts=(item.attempts||0)+1;
   if(item.attempts>=3)delete state.pending[uid];
  }
  if(changed||item)await db.atomic([{key:syncKey(scope),data:state}]);
  return uid?!!item:Object.keys(state.pending);
 }
 async function sent(scope,message){
  const uid=pmId(message.peerUid),account=scope.split('|')[1],time=Date.now(),at=validStamp(message.at,time);
  if(uid===account)throw Error('私信会话归属无效');
  const state=await syncState(scope);
  prunePending(state,time);
  const old=state.pending[uid];
  if(old&&old.at>=at)return;
  const saved=await db.get(bodyKey(scope,uid));
  const floor=latestId(outgoing(saved?.response.msgArray||[],account));
  state.pending[uid]={at,floor:old?.floor??floor,count:(old?.count||0)+1};
  await db.atomic([{key:syncKey(scope),data:state}]);
 }
 async function capture(scope,response,options={}){
  const [site,account]=scope.split('|'),c=pmMerge(null,response,account,{now:now()}).conversation;
  const peer=c.peerUid;
  let syncWrite=null,needsSync=false;
  if(options.at!=null){
   const time=Date.now(),at=validStamp(options.at,time),state=await syncState(scope);
   const previous=state.reads[peer]||0;
   // After a clock rollback, keep unseen messages but not stale profile changes.
   if(previous&&previous<=time&&(previous>at||options.at>time+60000))options={...options,supplement:true};
   if(prunePending(state,time))syncWrite={key:syncKey(scope),data:state};
   const pending=state.pending[peer];
   if(!options.supplement){
    state.reads[peer]=at;
    if(pending&&at>=pending.at){
     const rows=outgoing(response.msgArray,account).filter(m=>BigInt(m.id)>BigInt(pending.floor));
     if(rows.length>=pending.count)delete state.pending[peer];
    }
    syncWrite={key:syncKey(scope),data:state};
   }
   needsSync=!!state.pending[peer];
  }
  const result=await merge(scope,pmArchiveFile({site,account,conversations:[c]}),{...options,live:true,syncWrite});
  return {...result,needsSync};
 }
 function updateTask(m,task){
  const index=m.tasks.findIndex(t=>t.id===task.id),saved=m.tasks[index];
  if(saved&&(saved.lastCheckedUid>task.lastCheckedUid||saved.attempts>task.attempts||(saved.revision||0)>(task.revision||0)))throw Error('任务进度已更新，请重新读取');
  const next=pmClone(task);
  if(index<0)m.tasks.push(next);else m.tasks[index]=next;
  m.activeTaskId=task.id;
  return next;
 }
 // A scan token is valid only for the lifetime of the exclusive scan lock.
 let recent=null;
 async function taskCommit(scope,task,response,previous,token){
  const cached=recent;
  recent=null;
  if(response)return capture(scope,response,{task});
  const reuse=compact&&token&&cached?.token===token&&cached.scope===scope&&!previous&&
   cached.cursor.task.id===task.id&&sameValue(await db.checkpoint(scope),cached.cursor);
  const m=reuse?{activeTaskId:task.id,tasks:[cached.cursor.task],revision:cached.cursor.revision}:pmClone(await meta(scope));
  const same=m.activeTaskId===task.id;
  if(previous){
   const prior=m.tasks.find(t=>t.id===previous.id);
   if(!prior||previous.id!==m.activeTaskId)throw Error('原任务已变化，请刷新');
   prior.status='ended';prior.endedAt=task.savedAt;prior.retrying=false;prior.autoRetrying=false;prior.revision=(prior.revision||0)+1;
   prior.unchecked=previous.unchecked??(prior.lastCheckedUid<prior.endUid?[[prior.lastCheckedUid+1,prior.endUid]]:[]);
  }
  const current=updateTask(m,task);m.revision++;
  if(compact&&same&&!previous){
   const cursor={scope,revision:m.revision,task:current};
   await db.saveCheckpoint(scope,cursor);
   if(token&&current.status==='running'){
    const entryCount=reuse?cached.entryCount:m.entries.length;
    recent={token,scope,cursor,entryCount};
    return {revision:m.revision,entryCount};
   }
   if(reuse)return {revision:m.revision,entryCount:cached.entryCount};
  }else await db.atomic([{key:metaKey(scope),data:m}]);
  return m;
 }
 let cache=null,expiry;
 const searches=new Set();
 function reserveSearch(scope,id){
  const job={scope,id,cancelled:false,release:()=>searches.delete(job)};
  searches.add(job);
  return job;
 }
 function cancelSearch(scope,id){
  if(id)for(const job of searches)if(job.scope===scope&&job.id===id)job.cancelled=true;
 }
 // Reserve before waiting for the backup queue, storage queue or a cross-tab lock.
 function enqueue(op,scope,message={},reserved){
  if(op!=='search')return serial(()=>dispatch(op,scope,message));
  const job=reserved||reserveSearch(scope,message.searchId);
  return serial(()=>job.cancelled?[]:search(scope,message.query,message.matched,job)).finally(job.release);
 }
 function clearSearch(scope){
  if(scope&&scope!==cache?.scope)return;
  clearTimeout(expiry);cache=null;
 }
 function cacheFor(scope){
  if(cache?.scope!==scope)cache={scope,rows:new Map(),bytes:0};
  clearTimeout(expiry);
  expiry=setTimeout(clearSearch,120000);expiry.unref?.();
  return cache;
 }
 function indexMessages(session,uid,version,c){
  const before=session.rows.get(uid);
  if(before){session.bytes-=before.bytes;session.rows.delete(uid);}
  const rows=c.response.msgArray.map(m=>({id:pmId(m.id),content:m.content,lower:m.content.toLocaleLowerCase(),created_at:m.created_at}));
  const bytes=rows.reduce((sum,r)=>sum+128+2*(r.content.length+r.lower.length),0);
  if(bytes+session.bytes<=32*1024*1024){
   session.bytes+=bytes;session.rows.set(uid,{version,bytes,rows});
  }
  return rows;
 }
 async function search(scope,query,matched={},job){
  const term=String(query||'').trim().toLocaleLowerCase();if(!term)return [];
  const session=cacheFor(scope),m=await meta(scope),hits=[],words=term.split(/\s+/u);
  for(let i=0;i<m.entries.length;i+=48){
   if(job.cancelled)return [];
   const batch=m.entries.slice(i,i+48),missing=[];
   const work=batch.map(e=>{
    const version=e.bodyVersion||'legacy:'+m.revision,prior=session.rows.get(e.uid);
    if(prior?.version===version)return {e,rows:prior.rows};
    const index=missing.push(bodyKey(scope,e.uid))-1;
    return {e,version,index};
   });
   const bodies=missing.length?await many(missing):[];
   if(job.cancelled)return [];
   for(const item of work){
    const {e,version,index}=item,required=words.filter(w=>!matched[e.uid]?.includes(w));
    const source=item.rows||indexMessages(session,e.uid,version,consistent(bodies[index],e));
    const cached=session.rows.get(e.uid);
    // Only skip a body when its failed conditions are still required by this query.
    if(cached?.miss && cached.miss.every(old=>required.some(w=>w.includes(old))))continue;
    const rows=source.filter(x=>required.length?required.every(w=>x.lower.includes(w)):words.some(w=>x.lower.includes(w)));
    if(cached)cached.miss=!rows.length && required.length===words.length && term.length<=256 ? words : null;
    if(rows.length){const latest=rows.at(-1);hits.push({uid:e.uid,count:rows.length,messageIds:rows.map(x=>x.id),messageId:latest.id,content:latest.content,created_at:latest.created_at});}
   }
  }
  return hits;
 }
 async function usage(){
  const result={conversations:0,messages:0,bytes:0};
  const keys=db.keys?await db.keys('account:'):(await db.all('account:')).map(row=>row.key);
  const bodies=db.keys?new Set(await db.keys('conversation:')):null;
  for(const key of keys){
   const scope=key.slice(8),m=await meta(scope),unknown=[];
   result.bytes+=size(m);result.conversations+=m.entries.length;
   const old=legacySizes.get(scope),memo=old?.revision===m.revision?old:{revision:m.revision,values:new Map()};
   for(const row of m.entries){
    if(bodies&&!bodies.delete(bodyKey(scope,row.uid)))throw Error('私信正文缺失或与目录不一致，请保留数据');
    result.messages+=row.messageCount;
    const bytes=row.bytes??memo.values.get(row.uid);
    if(Number.isSafeInteger(bytes)&&bytes>0)result.bytes+=bytes;
    else unknown.push(row);
   }
   for(let i=0;i<unknown.length;i+=8){
    const batch=unknown.slice(i,i+8),values=await many(batch.map(row=>bodyKey(scope,row.uid)));
    for(const [j,row] of batch.entries()){
     const bytes=size(consistent(values[j],row));
     memo.values.set(row.uid,bytes);result.bytes+=bytes;
    }
   }
   legacySizes.set(scope,memo);
  }
  if(bodies?.size)throw Error('私信目录缺失，请保留数据');
  return result;
 }
 async function backup(){const rows=await db.all('account:'),out=[];for(const row of rows)out.push(await file(row.key.slice(8)));return out;}
 async function restore(files){pmBackupParse(files);const writes=[];for(const f of files){const scope=pmScope(f.site,f.account),m={version:1,revision:1,entries:f.conversations.map(entry),seenNative:pmClone(f.seenNative),tasks:pmClone(f.tasks)};for(const c of f.conversations)writes.push({key:bodyKey(scope,c.peerUid),data:pmClone(c)});writes.push({key:metaKey(scope),data:m});}await db.replace(writes);legacySizes.clear();clearSearch();clearReview();}
 const transferKey=(scope,id)=>{if(typeof id!=='string'||!/^[a-z0-9-]{36}$/.test(id))throw Error('私信传输标识无效');return 'transfer:'+scope+':'+id;};
 const expires=()=>Date.parse(now())+1800000;
 let reviewPage=null,reviewTimer;
 function clearReview(key){
  if(key&&reviewPage?.key!==key)return;
  clearTimeout(reviewTimer);reviewPage=null;
 }
 // Retain one bounded range. Confirming an import always runs the full merge.
 async function previewUpload(scope,key,state,message,text,options){
  const offset=options.offset;
  const context=JSON.stringify([options.nativeKnown,options.nativeUids,options.knownUids]);
  const page=reviewPage;
  if(page?.key===key&&page.digest===state.digest&&page.context===context&&
     message.revision===page.result.revision&&offset>=page.offset&&
     Math.min(offset+20,page.result.conflicts)<=page.offset+page.rows.length){
   if((await meta(scope)).revision!==message.revision)throw Error('本地记录已变化，请重新选择文件核对');
   const from=offset-page.offset;
   return {...page.result,details:pmClone(page.rows.slice(from,from+20))};
  }
  clearReview();
  const rows=[];
  let remaining=2*1024*1024;
  function collect(row){
   if(!state.digest||remaining<=0||rows.length>=2048)return;
   remaining-=size(row);
   if(remaining>=0)rows.push(row);
  }
  const result=await merge(scope,pmJSON(text,true),{...options,review:true,collect});
  if(rows.length>20){
   reviewPage={key,digest:state.digest,context,offset,rows,result:{...result,details:[]}};
   reviewTimer=setTimeout(clearReview,Math.min(120000,Math.max(0,state.expires-Date.parse(now()))));
   reviewTimer.unref?.();
   result.details=pmClone(result.details);
  }
  return result;
 }
 async function discard(key,state){
  clearReview(key);
  if(!state||!Number.isInteger(state.parts)||state.parts<0||state.parts>4096)return;
  const keys=Array.from({length:state.parts},(_,i)=>key+':'+i);keys.push(key);
  if(db.removeMany)return db.removeMany(keys);
  for(const k of keys)await db.remove(k);
 }
 let lastPrune=-Infinity,emergency=null;
 async function prune(force=false){
  const time=Date.parse(now());if(emergency?.expires<=time)emergency=null;if(!force&&time-lastPrune<60000)return;
  if(!db.keys&&!db.all)return;
  const keys=db.keys?await db.keys('transfer:'):(await db.all('transfer:')).map(row=>row.key);
  const headers=keys.filter(k=>/:[a-z0-9-]{36}$/.test(k));
  const list=await many(headers);let budget=12;
  for(const [i,state]of list.entries())if(state?.expires<=time){
   await discard(headers[i],state);
   if(!--budget)break;
  }
  lastPrune=time;
 }
 async function transfer(scope,id,kind){
  const key=transferKey(scope,id),state=await db.get(key);
  if(!state||state.kind!==kind)throw Error('私信传输已过期');
  if(state.expires<=Date.parse(now())){await discard(key,state);throw Error('私信传输已过期');}
  return {key,state};
 }
 async function dispatch(op,scope,message={}){
  if(op==='has-previous'){
   if(!db.previous)return false;
   try{return directory((await db.previous([metaKey(scope)]))[0]).entries.length>0;}
   catch{return false;}
  }
  if(op==='upload-start'||op==='get')await prune(op!=='get').catch(()=>{});
  if(op==='upload-start'){
   const id=uuid();
   await db.atomic([{key:transferKey(scope,id),data:{kind:'upload',parts:0,bytes:0,expires:expires(),digest:message.digest}}]);
   return {transfer:id};
  }
  if(op==='upload-part'){
   const {key,state}=await transfer(scope,message.transfer,'upload');
   if(!message.text||typeof message.text!=='string'||message.text.length>262145||message.part!==state.parts||state.parts>=4096)throw Error('私信文件分片无效');
   const bytes=state.bytes+new TextEncoder().encode(message.text).byteLength;
   if(bytes>BACKUP_SET_LIMIT)throw Error('私信超过 256 MiB 分卷处理上限');
   await db.atomic([{key:key+':'+state.parts,data:message.text},{key,data:{...state,bytes,parts:state.parts+1,expires:expires()}}]);
   return {};
  }
  if(op==='import-upload'||op==='review-upload'){
   const {key,state}=await transfer(scope,message.transfer,'upload');
   let retain=false;
   try{
    const chunks=await many(Array.from({length:state.parts},(_,i)=>key+':'+i));
    if(chunks.some(chunk=>typeof chunk!=='string'))throw Error('私信分片缺失');
    const text=chunks.join('');
    if(state.digest)await pmVerify(text,state);
    else if(new TextEncoder().encode(text).length!==state.bytes)throw Error('私信文件不完整');
    const options={nativeUids:message.nativeUids||[],nativeKnown:message.nativeKnown,knownUids:message.knownUids||[],trustedRestore:true,
     revision:message.revision,offset:message.offset||0};
    const result=op==='review-upload'?await previewUpload(scope,key,state,message,text,options):
     await merge(scope,pmJSON(text,true),options);
    retain=op==='review-upload';
    if(!retain)delete result.entries;
    return result;
   }finally{if(!retain)await discard(key,state).catch(()=>{});}
  }
  if(op==='export-start'){
   const value=await file(scope,message.previous===true),text=JSON.stringify(value),integrity=await pmDigest(text);
   if(!message.previous)await prune(true).catch(()=>{});
   if(integrity.bytes>BACKUP_SET_LIMIT)throw Error('私信超过 256 MiB 分卷处理上限，原数据已保留');
   const id=uuid(),key=transferKey(scope,id),writes=[];let parts=0;
   for(let at=0;at<text.length;){
    let end=Math.min(text.length,at+262144);if(end<text.length&&/[\uD800-\uDBFF]/.test(text[end-1]))end++;
    writes.push({key:key+':'+parts++,data:text.slice(at,end)});at=end;
   }
   let memoryOnly=message.previous===true;
   if(!memoryOnly){
    try{await db.atomic([...writes,{key,data:{kind:'download',parts,...integrity,expires:expires()}}]);}
    catch(error){
     if(storageFailure(error).code!=='storage_full')throw error;
     memoryOnly=true;
    }
   }
   if(memoryOnly)emergency={key,expires:expires(),chunks:writes.map(w=>w.data)};
   return {transfer:id,parts,...integrity,conversations:value.conversations.length,messages:value.conversations.reduce((n,c)=>n+c.response.msgArray.length,0)};
  }
  if(emergency&&(op==='download-part'||op==='download-end')&&transferKey(scope,message.transfer)===emergency.key){
   if(op==='download-end'){emergency=null;return {};}
   if(emergency.expires<=Date.parse(now())){emergency=null;throw Error('私信传输已过期');}
   const part=message.part;
   if(!Number.isInteger(part)||!emergency.chunks[part])throw Error('私信分片无效');
   return {part,text:emergency.chunks[part]};
  }
  if(op==='download-part'){
   const {key,state}=await transfer(scope,message.transfer,'download');
   if(!Number.isInteger(message.part)||message.part<0||message.part>=state.parts)throw Error('私信分片无效');
   const text=await db.get(key+':'+message.part);
   if(typeof text!=='string'||!text)throw Error('私信分片缺失，请重新导出');
   return {text,part:message.part};
  }
  if(op==='download-end'||op==='upload-end'){
   const {key,state}=await transfer(scope,message.transfer,op==='download-end'?'download':'upload');
   await discard(key,state);return {};
  }
  if(op==='get'){
   const m=await meta(scope);
   if(!message.summary)return m;
   const token=await catalogToken(m);
   if(token&&message.token===token&&message.revision===m.revision)return {unchanged:true,revision:m.revision,token};
   return {entries:m.entries,revision:m.revision,hasTasks:!!m.tasks.length,token};
  }
  if(op==='detail')return db.get(bodyKey(scope,pmId(message.peerUid)));
  if(op==='release-search'){clearSearch(scope);return {};}
  if(op==='sent'){await sent(scope,message);return {};}
  if(op==='pending-sync')return pendingSync(scope);
  if(op==='claim-sync')return pendingSync(scope,pmId(message.peerUid));
  if(op==='capture'){
   const result=await capture(scope,message.response,{at:message.at,supplement:message.supplement===true,nativeUids:message.nativeUids||[],knownUids:message.knownUids||[]});
   if(message.summary)delete result.entries;
   return result;
  }
  if(op==='seen'){
   const m=pmClone(await meta(scope)),next=[...new Set([...m.seenNative,...message.uids.map(pmId)])];
   const known=new Set([...next,...(message.knownUids||[]).map(pmId)]);
   const pending=m.entries.filter(e=>e.pendingRecovery),writes=[];
   const rows=pending.length?await many(pending.map(e=>bodyKey(scope,e.uid))):[];
   for(const [i,row] of pending.entries()){
    const c=pmClone(consistent(rows[i],row));classify(c,!known.has(row.uid));
    Object.assign(row,entry(c));delete row.pendingRecovery;
    writes.push({key:bodyKey(scope,row.uid),data:c});
   }
   if(writes.length||next.length!==m.seenNative.length){
    m.seenNative=next;retainSizes(scope,m);m.revision++;await db.atomic([...writes,{key:metaKey(scope),data:m}]);
   }
   return message.summary?{revision:m.revision,hasEntries:!!m.entries.length}:m;
  }
  if(op==='opened'){
   const peer=pmId(message.peerUid),c=await db.get(bodyKey(scope,peer));if(!c||c.opened)return {};
   const m=pmClone(await meta(scope)),index=m.entries.findIndex(e=>e.uid===peer);
   const before=m.entries[index];consistent(c,before);
   const patch=message.summary&&message.token&&message.revision===m.revision&&message.token===await catalogToken(m);
   c.opened=true;delete c.pendingRecovery;
   const row={...before,opened:true,bytes:size(c)};
   delete row.pendingRecovery;
   m.entries[index]=row;retainSizes(scope,m);m.revision++;
   await db.atomic([{key:bodyKey(scope,peer),data:c},{key:metaKey(scope),data:m}]);
   if(!message.summary)return m;
   return patch?{entry:row,revision:m.revision,token:message.token}:{reload:true};
  }
  if(op==='import')return merge(scope,pmValidateFile(pmJSON(message.text),scope),{nativeUids:message.nativeUids||[],nativeKnown:message.nativeKnown,knownUids:message.knownUids||[],trustedRestore:true});
  if(op==='export')return file(scope);
  throw Error('私信操作不受支持');
 }
 return {clearSearch,cancelSearch,reserveSearch,dispatch:enqueue,file:(scope,previous=false)=>serial(()=>file(scope,previous)),merge:(...args)=>serial(()=>merge(...args)),capture:(...args)=>serial(()=>capture(...args)),meta:scope=>serial(()=>meta(scope)),commit:(...args)=>serial(()=>taskCommit(...args)),usage:()=>serial(usage),backup:()=>serial(backup),restore:files=>serial(()=>restore(files))};
}
