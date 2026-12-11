// Session metadata survives MV3 suspension. Report contents never enter extension storage.
export function nqBackground(chrome,{scope,access=null,now=()=>Date.now(),checkImages=nqCheckImages}){
 let queue=Promise.resolve();
 const probes=new Map();
 const serial=fn=>{const p=queue.catch(()=>{}).then(fn);queue=p;return p;};
 const opts=j=>({frameId:j.frameId,...(j.documentId?{documentId:j.documentId}:{})});
 const send=(j,m)=>chrome.tabs.sendMessage(j.ownerTab,{...m,id:j.id,account:j.account},opts(j));
 const read=async()=>{const data=(await chrome.storage.session.get(NQ_JOB_KEY))[NQ_JOB_KEY];return Array.isArray(data)?data.filter(j=>nqJobId(j?.id)&&j.expires>now()):[];};
 const write=jobs=>chrome.storage.session.set({[NQ_JOB_KEY]:jobs});
 async function confirm(j){try{return (await send(j,{type:'nq:confirm'}))?.ok===true;}catch{return false;}}
 function sameOwner(j,s){return j.ownerTab===s.tab?.id&&j.frameId===s.frameId&&(!j.documentId||j.documentId===s.documentId);}
 function sameHelper(j,s){return s.frameId===0&&j.helperTab===s.tab?.id&&s.url===j.url&&(!j.helperDocument||s.documentId===j.helperDocument);}
 async function helperAlive(j,probe){
  let timer;
  try{
   const reply=await Promise.race([chrome.tabs.sendMessage(j.helperTab,{type:'nq:probe'},{frameId:0,documentId:j.helperDocument}),new Promise(resolve=>{probe.cancel=()=>resolve(null);timer=setTimeout(probe.cancel,6000);})]);
   if(!reply)return null;
   return reply.ok===true&&reply.url===j.url;
  }catch{return null;}finally{clearTimeout(timer);}
 }
 async function stop(j,message,close=false){
  probes.get(j.id)?.cancel();probes.delete(j.id);
  await write((await read()).filter(x=>x.id!==j.id));
  await send(j,{type:'nq:error',message}).catch(()=>{});
  await chrome.tabs.sendMessage(j.helperTab,{type:'nq:stop',id:j.id,message}).catch(()=>{});
  if(close){try{const tab=await chrome.tabs.get(j.helperTab);if(tab.url===j.url)await chrome.tabs.remove(j.helperTab);}catch{}}
 }
 async function dispatch(m,s){
  if(s?.id!==chrome.runtime.id||!Number.isInteger(s.tab?.id)||s.tab.incognito)throw Error('导入来源不可用。');
  let jobs=await read();
  if(m.type==='nq:start'){
   const url=nqReportURL(m.url);if(!nqJobId(m.id)||!await scope(s,m.account))throw Error('请在已登录的原生编辑器中导入。');
   if(jobs.some(j=>sameOwner(j,s)))throw Error('已有一份报告正在导入。');
   if(jobs.length>=4)throw Error('正在导入的报告较多，请稍后重试。');
   const j={id:m.id,url,account:m.account,ownerTab:s.tab.id,frameId:s.frameId,documentId:s.documentId,expires:now()+120000,submitted:false,exported:false};
   if(!await confirm(j))throw Error('编辑器已变化，请重新打开导入。');
   if(access&&url.startsWith('https://tcpquality.ibsgss.uk/')){
    await access.prepare(url);
    if(!await confirm(j))throw Error('编辑器已变化，请重新打开导入。');
   }
   // Serialize task claims after metadata is saved.

   const tab=await chrome.tabs.create({url,active:true,openerTabId:j.ownerTab,...(Number.isInteger(s.tab.windowId)?{windowId:s.tab.windowId}:{})});j.helperTab=tab.id;
   try{await write([...jobs,j]);}catch(e){await stop(j,'未能打开报告页。',true);throw e;}
   return {id:j.id};
  }
  if(m.type==='nq:claim'){
   const j=jobs.find(j=>s.frameId===0&&j.helperTab===s.tab?.id&&s.url===j.url);if(!j)return null;
   if(j.helperDocument||!s.documentId){await stop(j,'报告页面已重新加载，请重新导入。');return null;}
   if(!await confirm(j)){await stop(j,'原编辑器已变化，已停止导入。');return null;}
   try{await access?.require(j.url);}catch(e){await stop(j,e.message,true);throw e;}
   j.helperDocument=s.documentId;await write(jobs);await send(j,{type:'nq:progress',message:j.url.startsWith('https://tcpquality.ibsgss.uk/')?'正在加载 TQ 报告…':'正在加载 NQ 报告…'});return {id:j.id,url:j.url};
  }
  const j=jobs.find(j=>j.id===m.id);if(!j)throw Error('导入任务已结束，请重新导入。');
  if(m.type==='nq:cancel'&&sameOwner(j,s)&&m.account===j.account){await stop(j,'已取消导入，正文未改动。',true);return {};}
  if(!sameHelper(j,s))throw Error('报告页面与导入任务不匹配。');
  if(m.type==='nq:leaving'){await stop(j,'报告页面已离开报告，已停止导入。');return {};}
  if(m.type==='nq:cancel'||m.type==='nq:failed'){await stop(j,m.type==='nq:cancel'?'已取消导入，正文未改动。':(typeof m.message==='string'?m.message.slice(0,140):'报告导出未完成，请查看报告页后重试。')+'正文未改动。');return {};}
  try{await access?.require(j.url);}catch(e){await stop(j,e.message);throw e;}
  if(!await confirm(j)){await stop(j,'编辑器或账号已变化，未覆盖正文。');throw Error('原编辑器已变化。');}
  if(m.type==='nq:permit'){
   if(m.step==='provider'&&!j.url.startsWith('https://nodequality.com/'))throw Error('该报告无需提交主机商。');
   if(!['provider','export'].includes(m.step)||m.step==='provider'&&(j.submitted||j.exported)||m.step==='export'&&j.exported)throw Error('该步骤已执行，请勿重复提交。');
   if(m.step==='provider')j.submitted=true;else j.exported=true;
   await write(jobs);await send(j,{type:'nq:progress',message:m.step==='provider'?'正在向 NQ 提交主机商「其他」…':(j.url.startsWith('https://tcpquality.ibsgss.uk/')?'正在读取 TQ 官方格式…':'NQ 正在生成官方格式和报告图片…')});return {allowed:true};
  }
  if(m.type==='nq:result'){
   if(!j.exported||!nqOfficialText(m.text,j.url))throw Error('报告导出格式不匹配，正文未改动。');
   const result=await send(j,{type:'nq:result',url:j.url,text:m.text});
   if(!result?.ok){await stop(j,'正文已变化或编辑器不可用，未覆盖内容。');return {inserted:false};}
   await write(jobs.filter(x=>x.id!==j.id));
   try{const tab=await chrome.tabs.get(j.helperTab);if(tab.url===j.url){
    let focused=tab.active;
    if(focused&&chrome.windows?.get){try{focused=(await chrome.windows.get(tab.windowId)).focused===true;}catch{focused=false;}}
    if(focused){const owner=await chrome.tabs.update(j.ownerTab,{active:true});try{if(Number.isInteger(owner?.windowId))await chrome.windows?.update?.(owner.windowId,{focused:true});}catch{}}
    await chrome.tabs.remove(j.helperTab);
   }}catch{}
   const images=j.url.startsWith('https://nodequality.com/')?nqOfficialImages(m.text):[];
   return {inserted:true,...(images.length?{imageCheck:{job:j,images}}:{})};
  }
  throw Error('未知导入操作。');
 }
 access?.onRevoked(()=>{void serial(async()=>{for(const j of await read())if(j.url.startsWith('https://tcpquality.ibsgss.uk/'))await stop(j,'TQ 网站权限已撤销，正文未改动。',true);}).catch(()=>{});});
 chrome.tabs.onRemoved.addListener(tabId=>{void serial(async()=>{for(const j of await read())if(j.ownerTab===tabId||j.helperTab===tabId)await stop(j,'导入页面已关闭，正文未改动。',j.ownerTab===tabId);}).catch(()=>{});});
 chrome.tabs.onUpdated.addListener((tabId,change)=>{
  if(!change.url&&change.status!=='loading')return;
  void serial(async()=>{const pending=[];for(const j of await read()){
   if(j.helperTab!==tabId)continue;
   const leftURL=change.url&&change.url!==j.url&&change.url!=='about:blank';
   const leftDocument=j.helperDocument&&Object.hasOwn(change,'documentId')&&change.documentId!==j.helperDocument;
   if(leftURL||leftDocument)await stop(j,'报告页面已离开报告，已停止导入。');
   else if(change.status==='loading'&&j.helperDocument&&!probes.has(j.id)){const probe={cancel:()=>{}};probes.set(j.id,probe);pending.push({j,probe});}
  }return pending;}).then(pending=>Promise.all(pending.map(async({j,probe})=>{
   // Probe latency must not hold the mutation queue or imply departure.
   if(probes.get(j.id)!==probe)return;
   const present=await helperAlive(j,probe);
   await serial(async()=>{
    if(probes.get(j.id)!==probe)return;probes.delete(j.id);
    const current=(await read()).find(x=>x.id===j.id&&x.helperTab===j.helperTab&&x.helperDocument===j.helperDocument&&x.expires===j.expires);
    if(current&&present===false)await stop(current,'报告页面已离开报告，已停止导入。');
   });
  }))).catch(()=>{});
 });
 return {message:async(m,s)=>{
  const result=await serial(()=>dispatch(m,s));
  // Release the helper before bounded image checks; keep report content out of storage.

  if(result?.imageCheck){
   const {job,images}=result.imageCheck;
   try{await send(job,{type:'nq:images',url:job.url,images:await checkImages(images)});}catch{}
   return {inserted:true};
  }
  return result;
 }};
}
