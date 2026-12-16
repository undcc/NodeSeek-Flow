// Keep the document's original generation: open editors must not write over a restore.
let flowBackupDocumentGeneration;
const flowBackupReads=new Set();
export function flowBackupSend(message){
 const api=globalThis.chrome;
 flowBackupDocumentGeneration??=api.storage?.local?.get('flowBackupGenerationV1').then(v=>v.flowBackupGenerationV1||'').catch(()=>null)??Promise.resolve('');
 const send=()=>flowBackupDocumentGeneration.then(backupGeneration=>{if(backupGeneration===null)throw Error('无法读取备份状态，请刷新页面');return api.runtime.sendMessage({...message,backupGeneration});});
 // Only reads expire. Never retry or time out a write whose outcome is unknown.
 if(!/^(list-filters|keyword-highlights|keyword-palette|comment-bookmarks|message-contacts|quick-phrases|custom-stickers|user-tags|recent-history):get$/.test(message.type))return send();
 return new Promise((resolve,reject)=>{
  let settled=false;
  const finish=(error,value)=>{if(settled)return;settled=true;clearTimeout(timer);flowBackupReads.delete(cancel);if(error)reject(error);else resolve(value);};
  const cancel=()=>finish(Error('页面已离开'));
  const timer=setTimeout(()=>finish(Error('读取超时，请重试。')),8000);
  flowBackupReads.add(cancel);
  flowBackupDocumentGeneration.then(backupGeneration=>{
   if(settled)return;
   if(backupGeneration===null)throw Error('无法读取备份状态，请刷新页面');
   return api.runtime.sendMessage({...message,backupGeneration});
  }).then(value=>finish(null,value),error=>finish(error));
 });
}
export function cancelBackupReads(){for(const cancel of flowBackupReads)cancel();}
export function initializeBackupDocument(){
 if(globalThis.chrome?.storage?.local)flowBackupDocumentGeneration??=chrome.storage.local.get('flowBackupGenerationV1').then(v=>v.flowBackupGenerationV1||'').catch(()=>null);
}
