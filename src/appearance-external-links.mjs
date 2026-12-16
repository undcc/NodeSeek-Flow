import {terminalMeasureFilter} from './terminal-measure.mjs';
import {cleanAffiliateUrl} from './affiliate-core.mjs';
// Only recognized NodeSeek wrappers are decoded; merchant cleaning is local and opt-in.
function externalJumpParts(href, baseURL) {
  if (typeof href !== 'string' || !href || /[\u0000-\u0020\u007f\\]/.test(href)) return null;
  try {
    const base = new URL(baseURL);
    if (base.protocol !== 'https:' || !/^(www\.)?nodeseek\.com$/.test(base.hostname) || base.port) return null;
    let raw = href;
    const seen = new Set(), wrappers = [];
    for (let depth = 0; depth < 4; depth++) {
      const jump = new URL(raw, base.origin);
      if (jump.origin !== base.origin || jump.pathname !== '/jump' || jump.username || jump.password || jump.hash) return null;
      if (seen.has(jump.href)) return null;
      seen.add(jump.href);
      // Firefox content worlds may not expose URLSearchParams iterator symbols.
      let count = 0;
      jump.searchParams.forEach(() => { count++; });
      if (count !== 1 || !jump.searchParams.has('to')) return null;
      // Validate the outer encoding; URLSearchParams.get performs the one actual decode.
      decodeURIComponent(jump.search);
      const target = jump.searchParams.get('to');
      wrappers.push(raw.slice(0,raw.indexOf('=')+1));
      if (!/^https?:\/\//i.test(target) || /[\u0000-\u0020\u007f\\\uFFFD]/.test(target)) return null;
      const url = new URL(target);
      if (url.username || url.password) return null;
      if (url.origin === base.origin && url.pathname === '/jump') { raw = target; continue; }
      // NodeSeek-internal destinations aren't external-link navigation.
      if (/^(www\.)?nodeseek\.com$/.test(url.hostname)) return null;
      return {target,wrappers};
    }
  } catch { /* Malformed or ambiguous links retain the original site's behavior. */ }
  return null;
}

export function directExternalTarget(href,baseURL){return externalJumpParts(href,baseURL)?.target??null;}

export function deriveExternalLink(href,baseURL,{direct=true,affiliate={enabled:false,excludedHosts:[]}}={}){
  const unchanged={url:href,affChanged:false,originalTarget:null};
  const parts=externalJumpParts(href,baseURL);
  let target=parts?.target;
  if(!parts){
    if(typeof href!=='string'||!/^https?:\/\//i.test(href))return unchanged;
    try{const u=new URL(href);if(u.username||u.password||/^(www\.)?nodeseek\.com$/.test(u.hostname))return unchanged;}catch{return unchanged;}
    target=href;
  }
  const clean=cleanAffiliateUrl(target,affiliate);
  let url=clean.url;
  if(parts&&!direct){
    if(!clean.changed)return {...unchanged,originalTarget:target};
    for(let i=parts.wrappers.length-1;i>=0;i--)url=parts.wrappers[i]+encodeURIComponent(url);
  }
  return {url,affChanged:clean.changed,originalTarget:target,ruleId:clean.ruleId};
}

export function appearanceExternalLinks(doc,{PageObserver=doc.defaultView.MutationObserver,onContext=()=>{},now=()=>Date.now(),isTrustedEvent=event=>event.isTrusted}={}) {
  const win = doc.defaultView;
  const content = '.post-content,.signature';
  const excluded = 'form,#editor,.md-editor,.CodeMirror,.cm-editor,[contenteditable]:not([contenteditable="false"]),[role="button"],button,[download]';
  const owned = new Map(), pending = new Set();
  const events = ['pointerdown','mousedown','click','auxclick','contextmenu','keydown'];
  let enabled = false, queued = false, generation = 0, configuration='', options={direct:true,affiliate:{enabled:false,excludedHosts:[]}}, context=null;

  function eligible(link) {
    return link?.tagName === 'A' && link.isConnected && link.ownerDocument === doc
      && link.closest(content) && !link.closest(excluded) && !link.querySelector('img,picture,video');
  }
  function restore(link) {
    const state = owned.get(link);
    if (!state) return;
    owned.delete(link);
    if (link.getAttribute('href') === state.applied) link.setAttribute('href', state.original);
  }
  function process(link) {
    if (!enabled) return;
    if (!eligible(link)) { restore(link); return; }
    const href = link.getAttribute('href'), state = owned.get(link);
    if (state?.applied === href) return;
    // Treat site-updated links as authoritative; never restore stale URLs.
    owned.delete(link);
    const result=deriveExternalLink(href,doc.location.href,options);
    if(result.url===href)return;
    owned.set(link,{original:href,applied:result.url,affChanged:result.affChanged,originalTarget:result.originalTarget});
    link.setAttribute('href',result.url);
  }
  function collect(node) {
    if (node.nodeType !== 1) return;
    if (node.matches('a[href]')) pending.add(node);
    for (const link of node.querySelectorAll('a[href]')) pending.add(link);
  }
  function schedule() {
    if (queued) return;
    queued = true;
    const token = generation;
    win.queueMicrotask(() => {
      if (token !== generation || !enabled) return;
      queued = false;
      for (const link of pending) process(link);
      pending.clear();
      // Release detached/moved nodes so long threads don't keep removed pages alive.
      for (const link of owned.keys()) if (!eligible(link)) restore(link);
    });
  }
  const observer = new PageObserver(records => {
    const measuring = terminalMeasureFilter();
    let changed = false;
    for (const record of records) {
      if (measuring(record)) continue;
      changed = true;
      if (record.type === 'attributes') {
        const link = record.target.closest('a');
        if (link) pending.add(link);
        if (record.attributeName !== 'href') collect(record.target);
      } else {
        const link = record.target.nodeType === 1 && record.target.closest('a');
        if (link) pending.add(link);
        record.addedNodes.forEach(collect);
      }
    }
    if (changed) schedule();
  });
  function beforeInteraction(event) {
    if (event.type === 'keydown' && event.key !== 'Enter') return;
    const node = event.target?.nodeType === 1 ? event.target : event.target?.parentElement;
    const link = node?.closest('a[href]');
    if (link) process(link);
    if(event.type==='contextmenu'){
      context=null;
      const state=owned.get(link);
      if(isTrustedEvent(event)&&eligible(link)&&state?.affChanged){
        const nonce=win.crypto.randomUUID();
        context={link,nonce,generation,href:state.applied,page:doc.location.href,expiresAt:now()+120000};
        Promise.resolve(onContext({nonce,expiresAt:context.expiresAt})).catch(()=>{if(context?.nonce===nonce)context=null;});
      }
    }
    // Keep native clicks, modifier keys and link targets unchanged.
  }
  function reset() {
    enabled = false; generation++; queued = false; context=null; configuration='';
    observer.disconnect(); pending.clear();
    for (const type of events) doc.removeEventListener(type, beforeInteraction, true);
    for (const link of owned.keys()) restore(link);
  }
  function sync(value) {
    const config=typeof value==='boolean'?{active:value,direct:value,affiliate:{enabled:false,excludedHosts:[]}}:value;
    if(!config?.active||(!config.direct&&!config.affiliate?.enabled)){if(enabled)reset();return;}
    const next=JSON.stringify(config);
    if(enabled&&configuration===next)return;
    if(enabled)reset();
    options={direct:config.direct,affiliate:config.affiliate||{enabled:false,excludedHosts:[]}};
    configuration=next;enabled=true;
    observer.observe(doc, {subtree:true,childList:true,attributes:true,attributeFilter:['href','contenteditable','role','download']});
    for (const type of events) doc.addEventListener(type, beforeInteraction, true);
    for (const root of doc.querySelectorAll(content)) collect(root);
    for (const link of pending) process(link);
    pending.clear();
  }
  function resolveContext(nonce,linkUrl){
    const c=context;context=null;
    if(!c||c.nonce!==nonce||c.expiresAt<now()||c.generation!==generation||c.page!==doc.location.href||!eligible(c.link)||c.link.getAttribute('href')!==c.href)return null;
    const state=owned.get(c.link);
    if(!state?.affChanged)return null;
    try{if(new URL(linkUrl,doc.location.href).href!==new URL(state.applied,doc.location.href).href)return null;}catch{return null;}
    const raw=deriveExternalLink(state.original,doc.location.href,{direct:options.direct}).url;
    return new URL(raw,doc.location.href).href;
  }
  return {sync,reset,resolveContext,dispose:reset};
}
