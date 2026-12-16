// All library operations stay in the isolated world; only selected text crosses to CM5.
export function appearanceQuickPhrases(doc,{EditorObserver=doc.defaultView.MutationObserver,api,account,visible=n=>!!n?.getClientRects().length&&!n.closest('[hidden]'),uuid=()=>crypto.randomUUID()}){
 const w=doc.defaultView,mounts=new Map();
 let enabled=false,observer=null,frame=0,context='',target=null,popup=null,trigger=null,range=null;
 let state={revision:0,entries:[]},loaded=false,mode='list',editing=null,focusId=null,listScroll=0,busy=false,epoch=0,readVersion=0,keyboard=false,readError='';
 const errors={backup_generation_stale:'数据已恢复，请先保留输入内容，再刷新页面后编辑。','数据已恢复，请刷新当前页面后再编辑':'数据已恢复，请先保留输入内容，再刷新页面后编辑。','无法读取备份状态，请刷新页面':'无法读取备份状态，请先保留输入内容，再刷新页面。',phrases_duplicate:'这条常用语已存在。',phrases_conflict:'这条常用语已在其他页面修改或删除。输入已保留，请取消后重新编辑。',phrases_capacity:'常用语空间已满，请删除不再需要的内容后重试。',phrases_text:'请输入 1～10000 字的常用语。',phrases_data:'常用语数据暂不可用，原数据已保留。'};
 const el=(tag,cls,text)=>{const n=doc.createElement(tag);n.className=cls;if(text!==undefined)n.textContent=text;return n;};
 const glyphs={add:'<path d="M12 5v14M5 12h14"/>',edit:'<path d="m15 5 4 4M4 20l4-1L20 7a2.8 2.8 0 0 0-4-4L4 15l-1 6Z"/>',delete:'<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 10v7m4-7v7"/>'};
 function button(action,label,cls='flow-qp-icon'){
  const b=el('button',cls);b.type='button';b.dataset.flowQp=action;b.setAttribute('aria-label',label);
  if(glyphs[action]){b.dataset.flowTip={add:'添加',edit:'编辑',delete:'删除'}[action];b.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24">'+glyphs[action]+'</svg>';}else b.textContent=label;
  return b;
 }
 const contextNow=()=>w.location.href+'|'+account();
 const signedIn=()=>/^[1-9]\d*$/.test(account()||'');
 const popupHost=()=>target?.input.closest('dialog[open]')||doc.fullscreenElement||target?.input.closest('.fullscreen-editor,.md-editor-fullscreen,.CodeMirror-fullscreen')||doc.body;
 const cmd=(input,op,id,text)=>!input.dispatchEvent(new w.CustomEvent('flow-phrase-range',{bubbles:true,cancelable:true,detail:JSON.stringify({op,id,text})}));
 function current(a){return enabled&&context===contextNow()&&mounts.get(a?.root)===a&&a.input.isConnected&&visible(a.input)&&!a.input.disabled&&!a.input.readOnly&&!a.root.closest('.flow-conversation-pending,.flow-system-notifications')&&a.root.dataset.flowComposeView!=='preview';}
 function remember(a){
  if(!current(a))return null;
  const input=a.input,id=uuid();
  if(input.matches('.CodeMirror'))return cmd(input,'remember',id)?{id}:null;
  return {id,value:input.value,start:input.selectionStart,end:input.selectionEnd,revision:a.revision};
 }
 function rememberList(){const list=popup?.querySelector('.flow-qp-list');if(list){listScroll=list.scrollTop;focusId=doc.activeElement.closest?.('[data-phrase-id]')?.dataset.phraseId||focusId;}}
 function close(focus=false){
  if(!popup?.open)return;rememberList();popup.close();trigger?.setAttribute('aria-expanded','false');
  if(focus)trigger?.focus({preventScroll:true});
 }
 function reset(){
  close();if(target&&range)cmd(target.input,'forget',range.id);
  epoch++;readVersion++;target=null;trigger=null;range=null;mode='list';editing=null;focusId=null;listScroll=0;busy=false;popup?.remove();popup=null;
 }
 function position(){
  if(!popup?.open||!trigger?.isConnected)return;
  const a=trigger.getBoundingClientRect(),v=w.visualViewport,left=v?.offsetLeft||0,top=v?.offsetTop||0,width=v?.width||w.innerWidth,height=v?.height||w.innerHeight;
  popup.style.width=Math.max(0,Math.min(360,width-24))+'px';popup.style.maxHeight=Math.max(0,height-24)+'px';
  const box=popup.getBoundingClientRect(),below=a.bottom+8,y=below+box.height<=top+height-12?below:a.top-box.height-8;
  popup.style.left=Math.max(left+12,Math.min(a.right-box.width,left+width-box.width-12))+'px';popup.style.top=Math.max(top+12,Math.min(y,top+height-box.height-12))+'px';
 }
 function focusContent(){
  if(!popup?.open)return;
  const field=popup.querySelector('textarea');if(field){field.focus({preventScroll:true});return;}
  const list=popup.querySelector('.flow-qp-list'),items=[...popup.querySelectorAll('.flow-qp-insert')],item=items.find(n=>n.dataset.phraseId===focusId)||items[0];
  if(list)list.scrollTop=listScroll;(keyboard?(item||popup.querySelector('button')):popup.querySelector('h3'))?.focus({preventScroll:true});
  if(item){const row=item.parentElement.getBoundingClientRect(),box=list.getBoundingClientRect();if(row.top<box.top)list.scrollTop+=row.top-box.top;else if(row.bottom>box.bottom)list.scrollTop+=row.bottom-box.bottom;listScroll=list.scrollTop;}
 }
 function showError(message){
  if(!popup)return;let error=popup.querySelector('.flow-qp-error');
  if(!error){error=el('p','flow-qp-error');error.setAttribute('role','alert');popup.append(error);}
  error.id='flow-qp-error';error.hidden=false;error.textContent=message;popup.querySelector('textarea')?.setAttribute('aria-describedby',error.id);position();
 }
 const connectionError=e=>/Extension context invalidated|扩展连接已更新/i.test(e?.message||'')?'插件已更新，请先保留未保存的内容，再刷新页面。':/Receiving end does not exist|Could not establish connection|message port closed|message channel closed/i.test(e?.message||'')?'扩展连接已断开，请先保留未保存的内容，再刷新页面。':'';
 const explain=e=>connectionError(e)||errors[e.code||e.message]||'未能保存，请重试。输入的内容仍在这里。';
 function canSave(){const value=popup?.querySelector('textarea')?.value;return loaded&&!busy&&!!value?.trim()&&value.length<=10000&&(!editing||value!==editing.text);}
 function saveState(){const save=popup?.querySelector('.flow-qp-primary');if(save)save.disabled=!canSave();}
 async function read(){
  const token=++readVersion,at=epoch;
  try{const next=await api({type:'quick-phrases:get',account:account()});if(token!==readVersion||at!==epoch||!enabled)return;state=next;loaded=true;
   if(readError){const error=popup?.querySelector('.flow-qp-error');if(error?.textContent===readError){error.hidden=true;error.textContent='';popup.querySelector('textarea')?.removeAttribute('aria-describedby');}readError='';}
   if(mode==='list'&&popup?.open){rememberList();const focused=popup.contains(doc.activeElement);render(focused);}else saveState();
  }catch(e){if(token===readVersion&&at===epoch){loaded=false;readError=connectionError(e)||errors[e.code||e.message]||'常用语暂不可用，请关闭后重试。';if(mode==='list'){popup?.querySelector('.flow-qp-empty')?.remove();popup?.querySelectorAll('button').forEach(b=>b.disabled=true);}showError(readError);saveState();}}
 }
 async function mutate(op,extra){
  if(busy||!current(target)||!loaded)return false;const at=epoch;busy=true;saveState();
  try{const next=await api({type:'quick-phrases:'+op,...extra,account:account()});if(at!==epoch||!current(target))return false;
   readVersion++;state=next;loaded=true;return true;
  }catch(e){if(at===epoch){const connection=connectionError(e);if(connection){loaded=false;readError=connection;}showError(explain(e));if(e.message==='phrases_conflict')void read();}return false;}
  finally{if(at===epoch){busy=false;saveState();}}
 }
 function render(focus=true){
  if(!popup)return;popup.replaceChildren();
  const header=el('header','flow-qp-header'),title=el('h3','',mode==='form'?(editing?'编辑常用语':'添加常用语'):'常用语');title.id='flow-qp-title';title.tabIndex=-1;header.append(title);popup.append(header);
  if(mode==='form'){
   const form=el('form','flow-qp-form'),input=el('textarea',''),error=el('p','flow-qp-error'),footer=el('footer',''),save=button('save','保存','flow-qp-primary');
   input.rows=3;input.maxLength=10000;input.placeholder='输入常用语';input.setAttribute('aria-label','常用语内容');input.value=editing?.text||'';
   error.hidden=true;error.setAttribute('role','alert');save.type='submit';footer.append(button('cancel','取消',''),save);form.append(input,error,footer);popup.append(form);
   input.addEventListener('input',()=>{if(readError)showError(readError);else{error.hidden=true;error.textContent='';input.removeAttribute('aria-describedby');}saveState();position();});
   form.addEventListener('submit',async event=>{
    event.preventDefault();if(!canSave())return;const text=input.value,old=editing;
    if(state.entries.some(e=>e.id!==old?.id&&e.text===text)){showError(errors.phrases_duplicate);return;}
    if(!await mutate(old?'edit':'add',{text,...(old?{id:old.id,baseRevision:old.revision}:{})}))return;
    focusId=old?.id||state.entries[0]?.id;if(!old)listScroll=0;mode='list';editing=null;render();
   });saveState();
  }else{
   const add=button('add','添加常用语');add.disabled=!loaded;header.append(add);
   if(!loaded)popup.append(el('p','flow-qp-empty','正在读取…'));
   else if(!state.entries.length)popup.append(el('p','flow-qp-empty','暂无常用语'));
   else{
    const list=el('ul','flow-qp-list');
    state.entries.forEach((entry,i)=>{const row=el('li',''),insert=button('insert','','flow-qp-insert'),actions=el('div','flow-qp-row-actions');
     insert.removeAttribute('aria-label');insert.append(el('span','',entry.text));
     for(const b of [insert,button('edit','编辑第 '+(i+1)+' 条常用语'),button('delete','删除第 '+(i+1)+' 条常用语')]){b.dataset.phraseId=entry.id;if(b!==insert)actions.append(b);}
     row.append(insert,actions);list.append(row);
    });popup.append(list);
   }
  }position();if(focus)focusContent();
 }
 function insert(entry){
  if(!current(target)||!range){showError('编辑器已变化，请关闭后重新打开常用语。');return;}
  const n=target.input;let ok=false;
  if(n.matches('.CodeMirror'))ok=cmd(n,'insert',range.id,entry.text);
  else if(n.value===range.value&&target.revision===range.revision){
   n.focus({preventScroll:true});n.setSelectionRange(range.start,range.end);
   // Chromium native transaction preserves textarea undo and emits native input for Vue.
   ok=doc.execCommand('insertText',false,entry.text);
  }
  if(ok){close();range=null;}else showError('编辑器已变化，请关闭后重新打开常用语。');
 }
 async function act(event){
  const b=event.target.closest('[data-flow-qp]');if(!b||busy||!current(target))return;
  const action=b.dataset.flowQp,id=b.dataset.phraseId,entry=state.entries.find(e=>e.id===id);rememberList();
  if(action==='insert'&&entry)return insert(entry);
  if(action==='edit'&&entry){editing={...entry};mode='form';focusId=id;render();}
  if(action==='add'&&loaded){editing=null;mode='form';render();}
  if(action==='cancel'){editing=null;mode='list';render();}
  if(action==='delete'&&entry){const index=state.entries.indexOf(entry);if(await mutate('delete',{id,baseRevision:entry.revision})){focusId=state.entries[Math.min(index,state.entries.length-1)]?.id;render();}}
 }
 function open(a,fromKeyboard=false){
  keyboard=fromKeyboard;
  if(!current(a))return;
  if(target!==a){reset();target=a;trigger=a.button;}
  range=remember(a);
  if(!popup){popup=el('dialog','flow-qp-popover');popup.id='flow-quick-phrases';popup.dataset.flowOwned='';popup.setAttribute('aria-labelledby','flow-qp-title');popup.addEventListener('click',event=>{event.stopPropagation();void act(event);});}
  // An existing modal/fullscreen owns its layer; never place a popup behind that ancestor.
  const host=popupHost();if(popup.parentNode!==host)host.append(popup);
  if(mode!=='form'||!popup.querySelector('form'))render(false);
  popup.show();trigger.setAttribute('aria-expanded','true');position();focusContent();void read();
 }
 function mount(root,input,bar){
  const b=button('open','','flow-qp-trigger');b.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M5 4h14a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H9l-5 3v-3H3V6a2 2 0 0 1 2-2Z"/><path d="M7 9h10M7 13h7"/></svg><span>常用语</span><svg class="flow-qp-chevron" aria-hidden="true" viewBox="0 0 24 24"><path d="m7 10 5 5 5-5"/></svg>';
  b.setAttribute('aria-label','常用语');if(root.matches('.message-input'))b.dataset.flowTip='常用语';b.setAttribute('aria-haspopup','dialog');b.setAttribute('aria-expanded','false');b.setAttribute('aria-controls','flow-quick-phrases');b.dataset.flowOwned='';bar.append(b);
  const a={root,input,bar,button:b,revision:0,onInput:()=>a.revision++};mounts.set(root,a);input.addEventListener('input',a.onInput);
  // NS's toolbar delegates clicks to refocus CM. Owned controls must not trigger that handler.
  b.addEventListener('mousedown',event=>{event.preventDefault();event.stopPropagation();});b.addEventListener('click',event=>{event.preventDefault();event.stopPropagation();if(target===a&&popup?.open)close(true);else open(a,event.detail===0);});
 }
 function unmount(a){if(target===a)reset();a.button.remove();a.input.removeEventListener('input',a.onInput);mounts.delete(a.root);}
 function reconcile(){
  if(frame){w.cancelAnimationFrame(frame);frame=0;}
  if(!enabled||w.document!==doc)return;const next=contextNow();if(context!==next){reset();context=next;}
  const found=new Map(),path=w.location.pathname;
  if(signedIn()&&/^\/(?:new-discussion|post-\d+-\d+)\/?$/.test(path)){
   for(const root of doc.querySelectorAll('#editor .md-editor')){
    const inputs=[...root.querySelectorAll('.CodeMirror')].filter(visible),bars=root.querySelectorAll('.mde-toolbar');
    if(inputs.length===1&&bars.length===1&&visible(root))found.set(root,{input:inputs[0],bar:bars[0]});
   }
  }
  if(signedIn()&&/^\/notification\/?$/.test(path)&&/^#\/message\?/.test(w.location.hash)&&new URLSearchParams(w.location.hash.split('?')[1]).get('mode')==='talk'){
   for(const root of doc.querySelectorAll('#nsk-frame .nsk-notification .message-input')){
    if(root.closest('.flow-conversation-pending,.flow-system-notifications')||root.dataset.flowComposeView==='preview')continue;
    const inputs=[...root.querySelectorAll(':scope>textarea.input-area,:scope>div.input-area .CodeMirror')].filter(visible);
    const bar=inputs[0]?.matches('.CodeMirror')
     ?root.querySelector(':scope>div.input-area .mde-toolbar')||root.querySelector('.flow-compose-expressions')
     :root.querySelector('.flow-compose-expressions');
    if(inputs.length===1&&bar&&visible(root))found.set(root,{input:inputs[0],bar});
   }
  }
  for(const [root,a]of mounts){const next=found.get(root);if(!next||next.input!==a.input||next.bar!==a.bar||!a.button.isConnected)unmount(a);}
  for(const [root,{input,bar}]of found)if(!mounts.has(root))mount(root,input,bar);
  if(popup?.open&&target){if(!current(target))reset();else{const host=popupHost();if(popup.parentNode!==host){close();host.append(popup);}position();}}
 }
 function schedule(){if(enabled&&w.document===doc&&!frame)frame=w.requestAnimationFrame(()=>{frame=0;reconcile();});}
 function outside(event){keyboard=false;if(!popup?.open||popup.contains(event.target)||trigger?.contains(event.target))return;close();}
 function key(event){if(event.key==='Tab')keyboard=true;if(event.key==='Escape'&&!event.isComposing&&popup?.open){event.preventDefault();event.stopImmediatePropagation();close(true);}}
 function focus(event){if(popup?.open&&!popup.contains(event.target)&&!trigger?.contains(event.target))close();}
 function sync(value){
  const active=!!value&&/^\/(?:new-discussion|post-\d+-\d+|notification)\/?$/.test(w.location.pathname);if(active===enabled){if(active)reconcile();return;}
  enabled=active;
  if(!active){reset();for(const a of [...mounts.values()])unmount(a);observer?.disconnect();observer=null;if(frame)w.cancelAnimationFrame(frame);frame=0;doc.removeEventListener('pointerdown',outside,true);doc.removeEventListener('keydown',key,true);doc.removeEventListener('focusin',focus);w.removeEventListener('scroll',position,true);w.removeEventListener('resize',position);w.removeEventListener('hashchange',schedule);w.removeEventListener('popstate',schedule);w.visualViewport?.removeEventListener('resize',position);w.visualViewport?.removeEventListener('scroll',position);return;}
  context=contextNow();observer=new EditorObserver(records=>{if(records.some(r=>!r.target.closest?.('.flow-qp-popover,.flow-qp-trigger,.CodeMirror')))schedule();});
  observer.observe(doc,{subtree:true,childList:true,attributes:true,attributeFilter:['class','style','hidden','data-flow-compose-view','href']});
  doc.addEventListener('pointerdown',outside,true);doc.addEventListener('keydown',key,true);doc.addEventListener('focusin',focus);w.addEventListener('scroll',position,true);w.addEventListener('resize',position);w.addEventListener('hashchange',schedule);w.addEventListener('popstate',schedule);w.visualViewport?.addEventListener('resize',position);w.visualViewport?.addEventListener('scroll',position);reconcile();
 }
 return {sync,changed(){if(enabled&&target)void read();},reset};
}
