import {terminalMeasureFilter,terminalPageObserver} from './terminal-measure.mjs';
// Keep native search behavior; adapt only history deletion in MAIN.
// Synchronize Vue historyList with _search_history_v2.

export const SEARCH_HISTORY_KEY='_search_history_v2';

export function parseSearchHistory(raw){
  if(raw===null)return [];
  const records=JSON.parse(raw);
  if(!Array.isArray(records)||records.length>100||!records.every(record=>
    record&&typeof record==='object'&&!Array.isArray(record)&&
    typeof record.query==='string'&&record.query.length>0&&record.query.length<=10000&&
    ['post','user','google'].includes(record.scope)&&
    (record.category===null||typeof record.category==='string')
  ))throw new Error('Unsupported history');
  return records;
}
export function searchHistoryIdentity(record){return JSON.stringify([record.query,record.scope,record.category]);}
export function removeSearchHistoryRecord(storage,record){
  // Read at click time; never persist an old full-list snapshot.
  const raw=storage.getItem(SEARCH_HISTORY_KEY),records=parseSearchHistory(raw);
  const key=searchHistoryIdentity(record),matches=records.filter(r=>searchHistoryIdentity(r)===key);
  if(matches.length!==1)return {changed:false,records};
  const next=records.filter(r=>searchHistoryIdentity(r)!==key);
  if(storage.getItem(SEARCH_HISTORY_KEY)!==raw)throw new Error('History changed');
  storage.setItem(SEARCH_HISTORY_KEY,JSON.stringify(next));
  return {changed:true,records:next};
}

// Inspect mutation node lists in place, including batches of text-only replacements.
function containsSearchOverlay(nodes){
  for(let i=0;i<nodes.length;i++){
    const node=nodes[i];
    if(node.nodeType===1&&(node.matches('.search-overlay')||node.querySelector('.search-overlay')))return true;
  }
  return false;
}
export function searchOverlayChanged(records,root,overlay){
  return records.some(m=>m.target===root||m.target===overlay||overlay?.contains(m.target)||
    (m.type==='childList'&&(containsSearchOverlay(m.addedNodes)||containsSearchOverlay(m.removedNodes))));
}
export function searchHistoryNative(win,{isUserEvent=event=>event.isTrusted,onChanges}={}){
  const d=win.document,root=d.documentElement;
  if(!root)return {destroy(){}};
  let overlay=null,vm=null,uid=null,notice=null,scheduled=false,destroyed=false,paused=false,available=false;
  const owned=new Map();
  const active=()=>root.hasAttribute('data-flow-style');
  const account=()=>String(win.__config__?.user?.member_id??'');
  function validVM(candidate,element){
    return candidate?._isVue===true&&!candidate._isDestroyed&&candidate.$el===element&&
      candidate.$data?.historyList===candidate.historyList&&Array.isArray(candidate.historyList)&&
      typeof candidate.loadHistory==='function'&&typeof candidate.restoreSearch==='function'&&
      typeof candidate.getScopeLabel==='function'&&typeof candidate.$nextTick==='function'&&candidate.visible===true;
  }
  function removeControls(){for(const button of owned.values())button.remove();owned.clear();notice?.remove();notice=null;}
  function reset(){removeControls();overlay=null;vm=null;uid=null;available=false;}
  function message(text,error=false){
    if(!text){notice?.remove();notice=null;return;}
    const content=overlay?.querySelector('.glass-content');if(!content)return;
    if(!notice){notice=d.createElement('p');notice.className='flow-history-status';notice.setAttribute('role','status');notice.setAttribute('aria-live','polite');content.append(notice);}
    notice.textContent=text;notice.hidden=!text;notice.dataset.error=String(error);
  }
  function refreshMemory(candidate){
    const records=parseSearchHistory(win.localStorage.getItem(SEARCH_HISTORY_KEY));
    if(JSON.stringify(candidate.historyList)!==JSON.stringify(records))candidate.historyList=records;
    available=true;
  }
  function reconcile(){
    scheduled=false;if(destroyed||paused)return;
    if(!active()||!account()){reset();return;}
    const overlays=d.querySelectorAll('.search-overlay');
    if(overlays.length>1){reset();return;}
    const next=overlays[0];
    if(!next){if(overlay)removeControls();overlay=null;return;}
    // Resolve Vue ownership through ancestors sharing the same root element.

    let candidate=next.__vue__;
    for(let i=0;i<4&&candidate&&!validVM(candidate,next);i++)candidate=candidate.$parent;
    if(!validVM(candidate,next)){reset();return;}
    if(overlay!==next||vm!==candidate||uid!==account()){
      reset();overlay=next;vm=candidate;uid=account();
      try{refreshMemory(vm);}catch{message('暂时无法读取搜索记录',true);return;}
    }
    if(!available)return;
    try{parseSearchHistory(JSON.stringify(vm.historyList));}catch{removeControls();available=false;return;}
    // NS keys this list by index. Match current visible content on every update.
    const items=[...overlay.querySelectorAll('.history-list > .history-item')];
    for(const [item,button]of owned)if(!item.isConnected||!items.includes(item)){button.remove();owned.delete(item);}
    if(items.length!==vm.historyList.length)return;
    items.forEach((item,index)=>{
      const record=vm.historyList[index];
      if(!record||item.tagName!=='DIV'||item.querySelector('.history-keyword')?.textContent!==record.query||
        item.querySelector('.history-scope-tag')?.textContent!==vm.getScopeLabel(record))return;
      let button=owned.get(item);
      if(!button){
        button=d.createElement('button');button.type='button';button.className='flow-history-delete';
        button.innerHTML='<svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="m4 4 8 8M12 4l-8 8"/></svg>';
        owned.set(item,button);
        button.addEventListener('click',event=>{
          event.preventDefault();event.stopPropagation();
          if(!isUserEvent(event)||!active()||uid!==account()||!validVM(vm,overlay))return;
          const currentItems=[...overlay.querySelectorAll('.history-list > .history-item')];
          const position=currentItems.indexOf(item),current=vm.historyList[position];
          if(position<0||!current||button.dataset.identity!==searchHistoryIdentity(current)||
            item.querySelector('.history-keyword')?.textContent!==current.query)return;
          const keyboard=event.detail===0,targetVM=vm,targetOverlay=overlay;
          try{
            const result=removeSearchHistoryRecord(win.localStorage,current);
            targetVM.historyList=result.records;
            message(result.changed?'':'记录已更新，请重新选择');
            targetVM.$nextTick(()=>{
              if(overlay!==targetOverlay||vm!==targetVM||!active())return;
              reconcile();
              if(overlay!==targetOverlay||vm!==targetVM)return;
              if(keyboard){
                const buttons=[...overlay.querySelectorAll('.flow-history-delete')];
                (buttons[Math.min(position,buttons.length-1)]||overlay.querySelector('.glass-input-group input'))?.focus({preventScroll:true});
              }
            });
          }catch{message('删除失败，请重试',true);}
        });
        // The native item restores the search on click. Only our button stops it.
        item.append(button);
      }else if(button.parentElement!==item)item.append(button);
      const label=`删除搜索记录：${record.query}（${vm.getScopeLabel(record)}）`,identity=searchHistoryIdentity(record);
      if(button.getAttribute('aria-label')!==label)button.setAttribute('aria-label',label);
      if(button.dataset.identity!==identity)button.dataset.identity=identity;
    });
  }
  function schedule(){if(!scheduled&&!destroyed){scheduled=true;win.queueMicrotask(reconcile);}}
  const observer=terminalPageObserver(win,mutations=>{
    const measuring=terminalMeasureFilter();
    const relevant=mutations.filter(m=>!measuring(m));
    if(!relevant.length)return;
    if(searchOverlayChanged(relevant,root,overlay))schedule();
    onChanges?.(relevant);
  });
  observer.observe(root,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['data-flow-style']});
  function storageChanged(event){
    if(!active()||!vm||uid!==account()||vm._isDestroyed)return;
    if(event.key!==null&&event.key!==SEARCH_HISTORY_KEY)return;
    try{refreshMemory(vm);schedule();}catch{message('搜索记录已变化，请刷新后重试',true);}
  }
  function restored(){storageChanged({key:SEARCH_HISTORY_KEY});}
  win.addEventListener('flow-search-history-restored',restored);
  win.addEventListener('storage',storageChanged);
  reconcile();
  function hide(){paused=true;removeControls();}
  function show(){paused=false;schedule();}
  function destroy(){win.removeEventListener('flow-search-history-restored',restored);destroyed=true;observer.disconnect();win.removeEventListener('storage',storageChanged);win.removeEventListener('pagehide',hide);win.removeEventListener('pageshow',show);reset();}
  win.addEventListener('pagehide',hide);
  win.addEventListener('pageshow',show);
  return {sync:reconcile,destroy};
}
