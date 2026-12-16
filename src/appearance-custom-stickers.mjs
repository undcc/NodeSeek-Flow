import {CUSTOM_STICKERS_LIMIT} from './custom-stickers-core.mjs';
import {customStickerMarkdown} from './custom-stickers-codec.mjs';
import {prepareCustomSticker} from './custom-stickers-media.mjs';
export function appearanceCustomStickers(doc,{EditorObserver=doc.defaultView.MutationObserver,api,account,uploads,visible=n=>!!n?.getClientRects().length&&!n.closest('[hidden]'),prepare=prepareCustomSticker}){
 const w=doc.defaultView,mounts=new Map();let enabled=false,context='',frame=0,active=null,observer=null;
 const errors={stickers_data:'表情数据暂不可用，原数据已保留。',stickers_capacity:'最多保存 200 个表情，请先移除一些。',stickers_file:'请选择 8 MB 以内的 PNG、JPEG、GIF、WebP 或 AVIF 图片。',stickers_animation:'这种动画格式暂不支持，请使用 GIF。',stickers_dimensions:'图片尺寸过大，请先缩小后导入。',stickers_frames:'动画过长或尺寸过大，请先缩小后导入。',stickers_expired:'编辑器已切换，请重新选择。',expired:'编辑器已切换，请重新选择。',backup_generation_stale:'数据已恢复，请保留草稿并刷新页面。',helper:'请先连接可用的 NodeImage 上传入口。',busy:'已有图片正在上传，请稍后重试。',changed:'编辑内容已变化，请重新选择。',uncertain:'上传结果未知，请先核对 NodeImage 上传历史。',network:'上传结果未知，请先核对 NodeImage 上传历史。',timeout:'上传结果未知，请先核对 NodeImage 上传历史。','helper-uncertain':'上传结果未知，请先核对 NodeImage 上传历史。'};
 const el=(tag,cls,text)=>{const n=doc.createElement(tag);n.className=cls;if(text!==undefined)n.textContent=text;return n;};
 const button=(cls,text,fn)=>{const n=el('button',cls,text);n.type='button';n.onclick=fn;return n;};
 const now=()=>w.document?w.location.href+'|'+account():'';
 const cmd=(input,op,id,text)=>!input.dispatchEvent(new w.CustomEvent('flow-phrase-range',{bubbles:true,cancelable:true,detail:JSON.stringify({op,id,text})}));
 function current(a){return enabled&&context===now()&&active===a&&mounts.get(a.root)===a&&a.row.isConnected&&visible(a.input)&&!a.input.disabled&&!a.input.readOnly&&!a.root.closest('.flow-conversation-pending,.flow-system-notifications')&&a.root.dataset.flowComposeView!=='preview';}
 function remember(a){if(a.range)cmd(a.input,'forget',a.range.id);const id=w.crypto.randomUUID();a.range=a.input.matches('.CodeMirror')?(cmd(a.input,'remember',id)?{id}:null):{id,value:a.input.value,start:a.input.selectionStart,end:a.input.selectionEnd,revision:a.revision};}
 function close(focus=false){const a=active;if(!a)return;active=null;a.epoch++;uploads.releaseGenerated(a.upload);a.upload=null;a.file=null;a.busy=false;a.manage=false;a.selected.clear();a.panel.hidden=true;a.head.hidden=true;a.root.removeAttribute('data-flow-custom-open');a.trigger.setAttribute('aria-expanded','false');if(a.range)cmd(a.input,'forget',a.range.id);a.range=null;if(focus)a.trigger.focus({preventScroll:true});}
 function error(a,e){if(!current(a))return;a.error=errors[e.code||e.message]||'操作未完成，请稍后重试。';render(a);}
 async function read(a){const token=++a.read,epoch=a.epoch;try{const state=await api({type:'custom-stickers:get',account:a.account});if(!current(a)||epoch!==a.epoch||token!==a.read)return;a.state=state;a.loaded=true;render(a);}catch(e){if(epoch===a.epoch&&token===a.read)error(a,e);}}
 async function mutate(a,op,extra){const epoch=a.epoch;const state=await api({type:'custom-stickers:'+op,account:a.account,...extra});if(!current(a)||epoch!==a.epoch)throw Error('stickers_expired');a.state=state;return state;}
 function insert(a,entry){
  if(!current(a)||!a.range)return;const n=a.input,text=customStickerMarkdown(entry),r=a.range;
  if(n.matches('.CodeMirror')){if(!cmd(n,'insert',r.id,text)){error(a,Error('changed'));return;}}
  else{
   if(n.value!==r.value||a.revision!==r.revision){error(a,Error('changed'));return;}
   n.focus();n.setSelectionRange(r.start,r.end);let emitted=false;const changed=()=>{emitted=true;};n.addEventListener('input',changed,{once:true});let inserted=false;try{inserted=doc.execCommand?.('insertText',false,text);}catch{}
   if(!inserted&&n.value===r.value)n.setRangeText(text,r.start,r.end,'end');n.removeEventListener('input',changed);if(!emitted)n.dispatchEvent(new w.Event('input',{bubbles:true}));
  }
  if(a.root.matches('.message-input'))close();else remember(a);
 }
 async function sendFile(a){
  if(!current(a)||!a.file||!a.upload||a.sending)return;const epoch=a.epoch,valid=()=>current(a)&&a.epoch===epoch;
  a.sending=true;a.busy=true;a.auth=false;a.error='';render(a);
  try{
   const status=await uploads.generatedStatus(a.upload);if(!valid())return;
   if(['authorization','helper-authorization'].includes(status)){a.auth=true;return;}
   if(status!=='ready')throw Error(status);
   const result=await uploads.uploadGenerated(a.upload,a.file,valid);if(!valid())return;
   a.upload=null;
   await mutate(a,'add',{entry:{id:a.importId,name:a.name,url:result.url,mime:a.file.type}});
   a.file=null;a.error='';remember(a);
  }catch(e){error(a,e);if(valid()){uploads.releaseGenerated(a.upload);a.upload=null;a.file=null;}}
  finally{a.sending=false;if(valid()){a.busy=false;render(a);}}
 }
 async function pick(a,file){
  if(!file||!current(a)||a.busy||!a.loaded)return;
  if(a.state.entries.length>=CUSTOM_STICKERS_LIMIT){error(a,Error('stickers_capacity'));return;}
  const epoch=a.epoch;uploads.releaseGenerated(a.upload);a.upload=null;a.auth=false;a.error='';a.busy=true;render(a);
  try{
   const pending=uploads.prepareGenerated(a.input,{assetOnly:true});if(!pending.handle)throw Error(pending.state);a.upload=pending.handle;
   a.importId=w.crypto.randomUUID();a.name=(file.name||'表情').replace(/\.[^.]+$/,'').replace(/[\u0000-\u001f\u007f]/g,'').trim().slice(0,80)||'表情';
   a.file=await prepare(file,doc,{valid:()=>current(a)&&a.epoch===epoch});if(current(a)&&a.epoch===epoch)await sendFile(a);
  }catch(e){error(a,e);uploads.releaseGenerated(a.upload);a.upload=null;a.file=null;}
  finally{if(current(a)&&a.epoch===epoch){a.busy=false;render(a);}}
 }
 function render(a){
  if(!current(a))return;const focused=doc.activeElement?.dataset.stickerId;
  a.head.replaceChildren();a.panel.replaceChildren();
  if(a.manage&&a.selected.size){const remove=button('flow-cs-button','移除',async()=>{if(a.busy)return;a.busy=true;a.error='';render(a);try{await mutate(a,'remove',{ids:[...a.selected]});a.selected.clear();a.manage=false;}catch(e){error(a,e);}finally{a.busy=false;render(a);}});remove.dataset.tone='danger';remove.disabled=a.busy;a.head.append(remove);}
  const manage=button('flow-cs-button',a.manage?'完成':'管理表情',()=>{if(a.busy)return;a.manage=!a.manage;a.selected.clear();a.error='';if(!a.manage){uploads.releaseGenerated(a.upload);a.upload=null;a.file=null;a.auth=false;}render(a);});manage.dataset.tone=a.manage?'save':'neutral';manage.disabled=a.busy||!a.loaded;a.head.append(manage);
  const scroll=el('div','flow-cs-scroll'),grid=el('div','flow-cs-grid');scroll.append(grid);a.panel.append(scroll);
  if(a.manage){const add=button('flow-cs-cell flow-cs-import','',()=>a.picker.click());add.setAttribute('aria-label','导入表情');add.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';add.disabled=a.busy;grid.append(add);}
  for(const entry of a.state.entries){const item=button('flow-cs-cell','',()=>{if(a.busy)return;if(a.manage){a.selected.has(entry.id)?a.selected.delete(entry.id):a.selected.add(entry.id);render(a);}else insert(a,entry);});item.dataset.stickerId=entry.id;item.setAttribute('aria-label',(a.manage?'选择 ':'插入 ')+entry.name);item.disabled=a.busy;
   const img=el('img','flow-cs-image');img.src=entry.url;img.alt=entry.name;img.width=img.height=48;img.loading='lazy';img.referrerPolicy='no-referrer';item.append(img);
   if(a.manage){item.setAttribute('aria-pressed',String(a.selected.has(entry.id)));item.append(el('span','flow-cs-check',a.selected.has(entry.id)?'✓':''));}grid.append(item);
  }
  if(!a.loaded||!a.state.entries.length&&!a.manage)a.panel.append(el('div','flow-cs-empty',a.loaded?'暂无表情':'加载中…'));
  if(a.busy){const progress=el('progress','');progress.setAttribute('aria-label','正在导入表情');a.panel.append(progress);}
  if(a.error){const n=el('p','flow-cs-error',a.error);n.setAttribute('role','alert');a.panel.append(n);}
  if(a.auth){const auth=button('flow-cs-button','连接 NodeImage',async()=>{try{await uploads.connectGenerated(a.upload);}catch(e){error(a,e);}});a.panel.append(auth);}
  if(focused)grid.querySelector('[data-sticker-id="'+focused+'"]')?.focus({preventScroll:true});
 }
 function open(a){
  if(active===a){close();return;}close();
  for(const b of a.row.querySelectorAll('.current-group,[aria-expanded=true]'))if(!a.group.contains(b))b.click();
  active=a;a.epoch++;a.account=account();a.error='';a.loaded=false;a.state={entries:[]};a.manage=false;a.selected.clear();a.panel.hidden=false;a.head.hidden=false;a.trigger.setAttribute('aria-expanded','true');a.root.dataset.flowCustomOpen='';remember(a);render(a);void read(a);
 }
 function attach(root,row,input){
  const group=el('span','flow-cs-category'),trigger=button('flow-cs-trigger','自定义',()=>open(a)),head=el('span','flow-cs-head'),panel=el('div','flow-cs-panel'),picker=el('input','');picker.type='file';picker.accept='image/png,image/jpeg,image/gif,image/webp,image/avif';picker.hidden=true;head.hidden=panel.hidden=true;trigger.setAttribute('aria-expanded','false');
  group.dataset.flowOwned='';panel.dataset.flowOwned='';panel.setAttribute('aria-label','自定义表情');group.append(trigger,head);row.append(group);row.after(panel);group.append(picker);
  const a={root,row,input,group,trigger,head,panel,picker,account:account(),epoch:0,read:0,revision:0,selected:new Set(),state:{entries:[]}};mounts.set(root,a);
  const onInput=()=>a.revision++,keep=e=>{if(e.target.closest('button'))e.preventDefault();},switchCategory=e=>{if(active===a&&!e.composedPath().includes(group)&&e.target.closest('button,.exp-item'))close();};
  picker.onchange=()=>{const file=picker.files[0];picker.value='';void pick(a,file);};input.addEventListener('input',onInput);group.addEventListener('mousedown',keep);panel.addEventListener('mousedown',keep);row.addEventListener('click',switchCategory);
  a.destroy=()=>{if(active===a)close();input.removeEventListener('input',onInput);row.removeEventListener('click',switchCategory);group.remove();panel.remove();picker.remove();};
 }
 function scan(){
  if(frame){w.cancelAnimationFrame(frame);frame=0;}
  if(!w.document||!doc.documentElement)return;if(context!==now()){for(const a of mounts.values())a.destroy();mounts.clear();context=now();}if(active&&!current(active))close();
  for(const [root,a]of mounts)if(!enabled||!root.isConnected||!a.row.isConnected||!a.input.isConnected||!visible(a.input)){a.destroy();mounts.delete(root);}
  for(const a of mounts.values())if(a.row.lastElementChild!==a.group)a.row.append(a.group);
  if(!enabled||!/^[1-9]\d*$/.test(account()||''))return;
  for(const root of doc.querySelectorAll('.md-editor,.message-input')){
   if(mounts.has(root)||root.matches('.md-editor')&&root.closest('.message-input'))continue;
   const row=root.querySelector('.flow-compose-expressions,.expression'),input=[...root.querySelectorAll('.CodeMirror,textarea.input-area')].find(visible);
   if(row&&input&&!root.closest('.flow-conversation-pending,.flow-system-notifications'))attach(root,row,input);
  }
 }
 function schedule(){if(enabled&&w.document&&!frame)frame=w.requestAnimationFrame(()=>{frame=0;scan();});}
 const outside=e=>{if(active&&!active.panel.contains(e.target)&&!active.group.contains(e.target))close();};
 const escape=e=>{if(active&&e.key==='Escape'){e.preventDefault();e.stopPropagation();close(true);}};
 const focus=()=>{if(active?.auth&&!active.busy)void sendFile(active);};
 function sync(value){if(enabled===!!value){if(enabled)scan();return;}enabled=!!value;context=now();if(enabled){observer=new EditorObserver(records=>{if(records.some(r=>!r.target.closest?.('.CodeMirror,.flow-cs-panel,.flow-cs-category')))schedule();});observer.observe(doc.documentElement,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden','class','data-flow-compose-view']});doc.addEventListener('click',outside,true);doc.addEventListener('keydown',escape,true);w.addEventListener('hashchange',schedule);w.addEventListener('focus',focus);}else{observer?.disconnect();observer=null;doc.removeEventListener('click',outside,true);doc.removeEventListener('keydown',escape,true);w.removeEventListener('hashchange',schedule);w.removeEventListener('focus',focus);if(frame)w.cancelAnimationFrame(frame);frame=0;}scan();}
 return {sync};
}
