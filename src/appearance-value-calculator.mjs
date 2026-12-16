import {valueCalculatorDialog} from './value-calculator-dialog.mjs';
export function appearanceValueCalculator(doc,{EditorObserver=doc.defaultView.MutationObserver,api,uploads,account,topLevel=true,preview=false,trusted=e=>e.isTrusted}){
 const w=doc.defaultView,entries=new Map();let active=false,ui=null,raf=0,identity='';
 const visible=n=>n?.isConnected&&!n.closest('[hidden]')&&n.getClientRects().length>0;
 function cancelRefresh(){if(raf)(w.cancelAnimationFrame?.bind(w)||w.clearTimeout.bind(w))(raf);raf=0;}
 function refresh(){
  cancelRefresh();
  if(!active||!w.document||!doc.documentElement)return;
  const next=w.location.href+'|'+account();if(identity&&identity!==next){ui?.close();ui?.destroy();ui=null;}identity=next;
  const dm=/^\/notification\/?$/.test(w.location.pathname)&&/^#\/message\?/.test(w.location.hash)&&new URLSearchParams(w.location.hash.split('?')[1]).get('mode')==='talk'&&/^[1-9]\d*$/.test(account()||'');
  const allowed=topLevel&&(/^\/(?:new-discussion|post-\d+-\d+)\/?$/.test(w.location.pathname)||dm)||preview&&/^\/post-[1-9]\d*-[1-9]\d*\/?$/.test(w.location.pathname),keep=new Set();
  for(const root of allowed?doc.querySelectorAll(dm?'#nsk-frame .nsk-notification .message-input':'.md-editor'):[]){
   if(!visible(root)||root.closest('.markHtml-wrapper,.flow-conversation-pending,.flow-system-notifications')||dm&&root.dataset.flowComposeView==='preview')continue;
   const inputs=[...root.querySelectorAll('.CodeMirror,textarea:not(.CodeMirror textarea)')].filter(n=>visible(n)&&!n.disabled&&!n.readOnly),bars=root.querySelectorAll('.mde-toolbar');
   if(inputs.length!==1||bars.length!==1||dm&&(!inputs[0].matches('.CodeMirror')||!visible(bars[0])))continue;
   const input=inputs[0],bar=bars[0],old=entries.get(root);keep.add(root);
   if(old?.input===input&&bar.contains(old.button))continue;
   old?.button.remove();const button=doc.createElement('button');button.type='button';button.className='flow-vc-entry';button.dataset.flowOwned='';button.setAttribute('aria-haspopup','dialog');button.setAttribute('aria-label','剩余价值计算器');if(dm)button.dataset.flowTip='剩余价值';button.innerHTML='<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><rect x="4" y="2" width="12" height="16" rx="2"/><path d="M7 6h6M7 10h1m4 0h1m-6 4h1m4 0h1"/></svg><span>剩余价值</span>';
   for(const type of ['pointerdown','mousedown'])button.addEventListener(type,e=>{e.stopPropagation();e.preventDefault();});
   button.addEventListener('click',e=>{e.stopPropagation();if(!trusted(e)||!active)return;ui??=valueCalculatorDialog(doc,{api,uploads,trusted});ui.open(input,button);});bar.append(button);entries.set(root,{input,button});
  }
  for(const [root,entry] of entries)if(!keep.has(root)){entry.button.remove();entries.delete(root);if(ui?.dialog.open)ui.close();}
 }
 const schedule=()=>{if(active&&!raf)raf=(w.requestAnimationFrame?.bind(w)||w.setTimeout.bind(w))(()=>{raf=0;refresh();});};
 const observer=new EditorObserver(rs=>{if(rs.some(r=>!r.target.closest?.('.vc-dialog,.flow-vc-entry,.CodeMirror-lines,.flow-ni-strip')))schedule();});
 function reset(){active=false;observer.disconnect();cancelRefresh();for(const e of entries.values())e.button.remove();entries.clear();ui?.destroy();ui=null;identity='';w.removeEventListener('popstate',schedule);w.removeEventListener('hashchange',schedule);}
 return {sync(enabled){if(!enabled){if(active)reset();return;}if(!active){active=true;observer.observe(doc,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden','style','class']});w.addEventListener('popstate',schedule);w.addEventListener('hashchange',schedule);}refresh();},reset};
}
