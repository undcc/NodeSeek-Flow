import {messageArchiveBackupImpact} from './message-archive-worker.mjs';
import {readAppearance} from './appearance-core.mjs';
import {browsingTimeClearPatch} from './browsing-time-store.mjs';
import {SEARCH_RECORDS_KEY,searchRecordsOldBackup,searchRecordsProjection} from './search-records-core.mjs';
import {BACKUP_SET_LIMIT,storageFailure,BACKUP_CHUNK_CHARS,BACKUP_GENERATION_KEY,BACKUP_LEGACY_KEY} from './backup-limits.mjs';
import {CONFIGURATION_KEYS,configurationSnapshot,configurationRevisions} from './configuration-registry.mjs';
import {CONFIGURATION_RECEIPT,configurationEqual} from './configuration-store.mjs';
import {backupPersonalSnapshot,backupPersonalPatch,backupPersonalKey} from './backup-personal.mjs';
import {backupFile,backupDecode,backupJSON,backupEncode} from './backup-format.mjs';
import {mergeBackupTags} from './backup-tag-merge.mjs';
import {USER_TAGS_KEY} from './user-tags-core.mjs';
import {extensionVersion} from './extension-version.mjs';
const bsId=s=>typeof s==='string'&&/^[a-z0-9-]{36}$/.test(s);
export function fullBackupStore({storage,configuration,bodies,journal,search,archives,now=()=>new Date(),uuid=()=>crypto.randomUUID(),version=extensionVersion}){
 async function saveRollback(record){
  await journal.set('active',record);
  if(!configurationEqual(await journal.get('active'),record))throw Error('恢复记录回读失败，已停止写入，请保留原数据');
 }
 async function restoreArchives(files){
  const comparable=rows=>rows.map(({site,account,conversations,tasks,seenNative})=>({site,account,conversations,tasks,seenNative}))
   .sort((a,b)=>(a.site+'|'+a.account).localeCompare(b.site+'|'+b.account));
  await archives.restore(files);
  if(!configurationEqual(comparable(await archives.backup()),comparable(files)))throw Error('私信记录写入校验失败');
 }
 async function rollback(j){
  if(j?.version!==1||!bsId(j.id)||!Array.isArray(j.keys)||!j.before||(j.mode!=='merge-tags'&&!Array.isArray(j.bodies)))throw Error('备份恢复记录异常，请保留扩展数据');
  if(j.mode!=='merge-tags')await bodies.replace(j.bodies);
  if(j.privateMessages!==undefined){if(!archives)throw Error('私信存储不可用');await restoreArchives(j.privateMessages);}
  await storage.set({...j.before,[BACKUP_GENERATION_KEY]:j.rollbackGeneration,[CONFIGURATION_RECEIPT]:{id:j.id,kind:'import',success:false,at:now().toISOString()}});
  const missing=j.keys.filter(k=>!Object.hasOwn(j.before,k)&&![BACKUP_GENERATION_KEY,CONFIGURATION_RECEIPT].includes(k));if(missing.length)await storage.remove(missing);
  for(const [origin,s]of Object.entries(j.search||{}))if(s.intent){
   // Preserve a newer native search rather than overwrite it during compensation.
   const r=await search.write(origin,s.after,s.before);if(!r.ok&&!r.conflict)throw Error('搜索历史恢复待完成');
  }
  await journal.remove('active');
 }
 async function recover(){const j=await journal.get('active');if(j)await rollback(j);}
 function run(task){return configuration.run(async()=>{try{await recover();}catch{throw Error('上次恢复尚未完成，请打开备份对应的 NodeSeek 页面后重试，勿清除扩展数据');}return task();});}
 async function requireGeneration(message){const saved=await storage.get(BACKUP_GENERATION_KEY);if((message.backupGeneration||'')!==(saved[BACKUP_GENERATION_KEY]||''))throw Object.assign(Error('数据已恢复，请刷新当前页面后再编辑'),{code:'backup_generation_stale'});}
 async function exportFile(){
  const raw=await storage.get(null),at=now(),config=await configurationSnapshot(storage),data=await backupPersonalSnapshot(raw,bodies,archives,at.getTime()),library=data.searchRecords.data,sites=await search.read(undefined,{allowEmpty:Object.keys(library.origins).length>0});
  const histories=Object.fromEntries(Object.entries(sites).map(([o,s])=>[o,s.records]));
  for(const origin of Object.keys(library.origins))histories[origin]=searchRecordsProjection(library,origin).map(({query,scope,category})=>({query,scope,category}));
  return backupFile(config,data,histories,[raw.nse,...(raw[BACKUP_LEGACY_KEY]||[])],at,version());
 }
 async function restore(file,id,request){
  const plan=backupDecode(file);
  if(request.privateChoice==='keep')delete plan.data.privateMessages;
  let originals;
  if(plan.data.privateMessages&&archives){
   originals=await archives.backup();
   const review=await messageArchiveBackupImpact(originals,plan.data.privateMessages.data);
   if(review&&(request.privateChoice!=='replace'||request.privateToken!==review.token))return {privateReview:review};
  }
  const raw=await storage.get(null),requested=Object.keys(plan.search),localOrigins=plan.data.searchRecords?.data.origins;
  const sites=requested.length?await search.read(localOrigins?undefined:requested,{allowEmpty:!!localOrigins}):{};
  for(const origin of requested)if(!sites[origin]&&!Object.hasOwn(localOrigins||{},origin))throw Error('请先打开 '+origin+' 页面，再导入旧搜索历史');
  const origins=requested.filter(o=>sites[o]);
  const target={...configurationRevisions(plan.configuration,raw),...backupPersonalPatch(plan.data,raw,now().getTime(),uuid),[BACKUP_LEGACY_KEY]:plan.legacy,[BACKUP_GENERATION_KEY]:uuid()};
  if(target.nseAppearance.settings.showBrowsingStats===false||(!plan.data.browsingTime&&(await readAppearance(storage)).showBrowsingStats===false))Object.assign(target,await browsingTimeClearPatch(storage,()=>now().getTime(),uuid));
  if(!plan.data.searchRecords&&Object.keys(plan.search).length)target[SEARCH_RECORDS_KEY]=searchRecordsOldBackup(raw[SEARCH_RECORDS_KEY],plan.search,uuid);
  const keys=[...new Set([...Object.keys(target),CONFIGURATION_RECEIPT,...Object.keys(raw).filter(backupPersonalKey)])];
  const before=Object.fromEntries(keys.filter(k=>Object.hasOwn(raw,k)).map(k=>[k,raw[k]]));
  const j={version:1,id,keys,before,bodies:await bodies.all(),rollbackGeneration:uuid(),search:Object.fromEntries(origins.map(o=>[o,{before:sites[o].raw,after:JSON.stringify(plan.search[o]),intent:false}]))};
  if(originals)j.privateMessages=originals;
  if(plan.data.privateMessages?.data.length&&!archives)throw Error('当前版本无法恢复私信正文');
  // Store large rollback snapshots in IndexedDB to avoid storage.local quota.
  await saveRollback(j);
  try{
   for(const [origin,s]of Object.entries(j.search)){s.intent=true;await saveRollback(j);const r=await search.write(origin,s.before,s.after);if(!r.ok)throw Error('搜索历史已变化，请重试');}
   await bodies.replace(plan.data.bookmarks.data.snapshots);
   if(plan.data.privateMessages&&archives)await restoreArchives(plan.data.privateMessages.data);
   const receipt={id,kind:'import',success:true,at:now().toISOString(),full:true,backupGeneration:target[BACKUP_GENERATION_KEY]};
   await storage.set({...target,[CONFIGURATION_RECEIPT]:receipt});
   const written=await storage.get(Object.keys(target));if(Object.keys(target).some(k=>!configurationEqual(written[k],target[k])))throw Error('备份写入校验失败');
   // Read back the bodies before publishing success; this also catches incomplete adapters.
   const actual=await bodies.all();if(!configurationEqual(actual.slice().sort(bsOrder),plan.data.bookmarks.data.snapshots.slice().sort(bsOrder)))throw Error('收藏正文写入校验失败');
   await journal.remove('active');return receipt;
  }catch(error){try{await rollback(j);}catch(e){if([error,e].some(f=>storageFailure(f).code==='storage_full'))throw Error('本地存储空间不足，恢复中断，原数据已暂存，请释放空间后重试，勿清除扩展或脚本数据');throw Error('恢复中断，原数据已暂存；请打开对应 NodeSeek 页面后重试，勿清除扩展数据');}if(storageFailure(error).code==='storage_full')throw Error('本地存储空间不足，原数据已恢复，请释放空间后重试');throw Error('导入未完成，原数据已恢复：'+error.message);}
 }
 async function mergeTags(file,id){
  const plan=backupDecode(file),raw=await storage.get([USER_TAGS_KEY,BACKUP_GENERATION_KEY,CONFIGURATION_RECEIPT]);
  const merged=mergeBackupTags(raw[USER_TAGS_KEY],plan.data.userTags.data);
  const receipt={id,kind:'import',mode:'merge-tags',success:true,at:now().toISOString(),addedTags:merged.addedTags,restoredSources:merged.restoredSources,backupGeneration:raw[BACKUP_GENERATION_KEY]||''};
  if(!merged.changed){await storage.set({[CONFIGURATION_RECEIPT]:receipt});return receipt;}
  const target={[USER_TAGS_KEY]:merged.data,[BACKUP_GENERATION_KEY]:uuid()},keys=[...Object.keys(target),CONFIGURATION_RECEIPT];
  receipt.backupGeneration=target[BACKUP_GENERATION_KEY];
  const j={version:1,mode:'merge-tags',id,keys,before:raw,rollbackGeneration:uuid()};
  await saveRollback(j);
  try{
   await storage.set({...target,[CONFIGURATION_RECEIPT]:receipt});
   const actual=await storage.get(Object.keys(target));if(Object.keys(target).some(k=>!configurationEqual(actual[k],target[k])))throw Error('标签合并写入校验失败');
   await journal.remove('active');return receipt;
  }catch(error){try{await rollback(j);}catch{throw Error('标签合并中断，原数据已暂存；请重试，勿清除扩展数据');}if(storageFailure(error).code==='storage_full')throw Error('本地存储空间不足，标签未合并，原数据已恢复，请释放空间后重试');throw Error('标签未合并，原数据已恢复：'+error.message);}
 }
 const bsOrder=(a,b)=>JSON.stringify(a.key).localeCompare(JSON.stringify(b.key));
 async function transfer(id,kind){if(!bsId(id))throw Error('备份传输标识无效');const r=await journal.get('transfer:'+id);if(!r||r.kind!==kind||r.expires<now().getTime())throw Error('备份传输已过期，请重试');return r;}
 async function discard(id,r){for(let i=0;i<r.parts;i++)await journal.remove('chunk:'+id+':'+i);await journal.remove('transfer:'+id);}
 let memoryDownload;
 async function download(file){
  const text=backupEncode(file),id=uuid(),expires=now().getTime()+30*60000;
  const bytes=new TextEncoder().encode(text).byteLength,chunks=[];
  for(let at=0;at<text.length;){
   let end=Math.min(text.length,at+BACKUP_CHUNK_CHARS);
   if(end<text.length&&/[\uD800-\uDBFF]/.test(text[end-1]))end++;
   chunks.push(text.slice(at,end));at=end;
  }
  const parts=chunks.length;
  let part=0;
  try{
   for(;part<parts;part++)await journal.set('chunk:'+id+':'+part,{text:chunks[part],expires});
   await journal.set('transfer:'+id,{kind:'download',parts,expires,bytes});
  }catch(e){
   await discard(id,{parts:Math.min(parts,part+1)}).catch(()=>{});
   if(storageFailure(e).code!=='storage_full')throw e;
   memoryDownload={id,chunks,expires};
  }
  return {transfer:id,parts,bytes,exportedAt:file.exportedAt,searchOrigins:Object.keys(file.searchHistory.origins)};
 }
 async function dispatch(m){
  if(memoryDownload&&now().getTime()>=memoryDownload.expires)memoryDownload=null;
  if(memoryDownload&&m.transfer===memoryDownload.id){
   if(m.type==='configuration:download-end'){memoryDownload=null;return {};}
   if(m.type==='configuration:download'){
    if(!Number.isInteger(m.part)||!memoryDownload.chunks[m.part])throw Error('备份分段无效');
    return {text:memoryDownload.chunks[m.part]};
   }
  }
  if(m.type==='configuration:archive-usage'){
   if(!archives?.usage)throw Error('暂时无法统计私信占用');
   return archives.usage();
  }
  if(m.type==='configuration:upload-end'){await discard(m.transfer,await transfer(m.transfer,'upload'));return {};}
  if(m.type==='configuration:download'){const r=await transfer(m.transfer,'download');if(!Number.isInteger(m.part)||m.part<0||m.part>=r.parts)throw Error('备份分段无效');return {text:(await journal.get('chunk:'+m.transfer+':'+m.part)).text};}
  if(m.type==='configuration:download-end'){const r=await transfer(m.transfer,'download');await discard(m.transfer,r);return {};}
  if(m.type==='configuration:upload-start'){await journal.prune?.(now().getTime());const id=uuid();await journal.set('transfer:'+id,{kind:'upload',parts:0,bytes:0,expires:now().getTime()+30*60000});return {transfer:id};}
  if(m.type==='configuration:upload-chunk'){
   const r=await transfer(m.transfer,'upload');if(m.part!==r.parts||typeof m.text!=='string'||m.text.length>BACKUP_CHUNK_CHARS+1)throw Error('备份分段无效');const bytes=r.bytes+new TextEncoder().encode(m.text).byteLength;if(bytes>BACKUP_SET_LIMIT)throw Error('备份超过 256 MiB 分卷处理上限');
   const key='chunk:'+m.transfer+':'+r.parts;
   try{
    await journal.set(key,{text:m.text,expires:r.expires});
    await journal.set('transfer:'+m.transfer,{...r,parts:r.parts+1,bytes});return {};
   }catch(e){await journal.remove(key).catch(()=>{});throw e;}
  }
  if(m.type==='configuration:export'){await journal.prune?.(now().getTime());return download(await exportFile());}
  if(m.type==='configuration:import'){
   if(!bsId(m.id))throw Error('备份操作标识无效');const mode=m.mode??'replace';if(!['replace','merge-tags'].includes(mode))throw Error('备份导入方式无效');const last=(await storage.get(CONFIGURATION_RECEIPT))[CONFIGURATION_RECEIPT];if(last?.id===m.id){if(last.kind!=='import'||!last.success||(last.mode??'replace')!==mode)throw Error('上次导入未完成，请重试');return last;}
   let text=m.text,r,retain=false;
   try{if(m.transfer){r=await transfer(m.transfer,'upload');const chunks=[];for(let i=0;i<r.parts;i++)chunks.push((await journal.get('chunk:'+m.transfer+':'+i))?.text);
    if(chunks.some(part=>typeof part!=='string'))throw Error('备份分段缺失');
    text=chunks.join('');if(new TextEncoder().encode(text).length!==r.bytes)throw Error('备份分段不完整');}
   const file=backupJSON(text,!!r);if(mode==='merge-tags'){if(file.format==='nodeseek-flow-configuration')throw Error('这份备份仅含配置，没有用户标签；如需恢复配置，请选择覆盖恢复');return await mergeTags(file,m.id);}if(file.format==='nodeseek-flow-configuration')return await configuration.execute({...m,text});const result=await restore(file,m.id,m);
   retain=!!result.privateReview;return result;
   }finally{if(r&&!retain)await discard(m.transfer,r).catch(()=>{});}
  }
  return configuration.execute(m);
 }
 return {run,requireGeneration,dispatch:m=>run(()=>dispatch(m)).catch(e=>{throw storageFailure(e);}),recover:()=>run(()=>undefined),exportFile:()=>run(exportFile)};
}
