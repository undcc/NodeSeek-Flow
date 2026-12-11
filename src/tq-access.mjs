const TQ_ORIGIN='https://tcpquality.ibsgss.uk/*';
const TQ_SCRIPTS=[
 {id:'flow-tq-native',matches:['https://tcpquality.ibsgss.uk/r/*'],js:['tq-site-native.js'],world:'MAIN',runAt:'document_start',allFrames:false,persistAcrossSessions:false},
 {id:'flow-tq-bridge',matches:['https://tcpquality.ibsgss.uk/r/*'],js:['nq-site.js'],css:['nq-site.css'],world:'ISOLATED',runAt:'document_start',allFrames:false,persistAcrossSessions:false}
];
export function tqAccessService(chrome){
 if(!chrome.permissions?.contains||!chrome.scripting?.registerContentScripts)return null;
 const permission={origins:[TQ_ORIGIN]},isTq=url=>url.startsWith('https://tcpquality.ibsgss.uk/');
 const firefox=!!chrome.runtime.getManifest().browser_specific_settings?.gecko;
 const allowed=()=>chrome.permissions.contains(permission);
 let registration=Promise.resolve();const revoked=new Set();
 const serialize=fn=>{const result=registration.catch(()=>{}).then(fn);registration=result;return result;};
 async function requireAccess(url){if(isTq(url)&&!await allowed())throw Error('请先授权 TQ 网站访问，再次点击导入。');}
 async function prepare(url){
  if(!isTq(url))return;
  await serialize(async()=>{
   await requireAccess(url);
   const installed=await chrome.scripting.getRegisteredContentScripts({ids:TQ_SCRIPTS.map(s=>s.id)});
   const missing=TQ_SCRIPTS.filter(s=>!installed.some(i=>i.id===s.id));
   if(missing.length)await chrome.scripting.registerContentScripts(missing);
   await requireAccess(url);
  });
 }
 chrome.permissions.onRemoved.addListener(()=>{
  void serialize(async()=>{
   if(await allowed())return;
   for(const fn of revoked)fn();
   const installed=await chrome.scripting.getRegisteredContentScripts({ids:TQ_SCRIPTS.map(s=>s.id)});
   if(installed.length)await chrome.scripting.unregisterContentScripts({ids:installed.map(s=>s.id)});
  }).catch(()=>{});
 });
 async function openAuthorization(){
  const url=chrome.runtime.getURL('tq-auth.html');
  const tabs=chrome.runtime.getContexts?(await chrome.runtime.getContexts({contextTypes:['TAB'],documentUrls:[url]})).map(context=>({id:context.tabId,windowId:context.windowId,incognito:context.incognito})):await chrome.tabs.query({url});
  const existing=tabs.find(tab=>!tab.incognito&&Number.isInteger(tab.windowId));
  if(existing){await chrome.tabs.update(existing.id,{active:true});await chrome.windows.update(existing.windowId,{focused:true});}
  else await chrome.windows.create({url,type:'popup',width:440,height:310});
  return {ready:false,message:'请在授权窗口中允许访问，然后再次点击导入。'};
 }
 function message(m,s){
  const preview=s?.url==='about:blank'&&s.frameId>0&&typeof s.documentId==='string'&&!!s.documentId&&['https://www.nodeseek.com','https://nodeseek.com'].includes(s.origin);
  // Import separately verifies the exact preview document and account.
  if(s?.id!==chrome.runtime.id||!Number.isInteger(s.tab?.id)||s.tab.incognito||!preview&&!/^https:\/\/(?:www\.)?nodeseek\.com\//.test(s.url||''))throw Error('授权来源不可用。');
  if(m.type==='tq:access')return allowed().then(granted=>({granted}));
  if(m.type!=='tq:request'||!isTq(nqReportURL(m.url)))throw Error('授权目标不可用。');
  if(firefox)return allowed().then(granted=>granted?{ready:true}:openAuthorization());
  // Keep the request in the message's user-gesture turn.
  let request;
  try{request=chrome.permissions.request(permission);}catch{return openAuthorization();}
  return request.then(granted=>({ready:false,granted,message:granted?'已授权，请再次点击导入。':'未获得 TQ 网站权限，链接和正文已保留。'}),openAuthorization);
 }
 return {message,prepare,require:requireAccess,onRevoked:fn=>revoked.add(fn)};
}
