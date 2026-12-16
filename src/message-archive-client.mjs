import {searchHighlightColors,searchHighlightRanges} from './search-highlights-core.mjs';
import {pmDigest,pmVerify,pmResponse,pmId,pmJSON,pmValidateFile,pmScope,pmFileName} from './message-archive-core.mjs';
import {readArchive,saveArchive,closeArchiveParts} from './archive-volumes.mjs';
import {pmCurrentPeer} from './message-archive-native.mjs';
import {pmRequestQueue} from './message-request-queue.mjs';

export function messageArchiveClient(doc,{api,accountOf,highlight=()=>null,report=()=>{},refresh=()=>{}}){
 const win=doc.defaultView;let owner=null,generation=0,entries=[],nativeUids=[],nativeKnown=false,knownUids=[],queue=null,input=null,query='',searchTimer=null,querySerial=0,composing=false,modal=null,modalSerial=0,lastPeer=null,lifecycle=null;
 const recovered=new Set(),pending=new Map(),hits=new Map(),opened=new Set();let readerSerial=0,actions=null;
 const live=(account,token=generation)=>owner===account&&accountOf(doc)===account&&generation===token&&doc.documentElement.hasAttribute('data-flow-style');
 const request=(op,fields={})=>api({type:'message-archive:'+op,account:owner,...fields});
 const element=(tag,cls,text)=>{const n=doc.createElement(tag);n.className=cls;n.dataset.flowOwned='';if(text)n.textContent=text;return n;};
 const button=(text,cls,fn)=>{const n=element('button','flow-pma-button '+cls,text);n.type='button';n.addEventListener('click',fn);return n;};
 const text=(n,value)=>{if(n.textContent!==value)n.textContent=value;};
 let matchedFields={},selectionHighlight=null,searchPending=false;
 function palette(){
  const settings=highlight();
  return settings?.searchResultHighlight===false?null:searchHighlightColors(settings?.searchResultHighlightColor);
 }
 function clearHighlights(){
  const registry=win.CSS?.highlights;
  if(selectionHighlight&&registry?.get('flow-pm-keyword')===selectionHighlight)registry.delete('flow-pm-keyword');
  selectionHighlight=null;
 }
 function highlightList(list,term,matched){
  const changed=term&&query===term&&matched!==matchedFields&&JSON.stringify(matchedFields)!==JSON.stringify(matched);
  matchedFields=matched;clearHighlights();
  if(changed)searchChanged();
  if(!term||!win.CSS?.highlights||typeof win.Highlight!=='function')return;
  const colors=palette();if(!colors)return;
  list.style.setProperty('--pma-mark',colors.fill);list.style.setProperty('--pma-ink',colors.ink);
  const group=new win.Highlight();
  for(const target of list.querySelectorAll(':scope>a:not(.flow-pm-filtered,.flow-pm-hidden) :is(.middle .name,.flow-pm-uid,.flow-pm-row-note,.flow-pma-excerpt)')){
   const walker=doc.createTreeWalker(target,win.NodeFilter.SHOW_TEXT);
   let node;
   while((node=walker.nextNode())){
    if(node.parentElement.closest('.flow-user-level,svg,button:not(.flow-ut-inline *)'))continue;
    for(const {start,end} of searchHighlightRanges(node.data,term)){
     const range=doc.createRange();range.setStart(node,start);range.setEnd(node,end);group.add(range);
    }
   }
  }
  if(group.size){selectionHighlight=group;win.CSS.highlights.set('flow-pm-keyword',group);}
 }
 function messageText(content,term){
  const box=element('div','flow-pma-message-text'),colors=palette();
  if(!term||!colors){text(box,content);return box;}
  box.style.setProperty('--pma-mark',colors.fill);box.style.setProperty('--pma-ink',colors.ink);
  let offset=0;
  for(const {start,end} of searchHighlightRanges(content,term)){
   box.append(content.slice(offset,start),element('mark','',content.slice(start,end)));
   offset=end;
  }
  box.append(content.slice(offset));return box;
 }
 function reviewCard(summary,name,info,loadMore){
  const line=element('div','flow-pma-summary');
  line.append(element('strong','',name),element('span','',info.conversations+' 个会话'));
  const grid=element('div','flow-pma-grid');
  for(const [value,label] of [[info.sessions,info.nativeKnown?'新找回会话':'新增会话'],[info.added,'补充消息'],[info.duplicates,'重复消息'],[info.conflicts,'内容冲突']]){
   const cell=element('div','flow-pma-cell');cell.append(element('strong','',String(value)),element('span','',label));grid.append(cell);
  }
  summary.append(line,grid);
  if(info.statusUpdates)summary.append(element('div','flow-pma-muted','重复消息中有 '+info.statusUpdates+' 条将更新已读状态'));
  if(!info.conflicts)return;
  const details=element('details','flow-pma-conflicts'),more=button('加载更多','flow-pma-cancel',async()=>{
   more.disabled=true;await loadMore();paint();more.disabled=false;
  });
  details.append(element('summary','','查看冲突明细'),more);
  let rendered=0;
  function paint(){
   for(const row of info.details.slice(rendered)){
    const block=element('div','flow-pma-diff');
    block.append(element('strong','','消息 '+row.id),element('div','','本地：'+row.local.content),element('div','','文件：'+row.incoming.content));more.before(block);rendered++;
   }
   more.hidden=rendered>=info.conflicts;
  }
  details.ontoggle=()=>{if(details.open)paint();};
  summary.append(element('div','flow-pma-warning',info.conflicts+' 条冲突保留本地记录，其余消息正常导入。'),details);
 }
 function download(value,name){const blob=new win.Blob([typeof value==='string'?value:JSON.stringify(value,null,2)],{type:'application/json'}),url=win.URL.createObjectURL(blob),a=element('a','');a.href=url;a.download=name;a.click();win.setTimeout(()=>win.URL.revokeObjectURL(url),30000);}
 let catalogRevision,loadSerial=0,sendTimer,confirmed=null,snapshotBusy=false,identityError=null,nativeLoading=null,earlyReply=null,latest=null,routeSerial=0,routeHash='';
 let catalogToken=null,hasTasks=false;
 function updateGuide(){
  restored=hasTasks||entries.some(e=>e.recovered||e.pendingRecovery);syncGuide();
 }
 async function reload(){
  if(!owner)return;
  const account=owner,token=generation,serial=++loadSerial;
  try{
   const m=await request('get',{summary:true,revision:catalogRevision,token:catalogToken});
   if(serial!==loadSerial||!live(account,token))return;
   if(m.unchanged&&m.token&&m.token===catalogToken&&m.revision===catalogRevision){
    if(lastPeer&&lastPeer===route())void markOpened(lastPeer);
    return;
   }
   const changed=catalogRevision!==m.revision||catalogToken!==m.token;
   catalogRevision=m.revision;catalogToken=m.token;entries=m.entries;
   recovered.clear();for(const e of entries)if(e.recovered&&!e.opened)recovered.add(e.uid);
   hasTasks=m.hasTasks??!!m.tasks?.length;updateGuide();refresh();
   if(lastPeer&&lastPeer===route())void markOpened(lastPeer);
   if(changed&&query)searchChanged();
  }catch(error){if(live(account,token))report(error.message);}
 }
 async function nativeSnapshot(){const account=owner,token=generation;const body=await queue.read('/api/notification/message/list',{signal:lifecycle?.signal});if(!live(account,token))return;
  if(body?.success!==true||!Array.isArray(body.msgArray))throw Error('暂未能核实当前私信列表');
  const peers=[];for(const m of body.msgArray){const a=pmId(m.sender_id),b=pmId(m.receiver_id);if(a!==owner&&b!==owner){identityError=Error('当前私信账号不一致');throw identityError;}peers.push(a===owner?b:a);}nativeUids=[...new Set(peers)];const m=await request('seen',{uids:nativeUids,knownUids,summary:true});
  if(!live(account,token))return;
  nativeKnown=true;scheduleReconcile();
  if((m?.hasEntries||m?.entries?.length)&&m.revision!==catalogRevision)await reload();
 }
 function refreshSnapshot(){
  if(!owner||nativeKnown||snapshotBusy||identityError||!live(owner))return;
  const token=generation;snapshotBusy=true;
  nativeLoading=nativeSnapshot().catch(()=>{}).finally(()=>{if(token===generation)snapshotBusy=false;});
 }
 win.addEventListener('online',()=>{refreshSnapshot();scheduleReconcile();});
 async function observe(response,supplement=false,order){
  const account=owner,token=generation;if(!owner)return;
  const result=await request('capture',{response,nativeUids,knownUids,supplement,at:order?.wallAt,summary:true});
  if(!live(account,token))return;
  if(order&&!supplement&&confirmed&&!earlier(order,confirmed)&&!result?.needsSync&&route()===String(response.talkTo.member_id))cancelSend();
  if(!result?.unchanged||result.revision!==catalogRevision)await reload();
 }
 const route=()=>pmCurrentPeer(win);
 // Monotonic order is local to this document. Other tabs share the wall clock.
 const stamp=value=>({
  startedAt:Number.isFinite(value.startedAt)?value.startedAt:win.performance.now(),
  wallAt:Number.isFinite(value.wallAt)?value.wallAt:Date.now(),requestId:value.requestId||0
 });
 const earlier=(a,b)=>!!b&&(a.startedAt<b.startedAt||a.startedAt===b.startedAt&&a.requestId<b.requestId);
 let reconcileTimer,checking=false;
 const visited=new Map();
 const inList=()=>/^#\/message(?:$|\?)/.test(win.location.hash)&&!route();
 function cancelSend(){win.clearTimeout(sendTimer);confirmed=null;}
 function scheduleReconcile(){
  win.clearTimeout(reconcileTimer);
  if(!owner||identityError||!nativeKnown||!inList())return;
  const account=owner,epoch=generation,page=routeSerial;
  const valid=()=>live(account,epoch)&&!identityError&&page===routeSerial&&inList();
  reconcileTimer=win.setTimeout(async()=>{
   if(!valid()||checking)return;
   checking=true;
   try{
    const peers=await request('pending-sync');
    for(const peer of peers){
     if(!valid())break;
     if(!await request('claim-sync',{peerUid:peer}))continue;
     if(!valid())break;
     let order;
     const value=await queue.read('/api/notification/message/with/'+pmId(peer),{
      signal:lifecycle.signal,beforeRead:()=>{if(!valid())return false;order=stamp({});return true;}
     });
     if(!valid())break;
     if(!order)continue;
     pmResponse(value,account,peer);
     if(value.msgArray.length)await observe(value,false,order);
    }
   }catch(e){if(valid())report(e.message);}
   finally{if(epoch===generation)checking=false;}
  },1500);
 }

 win.addEventListener('pagehide',()=>{cancelSend();win.clearTimeout(reconcileTimer);});
 win.addEventListener('pageshow',scheduleReconcile);
 function routeChanged(){
  if(routeHash===win.location.hash)return;
  cancelSend();routeHash=win.location.hash;routeSerial++;latest=earlyReply=null;
  for(const job of pending.values())job.wake(null);
  pending.clear();scheduleReconcile();
 }
 win.addEventListener('hashchange',routeChanged);
 async function fetchPeer(uid,after=null){
  routeChanged();uid=pmId(uid);
  const account=owner,token=generation,page=routeSerial;
  const valid=()=>live(account,token)&&page===routeSerial&&route()===uid;
  if(!valid())return null;
  if(!after&&latest?.uid===uid&&Date.now()-latest.time<3000)return latest.response;
  if(pending.has(uid)){
   const job=pending.get(uid);
   if(!after)return job.promise;
   await job.promise;
   if(!valid()||after!==confirmed)return null;
   return fetchPeer(uid,after);
  }
  const job={};
  const native=new Promise(resolve=>{job.wake=resolve;});
  job.promise=(async()=>{
   if(!after){
    const timer=win.setTimeout(()=>job.wake(null),1500);
    const value=await native;win.clearTimeout(timer);
    if(!valid())return null;
    if(value)return value;
   }
   const queuedWith=latest;
   let order;
   const response=await queue.read('/api/notification/message/with/'+uid,{signal:lifecycle?.signal,beforeRead:()=>{
    if(!valid()||identityError||(after?confirmed!==after:queuedWith!==latest))return false;
    order=stamp({});return true;
   }});
   if(!valid())return null;
   if(!order)return latest?.response||null;
   if(response?.success===true){
    pmResponse(response,account,uid);
    if(!latest||latest.uid!==uid||JSON.stringify(latest.response)!==JSON.stringify(response)){
     const stale=earlier(order,latest);
     if(!stale)latest={uid,time:Date.now(),response,...order};
     if(response.msgArray.length)await observe(response,stale,order);
     if(stale)return valid()?latest?.response||null:null;
    }
   }
   return response;
  })();
  pending.set(uid,job);
  try{return await job.promise;}finally{if(pending.get(uid)===job)pending.delete(uid);}
 }
 function observed(event){
  if(typeof event.detail!=='string'||event.detail.length>5*1024*1024)return;
  try{
   routeChanged();
   const value=JSON.parse(event.detail),uid=route(),account=owner,token=generation;
   if(!uid||value.peer!==uid)return;
   const order=stamp(value);
   if(!account){
    if(accountOf(doc)===value.account&&doc.documentElement.hasAttribute('data-flow-style')){
     const early=pmResponse(value.response,value.account,uid);
     if(!earlier(order,earlyReply))earlyReply={uid,account:value.account,response:early,time:Date.now(),page:routeSerial,...order};
    }
    return;
   }
   if(value.account!==account||!live(account))return;
   const response=pmResponse(value.response,account,uid);
   const stale=earlier(order,latest);
   if(!stale){
    latest={uid,time:Date.now(),response,...order};pending.get(uid)?.wake(response);
   }
   if(response.msgArray.length)void observe(response,stale,order).catch(e=>{if(live(account,token))report(e.message);});
  }catch{}
 }
 doc.addEventListener('flow-private-message-observed',observed);
 doc.addEventListener('flow-private-message-sent',event=>{
  if(typeof event.detail!=='string'||event.detail.length>512)return;
  try{
   routeChanged();
   const value=JSON.parse(event.detail),uid=route(),account=owner,token=generation,page=routeSerial;
   if(!account||value.account!==account||identityError||!live(account))return;
   if(uid!==value.peer){
    if(value.startedHere===true&&(lastPeer===value.peer||visited.get(value.peer)>Date.now()-120000)){
     const peerUid=pmId(value.peer);
     void request('sent',{peerUid,at:stamp(value).wallAt}).then(()=>{if(live(account,token))scheduleReconcile();}).catch(e=>{if(live(account,token))report(e.message);});
    }
    return;
   }
   const order=stamp(value);
   if(earlier(order,confirmed))return;
   void request('sent',{peerUid:uid,at:order.wallAt}).catch(e=>{if(live(account,token))report(e.message);});
   cancelSend();confirmed=order;
   const valid=()=>live(account,token)&&page===routeSerial&&uid===route();
   sendTimer=win.setTimeout(async()=>{
    if(!valid()||confirmed!==order)return;
    try{await fetchPeer(uid,order);}catch(e){if(valid())report(e.message);}
    finally{if(confirmed===order)cancelSend();}
   },1500);
  }catch{}
 });
 async function markOpened(uid){
  const index=entries.findIndex(e=>e.uid===uid),row=entries[index],token=generation,account=owner;
  if(!row||row.opened||opened.has(uid))return;
  opened.add(uid);
  try{
   const revision=catalogRevision,serial=loadSerial;
   const result=await request('opened',{peerUid:uid,summary:true,token:catalogToken,revision});
   if(!live(account,token))return;
   if(!catalogToken||result?.token!==catalogToken||result.entry?.uid!==uid||
      result.revision!==revision+1||catalogRevision!==revision||serial!==loadSerial||entries[index]!==row){
    await reload();return;
   }
   loadSerial++;catalogRevision=result.revision;
   entries[index]=result.entry;recovered.delete(uid);updateGuide();refresh();
  }
  catch(error){if(token===generation)report(error.message);}
  finally{if(token===generation)opened.delete(uid);}
 }
 function closeModal(force=false){if(modal?.busy&&force!==true)return;readerSerial++;modalSerial++;if(!modal)return;const {dialog,returnFocus,drop,cleanup}=modal;modal=null;cleanup?.();doc.removeEventListener('dragover',drop,true);doc.removeEventListener('drop',drop,true);dialog.close?.();dialog.remove();if(returnFocus?.isConnected)returnFocus.focus({preventScroll:true});}
 function dialog(title){
  closeModal();
  const returnFocus=doc.activeElement,box=element('dialog','flow-pma-dialog'),head=element('div','flow-pma-head');
  const heading=element('h2','',title),close=button('×','flow-pma-close',closeModal);
  const body=element('div','flow-pma-body'),foot=element('div','flow-pma-foot');
  heading.id='flow-pma-title-'+modalSerial;
  box.setAttribute('aria-labelledby',heading.id);
  close.setAttribute('aria-label','关闭');head.append(heading,close);box.append(head,body,foot);
  box.addEventListener('cancel',e=>{e.preventDefault();closeModal();});
  const drop=e=>{if(e.dataTransfer?.types?.includes('Files'))e.preventDefault();};
  doc.addEventListener('dragover',drop,true);doc.addEventListener('drop',drop,true);
  doc.body.append(box);modal={dialog:box,returnFocus,drop};body.tabIndex=-1;
  box.showModal?.();body.focus({preventScroll:true});return {box,body,foot,token:modalSerial};
 }
 let guide,watch,checked=false,restored=false;
 function hasRecovery(){
  return !!actions?.parentElement?.querySelector(':scope > .nsfr-toggle,:scope > .nsfr-root');
 }
 function hideGuide(){
  guide?.remove();guide=null;
 }
 function explanation(inline=false){
  const wrap=element('div',inline?'flow-pma-help':'flow-pma-guide'),panel=element('div','flow-pma-instructions');
  const toggle=button(inline?'如何找回历史私信？':'找回历史私信？','flow-pma-learn',()=>expand(panel.hidden));
  function expand(open){
   panel.hidden=!open;toggle.setAttribute('aria-expanded',String(open));
  }
  expand(false);wrap.append(toggle);
  const steps=element('ol',''),footer=element('div','flow-pma-guide-foot');
  for(const label of ['安装油猴脚本','找回并下载文件','导入到 Flow']){
   const item=element('li','');
   item.append(element('span','',String(steps.children.length+1)),label);steps.append(item);
  }
  const install=element('a','flow-pma-button flow-pma-green','前往安装');
  install.href='https://greasyfork.org/zh-CN/scripts/610795';
  install.target='_blank';install.rel='noopener noreferrer';
  if(!inline){
   function dismiss(){
    hideGuide();actions?.querySelector('[data-flow-pma-action="export"]')?.focus({preventScroll:true});
   }
   const close=button('×','flow-pma-dismiss',dismiss);
   close.setAttribute('aria-label','不再提示找回历史私信');wrap.append(close);
   footer.append(button('不再提示','flow-pma-dismiss',dismiss));
   const outside=e=>{if(!wrap.contains(e.target)&&!panel.hidden)expand(false);};
   const options={capture:true,signal:lifecycle.signal};
   doc.addEventListener('pointerdown',outside,options);doc.addEventListener('focusin',outside,options);
   doc.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&wrap.isConnected&&!panel.hidden){
     e.preventDefault();e.stopPropagation();expand(false);toggle.focus({preventScroll:true});
    }
   },options);
  }
  footer.append(install);
  panel.append(element('strong','','找回更早的历史私信'),element('div','','安装「NodeSeek Flow - 历史私信找回」，找回所有被移出私信列表的对话。'),steps,footer);
  wrap.append(panel);return wrap;
 }
 function syncGuide(){
  if(!actions?.isConnected)return;
  const installed=hasRecovery();
  if(installed||restored)hideGuide();
  const help=modal?.dialog.querySelector('.flow-pma-help');
  if(help)help.hidden=installed;
  if(checked||catalogRevision===undefined||!live(owner))return;
  checked=true;
  const account=owner,epoch=generation;
  request('hint').then(result=>{
   if(live(account,epoch)&&result?.show&&!installed&&!restored&&actions?.isConnected&&!hasRecovery()){
    guide=explanation();actions.prepend(guide);
   }
  }).catch(()=>{});
 }
 function openImport(){const account=owner,epoch=generation,{body,foot,token}=dialog('导入私信记录'),zone=element('div','flow-pma-drop'),picker=element('input',''),choose=button('选择文件','flow-pma-green',()=>picker.click()),hint=element('div','flow-pma-muted','或将 JSON 文件拖到这里，分卷请一起拖入'),summary=element('div','flow-pma-import-summary'),error=element('div','flow-pma-error');error.setAttribute('role','alert');picker.type='file';picker.multiple=true;picker.accept='.json,.nsfpart,application/json';picker.hidden=true;zone.append(choose,hint,picker);const help=explanation(true);help.hidden=hasRecovery();body.append(zone,help,summary,error);let selected=null,selection=0,busy=false;
  const active=()=>live(account,epoch)&&modalSerial===token;
  const discard=transfer=>{if(transfer&&live(account,epoch))void request('upload-end',{transfer}).catch(()=>{});};
  modal.cleanup=()=>discard(selected?.fields.transfer);
  async function loadMore(item){
   if(!item||busy||item!==selected)return false;
   if(item.loading)return item.loading;
   item.loading=(async()=>{
    try{
     const page=await request('review-upload',{...item.fields,offset:item.details.length});
     if(!active()||selected!==item||!page.details.length)return false;
     item.details.push(...page.details);return true;
    }catch(e){if(active()&&selected===item)text(error,e.message);return false;}
    finally{item.loading=null;}
   })();return item.loading;
  }
  const conflictExport=button('导出冲突','flow-pma-gray',async()=>{
   const item=selected;if(!item||busy)return;
   conflictExport.disabled=true;
   try{
    while(item.details.length<item.conflicts)if(!await loadMore(item))return;
    if(active()&&item===selected)download(item.details,'nodeseek-message-conflicts-'+account+'.json');
   }finally{if(!busy)conflictExport.disabled=false;}
  });
  const reselect=button('重新选择','flow-pma-cancel',()=>picker.click());
  conflictExport.hidden=reselect.hidden=true;
  foot.append(conflictExport,reselect);
  const cancel=button('取消','flow-pma-cancel',closeModal),confirm=button('确认导入','flow-pma-green',async()=>{
   if(!selected||busy||!active())return;
   busy=true;modal.busy=true;reselect.disabled=conflictExport.disabled=cancel.disabled=confirm.disabled=choose.disabled=true;
   try{
    if(identityError)throw identityError;
    const result=await request('import-upload',selected.fields);
    if(!active())return;
    selected=null;if(!result.unchanged||result.revision!==catalogRevision)await reload();if(!active())return;
    modal.busy=false;closeModal();
    report(result.conflicts?'已导入可合并记录，'+result.conflicts+' 条正文冲突已保留，可导出查看。':result.recovered?'找回 '+result.recovered+' 个会话':result.added||result.changed?'已更新聊天记录':'已是最新');
   }catch(e){if(active()){text(error,e.message);discard(selected?.fields.transfer);selected=null;conflictExport.hidden=true;}}
   finally{if(active()){busy=false;modal.busy=false;reselect.disabled=conflictExport.disabled=cancel.disabled=choose.disabled=false;confirm.disabled=!selected;}}
  });confirm.hidden=confirm.disabled=true;foot.append(cancel,confirm);
  summary.setAttribute('role','status');
  async function select(files){
   if(busy||!active())return;
   const round=++selection,valid=()=>round===selection&&active();
   discard(selected?.fields.transfer);selected=null;confirm.disabled=confirm.hidden=reselect.hidden=conflictExport.hidden=true;
   text(error,'');summary.replaceChildren();summary.removeAttribute('aria-busy');zone.hidden=false;picker.value='';
   const title=body.previousElementSibling.querySelector('h2');text(title,'导入私信记录');
   const f=files[0];if(!f)return;
   let transfer;
   summary.setAttribute('aria-busy','true');text(summary,'正在核对…');
   try{
    const value=await readArchive(files,'messages',valid);if(!valid())return;
    pmValidateFile(pmJSON(value,files.length>1),pmScope(win.location.origin,account));
    const integrity=await pmDigest(value);if(!valid())return;
    ({transfer}=await request('upload-start',integrity));if(!valid())return;
    for(let at=0,part=0;at<value.length;part++){
     let end=Math.min(value.length,at+262144);if(end<value.length&&/[\uD800-\uDBFF]/.test(value[end-1]))end++;
     await request('upload-part',{transfer,part,text:value.slice(at,end)});if(!valid())return;at=end;
    }
    const loading=nativeLoading;
    await loading;if(!valid())return;
    if(!nativeKnown&&!identityError){
     if(loading===nativeLoading)refreshSnapshot();
     await nativeLoading;if(!valid())return;
    }
    if(identityError)throw identityError;
    const fields={transfer,nativeUids,nativeKnown,knownUids};
    const info=await request('review-upload',fields);if(!valid())return;
    fields.revision=info.revision;
    const item={...info,nativeKnown:fields.nativeKnown,fields};
    summary.replaceChildren();reviewCard(summary,files.length>1?files.length+' 个私信分卷':f.name||'私信记录.json',item,()=>loadMore(item));
    selected=item;transfer=null;conflictExport.hidden=!info.conflicts;
    confirm.disabled=confirm.hidden=reselect.hidden=false;zone.hidden=true;text(title,'确认导入');
   }catch(e){if(valid()){summary.replaceChildren();text(error,e.message);}}
   finally{discard(transfer);if(valid())summary.removeAttribute('aria-busy');}
  }
  picker.addEventListener('change',()=>void select([...picker.files]));zone.addEventListener('dragover',e=>{e.preventDefault();if(!busy)zone.classList.add('is-dragover');});zone.addEventListener('dragleave',()=>zone.classList.remove('is-dragover'));zone.addEventListener('drop',e=>{e.preventDefault();zone.classList.remove('is-dragover');if(!busy)void select([...e.dataTransfer.files]);});
 }
 function openExport(){const account=owner,epoch=generation,{body,foot,token}=dialog('导出私信记录'),summary=element('div','flow-pma-summary'),error=element('div','flow-pma-error');
  summary.append(element('strong','',entries.length+' 个会话'),element('span','',entries.reduce((n,e)=>n+e.messageCount,0)+' 条消息'));body.append(summary,error);
  const active=()=>live(account,epoch)&&modalSerial===token;
  const save=button('导出','flow-pma-gray',()=>void saveFile(false)),previous=button('导出上一份','flow-pma-gray',()=>void saveFile(true));
  previous.hidden=true;
  async function saveFile(usePrevious){
   if(!active())return;
   save.disabled=previous.disabled=true;let start;
   try{
    start=await request('export-start',{previous:usePrevious});const chunks=[];
    if(!Number.isInteger(start.parts)||start.parts<1)throw Error('私信分片缺失');
    for(let part=0;part<start.parts;part++){
     if(!active())return;
     const chunk=await request('download-part',{transfer:start.transfer,part});
     if(chunk?.part!==part||typeof chunk.text!=='string'||!chunk.text)throw Error('私信分片缺失');
     chunks.push(chunk.text);
    }
    const value=chunks.join('');await pmVerify(value,start);if(!active())return;
    const count=await saveArchive(doc,value,pmFileName(usePrevious?'archive-previous':'archive',account),'messages',download,active);
    if(active()){closeModal();report(count>1?'已发起 '+count+' 个分卷下载':'已发起下载');}
   }catch(e){
    if(active()){
     text(error,e.message);save.disabled=previous.disabled=false;
     if(!usePrevious&&!start){
      const available=await request('has-previous').catch(()=>false);
      if(active()&&available===true)previous.hidden=false;
     }
    }
   }finally{if(start&&live(account,epoch))await request('download-end',{transfer:start.transfer}).catch(()=>{});}
  }
  foot.append(button('取消','flow-pma-cancel',closeModal),save,previous);
 }
 async function readHistory(uid,hit){
  const account=owner,epoch=generation,serial=++readerSerial,originalQuery=query;
  const matchId=hit.messageId;
  try{
   const c=await request('detail',{peerUid:uid});
   if(!c||serial!==readerSerial||!live(account,epoch)||originalQuery!==query)return;
   void markOpened(uid);
   const {box,body,foot}=dialog(c.response.talkTo.member_name),nav=element('div','flow-pma-hit-nav'),scroller=element('div','flow-pma-messages'),all=c.response.msgArray,ids=hit.messageIds||[];
   box.classList.add('flow-pma-reader');
   const positions=new Map(all.map((m,i)=>[pmId(m.id),i])),matches=new Set(ids),batch=100;
   let active=Math.max(0,ids.indexOf(matchId)),start=0,end=0;
   const label=element('span',''),previous=button('上一条','flow-pma-cancel',()=>jump(-1)),next=button('下一条','flow-pma-cancel',()=>jump(1));
   nav.append(label,previous,next);nav.hidden=ids.length<2;box.querySelector('.flow-pma-close').before(nav);body.append(scroller);
   const open=element('a','flow-pma-button flow-pma-green','打开对话');
   open.href='#/message?mode=talk&to='+uid;open.addEventListener('click',closeModal);foot.append(open);
   const coverage=element('div','flow-pma-muted flow-pma-coverage','可能还有更早的聊天记录');
   const uncertain=c.coverage?.mayBeTruncated===true;
   function showBoundary(){
    if(uncertain&&start===0){if(!coverage.isConnected)scroller.before(coverage);}
    else coverage.remove();
   }
   const pages=[];
   const messageDate=new Intl.DateTimeFormat('zh-CN',{year:'numeric',month:'numeric',day:'numeric',hour:'numeric',minute:'numeric',second:'numeric',hour12:false});
   let finding=false;
   function segment(page){
    const {from,to}=page;
    const fragment=doc.createDocumentFragment();
    for(const m of all.slice(from,to)){
     const own=String(m.sender_id)===account,id=pmId(m.id),item=element('article','flow-pma-message'),date=new Date(m.created_at);
     item.dataset.messageId=id;item.classList.toggle('is-own',own);item.classList.toggle('is-current',id===ids[active]);
     const stamp=Number.isFinite(date.getTime())?messageDate.format(date):m.created_at;
     item.append(messageText(m.content,matches.has(id)?originalQuery:''),element('div','flow-pma-muted',stamp));fragment.append(item);
    }
    page.first=fragment.firstElementChild;page.last=fragment.lastElementChild;
    return fragment;
   }
   function mount(page){
    if(!page.space)return;
    const space=page.space;
    space.replaceWith(segment(page));page.space=null;
   }
   function recycle(page){
    const height=page.last.getBoundingClientRect().bottom-page.first.getBoundingClientRect().top;
    if(height<=0)return;
    const range=doc.createRange();
    range.setStartBefore(page.first);range.setEndAfter(page.last);
    const space=element('div','');
    space.setAttribute('aria-hidden','true');space.style.height=height+'px';
    range.deleteContents();range.insertNode(space);
    page.space=space;page.first=page.last=null;
   }
   // Keep the measured space of distant batches so scrollbar jumps remain reversible.
   function windowPages(){
    if(pages.length<=3||finding)return;
    const selection=win.getSelection?.();
    if(selection&&!selection.isCollapsed&&selection.containsNode(scroller,true)){reveal();return;}
    const bounds=body.getBoundingClientRect();
    const center=bounds.top+body.clientHeight/2;
    let at=pages.findIndex(page=>(page.space||page.last).getBoundingClientRect().bottom>=center);
    if(at<0)at=pages.length-1;
    const low=Math.max(0,Math.min(at-1,pages.length-3));
    const anchor=pages[at].space||pages[at].first,top=anchor.getBoundingClientRect().top;
    for(let i=low;i<low+3;i++)mount(pages[i]);
    const shift=pages[at].first.getBoundingClientRect().top-top;
    if(Math.abs(shift)>0.5)body.scrollTop+=shift;
    for(const [i,page] of pages.entries())if(!page.space&&(i<low||i>=low+3))recycle(page);
   }
   function reveal(){
    for(const page of pages)mount(page);
   }
   box.addEventListener('keydown',e=>{
    if(!e.ctrlKey&&!e.metaKey)return;
    const key=e.key.toLowerCase();
    if(key==='f')finding=true;
    if(key==='a'||key==='f')reveal();
   });
   function extend(){
    if(!box.isConnected)return;
    windowPages();
    if(start>0&&body.scrollTop<=48){
     const first=scroller.firstElementChild,top=first.getBoundingClientRect().top,from=Math.max(0,start-batch);
     const page={from,to:start};pages.unshift(page);
     scroller.prepend(segment(page));start=from;showBoundary();
     body.scrollTop+=first.getBoundingClientRect().top-top;
     windowPages();
    }
    if(end<all.length&&body.scrollHeight-body.scrollTop-body.clientHeight<=48){
     const to=Math.min(all.length,end+batch);
     const page={from:end,to};pages.push(page);
     scroller.append(segment(page));end=to;windowPages();
    }
   }
   function locate(id){
    const index=positions.get(id);
    if(index===undefined||index<start||index>=end){
     start=Math.max(0,Math.min(index===undefined?all.length:index-49,all.length-batch));
     end=Math.min(all.length,start+batch);
     pages.length=0;pages.push({from:start,to:end});
     scroller.replaceChildren(segment(pages[0]));showBoundary();
    }
    text(label,(active+1)+' / '+ids.length);
    previous.disabled=active<=0;next.disabled=active>=ids.length-1;
    if(index===undefined){body.scrollTop=body.scrollHeight;return;}
    scroller.querySelector('.is-current')?.classList.remove('is-current');
    const page=pages.find(p=>index>=p.from&&index<p.to);mount(page);
    const current=scroller.querySelector('[data-message-id="'+id+'"]');current.classList.add('is-current');
    const mark=current.querySelector('mark')||current,rect=mark.getBoundingClientRect();
    body.scrollTop+=rect.top+rect.height/2-body.getBoundingClientRect().top-body.clientHeight/2;
    extend();
   }
   function jump(delta){active=Math.max(0,Math.min(ids.length-1,active+delta));locate(ids[active]);}
   locate(matchId);
   body.addEventListener('scroll',extend,{passive:true});
  }catch(e){if(live(account,epoch))report(e.message);}
 }
 let searching=false,queuedSearch=null,hasSearch=false,activeSearchId=null;
 function cancelActive(){
  if(!activeSearchId)return;
  void request('cancel-search',{searchId:activeSearchId}).catch(()=>{});
  activeSearchId=null;
 }
 function releaseSearch(){
  cancelActive();
  if(hasSearch&&owner)void request('release-search').catch(()=>{});
  hasSearch=false;
 }
 win.addEventListener('pagehide',releaseSearch);
 async function runSearch(item){
  if(searching){queuedSearch=item;return;}
  const {current,serial,account,epoch}=item;
  if(serial!==querySerial||!live(account,epoch))return;
  searching=true;hasSearch=true;
  try{
   activeSearchId=win.crypto?.randomUUID?.();
   const result=await request('search',{query:current,matched:matchedFields,searchId:activeSearchId});
   activeSearchId=null;
   if(!live(account,epoch)||serial!==querySerial)return;
   searchPending=false;hits.clear();for(const hit of result)hits.set(hit.uid,hit);refresh();
  }catch(e){if(live(account,epoch)&&serial===querySerial){searchPending=false;refresh();report(e.message);}}
  finally{activeSearchId=null;searching=false;const next=queuedSearch;queuedSearch=null;if(next)void runSearch(next);}
 }
 function searchChanged(event){
  if(composing || event?.isComposing || (event?.type==='input' && input.value.trim()===query))return;
  cancelActive();win.clearTimeout(searchTimer);queuedSearch=null;
  const current=input?.value.trim()||'',serial=++querySerial,account=owner,epoch=generation;
  if(query!==current)hits.clear();query=current;searchPending=!!current;
  if(!current){refresh();return;}
  searchTimer=win.setTimeout(()=>void runSearch({current,serial,account,epoch}),150);
 }
 function compositionStart(){composing=true;cancelActive();win.clearTimeout(searchTimer);querySerial++;}
 function compositionEnd(){composing=false;refresh();searchChanged();}
 function listClick(e){const row=e.target.closest?.('a[href]');if(!row||!row.closest('#nsk-frame .nsk-notification .talk-list')||row.closest('.flow-message-dialog-background')||e.target.closest('button'))return;let uid;try{uid=new URLSearchParams(new URL(row.href,win.location.href).hash.split('?')[1]).get('to');}catch{return;}if(!uid)return;void markOpened(uid);const hit=hits.get(uid);if(query&&hit){e.preventDefault();e.stopPropagation();void readHistory(uid,hit);}}
 doc.addEventListener('click',listClick,true);win.addEventListener('focus',()=>{if(owner){void reload();scheduleReconcile();if(entries.some(e=>e.pendingRecovery))refreshSnapshot();}});
 function reset(){watch?.disconnect();watch=null;checked=restored=false;hideGuide();visited.clear();cancelSend();win.clearTimeout(reconcileTimer);checking=false;snapshotBusy=false;releaseSearch();closeArchiveParts(doc);clearHighlights();matchedFields={};searchPending=false;composing=false;query='';lifecycle?.abort();generation++;querySerial++;win.clearTimeout(searchTimer);closeModal(true);if(input){input.removeEventListener('input',searchChanged);input.removeEventListener('compositionstart',compositionStart);input.removeEventListener('compositionend',compositionEnd);}input=null;owner=null;entries=[];nativeUids=[];nativeKnown=false;knownUids=[];routeSerial++;for(const job of pending.values())job.wake(null);pending.clear();latest=earlyReply=null;catalogRevision=undefined;catalogToken=null;hasTasks=false;nativeLoading=identityError=queuedSearch=null;hits.clear();opened.clear();recovered.clear();actions?.remove();actions=null;lastPeer=null;queue=null;}
 function sync(account,{searchInput,known=[],uid=null}={}){
  if(!account){if(owner)reset();return;}if(owner!==account){
   const early=earlyReply;
   const adopt=early?.account===account&&early.page===routeSerial&&early.uid===route()&&Date.now()-early.time<3000;
   reset();owner=account;lifecycle=new win.AbortController();queue=pmRequestQueue(win,{account});
   void reload();refreshSnapshot();
   if(adopt){
    latest=early;const token=generation;
    if(early.response.msgArray.length)void observe(early.response,false,early).catch(e=>{if(live(account,token))report(e.message);});
   }
  }
  knownUids=known.map(e=>e.uid);
  if(searchInput&&input!==searchInput){input=searchInput;input.placeholder='搜索私信、用户名、UID、标签或备注';input.setAttribute('aria-label',input.placeholder);input.addEventListener('input',searchChanged);input.addEventListener('compositionstart',compositionStart);input.addEventListener('compositionend',compositionEnd);}
  const search=input?.closest('.flow-pm-search');if(search?.isConnected){if(!actions){actions=element('div','flow-pma-actions');const exp=button('导出','flow-pma-gray',openExport),imp=button('导入','flow-pma-green',openImport);exp.dataset.flowPmaAction='export';imp.dataset.flowPmaAction='import';actions.append(exp,imp);}if(actions.parentElement!==search){
   watch?.disconnect();search.append(actions);
   watch=new win.MutationObserver(syncGuide);watch.observe(search,{childList:true});syncGuide();
  }}
  if(lastPeer!==uid){
   if(lastPeer){
    for(const [peer,time] of visited)if(time<Date.now()-120000)visited.delete(peer);
    visited.set(lastPeer,Date.now());
   }
   lastPeer=uid;routeChanged();
   if(uid){void markOpened(uid);const epoch=generation;void fetchPeer(uid).catch(e=>{if(live(account,epoch)&&route()===uid)report(e.message);});}
  }
 }
 return {sync,reset,reload,highlightList,fetchPeer,observe,entries:()=>entries,isRecovered:uid=>recovered.has(uid),matches:uid=>query===(input?.value.trim()||'')&&hits.has(uid),hit:uid=>query===(input?.value.trim()||'')&&hits.get(uid),isComposing:()=>composing,isPending:term=>!!term&&(term!==query||searchPending),searchChanged};
}
