import {parseSearchHistory,SEARCH_HISTORY_KEY,searchHistoryNative,searchOverlayChanged} from './search-history-native.mjs';
export function searchRecordsNative(win,{isUserEvent=e=>e.isTrusted}={}){
 const d=win.document,root=d.documentElement;
 let vm=null,overlay=null,host=null,token=null,uid='',original=null,wrapper=null,generation='',baseline=false,pendingSearch=null,snapshot=null,ready=false,paused=false,destroyed=false,queued=false,notice=null;
 const account=()=>String(win.__config__?.user?.member_id??'');
 const active=()=>root?.hasAttribute('data-flow-style')&&!!account();
 const emit=detail=>win.dispatchEvent(new win.CustomEvent('flow-search-records-native',{detail:JSON.stringify(detail)}));
 function valid(v,n){return v?._isVue===true&&!v._isDestroyed&&v.$el===n&&v.visible===true&&v.$data?.historyList===v.historyList&&Array.isArray(v.historyList)&&typeof v.loadHistory==='function'&&typeof v.restoreSearch==='function'&&typeof v.handleSearch==='function'&&typeof v.$nextTick==='function'&&Array.isArray(v.categories)&&v.categories.every(c=>c&&typeof c.id==='string'&&typeof c.name==='string');}
 function message(value){if(!overlay)return;if(!notice){notice=d.createElement('p');notice.className='flow-history-status';notice.setAttribute('role','status');overlay.querySelector('.glass-content')?.append(notice);}notice.textContent=value;}
 function reset(){
  if(token)emit({type:'closed',token});if(vm&&vm.handleSearch===wrapper)vm.handleSearch=original;
  overlay?.removeAttribute('data-flow-search-records');host?.remove();notice?.remove();vm=overlay=host=notice=null;token=null;original=wrapper=null;snapshot=null;ready=false;baseline=false;pendingSearch=null;
 }
 function reconcile(){
  queued=false;if(paused||destroyed)return;
  if(!active()){reset();return;}const nodes=d.querySelectorAll('.search-overlay');if(nodes.length!==1){reset();return;}
  const node=nodes[0];let next=node.__vue__;for(let i=0;i<4&&next&&!valid(next,node);i++)next=next.$parent;
  if(!valid(next,node)){reset();return;}if(vm===next&&overlay===node&&uid===account()&&host?.isConnected)return;
  reset();vm=next;overlay=node;uid=account();token=win.crypto.randomUUID();original=vm.handleSearch;
  host=d.createElement('section');host.hidden=true;host.dataset.flowSearchOwner=token;overlay.querySelector('.glass-content')?.append(host);
  const owner=vm,nativeSearch=original;wrapper=function(...args){
   if(active()&&uid===account()&&vm===owner&&valid(vm,overlay)&&owner.query?.trim()&&isUserEvent(args[0])){
    if(!baseline){pendingSearch={owner,args,value:[owner.query,owner.searchScope,owner.postCategory]};return;}
    try{const operation=win.crypto.randomUUID(),value={query:owner.query.trim(),scope:owner.searchScope,category:owner.searchScope==='post'?owner.postCategory:null};
     parseSearchHistory(JSON.stringify([value]));const pending={operation,value,backupGeneration:generation};win.localStorage.setItem('_flow_search_pending_v1:'+operation,JSON.stringify(pending));emit({type:'capture',token,operation});
    }catch{message('搜索记录暂未保存，请保留页面后重试');}
   }
   return nativeSearch.apply(owner,args);
  };
  vm.handleSearch=wrapper;vm.$forceUpdate?.();
  try{emit({type:'ready',token,records:parseSearchHistory(win.localStorage.getItem(SEARCH_HISTORY_KEY)),categories:vm.categories.map(c=>[c.id,c.name])});}catch{message('暂时无法读取搜索记录，原数据已保留');}
 }
 function schedule(){if(!queued&&!destroyed){queued=true;win.queueMicrotask(reconcile);}}
 function receive(event){
  let m;try{m=JSON.parse(event.detail);}catch{return;}if(!token||m?.token!==token||!active()||uid!==account()||!valid(vm,overlay))return;
  if(m.type==='error'){message(m.message);if(pendingSearch){const pending=pendingSearch;pendingSearch=null;if(pending.owner===vm)original.apply(vm,pending.args);}return;}
  if(m.type==='baseline'){generation=m.backupGeneration;baseline=true;if(pendingSearch){const pending=pendingSearch;pendingSearch=null;if(pending.owner===vm&&JSON.stringify(pending.value)===JSON.stringify([vm.query,vm.searchScope,vm.postCategory]))wrapper(...pending.args);}return;}
  if(m.type==='mounted'){ready=true;host.hidden=false;overlay.setAttribute('data-flow-search-records','');notice?.remove();notice=null;return;}
  if(m.type==='snapshot'){
   const value=m.data;if(!value||!Array.isArray(value.records)||!Number.isSafeInteger(value.revision)||snapshot&&value.revision<snapshot.revision)return;
   try{const projection=parseSearchHistory(JSON.stringify(value.projection));
    // A pending search owns the native key until its durable copy is acknowledged.
    const hasPending=Object.keys(win.localStorage).some(k=>k.startsWith('_flow_search_pending_v1:')&&(()=>{try{return JSON.parse(win.localStorage.getItem(k)).backupGeneration===value.backupGeneration;}catch{return true;}})());
    if(!hasPending){const raw=win.localStorage.getItem(SEARCH_HISTORY_KEY);parseSearchHistory(raw);if(win.localStorage.getItem(SEARCH_HISTORY_KEY)===raw){const text=JSON.stringify(projection);if(raw!==text)win.localStorage.setItem(SEARCH_HISTORY_KEY,text);vm.historyList=projection;}}
    snapshot=value;if(!ready)generation=value.backupGeneration;
   }catch{message('搜索记录同步失败，原数据已保留');}return;
  }
  if(m.type==='pick'&&ready){const r=snapshot?.records.find(r=>r.id===m.record?.id);if(r)vm.restoreSearch({query:r.query,scope:r.scope,category:r.category});}
 }
 const legacy=searchHistoryNative(win,{isUserEvent,onChanges(records){
  if(searchOverlayChanged(records.filter(m=>m.type!=='characterData'),root,overlay))schedule();
 }});
 const probe=()=>{if(token&&!ready&&valid(vm,overlay)){try{emit({type:'ready',token,records:parseSearchHistory(win.localStorage.getItem(SEARCH_HISTORY_KEY)),categories:vm.categories.map(c=>[c.id,c.name])});}catch{}}else schedule();};
 const hide=()=>{paused=true;reset();},show=()=>{paused=false;schedule();};
 win.addEventListener('flow-search-records-result',receive);win.addEventListener('flow-search-records-probe',probe);win.addEventListener('pagehide',hide);win.addEventListener('pageshow',show);schedule();
 return {sync:reconcile,destroy(){destroyed=true;reset();legacy.destroy();win.removeEventListener('flow-search-records-result',receive);win.removeEventListener('flow-search-records-probe',probe);win.removeEventListener('pagehide',hide);win.removeEventListener('pageshow',show);}};
}
