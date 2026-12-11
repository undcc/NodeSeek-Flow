import {BROWSING_TIME_KEY} from './browsing-time-core.mjs';
import {RECENT_HISTORY_KEY} from './recent-history-core.mjs';
import {recentHistoryClearPatch} from './recent-history-store.mjs';
import {browsingTimeClearPatch} from './browsing-time-store.mjs';
import {readAppearance,settingsPageSender} from './appearance-core.mjs';
import {CONFIGURATION_KEYS,configurationSnapshot,configurationDefaults,configurationRevisions} from './configuration-registry.mjs';
import {configurationFile,configurationDecode} from './configuration-backup.mjs';
import {extensionVersion} from './extension-version.mjs';
export const CONFIGURATION_JOURNAL='flowConfigurationTransactionV1';
export const CONFIGURATION_RECEIPT='flowConfigurationReceiptV1';
export function configurationPopupSender(sender,id){return settingsPageSender(sender,id);}
export function configurationPreferenceSender(sender,id){
 if(configurationPopupSender(sender,id))return true;
 try{const u=new URL(sender.url);return sender.id===id&&Number.isInteger(sender.tab?.id)&&!sender.tab.incognito&&Number.isInteger(sender.frameId)&&sender.frameId>=0&&u.protocol==='https:'&&['nodeseek.com','www.nodeseek.com'].includes(u.host);}catch{return false;}
}
// Chrome storage may reorder object properties. Arrays remain order-sensitive.
export function configurationEqual(a,b){
 if(a===b)return true;
 if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
 const keys=Object.keys(a);return keys.length===Object.keys(b).length&&keys.every(k=>Object.hasOwn(b,k)&&configurationEqual(a[k],b[k]));
}
export function configurationStore(storage,{now=()=>new Date(),version=extensionVersion}={}){
 const transactionKeys=[...CONFIGURATION_KEYS,RECENT_HISTORY_KEY,BROWSING_TIME_KEY];
 let queue=Promise.resolve();
 async function restore(journal){
  if(!journal||journal.version!==1||!journal.before||typeof journal.before!=='object'||!Array.isArray(journal.missing)||Object.keys(journal.before).some(k=>!transactionKeys.includes(k))||journal.missing.some(k=>!transactionKeys.includes(k)))throw Error('配置恢复记录损坏，请保留本地数据');
  await storage.set(journal.before);
  if(journal.missing.length)await storage.remove(journal.missing);
  const receipt={id:journal.id,kind:journal.kind,success:false,at:now().toISOString()};
  await storage.set({[CONFIGURATION_RECEIPT]:receipt,[CONFIGURATION_JOURNAL]:null});
  return receipt;
 }
 async function recover(){const saved=await storage.get(CONFIGURATION_JOURNAL);if(saved[CONFIGURATION_JOURNAL])await restore(saved[CONFIGURATION_JOURNAL]);}
 function run(task){const job=queue.then(async()=>{await recover();return task();});queue=job.catch(()=>{});return job;}
 async function dispatch(message){
  if(message.type==='configuration:status')return (await storage.get(CONFIGURATION_RECEIPT))[CONFIGURATION_RECEIPT]||null;
  if(message.type==='configuration:export')return configurationFile(await configurationSnapshot(storage),now(),version());
  if(message.type==='configuration:image-helper'){
   if(typeof message.enabled!=='boolean')throw Error('图片助手配置无效');
   await storage.set({flowNiExternalOnly:message.enabled});return {enabled:message.enabled};
  }
  const kind=message.type?.slice('configuration:'.length);
  if(!['import','reset'].includes(kind)||typeof message.id!=='string'||!/^[a-z0-9-]{36}$/.test(message.id))throw Error('配置操作无效');
  const last=(await storage.get(CONFIGURATION_RECEIPT))[CONFIGURATION_RECEIPT];
  if(last?.id===message.id){if(last.kind!==kind)throw Error('配置操作标识冲突');if(!last.success)throw Error('上次操作未完成，原配置已恢复，请重新操作');return last;}
  const parsed=kind==='reset'?configurationDefaults():configurationDecode(message.text);
  const cleared={...(parsed.nseAppearance.settings.recordRecentHistory===false?await recentHistoryClearPatch(storage):{}),...((parsed.nseAppearance.settings.showBrowsingStats===false||(await readAppearance(storage)).showBrowsingStats===false)?await browsingTimeClearPatch(storage,()=>now().getTime()):{})};
  const keys=[...CONFIGURATION_KEYS,...Object.keys(cleared)],before=await storage.get(keys),target={...configurationRevisions(parsed,before),...cleared};
  return publish(target,{id:message.id,kind});
 }
 async function publish(target,{id=crypto.randomUUID(),kind='preferences'}={}){
  const keys=Object.keys(target);if(keys.some(key=>!transactionKeys.includes(key)))throw Error('配置字段无效');
  const before=await storage.get(keys);
  const journal={version:1,id,kind,before,missing:keys.filter(k=>!Object.hasOwn(before,k))};
  // Keep the journal until every storage key has been verified.
  await storage.set({[CONFIGURATION_JOURNAL]:journal});
  const receipt={id,kind,success:true,at:now().toISOString()};
  try{
   await storage.set({...target,[CONFIGURATION_RECEIPT]:receipt});
   const saved=await storage.get([...keys,CONFIGURATION_RECEIPT,CONFIGURATION_JOURNAL]);
   if(keys.some(k=>!configurationEqual(saved[k],target[k]))||saved[CONFIGURATION_RECEIPT]?.id!==id||saved[CONFIGURATION_JOURNAL]?.id!==id)throw Error('配置写入校验失败');
   await storage.set({[CONFIGURATION_JOURNAL]:null});
   if((await storage.get(CONFIGURATION_JOURNAL))[CONFIGURATION_JOURNAL])throw Error('配置写入校验失败');
   return receipt;
  }catch(error){
   // Recreate the marker if the publication completed but acknowledgement failed.
   try{await storage.set({[CONFIGURATION_JOURNAL]:journal});await restore(journal);}catch{throw Error('配置写入中断，恢复将在下次操作时继续；请勿关闭或清除扩展数据');}
   throw Error('配置未保存，原配置已恢复：'+error.message);
  }
 }
 return {run,publish,execute:dispatch,dispatch:message=>run(()=>dispatch(message)),recover:()=>run(()=>undefined)};
}
