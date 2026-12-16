// present the native notification root in a dialog, never clone its editor.
// Keep the click-time list visible through native route loading and image decoding.
import {messageListReturn} from './message-history-window.mjs';
import {lockMessagePage} from './message-page-lock.mjs';
export function messageDialog(doc){
  const w=doc.defaultView;
  let active=null,clicked=null,listImage=null,listScroll=null,listHref='',listening=false,frame=0,background=null,lock=null,returning=null;
  let bottom=null,capturedPanel=null,returnPosition=null;
  const route=()=>new URLSearchParams(doc.location.hash.split('?')[1]||'');
  const nativeContent=panel=>[...panel.children].find(n=>n.matches('div:not(.app-switch):not([data-flow-owned])'));
  const movedContent=()=>active&&nativeContent(active.panel);
  function owned(tag,cls){const n=doc.createElement(tag);n.className=cls;n.dataset.flowOwned='';return n;}
  function freeze(){
    if(lock)return;
    lock=lockMessagePage(doc,listScroll||[w.scrollX,w.scrollY]);
    doc.documentElement.classList.add('flow-message-dialog-open');
  }
  function thaw(restoreScroll=true){
    if(lock){lock(restoreScroll);lock=null;}
    doc.documentElement.classList.remove('flow-message-dialog-open');
  }
  function capture(e){
    const a=e.target.closest?.('.talk-list>a'),panel=a?.closest('#nsk-frame .nsk-notification');
    if(active||lock||typeof w.HTMLDialogElement?.prototype.showModal!=='function'||!panel||e.defaultPrevented||e.button>0||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
    let url;try{url=new URL(a.href,doc.location.href);}catch{return;}
    if(url.origin!==doc.location.origin||url.pathname!==doc.location.pathname||!/^#\/message\?/.test(url.hash)||new URLSearchParams(url.hash.split('?')[1]).get('mode')!=='talk')return;
    returnPosition=messageListReturn(a);
    clicked=a;listHref=a.getAttribute('href');listScroll=[w.scrollX,w.scrollY];
    listImage=panel.cloneNode(true);listImage.classList.remove('flow-message-dialog-host');
    for(const n of [listImage,...listImage.querySelectorAll('*')]){
      for(const attr of [...n.attributes])if(attr.name==='id'||attr.name==='name'||/^on/i.test(attr.name))n.removeAttribute(attr.name);
      if(n.matches('a'))n.removeAttribute('href');
      if(n.matches('img'))n.decoding='sync';
    }
    // Mount before native Vue replaces the list with Loading; never snapshot an editor.
    background=owned('div','flow-message-dialog-background');background.setAttribute('aria-hidden','true');background.inert=true;
    // Keep the list placeholder in its responsive layout slot.

    background.append(listImage);panel.after(background);
    capturedPanel=panel;panel.classList.add('flow-message-dialog-captured');freeze();
    frame=w.requestAnimationFrame(()=>{frame=0;if(!active&&route().get('mode')!=='talk')release();});
  }
  function listen(){if(listening)return;doc.addEventListener('click',capture,true);listening=true;}
  function clearBottom(){
    if(!bottom)return;const job=bottom;bottom=null;
    if(job.frame)w.cancelAnimationFrame(job.frame);job.observer?.disconnect();
    for(const type of ['wheel','touchstart','pointerdown','keydown','scroll'])job.messages.removeEventListener(type,job.onInput);
  }
  function followLatest(messages,key){
    if(bottom?.messages!==messages || bottom.key!==key){
      clearBottom();
      const job={messages,key,frame:0,lastTop:null,following:true,watched:new Set()};bottom=job;
      const stop=()=>{job.following=false;if(job.frame)w.cancelAnimationFrame(job.frame);job.frame=0;job.observer?.disconnect();job.watched.clear();};
      const movedAway=()=>job.lastTop!==null && messages.scrollTop<job.lastTop-1 && messages.scrollHeight-messages.clientHeight-messages.scrollTop>1;
      job.onInput=e=>{
        if(e.type==='keydown'&&!['ArrowUp','ArrowDown','PageUp','PageDown','Home','End',' '].includes(e.key))return;
        if(e.type!=='scroll'||movedAway())stop();
      };
      job.queue=()=>{
        if(!job.following)return;
        if(movedAway()){stop();return;}
        if(job.frame)return;
        job.frame=w.requestAnimationFrame(()=>{job.frame=0;
          if(bottom!==job||!active||doc.location.hash!==key||!messages.isConnected)return;
          if(movedAway()){stop();return;}
          messages.scrollTop=messages.scrollHeight;job.lastTop=messages.scrollTop;
        });
      };
      job.observer=typeof w.ResizeObserver==='function'?new w.ResizeObserver(job.queue):null;
      for(const type of ['wheel','touchstart','pointerdown','keydown','scroll'])messages.addEventListener(type,job.onInput,{passive:true});
    }
    const job=bottom;if(!job.following)return;
    // Follow viewport and content sizes until the reader scrolls.

    const nodes=new Set([messages,...messages.children]);
    for(const node of job.watched)if(!nodes.has(node)){job.observer?.unobserve(node);job.watched.delete(node);}
    for(const node of nodes)if(!job.watched.has(node)){job.observer?.observe(node);job.watched.add(node);}
    job.queue();
  }
  function unmount(){
    clearBottom();
    if(!active)return;
    const {dialog,anchor,panel}=active;
    // Keep Vue's keyed roots and the one native editor under their original parent.
    if(panel.isConnected&&anchor.isConnected)anchor.replaceWith(panel);else anchor.remove();
    dialog.close();dialog.remove();panel.classList.remove('flow-message-dialog-host');active=null;
  }
  function release(restoreFocus=false){
    if(frame){w.cancelAnimationFrame(frame);frame=0;}
    returning=null;unmount();background?.remove();background=null;capturedPanel?.classList.remove('flow-message-dialog-captured');capturedPanel=null;thaw();
    if(restoreFocus){
      if(route().get('mode')==='list')returnPosition?.();
      const links=[...doc.querySelectorAll('.nsk-notification .talk-list>a:not(.flow-pm-hidden):not(.flow-pm-filtered)')];
      const target=links.includes(clicked)?clicked:links.find(a=>listHref&&a.getAttribute('href')===listHref);
      target?.focus({preventScroll:true});
    }
    returnPosition=null;clicked=null;listImage=null;listScroll=null;listHref='';
  }
  function restoreList(panel){
    unmount();
    const content=nativeContent(panel),list=content?.querySelector('.talk-list');
    // Retain the background while the native list is loading, not after an error/other tab.
    const loading=content&&(/^(?:Loading|加载中)(?:\.{3}|…)?$/i.test(content.textContent.trim())||content.querySelector('.flow-notification-loading'));
    if(loading||(!list&&content?.querySelector('.message-wrapper')))return;
    if(!list){release(true);return;}
    if(returning===list)return;
    returning=list;
    const decoded=[];
    for(const img of list.querySelectorAll('img')){
      const r=img.getBoundingClientRect();if(r.bottom<0||r.top>w.innerHeight)continue;
      // Cached avatars decode before revealing the native list; failed/new images never block it.
      if(img.complete&&img.naturalWidth&&typeof img.decode==='function')decoded.push(img.decode().catch(()=>{}));
    }
    Promise.allSettled(decoded).then(()=>{
      if(returning!==list)return;
      frame=w.requestAnimationFrame(()=>{frame=0;if(returning===list&&list.isConnected&&route().get('mode')==='list')release(true);});
    });
  }
  function close(){
    if(!active)return;
    // Close through the native router while preserving the referring history entry.

    const url=new URL(doc.location.href);url.hash='/message?mode=list';
    w.location.replace(url.href);
  }
  function sync(){
    const panel=doc.querySelector('#nsk-frame .nsk-notification');
    if(!/^\/notification\/?$/.test(doc.location.pathname)||!panel){reset();return;}
    listen();
    if(route().get('mode')!=='talk'||!/^\d+$/.test(route().get('to')||'')||!doc.location.hash.startsWith('#/message?')){if(active||lock){if(route().get('mode')==='list')restoreList(panel);else release(true);}return;}
    if(active&&(!active.dialog.isConnected||active.panel!==panel))release();
    if(active&&!movedContent()&&nativeContent(panel))release();
    if(returning){returning=null;if(frame){w.cancelAnimationFrame(frame);frame=0;}}
    let content=active?movedContent():nativeContent(panel);
    if(!content)return;
    if(!active){
      if(!content.querySelector(':scope>.message-wrapper')&&!/^Loading(?:\.{3}|…)?$/i.test(content.textContent.trim()))return;
      const dialog=owned('dialog','flow-message-dialog');
      dialog.tabIndex=-1;dialog.autofocus=true;
      if(typeof dialog.showModal!=='function'){release();return;}
      const anchor=doc.createComment('Flow notification original position');panel.before(anchor);
      const x=owned('button','flow-message-dialog-close');x.type='button';x.setAttribute('aria-label','关闭对话');x.dataset.flowTip='关闭对话';
      x.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="m6 6 12 12M6 18 18 6"/></svg>';
      const pendingTitle=owned('div','flow-message-dialog-title');pendingTitle.textContent='私信';
      dialog.setAttribute('aria-label','私信');dialog.append(x,pendingTitle);anchor.after(dialog);dialog.append(panel);
      active={dialog,anchor,panel,loadedRoute:null};
      freeze();
      panel.classList.add('flow-message-dialog-host');doc.documentElement.classList.add('flow-message-dialog-open');
      x.addEventListener('click',close);
      dialog.addEventListener('keydown',e=>{
        if(e.key!=='Escape' || e.target.closest('.flow-pm-note-form'))return;
        const emoji=dialog.querySelector('.flow-compose-expressions button[aria-expanded="true"]');
        if(emoji){e.preventDefault();e.stopPropagation();emoji.click();emoji.focus();}
      },true);
      dialog.addEventListener('cancel',e=>{
        e.preventDefault();
        const emoji=dialog.querySelector('.flow-compose-expressions button[aria-expanded="true"]');
        if(emoji){emoji.click();emoji.focus();}else close();
      });
      let outside=false;
      const isOutside=e=>{const r=dialog.getBoundingClientRect();return e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom;};
      dialog.addEventListener('pointerdown',e=>{outside=e.target===dialog&&isOutside(e);});
      dialog.addEventListener('click',e=>{if(outside&&e.target===dialog&&isOutside(e))close();outside=false;});
      try{dialog.showModal();}catch{release();return;}
      dialog.focus({preventScroll:true});
    }
    const title=content.querySelector(':scope>.app-switch>.app-title'),pending=content.classList.contains('flow-conversation-pending');
    active.dialog.classList.toggle('flow-message-dialog-pending',pending||!title);
    const peer=title?.classList.contains('flow-pm-peer-title') && title.querySelector('b')?.textContent.trim();
    const label=pending?'私信':peer?'私信 · '+peer:title?.textContent.trim()||'私信';
    if(active.dialog.getAttribute('aria-label')!==label)active.dialog.setAttribute('aria-label',label);
    const key=doc.location.hash,messages=content.querySelector(':scope>.message-wrapper');
    if(!pending&&title&&messages){
      if(active.loadedRoute!==key){active.loadedRoute=key;if(frame){w.cancelAnimationFrame(frame);frame=0;}}
      followLatest(messages,key);
    }else clearBottom();
  }
  function reset(){release();if(listening){doc.removeEventListener('click',capture,true);listening=false;}}
  return {sync,reset};
}
