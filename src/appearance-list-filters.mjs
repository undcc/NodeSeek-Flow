import {appearanceKeywordHighlights,keywordEmptyState,keywordEntryState} from './appearance-keyword-highlights.mjs';
import {LIST_FILTERS_KEY,lfPostId,lfListPath,lfExpired,lfMatchers,lfReasons} from './list-filters-core.mjs';
import {flowIcon,showFlowScrollLockedDialog} from './appearance-dom.mjs';
const LF_PANEL_HTML="\n    <div class=\"flow-lf-panel-head\"><div class=\"flow-lf-title-group\"><h2 id=\"flow-lf-title\">关键词屏蔽</h2><div id=\"flow-lf-panel-toggle\"></div></div><button type=\"button\" class=\"flow-lf-icon\" data-flow-lf-close aria-label=\"关闭关键词屏蔽\">×</button></div>\n    <div class=\"flow-lf-panel-scroll\">\n      <form id=\"flow-lf-form\" novalidate>\n        <label for=\"flow-lf-value\" id=\"flow-lf-input-label\" class=\"flow-lf-input-label\">添加关键词</label>\n        <div class=\"flow-lf-input-wrap\"><input id=\"flow-lf-value\" name=\"keyword\" placeholder=\"输入屏蔽关键词，支持 /正则/\" autocomplete=\"off\" maxlength=\"514\" aria-describedby=\"flow-lf-expression-hint flow-lf-error\"><span id=\"flow-lf-expression-hint\" class=\"flow-lf-input-kind\" hidden>正则</span></div>\n        <p id=\"flow-lf-error\" class=\"flow-lf-error\" role=\"alert\" hidden></p>\n        <div class=\"flow-lf-form-toolbar\">\n          <div class=\"flow-lf-options\">\n            <div class=\"flow-lf-expiry\"><label for=\"flow-lf-duration\">有效期</label><span class=\"flow-lf-duration-field\"><select id=\"flow-lf-duration\"><option value=\"forever\">长期</option><option value=\"12\">12小时</option><option value=\"custom\">自定义</option></select></span><label id=\"flow-lf-hours-wrap\" hidden><input id=\"flow-lf-hours\" type=\"number\" inputmode=\"numeric\" min=\"1\" max=\"8760\" step=\"1\" value=\"2\" aria-label=\"自定义有效小时数\">小时</label></div>\n            <label class=\"flow-lf-case\"><input id=\"flow-lf-case\" type=\"checkbox\">区分大小写</label>\n          </div>\n          <div class=\"flow-lf-submit-row\"><button class=\"flow-lf-text\" type=\"button\" data-flow-lf-cancel-edit hidden>取消</button><button id=\"flow-lf-save\" class=\"flow-lf-primary\" type=\"submit\">添加并开启</button></div>\n        </div>\n        <p id=\"flow-lf-result\" role=\"status\" aria-live=\"polite\"></p>\n      </form>\n      <section class=\"flow-lf-rules\" aria-label=\"关键词规则\"><div class=\"flow-lf-rules-head\"><div class=\"flow-lf-rule-tabs\" role=\"tablist\" aria-label=\"关键词规则状态\"><button type=\"button\" id=\"flow-lf-rules-active\" role=\"tab\" aria-controls=\"flow-lf-rules-list\" aria-selected=\"true\" data-flow-lf-rule-view=\"active\">已添加</button><button type=\"button\" id=\"flow-lf-rules-expired\" role=\"tab\" aria-controls=\"flow-lf-rules-list\" aria-selected=\"false\" tabindex=\"-1\" data-flow-lf-rule-view=\"expired\">已失效</button></div></div><div id=\"flow-lf-rules-list\" tabindex=\"0\" role=\"tabpanel\" aria-labelledby=\"flow-lf-rules-active\"></div></section>\n    </div>";
const LF_ERRORS={filters_empty:'请输入关键词',filters_length:'关键词最多 512 个字符。',filters_regex_delimiters:'正则请用 /表达式/ 包裹，不加末尾标志。',filters_regex:'正则无效或不受支持，请检查表达式；不支持前后查找、回溯引用和内联标志。',filters_expression:'请输入有效关键词。',filters_duration:'有效期请填写 1～8760 的整数小时。',filters_duplicate:'已有相同规则，请编辑已有规则。',filters_duplicate_expired:'此规则已失效，可在「已失效」中重新启用。',filters_expired:'这条规则已失效，请在「已失效」中重新启用。',filters_conflict:'规则已在其他页面修改，请重新查看后操作。',filters_data:'屏蔽数据暂时无法读取，原数据已保留。',filters_sender:'当前登录身份不可用，请刷新后重试。',filters_rule_capacity:'最多保留 200 条规则，请先删除不需要的规则。',filters_post:'未能读取这篇帖子的标题或信息，请刷新后重试。',filters_post_capacity:'已达到 5000 篇帖子上限，请先取消部分屏蔽。'};
export function appearanceListFilters(doc,{api,accountOf,topLevel=doc.defaultView===doc.defaultView?.top,report=()=>{},onFirstAction=()=>{}}){
 const highlights=appearanceKeywordHighlights(doc,{api,accountOf,topLevel,report,changed:()=>{if(live()){mount();paintPanel();}}});
 const win=doc.defaultView,rows=new Map(),owned=new Set(),carousels=new Map();
 const carouselObserver=new win.MutationObserver(()=>{if(ready&&live())paintRows();});
 let active=false,account=null,route='',epoch=0,readToken=0,reading=false,readAgain=false,readPromise=null,readFailed=false,ready=false,state=null,matchers=[],temporary=false,expiryTimer=null,nav=null,launcher=null,panel=null,libraryDialog=null,profileTab=null,library=null,profileHost=null,libraryOpen=false,ruleView='active',edit=null,busy=false,summary=null,emptyNotice=null,detailButton=null;
 const el=(tag,cls,text)=>{const n=doc.createElement(tag);if(cls)n.className='flow-lf-'+cls;if(text!==undefined)n.textContent=text;return n;};
 const own=n=>{n.dataset.flowListFilters='';n.dataset.flowOwned='';owned.add(n);return n;};
 const button=(text,cls,action)=>{const b=el('button',cls,text);b.type='button';b.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();action(b);});return b;};
 const svg=(kind)=>{const s=doc.createElementNS('http://www.w3.org/2000/svg','svg');s.setAttribute('viewBox','0 0 24 24');s.setAttribute('fill','none');s.setAttribute('stroke','currentColor');s.setAttribute('stroke-width','1.65');s.setAttribute('aria-hidden','true');s.innerHTML=kind==='filter'?'<path d="M4 5h16l-6 7v6l-4 2v-8Z"/>':kind==='edit'?'<path d="m15 5 4 4M4 20l4-1L20 7a2.8 2.8 0 0 0-4-4L4 15l-1 6Z"/>':kind==='renew'?'<path d="M4 5v5h5M4.5 10a8 8 0 1 1 1 8"/>':kind==='delete'?'<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 10v7m4-7v7"/>':'<circle cx="12" cy="12" r="8.5"/><path d="m6 6 12 12"/>';return s;};
 const stamp=t=>new Date(t).toLocaleString('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false});
 const live=(token=epoch,owner=account)=>active&&token===epoch&&account===owner&&accountOf(doc)===owner&&doc.documentElement.hasAttribute('data-flow-style');
 const message=e=>/Extension context invalidated|扩展连接已更新|Receiving end does not exist|Could not establish connection|message port closed|message channel closed/i.test(e?.message||'')?'插件连接已更新，请先保留未保存的内容，再刷新页面。':LF_ERRORS[e?.message]||(e?.message==='读取超时，请重试。'?e.message:'读取或保存失败，请重试。');
 const postRecord=id=>state?.blockedPosts.find(p=>p.postId===id);
 const reasons=title=>state?.keywordEnabled?lfReasons(title,matchers):[];
 const query=(id)=>panel?.querySelector('#flow-lf-'+id);
 function error(text){const n=query('error');if(n){n.textContent=text;n.hidden=!text;query('value').setAttribute('aria-invalid',String(!!text));}else if(text)report(text);}
 function notify(text){const n=query('result');if(n)n.textContent=text;else report(text);}
 function schedule(){win.clearTimeout(expiryTimer);if(!ready)return;const dates=state.titleRules.filter(r=>r.expiresAt!==null&&!lfExpired(r)).map(r=>r.expiresAt);if(dates.length)expiryTimer=win.setTimeout(()=>{if(!live())return;temporary=false;recompile();paint();},Math.min(2147483647,Math.max(10,Math.min(...dates)-Date.now())));}
 function recompile(){matchers=lfMatchers(state.titleRules);}
 function reload(){
  if(!live())return Promise.resolve();if(reading){readAgain=true;return readPromise;}
  reading=true;readFailed=false;mount();const token=epoch,owner=account,job=++readToken;
  readPromise=(async()=>{
   try{const next=await api({type:'list-filters:get',account:owner});if(!live(token,owner)||job!==readToken||state&&next.revision<state.revision)return;state=next;recompile();ready=true;paint();}
   catch(e){if(live(token,owner)&&job===readToken){ready=false;readFailed=true;clearRows();detailButton?.remove();detailButton=null;hideLibrary();error(message(e));mount();}}
   finally{if(job===readToken){reading=false;readPromise=null;if(readAgain){readAgain=false;void reload();}}}
  })();return readPromise;
 }

 async function mutate(op,data){
  if(!ready||busy||!live())return false;busy=true;const token=epoch,owner=account;error('');setBusy();
  try{const next=await api({type:'list-filters:'+op,account:owner,...data});if(!live(token,owner))return false;if(!state||next.revision>=state.revision)state=next;recompile();temporary=false;paint();return true;}
  catch(e){if(live(token,owner)){error(message(e));if(['filters_conflict','filters_expired'].includes(e.message))void reload();}return false;}
  finally{if(live(token,owner)){busy=false;setBusy();}}
 }
 function setBusy(){panel?.querySelectorAll('.flow-lf-panel-scroll input,.flow-lf-panel-scroll select,.flow-lf-panel-scroll button').forEach(b=>b.disabled=busy);for(const r of rows.values())r.button.disabled=busy;if(detailButton)detailButton.disabled=busy;library?.querySelectorAll('button').forEach(b=>b.disabled=busy);}
 function mount(){
  if(!topLevel)return;const menu=doc.querySelector('#nsk-head .nav-menu');if(!menu)return;
  if(!nav){nav=menu.querySelector('[data-flow-header-shell=lf]');if(nav){delete nav.dataset.flowHeaderShell;own(nav);launcher=nav.querySelector('button');launcher.addEventListener('click',()=>open());launcher.replaceChildren(svg('filter'),el('span',null,'关键词'));}else{nav=own(el('li','header'));launcher=button('','launcher',()=>open());launcher.append(svg('filter'),el('span',null,'关键词'));launcher.setAttribute('aria-haspopup','dialog');nav.append(launcher);}launcher.removeAttribute('title');launcher.dataset.flowTip='关键词屏蔽';launcher.dataset.flowTipMaxWidth='900';}
  if(nav.parentElement!==menu){const tags=menu.querySelector('.flow-ut-nav');if(tags)tags.after(nav);else menu.append(nav);}
  launcher.disabled=!account;launcher.dataset.enabled=String(ready&&(!!state?.keywordEnabled||highlights.enabled()));
  const status=!ready?(readFailed?'读取失败，点击重试':'正在读取关键词设置'):null;
  launcher.querySelector('span').textContent=readFailed?'关键词 · 重试':'关键词';
  keywordEntryState(doc,launcher,ready&&!!state?.keywordEnabled,highlights.enabled(),status);
  launcher.setAttribute('aria-label',status?'关键词，'+status:'关键词，屏蔽'+(state.keywordEnabled?'已开启':'未开启')+'，高亮'+highlights.status());
 }
 function clearRows(){carouselObserver.disconnect();for(const [wrap,c]of carousels)restoreCarouselHeight(wrap,c);carousels.clear();for(const [row,r]of rows){row.removeAttribute('data-flow-lf-hidden');row.classList.remove('flow-lf-revealed');r.button.remove();r.reason?.remove();owned.delete(r.button);owned.delete(r.reason);}rows.clear();doc.querySelectorAll('[data-flow-lf-carousel-hidden]').forEach(n=>n.removeAttribute('data-flow-lf-carousel-hidden'));summary?.remove();summary=null;emptyNotice?.remove();emptyNotice=null;}
 // Read content, not Flow badges or native title labels; source HTML may contain line breaks.
 function recordText(node,limit){if(!node)return '';const copy=node.cloneNode(true);copy.querySelectorAll('[data-flow-owned],.nsk-badge,.flow-post-breadcrumb,svg,script,style').forEach(n=>n.remove());return copy.textContent.replace(/[\s\u0000-\u001f\u007f]+/g,' ').trim().slice(0,limit);}
 function rowData(row){const a=row.querySelector('.post-title a[href]'),postId=a&&lfPostId(a.href,win.location.href),title=recordText(a,500);if(!postId||!title)return null;return {postId,title,authorName:recordText(row.querySelector('.info-author a[href],a.info-author[href]')||row.querySelector('.info-author'),100),category:recordText(row.querySelector('.post-category'),100)};}
 function detailData(){const post=doc.querySelector('.nsk-post'),postId=lfPostId(win.location.href,win.location.href);if(!post||!postId)return null;const title=recordText(post.querySelector('.post-title-link')||post.querySelector('.post-title h1')||post.querySelector('.post-title'),500);if(!title)return null;return {postId,title,authorName:recordText(post.querySelector('.author-name'),100),category:recordText(post.querySelector('.content-category a[href]')||post.querySelector('.flow-post-breadcrumb a[href*="/categories/"]'),100)};}
 async function togglePost(data){const old=postRecord(data.postId);const ok=await mutate(old?'unblock':'block',{...data,baseRevision:old?.revision||0});if(ok){if(doc.activeElement?.closest('[data-flow-lf-hidden]'))(summary?.querySelector('button')||launcher)?.focus({preventScroll:true});if(panel)notify(old?'已取消屏蔽':'已屏蔽帖子');if(!old&&postRecord(data.postId))onFirstAction('blocked',account,openLibrary);}return ok;}
 function restoreCarouselHeight(wrap,c){
  wrap.removeAttribute('data-flow-lf-carousel-skipping');
  if(c.savedMinHeight===null)return;
  if(c.savedMinHeight)wrap.style.setProperty('min-height',c.savedMinHeight,c.savedPriority);else wrap.style.removeProperty('min-height');
  c.savedMinHeight=null;
 }
 function prepareCarousels(){
  carouselObserver.disconnect();
  const filtering=state.blockedPosts.length>0||state.keywordEnabled&&!temporary&&matchers.length>0;
  for(const [wrap,c]of carousels)if(!wrap.isConnected){restoreCarouselHeight(wrap,c);carousels.delete(wrap);}
  for(const wrap of doc.querySelectorAll('#nsk-body-left .topic-carousel-wrapper')){
   const dots=[...wrap.querySelectorAll('.topic-carousel-index-item')];let c=carousels.get(wrap);
   if(!c||dots.length!==c.dots.length||dots.some((d,i)=>d!==c.dots[i])){
    if(c)restoreCarouselHeight(wrap,c);
    c={dots,known:new Map(),pending:null,height:0,savedMinHeight:null,savedPriority:''};carousels.set(wrap,c);
   }
   if(filtering&&!wrap.hasAttribute('data-flow-lf-carousel-hidden')&&!wrap.querySelector('[data-flow-lf-hidden]'))c.height=wrap.getBoundingClientRect().height;
  }
 }
 function paintCarousels(hits){
  const hidden=data=>!!postRecord(data.postId)||!temporary&&reasons(data.title).length>0;
  for(const [wrap,c]of carousels){
   carouselObserver.observe(wrap,{childList:true,characterData:true,subtree:true,attributes:true,attributeFilter:['href','class']});
   const inside=[...wrap.querySelectorAll('.post-list-item')],index=c.dots.findIndex(d=>d.classList.contains('current-carousel-index-item'));
   // Native Vue carousels can keep only the current row (and a leaving row) in the DOM.
   const currentRows=inside.filter(n=>!/(?:^|\s)\S+-leave-(?:active|to)(?:\s|$)/.test(n.className)&&!n.hidden&&n.style.display!=='none');
   const current=currentRows.length===1?currentRows[0]:currentRows.length===c.dots.length?currentRows[index]:null;
   const data=current&&rowData(current);
   if(index>=0&&data){
    if(c.pending&&index!==c.pending.from)c.pending=null;
    c.known.set(index,data);
    for(const info of c.known.values())if(!postRecord(info.postId)&&reasons(info.title).length)hits.add(info.postId);
    const all=c.known.size===c.dots.length&&[...c.known.values()].every(hidden);
    wrap.toggleAttribute('data-flow-lf-carousel-hidden',all);
    if(all||!hidden(data)){
     const transitioning=inside.some(n=>/(?:^|\s)\S+-(?:enter|leave)-(?:from|active|to)(?:\s|$)/.test(n.className));
     if(all||!transitioning)restoreCarouselHeight(wrap,c);c.pending=null;
    }
    else if(!c.pending){
     let next=-1;for(let offset=1;offset<c.dots.length;offset++){const i=(index+offset)%c.dots.length;if(!c.known.has(i)||!hidden(c.known.get(i))){next=i;break;}}
     if(next>=0){
      if(c.savedMinHeight===null){c.savedMinHeight=wrap.style.getPropertyValue('min-height');c.savedPriority=wrap.style.getPropertyPriority('min-height');}
      if(c.height)wrap.style.setProperty('min-height',c.height+'px');
      wrap.setAttribute('data-flow-lf-carousel-skipping','');
      c.pending={from:index};
      // Invoke the existing local selector: no new timer, request, clone or native state mutation.
      c.dots[next].click();
     }
    }
   }else if(!c.dots.length){wrap.toggleAttribute('data-flow-lf-carousel-hidden',inside.length>0&&inside.every(r=>r.hasAttribute('data-flow-lf-hidden')));}
  }
 }
 function paintRows(){
  if(!topLevel||!lfListPath(win.location.href)){clearRows();return;}
  prepareCarousels();
  const wanted=new Set(),hits=new Set();let nonCarousel=0,visible=0,hiddenByFlow=0;
  for(const row of doc.querySelectorAll('#nsk-body-left .post-list-item')){
   const data=rowData(row);if(!data||row.closest('.flow-hot-ranking,.flow-recent-card,.search-overlay,.selector'))continue;wanted.add(row);
   let r=rows.get(row);const tail=row.querySelector('.flow-preview-tail')||row.querySelector('.post-info');if(!tail)continue;
   if(!r){r={data,button:own(button('屏蔽','row-block',()=>togglePost(r.data))),reason:null};rows.set(row,r);}r.data=data;
   if(r.button.parentElement!==tail)tail.append(r.button);r.button.setAttribute('aria-label','屏蔽这篇帖子：'+data.title);
   const manual=!!postRecord(data.postId),why=reasons(data.title),native=!!row.closest('.blocked-post'),hidden=manual||!temporary&&why.length>0,revealed=!native&&!manual&&temporary&&why.length>0;
   row.toggleAttribute('data-flow-lf-hidden',hidden);row.classList.toggle('flow-lf-revealed',revealed);
   if(!native&&!manual&&why.length)hits.add(data.postId);
   if(!row.closest('.topic-carousel-wrapper')){nonCarousel++;if(!hidden&&!native)visible++;if(hidden)hiddenByFlow++;}
   if(revealed){if(!r.reason){r.reason=own(el('div','row-reason'));r.reason.append(svg('block'),el('span'));row.querySelector('.post-list-content')?.append(r.reason);}const text='已屏蔽 · '+why.join(' · ');if(r.reason.lastChild.textContent!==text)r.reason.lastChild.textContent=text;}
   else{if(r.reason){owned.delete(r.reason);r.reason.remove();}r.reason=null;}
  }
  for(const [row,r]of rows)if(!wanted.has(row)){row.removeAttribute('data-flow-lf-hidden');row.classList.remove('flow-lf-revealed');r.button.remove();r.reason?.remove();owned.delete(r.button);owned.delete(r.reason);rows.delete(row);}
  paintCarousels(hits);
  if(hits.size){if(!summary){summary=own(el('div','summary'));const text=el('span'),show=button('','text',()=>{temporary=!temporary;paintRows();summary?.querySelector('button')?.focus({preventScroll:true});});text.append(svg('block'),el('span'));summary.append(text,show);}
   const text=(temporary?'本页临时显示':'关键词已屏蔽')+' '+hits.size+' 条';if(summary.firstChild.lastChild.textContent!==text)summary.firstChild.lastChild.textContent=text;const label=temporary?'恢复屏蔽':'临时显示';if(summary.lastChild.textContent!==label)summary.lastChild.textContent=label;
   const anchor=doc.querySelector('#nsk-body-left .post-list-controler');if(anchor){if(anchor.nextSibling!==summary)anchor.after(summary);}else if(!summary.isConnected)doc.querySelector('#nsk-body-left .post-list')?.before(summary);
  }else{summary?.remove();summary=null;}
  if(nonCarousel&&!visible&&hiddenByFlow){if(!emptyNotice){emptyNotice=own(el('div','all-hidden','暂无可显示的帖子'));doc.querySelector('#nsk-body-left ul.post-list:not(.topic-carousel-panel)')?.after(emptyNotice);}}
  else{emptyNotice?.remove();emptyNotice=null;}
 }
 function mountDetail(){
  const postId=lfPostId(win.location.href,win.location.href),menu=postId&&doc.querySelector('.nsk-post .content-item>.comment-menu,.nsk-post>.comment-menu');
  if(!menu){detailButton?.remove();detailButton=null;return;}
  if(!detailButton){detailButton=own(button('','detail',()=>{const data=detailData();if(data)void togglePost(data);else error(LF_ERRORS.filters_post);}));detailButton.append(svg('block'),el('span'));}
  if(detailButton.parentNode!==menu||menu.firstChild!==detailButton)menu.prepend(detailButton);const blocked=!!postRecord(postId),label=blocked?'取消屏蔽':'屏蔽帖子';if(detailButton.lastChild.textContent!==label)detailButton.lastChild.textContent=label;detailButton.setAttribute('aria-pressed',String(blocked));
 }
 function renderRules(){if(!panel)return;const rules=state?.titleRules||[],past=ruleView==='expired',show=rules.filter(r=>lfExpired(r)===past);if(past)show.sort((a,b)=>b.expiresAt-a.expiresAt);
  panel.querySelectorAll('[data-flow-lf-rule-view]').forEach(b=>{const yes=b.dataset.flowLfRuleView===ruleView;b.setAttribute('aria-selected',String(yes));b.tabIndex=yes?0:-1;});const list=query('rules-list');list.setAttribute('aria-labelledby','flow-lf-rules-'+ruleView);const signature=JSON.stringify([ruleView,show]);if(list.dataset.signature===signature)return;list.dataset.signature=signature;
  const scroll=list.scrollTop,focused=doc.activeElement?.dataset.flowLfRuleId,action=doc.activeElement?.dataset.flowLfAction;list.replaceChildren();
  if(!show.length)list.append(keywordEmptyState(doc,past));
  for(const r of show){const row=el('article','rule'+(past?' flow-lf-rule-expired':'')),copy=el('div','rule-copy'),meta=el('p');copy.append(el('strong',null,r.value));meta.append(el('span',null,r.kind==='regex'?'正则':'普通'));if(r.caseSensitive)meta.append(el('span',null,'区分大小写'));meta.append(el('span',null,r.expiresAt===null?'长期':stamp(r.expiresAt)+(past?' 失效':' 到期')));copy.append(meta);
   const actions=el('div','row-actions flow-kh-actions');for(const [op,label]of [[past?'renew':'edit',past?'重新启用':'编辑'],['delete','删除']]){const b=button('','rule-action',async()=>{if(op==='delete'){if(await mutate('delete-rule',{id:r.id,baseRevision:r.revision})){if(edit?.id===r.id)resetForm();notify('');query('value')?.focus();}}else beginEdit(r,past);});b.className='flow-kh-action '+(op==='delete'?'flow-kh-delete':'flow-kh-edit');const glyph=svg(op);glyph.setAttribute('stroke-width','1.6');b.append(glyph);b.dataset.flowTip=label;b.setAttribute('aria-label',label+'规则 '+r.value);b.dataset.flowLfRuleId=r.id;b.dataset.flowLfAction=op;if(op==='delete')b.dataset.flowLfDelete='';else b.dataset.flowLfEdit='';actions.append(b);}row.append(copy,actions);list.append(row);
  }list.scrollTop=scroll;if(focused)list.querySelector(`[data-flow-lf-rule-id="${focused}"][data-flow-lf-action="${action}"]`)?.focus({preventScroll:true});
 }
 function formState(){if(!panel)return;const regex=query('value').value.trim().startsWith('/');query('expression-hint').hidden=!regex;query('value').parentElement.classList.toggle('is-regex',regex);query('hours-wrap').hidden=query('duration').value!=='custom';query('save').textContent=edit?.renew?'重新启用':edit?'保存修改':state?.keywordEnabled?'添加':'添加并开启';}
 function resetForm(){if(!panel)return;edit=null;query('form').reset();query('duration').querySelector('[value=keep]')?.remove();panel.querySelector('[data-flow-lf-cancel-edit]').hidden=true;query('input-label').textContent='添加关键词';error('');notify('');formState();}
 function beginEdit(r,renew){resetForm();edit={id:r.id,revision:r.revision,renew};query('value').value=r.kind==='regex'?'/'+r.value+'/':r.value;query('case').checked=r.caseSensitive;if(!renew){const option=el('option',null,'原期限');option.value='keep';query('duration').prepend(option);query('duration').value='keep';}panel.querySelector('[data-flow-lf-cancel-edit]').hidden=false;query('input-label').textContent=renew?'重新启用关键词':'编辑关键词';formState();query('value').focus();}

 async function open(){
  if(!active||!account){report('暂时无法确定当前登录身份，请刷新后重试。');return;}if(!ready)await reload();if(!ready||!live())return;highlights.retry();if(panel?.open){query('value').focus();return;}
  const trigger=doc.activeElement;ruleView='active';panel=own(el('dialog','panel'));panel.id='flow-lf-keywords';panel.setAttribute('aria-labelledby','flow-lf-title');panel.innerHTML=LF_PANEL_HTML;doc.body.append(panel);
  const d=panel;d.querySelector('[data-flow-lf-close]').replaceChildren(flowIcon(doc,'close'));d.querySelector('[data-flow-lf-close]').addEventListener('click',()=>d.close());d.querySelector('[data-flow-lf-cancel-edit]').addEventListener('click',()=>{resetForm();query('value').focus();});
  query('form').addEventListener('input',()=>{error('');notify('');formState();});query('duration').addEventListener('change',formState);
  query('form').addEventListener('submit',async e=>{e.preventDefault();if(busy)return;const original=edit,wasRenew=edit?.renew,op=edit?(wasRenew?'renew-rule':'edit-rule'):'add-rule';const ok=await mutate(op,{id:edit?.id,baseRevision:edit?.revision,expression:query('value').value,caseSensitive:query('case').checked,duration:query('duration').value,hours:query('hours').value});if(ok&&panel===d&&d.open){ruleView='active';resetForm();renderRules();if(!original||wasRenew)query('rules-list').scrollTop=0;notify('');query('value').focus();}});
  const tabs=d.querySelector('.flow-lf-rule-tabs');tabs.addEventListener('click',e=>{const b=e.target.closest('[data-flow-lf-rule-view]');if(b){ruleView=b.dataset.flowLfRuleView;renderRules();query('rules-list').scrollTop=0;}});tabs.addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();ruleView=e.key==='Home'?'active':e.key==='End'?'expired':ruleView==='active'?'expired':'active';renderRules();query('rules-list').scrollTop=0;d.querySelector('[data-flow-lf-rule-view="'+ruleView+'"]').focus();});
  d.addEventListener('keydown',e=>{if(e.key==='Escape')e.stopPropagation();});let outside=false;const out=e=>{const r=d.getBoundingClientRect();return e.target===d&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom);};d.addEventListener('pointerdown',e=>outside=out(e));d.addEventListener('pointerup',e=>{if(outside&&out(e))d.close();outside=false;});
  d.addEventListener('close',()=>{if(panel===d){panel=null;edit=null;}d.remove();owned.delete(d);if(trigger?.isConnected&&!trigger.closest('[data-flow-lf-hidden]'))trigger.focus({preventScroll:true});else launcher?.focus({preventScroll:true});},{once:true});highlights.attach(d,()=>!!state?.keywordEnabled);resetForm();paintPanel();showFlowScrollLockedDialog(d);query('value').focus({preventScroll:true});highlights.focus();
 }
 function paintPanel(){highlights.syncTabs();if(!panel)return;let toggle=query('panel-toggle').firstElementChild;if(!toggle){toggle=button('','switch',async()=>{await mutate('toggle',{enabled:!state.keywordEnabled,baseRevision:state.enabledRevision});toggle.focus({preventScroll:true});});toggle.setAttribute('role','switch');toggle.setAttribute('aria-label','关键词屏蔽开关');toggle.append(el('i'),el('span'));query('panel-toggle').append(toggle);}toggle.setAttribute('aria-checked',String(!!state?.keywordEnabled));toggle.lastChild.textContent=state?.keywordEnabled?'开启':'关闭';formState();renderRules();setBusy();}
 function libraryRows(){if(!library)return;const list=library.querySelector('.flow-lf-library-results'),items=state.blockedPosts;const signature=JSON.stringify([items,state.keywordEnabled,state.titleRules.filter(r=>!lfExpired(r))]);if(list.dataset.signature===signature)return;list.dataset.signature=signature;list.replaceChildren();
  if(!items.length){list.append(el('div','empty-rules','还没有屏蔽帖子'));return;}
  for(const p of items){const row=el('article','library-row'),copy=el('div'),title=el('a','library-title',p.title);title.href='/post-'+p.postId+'-1';title.target='_blank';title.rel='noopener noreferrer';copy.append(title,el('p',null,[p.authorName,p.category,stamp(p.createdAt)+' 屏蔽','#'+p.postId].filter(Boolean).join(' · ')));if(reasons(p.title).length)copy.append(el('small',null,'同时命中关键词规则，取消单帖屏蔽后仍会过滤'));const tools=el('div','row-actions');const remove=button('取消屏蔽','remove',async()=>{const index=items.indexOf(p);if(await togglePost(p)){const remaining=library?.querySelectorAll('.flow-lf-remove');(remaining?.[Math.min(index,remaining.length-1)]||library)?.focus({preventScroll:true});}});remove.setAttribute('aria-label','取消屏蔽 '+p.title);tools.append(remove);row.append(copy,tools);list.append(row);}
 }
 function makeLibrary(){const root=own(el('section','library'));root.setAttribute('aria-label','屏蔽帖子');root.tabIndex=-1;root.append(el('div','library-results'));return root;}
 function hideLibrary(){libraryOpen=false;profileHost?.removeAttribute('data-flow-lf-library-open');profileTab?.setAttribute('aria-pressed','false');if(library&&profileHost)library.hidden=true;}
 function mountProfile(){if(!topLevel||account==='guest'||win.location.pathname.replace(/\/$/,'')!=='/space/'+account)return;const a=doc.querySelector('.selector>a[href="#/collections"]'),host=a?.parentElement;if(!host)return;
  if(profileHost!==host||!profileTab?.isConnected){hideLibrary();profileTab?.remove();library?.remove();profileHost=host;profileTab=own(button('屏蔽帖子','profile-tab',()=>{libraryOpen=true;host.setAttribute('data-flow-lf-library-open','');profileTab.setAttribute('aria-pressed','true');library.hidden=false;libraryRows();}));profileTab.setAttribute('aria-pressed','false');a.after(profileTab);library=makeLibrary();library.hidden=true;(host.querySelector(':scope>.hr')||profileTab).after(library);if(new URL(win.location.href).searchParams.get('flow-view')==='blocked')profileTab.click();}
  if(libraryOpen)libraryRows();
 }
 async function openLibrary(){if(!topLevel)return;if(!ready)await reload();if(!ready||!live())return;if(account!=='guest'){if(win.location.pathname.replace(/\/$/,'')==='/space/'+account){mountProfile();profileTab?.click();}else win.location.assign('/space/'+account+'?flow-view=blocked');return;}
  libraryDialog?.close();const d=own(el('dialog','library-dialog'));libraryDialog=d;d.setAttribute('aria-label','屏蔽帖子');const close=button('×','icon',()=>d.close());close.setAttribute('aria-label','关闭屏蔽帖子');library=makeLibrary();d.append(close,library);doc.body.append(d);libraryRows();d.addEventListener('close',()=>{d.remove();owned.delete(d);libraryDialog=null;library=null;launcher?.focus({preventScroll:true});},{once:true});showFlowScrollLockedDialog(d);close.focus();
 }
 function paint(){if(!ready||!live())return;mount();paintRows();mountDetail();mountProfile();paintPanel();libraryRows();schedule();}
 function reset(){highlights.reset();epoch++;readToken++;reading=false;readAgain=false;readPromise=null;readFailed=false;ready=false;active=false;account=null;state=null;matchers=[];temporary=false;busy=false;win.clearTimeout(expiryTimer);clearRows();panel?.close();libraryDialog?.close();hideLibrary();for(const n of owned)n.remove();owned.clear();nav=launcher=panel=profileTab=profileHost=library=libraryDialog=detailButton=null;edit=null;}
 function sync(on=true){const next=accountOf(doc),nextRoute=win.location.pathname+win.location.search;if(!on||!doc.documentElement.hasAttribute('data-flow-style')||!next){if(active)reset();return;}if(account!==next||route!==nextRoute){reset();active=true;account=next;route=nextRoute;highlights.sync(true);mount();void reload();}else{highlights.sync(true);if(ready)paint();}}
 doc.addEventListener('click',e=>{if(libraryOpen&&e.target.closest('.selector>a'))hideLibrary();},true);
 doc.addEventListener('visibilitychange',()=>{if(!doc.hidden&&live()&&ready){temporary=false;recompile();paint();}});
 win.addEventListener('hashchange',()=>{temporary=false;hideLibrary();if(ready)paintRows();});
 return {sync,reset,open,openLibrary,highlightChanged:highlights.changed,changed(){temporary=false;void reload();},confirm(owner){return live()&&owner===account;},storageKey:LIST_FILTERS_KEY};
}
