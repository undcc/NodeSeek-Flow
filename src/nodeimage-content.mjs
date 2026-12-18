import {tagUserId} from './user-tags-core.mjs';
import {helperImageState,helperImageUploads} from './nodeimage-helper.mjs';
// Files come from a trusted pick/paste/drop or an explicitly confirmed local image export.
export function nodeImageEditors(doc,{EditorObserver=doc.defaultView.MutationObserver,account,api,externalOnly=()=>false,trusted=e=>e.isTrusted}){
 const w=doc.defaultView, entries=new Map(), statusRows=new Map(), pickText='选择、粘贴或拖入图片';
 const helperUploads=helperImageUploads(doc);
 const markers='#nodeimage-toolbar-container,.nodeimage-toolbar-container,#nodeimage-status,.nodeimage-login-btn';
 const picker='.toolbar-item.i-icon.i-icon-pic[title="图片"]';
 const errors={site:'暂时无法打开 NodeImage 官网。请打开官网后重新选择。',expired:'编辑器已切换，这张图片未上传。',network:'连接中断，未收到图床响应。请先核对上传历史。',timeout:'图床响应超时，请先核对上传历史。',no_link:'图床响应中没有可用的图片直链，请先核对上传历史。',declined:'图床未接受此图片，请检查图床账号和额度。',uncertain:'上传结果未知，请先查看 NodeImage 上传历史，再决定是否重新选择。',limit:'图床限流或当日额度已满，请稍后再试。',rejected:'图床拒绝了图片，请检查格式或大小。',duplicate:'这次上传已受理，请勿重复操作。',file:'请选择 8 MB 以内的 PNG、JPEG、GIF、WebP 或 AVIF 图片。'};
 let active=false,version=0,raf=0;
 const visible=n=>n?.getClientRects().length>0&&!n.closest('[hidden]');
 // Bind only writable editor surfaces.

 const editable=n=>!!n&&!n.closest('.markHtml-wrapper,.flow-nq-terminal,.xterm')&&visible(n)&&!n.disabled&&!n.readOnly;
 const route=()=>w.location.href;
 const transientStatus=status=>/上传成功|上传中|正在上传|重试上传/.test(status.textContent);
 function helper(root,input){
   const marker=root.querySelector('#nodeimage-toolbar-container,.nodeimage-toolbar-container')||root.querySelector(markers),any=doc.querySelector(markers);
   if(!marker&&!any)return null;
   const tool=root.querySelector('.mde-toolbar'),previous=entries.get(root)||statusRows.get(root)?.helper,btn=tool?.querySelector(picker)||(!tool&&previous?.input===input?previous.button:null);
   if(marker&&input.matches('.CodeMirror')&&btn&&root.querySelector('#nodeimage-status')&&doc.querySelector('.CodeMirror')===input)return {btn};
   // Route plain-text message pastes to their active editor.

   if(root.matches('.message-input')&&input.tagName==='TEXTAREA'&&!externalOnly())return null;
   return {unknown:true};
 }
 const cmCmd=(n,op,id,value)=>!n.dispatchEvent(new w.CustomEvent('flow-ni-range',{bubbles:true,cancelable:true,detail:JSON.stringify({op,id,...(op==='helper-drop'&&value&&typeof value==='object'?value:{[op==='helper-drop'?'bytes':'url']:value})})}));
 const el=(tag,cls,text)=>{const n=doc.createElement(tag);n.className=cls;if(text)n.textContent=text;return n;};
 function parkStatus(root,slot){
   const footers=root.matches('.message-input')?[...root.children].filter(n=>n.matches('div:not([data-flow-owned])')&&n.querySelector(':scope>button.btn')):[];
   const before=root.querySelector(':scope>.expression,:scope>.flow-compose-picker,:scope>.flow-compose-expressions,:scope>.topic-select')||(footers.length===1?footers[0]:null);
   if(before)before.before(slot);else root.append(slot);
 }
 function releaseStatus(root){
   const s=statusRows.get(root);if(!s)return;
   for(const [node,anchor] of s.moved){if(anchor.parentNode)anchor.replaceWith(node);else node.remove();}
   s.slot.remove();statusRows.delete(root);
 }
 function statusRow(root){
   let s=statusRows.get(root);
   if(s&&!root.contains(s.slot)){releaseStatus(root);s=null;}
   if(!s){
     const slot=el('div','flow-ni-header-status');slot.dataset.flowOwned='';
     parkStatus(root,slot);s={slot,moved:new Map()};statusRows.set(root,s);
   }
   // Preserve the helper's container, live node, listeners and original restoration anchor.
   const replacement=[...root.querySelectorAll('#nodeimage-status')].some(node=>!s.slot.contains(node));
   for(const [node,anchor] of s.moved)if((!root.contains(anchor)&&(replacement||(root.querySelector('.mde-toolbar')&&!root.querySelector('#nodeimage-toolbar-container,.nodeimage-toolbar-container'))))||!s.slot.contains(node)){
     if(s.slot.contains(node))node.remove();anchor.remove();s.moved.delete(node);
   }
   for(const node of root.querySelectorAll('#nodeimage-status'))if(!s.moved.has(node)){
     const anchor=doc.createComment('flow-nodeimage-status');node.before(anchor);s.moved.set(node,anchor);s.slot.append(node);
   }
   const bar=entries.get(root)?.bar;
   if(bar?.isConnected&&s.slot.parentNode!==bar)bar.append(s.slot);
   return s.slot;
 }
 function context(a){return route()+'|'+account()+'|'+version+'|'+(a.root.closest('.flow-reply-dock')?'dock':'');}
 function currentEditor(a,p){return active&&entries.get(a.root)===a&&a.input.isConnected&&a.bar.isConnected&&editable(a.input)&&p.ctx===context(a);}
 function valid(a,p){
   if(!currentEditor(a,p))return false;
   const h=helper(a.root,a.input);
   if(!p.helper)return !h&&!externalOnly();
   return a.pending===p&&w.document===doc&&a.input.ownerDocument===doc&&a.root.contains(a.input)&&a.root.contains(a.status)&&h?.btn===p.helper&&
     a.input.closest('dialog')===p.dialog&&(!p.dialog||p.dialog.open)&&!a.root.closest('.flow-conversation-pending,.flow-system-notifications');
 }
 function paint(a,msg='',actions=[],state=''){
   if(a.status){
     w.clearTimeout(a.notice);
     a.status.hidden=!!msg||transientStatus(a.status);
     if(msg&&!a.pending&&state!=='failed')a.notice=w.setTimeout(()=>{if(!a.pending)paint(a);},2000);
   }
   a.bar.classList.toggle('flow-ni-auth',state==='auth');
   a.message.textContent=msg;
   a.message.dataset.state=state||(msg==='图片上传中…'?'uploading':msg==='图片已插入'||msg==='图片已就绪'?'success':msg?'notice':'');
   a.pick.hidden=!!actions.length;
   a.pick.style.visibility=a.pending&&!a.pending.url&&!actions.length?'hidden':'';
   a.actions.replaceChildren();
   for(const [label,activate,tone] of actions){
     const button=el('button','',label);
     button.type='button';
     if(tone)button.dataset.niTone=tone;
     button.onclick=event=>{if(trusted(event))activate();};
     a.actions.append(button);
   }
 }
 // Plain-text fields reserve a temporary first line without editing their value.
 function progress(a,show){
   if(a.input.matches('.CodeMirror')){a.input.dispatchEvent(new w.CustomEvent('flow-ni-progress',{bubbles:true,cancelable:true,detail:show?'show':'hide'}));return;}
   if(!show){a.progress?.stop();a.progress=null;return;}
   if(a.progress)return;
   const n=a.input,label=el('span','flow-ni-inline-progress flow-ni-plain-progress','[图片上传中...]'),style=w.getComputedStyle(n),paddingTop=parseFloat(style.paddingTop)||0;
   const properties=['--flow-ni-progress-padding','--flow-ni-progress-line'],original=properties.map(k=>[k,n.style.getPropertyValue(k),n.style.getPropertyPriority(k)]),hadStyle=n.hasAttribute('style');
   label.dataset.flowOwned='';label.setAttribute('aria-hidden','true');doc.body.append(label);n.classList.add('flow-ni-plain-pending');
   let frame=0;const controller=new w.AbortController();
   const layout=()=>{
     frame=0;const r=n.getBoundingClientRect(),cs=w.getComputedStyle(n);label.hidden=!editable(n);if(label.hidden)return;
     const line=parseFloat(cs.lineHeight)||parseFloat(cs.fontSize)*1.6;
     for(const [key,value] of [[properties[0],paddingTop+'px'],[properties[1],line+'px']])if(n.style.getPropertyValue(key)!==value)n.style.setProperty(key,value);
     label.style.font=cs.font;label.style.lineHeight=line+'px';label.style.left=(r.left+n.clientLeft+parseFloat(cs.paddingLeft))+'px';label.style.top=(r.top+n.clientTop+paddingTop)+'px';label.style.width=Math.max(0,n.clientWidth-parseFloat(cs.paddingLeft)-parseFloat(cs.paddingRight))+'px';
   };
   const update=()=>{if(!frame)frame=w.requestAnimationFrame(layout);};
   for(const [target,type] of [[doc,'scroll'],[w,'resize']])target.addEventListener(type,update,{capture:true,signal:controller.signal});
   const resize=w.ResizeObserver?new w.ResizeObserver(update):null;resize?.observe(n);
   a.progress={update,stop(){controller.abort();resize?.disconnect();if(frame)w.cancelAnimationFrame(frame);label.remove();n.classList.remove('flow-ni-plain-pending');for(const [k,v,p]of original){if(v)n.style.setProperty(k,v,p);else n.style.removeProperty(k);}if(!hadStyle&&!n.style.cssText)n.removeAttribute('style');}};layout();
 }
 function clear(a,msg='',state=''){progress(a,false);a.pending?.job?.cancel();if(a.pending&&a.input.matches('.CodeMirror'))cmCmd(a.input,'forget',a.pending.id);a.pending=null;a.ticket=null;paint(a,msg,[],state);}
 async function send(a,type,extra={}){return api({type:'nodeimage:'+type,account:a.pending?.account||account(),...extra});}
 function insert(a,p,here=false){
   progress(a,false);
   if(!valid(a,p))return clear(a);
   let ok;
   if(a.input.tagName==='TEXTAREA'){ok=here||p.rev===a.rev&&p.original===a.input.value;
     if(ok){const n=a.input;n.setRangeText(a.root.matches('.message-input')?p.url:'![]('+p.url+')',here?n.selectionStart:p.start,here?n.selectionEnd:p.end,'end');n.dispatchEvent(new w.Event('input',{bubbles:true}));n.focus();}}
   else ok=cmCmd(a.input,here?'here':'insert',p.id,p.url);
   if(ok)return clear(a,p.partial?'已插入部分图片，请核对图床历史。':'图片已插入',p.partial?'failed':'');
   if(p.helper&&(here||!cmCmd(a.input,'current',p.id)))return clear(a,'未能插入图片，请先核对图床历史。','failed');
   paint(a,p.partial?'部分图片已就绪，请核对图床历史。':'图片已就绪',[['插入到光标处',()=>insert(a,p,true)],['取消',()=>clear(a)]]);
 }
 async function uploadMessageImages(a,files){
   const images=files.filter(file=>file?.type.startsWith('image/'));
   if(!images.length||a.pending||a.generated?.busy||helperUploads.busy(a.input))return;
   const p={id:crypto.randomUUID(),ctx:context(a),helper:a.button,dialog:a.input.closest('dialog')};
   a.pending=p;
   if(!tagUserId(account())||!valid(a,p)||!cmCmd(a.input,'remember',p.id))return clear(a,'当前编辑器尚未就绪，请重新选择。','failed');
   const urls=[];
   try{
     progress(a,true);
     for(const file of images){
       if(!valid(a,p)||helperImageState(a.root)!=='ready')throw Error('helper');
       paint(a,images.length>1?'图片上传中… '+(urls.length+1)+'/'+images.length:'图片上传中…',[],'uploading');
       p.job=helperUploads.start(a.input,file,{id:p.id,original:true,insert:false,valid:()=>valid(a,p),command:op=>cmCmd(a.input,op,p.id)});
       const result=await p.job.promise;
       urls.push(result.url);
     }
   }catch(error){
     if(a.pending!==p)return;
     if(!valid(a,p))return clear(a);
     if(!urls.length)return clear(a,error.message==='helper-failed'&&a.status.classList.contains('error')?'':'未能插入图片，请先核对图床历史。','failed');
     p.partial=true;
   }
   if(a.pending!==p)return;
   p.url=urls;
   insert(a,p);
 }
 function auth(a,p){
   const privateMessage=a.root.matches('.message-input');
   const prompt='首次插图需授权'+(privateMessage?'。持有链接的人可查看原图。':'');
   const cancel=()=>{clear(a);a.pick.focus({preventScroll:true});};
   const waiting=()=>paint(a,'在新标签页完成授权后返回。',[
     ['重新连接',()=>{a.ticket=null;auth(a,p);}],
     ['取消',cancel]
   ]);
   if(a.ticket){waiting();return;}
   async function connect(){
     if(!valid(a,p)||a.ticket)return;
     const ticket=a.ticket=crypto.randomUUID();
     try{
       await send(a,'connect',{ticket});
       if(a.pending===p&&a.ticket===ticket){
         waiting();
       }
     }catch{
       if(a.pending===p){a.ticket=null;auth(a,p);}
     }
   }
   paint(a,prompt,[
     ['授权 NodeImage',connect,'primary'],
     ['使用已有助手',()=>{void api({type:'configuration:image-helper',account:account(),enabled:true}).catch(error=>{if(a.pending===p)paint(a,'设置未保存：'+error.message,[['取消',cancel,'quiet']]);});},'secondary'],
     ['取消',cancel,'quiet']
   ],'auth');
 }
 async function run(a,p){
   if(a.busy||a.pending!==p||!valid(a,p))return;
   a.busy=true;
   try{
     if(!(await send(a,'status')).connected){if(valid(a,p)&&a.pending===p)auth(a,p);return;}
     if(!valid(a,p)||a.pending!==p)return;
     a.ticket=null;paint(a,'图片上传中…');progress(a,true);
     const b64=await new Promise((yes,no)=>{const r=new w.FileReader();r.onerror=no;r.onload=()=>yes(r.result.split(',')[1]);r.readAsDataURL(p.file);});
     if(!valid(a,p)||a.pending!==p)return;
     const result=await send(a,'upload',{id:p.id,bytes:b64,size:p.file.size,mime:p.file.type});p.file=null;
     if(!valid(a,p)||a.pending!==p)return;p.url=result.url;insert(a,p);
   }catch(e){if(a.pending!==p||!valid(a,p))return;if(e.message==='auth'){p.id=crypto.randomUUID();if(a.input.matches('.CodeMirror'))cmCmd(a.input,'remember',p.id);auth(a,p);}else clear(a,errors[e.message]||(/^http_[1-5]\d{2}$/.test(e.message)?'图床返回 HTTP '+e.message.slice(5)+'，请先核对上传历史。':'未能完成上传，请检查连接后重新选择。'),'failed');}
   finally{progress(a,false);a.busy=false;}
 }
 function begin(a,file){
   if(!file||a.pending||a.busy||a.generated?.busy||!active||!editable(a.input)||externalOnly()||helper(a.root,a.input))return;
   if(!['image/png','image/jpeg','image/gif','image/webp','image/avif'].includes(file.type)||!file.size||file.size>8388608)return clear(a,errors.file,'failed');
   const id=crypto.randomUUID(),input=a.input;
   if(input.matches('.CodeMirror')&&!cmCmd(input,'remember',id))return clear(a,'当前编辑器尚未就绪，请重新选择。','failed');
   const p={id,account:account(),ctx:context(a),file,rev:a.rev,start:input.selectionStart,end:input.selectionEnd,original:input.tagName==='TEXTAREA'?input.value:undefined};
   a.pending=p;paint(a,'正在检查授权…');void run(a,p);
 }
 // A generated image shares the same account, editor, route and upload guards.
 function generatedEntry(p){if(!p)return null;return [...entries.values()].find(a=>a.generated===p);}
 function generatedValid(p,unchanged=true){
   const a=generatedEntry(p);if(!a||!(p.helper?currentEditor(a,p)&&helper(a.root,a.input)?.btn===p.helper:valid(a,p))||p.account!==account()||(p.available&&!p.available()))return false;
   if(!unchanged||p.assetOnly&&!p.helper)return true;
   return a.input.tagName==='TEXTAREA'?a.rev===p.rev&&a.input.value===p.original:cmCmd(a.input,'check',p.id);
 }
 function releaseGenerated(p){const a=generatedEntry(p);p?.helperJob?.cancel();if(a){progress(a,false);if(a.input.matches('.CodeMirror'))cmCmd(a.input,'forget',p.id);a.generated=null;}}
 function prepareGenerated(input,{assetOnly=false}={}){
   refresh();const a=[...entries.values()].find(a=>a.input===input);
   if(!a)return {state:externalOnly()||doc.querySelector(markers)?'helper':'unavailable'};
   const h=helper(a.root,a.input);
   if(h?.unknown||(!h&&externalOnly())||(h&&(!w.DataTransfer||!w.DragEvent)))return {state:'helper'};
   if(a.pending||a.busy||a.generated?.busy||helperUploads.busy(input)||(h&&helperImageState(a.root)==='busy'))return {state:'busy'};
   releaseGenerated(a.generated);
   const p={assetOnly,id:crypto.randomUUID(),account:account(),ctx:context(a),rev:a.rev,original:input.tagName==='TEXTAREA'?input.value:undefined,start:input.selectionStart,end:input.selectionEnd,helper:h?.btn};
   if(input.matches('.CodeMirror')&&!cmCmd(input,'remember',p.id))return {state:'unavailable'};
   a.generated=p;return {state:'checking',handle:p};
 }
 async function generatedStatus(p){
   if(!generatedValid(p))return 'changed';
   if(p.helper){const a=generatedEntry(p);return p.helperJob?.uncertain?'helper-uncertain':helperUploads.busy(a.input)?'helper-pending':helperImageState(a.root);}
   const result=await api({type:'nodeimage:status',account:p.account});
   return generatedValid(p)?result.connected?'ready':'authorization':'changed';
 }
 async function connectGenerated(p){
   if(!generatedValid(p)||p.busy)throw Error('expired');
   if(p.helper){const button=generatedEntry(p).root.querySelector('.nodeimage-login-btn');if(!button)throw Error('helper');button.click();return;}
   p.ticket=crypto.randomUUID();
   try{await api({type:'nodeimage:connect',account:p.account,ticket:p.ticket});}catch(e){p.ticket=null;throw e;}
 }
 async function uploadGenerated(p,file,available=()=>true){
   if(!generatedValid(p)||p.busy||!available())throw Error('expired');
   if(!['image/png','image/gif'].includes(file?.type)||!file.size||file.size>8388608)throw Error('file');
   p.available=available;
   p.busy=true;
   try{
     if(p.helper){
       const a=generatedEntry(p),state=helperImageState(a.root);
       if(state!=='ready')throw Error(state==='helper-authorization'?state:'helper-pending');
       p.helperJob=helperUploads.start(a.input,file,{id:p.id,valid:()=>generatedValid(p),insert:!p.assetOnly,command:(op,url)=>cmCmd(a.input,op,p.id,op==='helper-drop'&&(p.assetOnly||file.type==='image/gif')?{bytes:url,mime:file.type}:url)});
       const result=await p.helperJob.promise;releaseGenerated(p);return result;
     }
     if(await generatedStatus(p)!=='ready')throw Error('auth');
     if(!p.assetOnly)progress(generatedEntry(p),true);
     const bytes=await new Promise((yes,no)=>{const r=new w.FileReader();r.onerror=no;r.onload=()=>yes(r.result.split(',')[1]);r.readAsDataURL(file);});
     if(!generatedValid(p))throw Error('expired');
     const result=await api({type:'nodeimage:upload',account:p.account,id:p.id,bytes,size:file.size,mime:file.type});
     if(!generatedValid(p))throw Error('expired');
     if(typeof result?.url!=='string'||!/^https:\/\/[a-z0-9.-]+\//i.test(result.url)||/[\s<>()[\]\\]/.test(result.url))throw Error('no_link');
     if(p.assetOnly){releaseGenerated(p);return {url:result.url};}
     const a=generatedEntry(p),n=a.input;
     if(n.tagName==='TEXTAREA'){n.setRangeText('![]('+result.url+')',p.start,p.end,'end');n.dispatchEvent(new w.Event('input',{bubbles:true}));}
     else if(!cmCmd(n,'insert',p.id,result.url))throw Error('expired');
     releaseGenerated(p);return {url:result.url};
   }catch(e){
     // Retry rejected authorization after reconnecting; keep uncertain upload IDs.
     if(e.message==='auth'&&generatedValid(p)){p.id=crypto.randomUUID();const a=generatedEntry(p);if(a.input.matches('.CodeMirror'))cmCmd(a.input,'remember',p.id);}
     throw e;
   }finally{const a=generatedEntry(p);if(a)progress(a,false);p.busy=false;}
 }
 function release(a,preserveMessage=false){
   releaseGenerated(a.generated);progress(a,false);a.helperObserver?.disconnect();
   if(a.status){
     a.pending?.job?.cancel();w.clearTimeout(a.notice);a.status.hidden=false;
     if(a.pending)cmCmd(a.input,'forget',a.pending.id);
   }
   const slot=statusRows.get(a.root)?.slot;if(slot?.parentNode===a.bar)parkStatus(a.root,slot);
   a.aborter.abort();a.button?.removeAttribute('data-flow-ni-picker');a.input.removeAttribute('data-flow-ni-input');
   if(!preserveMessage||a.status)a.message.remove();
   a.bar.remove();entries.delete(a.root);a.pending=null;a.generated=null;
 }
 function mount(root,input,h){
   if(h)statusRows.get(root)?.slot.querySelector('.flow-ni-message')?.remove();
   const bar=el('div','flow-ni-strip'),pick=el('button','flow-ni-pick'),message=statusRows.get(root)?.slot.querySelector('.flow-ni-message')||el('span','flow-ni-message'),actions=el('span','flow-ni-actions'),file=el('input','');
   const a={root,input,bar,pick,message,actions,button:h?.btn,aborter:new w.AbortController(),rev:0,pending:null,busy:false};
   const on=(n,name,fn,capture=false)=>n.addEventListener(name,fn,{capture,signal:a.aborter.signal});
   pick.type='button';pick.innerHTML='<svg aria-hidden="true" viewBox="0 0 20 20"><rect x="2.5" y="3" width="15" height="14" rx="2"/><circle cx="7" cy="7.5" r="1.25"/><path d="m3 14 4-4 3 3 3-4 4 5"/></svg>';pick.append(pickText);
   message.setAttribute('role','status');message.setAttribute('aria-live','polite');file.type='file';file.accept='image/png,image/jpeg,image/gif,image/webp,image/avif';file.hidden=true;
   bar.dataset.flowOwned='';bar.dataset.provider=h?'helper':'flow';bar.append(pick,message,actions,file);
   input.dataset.flowNiInput='';if(h)h.btn.dataset.flowNiPicker='';
   input.after(bar);entries.set(root,a);
   const slot=statusRow(root);if(h)statusRows.get(root).helper={input,button:h.btn};if(!h)slot.append(message);bar.append(slot);
   if(h){
     const status=root.querySelector('#nodeimage-status');
     if(root.matches('.message-input')&&status&&!status.hidden&&cmCmd(input,'helper-bind',crypto.randomUUID())){
       a.status=status;slot.append(message);file.multiple=true;file.accept='image/*';
     }
     const feedback=()=>{
       if(a.pending?.helper)return;
       if(a.status&&transientStatus(status)&&!a.generated?.busy){
         if(!message.textContent)status.hidden=true;
         return;
       }
       if(a.status&&!message.textContent)status.hidden=false;
       progress(a,!!status?.isConnected&&!status.classList.contains('error')&&/上传中|正在上传|uploading/i.test(status.textContent));
     };
     if(status){a.helperObserver=new w.MutationObserver(feedback);a.helperObserver.observe(status,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['class']});feedback();}
   }
   on(bar,'mousedown',e=>{if(e.target.closest('.flow-ni-pick'))e.preventDefault();});
   function readyForFiles(){
     if(a.pending||a.generated?.busy)return false;
     if(helperUploads.busy(input)){
       paint(a,'上次上传结果未确认，请先核对图床历史。');
       return false;
     }
     const state=helperImageState(root);
     if(state==='helper-authorization'){root.querySelector('.nodeimage-login-btn')?.click();return false;}
     return state==='ready';
   }
   on(bar,'click',e=>{if(!trusted(e)||a.pending||e.target===file||e.composedPath().includes(actions))return;
     if(a.status){
       if(readyForFiles()){a.picking=context(a);file.click();}
       return;
     }
     if(helperUploads.busy(input))return;
     const handler=helper(root,input);if(handler?.btn){handler.btn.click();return;}if(!handler&&!externalOnly())file.click();
   });
   on(file,'cancel',()=>{a.picking=null;});
   on(file,'change',e=>{
     if(!trusted(e))return;
     const files=Array.from(file.files);file.value='';
     if(!a.status)return begin(a,files[0]);
     const picking=a.picking;a.picking=null;
     if(picking===context(a)&&readyForFiles())void uploadMessageImages(a,files);
   });
   on(input,'input',()=>{a.rev++;});
   // Ancestor capture precedes native CodeMirror drop and document-bubble helper paste.
   for(const type of ['paste','dragover','drop'])on(root,type,e=>{
     if(!trusted(e)||e.defaultPrevented||(!input.contains(e.target)&&!bar.contains(e.target)))return;
     const h=helper(root,input);const dt=type==='paste'?e.clipboardData:e.dataTransfer;
     if(!dt||!Array.from(dt.items||[]).some(i=>i.kind==='file'&&(i.type.startsWith('image/')||type==='dragover'&&!i.type)))return;
     if(a.status){
       e.preventDefault();e.stopImmediatePropagation();
       if(type==='dragover'){dt.dropEffect='copy';return;}
       if(!readyForFiles())return;
       const files=Array.from(dt.files||[]);
       void uploadMessageImages(a,files.length?files:Array.from(dt.items).filter(i=>i.kind==='file').map(i=>i.getAsFile()));
       return;
     }
     if(helperUploads.busy(input)){e.preventDefault();e.stopImmediatePropagation();return;}
     if(h||externalOnly()){
       if(h?.btn&&bar.contains(e.target)&&type!=='paste'){e.preventDefault();e.stopImmediatePropagation();if(type==='drop')input.dispatchEvent(new w.DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:dt}));}
       return;
     }
     e.preventDefault();e.stopImmediatePropagation();
     if(type==='dragover'){dt.dropEffect='copy';return;}
     const f=Array.from(dt.files||[]).find(x=>x.type.startsWith('image/'))||Array.from(dt.items).find(i=>i.type.startsWith('image/'))?.getAsFile();begin(a,f);
   },true);
 }
 function refresh(){
   if(!active||!w.document||!doc.documentElement)return;
   const page=w.location.pathname,post=/^\/(?:new-discussion|post-\d+-\d+)\/?$/.test(page),dm=/^\/notification\/?$/.test(page)&&/^#\/message\?/.test(w.location.hash)&&new URLSearchParams(w.location.hash.split('?')[1]).get('mode')==='talk';
   const roots=active&&(post||dm)?[...doc.querySelectorAll(post?'.md-editor':'.nsk-notification .message-input')]:[],keep=new Set(),keepStatus=new Set();
   for(const root of roots){
     if(root.closest('.flow-system-notifications,.flow-conversation-pending')||!visible(root))continue;
     keepStatus.add(root);const slot=statusRow(root);
     const inputs=[...root.querySelectorAll('.CodeMirror,textarea:not(.CodeMirror textarea)')].filter(editable);
     if(inputs.length!==1)continue;
     const input=inputs[0],h=helper(root,input),a=entries.get(root);
     if(h?.unknown||(!h&&externalOnly())||!tagUserId(account()))continue;
     keep.add(root);
     if(a?.input===input&&a.button===h?.btn&&a.bar.isConnected&&(!a.status||root.contains(a.status))){if(!h&&slot&&a.message.parentNode!==slot)slot.append(a.message);if(a.pending&&!valid(a,a.pending))clear(a);a.progress?.update();continue;}
     if(a)release(a);mount(root,input,h);
   }
   for(const [root,a] of entries)if(!keep.has(root))release(a,keepStatus.has(root)&&a.input.isConnected&&!editable(a.input)&&!a.pending&&!a.generated);
   for(const root of statusRows.keys())if(!keepStatus.has(root))releaseStatus(root);
 }
 function schedule(){if(active&&!raf)raf=(w.requestAnimationFrame?.bind(w)||w.setTimeout.bind(w))(()=>{raf=0;refresh();});}
 const observer=new EditorObserver(records=>{if(records.some(r=>!r.target.closest?.('.flow-ni-strip,.flow-ni-header-status,.flow-ni-inline-progress,.CodeMirror-lines')&&
    (r.type==='childList'||r.target.closest?.('.md-editor,.message-input,.nsk-notification')||r.target===doc.documentElement)))schedule();});
 function invalidate(){version++;for(const a of entries.values())if(a.pending)clear(a);schedule();}
 function click(e){if(e.target.closest?.('.comment-menu [data-flow-action="回复"],.comment-menu [data-flow-action="引用"],.flow-dock-cancel,[data-flow-discussion-action="reply"],[data-flow-discussion-action="quote"]'))invalidate();}
 function wake(){refresh();for(const a of entries.values())if(a.ticket&&a.pending&&!a.busy)void run(a,a.pending);}
 function sync(enabled){
   if(enabled&&!active){active=true;observer.observe(doc,{childList:true,subtree:true,attributes:true,attributeFilter:['style','class','hidden','data-flow-compose-view']});doc.addEventListener('click',click,true);w.addEventListener('focus',wake);w.addEventListener('hashchange',invalidate);w.addEventListener('popstate',invalidate);doc.addEventListener('flow-discussion-undock',invalidate);refresh();}
   else if(!enabled&&active){active=false;observer.disconnect();(w.cancelAnimationFrame?.bind(w)||w.clearTimeout.bind(w))(raf);raf=0;for(const a of entries.values())release(a);for(const root of statusRows.keys())releaseStatus(root);doc.removeEventListener('click',click,true);w.removeEventListener('focus',wake);w.removeEventListener('hashchange',invalidate);w.removeEventListener('popstate',invalidate);doc.removeEventListener('flow-discussion-undock',invalidate);}
 }
 return {sync,refresh,prepareGenerated,generatedStatus,connectGenerated,uploadGenerated,releaseGenerated,current:(id,uid)=>[...entries.values()].some(a=>a.pending?.id===id&&a.pending.account===uid&&valid(a,a.pending)||a.generated?.id===id&&a.generated.account===uid&&a.generated.busy&&generatedValid(a.generated)),confirm:(ticket,uid)=>[...entries.values()].some(a=>a.ticket===ticket&&a.pending?.account===uid&&valid(a,a.pending)||a.generated?.ticket===ticket&&a.generated.account===uid&&generatedValid(a.generated))};
}
