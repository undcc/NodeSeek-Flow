import {flowEvent,userscriptStorage,userscriptBodies,userscriptJournal,userscriptCredentials,userscriptMessages} from './storage.mjs';
import {userscriptTransport} from './transport.mjs';
import {userscriptFetch} from './network.mjs';
import {userscriptLock} from './lock.mjs';

export async function startUserscript(gm,build){
 const window=document.defaultView;
 if(gm.info.isIncognito)return;
 const prefix='nsf-us-v1:',id='nodeseek-flow-userscript',base='chrome-extension://'+id+'/',docId=crypto.randomUUID();
 const topLevel=window===window.top,canonical=location.origin==='https://www.nodeseek.com';
 const numeric=()=>{const values=crypto.getRandomValues(new Uint32Array(2));return values[0]*1048576+(values[1]>>>12);};
 const initial=new URL(location.href),token=initial.hash.match(/^#nsf-open=([a-f0-9-]{36})$/)?.[1];
 const changes=flowEvent(),contentMessages=flowEvent();
 const localStore=userscriptStorage(gm,{prefix,changed:changes});
 const nativeFetch=window.fetch.bind(window),clientGlobals={};
 clientGlobals.__flowAppearancePaint=(owner,painted)=>{if(owner!==document)return;if(painted)build.prepaint?.painted();else build.prepaint?.release();};
 let appearanceStarted=false,contentResources,appearanceStyle;
 function cancelAppearance(){
  if(!appearanceStarted)return;
  appearanceStarted=false;
  clientGlobals.__flowAppearanceBoot?.cancel?.();
  appearanceStyle?.remove?.();
  build.prepaint?.release();
 }
 function startAppearance(){
  if(appearanceStarted)return true;
  // Check extension ownership before applying the userscript's own root attributes.
  if(document.documentElement?.dataset.flowStyle){build.prepaint?.release();return false;}
  appearanceStyle=gm.addStyle(build.appearanceCSS);build.prepaint?.stylesheet?.(appearanceStyle);
  const api={storage:{local:{get:keys=>localStore.local.get(keys)}}};
  build.boot(api,clientGlobals,nativeFetch);build.prepaint?.follow(clientGlobals.__flowAppearanceBoot);appearanceStarted=true;return true;
 }
 // Paint independently of tab identity and encrypted transport initialization.
 const initialSurface=canonical&&topLevel&&['options','popup','nodeimage-connect','broker'].includes(initial.searchParams.get('flow-userscript'));
 if(!token&&!initialSurface&&/^https:\/\/(www\.)?nodeseek\.com$/.test(location.origin)){
  if(build.prepare)await build.prepare('appearance');
  if(startAppearance()&&build.prepare){contentResources=build.prepare('content');void contentResources.catch(cancelAppearance);}
 }
 let opened=token?await gm.getValue(prefix+'open:'+token):null;
 if(opened){const target=new URL(opened.real);if(opened.expires<Date.now()||target.origin!==initial.origin||target.pathname!==initial.pathname)opened=null;}
 if(opened){history.replaceState(null,'',opened.real);await gm.deleteValue(prefix+'open:'+token);}
 const tabState=await gm.getTab();
 if(opened||tabState.flowTabId==null){tabState.flowTabId=opened?opened.id:numeric();await gm.saveTab(tabState);}
 const tabId=tabState.flowTabId,frameId=topLevel?0:numeric();
 const route=canonical&&topLevel?new URL(location.href).searchParams.get('flow-userscript'):null;
 const surface=['options','popup','nodeimage-connect','broker'].includes(route)?route:null;
 const virtualURL=()=>surface&&surface!=='broker'?base+surface+'.html'+location.hash:location.href;
 let role='client',background=null,alive=true,releaseLeader,cancelElection,epoch=0,election=null,needsElection=false;
 const writes=new Set();let ownsLock=()=>false;
 const dataGM=owner=>({...gm,setValue:(...args)=>write(owner,'setValue',args),deleteValue:(...args)=>write(owner,'deleteValue',args)});
 function write(owner,method,args){
  if(owner!==epoch||!alive||role!=='broker'||!ownsLock())return Promise.reject(Error('后台已切换，数据未改写'));
  const task=Promise.resolve(gm[method](...args));writes.add(task);void task.finally(()=>writes.delete(task)).catch(()=>{});return task;
 }
 const metadata=()=>({tabId,frameId,documentId:docId,url:virtualURL(),origin:surface&&surface!=='broker'?base.slice(0,-1):location.origin,role,suspended:!alive,active:document.hasFocus(),incognito:!!gm.info.isIncognito});
 const transport=await userscriptTransport(gm,{id:docId,metadata,prefix,canCollect:()=>alive&&role==='broker'&&ownsLock()});
 const sender=peer=>({id,url:peer.url,origin:peer.origin,frameId:peer.frameId,documentId:peer.documentId,tab:{id:peer.tabId,url:peer.url,active:peer.active,incognito:peer.incognito,windowId:1}});
 const settingsPeer=peer=>[base+'options.html',base+'popup.html'].some(url=>peer.url===url||peer.url.startsWith(url+'#'));
 const rpcTimeout=message=>/^(?:configuration:(?:archive-usage|import|export)|message-archive:(?:review-upload|import-upload|export-start))$/.test(message?.type)?180000:message?.type==='nodeimage:upload'?75000:message?.type==='ni-site:file'?40000:30000;
 const rpcEvent=(event,message,source)=>new Promise((resolve,reject)=>{
  let answered=false,waiting=false;const timer=setTimeout(()=>reject(Error('消息处理超时')),rpcTimeout(message));
  const reply=value=>{if(answered)return;answered=true;clearTimeout(timer);resolve(value);};
  for(const fn of event.listeners()){try{const result=fn(message,source,reply);if(result===true)waiting=true;else if(result?.then){waiting=true;result.then(reply,reject);}}catch(error){clearTimeout(timer);reject(error);return;}}
  if(!waiting&&!answered)reply(undefined);
 });
 let brokerRead;
 const broker=()=>brokerRead??=(findBroker().finally(()=>{brokerRead=null;}));
 async function findBroker(){
  const deadline=Date.now()+10000;
  while(alive&&Date.now()<deadline){const current=await gm.getValue(prefix+'leader');if(current){const p=(await transport.peers()).find(p=>p.id===current);if(p?.role==='broker'&&!p.suspended){try{const reply=await transport.call(current,{kind:'ping'},{timeoutMs:1500});if(reply?.alive&&reply.role==='broker')return current;}catch{}}}await new Promise(r=>setTimeout(r,100));}
  throw Error('请保留一个 www.nodeseek.com 标签页，或从油猴菜单打开后台');
 }
 const request=async value=>{
  const settingsRead=(surface==='options'||surface==='popup')&&value.kind==='runtime'&&
   /^(?:update-notice:get|appearance:get|discussion:get|affiliate:get|attendance:settings-get)$/.test(value.message?.type);
  const deadline=Date.now()+12000;
  const target=await broker();
  if(settingsRead)return transport.call(target,value,{timeoutMs:Math.max(1000,deadline-Date.now())});
  return transport.call(target,value,value.kind==='runtime'?{timeoutMs:rpcTimeout(value.message)+5000}:undefined);
 };
 const openedTabs=new Map(),closedTabs=new Set();
 async function clients(){return (await transport.peers()).filter(p=>!closedTabs.has(p.tabId)&&!p.suspended&&(p.role==='client'||p.role==='broker'));}
 async function reachable(peer){try{return (await transport.call(peer.id,{kind:'ping'},{timeoutMs:1000}))?.alive===true;}catch{return false;}}
 const realURL=value=>{const u=new URL(value);if(u.origin!==base.slice(0,-1)&&u.protocol!=='chrome-extension:')return u.href;
  if(u.host!==id||!['/options.html','/popup.html','/nodeimage-connect.html'].includes(u.pathname))throw Error('设置页面无效');
  return 'https://www.nodeseek.com/?flow-userscript='+u.pathname.slice(1,-5)+u.hash;
 };
 async function openTab(options,watch){
  const url=realURL(options.url),u=new URL(url),newId=numeric();
  if(!['https:','http:'].includes(u.protocol)||u.username||u.password)throw Error('页面地址无效');
  let destination=url;
  if(['www.nodeseek.com','nodeseek.com','www.nodeimage.com','nodequality.com','tcpquality.ibsgss.uk'].includes(u.hostname)&&u.protocol==='https:'){
   const ticket=crypto.randomUUID();await gm.setValue(prefix+'open:'+ticket,{id:newId,real:url,expires:Date.now()+120000});u.hash='nsf-open='+ticket;destination=u.href;
  }
  const handle=gm.openInTab(destination,{active:options.active!==false,insert:true,setParent:true});openedTabs.set(newId,handle);
  if(watch){handle.onclose=()=>{openedTabs.delete(newId);void request({kind:'tab-closed',watch}).catch(()=>{});};if(handle.closed)handle.onclose();}
  return {id:newId,url:options.url,active:options.active!==false,incognito:false,windowId:1};
 }
 async function target(tab,options={}){
  let matches=(await clients()).filter(p=>p.tabId===tab&&(options.documentId?p.documentId===options.documentId:p.frameId===(options.frameId??0)));
  if(matches.length>1){const live=await Promise.all(matches.map(reachable));matches=matches.filter((_peer,index)=>live[index]);}
  if(matches.length!==1)throw Error('目标页面已变化');return matches[0];
 }
 function makeAPI(worker=false,workerStore=null){
  const owner=epoch;
  const runtimeMessages=worker?flowEvent():contentMessages,installed=flowEvent(),startup=flowEvent(),removed=flowEvent(),updated=flowEvent(),menuClicks=flowEvent();
  const rules=new Map(),menus=new Map();
  const watched=new Map();
  function closed(watch,peer){
   const item=watched.get(watch);
   if(!item||item.peer!==peer)throw Error('辅助页关闭来源无效');
   item.closed=true;
   if(item.tab!==null){watched.delete(watch);closedTabs.add(item.tab);removed.emit(item.tab);}
  }
  function observe(peer){if(peer.frameId===0)for(const item of watched.values())if(item.tab===peer.tabId&&!item.page)item.page=peer;}
  let checking=false;
  const watchTimer=worker?setInterval(async()=>{
   if(checking||!watched.size||owner!==epoch||!alive||!ownsLock())return;checking=true;
   try{
    const pages=await clients();if(owner!==epoch||!alive||!ownsLock())return;
    for(const item of watched.values()){
     const matches=pages.filter(p=>p.tabId===item.tab&&p.frameId===0),page=matches.length===1?matches[0]:null;
     if(item.page&&(!page||page.id!==item.page.id||page.url!==item.page.url)){
      const previous=page?null:await gm.getValue(prefix+'peer:'+item.page.id);
      const document=page?{documentId:page.documentId}:!previous||previous.suspended?{documentId:null}:{};
      if(page||!item.departed||document.documentId===null&&!item.documentGone)updated.emit(item.tab,{status:'loading',...document,...(page?{url:page.url}:{})});
      item.departed=true;item.documentGone=document.documentId===null;
     }
     if(page){item.page=page;item.departed=false;item.documentGone=false;}
    }
   }catch{}finally{checking=false;}
  },1000):null;
  const api={extension:{inIncognitoContext:!!gm.info.isIncognito},storage:worker?workerStore:{local:{get:keys=>localStore.local.get(keys),set:patch=>request({kind:'storage',op:'set',patch}),remove:keys=>request({kind:'storage',op:'remove',keys})},onChanged:changes},
   runtime:{id,getManifest:()=>build.manifest,getURL:path=>base+String(path).replace(/^\//,''),onMessage:runtimeMessages,onInstalled:installed,onStartup:startup,lastError:null,
    sendMessage:message=>request({kind:'runtime',message}),openOptionsPage:()=>openTab({url:base+'options.html',active:true})},
   tabs:{onRemoved:removed,onUpdated:updated,
    query:async options=>{const all=(await clients()).filter(p=>p.frameId===0&&(!options?.url||(Array.isArray(options.url)?options.url:[options.url]).some(pattern=>p.url.startsWith(pattern.replace(/\*$/,''))))),live=await Promise.all(all.map(reachable));return all.filter((_peer,index)=>live[index]).map(p=>sender(p).tab);},
    get:async tab=>sender(await target(tab)).tab,
    create:async options=>{
     if(!worker)return openTab(options);
     const opener=Number.isInteger(options.openerTabId)&&options.openerTabId!==tabId?await target(options.openerTabId):null;
     const watch=crypto.randomUUID(),item={peer:opener?.id||docId,tab:null,closed:false};watched.set(watch,item);
     try{
      const result=await (opener?transport.call(opener.id,{kind:'open',options,watch}):openTab(options,watch));
      item.tab=result.id;if(item.closed)closed(watch,item.peer);return result;
     }catch(error){watched.delete(watch);throw error;}
    },
    sendMessage:async(tab,message,options)=>{
     const p=await target(tab,options);
     // Bound read-only checks against a departing tab without shortening uploads.
     const confirm=message?.type==='browsing-time:confirm'||message?.type==='message-archive:confirm';
     const limit=confirm?3000:message?.type==='backup-search:read'?2000:message?.type==='ni-site:ready'?1000:rpcTimeout(message)+5000;
     return transport.call(p.id,{kind:'content',message,fromWorker:worker},{timeoutMs:limit});
    },
    update:async(tab,options)=>{const p=await target(tab);if(options.url)throw Error('不支持后台替换已有页面');if(options.active)await transport.call(p.id,{kind:'focus'});return sender(p).tab;},
    remove:async tab=>{
     const watches=[...watched].filter(([,item])=>item.tab===tab);
     if(openedTabs.has(tab)){openedTabs.get(tab).close();openedTabs.delete(tab);}else{const p=await target(tab);await transport.call(p.id,{kind:'close'});}
     closedTabs.add(tab);
     if(watches.length){for(const [watch]of watches)if(watched.delete(watch))removed.emit(tab);}else removed.emit(tab);
    }},
   contextMenus:{onClicked:menuClicks,create:(value,callback)=>{menus.set(value.id,value);callback?.();return value.id;},update:async(menu,patch)=>{if(!menus.has(menu))throw Error('menu_missing');menus.set(menu,{...menus.get(menu),...patch});}},
   declarativeNetRequest:{getSessionRules:async()=>[...rules.values()],updateSessionRules:async({removeRuleIds=[],addRules=[]})=>{for(const key of removeRuleIds)rules.delete(key);for(const rule of addRules)rules.set(rule.id,rule);}},
   action:{setIcon:value=>write(owner,'setValue',[prefix+'icon',value])}
  };
  return {api,runtimeMessages,installed,startup,removed,updated,menuClicks,rules,closed,observe,dispose(){clearInterval(watchTimer);watched.clear();}};
 }
 const client=makeAPI();
 const makeGlobals=(api,fetcher)=>({chrome:api,browser:{runtime:api.runtime},fetch:fetcher});
 Object.assign(clientGlobals,makeGlobals(client.api,nativeFetch));
 transport.onMessage(async(value,peer)=>{
  if(value?.kind==='ping')return {alive:alive&&(role!=='broker'||ownsLock()),role};
  if(value?.kind==='content'){
   const leader=await gm.getValue(prefix+'leader');
   if(value.fromWorker?peer.id!==leader:!settingsPeer(peer))throw Error('消息来源无效');
   return rpcEvent(contentMessages,value.message,value.fromWorker?{id,url:base+'background.html'}:sender(peer));
  }
  if(['open','focus','close'].includes(value?.kind)){
   // Settings may focus their forum target without controlling its lifetime.
   const settingsFocus=value.kind==='focus'&&topLevel&&!surface&&/^https:\/\/(www\.)?nodeseek\.com$/.test(location.origin)&&settingsPeer(peer);
   if(!alive||!settingsFocus&&peer.id!==await gm.getValue(prefix+'leader'))throw Error('页面控制来源无效');
   if(value.kind==='open'){
    if(!topLevel||value.options?.openerTabId!==tabId)throw Error('发起页面已变化');
    return openTab(value.options,value.watch);
   }
   if(value.kind==='focus')gm.focus();else gm.close();return true;
  }
  if(!alive||!background||role!=='broker'||!ownsLock())throw Error('后台已变化，未执行操作');
  if(value.kind==='tab-closed'){background.closed(value.watch,peer.id);return true;}
  if(value.kind==='runtime'){background.observe(peer);return rpcEvent(background.runtimeMessages,value.message,sender(peer));}
  if(value.kind==='storage'){
   if(!/^(https:\/\/(www\.)?nodeseek\.com\/|chrome-extension:\/\/nodeseek-flow-userscript\/)/.test(peer.url))throw Error('存储来源无效');
   if(value.op==='set')return background.api.storage.local.set(value.patch);if(value.op==='remove')return background.api.storage.local.remove(value.keys);
  }
  if(value.kind==='menu'){background.menuClicks.emit({menuItemId:'flow-affiliate-preserve',frameId:peer.frameId,linkUrl:value.linkUrl},sender(peer).tab);return true;}
  throw Error('未知油猴操作');
 });
 async function startBroker(){
  if(!canonical||!topLevel||gm.info.isIncognito)return;
  if(!navigator.locks)throw Error('当前环境不支持安全的跨标签写入锁');
  await gm.getTab();
  const hold=async owns=>{
   if(!alive)return;
   const preparedEpoch=epoch;if(build.prepare)await build.prepare('background');
   if(!alive||epoch!==preparedEpoch||!owns())return;
   ownsLock=owns;
   const done=new Promise(resolve=>{releaseLeader=resolve;}),ownedGM=dataGM(epoch),store=userscriptStorage(ownedGM);
   role='broker';background=makeAPI(true,store);const current=background;
   try{
   const fetcher=userscriptFetch(gm,{rules:()=>[...current.rules.values()]});
   build.background(current.api,makeGlobals(current.api,fetcher),fetcher,userscriptBodies(ownedGM),userscriptJournal(ownedGM),userscriptCredentials(ownedGM),userscriptMessages(ownedGM));
   await transport.publish();await ownedGM.setValue(prefix+'leader',docId);
   void transport.collect().catch(()=>{});
   const previous=await gm.getValue(prefix+'version');
   if(previous!==build.manifest.version)background.installed.emit({reason:previous?'update':'install',previousVersion:previous});
   if(previous!==build.manifest.version)await ownedGM.setValue(prefix+'version',build.manifest.version);
   if(alive)await done;
   }finally{
   current.dispose();
   await Promise.allSettled([...writes]);
   // A closing document may outlive its native lock; never erase the next owner's pointer.
   store.dispose();if(background===current){role='client';background=null;releaseLeader=null;}
   }
  };
  const controller=new AbortController();cancelElection=()=>controller.abort();
  await userscriptLock(window,'NodeSeekFlow.Userscript.Background.v1',hold,()=>{role='client';epoch++;needsElection=alive;releaseLeader?.();void transport.publish().catch(()=>{});},controller.signal,{probe:()=>gm.getTab()});
 }
 function elect(){if(election||!alive)return;needsElection=false;election=startBroker().catch(error=>console.error('NodeSeek Flow:',error.stack||error.message)).finally(()=>{election=null;if(needsElection)elect();});}
 elect();
 const openSettings=page=>openTab({url:base+page+'.html',active:true});
 let iconListener;
 if(topLevel){
  gm.registerMenuCommand('NodeSeek Flow · 设置',()=>void openSettings('options'));
  let quickMenu,iconRevision=0;
  const showIcon=value=>{const unread=Object.values(value?.path||{}).some(path=>path.includes('-update.png'));quickMenu=gm.registerMenuCommand('NodeSeek Flow · 快捷设置'+(unread?' 🔴':''),()=>void openSettings('popup'),quickMenu===undefined?undefined:{id:quickMenu});};
  iconListener=gm.addValueChangeListener(prefix+'icon',(_key,_old,value)=>{iconRevision++;if(alive)showIcon(value);});
  const revision=iconRevision;void gm.getValue(prefix+'icon').then(value=>{if(alive&&revision===iconRevision)showIcon(value);}).catch(()=>{if(alive&&revision===iconRevision)showIcon();});
  gm.registerMenuCommand('NodeSeek Flow · 打开后台',()=>gm.openInTab('https://www.nodeseek.com/?flow-userscript=broker',{active:false}));
 }
 if(!canonical&&topLevel){const leader=await gm.getValue(prefix+'leader');if(!leader||(await clients()).every(p=>p.id!==leader))gm.openInTab('https://www.nodeseek.com/?flow-userscript=broker',{active:false});}
 const update=()=>void transport.publish();window.addEventListener('hashchange',update);window.addEventListener('popstate',update);window.addEventListener('focus',update);window.addEventListener('blur',update);document.addEventListener('visibilitychange',update);
 window.addEventListener('pagehide',event=>{alive=false;role='client';epoch++;needsElection=false;releaseLeader?.();cancelElection?.();if(event.persisted)void transport.pause();else{void transport.close();localStore.dispose();if(iconListener!==undefined)gm.removeValueChangeListener(iconListener);}});
 window.addEventListener('pageshow',event=>{if(event.persisted){alive=true;needsElection=true;void transport.resume().then(elect);}else if(alive)void transport.publish();});
 const ready=()=>document.readyState!=='loading'?Promise.resolve():new Promise(resolve=>document.addEventListener('DOMContentLoaded',resolve,{once:true}));
 if(surface){
  await ready();
  if(build.prepare&&surface!=='broker')await build.prepare(surface==='nodeimage-connect'?'connect':'settings');
  if(!alive)return;
  document.title=surface==='broker'?'NodeSeek Flow 后台':surface==='nodeimage-connect'?'连接 NodeImage · NodeSeek Flow':'设置 · NodeSeek Flow';
  document.head.replaceChildren();document.body.replaceChildren();
  if(surface==='broker'){const main=document.createElement('main');main.textContent='NodeSeek Flow 油猴后台。保留此标签页可维持跨标签功能；关闭后由其他 NodeSeek 页面接续。';document.body.append(main);return;}
  if(surface==='nodeimage-connect'){
   document.body.innerHTML=build.connectHTML;gm.addStyle(build.connectCSS);build.connect(client.api,clientGlobals,nativeFetch,gm.close);
  }else{
   document.body.dataset.settingsSurface=surface;document.body.innerHTML='<div id="app">'+build.settingsLoadingHTML+'</div><div id="feedback" role="status" aria-live="polite"></div>';gm.addStyle(build.settingsCSS);
   build.settings(client.api,clientGlobals,nativeFetch,surface==='popup');
  }
  return;
 }
 if(/^https:\/\/(www\.)?nodeseek\.com$/.test(location.origin)){
  if(gm.info.isIncognito)return;
  if(build.prepare){if(!appearanceStarted)await build.prepare('appearance');await(contentResources??build.prepare('content'));}
  if(!alive)return;
  // Do not run alongside the extension's content scripts.
  if(!startAppearance()){console.warn('NodeSeek Flow extension is already active; userscript skipped.');return;}
  for(const script of build.nativeScripts){if(!script.allFrames&&!topLevel||script.notification&&!location.pathname.startsWith('/notification'))continue;
   const inject=()=>{const node=gm.addElement('script',{textContent:script.code});node?.remove();};
   if(script.idle)void ready().then(inject);else inject();
  }
  try{build.content(client.api,clientGlobals,nativeFetch);}catch(error){cancelAppearance();throw error;}
  let lastLink=null;
  document.addEventListener('contextmenu',event=>{const link=event.target?.closest?.('.post-content a[href],.signature a[href]');lastLink=event.isTrusted&&link?{url:link.href,at:Date.now()}:null;},false);
  gm.registerMenuCommand('保留最近右键链接的 AFF 打开',()=>{if(lastLink&&Date.now()-lastLink.at<120000)void request({kind:'menu',linkUrl:lastLink.url});});
 }else if(location.origin==='https://www.nodeimage.com'){
  if(build.prepare)await build.prepare('nodeimage');if(!alive)return;
  build.nodeimage(client.api,clientGlobals,userscriptFetch(gm));
 }else if(['https://nodequality.com','https://tcpquality.ibsgss.uk'].includes(location.origin)&&location.pathname.startsWith('/r/')){
  if(build.prepare)await build.prepare('nq');if(!alive)return;
  gm.addStyle(build.nqCSS);gm.addElement('script',{textContent:build.nqNative}).remove();build.nq(client.api,clientGlobals,nativeFetch);
 }
 return {client,transport};
}
