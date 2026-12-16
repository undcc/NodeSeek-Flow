import {discussionLayoutState} from './discussion-author.mjs';
import {messageDialog} from './appearance-message-dialog.mjs';
import {notificationAppearance} from './appearance-notifications.mjs';
import {postTools} from './appearance-post-tools.mjs';
import {editorLayout} from './appearance-editor-layout.mjs';
import {replyDock} from './appearance-reply-dock.mjs';
import {quickNavigation} from './quick-navigation.mjs';
import {contentDisclosure} from './appearance-disclosure.mjs';
import {appearanceParsed,appearanceNavigation} from './appearance-startup.mjs';
import {terminalMeasureFilter,terminalPageObserver} from './terminal-measure.mjs';

export function appearancePageChanged(records){
  return records.some(r=>{
    const el=r.target.nodeType===1?r.target:r.target.parentElement;
    if(el?.closest('.flow-discussion-heading-tools[data-flow-owned],.flow-discussion-toolbar,.flow-discussion-list,.flow-discussion-more,.search-overlay,.post-content,.flow-content-toggle,.flow-stat-display,.flow-account-cache,.flow-attendance,.flow-user-level,.flow-hot-ranking,.flow-recent-card,.flow-recent-dialog,.flow-browsing-time,.flow-bt-tooltip,[data-flow-rulings],[data-flow-user-tags],[data-flow-list-filters],[data-flow-share],.md-editor,.CodeMirror,.cm-editor,textarea,[contenteditable]'))return false;
    // Comment anchors only mark where the original rows belong.
    if(r.type==='childList'&&el?.localName==='ul'&&el.classList.contains('comments')&&
       [...r.addedNodes,...r.removedNodes].every(n=>n.nodeType===8))return false;
    return el?.closest('#nsk-head,#nsk-frame,#nsk-body')||
      [...r.addedNodes].some(n=>n.nodeType===1&&(n.matches('#nsk-frame,#nsk-body')||n.querySelector('#nsk-frame,#nsk-body')));
  });
}

// Report output cannot change editor controls. Keep mixed batches and editor remounts.
export function editorObserver(doc,Observer){
  if(!/^\/post-\d+-\d+\/?$/.test(doc.location.pathname))return Observer;
  const ignored=new WeakSet();
  const editor='#editor,.md-editor,.message-input,.markHtml-wrapper,[contenteditable]';
  const controls=editor+',#nodeimage-toolbar-container,.nodeimage-toolbar-container,#nodeimage-status,.nodeimage-login-btn';
  function relevant(record){
    if(ignored.has(record))return false;
    const node=record.target;
    if(!node.closest?.('.nsk-magic-tabs,.terminal-container,.flow-nq-terminal,pre>code.language-ansi')||
       !node.closest('.post-content,.flow-discussion-context-body')||node.closest(editor))return true;
    if(record.type==='childList'){
      for(const nodes of [record.addedNodes,record.removedNodes])for(const child of nodes){
        if(child.nodeType===1&&(child.matches(controls)||child.querySelector(controls)))return true;
      }
    }else if(node.matches(controls)||node.querySelector(controls))return true;
    ignored.add(record);
    return false;
  }
  return class EditorObserver extends Observer{
    constructor(notify){super(records=>{if(records.some(relevant))notify(records);});}
  };
}

// Each client watches one page subtree with its own attribute and text filters.
export function pageObserver(doc){
  const win=doc.defaultView,clients=new Map();
  let queued=false,watch;
  function collect(records){
    if(!records.length)return;
    const measuring=terminalMeasureFilter();
    for(const r of records){
      if(measuring(r))continue;
      for(const c of clients.values()){
        if((r.type==='attributes'&&!c.keys.includes(r.attributeName))||(r.type==='characterData'&&!c.text))continue;
        if(c.target===doc||c.target.contains(r.target))c.pending.push(r);
      }
    }
  }
  function deliver(records){
    if(win.document!==doc){clients.clear();source.disconnect();return;}
    collect(records);
    for(const [client,c] of [...clients]){
      if(win.document!==doc)break;
      if(clients.get(client)!==c||!c.pending.length)continue;
      const batch=c.pending;c.pending=[];
      try{client.notify(batch);}catch(error){
        if(win.reportError)win.reportError(error);
        else win.queueMicrotask(()=>{throw error;});
      }
    }
  }
  const source=terminalPageObserver(win,deliver);
  function configure(){
    if(!clients.size){source.disconnect();watch=null;return;}
    const attributes=new Set();
    let characterData=false;
    for(const c of clients.values()){
      for(const key of c.keys)attributes.add(key);
      characterData ||= c.text;
    }
    if(watch&&watch.characterData===characterData&&watch.attributeFilter.length===attributes.size&&watch.attributeFilter.every(k=>attributes.has(k)))return;
    watch={subtree:true,childList:true,characterData,attributes:true,attributeFilter:[...attributes]};
    source.observe(doc,watch);
  }
  return class PageObserver{
    constructor(notify){this.notify=notify;}
    observe(target,{attributeFilter,characterData=false}){
      const old=clients.get(this);
      if(old?.target===target&&old.text===characterData&&old.keys.length===attributeFilter.length&&old.keys.every((k,i)=>k===attributeFilter[i]))return;
      // A new subscription must not receive changes queued before it was attached.
      const records=source.takeRecords();
      if(records.length){
        collect(records);
        if(!queued){queued=true;win.queueMicrotask(()=>{queued=false;deliver([]);});}
      }
      clients.set(this,{target,keys:attributeFilter,text:characterData,pending:old?.pending||[]});
      configure();
    }
    disconnect(){if(clients.delete(this))configure();}
  };
}

// Move nodes without cloning to preserve native events and permissions.
export const COMMUNITY_SERVICES = Object.freeze([
  {url:'https://seek.li/',name:'Seek.li',description:'社区邮箱',glyph:'mail',tone:'orange'},
  {url:'https://nodequality.com/',name:'NodeQuality',description:'服务器测试与报告',glyph:'check',tone:'green'},
  {url:'https://github.com/NodeSeekDev/NodeScriptKit',name:'NodeScriptKit',description:'服务器脚本收藏夹',glyph:'code',tone:'blue'},
  {url:'https://www.nodeseek.com/post-132849-1',name:'NodeHatch',description:'VPS 切分与管理',glyph:'box',tone:'gold'},
  {url:'https://www.nodeseek.com/post-286885-1',name:'NFD 2.0',description:'Telegram 私聊机器人',glyph:'chat',tone:'violet'}
]);
// Match exact service hosts; ignore slot order, query strings and trailing slashes.

export function communityService(href,origin='https://www.nodeseek.com'){
  try{const url=new URL(href,origin);if(!['http:','https:'].includes(url.protocol))return null;
    return COMMUNITY_SERVICES.find(s=>{const known=new URL(s.url);return url.hostname===known.hostname&&url.port===known.port&&url.pathname.replace(/\/$/,'')===known.pathname.replace(/\/$/,'');})||null;
  }catch{return null;}
}
export function flowIcon(doc,name){
  const paths={search:'M21 21l-5-5M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0',close:'M6 6l12 12M6 18L18 6',user:'M4 21v-2a8 8 0 0 1 16 0v2M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0',tick:'M5 12l4 4L19 6',arrow:'M4 12h16m-6-6 6 6-6 6',pen:'M13 5H4v16h16v-9M15 3l6 6M10 14l-1 4 4-1 9-9-3-3z',sliders:'M4 6h16M4 12h16M4 18h16M8 3v6M16 9v6M10 15v6',mail:'M3 5h18v14H3zM3 5l9 8 9-8',check:'M9 12l2 2 4-4M12 3l8 4v5c0 5-8 9-8 9s-8-4-8-9V7z',code:'M8 8l-4 4 4 4M16 8l4 4-4 4M14 5l-4 14',box:'M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10',chat:'M4 4h16v12H9l-5 4z',external:'M13 4h7v7M20 4L10 14M10 4H4v16h16v-6'};
  const svg=doc.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('fill','none');svg.setAttribute('stroke','currentColor');svg.setAttribute('stroke-width','1.7');svg.setAttribute('stroke-linecap','round');svg.setAttribute('stroke-linejoin','round');svg.setAttribute('aria-hidden','true');
  const path=doc.createElementNS(svg.namespaceURI,'path');path.setAttribute('d',paths[name]||paths.sliders);svg.append(path);return svg;
}
export function appearanceDOM(doc,{PageObserver,quickNavigationOptions,navigation=appearanceNavigation(doc)}={}){
  let services=null,listCard=null,breadcrumb=null;
  const accountTools=new Set(),composeIcons=new Set(),accessible=new Map(),navHints=new Map();
  const notifications=notificationAppearance(doc),conversation=messageDialog(doc);
  const disclosure=contentDisclosure(doc,PageObserver),tools=postTools(doc),dock=replyDock(doc),writing=editorLayout(doc),quickNav=quickNavigation(doc,quickNavigationOptions);
  const moves=new Map(),classes=new Map(),decorations=new Map(),stats=new Map(),pageLabels=new Set(),zeroCounts=new Set(),surfaces=new Set();
  function mark(node,name){if(!node||node.classList.contains(name))return;node.classList.add(name);if(!classes.has(node))classes.set(node,new Set());classes.get(node).add(name);}
  function move(node,parent,before=null){if(node.parentNode===parent)return;if(!moves.has(node)){const anchor=doc.createComment('NodeSeek Flow original position');node.before(anchor);moves.set(node,anchor);}parent.insertBefore(node,before);}
  function restore(node){const anchor=moves.get(node);if(anchor?.isConnected)anchor.replaceWith(node);else anchor?.remove();moves.delete(node);}
  function owned(tag,cls){const n=doc.createElement(tag);n.className=cls;n.dataset.flowOwned='';return n;}
  function address(a){try{return new URL(a.getAttribute('href'),doc.location.origin).href;}catch{return '';}}
  function clearStat(link,record){record.display.remove();for(const source of record.sources)source.classList.remove('flow-stat-source');link.classList.remove('flow-stat-item');stats.delete(link);}
  function syncSidebar(right){
    for(const tools of accountTools)if(!right.contains(tools)){restore(tools);accountTools.delete(tools);}
    for(const user of right.querySelectorAll('.user-card')){
      if(!appearanceParsed(user))continue;
      const tools=user.querySelector('.user-head .menu>div');
      if(tools){mark(tools,'flow-account-tools');accountTools.add(tools);}
    }
    for(const link of right.querySelectorAll('.new-discussion')){
      if(!appearanceParsed(link))continue;
      for(const nativeIcon of link.querySelectorAll(':scope>svg:not(.flow-compose-icon),:scope>img'))mark(nativeIcon,'flow-native-compose-icon');
      if(link.querySelector('.flow-compose-icon'))continue;
      const icon=flowIcon(doc,'pen');icon.dataset.flowOwned='';icon.classList.add('flow-compose-icon');link.prepend(icon);composeIcons.add(icon);
    }
  }
  function syncStats(right){
    for(const [link,record]of stats)if(!right?.contains(link)||record.display.parentNode!==link)clearStat(link,record);
    for(const link of right?.querySelectorAll('.user-card .user-stat .stat-block a')||[]){
      if(!appearanceParsed(link))continue;
      const nodes=[...link.childNodes].filter(n=>n.nodeType===3||(n.nodeType===1&&n.tagName.toLowerCase()!=='svg'&&!n.hasAttribute('data-flow-owned')));
      const match=nodes.map(n=>n.textContent).join('').trim().match(/^(等级|鸡腿|星辰|通知|主题帖|评论数|粉丝|收藏)\s*(\S.*)$/);
      let record=stats.get(link);
      if(!match){if(record)clearStat(link,record);continue;}
      if(!record){const display=owned('span','flow-stat-display'),label=doc.createElement('span'),value=doc.createElement('span');display.setAttribute('aria-hidden','true');value.className='flow-stat-value';display.append(label,value);link.append(display);link.classList.add('flow-stat-item');record={sources:new Set(),display,label,value};stats.set(link,record);}
      for(const source of nodes.filter(n=>n.nodeType===1)){source.classList.toggle('flow-stat-source',true);record.sources.add(source);}
      // Keep raw text and count spans in place, including NS notification markup.
      if(record.label.textContent!==match[1])record.label.textContent=match[1];
      const unread=match[1]==='通知'&&/^\d+\+?$/.test(match[2])&&parseInt(match[2],10)>0;
      record.display.classList.toggle('flow-unread',unread);
      const shown=unread&&parseInt(match[2],10)>99?'99+':match[2];
      if(record.value.textContent!==shown)record.value.textContent=shown;
    }
  }
  function accessibleControl(node,label){
    if(accessible.has(node)||node.matches('button,a,input')||node.hasAttribute('tabindex')||node.hasAttribute('role'))return;
    const before=['role','tabindex','aria-label'].map(a=>[a,node.getAttribute(a)]);
    const key=e=>{if((e.key==='Enter'||e.key===' ')&&!node.matches('[disabled],[aria-disabled="true"]')){e.preventDefault();node.click();}};
    node.setAttribute('role','button');node.setAttribute('tabindex','0');if(!node.hasAttribute('aria-label'))node.setAttribute('aria-label',label);
    node.addEventListener('keydown',key);accessible.set(node,{before,key});
  }
  function syncQuickNavigation(){
    for(const [id,label]of [['back-to-top','回到顶部'],['back-to-parent','返回'],['back-to-bottom','回到底部']]){
      const node=doc.querySelector('#fast-nav-button-group>#'+id);if(!node)continue;
      if(!navHints.has(node))navHints.set(node,['title','data-flow-tip','data-flow-tip-side','aria-label'].map(a=>[a,node.getAttribute(a)]));
      accessibleControl(node,label);
      if(node.dataset.flowTip!==label)node.dataset.flowTip=label;
      if(node.dataset.flowTipSide!=='left')node.dataset.flowTipSide='left';
      if(node.getAttribute('aria-label')!==label)node.setAttribute('aria-label',label);
      node.removeAttribute('title');
    }
  }
  function syncComments(){
    const onPost=/^\/post-\d+-\d+\/?$/.test(doc.location.pathname);
    for(const group of doc.querySelectorAll('.comment-container')){
      // Match pager wrappers once per sync, outside terminal layout and glyph measurement.
      for(const holder of group.children){
        if(holder.localName!=='div')continue;
        if(onPost&&[...holder.children].some(child=>child.classList.contains('nsk-pager')))mark(holder,'flow-comment-pager-holder');
        else if(classes.get(holder)?.has('flow-comment-pager-holder'))holder.classList.remove('flow-comment-pager-holder');
      }
      const list=group.querySelector('.comments');
      // Only hide an explicitly empty native list; loading/unknown markup stays visible.
      group.classList.toggle('flow-empty-comments',onPost&&!!list&&!list.querySelector('.content-item')&&!list.textContent.trim());
    }
    if(!onPost)return;
    for(const row of doc.querySelectorAll('.comments li.content-item')){
      if(!appearanceParsed(row))continue;
      const meta=row.querySelector(':scope>.nsk-content-meta-info'),floor=meta?.querySelector('.floor-link-wrapper');
      const menu=[...row.querySelectorAll('.comment-menu')].find(n=>n.closest('li.content-item')===row);
      if(!meta||!floor||!menu)continue;
      mark(menu,'flow-reply-actions');move(menu,floor,floor.firstChild);
      for(const item of menu.querySelectorAll('.menu-item')){
        const label=item.getAttribute('title')||'',count=item.querySelector('span')?.textContent.trim()||'';
        const known=/^(点赞|加鸡腿|反对|引用)(?:（模拟）)?$/.test(label);
        const secondary=known&&!(/^[\d,]+$/.test(count)&&Number(count.replaceAll(',',''))>0);
        if(secondary)mark(item,'flow-secondary-action');else item.classList.toggle('flow-secondary-action',false);


      }
    }
  }
  function syncCarousel(main){
    for(const wrap of main.querySelectorAll('.topic-carousel-wrapper')){
      if(listCard&&wrap.parentNode===main)move(wrap,listCard,listCard.querySelector('.post-list'));
      [...wrap.querySelectorAll('.topic-carousel-index-item')].forEach((dot,i)=>accessibleControl(dot,`显示第 ${i+1} 条置顶帖`));
    }
  }
  function syncReplyCounts(main){
    // Hide only an exact zero in list badges; never rewrite the site's count or link.
    for(const count of zeroCounts)if(!main.contains(count)){count.classList.remove('flow-zero-replies');zeroCounts.delete(count);}
    for(const count of main.querySelectorAll('.post-list .info-comments-count')){
      if(!appearanceParsed(count))continue;
      const value=[...count.childNodes].filter(n=>n.nodeType!==1||n.tagName.toLowerCase()!=='svg').map(n=>n.textContent).join('').trim();
      if(value==='0'){count.classList.add('flow-zero-replies');zeroCounts.add(count);}
      else if(zeroCounts.delete(count))count.classList.remove('flow-zero-replies');
    }
  }
  function syncPageLabels(){
    for(const label of pageLabels){
      const route=label.classList.contains('flow-comments-heading')?/^\/post-\d+-\d+\/?$/:label.classList.contains('flow-compose-label')?/^\/new-discussion\/?$/:/^\/setting\/?$/;
      if(!label.isConnected||!route.test(doc.location.pathname)){label.remove();pageLabels.delete(label);}
    }
    function label(parent,tag,cls,text){
      if(!parent)return;
      let node=[...pageLabels].find(n=>n.parentNode===parent&&n.classList.contains(cls));
      if(!node){node=owned(tag,cls);parent.prepend(node);pageLabels.add(node);}
      if(node.textContent!==text)node.textContent=text;
      return node;
    }
    // Labels only: never wrap, clone or read the native form/editor contents.
    if(/^\/new-discussion\/?$/.test(doc.location.pathname)){
      const editor=doc.querySelector('#editor[data-mode="new-discussion"]');
      const title=editor?.querySelector('.title-input>#mde-title');
      if(title&&!title.parentElement.querySelector('label:not([data-flow-owned])')){
        const heading=label(title.parentElement,'label','flow-compose-label','标题');
        heading.htmlFor='mde-title';
      }
    }
    const settings=/^\/setting\/?$/.test(doc.location.pathname)?doc.querySelector('#user-setting-panel'):null;
    if(settings){
      const links=[...settings.querySelectorAll('.selector-item-wrapper>a')];
      const current=links.find(a=>a.getAttribute('href')===doc.location.hash)||links.find(a=>a.classList.contains('selected'));
      label(settings.querySelector('.head-container'),'h2','flow-settings-heading',current?.textContent.trim()||'账号设置');
      label(settings.querySelector('.selector-left-side'),'h2','flow-settings-nav-title','账号设置');
    }
    if(/^\/post-\d+-\d+\/?$/.test(doc.location.pathname)){
      const comments=doc.querySelector('.comment-container');
      if(comments&&!comments.querySelector(':scope>h2:not([data-flow-owned])'))label(comments,'h2','flow-comments-heading','回复');
      const first=comments?.querySelector('.nsk-pager');
      if(first&&!first.previousElementSibling?.matches('.comments')&&!first.closest('.content-item')){const holder=first.parentElement===comments?first:first.parentElement;if([...comments.children].indexOf(holder)<[...comments.children].indexOf(comments.querySelector('.comments')))mark(holder,'flow-replies-pager');}
      discussionLayoutState(comments);
      const post=doc.querySelector('.nsk-post');if(post&&!post.querySelector('.content-item'))mark(post,'flow-title-only');else if(post&&classes.get(post)?.has('flow-title-only'))post.classList.remove('flow-title-only');
    }
  }
  function syncBreadcrumb(){
    const post=/^\/post-\d+-\d+\/?$/.test(doc.location.pathname)?doc.querySelector('.nsk-post'):null;
    const title=post?.querySelector('.post-title'),source=post?.querySelector('.content-category a[href]')||(post?doc.querySelector('#nsk-head .current-category a[href^="/categories/"]'):null);
    let url;try{url=source&&new URL(source.getAttribute('href'),doc.location.origin);}catch{/* Missing/invalid native category: do not guess. */}
    if(!title||!source?.textContent.trim()||url?.origin!==doc.location.origin||!/^\/categories\/[^/]+\/?$/.test(url.pathname)){
      breadcrumb?.remove();breadcrumb=null;return;
    }
    if(breadcrumb?.parentNode!==title){
      breadcrumb?.remove();breadcrumb=owned('nav','flow-post-breadcrumb');breadcrumb.setAttribute('aria-label','当前位置');
      const home=doc.createElement('a'),separator=doc.createElement('span'),category=doc.createElement('a');
      home.href='/';home.textContent='NodeSeek';separator.textContent='›';separator.setAttribute('aria-hidden','true');
      breadcrumb.append(home,separator,category);title.prepend(breadcrumb);
    }
    const category=breadcrumb.lastElementChild;
    if(category.getAttribute('href')!==source.getAttribute('href'))category.setAttribute('href',source.getAttribute('href'));
    if(category.textContent!==source.textContent.trim())category.textContent=source.textContent.trim();
  }
  function syncProfile(){
    if(!/^\/space\/\d+\/?$/.test(doc.location.pathname))return;
    for(const row of doc.querySelectorAll('#nsk-frame .selector .discussion-item')){
      if(!appearanceParsed(row))continue;
      for(const label of row.querySelectorAll(':scope>span:not(.iconpark-icon)'))if(label.textContent.trim()==='私有')mark(label,'flow-profile-private');
      for(const control of row.querySelectorAll(':scope>.i-icon-delete'))accessibleControl(control,'取消收藏');
    }
  }
  const pagerShell=node=>node.nodeType===1&&(node.matches('.nsk-pager')||node.matches('div')&&node.querySelector(':scope>.nsk-pager')&&[...node.childNodes].every(c=>c.nodeType===8||c.nodeType===3&&!c.textContent.trim()||c.nodeType===1&&c.matches('.nsk-pager')));
  function emptyListShell(node){
    // Ignore the known idle pager status when checking for empty lists.

    if(node===listCard)return [...node.childNodes].every(c=>pagerShell(c)||c.nodeType===8||c.nodeType===3&&!c.textContent.trim()||c.nodeType===1&&(c.matches('.flow-pagination-status[data-flow-owned][hidden]')||c.matches('.post-list,.post-list-controler')&&emptyListShell(c)));
    // Trust only the site's explicit visibility, never our computed display.
    if(node.matches('.nsk-pager')&&(node.hidden||node.style.display==='none'))return true;
    return [...node.childNodes].every(child=>child.nodeType===8||(child.nodeType===3&&!child.textContent.trim())||(child.nodeType===1&&child.matches('.post-list,.post-list-controler,.nsk-pager,div:has(>.nsk-pager)')&&emptyListShell(child)));
  }
  function syncEmptyListChrome(main){
    // Unknown children and loading UI stay visible; whitespace/comments are harmless.
    const shells='.post-list,.post-list-controler,.nsk-pager';
    // Native search also keeps a plain flex wrapper around its bottom pager.
    for(const node of main.querySelectorAll(shells+',.flow-list-card,div:has(> .nsk-pager)')){
      if(emptyListShell(node))mark(node,'flow-empty-list-chrome');
      else node.classList.remove('flow-empty-list-chrome');
    }
  }
  function syncSurfaces(){
    const managed='.flow-list-card,.post-list,.nsk-post-wrapper,.nsk-post,.comment-container,#editor,.md-editor,#login-panel,.nsk-panel,.flow-categories,.flow-services';
    const wanted=new Set();
    const covered=/^\/(?:progress|credit|stardust\/list)\/?$/.test(doc.location.pathname);
    for(const node of covered?[]:doc.querySelectorAll('#nsk-body-left>:is(div,section,article,form)')){
      if(node.matches(managed)||node.querySelector(managed)||node.hasAttribute('data-flow-owned'))continue;
      if(![...node.children].some(n=>!n.matches('script,style,template'))&&!node.textContent.trim())continue;
      wanted.add(node);
    }
    for(const node of surfaces)if(!wanted.has(node)){node.classList.remove('flow-fallback-surface');surfaces.delete(node);}
    for(const node of wanted){mark(node,'flow-fallback-surface');surfaces.add(node);}
  }
  function syncNavigation(){navigation.sync(breadcrumb?new URL(breadcrumb.lastElementChild.href).pathname:undefined);}
  function syncList(main){
    // A closed main column can be wrapped while the sidebar/frame still parses.
    if(!main||!appearanceParsed(main))return;
    // Keep list controller, pinned rows and both pagers together in one reading surface.
    if(!listCard?.isConnected)listCard=null;
    if(!listCard&&main.querySelector(':scope > .post-list')){
      listCard=owned('section','flow-list-card');const children=[...main.children].filter(n=>n.matches('.post-list,.post-list-controler,.nsk-pager,.topic-carousel-wrapper')||(n.matches('div')&&n.querySelector(':scope>.nsk-pager')&&[...n.childNodes].every(c=>c.nodeType===8||c.nodeType===3&&!c.textContent.trim()||c.nodeType===1&&c.matches('.nsk-pager'))));main.insertBefore(listCard,children[0]);for(const n of children)move(n,listCard);
    }
  }
  // Adapt completed fragments without moving open parser subtrees.

  function prime(){
    const main=doc.querySelector('#nsk-body-left'),right=doc.querySelector('#nsk-right-panel-container');
    if(right){syncSidebar(right);syncStats(right);}
    if(main)syncReplyCounts(main);
    syncNavigation(doc.querySelector('#nsk-body'),right);
    syncList(main);
    syncProfile();
    const title=doc.querySelector('.nsk-post .post-title');
    const category=doc.querySelector('.nsk-post .content-category a[href],#nsk-head .current-category a[href^="/categories/"]');
    if(appearanceParsed(title)&&appearanceParsed(category))syncBreadcrumb();
  }
  function sync(){
    notifications.sync();conversation.sync();
    syncSurfaces();
    syncProfile();
    syncPageLabels();
    syncBreadcrumb();
    syncComments();syncQuickNavigation();
    disclosure.sync();
    tools.sync();dock.sync();writing.sync();quickNav.sync();
    const body=doc.querySelector('#nsk-body'),main=doc.querySelector('#nsk-body-left'),right=doc.querySelector('#nsk-right-panel-container');
    if(!body||!main)return;
    syncReplyCounts(main);
    for(const [link,record]of decorations){
      if(!moves.get(link)?.isConnected){link.remove();moves.delete(link);decorations.delete(link);classes.delete(link);}
      else if(communityService(address(link))!==record.spec){restore(link);link.replaceChildren(...record.original);link.classList.remove('flow-service-link');decorations.delete(link);}
    }
    syncNavigation(body,right);
    syncList(main);
    syncSurfaces();
    syncCarousel(main);
    syncEmptyListChrome(main);
    if(right){
      syncSidebar(right);
      syncStats(right);
      for(const a of right.querySelectorAll('.promotation-item, #promotion-container a[href]')){
        const link=a.matches('a[href]')?a:a.querySelector('a[href]');if(!link||decorations.has(link))continue;
        const spec=communityService(address(link));
        if(spec){
          if(!services?.isConnected){services=owned('section','flow-services nsk-panel');const h=doc.createElement('h4');h.textContent='社区服务';services.append(h);let slot=a;while(slot.parentElement&&slot.parentElement!==right)slot=slot.parentElement;if(slot.parentElement===right)slot.before(services);else right.append(services);}
          const original=[...link.childNodes],icon=owned('span','flow-service-icon'),copy=owned('span','flow-service-copy'),title=doc.createElement('strong'),description=doc.createElement('small');
          icon.dataset.tone=spec.tone;icon.append(flowIcon(doc,spec.glyph));title.textContent=spec.name;description.textContent=spec.description;copy.append(title,description);
          const stash=doc.createDocumentFragment();original.forEach(n=>stash.append(n));link.append(icon,copy,flowIcon(doc,'external'));decorations.set(link,{original,stash,spec});mark(link,'flow-service-link');move(link,services);
        }
      }
      if(services&&!services.querySelector('.flow-service-link')){services.remove();services=null;}
    }
  }
  function reset(){
    quickNav.reset();conversation.reset();notifications.reset();dock.reset();writing.reset();tools.reset();disclosure.reset();
    for(const node of surfaces)node.classList.remove('flow-fallback-surface');surfaces.clear();
    for(const group of doc.querySelectorAll('.flow-empty-comments'))group.classList.remove('flow-empty-comments');
    for(const [node,{before,key}]of accessible){node.removeEventListener('keydown',key);for(const [a,v]of before)if(v===null)node.removeAttribute(a);else node.setAttribute(a,v);}accessible.clear();
    for(const [node,attrs]of navHints)for(const [a,v]of attrs)if(v===null)node.removeAttribute(a);else node.setAttribute(a,v);navHints.clear();
    for(const icon of composeIcons)icon.remove();composeIcons.clear();accountTools.clear();
    breadcrumb?.remove();breadcrumb=null;
    for(const count of zeroCounts)count.classList.remove('flow-zero-replies');zeroCounts.clear();
    for(const label of pageLabels)label.remove();pageLabels.clear();
    for(const [link,record]of stats)clearStat(link,record);
    // Restore children before their original parent containers.
    for(const [node]of [...moves].reverse())restore(node);
    for(const [link,{original}]of decorations){link.replaceChildren(...original);}decorations.clear();
    for(const [node,names]of classes)for(const name of names)node.classList.remove(name);classes.clear();
    navigation.reset();services?.remove();listCard?.remove();
    for(const container of doc.querySelectorAll('.comment-container'))discussionLayoutState(container);
    services=null;listCard=null;
  }
  return {sync,prime,reset};
}

function releaseFlowModalScope({currentTarget:dialog}) {
  if (dialog.open) return;
  dialog.removeEventListener('close', releaseFlowModalScope);
  const doc = dialog.ownerDocument;
  if (!doc.querySelector('body > dialog[open][data-flow-scroll-lock]')) {
    doc.documentElement.removeAttribute('data-flow-modal');
  }
}

export function showFlowScrollLockedDialog(dialog) {
  const doc = dialog.ownerDocument;
  const win = doc.defaultView;
  const root = doc.documentElement;
  const tools = '.flow-ut-manager,.flow-lf-panel,.flow-rul-dialog';
  if (dialog.matches(tools)) {
    for (const other of doc.querySelectorAll('dialog[open]')) {
      if (other !== dialog && other.matches(tools)) other.close();
    }
  }
  const inherited = doc.querySelector('dialog[open][data-flow-reserve-gutter]');
  const automatic = win.getComputedStyle(root).scrollbarGutter === 'auto';
  const reserve = automatic && win.innerWidth > root.clientWidth;
  dialog.setAttribute('data-flow-scroll-lock', '');
  dialog.toggleAttribute('data-flow-reserve-gutter', Boolean(inherited) || reserve);
  dialog.showModal();
  // Keep root relational selectors inactive while the document has no modal.
  root.setAttribute('data-flow-modal', '');
  dialog.addEventListener('close', releaseFlowModalScope);
}
