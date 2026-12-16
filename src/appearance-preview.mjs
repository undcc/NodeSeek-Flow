import {terminalMeasureFilter} from './terminal-measure.mjs';
import {flowIcon,showFlowScrollLockedDialog} from './appearance-dom.mjs';
// Preview reads only its own preferences.
export function previewPostURL(href,origin){
  try{const u=new URL(href,origin);return u.origin===origin&&!u.username&&!u.password&&/^\/post-[1-9]\d*-[1-9]\d*\/?$/.test(u.pathname)?u:null;}catch{return null;}
}
export function isFlowPreviewFrame(doc){
  try{return doc.defaultView!==doc.defaultView.top&&doc.defaultView.frameElement?.matches('iframe.flow-topic-frame[data-flow-preview-frame]')===true;}catch{return false;}
}
function previewBodyReady(doc){
  const root=doc.documentElement,body=doc.querySelector('.nsk-post .post-content');
  return !!(root?.hasAttribute('data-flow-preview-frame')&&root.hasAttribute('data-flow-style')&&root.dataset.flowPage==='post'&&body&&(body.textContent.trim()||body.querySelector('img,video,audio,canvas,svg,iframe,hr')));
}
export function notifyPreviewBodyReady(doc){
  if(!isFlowPreviewFrame(doc)||!previewBodyReady(doc))return;
  // Signal through the owned frame without passing page-controlled readiness data.
  const frame=doc.defaultView.frameElement;
  frame.dispatchEvent(new frame.ownerDocument.defaultView.Event('flow-preview-ready'));
}
// Resume after a rendering opportunity, preserving order and instance ownership.
export function previewInitialization(win,steps,{valid=()=>true,complete=()=>{},failed=()=>{}}={}){
  let stopped=false,raf=null,timer=null,index=0;
  const cancel=()=>{stopped=true;win.cancelAnimationFrame(raf);win.clearTimeout(timer);};
  const next=()=>{
    if(stopped)return;
    raf=win.requestAnimationFrame(()=>{raf=null;timer=win.setTimeout(()=>{
      timer=null;if(stopped)return;
      if(!valid()){cancel();complete(false);return;}
      try{steps[index++]();}catch(error){cancel();failed(error);return;}
      if(stopped)return;
      if(index<steps.length)next();else{cancel();complete(true);}
    },0);});
  };
  if(steps.length)next();else complete(true);
  return cancel;
}
export function topicPreview(doc,{onView=()=>{}}={}){
  const win=doc.defaultView,entries=new Map();
  let modal=null,frame=null,shownDocument=null,openLink=null,status=null,closeButton=null,timeout=null,releaseFrame=()=>{},trigger=null,position=null,route='',identity='';
  const el=(tag,cls,text)=>{const n=doc.createElement(tag);n.className=cls;if(text!==undefined)n.textContent=text;return n;};
  const account=()=>(doc.querySelector('.user-card .Username')||doc.querySelector('.user-card .user-name a')||doc.querySelector('.user-card a[href^="/space/"]'))?.getAttribute('href')||'guest';
  const visible=n=>n.getClientRects().length>0;
  const controls=d=>[...d.querySelectorAll('button:not(:disabled),a[href],input:not(:disabled),textarea:not(:disabled),select:not(:disabled),[tabindex]')].filter(n=>n.tabIndex>=0&&visible(n));
  function close(){if(modal?.open)modal.close();}
  function focusFrame(edge){
    try{const d=frame?.contentDocument,nodes=d&&controls(d);if(nodes?.length)(edge==='last'?nodes.at(-1):nodes[0]).focus({preventScroll:true});else frame?.focus();}catch{closeButton?.focus();}
  }
  function cleanup(){
    if(!modal)return;
    win.clearTimeout(timeout);releaseFrame();releaseFrame=()=>{};shownDocument=null;
    // Notify the isolated child entry before detaching its document and request queue.
    try{frame?.contentDocument?.dispatchEvent(new win.CustomEvent('flow-preview-dispose'));}catch{/* Cross-origin navigation has no Flow child controller. */}
    frame?.remove();frame=null;modal.remove();modal=null;
    if(position)win.scrollTo({...position,behavior:'instant'});
    if(trigger?.isConnected&&!trigger.closest('[data-flow-lf-hidden]'))trigger.focus({preventScroll:true});
    else doc.querySelector('.flow-lf-summary button,.flow-lf-launcher')?.focus({preventScroll:true});
    trigger=null;position=null;onView(null);
  }
  function failure(text){if(status){status.textContent=text;status.hidden=false;}if(frame)frame.hidden=true;}
  function loaded(current,early=false){
    if(frame!==current||!modal?.open)return;
    let d,url;try{d=current.contentDocument;url=previewPostURL(d?.location.href,win.location.origin);}catch{/* Cross-origin redirect or blocked frame. */}
    if(!d||!url||!d.querySelector('.nsk-post,.comment-container')){
      if(early)return;
      win.clearTimeout(timeout);releaseFrame();releaseFrame=()=>{};shownDocument=null;
      failure('暂时无法预览，请用右上角打开帖子。');return;
    }
    if(early&&!previewBodyReady(d))return;
    win.clearTimeout(timeout);
    current.hidden=false;status.hidden=true;openLink.href=url.href;
    // Resource completion must not duplicate listeners or the initial history update.
    if(shownDocument===d)return;
    releaseFrame();releaseFrame=()=>{};shownDocument=d;
    const child=d.defaultView,blocked=new WeakSet();
    const syncLink=()=>{const next=previewPostURL(child.location.href,win.location.origin);if(next){openLink.href=next.href;onView(d);}};
    onView(d);
    const capture=e=>{if(e.key==='Escape'&&(d.fullscreenElement||e.target.closest?.('.flow-reply-dock')||[...d.querySelectorAll('dialog[open],[role="dialog"],.search-overlay,.md-editor-fullscreen,.CodeMirror-fullscreen,.fullscreen-editor')].some(visible)))blocked.add(e);};
    const key=e=>{
      if(e.defaultPrevented||blocked.has(e))return;
      if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close();}
      if(e.key==='Tab'){
        const nodes=controls(d);
        if(e.shiftKey&&d.activeElement===nodes[0]){e.preventDefault();closeButton.focus({preventScroll:true});}
        else if(!e.shiftKey&&d.activeElement===nodes.at(-1)){e.preventDefault();openLink.focus({preventScroll:true});}
      }
    };
    d.addEventListener('keydown',capture,true);d.addEventListener('keydown',key);child.addEventListener('hashchange',syncLink);child.addEventListener('popstate',syncLink);
    const navigation=child.navigation;
    const observer=new win.MutationObserver(records=>{
      if(scoped&&(!content.isConnected||!title.isConnected||!sidebar.isConnected)){
        observer.disconnect();scoped=false;
        observer.observe(d.body,{childList:true,subtree:true});
      }
      const measuring=terminalMeasureFilter();
      if(records.some(r=>!measuring(r)))syncLink();
    });
    // Native pagination can change the URL without replacing any comments.
    const content=d.querySelector('.nsk-post .post-content'),title=d.querySelector('.nsk-post h1'),sidebar=d.getElementById('nsk-right-panel-container');
    let scoped=!!(navigation?.currentEntry&&content&&title&&sidebar);
    if(scoped){
      navigation.addEventListener('currententrychange',syncLink);
      // Track late identity/title updates and structural replacements outside the terminal.
      for(const node of [content,title,sidebar]){
        for(let n=node;n&&n!==d.documentElement;n=n.parentElement)observer.observe(n,{childList:true});
      }
      for(const node of [title,sidebar])observer.observe(node,{childList:true,subtree:true});
    }else observer.observe(d.body,{childList:true,subtree:true});
    releaseFrame=()=>{
      observer.disconnect();
      // Navigated frames may revoke their sandbox wrappers.
      try{d.removeEventListener('keydown',capture,true);d.removeEventListener('keydown',key);}catch{}
      try{child.removeEventListener('hashchange',syncLink);child.removeEventListener('popstate',syncLink);}catch{}
      try{navigation?.removeEventListener('currententrychange',syncLink);}catch{}
    };
  }
  function open(url,label,button){
    if(modal?.open||!doc.body||!doc.documentElement.hasAttribute('data-flow-style'))return;
    trigger=button;position={left:win.scrollX,top:win.scrollY};route=win.location.href;identity=account();
    modal=el('dialog','flow-topic-preview');modal.dataset.flowOwned='';modal.setAttribute('aria-labelledby','flow-preview-label');
    const header=el('header','flow-preview-top'),title=el('span','flow-preview-label','帖子预览'),actions=el('div','flow-preview-actions');title.id='flow-preview-label';
    openLink=el('a','flow-preview-open','打开帖子');openLink.href=url.href;openLink.target='_blank';openLink.rel='noopener';openLink.setAttribute('aria-label','打开帖子（新标签页）');openLink.append(flowIcon(doc,'external'));
    // Native pagination may replace content via pushState without an iframe load event.
    const refreshOpenLink=()=>{try{const next=previewPostURL(frame?.contentDocument?.location.href,win.location.origin);if(next)openLink.href=next.href;}catch{}};
    openLink.addEventListener('pointerdown',refreshOpenLink);openLink.addEventListener('click',refreshOpenLink);openLink.addEventListener('focus',refreshOpenLink);
    closeButton=el('button','flow-preview-close');closeButton.type='button';closeButton.setAttribute('aria-label','关闭预览');closeButton.dataset.flowTip='关闭（Esc）';closeButton.append(flowIcon(doc,'close'));closeButton.addEventListener('click',close);
    actions.append(openLink,closeButton);header.append(title,actions);
    const host=el('div','flow-preview-host');status=el('p','flow-preview-status','正在打开帖子…');status.setAttribute('role','status');
    frame=el('iframe','flow-topic-frame');frame.dataset.flowPreviewFrame='';frame.title=`帖子：${label}`;const current=frame;
    frame.addEventListener('flow-preview-ready',()=>loaded(current,true));
    frame.addEventListener('load',()=>loaded(current));frame.src=url.href;host.append(frame,status);modal.append(header,host);
    let outsideDown=false;
    const outside=e=>{const r=modal.getBoundingClientRect();return e.target===modal&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom);};
    modal.addEventListener('pointerdown',e=>{outsideDown=outside(e);});modal.addEventListener('pointerup',e=>{if(outsideDown&&outside(e))close();outsideDown=false;});modal.addEventListener('pointercancel',()=>{outsideDown=false;});
    modal.addEventListener('keydown',e=>{
      if(e.key==='Tab'){
        if(e.shiftKey&&doc.activeElement===openLink){e.preventDefault();focusFrame('last');}
        else if(!e.shiftKey&&doc.activeElement===closeButton){e.preventDefault();focusFrame('first');}
      }
      if(e.key==='Escape')e.stopPropagation();
    });
    modal.addEventListener('close',cleanup,{once:true});doc.body.append(modal);showFlowScrollLockedDialog(modal);closeButton.focus({preventScroll:true});
    timeout=win.setTimeout(()=>{if(frame===current&&modal?.open&&!status.hidden)failure('页面加载较慢，请用右上角打开帖子。');},15000);
  }
  // Only the document in this controller's currently open iframe can attest a preview.
  function ownsPostDocument(href) {
    if (!modal?.open || !frame?.isConnected || !modal.contains(frame)) return false;
    try {
      const requested = previewPostURL(href, win.location.origin);
      const current = previewPostURL(frame.contentDocument.location.href, win.location.origin);
      return Boolean(current && requested && current.pathname === requested.pathname && current.search === requested.search);
    } catch {
      return false;
    }
  }
  function remove(entry){
    const {tail,anchor,button}=entry;
    // Preserve native replacements/unknown content inserted inside our time wrapper.
    const native=[...tail.childNodes].filter(n=>n!==button);
    if(anchor.isConnected)anchor.replaceWith(...native);else tail.before(...native);
    anchor.remove();tail.remove();
  }
  function sync(){
    if(win!==win.top)return;
    if(modal&&(route!==win.location.href||identity!==account()||!trigger?.isConnected))close();
    const wanted=new Set();
    for(const row of doc.querySelectorAll('#nsk-body-left .post-list-item')){
      const link=row.querySelector('.post-title a[href]'),time=row.querySelector('.info-last-comment-time'),url=link&&previewPostURL(link.getAttribute('href'),win.location.origin);
      if(!time||!url||!time.closest('.post-info')||!link.textContent.trim())continue;
      wanted.add(row);let entry=entries.get(row);
      if(entry&&(entry.time!==time||entry.tail.parentNode!==time.closest('.post-info'))){remove(entry);entries.delete(row);entry=null;}
      if(!entry){
        const anchor=doc.createComment('NodeSeek Flow preview original time'),tail=el('span','flow-preview-tail'),button=el('button','flow-preview-trigger','预览');tail.dataset.flowOwned='';button.type='button';button.setAttribute('aria-haspopup','dialog');
        time.before(anchor,tail);tail.append(time,button);entry={time,tail,anchor,button,url,label:link.textContent.trim()};entries.set(row,entry);
        button.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();const currentLink=row.querySelector('.post-title a[href]'),currentURL=currentLink&&previewPostURL(currentLink.getAttribute('href'),win.location.origin);if(currentURL)open(currentURL,currentLink.textContent.trim(),button);});
      }
      entry.button.setAttribute('aria-label',`预览：${link.textContent.trim()}`);
    }
    for(const [row,entry]of entries)if(!wanted.has(row)){remove(entry);entries.delete(row);}
  }
  function reset(){close();if(modal)cleanup();for(const entry of entries.values())remove(entry);entries.clear();}
  return {sync,reset,ownsPostDocument,openPost(href,label,button){const url=previewPostURL(href,win.location.origin);if(url&&button?.isConnected)open(url,label,button);}};
}
