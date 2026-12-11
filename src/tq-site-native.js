// Capture the official copy action only while a bound import task is authorized.
(() => {
 if(window!==window.top||location.origin!=='https://tcpquality.ibsgss.uk'||!/^\/r\/[A-Za-z0-9_-]{10}$/.test(location.pathname))return;
 let task=null,done=false,exporting=false,queued=false,observer,timer,loadTimer;
 const permits=new Map();let restore=()=>{};
 const emit=(kind,extra={})=>document.dispatchEvent(new CustomEvent('flow-nq-site-response',{detail:JSON.stringify({id:task?.id,kind,...extra})}));
 const visible=node=>node?.getClientRects().length&&getComputedStyle(node).visibility==='visible';
 const control=()=>{const node=document.querySelector('button#copy-nodeseek');return visible(node)&&node.textContent.trim()==='复制为 NodeSeek 格式'?node:null;};
 function clean(){observer?.disconnect();clearTimeout(timer);clearTimeout(loadTimer);restore();for(const resolve of permits.values())resolve(false);permits.clear();}
 function fail(message){if(done)return;done=true;clean();emit('error',{message});}
 const permit=()=>new Promise(resolve=>{permits.set('export',resolve);emit('permit',{step:'export'});});
 function capture(copy){
  const clipboard=navigator.clipboard,write=clipboard?.writeText,exec=document.execCommand,undo=[];let active=false,result=null;
  const accepts=text=>active&&!done&&typeof text==='string'&&text.length<=1048576&&text.startsWith(':::: tabs\n')&&text.endsWith('\n\n报告链接：'+task.url);
  const receive=text=>{if(!accepts(text))return false;if(result===null)result=text;return true;};
  function patch(object,key,value){
   const descriptor=Object.getOwnPropertyDescriptor(object,key);
   object[key]=value;if(object[key]!==value)throw Error('Copy hook unavailable');
   undo.push(()=>{if(object[key]===value){if(descriptor)Object.defineProperty(object,key,descriptor);else delete object[key];}});
  }
  restore=()=>{active=false;while(undo.length)undo.pop()();};
  try{
   if(write)patch(clipboard,'writeText',function(text){if(active&&!done){receive(text);return Promise.resolve();}return write.call(this,text);});
   if(exec)patch(document,'execCommand',function(command,...args){
    const input=document.activeElement;
    if(active&&!done&&String(command).toLowerCase()==='copy'){
     if(input?.tagName==='TEXTAREA'&&input.selectionStart===0&&input.selectionEnd===input.value.length)receive(input.value);
     return true;
    }
    return exec.call(this,command,...args);
   });
   if(!write&&!exec)throw Error('Copy API unavailable');
   active=true;copy.click();active=false;
  }finally{restore();}
  if(result===null){fail('未能读取 TQ 官方复制结果，请在报告页重试。');return;}
  done=true;clean();emit('result',{text:result});
 }
 async function inspect(){
  if(!task||done||exporting||document.readyState==='loading')return;
  if(location.href!==task.url){fail('报告页面已变化。');return;}
  const copy=control();if(!copy||copy.disabled)return;
  exporting=true;clearTimeout(loadTimer);
  try{
   const allowed=await permit();if(done)return;
   if(!allowed){fail('导入任务已取消。');return;}
   if(location.href!==task.url||control()!==copy||copy.disabled){fail('TQ 导出按钮已变化，请重新导入。');return;}
   observer.disconnect();emit('progress',{message:'正在读取 TQ 官方格式…'});capture(copy);
  }catch{fail('TQ 页面操作未完成。');}
 }
 function schedule(){if(queued||done)return;queued=true;queueMicrotask(()=>{queued=false;void inspect();});}
 document.addEventListener('DOMContentLoaded',schedule,{once:true});
 document.addEventListener('flow-nq-site-command',event=>{
  let m;try{m=JSON.parse(event.detail);}catch{return;}
  if(m.op==='begin'){
   if(task||!/^\w[\w-]{35}$/.test(m.id)||m.url!==location.href)return;
   task={id:m.id,url:m.url};observer=new MutationObserver(schedule);observer.observe(document,{childList:true,subtree:true,attributes:true,attributeFilter:['disabled','class','style']});
   loadTimer=setTimeout(()=>fail('TQ 报告加载超时，请重新打开报告页后重试。'),30000);timer=setTimeout(()=>fail('TQ 导出超时。'),90000);schedule();return;
  }
  if(m.id!==task?.id)return;
  if(m.op==='permit'){const resolve=permits.get(m.step);permits.delete(m.step);resolve?.(m.allowed===true);}
  if(m.op==='stop'){done=true;clean();}
 });
 window.addEventListener('pagehide',()=>{done=true;clean();},{once:true});
 emit('ready');
})();
