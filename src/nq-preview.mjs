import {terminalMeasureFilter} from './terminal-measure.mjs';
let flowNqTerminalLoad;
export function nqTerminal(){
 if(globalThis.Terminal)return Promise.resolve(globalThis.Terminal);
 if(!globalThis.chrome?.runtime?.getURL)return Promise.resolve(null);
 return flowNqTerminalLoad??=import(chrome.runtime.getURL('nq-xterm.js')).then(()=>globalThis.Terminal).catch(()=>null);
}
// Render only explicitly selected containers; preserve native reports and Markdown source.
export function nqAnsiText(code){
 let text='';for(const n of code.childNodes){if(n.nodeType===3)text+=n.textContent;else if(n.nodeType===1&&/^\d{1,3}$/.test(n.dataset.ansicode||'')){const value=Number(n.dataset.ansicode);if(value<=127)text+=String.fromCharCode(value);}else text+=n.textContent||'';}return text;
}
export function appearanceNqPreview(doc,{EditorObserver=doc.defaultView.MutationObserver,Terminal=globalThis.Terminal,loadTerminal=nqTerminal,visible=n=>!!n?.getClientRects().length&&!n.closest('[hidden]'),rootSelector='#editor .markHtml-wrapper',observe=true,maxReports=10,batchSize=Infinity}={}){
 const w=doc.defaultView,rendered=new Map(),tabs=new Map();let enabled=false,observer,frame=0,loading=false,loadAttempted=false;
 let failed=new WeakMap();
 // Only watch the editor's source nodes, never a terminal's output or glyph probes.
 const sourceWatch={subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['data-ansicode']};
 const sources=observe?new w.MutationObserver(records=>{
  for(const {target} of records){
   const pre=(target.nodeType===1?target:target.parentElement)?.closest('pre');
   const value=rendered.get(pre);if(value)value.changed=true;
  }
  schedule();
 }):null;
 function release(pre,value){
  rendered.delete(pre);value.host.remove();pre.hidden=value.hidden;
  try{value.term?.dispose();}catch{}
 }
 function inactive([pre,v]){
  const panel=pre.closest('.nsk-magic-tab-body'),title=panel?.previousElementSibling;
  return panel?.parentElement?.matches('.nsk-magic-tabs.enabled')&&title?.matches('.nsk-magic-tab-title:not(.is-active)')&&
    !v.host.contains(doc.activeElement)&&!v.host.getClientRects().length;
 }
 function scan(){
  if(!enabled||w.document!==doc)return;
  sources?.disconnect();
  for(const [pre,v]of rendered){
   if(!pre.isConnected||!pre.closest(rootSelector)||v.host.parentNode!==pre.parentNode||v.code.parentNode!==pre||
     !v.code.classList.contains('language-ansi')||(v.changed&&nqAnsiText(v.code).trim()!==v.text))release(pre,v);
   else v.changed=false;
  }
  for(const [root,v]of tabs)if(!root.isConnected||!root.closest(rootSelector)||!root.classList.contains('nsk-magic-tabs')){v.cleanup();tabs.delete(root);}
  const previews=doc.querySelectorAll(rootSelector);let initialized=0,spare;
  for(const preview of previews){
   // Initialize only raw title/body pairs left by split preview.
   for(const root of preview.querySelectorAll('.nsk-magic-tabs')){
    const previous=tabs.get(root);
    if(previous?.current())continue;
    const selected=previous&&root.querySelector(':scope>.nsk-magic-tab-title.is-active');
    if(previous){previous.cleanup();tabs.delete(root);}
    if(root.classList.contains('enabled'))continue;
    const nodes=[...root.children],titles=nodes.filter(n=>n.classList.contains('nsk-magic-tab-title')),bodies=titles.map(n=>n.nextElementSibling);
    if(!titles.length||bodies.some(n=>!n?.classList.contains('nsk-magic-tab-body')))continue;
    // Native initialized titles are moved under a header; only own the still-direct raw pairs.
    const originals=titles.map((n,i)=>({n,active:n.classList.contains('is-active'),style:n.getAttribute('style'),role:n.getAttribute('role'),selected:n.getAttribute('aria-selected'),tab:n.getAttribute('tabindex'),bodyStyle:bodies[i].getAttribute('style')}));
    const choose=index=>{titles.forEach((n,i)=>{n.classList.toggle('is-active',i===index);n.setAttribute('aria-selected',String(i===index));n.tabIndex=i===index?0:-1;bodies[i].style.display=i===index?'':'none';});schedule();};
    const handlers=titles.map((n,i)=>{n.setAttribute('role','tab');const click=()=>choose(i),key=e=>{if(!['ArrowLeft','ArrowRight','Home','End','Enter',' '].includes(e.key))return;e.preventDefault();const next=e.key==='Home'?0:e.key==='End'?titles.length-1:e.key==='ArrowLeft'?(i+titles.length-1)%titles.length:e.key==='ArrowRight'?(i+1)%titles.length:i;choose(next);titles[next].focus();};n.addEventListener('click',click);n.addEventListener('keydown',key);return {n,click,key};});
    const current=()=>root.childElementCount===nodes.length&&nodes.every((n,i)=>root.children[i]===n);
    root.classList.add('flow-nq-tabs','enabled');choose(Math.max(0,titles.indexOf(selected)));tabs.set(root,{current,cleanup(){root.classList.remove('flow-nq-tabs','enabled');handlers.forEach(({n,click,key})=>{n.removeEventListener('click',click);n.removeEventListener('keydown',key);});originals.forEach((o,i)=>{o.n.classList.toggle('is-active',o.active);for(const [key,val]of [['style',o.style],['role',o.role],['aria-selected',o.selected],['tabindex',o.tab]]){if(val===null)o.n.removeAttribute(key);else o.n.setAttribute(key,val);}if(o.bodyStyle===null)bodies[i].removeAttribute('style');else bodies[i].setAttribute('style',o.bodyStyle);});}});
   }
   for(const code of preview.querySelectorAll('code.language-ansi')){
    const pre=code.parentElement;if(!pre?.matches('pre'))continue;
    sources?.observe(code,sourceWatch);
    if(rendered.has(pre)||!visible(pre))continue;
    const text=nqAnsiText(code).trim();if(!text||text.length>262144||text.split('\n').length>2000||failed.get(code)===text)continue;
    failed.delete(code);
    if(!Terminal){
     if(!loading&&!loadAttempted){
      loading=true;loadAttempted=true;
      Promise.resolve().then(loadTerminal).then(value=>{Terminal=value;loading=false;schedule();},()=>{loading=false;});
     }
     continue;
    }
    // Yield between remote reports so glyph measurement does not monopolize a frame.
    if(initialized>=batchSize){schedule();return;}
    // Reuse capacity only from hidden sibling panels, never from a displayed report.
    if(rendered.size>=maxReports){
     spare??=[...rendered].filter(inactive).reverse();
     const entry=spare.pop();if(!entry)continue;
     release(...entry);
    }
    const host=doc.createElement('div');host.className='flow-nq-terminal';host.dataset.flowOwned='';host.setAttribute('aria-label','彩色终端报告');pre.after(host);
    const value={host,code,hidden:pre.hidden,text:observe?text:null};rendered.set(pre,value);
    const fallback=()=>{if(rendered.get(pre)===value){failed.set(code,text);release(pre,value);}};
    try{
     const fontSize=w.innerWidth<600?8:14,cols=Math.max(40,Math.min(240,Math.floor(((host.clientWidth||800)-24)/(fontSize*.6))));
     const term=new Terminal({theme:{background:'#282c34'},fontFamily:'Consolas, "xyBarMono", Courier New, monospace',fontSize,rows:Math.min(2001,text.split('\n').length+1),cols,convertEol:true,cursorBlink:false,disableStdin:true,scrollback:5000,screenReaderMode:true});
     value.term=term;term.open(host);initialized++;pre.hidden=true;
     term.write(text+'\x1b[?25l',()=>{
      if(!host.isConnected||rendered.get(pre)!==value)return;
      try{term.resize(cols,Math.min(5000,Math.max(term.rows,term.buffer.active.length)));term.scrollToTop();}catch{fallback();}
     });
    }catch{fallback();}
   }
  }
 }
 function schedule(){if(enabled&&w.document===doc&&!frame)frame=w.requestAnimationFrame(()=>{frame=0;scan();});}
 function sync(value){
  const next=!!value;if(next===enabled){if(next)schedule();return;}enabled=next;
  if(!next){observer?.disconnect();sources?.disconnect();if(frame)w.cancelAnimationFrame(frame);frame=0;for(const [pre,v]of rendered)release(pre,v);for(const v of tabs.values())v.cleanup();tabs.clear();failed=new WeakMap();return;}
  if(observe){observer=new EditorObserver(records=>{const measuring=terminalMeasureFilter();if(records.some(r=>!measuring(r)&&!r.target.closest?.('.flow-nq-terminal')))schedule();});observer.observe(doc,{childList:true,subtree:true,attributes:true,attributeFilter:['class','style']});}schedule();
 }
 return {sync,refresh:schedule};
}
