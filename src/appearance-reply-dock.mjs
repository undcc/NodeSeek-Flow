import {inlineReplyPosition,replyDockSpace} from './reply-scroll.mjs';
import {isFlowPreviewFrame} from './appearance-preview.mjs';
// relocate the native editor root, never copy content or take over submission.
export function replyDock(doc){
  // Preview chrome already consumes part of the desktop viewport height.
  const win=doc.defaultView,preview=isFlowPreviewFrame(doc),desktop=win.matchMedia?.(`(min-width:${preview?701:901}px) and (min-height:${preview?550:650}px) and (hover:hover) and (pointer:fine)`);
  let active=false,dock=null,frame=0,pendingScroll=null,quick=null;
  const editorChanges=new win.MutationObserver(()=>{if(dock&&dock.node.querySelector('.fullscreen-editor'))restore();});
  const account=()=>doc.querySelector('.user-card a[href^="/space/"]')?.getAttribute('href')||'';
  function editor(){
    const all=doc.querySelectorAll('.nsk-post-wrapper .md-editor');if(all.length!==1)return null;
    const node=all[0],tabs=node.querySelector('.tab-select');
    if(!tabs||!node.querySelector('textarea,.CodeMirror,.cm-editor')||node.closest('[hidden],.login-notes')||node.querySelector('.fullscreen-editor'))return null;
    const host=node.parentElement.matches('#editor[data-v-app]')?node.parentElement:node;
    return {node,tabs,host};
  }
  function rememberInput({target}){
    dock.input=target.matches('textarea,[contenteditable="true"]')?target:null;
  }
  function forgetInput({target}){
    const d=dock;
    // A removed row may blur the editor before the list observer runs.
    win.queueMicrotask(()=>{
      if(d===dock&&d.input===target&&target.isConnected&&doc.activeElement!==target)d.input=null;
    });
  }
  function restore(focus=false){
    if(frame)win.cancelAnimationFrame(frame);frame=0;
    editorChanges.disconnect();pendingScroll=null;
    if(!dock)return;const d=dock;dock=null;
    d.host.removeEventListener('focusin',rememberInput);
    d.host.removeEventListener('focusout',forgetInput);
    quick?.setAttribute('aria-expanded','false');
    d.cancel.remove();d.host.classList.remove('flow-reply-dock','flow-dock-floating');d.host.style.removeProperty('--flow-dock-left');d.host.style.removeProperty('--flow-dock-width');
    // A refreshed list may detach the row with the only editor still inside it.
    const detached=!d.row.isConnected&&d.row.contains(d.host)&&d.host.contains(d.node)&&
      d.path===win.location.pathname&&d.account===account()&&d.main.contains(d.anchor)&&
      !d.main.querySelector('#editor,.md-editor');
    d.space.remove();
    // Moving an already positioned editor would blur the active input.
    if(d.anchor.isConnected&&d.anchor.nextSibling!==d.host&&(d.host.isConnected||detached))d.anchor.replaceWith(d.host);
    else d.anchor.remove();
    if(detached&&d.input?.isConnected&&d.host.contains(d.input)&&doc.activeElement===doc.body)d.input.focus({preventScroll:true});
    if(focus===true&&d.trigger.isConnected)d.trigger.focus({preventScroll:true});
  }
  function layout(){
    if(!dock)return;
    const d=dock;if(!d.host.isConnected||!d.row.isConnected||!d.anchor.isConnected||d.path!==win.location.pathname||d.account!==account()||d.node.querySelector('.fullscreen-editor')){restore();return;}
    const floating=!!desktop?.matches,parent=floating||d.row===d.main?d.anchor.parentNode:d.row;
    // The whole Vue mount retains delegated events and form ownership.
    if(d.host.closest('form')!==parent.closest?.('form')){restore();return;}
    if(d.host.parentNode!==parent){if(floating||d.row===d.main)d.anchor.after(d.host);else parent.append(d.host);}
    d.host.classList.toggle('flow-dock-floating',floating);
    if(floating){const r=d.main.getBoundingClientRect(),nav=preview&&doc.querySelector('#fast-nav-button-group')?.getBoundingClientRect();const width=nav?.width?Math.min(r.width,Math.max(0,nav.left-r.left-12)):r.width;d.host.style.setProperty('--flow-dock-left',r.left+'px');d.host.style.setProperty('--flow-dock-width',width+'px');}
    d.space.sync(floating);
  }
  function writingField(node){
    const area=node.querySelector('#cm-editor-wrapper')||node,cm=area.querySelector('.CodeMirror');
    return cm?cm.querySelector('textarea,[contenteditable="true"]'):area.querySelector('.cm-content,textarea');
  }
  function focusReply(position){
    const d=dock,action=position?.action;
    if(!d||!action)return;
    // Vue may reveal the writing pane only after the current click finishes.
    if(d.node.querySelector('#cm-editor-wrapper')?.style.display==='none')return;
    position.action=null;
    const {event,input,shortcut}=action,active=doc.activeElement;
    if(event.defaultPrevented||!input?.isConnected||input.disabled||input.readOnly||!d.trigger.isConnected||
      d.account!==account()||d.path!==win.location.pathname||editor()?.node!==d.node||writingField(d.node)!==input||
      (active!==doc.body&&active!==input&&!d.trigger.contains(active)))return;
    if(!shortcut){
      const cm=input.closest('.CodeMirror');
      if(cm)cm.dispatchEvent(new win.Event('flow-reply-end',{bubbles:true}));
      else if(input.tagName==='TEXTAREA'&&input.selectionStart===input.selectionEnd)input.setSelectionRange(input.textLength,input.textLength);
    }
    input.focus({preventScroll:true});
  }
  function afterClick(event){
    if(pendingScroll?.action?.event===event)focusReply(pendingScroll);
  }
  function schedule(){if(dock&&!frame)frame=win.requestAnimationFrame(()=>{
    frame=0;layout();const position=pendingScroll;pendingScroll=null;
    // One correction after native @/quote insertion and focus; never lock later user scrolling.
    if(dock&&position&&position.floating===!!desktop?.matches){
      // Some native menu handlers stop propagation before the document bubble phase.
      focusReply(position);
      if(!dock)return;
      const target=position.floating?position.scroll:inlineReplyPosition(win,dock.row,dock.host,position.rowTop,doc.querySelector('#nsk-head')?.getBoundingClientRect().bottom||0);
      win.scrollTo({...target,behavior:'instant'});
    }
  });}
  function clearPendingScroll(){pendingScroll=null;}
  function revealOffset(row){
    const r=row.getBoundingClientRect(),top=Math.max(12,(doc.querySelector('#nsk-head')?.getBoundingClientRect().bottom||0)+12);
    const bottom=dock.host.getBoundingClientRect().top-12,available=bottom-top;
    if(available<=0)return 0;
    if(r.top<top)return r.top-top;
    return Math.max(0,r.top+Math.min(r.height,available)-bottom);
  }
  function click(e){
    const trigger=e.target.closest?.('.flow-quick-reply,.comment-menu [data-flow-action="回复"],.comment-menu [data-flow-action="引用"]');
    if(!trigger||e.button>0||e.ctrlKey||e.metaKey||trigger.matches('[disabled],[aria-disabled="true"]'))return;
    const shortcut=trigger===quick;
    const row=shortcut?doc.querySelector('.nsk-post-wrapper'):trigger.closest('.content-item');
    if(!row?.closest('.nsk-post-wrapper'))return;
    const isComment=!!row.closest('ul.comments');
    const found=editor();if(!found)return;
    if(dock&&(dock.node!==found.node||dock.path!==win.location.pathname))restore();
    if(shortcut&&dock){restore();trigger.focus({preventScroll:true});return;}
    const alreadyFloating=!!dock?.host.classList.contains('flow-dock-floating');
    const position={left:win.scrollX,top:win.scrollY},rowTop=row.getBoundingClientRect().top;
    if(!dock){
      const main=found.host.closest('.nsk-post-wrapper');if(!main||found.host.closest('form')!==row.closest('form'))return;
      const anchor=doc.createComment('NodeSeek Flow editor position'),cancel=doc.createElement('button');
      found.host.before(anchor);cancel.type='button';cancel.className='flow-dock-cancel';cancel.dataset.flowOwned='';cancel.textContent='取消停靠';
      cancel.addEventListener('click',()=>restore(true));found.tabs.append(cancel);
      dock={...found,anchor,cancel,main,row,trigger,space:replyDockSpace(doc,found.host,anchor),path:win.location.pathname,account:account()};found.host.classList.add('flow-reply-dock');
      found.host.addEventListener('focusin',rememberInput);
      found.host.addEventListener('focusout',forgetInput);
      if(found.host.contains(doc.activeElement))rememberInput({target:doc.activeElement});
      quick?.setAttribute('aria-expanded','true');
      editorChanges.observe(found.node.querySelector('#editor-body')||found.node,{attributes:true,attributeFilter:['class']});
    }else{dock.row=row;dock.trigger=trigger;}
    layout();
    if(dock){
      if(desktop?.matches){
        // Switching targets while floating must not move the comment list.
        if(!alreadyFloating&&isComment)position.top=win.scrollY+revealOffset(row);
        pendingScroll={floating:true,scroll:position};
      }else pendingScroll={floating:false,rowTop};
      const hidden=found.node.querySelector('#cm-editor-wrapper')?.style.display==='none';
      if(hidden)
        [...found.tabs.querySelectorAll('.tab-option')].find(n=>n.textContent.trim()==='内容')?.click();
      const input=writingField(found.node);
      if(shortcut&&!hidden)input?.focus({preventScroll:true});
      else if(dock&&pendingScroll)pendingScroll.action={event:e,input,shortcut};
      schedule();
    }
    // NS owns insertion and submission.
  }
  function escape(e){if(!dock||e.key!=='Escape'||e.isComposing||doc.querySelector('dialog[open],[aria-modal="true"]')||!dock.host.contains(e.target))return;e.preventDefault();restore(true);}
  function syncQuick(){
    const nav=doc.querySelector('#fast-nav-button-group');
    if(!nav||!editor()){quick?.remove();quick=null;return;}
    if(!quick){
      quick=doc.createElement('button');quick.type='button';quick.className='nav-item-btn flow-quick-reply';quick.dataset.flowOwned='';
      quick.setAttribute('aria-label','回帖');quick.dataset.flowTip='回帖';quick.dataset.flowTipSide='left';
      quick.setAttribute('aria-expanded',String(!!dock));
      quick.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 4h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H8l-5 3V6a2 2 0 0 1 2-2Z M7 9h10M7 13h6"/></svg>';
    }
    if(quick.parentNode!==nav)nav.insertBefore(quick,nav.querySelector('#back-to-bottom'));
  }
  function sync(){
    if(doc.documentElement.dataset.flowReplyDock==='off'||!doc.location.pathname.startsWith('/post-')){reset();return;}
    if(!active){active=true;doc.addEventListener('flow-discussion-undock',restore);doc.addEventListener('click',click,true);doc.addEventListener('click',afterClick);doc.addEventListener('keydown',escape);win.addEventListener('wheel',clearPendingScroll,{passive:true});win.addEventListener('touchstart',clearPendingScroll,{passive:true});win.addEventListener('resize',schedule);win.addEventListener('popstate',restore);desktop?.addEventListener?.('change',schedule);win.visualViewport?.addEventListener('resize',schedule);}
    syncQuick();
    if(dock){if(editor()?.node!==dock.node)restore();else layout();}
  }
  function reset(){restore();quick?.remove();quick=null;doc.removeEventListener('flow-discussion-undock',restore);doc.removeEventListener('click',click,true);doc.removeEventListener('click',afterClick);doc.removeEventListener('keydown',escape);win.removeEventListener('wheel',clearPendingScroll);win.removeEventListener('touchstart',clearPendingScroll);win.removeEventListener('resize',schedule);win.removeEventListener('popstate',restore);desktop?.removeEventListener?.('change',schedule);win.visualViewport?.removeEventListener('resize',schedule);active=false;}
  return {sync,reset};
}
