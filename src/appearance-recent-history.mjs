import {flowBackupSend} from './backup-site-client.mjs';
import {RECENT_HISTORY_KEY,recentPostId,recentEntries,recentTime} from './recent-history-core.mjs';
import {flowIcon} from './appearance-dom.mjs';
export function recentDocumentAccount(doc){
 const sidebar=doc.querySelector('#nsk-right-panel-container');if(!sidebar)return null;
 const link=sidebar.querySelector('.user-card .Username[href],.user-card .user-name a[href],.user-card .user-info a[href^="/space/"]');
 if(link){try{const u=new URL(link.getAttribute('href'),doc.location.href),id=u.pathname.match(/^\/space\/([1-9]\d*)\/?$/)?.[1];if(u.origin===doc.location.origin&&Number.isSafeInteger(Number(id)))return id;}catch{}return null;}
 return sidebar.querySelector('a[href="/signIn.html"],a[href="https://www.nodeseek.com/signIn.html"],a[href="https://nodeseek.com/signIn.html"]')?'guest':null;
}
export function recentDocumentPost(doc){
 const postId=recentPostId(doc.location.href,doc.location.origin),heading=doc.querySelector('.nsk-post .post-title h1,.nsk-post h1');
 const content=doc.querySelector('.nsk-post .post-content');
 if(!postId||!heading||!content||!heading.textContent.trim())return null;
 const canonical=heading.querySelector('a[href]');if(canonical&&recentPostId(canonical.getAttribute('href'),doc.location.origin)!==postId)return null;
 return {postId,title:(canonical||heading).textContent.replace(/\s+/g,' ').trim(),heading,content};
}
export function appearanceRecentHistory(doc,{send=message=>flowBackupSend(message),onPreview=null,now=Date.now,topLevel=doc.defaultView===doc.defaultView?.top,shown=node=>node.getClientRects().length>0&&node.ownerDocument.defaultView.getComputedStyle(node).visibility!=='hidden'}={}){
 const win=doc.defaultView;
 const cardRows=new Map();
 let visitFrame=null;
 const paintObserver=new win.MutationObserver(()=>{if(!doc.documentElement?.hasAttribute('data-flow-userscript-prepaint')){paintObserver.disconnect();scheduleVisit();}});
 let enabled=false,account=null,generation=0,revision=-1,entries=[],card=null,list=null,more=null,modal=null,modalList=null,input=null,count=null,clear=null,scroll=null,returnFocus=null,previewDoc=null,seen=new WeakMap(),error=false,loading=false;
 const node=(tag,cls,text)=>{const n=doc.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
 const button=(label,cls,action)=>{const n=node('button',cls,label);n.type='button';n.addEventListener('click',action);return n;};
 function live(token,id){return enabled&&generation===token&&account===id&&recentDocumentAccount(doc)===id&&doc.documentElement.hasAttribute('data-flow-style');}
 function link(entry,withTime=false){
  const a=node('a','flow-recent-link'),title=node('span',withTime?'flow-recent-full-title':'flow-recent-short-title',entry.title);a.href='/post-'+entry.postId+'-1';a.append(title);
  if(withTime){const t=recentTime(entry.visitedAt,now()),time=node('time','flow-recent-time',t.short);time.dateTime=new Date(entry.visitedAt).toISOString();time.setAttribute('aria-label','查看于 '+t.full);a.append(time);}
  return a;
 }
 function renderModal(resetScroll=false){
  if(!modal)return;const position=scroll.scrollTop,query=input.value.trim().toLocaleLowerCase(),matches=entries.filter(e=>e.title.toLocaleLowerCase().includes(query));
  count.textContent=query?matches.length+' 条匹配':'最近 '+entries.length+' 条';clear.hidden=!input.value;modalList.replaceChildren();
  for(const entry of matches){const item=node('li');item.append(link(entry,true));modalList.append(item);}
  if(!matches.length){const item=node('li','flow-recent-empty'),title=error?'最近查看暂时无法加载':query?'没有找到相关标题':'还没有查看记录';item.append(node('strong',null,title),node('p',null,error?'稍后重新打开试试。':query?'试试更短的关键词，或清空搜索。':'查看过的帖子会显示在这里。'));modalList.append(item);}
  scroll.scrollTop=resetScroll?0:position;
 }
 function render(){
  if(list){
   const visible=entries.slice(0,5),wanted=new Set(visible.map(e=>e.postId));
   for(const [id,item]of cardRows)if(!wanted.has(id)){item.remove();cardRows.delete(id);}
   list.querySelector('.flow-recent-card-empty')?.remove();
   visible.forEach((entry,index)=>{
    let item=cardRows.get(entry.postId);
    if(!item){item=node('li','flow-recent-row');const anchor=link(entry);item.append(anchor);
     if(typeof onPreview==='function'){anchor.removeAttribute('title');const preview=button('预览','flow-preview-trigger flow-recent-preview',()=>onPreview(anchor.href,anchor.textContent,preview));preview.setAttribute('aria-haspopup','dialog');item.append(preview);}
     cardRows.set(entry.postId,item);
    }
    const anchor=item.querySelector('a');if(anchor.textContent!==entry.title)anchor.firstElementChild.textContent=entry.title;
    item.querySelector('button')?.setAttribute('aria-label','预览：'+entry.title);
    if(list.children[index]!==item)list.insertBefore(item,list.children[index]||null);
   });
   if(!entries.length)list.append(node('li','flow-recent-card-empty',error?'最近查看暂时无法加载':loading?'正在读取…':'还没有查看记录'));
  }
  renderModal();
 }
 function accept(data){
  if(!data||!Number.isSafeInteger(data.revision)||data.revision<revision||!Array.isArray(data.entries))return;
  revision=data.revision;entries=recentEntries(data.entries,now());error=false;loading=false;render();
 }
 async function reload(){
  if(!enabled||!account)return;const token=generation,id=account;
  try{const result=await send({type:'recent-history:get',account:id});if(!live(token,id))return;if(!result?.ok)throw Error('recent_load');accept(result.data);}
  catch{if(live(token,id)){loading=false;error=true;render();}}
 }
 function scheduleVisit(){if(enabled&&visitFrame===null)visitFrame=win.requestAnimationFrame(()=>{visitFrame=null;visit();});}
 function visit(){
  if(!enabled||!account||doc.visibilityState==='hidden'||doc.prerendering||!doc.documentElement.hasAttribute('data-flow-style'))return;
  if(doc.documentElement.hasAttribute('data-flow-userscript-prepaint')){paintObserver.observe(doc.documentElement,{attributes:true,attributeFilter:['data-flow-userscript-prepaint']});return;}
  paintObserver.disconnect();
  const current=previewDoc||doc;
  if(current!==doc&&(!current.defaultView?.frameElement?.isConnected||!shown(current.defaultView.frameElement)))return;
  if(recentDocumentAccount(doc)!==account||recentDocumentAccount(current)!==account)return;
  const value=recentDocumentPost(current);if(!value||!shown(value.heading)||!shown(value.content)){seen.delete(current);return;}
  const key=account+'|'+value.postId;if(seen.get(current)===key)return;seen.set(current,key);
  const token=generation,id=account,entry={postId:value.postId,title:value.title,visitedAt:now()};
  void Promise.resolve().then(()=>live(token,id)?send({type:'recent-history:put',account:id,entry}):null).then(result=>{
   if(!live(token,id))return;if(!result?.ok)throw Error('recent_save');accept(result.data);
  }).catch(()=>{if(live(token,id)){error=true;loading=false;render();}});
 }
 function close(){if(modal?.open)modal.close();}
 function open(){
  if(!enabled||modal?.open)return;returnFocus=doc.activeElement;
  modal=node('dialog','flow-recent-dialog');modal.id='flow-recent-dialog';modal.dataset.flowOwned='';modal.setAttribute('aria-labelledby','flow-recent-dialog-title');
  const header=node('header','flow-recent-heading'),title=node('h2',null,'最近查看');title.id='flow-recent-dialog-title';count=node('span','flow-recent-count');count.setAttribute('role','status');count.setAttribute('aria-live','polite');
  const dismiss=button('','flow-recent-close',close);dismiss.setAttribute('aria-label','关闭最近查看');dismiss.append(flowIcon(doc,'close'));header.append(title,count,dismiss);
  const search=node('label','flow-recent-search');input=node('input');input.type='search';input.placeholder='搜索帖子标题';input.setAttribute('aria-label','搜索最近查看的帖子标题');input.autocomplete='off';
  clear=button('','flow-recent-clear',()=>{input.value='';renderModal(true);input.focus();});clear.setAttribute('aria-label','清空搜索');clear.append(flowIcon(doc,'close'));search.append(flowIcon(doc,'search'),input,clear);input.addEventListener('input',()=>renderModal(true));
  scroll=node('div','flow-recent-scroll');const columns=node('div','flow-recent-columns'),timeLabel=node('span',null,'最近打开时间');columns.setAttribute('aria-hidden','true');columns.append(node('span',null,'帖子标题'),timeLabel);
  modalList=node('ul','flow-recent-history-list');modalList.setAttribute('aria-label','最近查看的帖子，标题后是最近打开时间');scroll.append(columns,modalList);modal.append(header,search,scroll);doc.body.append(modal);
  let outsideDown=false;const outside=e=>{const r=modal.getBoundingClientRect();return e.target===modal&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom);};
  modal.addEventListener('pointerdown',e=>{outsideDown=outside(e);});modal.addEventListener('pointerup',e=>{if(outsideDown&&outside(e))close();outsideDown=false;});modal.addEventListener('pointercancel',()=>{outsideDown=false;});
  modal.addEventListener('keydown',e=>{if(e.key==='Escape')e.stopPropagation();});
  modal.addEventListener('close',()=>{modal.remove();modal=null;modalList=input=count=clear=scroll=null;if(returnFocus?.isConnected)returnFocus.focus({preventScroll:true});returnFocus=null;},{once:true});
  renderModal(true);modal.showModal();void reload();
 }
 function create(){
  card=node('section','flow-recent-card');card.dataset.flowOwned='';card.setAttribute('aria-labelledby','flow-recent-title');
  const header=node('div','flow-recent-card-heading'),title=node('h2',null,'最近查看');title.id='flow-recent-title';more=button('查看更多','flow-recent-more',open);more.setAttribute('aria-haspopup','dialog');more.setAttribute('aria-controls','flow-recent-dialog');const arrow=node('span',null,'›');arrow.setAttribute('aria-hidden','true');more.append(arrow);header.append(title,more);list=node('ul','flow-recent-short-list');card.append(header,list);render();
 }
 function reset(){
  if(visitFrame!==null)win.cancelAnimationFrame(visitFrame);visitFrame=null;paintObserver.disconnect();
  enabled=false;account=null;generation++;revision=-1;entries=[];loading=false;error=false;seen=new WeakMap();previewDoc=null;
  close();if(modal){modal.remove();modal=null;}card?.remove();card=list=more=null;cardRows.clear();
 }
 function sync(active=true){
  const sidebar=doc.querySelector('#nsk-right-panel-container'),id=active&&topLevel?recentDocumentAccount(doc):null;
  if(!active||!topLevel||!sidebar||!id){if(enabled||card)reset();return;}
  if(!enabled||id!==account){reset();enabled=true;account=id;loading=true;create();void reload();}
  const hot=sidebar.querySelector('.flow-hot-ranking');
  if(hot){if(hot.nextElementSibling!==card)hot.after(card);}else if(card.parentNode!==sidebar)sidebar.append(card);
  scheduleVisit();
 }
 function visibility(){if(doc.visibilityState!=='hidden'&&enabled){sync();void reload();}}
 doc.addEventListener('visibilitychange',visibility);
 return {sync,reset,changed(){if(enabled)void reload();},previewChanged(child){previewDoc=child;scheduleVisit();},destroy(){reset();doc.removeEventListener('visibilitychange',visibility);}};
}
