import {RELEASE_NOTES} from './release-notes.mjs';
import {noticeSnapshot,noticeItems,compareReleaseVersions} from './update-notice-core.mjs';
const escapeNotice=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const itemMarkup=items=>items.map(item=>`<li><strong>${escapeNotice(item.title)}</strong>${item.detail?`<p>${escapeNotice(item.detail)}</p>`:''}</li>`).join('');
const historyMarkup=items=>{
 const groups=[];
 for(const item of items){
  if(!groups.length||groups.at(-1).title!==item.group)groups.push({title:item.group,items:[]});
  groups.at(-1).items.push(item);
 }
 return groups.map(({title,items})=>{
  const label=title?escapeNotice(title):'';
  const heading=label?`<h3 class="flow-version-group-title" data-group="${label}">${label}</h3>`:'';
  return `${heading}<ul>${itemMarkup(items)}</ul>`;
 }).join('');
};
export function updateNoticeUI(document,{request,version,popupMode=false,releases=RELEASE_NOTES}){
 const window=document.defaultView;
 const failedReads=new WeakMap();
 let data=noticeSnapshot(releases,version,null),display=[],alive=true,epoch=0,controller,historyController,panel,keepOpen=false,autoConsumed=false;
 const selected=()=>data.unread.length?data.unread:data.history.filter(e=>e.announce&&compareReleaseVersions(e.version,version)===0).map(e=>e.version);
 async function load(){try{const next=await request({type:'update-notice:get'});if(alive&&next?.version===version&&Array.isArray(next.unread)){data={...data,unread:next.unread};display=selected();}}catch{/* Settings and local history remain available. */}}
 function header(){
  const items=noticeItems(data.history,display);
  if(!items.length)return `<span class="version">${escapeNotice(version)}</span>`;
  return `<div class="flow-update-notice"><button class="flow-update-trigger" type="button" aria-label="版本 ${escapeNotice(version)}，查看更新内容" aria-haspopup="dialog" aria-expanded="false" popovertarget="flow-update-panel"><span class="version">${escapeNotice(version)}</span></button>
   <section id="flow-update-panel" class="flow-update-panel" popover="auto" role="dialog" aria-modal="false" aria-labelledby="flow-update-title">
    <div class="flow-update-heading"><h2 id="flow-update-title">${escapeNotice(version)} 更新内容</h2><a class="flow-update-more" href="${popupMode?'options.html#versions':'#versions'}"${popupMode?' target="_blank" rel="noopener"':''}>查看更多</a><button class="flow-update-close" type="button" popovertarget="flow-update-panel" popovertargetaction="hide" aria-label="关闭更新说明"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5 5 10 10M15 5 5 15"/></svg></button></div>
    <ul class="flow-update-list">${itemMarkup(items)}</ul><p class="flow-update-error" role="status" hidden></p>
   </section></div>`;
 }
 function history(){
  return `<section id="field-versionHistory" class="group flow-version-history" aria-label="版本更新记录"><div class="group-title"><h2>更新记录</h2></div>${data.history.map(entry=>{
   const current=compareReleaseVersions(entry.version,version)===0;
   const date=entry.date?escapeNotice(entry.date):'';
   return `<details class="flow-version-entry" data-release-version="${escapeNotice(entry.version)}" ${current?'open':''}>
    <summary>
     <span class="flow-version-number">${escapeNotice(entry.version)}</span>
     ${current?'<span class="flow-version-current">当前版本</span>':''}
     ${date?`<time datetime="${date}" title="定版日期">${date}</time>`:''}
     <svg viewBox="0 0 16 16" aria-hidden="true"><path d="m5 6 3 3 3-3"/></svg>
    </summary>
    ${historyMarkup(entry.items)}
   </details>`;
  }).join('')}<p class="flow-update-error" role="status" hidden></p></section>`;
 }
 function readFeedback(host,failed=[]){
  if(!alive||!host.isConnected)return;
  const pending=[...new Set([...(failedReads.get(host)||[]),...failed])].filter(v=>data.unread.includes(v));failedReads.set(host,pending);
  const error=host.querySelector('.flow-update-error');if(error){error.hidden=!pending.length;error.textContent=pending.length?'未能保存已读状态，下次打开可重试。':'';}
 }
 async function mark(versions,host){
  readFeedback(host);
  const pending=versions.filter(v=>data.unread.includes(v));if(!pending.length)return;
  try{const next=await request({type:'update-notice:read',versions:pending});if(alive&&next?.version===version){data={...data,unread:next.unread};readFeedback(host);}}
  catch{readFeedback(host,pending);}
 }
 function beforeRender(){
  keepOpen=Boolean(panel?.isConnected&&panel.matches(':popover-open'));
  epoch++;controller?.abort();historyController?.abort();panel=null;
 }
 function mountHistory(root){
  historyController?.abort();historyController=new window.AbortController();
  const host=root?.querySelector('.flow-version-history');if(!host)return;
  for(const entry of host.querySelectorAll('.flow-version-entry')){
   const viewed=()=>window.requestAnimationFrame(()=>{if(alive&&entry.isConnected&&entry.open&&document.visibilityState!=='hidden')void mark([entry.dataset.releaseVersion],host);});
   entry.addEventListener('toggle',viewed,{signal:historyController.signal});document.addEventListener('visibilitychange',viewed,{signal:historyController.signal});viewed();
  }
 }
 function mount(root){
  controller?.abort();controller=new window.AbortController();const options={signal:controller.signal};
  const host=root?.querySelector('.flow-update-notice'),button=host?.querySelector('.flow-update-trigger');panel=host?.querySelector('.flow-update-panel');
  mountHistory(root);if(!panel)return;
  const currentPanel=panel,currentEpoch=epoch;
  const position=()=>{if(!alive||!currentPanel.isConnected||!currentPanel.matches(':popover-open'))return;const a=button.getBoundingClientRect(),w=currentPanel.offsetWidth,h=currentPanel.offsetHeight;currentPanel.style.left=Math.max(8,Math.min(a.right-w,window.innerWidth-w-8))+'px';currentPanel.style.top=Math.max(8,Math.min(a.bottom+6,window.innerHeight-h-8))+'px';};
  currentPanel.addEventListener('toggle',event=>{
   if(!alive||!currentPanel.isConnected)return;
   const open=event.newState==='open';button.setAttribute('aria-expanded',String(open));keepOpen=open;
   if(open){autoConsumed=true;position();void mark(display,currentPanel);}
  },options);
  currentPanel.addEventListener('beforetoggle',event=>{if(event.newState==='open')window.requestAnimationFrame(position);},options);
  window.addEventListener('resize',position,options);window.addEventListener('scroll',position,{...options,capture:true});
  if(keepOpen||popupMode&&!autoConsumed&&data.unread.length){window.requestAnimationFrame(()=>{if(alive&&epoch===currentEpoch&&currentPanel.isConnected&&typeof currentPanel.showPopover==='function'){currentPanel.showPopover({source:button});position();}});}
 }
 function dispose(){alive=false;epoch++;controller?.abort();historyController?.abort();}
 return {load,header,history,beforeRender,mount,mountHistory,dispose};
}
