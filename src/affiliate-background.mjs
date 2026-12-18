import {settingsPageSender} from './appearance-core.mjs';
import {AffiliateSettingsStore,AFFILIATE_SETTINGS_KEY,affiliateSettings} from './affiliate-settings.mjs';
export function affiliateBackground(api){
  const menuId='flow-affiliate-preserve',prefix='flowAffiliateContextV1:',store=new AffiliateSettingsStore(api.storage.local);
  const menu={id:menuId,title:'保留 AFF 打开',contexts:['link'],documentUrlPatterns:['https://www.nodeseek.com/*','https://nodeseek.com/*'],targetUrlPatterns:['http://*/*','https://*/*'],enabled:false};
  let menuQueue=Promise.resolve(),contextQueue=Promise.resolve();
  const keyFor=(tabId,frameId)=>prefix+tabId+':'+frameId;
  function contentSender(sender){
    try{const u=new URL(sender.url);return sender.id===api.runtime.id&&Number.isInteger(sender.tab?.id)&&Number.isInteger(sender.frameId)&&typeof sender.documentId==='string'&&u.protocol==='https:'&&!u.port&&!u.username&&!u.password&&/^(www\.)?nodeseek\.com$/.test(u.hostname);}catch{return false;}
  }
  function popupSender(sender){return settingsPageSender(sender,api.runtime.id);}
  async function preferences(){return (await store.dispatch({type:'affiliate:get'})).settings;}
  function refreshMenu(){
    menuQueue=menuQueue.catch(()=>{}).then(async()=>{
      let enabled=false;try{const p=await preferences();enabled=p.enabled;}catch{}
      try{await api.contextMenus.update(menuId,{enabled});}
      catch{await new Promise((resolve,reject)=>api.contextMenus.create({...menu,enabled},()=>api.runtime.lastError?reject(Error(api.runtime.lastError.message)):resolve()));}
    });return menuQueue;
  }
  async function register(message,sender){
    if(!contentSender(sender)||typeof message.nonce!=='string'||!/^[-a-zA-Z0-9]{16,80}$/.test(message.nonce)||!Number.isFinite(message.expiresAt)||message.expiresAt<=Date.now()||message.expiresAt>Date.now()+121000)throw Error('链接上下文无效');
    if(sender.frameId!==0){
      const result=await api.tabs.sendMessage(sender.tab.id,{type:'affiliate:confirm-preview',href:sender.url},{frameId:0});
      if(!result?.confirmed)throw Error('预览来源无效');
    }
    const key=keyFor(sender.tab.id,sender.frameId),all=await api.storage.session.get(null);
    const expired=Object.keys(all).filter(k=>k.startsWith(prefix)&&all[k]?.expiresAt<Date.now());
    if(expired.length)await api.storage.session.remove(expired);
    await api.storage.session.set({[key]:{nonce:message.nonce,expiresAt:message.expiresAt,documentId:sender.documentId}});
    return {};
  }
  function queueContext(task){
    const job=contextQueue.then(task);
    contextQueue=job.catch(()=>{});
    return job;
  }
  async function message(message,sender){
    if(message?.type==='affiliate:context')return queueContext(()=>register(message,sender));
    if(!popupSender(sender))throw Error('AFF 设置来源无效');
    return store.dispatch(message);
  }
  async function clicked(info,tab){
    if(info.menuItemId!==menuId||!Number.isInteger(tab?.id))return;
    const frameId=info.frameId??0,key=keyFor(tab.id,frameId);let context;
    try{
      context=await queueContext(async()=>{
        const saved=(await api.storage.session.get(key))[key];
        if(saved)await api.storage.session.remove(key);
        return saved;
      });
      const p=await preferences();if(!p.enabled)throw Error('AFF 清理已关闭，请直接打开链接');
      if(!context)throw Error('无法确认链接，请重新右键选择');
      if(context.expiresAt<=Date.now())throw Error('链接已过期，请重新右键选择');
      const reply=await api.tabs.sendMessage(tab.id,{type:'affiliate:resolve-context',nonce:context.nonce,linkUrl:info.linkUrl},{documentId:context.documentId});
      if(!reply?.url)throw Error('链接已变化，请重新右键选择');
      const url=new URL(reply.url);if(!['http:','https:'].includes(url.protocol)||url.username||url.password)throw Error('链接格式无效');
      await api.tabs.create({url:reply.url,active:true,windowId:tab.windowId});
    }catch(error){
      try{await api.tabs.sendMessage(tab.id,{type:'affiliate:menu-error',text:error.message},context?{documentId:context.documentId}:{frameId});}catch{}
    }
  }
  api.contextMenus.onClicked.addListener((info,tab)=>{void clicked(info,tab);});
  api.runtime.onInstalled.addListener(()=>{void refreshMenu().catch(()=>{});});
  api.runtime.onStartup.addListener(()=>{void refreshMenu().catch(()=>{});});
  api.storage.onChanged.addListener((changes,area)=>{if(area==='local'&&changes[AFFILIATE_SETTINGS_KEY])void refreshMenu().catch(()=>{});});
  api.tabs.onRemoved.addListener(tabId=>{void api.storage.session.get(null).then(all=>api.storage.session.remove(Object.keys(all).filter(k=>k.startsWith(prefix+tabId+':')))).catch(()=>{});});
  void refreshMenu().catch(()=>{});
  return {message,clicked,refreshMenu};
}
