import {terminalMeasureFilter} from './terminal-measure.mjs';
import {userTagSourceView} from './user-tag-sources-view.mjs';
import {userTagSourceFor} from './user-tag-sources-context.mjs';
import {flowBackupSend} from './backup-site-client.mjs';
import {userTagsDraft} from './user-tags-draft.mjs';
import {tagUserId,tagAvatar,tagStoredEntry} from './user-tags-core.mjs';
import {levelUserId,messageNameSelector,messageNamePeer} from './appearance-user-levels.mjs';
import {flowIcon,showFlowScrollLockedDialog} from './appearance-dom.mjs';
let tagsAccountSequence=0;
export function userTagsAccount(doc){
 if(!doc.defaultView||doc.defaultView.document!==doc)return null;
 // Keep both account checks rooted at their native panels.
 const selector=' .user-card:not(.hover-user-card) .Username[href]';
 const links=[...doc.querySelectorAll('#nsk-right-panel-container'+selector),...doc.querySelectorAll('#left-slide-panel'+selector)];
 if(links.length){const ids=links.map(a=>levelUserId(a.href,doc.location.href));return ids.every(id=>tagUserId(id)&&id===ids[0])?ids[0]:null;}
 if(doc.querySelector('#nsk-right-panel-container a[href="/signIn.html"]')||doc.querySelector('#left-slide-panel a[href="/signIn.html"]'))return 'guest';
 // Full profiles have no account card. Read only the existing native login UID.
 const win=doc.defaultView,id='tags-account-'+(++tagsAccountSequence);let account=null;
 const receive=e=>{try{const r=JSON.parse(e.detail);if(r.id===id&&r.ok&&(tagUserId(r.account)||r.account==='guest'))account=r.account;}catch{}};
 doc.addEventListener('flow-profile-native-result',receive);
 try{doc.dispatchEvent(new win.CustomEvent('flow-profile-native-command',{detail:JSON.stringify({id,op:'account',path:win.location.pathname})}));}finally{doc.removeEventListener('flow-profile-native-result',receive);}
 return account;
}
export function appearanceUserTags(doc,{PageObserver=doc.defaultView.MutationObserver,send=message=>flowBackupSend(message),topLevel=doc.defaultView===doc.defaultView?.top,closeProfile=()=>{}, onTagsChanged=()=>{}}={}){
 const sourceView=userTagSourceView(doc,tagIcon);
 const win=doc.defaultView,anchors=new Map(),actions=new Map();
 const selector='.post-list-item .info-author a[href],.post-list-item a.info-author[href],.post-list-item .info-last-commenter a[href],.nsk-content-meta-info .author-info a[href],.nsk-content-meta-info a.author-name[href],[data-flow-profile-card] .Username[href]';
 let enabled=false,account=null,route='',readAgain=false,epoch=0,revision=-1,entries=new Map(),ready=false,loadError=false,readJob=null,nav=null,launcher=null,manager=null,managerReturn=null,query='',search=null,list=null,count=null,status=null,scheduled=false;
 const make=(tag,cls,text)=>{const n=doc.createElement(tag);if(cls)n.className='flow-ut-'+cls;if(text!==undefined)n.textContent=text;return n;};
 const owned=n=>{n.dataset.flowOwned='';n.dataset.flowUserTags='';return n;};
 const button=(text,cls,action)=>{const n=make('button',cls,text);n.type='button';n.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();action(n);});return n;};
 function tagIcon(){const svg=flowIcon(doc,'pen');svg.firstChild.setAttribute('d','M20 13 13 20a2 2 0 0 1-2.8 0L3 12.8V3h9.8l7.2 7.2a2 2 0 0 1 0 2.8Z M7.5 6.5a1 1 0 1 0 0 2 1 1 0 0 0 0-2');return svg;}
 const live=(token=epoch,owner=account)=>enabled&&token===epoch&&owner===account&&userTagsAccount(doc)===owner&&doc.documentElement.hasAttribute('data-flow-style');
 const current=id=>entries.get(id);
 const labels=id=>ready&&account!=='guest'?(current(id)?.tags||[]):[];
 function person(anchor,profile=false){
  const uid=profile?levelUserId(win.location.href,win.location.href):levelUserId(anchor.href,win.location.href);if(!uid)return null;
  const name=(profile?[...anchor.childNodes].filter(n=>n.nodeType===3).map(n=>n.textContent).join(''):anchor.textContent).trim();if(!name||name.length>100)return null;
  const img=anchor.closest('.post-list-item,.content-item,[data-flow-profile-card],.head-container')?.querySelector('img.avatar-normal,img.avatar,.avatar img');
  return {uid,name,avatar:tagAvatar(img?.currentSrc||img?.src)};
 }
 function avatar(p){const span=make('span','avatar',p.name?.slice(0,1)||'?');span.setAttribute('aria-hidden','true');const src=tagAvatar(p.avatar);if(src){const img=doc.createElement('img');img.src=src;img.alt='';img.referrerPolicy='same-origin';img.addEventListener('error',()=>img.remove(),{once:true});span.append(img);}return span;}
 function bestPerson(p){for(const r of anchors.values())if(r.person.uid===p.uid&&r.anchor.isConnected)return {...p,...r.person};return p;}
 function chip(text){const badge=make('span','chip');badge.append(tagIcon(),make('span',null,text));return badge;}
 const keyFor=(place,uid)=>place+':'+uid;
 const drafts=new Map(),rows=new Map();
 function badges(tags,place){
  if(!place||account==='guest')return tags.map(chip);
  const items=tags.map(text=>{const slot=make('span','slot');slot.append(chip(text));return slot;});
  if(place==='row'&&tags.length<5){const reserve=make('span','add-slot');reserve.classList.add('flow-ut-reserve');reserve.setAttribute('aria-hidden','true');items.push(reserve);}return items;
 }
 function showLine(host,p,place){
  const state=drafts.get(keyFor(place,p.uid)),values=labels(p.uid);
  if(state){if(host.firstChild!==state.line)host.replaceChildren(state.line);host.tagSignature=null;return;}
  const key=JSON.stringify([values,place]);
  if(host.tagSignature!==key){host.replaceChildren(...badges(values,place));host.tagSignature=key;}
 }
 function controls(host,p,place){
  const replace=control=>host.replaceChildren(control,...[...host.children].filter(n=>n.hasAttribute('data-flow-toolbar-extra')));
  const state=drafts.get(keyFor(place,p.uid));
  if(state){if(host.firstChild!==state.tools)replace(state.tools);return;}
  let edit=host.firstElementChild;
  if(!edit?.matches('button')){const row=place==='row';edit=button(row?'编辑':'编辑用户标签',row?'row-edit':'tag-action',()=>begin(host.tagPerson,place,host));if(row)edit.setAttribute('aria-label','编辑 '+p.name+' 的用户标签');else edit.prepend(tagIcon());replace(edit);}
  edit.disabled=account==='guest';host.tagPerson=p;
 }
 function paintAnchors(){
  const found=new Map(),targets=new Map(),present=new Set();
  for(const a of doc.querySelectorAll(selector)){if(a.querySelector('img')||a.closest('.signature,.post-content,.md-editor,[contenteditable]'))continue;const p=person(a);if(p)found.set(a,{person:p,place:a.closest('[data-flow-profile-card]')?'card':''});}
  if (/^\/notification\/?$/.test(win.location.pathname) && ready) {
   for (const anchor of doc.querySelectorAll(messageNameSelector)) {
    const uid = messageNamePeer(anchor);
    const saved = uid && current(uid);
    if (saved?.tags.length) found.set(anchor,{person:saved,place:'',messageList:anchor.matches('.name')});
   }
  }
  const heading=doc.querySelector('.head-container h1.username');if(heading){const p=person(heading,true);if(p)found.set(heading,{person:p,place:'profile'});}
  for(const [a,r]of anchors)if(!found.has(a)||found.get(a).person.uid!==r.person.uid){r.host?.remove();anchors.delete(a);}
  for(const [a,data]of found){
   const {person:p,place}=data;let r=anchors.get(a);if(!r){r={anchor:a,host:null};anchors.set(a,r);}r.person=p;
   if(place){present.add(keyFor(place,p.uid));const container=place==='card'?a.closest('[data-flow-profile-card]'):a.closest('.head-container');targets.set(container,{person:p,place});}
   if(!labels(p.uid).length&&!place){r.host?.remove();r.host=null;continue;}
   if(!r.host){r.host=owned(make('span','inline'));r.host.setAttribute('aria-label','私人标签');}
   showLine(r.host,p,place);
   if(data.messageList){if(a.lastElementChild!==r.host)a.append(r.host);}
   else if(place==='profile'){const level=a.querySelector(':scope>.flow-user-level'),role=a.querySelector(':scope>.role-tag');if(level){if(level.nextElementSibling!==r.host)level.after(r.host);}else if(r.host.parentNode!==a||r.host.nextElementSibling!==role)a.insertBefore(r.host,role);}
   else{const after=a.nextElementSibling?.matches('.flow-user-level')?a.nextElementSibling:a;if(after.nextElementSibling!==r.host)after.after(r.host);}
  }
  for(const [key,s]of drafts)if(s.place!=='row'&&!present.has(key))drafts.delete(key);
  for(const [container,r]of actions)if(!targets.has(container)||targets.get(container).person.uid!==r.person.uid){r.row.remove();r.source?.remove();container.removeAttribute('data-flow-tag-editing');actions.delete(container);}
  for(const [container,t]of targets){
   let r=actions.get(container);if(!r){r={row:owned(make('div','profile-tools')),person:t.person};actions.set(container,r);}r.person=t.person;
   if(t.place==='profile'){if(r.row.parentNode!==container)container.append(r.row);}else{const head=container.querySelector('.user-head');if(head&&head.nextElementSibling!==r.row)head.after(r.row);}
   const editing=drafts.has(keyFor(t.place,t.person.uid));container.toggleAttribute('data-flow-tag-editing',editing);
   controls(r.row,t.person,t.place);
  }
 }
 function paintSource(r,p){
  if(drafts.has(keyFor('row',p.uid))){r.source?.remove();r.source=null;r.sourceSignature=null;return;}
  if(!r.source)r.source=owned(make('div','source'));
  const entry=current(p.uid),signature=JSON.stringify(entry);
  if(r.sourceSignature!==signature){const open=r.source.querySelector('details')?.open;r.source.replaceChildren();const view=sourceView.records(entry);if(view){view.open=!!open;r.source.append(view);}r.sourceSignature=signature;}
  if(r.source.parentNode!==r.row)r.row.append(r.source);
 }
 function mount(){if(!topLevel)return;const menu=doc.querySelector('#nsk-head .nav-menu');if(!menu)return;if(!nav){nav=menu.querySelector('[data-flow-header-shell=ut]');if(nav){delete nav.dataset.flowHeaderShell;launcher=nav.querySelector('button');launcher.disabled=false;launcher.removeAttribute('title');launcher.dataset.flowTip='用户标签';launcher.dataset.flowTipMaxWidth='900';launcher.addEventListener('click',openManager);}else{nav=owned(make('li','nav'));launcher=button('','launcher',openManager);launcher.append(tagIcon(),make('span',null,'用户标签'));launcher.setAttribute('aria-label','用户标签');launcher.removeAttribute('title');launcher.dataset.flowTip='用户标签';launcher.dataset.flowTipMaxWidth='900';launcher.setAttribute('aria-haspopup','dialog');nav.append(launcher);}}if(nav.parentNode!==menu)menu.append(nav);}
 function renderManager(){
  if(!manager)return;
  list.setAttribute('aria-busy',String(!ready&&!loadError&&account!=='guest'));
  const visibleEntries=new Map([...entries].filter(([,e])=>e.tags.length));
  // A row removed in another tab can still cancel or resolve its local conflict.
  for(const s of drafts.values())if(s.place==='row'&&!visibleEntries.has(s.person.uid))visibleEntries.set(s.person.uid,s.person);
  const all=[...visibleEntries.values()].map(bestPerson).sort((a,b)=>b.updatedAt-a.updatedAt||a.uid.localeCompare(b.uid));
  const q=query.trim().toLocaleLowerCase(),found=all.filter(e=>(e.name+' '+(e.tags||[]).join(' ')).toLocaleLowerCase().includes(q));
  count.textContent=String([...entries.values()].filter(e=>e.tags.length).length);status.textContent=q?'找到 '+found.length+' 位成员':'';status.hidden=!q;
  const matched=new Set(found.map(p=>p.uid));for(const [id,r] of rows)if(!matched.has(id)){r.row.remove();rows.delete(id);}
  if(!ready||!found.length){const empty=make('div','empty');empty.append(tagIcon(),make('h3',null,account==='guest'?'登录后使用用户标签':loadError?'暂时无法读取标签':!ready?'正在读取…':q?'没有找到匹配的标签':'还没有用户标签'));
   if(loadError)empty.append(button('重新读取','button',()=>reload()));else if(q)empty.append(button('清空搜索','button',()=>{query='';search.value='';renderManager();search.focus();}));list.replaceChildren(empty);return;}
  list.querySelector('.flow-ut-empty')?.remove();
  for(const [i,p]of found.entries()){
   let r=rows.get(p.uid);if(!r){const row=make('article','member-row'),who=make('div','member-person'),link=make('a','member-link'),tools=make('span','row-tools'),line=make('div','member-tags'),name=make('strong',null,p.name);row.dataset.uid=p.uid;link.href=new URL('/space/'+p.uid,win.location.href).href;link.target='_blank';link.rel='noopener noreferrer';link.append(avatar(p),name);who.append(link,tools);row.append(who,line);r={row,tools,line,name,link};rows.set(p.uid,r);}
   if(r.name.textContent!==p.name)r.name.textContent=p.name;
   r.link.setAttribute('aria-label','打开 '+p.name+' 的个人主页（新标签页）');
   if(list.children[i]!==r.row)list.insertBefore(r.row,list.children[i]||null);controls(r.tools,p,'row');showLine(r.line,p,'row');paintSource(r,p);
  }
 }
 function accept(data){
  if(!data||!Number.isSafeInteger(data.revision)||data.revision<0||data.revision<revision||!Array.isArray(data.entries))return false;
  const next=new Map(data.entries.map(v=>{const e=tagStoredEntry(v,data.revision);return [e.uid,e];}));entries=next;revision=data.revision;ready=true;loadError=false;for(const s of drafts.values())s.load(current(s.person.uid));render();onTagsChanged();return true;
 }
 async function reload(){
  if(!live()||account==='guest')return;const token=epoch,owner=account;if(readJob)return readJob.promise;
  // A lost extension callback must not keep every later open waiting on one request.
  const job={};readJob=job;loadError=false;renderManager();
  const deadline=new Promise((_,reject)=>{
   const timer=win.setTimeout(()=>reject(Error('tags_timeout')),8000);
   job.clear=()=>win.clearTimeout(timer);
   job.cancel=()=>{job.clear();reject(Error('tags_stale'));};
  });
  job.promise=(async()=>{
   try{
    const r=await Promise.race([Promise.resolve().then(()=>send({type:'user-tags:get',account:owner})),deadline]);
    if(readJob!==job||!live(token,owner))return;
    if(!r?.ok)throw Error(r?.error||'tags_read');
    if(!accept(r.data)&&!ready)throw Error('tags_data');
   }catch{
    if(readJob===job&&live(token,owner)){loadError=true;for(const s of drafts.values())s.readError();renderManager();}
   }finally{
    job.clear();
    if(readJob===job){readJob=null;if(readAgain&&live(token,owner)){readAgain=false;void reload();}}
   }
  })();return job.promise;
 }
 function focusBack(target){if(target?.isConnected&&target.getClientRects().length)target.focus({preventScroll:true});else launcher?.focus({preventScroll:true});}
 function setupDialog(dialog,onClose){
  owned(dialog);doc.body.append(dialog);let outsideDown=false;const outside=e=>{const r=dialog.getBoundingClientRect();return e.target===dialog&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom);};
  dialog.addEventListener('pointerdown',e=>outsideDown=outside(e));dialog.addEventListener('pointercancel',()=>outsideDown=false);dialog.addEventListener('pointerup',e=>{if(outsideDown&&outside(e))dialog.close('cancel');outsideDown=false;});
  dialog.addEventListener('keydown',e=>{if(e.key==='Escape')e.stopPropagation();if(e.key!=='Tab')return;const nodes=[...dialog.querySelectorAll('a[href],button:not(:disabled),input:not(:disabled),summary')].filter(n=>!n.hidden&&(!n.closest('details:not([open])')||n.matches('summary'))&&n.getClientRects().length),first=nodes[0],last=nodes.at(-1);if(e.shiftKey&&doc.activeElement===first){e.preventDefault();last?.focus();}else if(!e.shiftKey&&doc.activeElement===last){e.preventDefault();first?.focus();}});
  dialog.addEventListener('close',()=>{onClose();dialog.remove();},{once:true});
 }
 function closeManager(){manager?.close();}
 function openManager(trigger){
  if(!live()||manager?.open)return;closeProfile();managerReturn=trigger||launcher;query='';
  const d=make('dialog','dialog flow-ut-manager');d.className='flow-ut-dialog flow-ut-manager';d.id='flow-ut-manager';d.setAttribute('aria-labelledby','flow-ut-manager-title');manager=d;
  const shell=make('div','drawer-shell'),header=make('header','heading'),title=make('h2',null,'用户标签 ');title.id='flow-ut-manager-title';count=make('span');title.append(count);const dismiss=button('','icon',closeManager);dismiss.setAttribute('aria-label','关闭用户标签');dismiss.append(flowIcon(doc,'close'));header.append(title,dismiss);
  const label=make('label','search');search=make('input');search.type='search';search.placeholder='搜索用户名或标签';search.setAttribute('aria-label','搜索用户名或标签');search.autocomplete='off';search.addEventListener('input',()=>{query=search.value;renderManager();});label.append(flowIcon(doc,'search'),search);status=make('p','search-status');status.setAttribute('role','status');status.setAttribute('aria-live','polite');list=make('div','user-list');shell.append(header,label,status,list);d.append(shell);
  title.tabIndex=-1;title.autofocus=true;
  setupDialog(d,()=>{if(manager===d){manager=null;rows.clear();list=search=count=status=null;}focusBack(managerReturn);});renderManager();showFlowScrollLockedDialog(d);title.focus({preventScroll:true});void reload();
 }
 const errorText=code=>({backup_generation_stale:'数据已恢复，请先保留输入内容，再刷新页面后编辑。','数据已恢复，请刷新当前页面后再编辑':'数据已恢复，请先保留输入内容，再刷新页面后编辑。','无法读取备份状态，请刷新页面':'无法读取备份状态，请先保留输入内容，再刷新页面。',tags_conflict:'标签已在其他页面更新，请取消后重新编辑。',tags_limit:'最多添加 5 个标签。',tags_value:'标签需为 1～24 字。',tags_duplicate:'这个标签已经添加了。',tags_capacity:'标签记录已达到本机容量上限。',tags_version:'标签数据版本不兼容，原数据已保留。',tags_data:'标签数据暂时无法读取，原数据已保留。',tags_stale:'页面已变化，本次未保存。',tags_source_reload:'来源数据已更新，请刷新页面后重新编辑。'}[code]||'保存失败，请重试；输入内容已保留。');
 function render(){paintAnchors();renderManager();}
 function end(s){
  const key=keyFor(s.place,s.person.uid);if(drafts.get(key)!==s)return;
  const tools=s.tools.parentNode;drafts.delete(key);render();
  if(tools?.isConnected)tools.querySelector('button')?.focus({preventScroll:true});else if(manager?.open)search.focus({preventScroll:true});
 }
 async function storeDraft(s,tags,sourceFrom){
  const token=epoch,owner=account;
  if(!live(token,owner)||drafts.get(keyFor(s.place,s.person.uid))!==s)throw Error('tags_stale');
  const r=await send({type:'user-tags:put',account:owner,person:s.person,tags,baseRevision:s.baseRevision,sourceFrom,sourceContext:s.sourceContext});
  if(!live(token,owner))return;
  if(!r?.ok){if(r?.error==='tags_conflict')void reload();throw Error(r?.code||r?.error||'tags_save');}
  accept(r.data);end(s);
 }
 function begin(p,place,host){
  if(!live()||account==='guest')return;
  const key=keyFor(place,p.uid);if(drafts.has(key))return;
  const s=userTagsDraft({doc,person:p,place,make,button,tagIcon,chip,errorText,onCancel:end,onSave:storeDraft,onRetry:()=>void reload()});
  s.sourceContext=userTagSourceFor(doc,host,p,place);
  drafts.set(key,s);if(ready)s.load(current(p.uid));else if(loadError)s.readError();
  render();s.focus();if(!ready)void reload();
 }
 const leaveBlank=e=>{const pointer=e.type==='pointerdown',input=pointer?doc.activeElement:e.target;
  if(input?.matches('.flow-ut-field input'))for(const s of drafts.values())s.leaveBlank(input,pointer?e.target:e.relatedTarget);
 };
 doc.addEventListener('pointerdown',leaveBlank,true);doc.addEventListener('focusout',leaveBlank);
 function schedule(){if(scheduled||!enabled)return;scheduled=true;win.queueMicrotask(()=>{scheduled=false;if(enabled)sync();});}
 const observer=new PageObserver(records=>{const measuring=terminalMeasureFilter();if(records.some(r=>{if(measuring(r))return false;const el=r.target.nodeType===1?r.target:r.target.parentElement;if(el?.closest('[data-flow-user-tags],.flow-user-level,.md-editor,textarea,[contenteditable]'))return false;if(el?.closest('.nsk-notification') && (el.matches(messageNameSelector) || el.closest('.talk-list>a[href],.app-title') || [...r.addedNodes,...r.removedNodes].some(n=>n.nodeType===1 && (n.matches('.talk-list,.app-title')||n.querySelector('.talk-list,.app-title,.talk-item')))))return true;return el?.closest('#nsk-head,.user-card,.head-container,.post-list-item,.nsk-content-meta-info')||[...r.addedNodes,...r.removedNodes].some(n=>n.nodeType===1&&(n.matches?.('#nsk-head,#nsk-frame,.flow-user-level,.hover-user-card,.head-container,.post-list-item,.content-item')||n.querySelector?.(selector)));}))schedule();});
 function reset(){
  epoch++;enabled=false;account=null;route='';readAgain=false;revision=-1;entries=new Map();ready=false;loadError=false;readJob?.cancel();readJob=null;observer.disconnect();
  for (const copy of doc.querySelectorAll('.flow-message-dialog-background .flow-ut-inline')) copy.remove();
  drafts.clear();rows.clear();const m=manager;manager=null;if(m){if(m.open)m.close();m.remove();}list=search=count=status=null;
  nav?.remove();nav=launcher=null;for(const r of anchors.values())r.host?.remove();anchors.clear();for(const [container,r]of actions){r.row.remove();r.source?.remove();container.removeAttribute('data-flow-tag-editing');}actions.clear();
 }
 function sync(on=true){
  const next=on&&doc.documentElement.hasAttribute('data-flow-style')?userTagsAccount(doc):null;
  if(!on||!next){if(enabled)reset();return;}
  if(!enabled||next!==account||route!==win.location.pathname){reset();enabled=true;account=next;route=win.location.pathname;ready=next==='guest';mount();paintAnchors();void reload();}
  else{mount();paintAnchors();}
  observer.observe(doc,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['href']});
 }
 const visibility=()=>{if(enabled&&doc.visibilityState!=='hidden'){sync();void reload();}};doc.addEventListener('visibilitychange',visibility);
 return {sync,reset,labelsFor:(uid,owner)=>owner===account?labels(uid):[],changed(){if(enabled){sync();if(readJob)readAgain=true;else void reload();}},destroy(){reset();doc.removeEventListener('pointerdown',leaveBlank,true);doc.removeEventListener('focusout',leaveBlank);doc.removeEventListener('visibilitychange',visibility);}};
}
