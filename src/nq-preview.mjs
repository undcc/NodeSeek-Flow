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
export function appearanceNqPreview(doc,{Terminal=globalThis.Terminal,loadTerminal=nqTerminal,visible=n=>!!n?.getClientRects().length&&!n.closest('[hidden]'),rootSelector='#editor .markHtml-wrapper',observe=true,maxReports=10,batchSize=Infinity}={}){
 const w=doc.defaultView,rendered=new Map(),tabs=new Map();let enabled=false,observer,frame=0,loading=false,loadAttempted=false;
 function release(pre,value){value.term.dispose();value.host.remove();pre.hidden=value.hidden;rendered.delete(pre);}
 function scan(){
  if(!enabled||w.document!==doc)return;
  for(const [pre,v]of rendered)if(!pre.isConnected||!pre.closest(rootSelector))release(pre,v);
  for(const [root,v]of tabs)if(!root.isConnected){v.cleanup();tabs.delete(root);}
  const previews=doc.querySelectorAll(rootSelector);let initialized=0;
  for(const preview of previews){
   // Initialize only raw title/body pairs left by split preview.
   for(const root of preview.querySelectorAll('.nsk-magic-tabs')){
    if(tabs.has(root)||root.classList.contains('enabled'))continue;
    const titles=[...root.children].filter(n=>n.classList.contains('nsk-magic-tab-title')),bodies=titles.map(n=>n.nextElementSibling);
    if(!titles.length||bodies.some(n=>!n?.classList.contains('nsk-magic-tab-body')))continue;
    // Native initialized titles are moved under a header; only own the still-direct raw pairs.
    const originals=titles.map((n,i)=>({n,active:n.classList.contains('is-active'),style:n.getAttribute('style'),role:n.getAttribute('role'),tab:n.getAttribute('tabindex'),bodyStyle:bodies[i].getAttribute('style')}));
    const choose=index=>{titles.forEach((n,i)=>{n.classList.toggle('is-active',i===index);n.setAttribute('aria-selected',String(i===index));n.tabIndex=i===index?0:-1;bodies[i].style.display=i===index?'':'none';});schedule();};
    const handlers=titles.map((n,i)=>{n.setAttribute('role','tab');const click=()=>choose(i),key=e=>{if(!['ArrowLeft','ArrowRight','Home','End','Enter',' '].includes(e.key))return;e.preventDefault();const next=e.key==='Home'?0:e.key==='End'?titles.length-1:e.key==='ArrowLeft'?(i+titles.length-1)%titles.length:e.key==='ArrowRight'?(i+1)%titles.length:i;choose(next);titles[next].focus();};n.addEventListener('click',click);n.addEventListener('keydown',key);return {n,click,key};});
    root.classList.add('flow-nq-tabs','enabled');choose(0);tabs.set(root,{cleanup(){root.classList.remove('flow-nq-tabs','enabled');handlers.forEach(({n,click,key})=>{n.removeEventListener('click',click);n.removeEventListener('keydown',key);n.removeAttribute('aria-selected');});originals.forEach((o,i)=>{o.n.classList.toggle('is-active',o.active);for(const [key,val]of [['style',o.style],['role',o.role],['tabindex',o.tab]]){if(val===null)o.n.removeAttribute(key);else o.n.setAttribute(key,val);}if(o.bodyStyle===null)bodies[i].removeAttribute('style');else bodies[i].setAttribute('style',o.bodyStyle);});}});
   }
   for(const code of preview.querySelectorAll('code.language-ansi')){
    const pre=code.parentElement;if(!pre?.matches('pre')||rendered.has(pre)||!visible(pre)||rendered.size>=maxReports)continue;
    const text=nqAnsiText(code).trim();if(!text||text.length>262144||text.split('\n').length>2000)continue;
    if(!Terminal){
     if(!loading&&!loadAttempted){
      loading=true;loadAttempted=true;
      Promise.resolve().then(loadTerminal).then(value=>{Terminal=value;loading=false;schedule();},()=>{loading=false;});
     }
     continue;
    }
    // Yield between remote reports so glyph measurement does not monopolize a frame.
    if(initialized>=batchSize){schedule();return;}
    const host=doc.createElement('div');host.className='flow-nq-terminal';host.dataset.flowOwned='';host.setAttribute('aria-label','彩色终端报告');pre.after(host);
    try{
     const fontSize=w.innerWidth<600?8:14,cols=Math.max(40,Math.min(240,Math.floor(((host.clientWidth||800)-24)/(fontSize*.6))));
     const term=new Terminal({theme:{background:'#282c34'},fontFamily:'Consolas, "xyBarMono", Courier New, monospace',fontSize,rows:Math.min(2001,text.split('\n').length+1),cols,convertEol:true,cursorBlink:false,disableStdin:true,scrollback:5000,screenReaderMode:true});
     term.open(host);initialized++;const value={host,term,hidden:pre.hidden};rendered.set(pre,value);pre.hidden=true;
     term.write(text+'\x1b[?25l',()=>{if(!host.isConnected)return;term.resize(cols,Math.min(5000,Math.max(term.rows,term.buffer.active.length)));term.scrollToTop();});
    }catch{host.remove();}
   }
  }
 }
 function schedule(){if(enabled&&w.document===doc&&!frame)frame=w.requestAnimationFrame(()=>{frame=0;scan();});}
 function sync(value){
  const next=!!value;if(next===enabled){if(next)schedule();return;}enabled=next;
  if(!next){observer?.disconnect();if(frame)w.cancelAnimationFrame(frame);frame=0;for(const [pre,v]of rendered)release(pre,v);for(const v of tabs.values())v.cleanup();tabs.clear();return;}
  if(observe){observer=new w.MutationObserver(records=>{if(records.some(r=>!r.target.closest?.('.flow-nq-terminal')))schedule();});observer.observe(doc,{childList:true,subtree:true,attributes:true,attributeFilter:['class','style']});}schedule();
 }
 return {sync};
}
