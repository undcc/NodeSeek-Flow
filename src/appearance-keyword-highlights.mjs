import {keywordPaletteUI} from './keyword-palette-ui.mjs';
import {KEYWORD_HIGHLIGHTS_KEY,KEYWORD_HIGHLIGHT_TONES,KEYWORD_HIGHLIGHT_LABELS,keywordHighlightRanges,khExpired,khToneValid,khToneHex,khColorInk} from './keyword-highlights-core.mjs';
import {lfListPath} from './list-filters-core.mjs';
const KH_ERRORS={highlights_empty:'请输入关键词',highlights_duration:'有效期请填写 1～8760 的整数小时。',highlights_expired:'原期限已失效，请在已失效列表中重新启用。',highlights_duplicate_expired:'这个关键词已失效，可在已失效列表中重新启用。',highlights_length:'关键词最多 64 个字符。',highlights_text:'关键词不能包含控制字符。',highlights_duplicate:'已经添加过这个关键词。',highlights_capacity:'最多保留 200 个关键词。',highlights_conflict:'关键词已在其他页面修改，请重新编辑。',highlights_sender:'当前登录身份不可用，请刷新后重试。',highlights_data:'高亮数据暂时无法读取，原数据已保留。'};
export function appearanceKeywordHighlights(doc,{api,accountOf,topLevel=true,report=()=>{},changed=()=>{}}){
 const win=doc.defaultView;
 let active=false,account=null,epoch=0,request=0,state=null,ready=false,readFailed=false,busy=false,dialog=null,body=null,tabs=null,blockBody=null,blockingEnabled=()=>false,selectedTab='blocking',editing=null,tone='amber';
 let paintQueued=false,unsupportedShown=false,rulesView='active',expiryTimer,customStyle=null;const registered=new Set();
 const paletteUI=keywordPaletteUI(doc,{request:async m=>{if(!live())throw Error('highlights_sender');const token=epoch,owner=account;const result=await api({...m,account:owner});if(!live(token,owner))throw Error('highlights_sender');return result;},onChange:()=>void reload()});
 const observer=new win.MutationObserver(records=>{
  if(records.some(r=>{const e=r.target.nodeType===1?r.target:r.target.parentElement;return e?.closest('.post-title,.post-list,.topic-carousel-wrapper');}))queuePaint();
 });
 const node=(tag,cls,text)=>{const n=doc.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
 const live=(token=epoch,owner=account)=>active&&token===epoch&&owner===account&&accountOf(doc)===owner&&doc.documentElement.hasAttribute('data-flow-style');
 const query=id=>body?.querySelector('#flow-kh-'+id);
 const message=e=>/Extension context invalidated|扩展连接已更新|Receiving end does not exist|message port closed/i.test(e?.message||'')?'插件连接已更新，请先保留未保存内容，再刷新页面。':KH_ERRORS[e?.message]||'读取或保存失败，请重试。';
 function error(text=''){const n=query('error');if(n){n.textContent=text;n.hidden=!text;query('value').setAttribute('aria-invalid',String(!!text));}else if(text)report(text);}
 function clearTitles(){for(const t of registered)win.CSS?.highlights?.delete(t);registered.clear();customStyle?.remove();customStyle=null;}
 const highlightName=t=>'flow-keyword-'+(t.startsWith('#')?'hex-'+t.slice(1):t);
 function queuePaint(){if(paintQueued)return;paintQueued=true;win.queueMicrotask(()=>{paintQueued=false;if(live())paint();});}
 function paint(){
  if(!topLevel||!live()||!ready||!state.enabled||!lfListPath(win.location.href)){clearTitles();return;}
  if(!win.CSS?.highlights||!win.Highlight){clearTitles();if(!unsupportedShown){unsupportedShown=true;report('当前浏览器不支持标题高亮，请更新 Chrome。');}return;}
  const links=[...doc.querySelectorAll('#nsk-body-left .post-list-item .post-title a[href]')].filter(a=>!a.closest('.flow-hot-ranking,.flow-recent-card,.search-overlay,.selector'));
  // Keep highlight ranges on the original text nodes.
  const liveRules=state.rules.filter(r=>!khExpired(r)),buckets=new Map(liveRules.map(r=>[r.tone,[]]));
  for(const a of links){
   const walker=doc.createTreeWalker(a,win.NodeFilter.SHOW_TEXT,{acceptNode:n=>{const excluded=n.parentElement?.closest('[data-flow-owned],.nsk-badge,svg,script,style');return excluded&&a.contains(excluded)?win.NodeFilter.FILTER_REJECT:win.NodeFilter.FILTER_ACCEPT;}});
   let n,text='';const pieces=[];
   while((n=walker.nextNode())){pieces.push({node:n,start:text.length,end:text.length+n.data.length});text+=n.data;}
   for(const hit of keywordHighlightRanges(text,liveRules)){
    for(const piece of pieces){const start=Math.max(piece.start,hit.start),end=Math.min(piece.end,hit.end);if(start>=end)continue;const range=doc.createRange();range.setStart(piece.node,start-piece.start);range.setEnd(piece.node,end-piece.start);buckets.get(hit.tone)?.push(range);}
   }
  }
  clearTitles();const custom=[...buckets.keys()].filter(t=>t.startsWith('#'));if(custom.length){customStyle=node('style');customStyle.dataset.flowOwned='';customStyle.textContent=custom.map(t=>`::highlight(${highlightName(t)}){background-color:${t};color:${khColorInk(t)}}`).join('');doc.head.append(customStyle);}
  for(const [t,ranges]of buckets)if(ranges.length){const name=highlightName(t);registered.add(name);win.CSS.highlights.set(name,new win.Highlight(...ranges));}
 }
 function observe(){observer.disconnect();const host=doc.querySelector('#nsk-body-left');if(host&&topLevel&&lfListPath(win.location.href))observer.observe(host,{childList:true,subtree:true,characterData:true});}
 async function reload(){
  if(!live())return;readFailed=false;const token=epoch,owner=account,job=++request;
  try{const next=await api({type:'keyword-highlights:get',account:owner});if(!live(token,owner)||job!==request||state&&next.revision<state.revision)return;state=next;ready=true;error();render();paint();scheduleExpiry();paletteUI.refresh();changed();}
  catch(e){if(live(token,owner)&&job===request){ready=false;readFailed=true;clearTitles();render();error(message(e));changed();}}
 }
 function setBusy(){body?.querySelectorAll('input,button,select').forEach(n=>n.disabled=busy||!ready);}
 async function mutate(op,data={}){
  if(!ready||busy||!live())return false;busy=true;const token=epoch,owner=account;error();setBusy();
  try{const next=await api({type:'keyword-highlights:'+op,account:owner,...data});if(!live(token,owner))return false;if(!state||next.revision>=state.revision)state=next;render();paint();scheduleExpiry();changed();return true;}
  catch(e){if(live(token,owner)){error(message(e));if(e.message==='highlights_conflict')void reload();}return false;}
  finally{if(live(token,owner)){busy=false;setBusy();}}
 }
 function paintTone(element,value){element.dataset.tone=value;if(value.startsWith('#')){element.style.setProperty('--flow-kh-fill',value);element.style.setProperty('--flow-kh-dot',value);element.style.setProperty('--flow-kh-ink',khColorInk(value));}else if(khToneValid(value)){for(const [prop,suffix]of [['fill','bg'],['dot','dot'],['ink','ink']])element.style.setProperty('--flow-kh-'+prop,`var(--flow-kh-${value}-${suffix})`);}else{element.style.removeProperty('--flow-kh-fill');}}
 function renderPalette(){if(!body)return;const palette=body.querySelector('.flow-kh-palette');palette.replaceChildren();const colors=state?.palette?.colors||KEYWORD_HIGHLIGHT_TONES;for(const value of colors){const b=node('button','flow-kh-swatch');b.type='button';b.dataset.flowKhTone=value;b.setAttribute('role','radio');b.setAttribute('aria-label',khToneHex(value));paintTone(b,value);palette.append(b);}if(!colors.length)palette.append(node('span','flow-kh-palette-empty','还没有颜色'));if(!editing&&!colors.includes(tone))tone=colors[0]||'';selectTone(tone);}
 function selectTone(value,focus=false){
  tone=khToneValid(value)?value:'';
  const choices=[...(body?.querySelectorAll('[data-flow-kh-tone]')||[])],present=choices.some(b=>b.dataset.flowKhTone===tone);
  choices.forEach((b,i)=>{const yes=b.dataset.flowKhTone===tone;b.setAttribute('aria-checked',String(yes));b.tabIndex=yes||!present&&i===0?0:-1;if(yes&&focus)b.focus();});
  if(body){paintTone(query('color-trigger').querySelector('.flow-kh-color-preview'),tone);query('color-trigger').dataset.empty=String(!tone);query('color-trigger').setAttribute('aria-label',tone?'选择高亮颜色，当前'+khToneHex(tone):'选择高亮颜色');}
 }
 function closeColors(focus=false){if(!body)return;query('color-popover').hidden=true;query('color-trigger').setAttribute('aria-expanded','false');if(focus)query('color-trigger').focus();}
 function openColors(){query('color-popover').hidden=false;query('color-trigger').setAttribute('aria-expanded','true');}
 function formState(){if(!body)return;query('save').textContent=editing?.renew?'重新启用':editing?'保存修改':state?.enabled?'添加':'添加并开启';query('cancel').hidden=!editing;query('value').placeholder='输入关键词';query('hours-wrap').hidden=query('duration').value!=='custom';}
 function resetForm(value=state?.palette?.colors?.[0]||''){if(!body)return;editing=null;closeColors();query('form').reset();query('duration').querySelector('[value=keep]')?.remove();selectTone(value);error();formState();}
 function scheduleExpiry(){win.clearTimeout(expiryTimer);const dates=(state?.rules||[]).map(r=>r.expiresAt).filter(n=>n!=null&&n>Date.now());if(dates.length)expiryTimer=win.setTimeout(()=>{if(live()){render();paint();scheduleExpiry();}},Math.min(2147483647,Math.max(10,Math.min(...dates)-Date.now())));}
 const stamp=ms=>new Date(ms).toLocaleString('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false});
 function syncTabs(){
  if(!tabs)return;for(const [name,enabled]of [['blocking',blockingEnabled()],['highlight',!!state?.enabled]]){const s=tabs.querySelector('[data-flow-kh-tab='+name+'] .flow-kh-tab-status');s.textContent=enabled?'已开启':'未开启';s.dataset.enabled=String(enabled);}
 }
 function selectTab(name,focus=false){
  if(!body)return;closeColors();selectedTab=name;body.hidden=name!=='highlight';blockBody.hidden=name!=='blocking';
  tabs.querySelectorAll('[role=tab]').forEach(b=>{const yes=b.dataset.flowKhTab===name;b.setAttribute('aria-selected',String(yes));b.tabIndex=yes?0:-1;if(yes&&focus)b.focus({preventScroll:true});});
 }
 const rowIcon=kind=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">${kind==='renew'?'<path d="M4 5v5h5M4.5 10a8 8 0 1 1 1 8"/>':kind==='edit'?'<path d="m15 5 4 4M4 20l4-1L20 7a2.8 2.8 0 0 0-4-4L4 15l-1 6Z"/>':'<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 10v7m4-7v7"/>'}</svg>`;
 function render(){
  syncTabs();if(!body)return;
  const toggle=query('toggle');toggle.setAttribute('aria-checked',String(!!state?.enabled));toggle.lastChild.textContent=state?.enabled?'开启':'关闭';
  const list=query('rules'),scroll=body.scrollTop,focused=doc.activeElement?.dataset.flowKhId,action=doc.activeElement?.dataset.flowKhAction;
  list.replaceChildren();const past=rulesView==='expired',rules=(state?.rules||[]).filter(r=>khExpired(r)===past);if(past)rules.sort((a,b)=>b.expiresAt-a.expiresAt);
  body.querySelectorAll('[data-flow-kh-rule-view]').forEach(b=>{const yes=b.dataset.flowKhRuleView===rulesView;b.setAttribute('aria-selected',String(yes));b.tabIndex=yes?0:-1;});list.setAttribute('aria-labelledby','flow-kh-rules-'+rulesView);
  for(const rule of rules){
   const row=node('div','flow-kh-rule'+(past?' flow-kh-rule-expired':'')),copy=node('div','flow-kh-rule-copy'),word=node('mark','flow-kh-mark',rule.value);paintTone(word,rule.tone);copy.append(word);copy.append(node('p','flow-kh-rule-meta',[rule.caseSensitive?'区分大小写':'',rule.expiresAt==null?'长期':stamp(rule.expiresAt)+(past?' 失效':' 到期')].filter(Boolean).join(' · ')));
   const actions=node('div','flow-kh-actions');
   for(const action of ['edit','delete']){const b=node('button','flow-kh-action flow-kh-'+action);b.type='button';b.dataset.flowKhAction=action;b.dataset.flowKhId=rule.id;b.setAttribute('aria-label',(action==='edit'?(past?'重新启用':'编辑'):'删除')+'关键词 '+rule.value);b.dataset.flowTip=action==='edit'?(past?'重新启用':'编辑'):'删除';b.innerHTML=rowIcon(action==='edit'&&past?'renew':action);actions.append(b);}
   row.append(copy,actions);list.append(row);
  }
  if(!ready)list.append(node('p','flow-kh-empty','正在读取关键词…'));else if(!rules.length)list.append(keywordEmptyState(doc,past));
  body.scrollTop=scroll;renderPalette();formState();setBusy();
  if(focused)list.querySelector(`[data-flow-kh-id="${focused}"][data-flow-kh-action="${action}"]`)?.focus({preventScroll:true});
 }
 function attach(d,getBlockingEnabled){
  dialog=d;blockingEnabled=getBlockingEnabled;d.classList.add('flow-kh-dialog');d.querySelector('#flow-lf-title').textContent='关键词';d.querySelector('[data-flow-lf-close]').setAttribute('aria-label','关闭关键词');
  tabs=node('div','flow-kh-tabs');tabs.setAttribute('role','tablist');tabs.setAttribute('aria-label','关键词功能');
  tabs.innerHTML='<button type="button" id="flow-kh-tab-blocking" role="tab" aria-controls="flow-kh-blocking-panel" data-flow-kh-tab="blocking"><span>关键词屏蔽</span><span class="flow-kh-tab-status"></span></button><button type="button" id="flow-kh-tab-highlight" role="tab" aria-controls="flow-kh-highlight-panel" data-flow-kh-tab="highlight"><span>关键词高亮</span><span class="flow-kh-tab-status"></span></button>';
  d.querySelector('.flow-lf-panel-head').after(tabs);
  blockBody=d.querySelector('.flow-lf-panel-scroll');blockBody.id='flow-kh-blocking-panel';blockBody.setAttribute('role','tabpanel');blockBody.setAttribute('aria-labelledby','flow-kh-tab-blocking');
  const blockControl=node('div','flow-kh-mode-control');blockControl.append(node('span',null,'启用屏蔽'),d.querySelector('#flow-lf-panel-toggle'));blockBody.prepend(blockControl);
  body=node('section','flow-kh-body');body.id='flow-kh-highlight-panel';body.setAttribute('role','tabpanel');body.setAttribute('aria-labelledby','flow-kh-tab-highlight');
  body.innerHTML=`
    <div class="flow-kh-mode-control"><span>启用高亮</span><button type="button" class="flow-lf-switch flow-kh-toggle" id="flow-kh-toggle" role="switch" aria-label="关键词高亮开关"><i aria-hidden="true"></i><span></span></button></div>
    <form id="flow-kh-form" novalidate>
      <label for="flow-kh-value" class="flow-kh-sr" id="flow-kh-input-label">输入关键词</label>
      <div class="flow-kh-input-row"><input id="flow-kh-value" type="text" maxlength="64" autocomplete="off" placeholder="输入关键词" aria-describedby="flow-kh-error">
        <button type="button" id="flow-kh-color-trigger" class="flow-kh-color-trigger" aria-label="选择高亮颜色" aria-expanded="false" aria-controls="flow-kh-color-popover"><span class="flow-kh-color-preview" aria-hidden="true"></span><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="m4 6 4 4 4-4"/></svg></button>
        <div id="flow-kh-color-popover" class="flow-kh-color-popover" role="group" aria-labelledby="flow-kh-color-label" hidden><span id="flow-kh-color-label">高亮颜色</span>
      <div class="flow-kh-color-options"><div class="flow-kh-palette" role="radiogroup" aria-label="高亮颜色"></div></div>
        <button type="button" class="flow-kh-color-manage" data-flow-kh-colors>管理颜色</button></div>
      </div>
      <p id="flow-kh-error" class="flow-kh-error" role="alert" hidden></p>
      <div class="flow-lf-form-toolbar"><div class="flow-lf-options">
        <div class="flow-lf-expiry"><label for="flow-kh-duration">有效期</label><span class="flow-lf-duration-field"><select id="flow-kh-duration"><option value="forever">长期</option><option value="12">12小时</option><option value="custom">自定义</option></select></span><label id="flow-kh-hours-wrap" hidden><input id="flow-kh-hours" type="number" inputmode="numeric" min="1" max="8760" step="1" value="2" aria-label="自定义有效小时数">小时</label></div>
        <label class="flow-lf-case"><input type="checkbox" id="flow-kh-case">区分大小写</label></div>
      <div class="flow-lf-submit-row"><button type="button" class="flow-lf-text" id="flow-kh-cancel" hidden>取消</button><button class="flow-lf-primary" type="submit" id="flow-kh-save">添加</button></div></div>
    </form>
    <section class="flow-kh-saved flow-lf-rules" aria-label="高亮关键词规则"><div class="flow-lf-rules-head"><div class="flow-lf-rule-tabs" role="tablist" aria-label="高亮关键词规则状态"><button type="button" id="flow-kh-rules-active" role="tab" aria-controls="flow-kh-rules" aria-selected="true" data-flow-kh-rule-view="active">已添加</button><button type="button" id="flow-kh-rules-expired" role="tab" aria-controls="flow-kh-rules" aria-selected="false" tabindex="-1" data-flow-kh-rule-view="expired">已失效</button></div></div><div id="flow-kh-rules" tabindex="0" role="tabpanel" aria-labelledby="flow-kh-rules-active"></div></section>
    <p class="flow-kh-sr" id="flow-kh-status" role="status" aria-live="polite"></p>`;
  d.append(body);
  tabs.addEventListener('click',e=>{const b=e.target.closest('[data-flow-kh-tab]');if(b)selectTab(b.dataset.flowKhTab,true);});
  tabs.addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();selectTab(e.key==='Home'?'blocking':e.key==='End'?'highlight':selectedTab==='blocking'?'highlight':'blocking',true);});
  query('toggle').addEventListener('click',()=>void mutate('toggle',{enabled:!state.enabled,baseRevision:state.enabledRevision}));
  query('form').addEventListener('submit',async e=>{e.preventDefault();if(busy)return;if(!query('value').value.trim()){error('请输入关键词');query('value').focus();return;}if(!tone){error('请先在颜色设置中添加一种颜色。');openColors();body.querySelector('[data-flow-kh-colors]').focus();return;}
   const currentBody=body,wasEditing=!!editing,selectedTone=tone;const ok=await mutate(editing?(editing.renew?'renew':'edit'):'add',{id:editing?.id,baseRevision:editing?.revision,value:query('value').value,tone,caseSensitive:query('case').checked,duration:query('duration').value,hours:query('hours').value});if(ok&&body===currentBody&&dialog?.open){rulesView='active';resetForm(selectedTone);render();query('status').textContent=wasEditing?'已保存修改':'已添加关键词';query('value').focus();}});
  body.addEventListener('input',()=>error());query('duration').addEventListener('change',()=>{error();formState();});query('cancel').addEventListener('click',()=>{resetForm();query('value').focus();});
  query('color-trigger').addEventListener('click',()=>{if(query('color-popover').hidden)openColors();else closeColors();});
  d.addEventListener('click',e=>{if(body&&!e.target.closest('.flow-kh-input-row'))closeColors();});d.addEventListener('cancel',e=>{if(body&&!query('color-popover').hidden){e.preventDefault();closeColors(true);}});
  body.querySelector('[data-flow-kh-colors]').addEventListener('click',()=>{closeColors();void paletteUI.open();});
  const palette=body.querySelector('.flow-kh-palette');palette.addEventListener('click',e=>{const b=e.target.closest('[data-flow-kh-tone]');if(b){selectTone(b.dataset.flowKhTone);closeColors(true);}});
  palette.addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(e.key))return;e.preventDefault();const colors=state?.palette?.colors||KEYWORD_HIGHLIGHT_TONES;if(!colors.length)return;const i=colors.indexOf(tone),next=e.key==='Home'?0:e.key==='End'?colors.length-1:(i+(['ArrowLeft','ArrowUp'].includes(e.key)?colors.length-1:1))%colors.length;selectTone(colors[next],true);});
  const rulesTabs=body.querySelector('.flow-lf-rule-tabs');const selectRules=(value,focus=false)=>{rulesView=value;render();if(focus)query('rules-'+value).focus({preventScroll:true});};rulesTabs.addEventListener('click',e=>{const b=e.target.closest('[data-flow-kh-rule-view]');if(b)selectRules(b.dataset.flowKhRuleView);});rulesTabs.addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();selectRules(e.key==='Home'?'active':e.key==='End'?'expired':rulesView==='active'?'expired':'active',true);});
  body.addEventListener('click',async e=>{
   const b=e.target.closest('[data-flow-kh-action]');if(!b||busy||!ready)return;const rule=state.rules.find(r=>r.id===b.dataset.flowKhId);if(!rule)return;
   if(b.dataset.flowKhAction==='delete'){const currentBody=body,index=state.rules.indexOf(rule);if(await mutate('delete',{id:rule.id,baseRevision:rule.revision})&&body===currentBody&&dialog?.open){if(editing?.id===rule.id)resetForm();const buttons=body.querySelectorAll('[data-flow-kh-action=delete]');(buttons[Math.min(index,buttons.length-1)]||query('value')).focus();query('status').textContent='已删除关键词';}return;}
   resetForm(rule.tone);editing={id:rule.id,revision:rule.revision,renew:khExpired(rule)};if(!editing.renew){query('duration').insertAdjacentHTML('afterbegin','<option value="keep">原期限</option>');query('duration').value='keep';}query('value').value=rule.value;query('case').checked=rule.caseSensitive;selectTone(rule.tone);error();formState();query('value').focus();query('value').select();
  });
  d.addEventListener('close',()=>{if(dialog===d){dialog=body=tabs=blockBody=null;editing=null;}},{once:true});
  rulesView='active';resetForm(state?.palette?.colors?.[0]??'amber');render();selectTab(selectedTab);
 }
 function reset(){active=false;account=null;epoch++;request++;ready=false;readFailed=false;busy=false;state=null;editing=null;rulesView='active';selectedTab='blocking';win.clearTimeout(expiryTimer);paletteUI.dispose();observer.disconnect();clearTitles();dialog?.close();dialog=body=tabs=blockBody=null;unsupportedShown=false;}
 function sync(on=true){const owner=accountOf(doc);if(!on||!owner||!doc.documentElement.hasAttribute('data-flow-style')){if(active)reset();return;}if(!active||account!==owner){reset();active=true;account=owner;observe();void reload();}else{observe();paint();}}
 return {sync,reset,attach,paint,syncTabs,changed:reload,enabled:()=>ready&&!!state?.enabled,status:()=>ready?(state.enabled?'已开启':'未开启'):readFailed?'读取失败':'正在读取',retry(){if(readFailed)void reload();},storageKey:KEYWORD_HIGHLIGHTS_KEY,focus(){if(selectedTab==='highlight')query('value')?.focus({preventScroll:true});}};
}

export function keywordEmptyState(doc,expired=false){const empty=doc.createElement('div');empty.className='flow-lf-empty-rules';empty.innerHTML='<span class="flow-keyword-empty-icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="3" width="14" height="18" rx="3"/><path d="M9 8h6M9 12h6M9 16h3"/></svg></span>';const text=doc.createElement('p');text.textContent=expired?'暂无已失效的关键词':'还没有关键词';empty.append(text);return empty;}

export function keywordEntryState(doc,button,blocked,highlighted,status=''){
 const state=blocked?(highlighted?'both':'blocking'):(highlighted?'highlight':'off');
 if(button.dataset.keywordState!==state){
  const svg=doc.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');svg.classList.add('flow-ke-icon');
  svg.innerHTML=state==='both'?'<path class="flow-ke-filter" d="M2 3h14l-5 6v6l-4 2V9Z"/><path class="flow-ke-pen" d="m18 10 4 4-7 7h-4v-4ZM16 12l4 4"/>':state==='highlight'?'<path class="flow-ke-pen" d="m15.5 3 5.5 5.5-10.5 10.5H5v-5.5ZM12.5 6l5.5 5.5M4 22h10"/>':'<path class="flow-ke-filter" d="M4 5h16l-6 7v6l-4 2v-8Z"/>';
  button.querySelector('svg')?.replaceWith(svg);button.dataset.keywordState=state;
 }
 const tip=status||(blocked?(highlighted?'已开启关键词屏蔽、高亮':'已开启关键词屏蔽'):(highlighted?'已开启关键词高亮':''));
 button.removeAttribute('title');button.removeAttribute('data-flow-tip-max-width');if(tip)button.dataset.flowTip=tip;else button.removeAttribute('data-flow-tip');
}
