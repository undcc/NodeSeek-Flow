// Cache the last hidden xterm glyph probe only for this observer delivery.
export function terminalMeasureFilter(){
 let probe;
 return record=>{
  if(record.type!=='childList')return false;
  const el=record.target;
  if(el===probe)return true;
  if(el.localName!=='span'||!el.classList.contains('xterm-char-measure-element')||
    !el.parentElement?.classList.contains('xterm-width-cache-measure-container')||el.childElementCount)return false;
  probe=el;
  return true;
 };
}

// Native xterm creates rows before the embedMode class is applied.
const reportScreenSelector=[
 '.post-content .terminal-container.embedMode .terminal.xterm .xterm-screen',
 '.post-content .terminal-container>.terminal-padding>.xterm-wrapper>.terminal.xterm .xterm-screen',
 ':is(.post-content,.flow-discussion-context-body) .flow-nq-terminal[data-flow-owned]>.terminal.xterm .xterm-screen'
].join(',');
function reportScreen(node){
 const screen=node.closest(reportScreenSelector);
 return screen&&!screen.closest('.md-editor,.markHtml-wrapper,[contenteditable]')?screen:null;
}

// Coalesce plain ANSI appends and row styles within one delivery only.
function reportBatch(records){
 let code,rows,appending,kept;
 for(let i=0;i<records.length;i++){
  const r=records[i],el=r.target;
  let repeat=false;
  if(r.type==='childList'&&el.localName==='code'){
   if(el!==code&&el.classList.contains('language-ansi')&&el.parentElement?.localName==='pre'&&
      el.closest('.post-content')&&!el.closest('.md-editor,.markHtml-wrapper,[contenteditable]'))code=el;
   else if(el===code&&!r.removedNodes.length&&r.addedNodes.length===1){
    const n=r.addedNodes[0];
    repeat=n.nodeType===3||n.localName==='span'&&!n.hasChildNodes()&&n.attributes.length===1&&/^\d{1,3}$/.test(n.getAttribute('data-ansicode'));
   }
  }else if(r.type==='childList'&&el.localName==='div'&&el.classList.contains('xterm-rows')){
   // Only plain, empty rows still mounted in this screen are interchangeable.
   if(el!==appending){if(reportScreen(el))appending=el;}
   else if(!r.removedNodes.length&&r.addedNodes.length===1){
    const row=r.addedNodes[0];
    repeat=row.localName==='div'&&row.parentElement===el&&!row.hasChildNodes()&&row.attributes.length===1&&row.hasAttribute('style');
   }
  }else if(r.attributeName==='style'&&el.localName==='div'){
   const parent=el.parentElement;
   if(parent&&parent===rows)repeat=true;
   else if(parent?.classList.contains('xterm-rows')&&reportScreen(parent))rows=parent;
  }
  if(repeat)kept??=records.slice(0,i);
  else kept?.push(r);
 }
 return kept||records;
}

// Watch the path to native xterm screens shallowly and all adjacent subtrees normally.
export function terminalPageObserver(win,notify){
 const doc=win.document;
 if(!/^\/post-\d+-\d+\/?$/.test(win.location.pathname))return new win.MutationObserver(notify);
 const screens=new Set();
 const maxTargets=512;
 let root,options,paths,targets,limited=false;
 const source=new win.MutationObserver(records=>notify(collect(records)));
 function collect(records){
  const batch=records.length>1?reportBatch(records):records;
  update(batch);return batch;
 }
 function observe(){
  if(!targets){source.observe(root,options);return;}
  const direct={...options,subtree:false};
  for(const node of targets)source.observe(node,paths.has(node)?direct:options);
 }
 function rebuild(){
  const path=new Set(),next=new Set();
  // Keep a single subtree subscription when a large thread would need many targets.
  for(const screen of screens){
   for(let n=screen;n&&!path.has(n);n=n.parentNode){
    path.add(n);next.add(n);
    if(path.size>maxTargets){limited=true;break;}
    if(n===root)break;
   }
   if(limited)break;
  }
  if(!limited)for(const node of path){
   if(screens.has(node))continue;
   for(const child of node.childNodes){
    next.add(child);
    if(next.size>maxTargets){limited=true;break;}
   }
   if(limited)break;
  }
  if(limited)screens.clear();
  source.disconnect();
  paths=screens.size?path:null;
  targets=paths?next:null;
  observe();
 }
 function update(records){
  if(limited||!root||!records.length)return;
  let changed=false,validate=false,probe,additions;
  const measuring=terminalMeasureFilter();
  for(const r of records){
   if(paths?.has(r.target)){
    if(r.type==='childList'){
     if(r.removedNodes.length)changed=true;
     else if(!changed&&!screens.has(r.target)){
      additions??=[];
      if(targets.size+additions.length+r.addedNodes.length>maxTargets)changed=true;
      else for(const node of r.addedNodes)additions.push(node);
     }
    }
    if(r.attributeName==='class')validate=true;
   }
   if(probe===r.target||!measuring(r))continue;
   probe=r.target;
   const cache=probe.parentElement;
   if(cache.getAttribute('aria-hidden')!=='true'||!cache.parentElement?.classList.contains('xterm-helpers'))continue;
   const screen=reportScreen(cache);
   if(screen&&!screens.has(screen)){screens.add(screen);changed=true;}
  }
  if(!changed&&!validate&&!additions)return;
  for(const screen of screens){
   if(root.contains(screen)&&reportScreen(screen)===screen&&screen.querySelector('.xterm-helpers>.xterm-width-cache-measure-container[aria-hidden="true"]'))continue;
   screens.delete(screen);changed=true;
  }
  if(changed){rebuild();return;}
  // New siblings need only their own subtree subscriptions.
  if(additions)for(const node of additions){
   if(targets.has(node))continue;
   targets.add(node);source.observe(node,options);
  }
 }
 return {
  observe(target,config){root=target;options=config;observe();},
  takeRecords(){return collect(source.takeRecords());},
  disconnect(){source.disconnect();screens.clear();root=options=paths=targets=null;limited=false;}
 };
}
