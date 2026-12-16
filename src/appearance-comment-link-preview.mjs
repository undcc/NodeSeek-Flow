import {terminalMeasureFilter} from './terminal-measure.mjs';
import {commentPreviewURL,commentPreviewResponse} from './comment-link-preview-core.mjs';

export function commentLinkPreview(doc,{PageObserver=doc.defaultView.MutationObserver,queue,accountOf,delay=350,leaveDelay=180,timeout=10000}={}){
  const win=doc.defaultView,attributes=new Map();
  const frame=win.requestAnimationFrame?.bind(win)||win.setTimeout.bind(win),cancelFrame=win.cancelAnimationFrame?.bind(win)||win.clearTimeout.bind(win);
  let enabled=false,disposed=false,touchFocus=false,container=null,card=null,content=null,anchor=null,suppressed=null;
  let openTimer=0,closeTimer=0,timeoutTimer=0,scanFrame=0,generation=0,controller=null,focusOnReady=false,identity=null,path='',activeHref='',activeTarget='',activeRel='';
  const owner=()=>accountOf?.(doc)||null;
  const element=(tag,cls,text)=>{const n=doc.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
  function eligible(node){
    const a=node?.closest?.('a[href]'),body=a?.closest('.post-content'),row=body?.parentElement;
    if(!enabled||!a?.isConnected||!container?.contains(a)||!row?.matches('li.content-item')||!row.closest('ul.comments')||a.closest('pre,code,.signature,[contenteditable],.blocked-comment,[hidden],[inert],[data-flow-lf-hidden]'))return null;
    return commentPreviewURL(a.getAttribute('href'),win.location.href)?a:null;
  }
  function restoreLink(a){
    const original=attributes.get(a);if(!original)return;
    for(const [name,value]of original)value===null?a.removeAttribute(name):a.setAttribute(name,value);
    attributes.delete(a);
  }
  function decorate(a){
    if(attributes.has(a))return;
    const names=['aria-controls','aria-haspopup','aria-expanded','aria-description','data-flow-link-preview'];
    if(a.hasAttribute('data-flow-link-preview')&&a.getAttribute('aria-controls')==='flow-comment-link-preview')for(const name of names)a.removeAttribute(name);
    attributes.set(a,new Map(names.map(name=>[name,a.getAttribute(name)])));
    a.setAttribute('data-flow-link-preview','');a.setAttribute('aria-haspopup','dialog');
    a.setAttribute('aria-controls','flow-comment-link-preview');a.setAttribute('aria-expanded','false');
    a.setAttribute('aria-description','悬停预览帖子；向下箭头进入预览，Tab浏览标题和摘要，Esc关闭，Enter打开链接。');
  }
  function valid(token=generation){
    return enabled&&!disposed&&token === generation&&win.document===doc&&path===win.location.href&&identity!==null&&identity===owner()&&anchor!==null&&anchor.href===activeHref&&anchor.target===activeTarget&&anchor.rel===activeRel&&eligible(anchor)===anchor&&doc.documentElement.hasAttribute('data-flow-style');
  }
  function hide(restore=false){
    win.clearTimeout(openTimer);win.clearTimeout(closeTimer);win.clearTimeout(timeoutTimer);generation++;
    controller?.abort();controller=null;
    const old=anchor;anchor=null;focusOnReady=false;if(card)card.hidden=true;
    if(old&&attributes.has(old))old.setAttribute('aria-expanded','false');
    if(restore&&old?.isConnected){suppressed=old;old.focus({preventScroll:true});}
  }
  function dismiss(){suppressed=anchor;hide(!!card?.contains(doc.activeElement));}
  function position(){
    if(!valid()){hide();return;}
    const margin=12,width=doc.documentElement.clientWidth;
    card.style.maxWidth=Math.max(0,width-24)+'px';card.style.maxHeight=Math.max(0,win.innerHeight-24)+'px';
    const r=anchor.getBoundingClientRect(),w=card.offsetWidth,h=card.offsetHeight;
    if(r.bottom<0||r.top>win.innerHeight||!anchor.getClientRects().length){hide();return;}
    const below=r.bottom+8,above=r.top-h-8;
    card.style.left=Math.max(margin,Math.min(r.left,width-w-margin))+'px';
    card.style.top=(below+h<=win.innerHeight-margin?below:above>=margin?above:Math.max(margin,win.innerHeight-h-margin))+'px';
  }
  function mount(){
    if(card)return;
    card=element('section','flow-link-preview');card.id='flow-comment-link-preview';card.dataset.flowOwned='';card.hidden=true;
    card.setAttribute('role','dialog');card.setAttribute('aria-modal','false');card.setAttribute('aria-label','帖子链接预览');
    content=element('div','flow-link-preview-content');content.setAttribute('aria-live','polite');content.setAttribute('aria-atomic','true');card.append(content);doc.body.append(card);
  }
  function render(value){
    content.replaceChildren();card.dataset.state=value.kind;
    const title=element('h2');content.append(title);
    if(value.kind!=='post'){title.textContent=value.text;position();return;}
    const link=(cls,text)=>{
      const n=element('a',cls,text);n.href=anchor.href;
      if(anchor.target)n.target=anchor.target;
      n.rel=[...new Set((anchor.rel+' noopener').trim().split(/\s+/))].join(' ');return n;
    };
    title.append(link('flow-link-preview-title',value.title));
    const meta=element('p','flow-link-preview-meta');for(const text of value.meta)meta.append(element('span','',text));content.append(meta);
    const excerpt=element('p','flow-link-preview-excerpt');excerpt.append(link('flow-link-preview-summary',value.excerpt));content.append(excerpt);
    position();
    if(focusOnReady&&!card.hidden){focusOnReady=false;title.firstElementChild.focus({preventScroll:true});}
  }
  async function show(a,focus=false){
    if(!eligible(a)||suppressed===a||!owner()||!doc.body)return;
    hide();mount();decorate(a);anchor=a;identity=owner();path=win.location.href;activeHref=a.href;activeTarget=a.target;activeRel=a.rel;focusOnReady=focus;
    a.setAttribute('aria-expanded','true');card.hidden=false;render({kind:'loading',text:'正在读取帖子…'});
    if(card.hidden)return;
    const token=generation,url=commentPreviewURL(a.getAttribute('href'),win.location.href),href=a.href;
    controller=new win.AbortController();const signal=controller.signal;
    timeoutTimer=win.setTimeout(()=>controller?.abort(),timeout);
    try{
      const response=await queue.readResponse(url.readURL,{signal,requestTimeout:timeout});
      if(!valid(token)||anchor.href!==href){if(token===generation)hide();return;}
      render(commentPreviewResponse(doc,response,{postId:url.postId,account:identity}));
    }catch{
      if(valid(token)&&anchor.href===href)render({kind:'error',text:'读取失败'});
      else if(token===generation)hide();
    }finally{if(token===generation){win.clearTimeout(timeoutTimer);controller=null;}}
  }
  function schedule(a){
    win.clearTimeout(closeTimer);if(anchor===a||suppressed===a)return;
    hide();openTimer=win.setTimeout(()=>void show(a),delay);
  }
  function leave(){
    win.clearTimeout(openTimer);win.clearTimeout(closeTimer);
    closeTimer=win.setTimeout(()=>{if(!card?.matches(':hover')&&!anchor?.matches(':hover')&&!card?.contains(doc.activeElement)&&doc.activeElement!==anchor)hide();},leaveDelay);
  }
  function scan(){
    scanFrame=0;if(!enabled)return;
    for(const a of attributes.keys())if(!eligible(a))restoreLink(a);
    for(const a of container.querySelectorAll('li.content-item > .post-content a[href]'))if(eligible(a))decorate(a);
    if(anchor&&!valid())hide();
  }
  const observer=new PageObserver(records=>{
    if(scanFrame)return;
    const measuring=terminalMeasureFilter();
    if(records.some(r=>!measuring(r)))scanFrame=frame(scan);
  });
  const events=[];
  const listen=(target,name,fn,options)=>{target.addEventListener(name,fn,options);events.push(()=>target.removeEventListener(name,fn,options));};
  listen(doc,'pointerover',e=>{
    if(!enabled||e.pointerType==='touch'||!win.matchMedia('(hover: hover)').matches)return;
    if(card?.contains(e.target)){win.clearTimeout(closeTimer);return;}
    const a=eligible(e.target);if(a&&!a.contains(e.relatedTarget))schedule(a);
  });
  listen(doc,'pointerout',e=>{
    const a=eligible(e.target);
    if(a&&!a.contains(e.relatedTarget)){if(suppressed===a)suppressed=null;leave();}
    else if(card?.contains(e.target)&&!card.contains(e.relatedTarget))leave();
  });
  listen(doc,'focusin',e=>{const a=eligible(e.target);if(a&&!touchFocus)schedule(a);else if(card?.contains(e.target))win.clearTimeout(closeTimer);else hide();});
  listen(doc,'focusout',e=>{if(eligible(e.target)||card?.contains(e.target)){if(suppressed===e.target)suppressed=null;leave();}});
  listen(doc,'keydown',e=>{
    touchFocus=false;
    const a=eligible(e.target);
    if(e.key==='ArrowDown'&&a){e.preventDefault();suppressed=null;if(anchor===a&&!card?.hidden){const link=content.querySelector('a');if(link)link.focus({preventScroll:true});else focusOnReady=true;}else void show(a,true);}
    if(e.key==='Tab'&&card&&!card.hidden){
      const links=content.querySelectorAll('a');
      if(!e.shiftKey&&a===anchor&&links.length){e.preventDefault();links[0].focus({preventScroll:true});}
      else if(e.shiftKey&&e.target===links[0]){e.preventDefault();anchor?.focus({preventScroll:true});}
      else if(!e.shiftKey&&links.length&&e.target===links[links.length-1])hide(true);
    }
    if(e.key==='Escape'&&card&&!card.hidden){e.preventDefault();e.stopImmediatePropagation();dismiss();}
  },true);
  listen(doc,'pointerdown',e=>{touchFocus=e.pointerType==='touch';if(!card?.contains(e.target))hide();},true);
  listen(win,'scroll',e=>{if(e.target===win||!card?.contains(e.target))hide();},true);
  for(const event of ['resize','popstate','hashchange','pagehide'])listen(win,event,()=>hide());
  function reset(){
    enabled=false;hide();suppressed=null;touchFocus=false;observer.disconnect();cancelFrame(scanFrame);scanFrame=0;
    for(const a of attributes.keys())restoreLink(a);
    card?.remove();card=null;content=null;container=null;identity=null;
  }
  function sync(on){
    if(disposed)return;
    const next=doc.querySelector('.comment-container');
    if(!on||!next||!doc.documentElement.hasAttribute('data-flow-style')){reset();return;}
    if(container===next&&enabled){if(anchor&&!valid())hide();return;}
    reset();container=next;enabled=true;scan();
    observer.observe(container,{childList:true,subtree:true,attributes:true,attributeFilter:['href','target','rel','class','hidden','inert']});
  }
  return {sync,reset,dispose(){reset();disposed=true;events.forEach(remove=>remove());}};
}
