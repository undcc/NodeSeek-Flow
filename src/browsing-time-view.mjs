import {browsingRing,browsingDuration} from './browsing-time-core.mjs';
export function browsingTimeView(doc){
 const win=doc.defaultView;
 const button=doc.createElement('button');button.type='button';button.className='flow-browsing-time';button.dataset.flowOwned='';button.setAttribute('aria-label','查看浏览时长');button.setAttribute('aria-describedby','flow-browsing-time-tooltip');
 button.innerHTML='<svg class="flow-bt-ring" viewBox="0 0 20 20" aria-hidden="true"><circle class="flow-bt-track" cx="10" cy="10" r="8.5"/><circle class="flow-bt-fill" cx="10" cy="10" r="8.5" pathLength="100"/></svg><svg class="flow-bt-clock" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 7v5l3 2" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>';
 const fill=button.querySelector('.flow-bt-fill'),tip=doc.createElement('div');tip.id='flow-browsing-time-tooltip';tip.className='flow-bt-tooltip';tip.dataset.flowOwned='';tip.setAttribute('role','tooltip');tip.hidden=true;
 tip.innerHTML='<div class="flow-bt-heading"><span>浏览时长</span><span class="flow-bt-status"><i></i><span>读取中</span></span></div><dl><div class="flow-bt-today"><dt>今日</dt><dd>—</dd></div><div><dt>昨日</dt><dd>—</dd></div></dl>';
 const today=tip.querySelector('.flow-bt-today dd'),yesterday=tip.querySelector('dl>div:last-child dd'),status=tip.querySelector('.flow-bt-status span');
 let parent=null,pinned=false,timer;
 function position(){
  if(tip.hidden||!button.isConnected)return;
  const r=button.getBoundingClientRect(),w=tip.offsetWidth,h=tip.offsetHeight;
  if(r.bottom<0||r.top>win.innerHeight){close();return;}
  tip.style.left=Math.min(Math.max(12,r.right-w),Math.max(12,win.innerWidth-w-12))+'px';
  tip.style.top=(r.bottom+7+h<=win.innerHeight-12?r.bottom+7:Math.max(12,r.top-h-7))+'px';
 }
 function open(){win.clearTimeout(timer);tip.hidden=false;position();}
 function close(){win.clearTimeout(timer);pinned=false;tip.hidden=true;}
 function leave(){win.clearTimeout(timer);timer=win.setTimeout(()=>{if(!pinned&&doc.activeElement!==button&&!tip.matches(':hover')&&!button.matches(':hover'))close();},120);}
 function outside(event){if(!button.contains(event.target)&&!tip.contains(event.target))close();}
 function key(event){if(event.key==='Escape'&&!tip.hidden){close();event.preventDefault();}}
 button.addEventListener('pointerenter',event=>{if(event.pointerType!=='touch')open();});button.addEventListener('pointerleave',leave);button.addEventListener('focus',open);button.addEventListener('blur',leave);
 button.addEventListener('click',()=>{if(pinned)close();else{open();pinned=true;}});tip.addEventListener('pointerenter',()=>win.clearTimeout(timer));tip.addEventListener('pointerleave',leave);
 doc.addEventListener('click',outside);doc.addEventListener('keydown',key);win.addEventListener('scroll',position,{passive:true,capture:true});win.addEventListener('resize',position);
 return {
  mount(menu){if(parent===menu&&button.isConnected)return;parent?.classList.remove('flow-bt-host');close();parent=menu;button.remove();tip.remove();if(menu){menu.classList.add('flow-bt-host');menu.append(button);doc.body.append(tip);}},
  update(data,state='统计中'){
   const ring=browsingRing(data?.today);button.dataset.tone=ring.tone;fill.setAttribute('stroke-dasharray',ring.ratio*100+' 100');fill.setAttribute('visibility',ring.ratio?'visible':'hidden');
   today.textContent=data?browsingDuration(data.today):'—';yesterday.textContent=data?browsingDuration(data.yesterday):'—';status.textContent=state;tip.dataset.active=String(state==='统计中');position();
  },
  destroy(){close();parent?.classList.remove('flow-bt-host');button.remove();tip.remove();doc.removeEventListener('click',outside);doc.removeEventListener('keydown',key);win.removeEventListener('scroll',position,true);win.removeEventListener('resize',position);}
 };
}
