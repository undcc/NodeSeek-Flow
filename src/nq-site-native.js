// MAIN-world adapter: operate official controls and capture the official export Blob.
// Inert on ordinary NQ visits. A bound extension task must grant each irreversible step.
(() => {
 if(window!==window.top||location.origin!=='https://nodequality.com'||!/^\/r\/[A-Za-z0-9]{32}$/.test(location.pathname))return;
 let task=null,done=false,stage='initial',observer,timer,loadTimer,queued=false,busy=false,rerun=false;
 const permits=new Map(),blobs=new Map();let restore=()=>{};
 // NQ mounts disabled controls inside a hidden wrapper while fetching the record.
 // Only a visible official control reflects the loaded provider, never the bootstrap default.
 const visible=n=>n?.getClientRects().length&&getComputedStyle(n).visibility==='visible';
 const officialCopy=()=>[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='复制为NodeSeek格式'&&visible(b));
 const emit=(kind,extra={})=>document.dispatchEvent(new CustomEvent('flow-nq-site-response',{detail:JSON.stringify({id:task?.id,kind,...extra})}));
 function clean(){observer?.disconnect();clearTimeout(timer);clearTimeout(loadTimer);restore();blobs.clear();for(const resolve of permits.values())resolve(false);permits.clear();}
 function fail(message){if(done)return;done=true;clean();emit('error',{message});}
 const permit=step=>new Promise(resolve=>{permits.set(step,resolve);emit('permit',{step});});
 function capture(){
  const create=URL.createObjectURL,click=HTMLAnchorElement.prototype.click,clipboard=navigator.clipboard,write=clipboard?.writeText;let capturing=true;
  const oursCreate=function(blob){const url=create.call(this,blob);if(capturing&&blob?.type?.startsWith('text/plain')&&blob.size<=1048576)blobs.set(url,blob);return url;};
  const oursWrite=function(text){if(capturing&&typeof text==='string'&&text.startsWith(':::: tabs\n')&&text.endsWith(`[NodeQuality链接](${task.url})\n`))return Promise.resolve();return write.call(this,text);};
  const oursClick=function(...args){
   const blob=blobs.get(this.href);
   if(this.download==='NodeQualityResult.md'&&blob&&!done){
    done=true;observer?.disconnect();clearTimeout(timer);
    // NQ writes the clipboard immediately after clicking its download anchor.
    queueMicrotask(clean);blob.text().then(text=>emit('result',{text}),()=>emit('error',{message:'无法读取 NQ 导出结果。'}));return;
   }
   return click.apply(this,args);
  };
  URL.createObjectURL=oursCreate;HTMLAnchorElement.prototype.click=oursClick;
  try{if(write)clipboard.writeText=oursWrite;}catch{}
  restore=()=>{capturing=false;if(URL.createObjectURL===oursCreate)URL.createObjectURL=create;if(HTMLAnchorElement.prototype.click===oursClick)HTMLAnchorElement.prototype.click=click;try{if(clipboard?.writeText===oursWrite)clipboard.writeText=write;}catch{}};
 }
 async function inspect(){
  if(!task||done)return;if(busy){rerun=true;return;}busy=true;
  try{
   if(location.href!==task.url){fail('报告页面已变化。');return;}
   const buttons=[...document.querySelectorAll('button')],copy=officialCopy();if(!copy)return;clearTimeout(loadTimer);
   if(copy.disabled){
    if(stage==='initial'){
     const open=buttons.find(b=>b.textContent.trim()==='提交'&&!b.closest('.submit-container')&&visible(b));if(!open)return;
     stage='opening';emit('progress',{message:'正在选择主机商「其他」…'});open.click();return;
    }
    const modal=document.querySelector('.submit-container');if(!modal)return;
    if(stage==='opening'){
     const input=modal.querySelector('.selection.dropdown input.search');if(!input)return;stage='selecting';input.click();schedule();return;
    }
    if(stage==='selecting'){
     const other=[...modal.querySelectorAll('.menu .item')].find(e=>e.textContent.trim()==='其他'&&e.getClientRects().length);if(!other)return;
     stage='selected';other.click();schedule();return;
    }
    if(stage==='selected'){
     const value=modal.querySelector('.selection.dropdown > .text')?.textContent.trim()||modal.querySelector('input.search')?.value.trim(),submit=modal.querySelector('button');
     if(value!=='其他'||!submit||submit.textContent.trim()!=='提交'||submit.disabled)return;
     stage='authorizing';const allowed=await permit('provider');if(done)return;if(!allowed){fail('导入任务已取消，未提交。');return;}
     // A late report fetch or another page may have supplied an existing provider meanwhile.
     const latestCopy=officialCopy();if(!latestCopy){fail('NQ 报告尚未就绪，请重新导入。');return;}
     if(!latestCopy.disabled){stage='initial';schedule();return;}
     if(!submit.isConnected||submit.disabled){fail('NQ 提交窗口已变化。');return;}stage='submitting';submit.click();return;
    }
    return;
   }
   if(!['initial','opening','selecting','selected','submitting'].includes(stage))return;
   stage='export-authorizing';const allowed=await permit('export');if(done)return;if(!allowed){fail('导入任务已取消。');return;}
   if(!copy.isConnected||copy.disabled){fail('NQ 导出按钮已变化。');return;}
   stage='exporting';observer.disconnect();capture();emit('progress',{message:'正在生成官方格式…'});copy.click();
  }catch{fail('NQ 页面操作未完成。');}finally{busy=false;if(rerun){rerun=false;schedule();}}
 }
 function schedule(){if(queued||done)return;queued=true;queueMicrotask(()=>{queued=false;void inspect();});}
 document.addEventListener('flow-nq-site-command',event=>{
  let m;try{m=JSON.parse(event.detail);}catch{return;}
  if(m.op==='begin'){
   if(task||!/^\w[\w-]{35}$/.test(m.id)||m.url!==location.href)return;
   task={id:m.id,url:m.url};observer=new MutationObserver(schedule);observer.observe(document,{childList:true,subtree:true,attributes:true,attributeFilter:['disabled','class','style']});loadTimer=setTimeout(()=>fail('NQ 报告加载超时，请重新打开报告页后重试。'),30000);timer=setTimeout(()=>fail('NQ 导出超时。'),90000);schedule();return;
  }
  if(m.id!==task?.id)return;
  if(m.op==='permit'){const resolve=permits.get(m.step);permits.delete(m.step);resolve?.(m.allowed===true);}
  if(m.op==='stop'){done=true;clean();}
 });
 window.addEventListener('pagehide',()=>{done=true;clean();},{once:true});
 // Either execution world may initialize first at document_start.
 emit('ready');
})();
