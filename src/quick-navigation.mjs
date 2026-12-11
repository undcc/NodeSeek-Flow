const QUICK_NAV_ITEMS='#back-to-top,#back-to-parent,#back-to-bottom,.flow-quick-reply';
export function quickNavigation(doc,{readCollapsed,saveCollapsed}={}){
 const win=doc.defaultView;let pending=0,serial=0;
 let group=null,toggle=null,observer=null,parentObserver=null,collapsed=false,rendered=null,frame=null,route='',listening=false;
 const schedule=win.requestAnimationFrame?.bind(win)??(fn=>win.setTimeout(fn,16));
 const cancel=win.cancelAnimationFrame?.bind(win)??win.clearTimeout.bind(win);
 function render(){
  if(rendered===collapsed)return;rendered=collapsed;
  const label=collapsed?'展开快捷按钮':'收起快捷按钮';
  group.classList.toggle('flow-nav-collapsed',collapsed);
  toggle.setAttribute('aria-expanded',String(!collapsed));
  toggle.setAttribute('aria-label',label);toggle.dataset.flowTip=label;
  toggle.innerHTML=collapsed
   ? '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg>'
   : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 5 6 6 6-6M6 13l6 6 6-6"/></svg>';
 }
 function visibility(){
  if(!group?.isConnected||!toggle)return;
  // Native inline visibility continues changing while the group is collapsed.
  const visible=collapsed||[...group.children].some(n=>n.matches(QUICK_NAV_ITEMS)&&!n.hidden&&win.getComputedStyle(n).display!=='none');
  if(toggle.hidden===visible)toggle.hidden=!visible;
 }
 function inspect(){
  if(collapsed&&toggle)toggle.hidden=false;
  if(frame===null)frame=schedule(()=>{frame=null;visibility();});
 }
 function click(){
  collapsed=!collapsed;render();inspect();
  if(saveCollapsed){const token=++serial,value=collapsed;pending=token;Promise.resolve().then(()=>saveCollapsed(value)).catch(()=>{}).finally(()=>{if(pending===token){pending=0;sync();}});}
 }
 function clear(){
  if(frame!==null)cancel(frame);frame=null;rendered=null;
  observer?.disconnect();parentObserver?.disconnect();observer=null;parentObserver=null;
  toggle?.removeEventListener('click',click);toggle?.remove();group?.classList.remove('flow-nav-collapsed');
  group=null;toggle=null;collapsed=false;
 }
 function sync(){
  const groups=doc.querySelectorAll('#fast-nav-button-group'),next=groups.length===1?groups[0]:null;
  const nextRoute=doc.location.pathname+doc.location.search;
  if(group!==next||route!==nextRoute)clear();
  route=nextRoute;
  if(!pending&&readCollapsed)collapsed=readCollapsed()===true;
  if(!next||![...next.children].some(n=>n.matches(QUICK_NAV_ITEMS)))return;
  if(!group){
   group=next;
   toggle=doc.createElement('button');toggle.type='button';toggle.className='nav-item-btn flow-nav-toggle';toggle.dataset.flowOwned='';toggle.dataset.flowTipSide='left';toggle.hidden=true;
   toggle.setAttribute('aria-controls',group.id);toggle.addEventListener('click',click);
   render();group.prepend(toggle);
   observer=new win.MutationObserver(records=>{
    if(records.some(r=>r.target===group||r.target.parentElement===group&&r.target.matches(QUICK_NAV_ITEMS)))inspect();
   });
   observer.observe(group,{childList:true,subtree:true,attributes:true,attributeFilter:['style','hidden','class']});
   parentObserver=new win.MutationObserver(()=>{if(!group?.isConnected)sync();});
   if(group.parentElement)parentObserver.observe(group.parentElement,{childList:true});
  }
  if(!listening){doc.addEventListener('DOMContentLoaded',sync);win.addEventListener('popstate',sync);win.addEventListener('pagehide',reset);listening=true;}
  render();inspect();
 }
 function reset(){
  serial++;pending=0;
  clear();route='';doc.removeEventListener('DOMContentLoaded',sync);win.removeEventListener('popstate',sync);win.removeEventListener('pagehide',reset);listening=false;
 }
 return {sync,reset};
}
