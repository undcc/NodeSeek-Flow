import {terminalMeasureFilter} from './terminal-measure.mjs';
import {discussionRoute,discussionRefs} from './discussion-core.mjs';
import {levelUserId} from './appearance-user-levels.mjs';

// Avoid relational selector invalidation while terminals measure glyph widths.
export function discussionLayoutState(container){
  if(!container?.matches('.comment-container'))return;
  container.classList.toggle('flow-discussion-has-heading',!!container.querySelector(':scope>.flow-discussion-heading-tools'));
  container.classList.toggle('flow-discussion-has-pager',!!container.querySelector(':scope>.flow-replies-pager:not([hidden])'));
  container.classList.toggle('flow-discussion-has-loader',!!container.querySelector(':scope>.flow-discussion-loading-state'));
  container.classList.toggle('flow-discussion-has-author',!!container.querySelector(':scope>.flow-discussion-heading-tools>.flow-author-tools'));
}

export function discussionAuthorFilter(doc,beforeEnable=()=>{},afterChange=()=>{}) {
  const win=doc.defaultView;
  let list=null, host=null, identity=null, scope='', enabled=false, applied=false, complete=false;
  const moved=[];
  function element(tag, cls, text) {
    const el=doc.createElement(tag);
    el.className=cls; el.dataset.flowOwned='';
    if(text)el.textContent=text;
    return el;
  }
  const tools=element('div','flow-author-tools');
  const toggle=element('button','flow-author-toggle','只看楼主');
  toggle.type='button';toggle.setAttribute('aria-pressed','false');
  toggle.innerHTML='<svg aria-hidden="true" viewBox="0 0 20 20"><rect x="3" y="3" width="14" height="14" rx="3"/><path d="m6 10 3 3 5-6"/></svg>只看楼主';
  tools.append(toggle);
  const status=element('div','flow-author-status'),count=element('span','');
  status.setAttribute('role','status');status.hidden=true;
  const back=element('button','','查看全部回复');back.type='button';status.append(count,back);
  function authorLink(row) {
    return row.querySelector(':scope>.nsk-content-meta-info .author-info a.author-name[href],:scope>.nsk-content-meta-info .author-info a[href^="/space/"],:scope>.nsk-content-meta-info .avatar-wrapper a[href]');
  }
  function readIdentity() {
    const id='author-filter', result=e=>{
      try { const r=JSON.parse(e.detail);if(r.id===id && r.ok && Number.isSafeInteger(r.data?.uid) && r.data.uid>0)
        identity={uid:String(r.data.uid),pages:r.data.pages}; } catch {}
    };
    doc.addEventListener('flow-discussion-result-v1',result);
    try { doc.dispatchEvent(new win.CustomEvent('flow-discussion-command-v1',{detail:JSON.stringify({op:'author',id,path:win.location.pathname})})); }
    finally { doc.removeEventListener('flow-discussion-result-v1',result); }
    if(identity)return;
    const main=doc.querySelector('.nsk-post>.content-item');
    const source=main && authorLink(main) || list.querySelector('.author-info:has(.is-poster) a[href]');
    const uid=source && levelUserId(source.href,win.location.href);
    if(uid)identity={uid,pages:null};
  }
  function restoreRows() {
    for(const {row,slot,context} of moved.splice(0).reverse()){
      context?.remove();row.removeAttribute('data-flow-author-result');
      if(slot.parentNode)slot.replaceWith(row);
    }
    list?.classList.remove('flow-author-only');applied=false;observer.takeRecords();
  }
  function floorOf(row) {
    return Number(row.dataset.flowFloor || row.querySelector(':scope>.nsk-content-meta-info .floor-link')?.textContent.trim().replace(/^#/,'') || row.id);
  }
  function parentContext(row, floor, all) {
    const content=row.querySelector(':scope>.post-content');
    if(!content)return null;
    const refs=discussionRefs(content,discussionRoute(win.location.href),floor);
    const ref=[...refs.direct,...refs.quotes].filter(r=>r.floor>0).sort((a,b)=>b.floor-a.floor)[0];
    if(!ref)return null;
    const parent=all.get(ref.floor), box=element('div','flow-author-context');
    const link=element('a','', '上文 #'+ref.floor);link.href=ref.url;
    box.append(link);
    if(parent){
      if(parent.classList.contains('blocked-comment'))box.append(doc.createTextNode('上文来自你已屏蔽的用户'));
      else {
        const body=parent.querySelector(':scope>.post-content');
        const excerpt=body && [...body.childNodes].filter(n=>n.nodeName!=='BLOCKQUOTE').map(n=>n.textContent).join(' ').trim();
        if(excerpt)box.append(element('span','',excerpt.slice(0,120)+(excerpt.length>120?'…':'')));
      }
    }
    content.before(box);return box;
  }
  function project() {
    if(!enabled || !identity || !list)return;
    restoreRows();
    const all=new Map(), authors=new Map();
    for(const row of list.querySelectorAll('li.content-item[data-comment-id]')){
      const floor=floorOf(row),key=row.dataset.commentId;
      if(!Number.isSafeInteger(floor)||floor<=0)continue;
      const featured=!!row.closest('.flow-discussion-featured');
      if(!all.has(floor)||!featured)all.set(floor,row);
      const uid=levelUserId(authorLink(row)?.href,win.location.href);
      if(uid===identity.uid && !row.classList.contains('blocked-comment') && (!authors.has(key)||!featured))authors.set(key,row);
    }
    const ordered=[...authors.values()].sort((a,b)=>floorOf(a)-floorOf(b));
    for(const row of ordered){
      const slot=doc.createComment('Flow author filter');
      row.before(slot);list.append(row);row.dataset.flowAuthorResult='';
      moved.push({row,slot,context:parentContext(row,floorOf(row),all)});
    }
    list.classList.add('flow-author-only');applied=true;status.hidden=false;back.hidden=ordered.length>0;
    const prefix=complete ? '全帖' : '已加载的回复中';
    count.textContent=ordered.length ? prefix+'共 '+ordered.length+' 条楼主回复' : prefix+'暂无楼主回复';
    observer.takeRecords();
  }
  function set(value) {
    const changed=enabled!==value;
    if(value&&!enabled)beforeEnable();
    enabled=value;toggle.setAttribute('aria-pressed',String(value));
    if(value){
      project();
      if(list)observer.observe(list,{childList:true,subtree:true,attributes:true,attributeFilter:['class'],attributeOldValue:true});
    }else {observer.disconnect();restoreRows();status.hidden=true;}
    if(changed)afterChange();
  }
  toggle.addEventListener('click',()=>set(!enabled));
  back.addEventListener('click',()=>{set(false);toggle.focus({preventScroll:true});});
  function follow(e) {
    if(!enabled||e.button!==0||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
    const a=e.target.closest?.('a[href]');
    if(!a || !a.closest('[data-flow-author-result]'))return;
    const url=new URL(a.href), route=discussionRoute(url), current=discussionRoute(win.location.href);
    if(!route || !current || route.postId!==current.postId || url.origin!==current.origin || !/^#\d+$/.test(url.hash))return;
    set(false);
    const target=doc.getElementById(url.hash.slice(1));
    if(!target)return;
    e.preventDefault();e.stopPropagation();target.scrollIntoView?.({block:'start'});
    const focus=target.querySelector(':scope>.nsk-content-meta-info .floor-link');
    focus?.focus({preventScroll:true});
  }
  function containsRow(nodes){
    for(const n of nodes)if(n.nodeType===1&&(n.matches('li.content-item,.flow-discussion-featured')||n.querySelector('li.content-item')))return true;
    return false;
  }
  const observer=new win.MutationObserver(events=>{
    if(!enabled)return;
    const measuring=terminalMeasureFilter();
    if(events.some(e=>!measuring(e)&&(e.type==='attributes'
      ? e.target.matches('li.content-item') && /(?:^|\s)blocked-comment(?:\s|$)/.test(e.oldValue||'')!==e.target.classList.contains('blocked-comment')
      : containsRow(e.addedNodes)||containsRow(e.removedNodes))))project();
  });
  function reset(){
    set(false);list?.removeEventListener('click',follow,true);tools.remove();status.remove();host?.remove();discussionLayoutState(list?.parentElement);host=null;list=null;scope='';identity=null;
  }
  function sync(target, heading, full, key) {
    if(target!==list || key!==scope){reset();list=target;scope=key;}
    if(!list)return;
    if(!identity)readIdentity();if(!identity)return;
    if(heading && host){host.remove();host=null;}
    if(!heading && !host){host=element('div','flow-discussion-heading-tools');list.parentElement.append(host);}
    const parent=heading || host, before=heading?.querySelector('.flow-discussion-toolbar') || null;
    if(tools.parentNode!==parent)parent.insertBefore(tools,before);
    discussionLayoutState(list.parentElement);
    if(status.parentNode!==list.parentNode)list.before(status);
    list.addEventListener('click',follow,true);
    const changed=complete!==full;complete=full;
    if(enabled && (!applied||changed))project();
  }
  return {sync,reset,restoreRows,isEnabled:()=>enabled};
}
