// UI in the isolated world; NQ and the native editor retain their own business logic.
export function appearanceNq(doc,{EditorObserver=doc.defaultView.MutationObserver,api,account,access=null,visible=n=>!!n?.getClientRects().length&&!n.closest('[hidden]'),uuid=()=>crypto.randomUUID(),editorPage=()=>/^\/(?:new-discussion|post-\d+-\d+|notification)\/?$/.test(doc.defaultView.location.pathname)}){
 const w=doc.defaultView,mounts=new Map();let enabled=false,observer=null,frame=0,context='',target=null,dialog=null,range=null,pending=null,timer=null,imported=null;
 const el=(tag,cls,text)=>{const n=doc.createElement(tag);n.className=cls;if(text!==undefined)n.textContent=text;return n;};
 let authorizing=null;
 const contextNow=()=>w.location.href+'|'+account();
 const cmd=(input,op,id,text)=>!input.dispatchEvent(new w.CustomEvent('flow-nq-range',{bubbles:true,cancelable:true,detail:JSON.stringify({op,id,text})}));
 const current=()=>enabled&&w.document===doc&&target?.input.isConnected&&context===contextNow()&&visible(target.input)&&mounts.get(target.root)===target;
 const valid=()=>!!(pending&&current()&&cmd(target.input,'check',pending.id));
 function busy(value){if(!dialog)return;dialog.querySelector('input').disabled=value;dialog.querySelector('[type=submit]').disabled=value;dialog.setAttribute('aria-busy',String(value));dialog.querySelector('[data-nq-cancel]').textContent=value&&pending?'取消导入':'取消';}
 function report(text,error=false,invalid=false){const n=dialog?.querySelector('[role=status]');if(n){n.textContent=text;n.dataset.error=String(error);dialog.querySelector('input').setAttribute('aria-invalid',String(invalid));}}
 function release(){clearTimeout(timer);timer=null;pending=null;authorizing=null;busy(false);}
 function cancel(){const old=pending;release();if(old)void api({type:'nq:cancel',id:old.id,account:old.account}).catch(()=>{});}
 function close(){cancel();if(range&&target)cmd(target.input,'forget',range);range=null;const open=dialog?.open;dialog?.close();target?.button.setAttribute('aria-expanded','false');if(open)target?.button.focus({preventScroll:true});}
 function reset(){close();dialog?.remove();dialog=null;target=null;if(imported){imported.status.textContent='';if(!mounts.has(imported.root))imported.status.remove();}imported=null;}
 function button(label){const b=el('button','',label);b.type='button';return b;}
 function open(a){
  if(pending||authorizing)return;target=a;if(!current())return;range=uuid();void access?.refresh();
  if(!cmd(a.input,'remember',range)){a.status.textContent='编辑器尚未就绪，请稍后重试。';return;}
  if(!dialog){
   dialog=el('dialog','flow-nq-dialog');dialog.dataset.flowOwned='';dialog.setAttribute('aria-labelledby','flow-nq-title');
   const form=el('form','flow-nq-form'),title=el('h3','','NQ/TQ 报告链接'),input=el('input','flow-nq-input'),state=el('p','flow-nq-status'),actions=el('div','flow-nq-actions'),cancelButton=button('取消'),submit=button('导入');
   form.noValidate=true;title.id='flow-nq-title';input.id='flow-nq-url';input.type='url';input.required=true;input.placeholder='粘贴 NQ 或 TQ 报告链接';input.autocomplete='off';input.spellcheck=false;input.setAttribute('aria-label','NQ/TQ 报告链接');state.id='flow-nq-status';input.setAttribute('aria-describedby',state.id);state.setAttribute('role','status');state.setAttribute('aria-live','polite');cancelButton.dataset.nqCancel='';submit.type='submit';submit.className='flow-nq-primary';actions.append(cancelButton,submit);form.append(title,input,state,actions);dialog.append(form);
   input.addEventListener('input',()=>{if(input.getAttribute('aria-invalid')==='true')report('');});
   cancelButton.addEventListener('click',close);dialog.addEventListener('cancel',event=>{event.preventDefault();event.stopPropagation();close();});dialog.addEventListener('click',event=>event.stopPropagation());
   form.addEventListener('submit',event=>{event.preventDefault();void begin(input.value);});
  }
  const host=a.input.closest('dialog[open]')||doc.fullscreenElement||doc.body;if(dialog.parentNode!==host)host.append(dialog);
  report('');if(imported)imported.status.textContent='';imported=null;a.status.textContent='';dialog.showModal();a.button.setAttribute('aria-expanded','true');dialog.querySelector('input').focus();
 }
 async function begin(value){
  if(pending||authorizing||!current())return;let url;try{url=nqReportURL(value);}catch(e){report(e.message,true,true);dialog.querySelector('input').focus();return;}
  if(!range||!cmd(target.input,'check',range)){report('正文已变化，请关闭窗口后重新选择插入位置。',true);return;}
  const authRange=range,authContext=contextNow();
  try{
   const request=access?.prepare(url);
   if(request){
    const ticket={};authorizing=ticket;busy(true);report('正在申请 TQ 网站权限…');
    const result=await request;
    if(authorizing!==ticket)return;
    authorizing=null;busy(false);
    if(!current()||range!==authRange||authContext!==contextNow())return;
    if(!result.ready){report(result.message||'请授权后再次点击导入。');return;}
    if(!cmd(target.input,'check',range)){report('正文已变化，请关闭窗口后重新选择插入位置。',true);return;}
   }
  }catch(e){
   if(current()&&range===authRange&&authContext===contextNow()){authorizing=null;busy(false);report(e.message||'授权未完成，请重试。',true);}return;
  }
  const task={id:range,url,account:account()};pending=task;busy(true);report(url.startsWith('https://tcpquality.ibsgss.uk/')?'正在打开 TQ 报告页…':'正在打开 NQ 报告页…');
  timer=setTimeout(()=>{if(pending===task){cancel();report('导入超时，正文未改动。请检查报告页面后重试。',true);}},110000);
  try{await api({type:'nq:start',...task});}catch(e){if(pending===task){cancel();void access?.refresh();report(e.message||'导入未完成，正文未改动。',true);}}
 }
 function message(m){
  if(m.type==='nq:images'){
   if(!imported||m.id!==imported.id||m.account!==imported.account||m.url!==imported.url||!enabled||w.document!==doc||context!==contextNow()||!imported.root.isConnected||!imported.status.isConnected)return {ok:false};
   imported.status.querySelector('.flow-nq-image-note')?.remove();
   const images=Array.isArray(m.images)?m.images.filter(i=>['网络质量','回程路由'].includes(i.section)).slice(0,2):[];
   const missing=images.filter(i=>i.state==='missing'),unknown=images.filter(i=>i.state==='unknown'),parts=[];
   if(missing.length)parts.push(missing.map(i=>i.section+'图片不可用'+([404,410].includes(i.status)?'（'+i.status+'）':'')).join('、')+'，官方原文已保留，可到 NQ 报告页重新导出。');
   if(unknown.length)parts.push(unknown.map(i=>i.section).join('、')+'图片暂未能检查，请在「预览」中确认。');
   if(parts.length)imported.status.append(el('span','flow-nq-image-note',parts.join(' ')));
   return {ok:true};
  }
  if(!pending||m.id!==pending.id||m.account!==pending.account)return {ok:false};
  if(m.type==='nq:confirm')return {ok:valid()};
  if(m.type==='nq:progress'){report(m.message);return {ok:true};}
  if(m.type==='nq:error'){release();report(m.message,true);return {ok:true};}
  if(m.type==='nq:result'){
   if(!valid()||m.url!==pending.url||!nqOfficialText(m.text,m.url)||!cmd(target.input,'insert',pending.id,m.text))return {ok:false};
   const owner=target;
   imported={id:pending.id,account:pending.account,url:pending.url,root:owner.root,status:owner.status};
   release();range=null;owner.button.setAttribute('aria-expanded','false');owner.status.textContent='';
   // The editor is inert until the import dialog closes.
   dialog?.close();
   if(target===owner&&current())owner.input.querySelector('textarea,[contenteditable="true"]')?.focus({preventScroll:true});
   return {ok:true};
  }
  return {ok:false};
 }
 function mount(root,input,bar){
  const b=button('一键导入NQ/TQ'),group=el('span','flow-nq-tools'),phrases=bar.querySelector('.flow-qp-trigger');b.className='flow-nq-trigger';b.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 3v12m-4-4 4 4 4-4"/><path d="M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"/></svg><span>一键导入NQ/TQ</span>';b.dataset.flowOwned='';b.setAttribute('aria-haspopup','dialog');b.setAttribute('aria-expanded','false');b.setAttribute('aria-label','一键导入NQ/TQ');if(root.matches('.message-input'))b.dataset.flowTip='一键导入NQ/TQ';group.dataset.flowOwned='';bar.insertBefore(group,phrases);if(phrases)group.append(phrases);group.append(b);
  const status=imported?.root===root?imported.status:el('p','flow-nq-inline-status');status.dataset.flowOwned='';status.setAttribute('role','status');bar.after(status);const a={root,input,bar,button:b,group,status};mounts.set(root,a);
  group.addEventListener('focusin',event=>{
   if(event.target.parentElement!==group||!event.target.matches('button'))return;
   const item=event.target.getBoundingClientRect(),box=group.getBoundingClientRect();
   group.scrollLeft+=item.left<box.left?item.left-box.left:item.right>box.right?item.right-box.right:0;
  });
  b.addEventListener('mousedown',e=>{e.preventDefault();e.stopPropagation();});b.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();open(a);});
 }
 function unmount(a){
  // NS removes the toolbar in Preview. Keep completed import image diagnostics;
  // an active import still uses strict editor/range guards and is cancelled.
  const keep=enabled&&!pending&&imported?.root===a.root&&a.root.isConnected&&context===contextNow();
  if(target===a){if(keep){close();dialog?.remove();dialog=null;target=null;}else reset();}
  a.button.remove();if(a.group.parentNode)for(const child of [...a.group.childNodes])a.group.before(child);a.group.remove();
  if(keep){const modes=a.root.querySelector('.tab-select');if(modes)modes.after(a.status);else a.root.append(a.status);}else a.status.remove();mounts.delete(a.root);
 }
 function reconcile(){
  if(frame){w.cancelAnimationFrame(frame);frame=0;}
  if(!enabled||w.document!==doc)return;if(context!==contextNow()){reset();context=contextNow();}
  if(imported&&!imported.root.isConnected){imported.status.remove();imported=null;}
  const found=new Map(),loc=w.location,dm=/^\/notification\/?$/.test(loc.pathname)&&/^#\/message\?/.test(loc.hash)&&new URLSearchParams(loc.hash.split('?')[1]).get('mode')==='talk';
  if(/^[1-9]\d*$/.test(account()||''))for(const root of doc.querySelectorAll('#editor .md-editor')){
   const inputs=[...root.querySelectorAll('.CodeMirror')],bars=root.querySelectorAll('.mde-toolbar');if(inputs.length===1&&bars.length===1&&visible(root)&&(visible(inputs[0])||mounts.has(root)))found.set(root,{input:inputs[0],bar:bars[0]});
  }
  if(dm&&/^[1-9]\d*$/.test(account()||''))for(const root of doc.querySelectorAll('#nsk-frame .nsk-notification .message-input')){
   if(root.closest('.flow-conversation-pending,.flow-system-notifications')||root.dataset.flowComposeView==='preview')continue;
   const inputs=[...root.querySelectorAll(':scope>div.input-area .CodeMirror')].filter(visible),bars=[...root.querySelectorAll(':scope>div.input-area .mde-toolbar')].filter(visible);
   if(inputs.length===1&&bars.length===1&&visible(root))found.set(root,{input:inputs[0],bar:bars[0]});
  }
  for(const [root,a]of mounts){const next=found.get(root);if(!next||next.input!==a.input||next.bar!==a.bar||!a.button.isConnected)unmount(a);}
  for(const [root,x]of found)if(!mounts.has(root))mount(root,x.input,x.bar);
  // Adjacent controls can mount later; preserve the selected order.
  for(const a of mounts.values()){
   const ordered=['.flow-qp-trigger','.flow-vc-entry','.flow-nq-trigger'].map(selector=>a.bar.querySelector(selector)).filter(Boolean);
   if(ordered.some((node,index)=>a.group.children[index]!==node))a.group.append(...ordered);
   // Late native helpers may append their own container; keep actions at the trailing edge.
   if(a.bar.lastElementChild!==a.group)a.bar.append(a.group);
  }
 }
 function schedule(){if(enabled&&w.document===doc&&!frame)frame=w.requestAnimationFrame(()=>{frame=0;reconcile();});}
 function sync(value){
  const active=!!value&&editorPage();
  if(active===enabled){if(active)reconcile();return;}enabled=active;
  if(!active){reset();for(const a of [...mounts.values()])unmount(a);observer?.disconnect();observer=null;if(frame)w.cancelAnimationFrame(frame);frame=0;w.removeEventListener('popstate',schedule);w.removeEventListener('hashchange',schedule);return;}
  context=contextNow();observer=new EditorObserver(records=>{if(records.some(r=>!r.target.closest?.('.flow-nq-dialog,.flow-nq-inline-status,.flow-nq-trigger,.CodeMirror,.flow-nq-terminal')))schedule();});observer.observe(doc,{subtree:true,childList:true,attributes:true,attributeFilter:['class','style','hidden','href']});w.addEventListener('popstate',schedule);w.addEventListener('hashchange',schedule);reconcile();
 }
 w.addEventListener('pagehide',()=>sync(false),{once:true});return {sync,message};
}
