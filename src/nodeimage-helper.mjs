// Only the recognized editor helper receives files; its credentials stay with it.
export function helperImageState(root){
 const status=root.querySelector('#nodeimage-status'),login=root.querySelector('.nodeimage-login-btn');
 if(login&&!login.hidden&&login.ownerDocument.defaultView.getComputedStyle(login).display!=='none')return 'helper-authorization';
 if(/正在上传|上传中|重试上传/.test(status?.textContent||''))return 'busy';
 return status?'ready':'helper';
}

export function helperImageUploads(doc){
 const w=doc.defaultView,jobs=new WeakMap();
 // Message uploads share one helper writer, even across different dialogs.
 let messageJob=null;
 const busy=input=>jobs.has(input)||!!(messageJob&&input.closest('.message-input'));
 function start(input,blob,{id,command,valid,insert=true,original=false}){
  if(busy(input))throw Error('duplicate');
  const status=input.closest('.md-editor,.message-input')?.querySelector('#nodeimage-status');
  if(!status||!command(original?'helper-file-watch':'helper-watch'))throw Error('helper');
  let resolve,reject,settled=false,finished=false,timer,observer,reader;
  const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});
  const settle=(error,result)=>{if(settled)return;settled=true;error?reject(Error(error)):resolve(result);};
  const cleanup=()=>{
    if(finished)return;
    finished=true;w.clearTimeout(timer);observer?.disconnect();if(reader?.readyState===1)reader.abort();
    input.removeEventListener('flow-ni-helper-result',result);
    if(!command('helper-unwatch'))input.dispatchEvent(new w.CustomEvent('flow-ni-helper-stop',{detail:id}));
    jobs.delete(input);
    if(messageJob===job)messageJob=null;
  };
  const result=event=>{
   let data;try{data=JSON.parse(event.detail);}catch{return;}if(data.id!==id)return;
   cleanup();if(settled)return;
   if(!valid()){settle('expired');return;}
   let url;try{url=new URL(data.url);}catch{settle('helper-failed');return;}
   if(url.protocol!=='https:'||url.port||url.username||url.password||!/(^|\.)nodeimage\.com$/i.test(url.hostname)||/[\s<>()[\]\\]/.test(data.url)){settle('helper-failed');return;}
   if(insert&&!command('insert',url.href)){settle('expired');return;}
   settle(null,{url:url.href});
  };
  const feedback=()=>{
   if(status.classList.contains('error')){cleanup();settle(valid()?'helper-failed':'expired');}
   else if(original&&status.classList.contains('success')&&/上传成功/.test(status.textContent)){
     // The synchronous editor write queues its result before the success notice.
     w.queueMicrotask(()=>{if(!finished){cleanup();settle('helper-missing');}});
   }
  };
  const job={promise,uncertain:false,cancel:()=>settle('expired')};jobs.set(input,job);
  if(input.closest('.message-input'))messageJob=job;
  input.addEventListener('flow-ni-helper-result',result);
  observer=new w.MutationObserver(feedback);observer.observe(status,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['class']});
  // An unresolved upload keeps its insertion guard, including after closing the dialog.
  timer=w.setTimeout(()=>{job.uncertain=true;settle('helper-uncertain');},120000);
  try{
   if(original){
     const transfer=new w.DataTransfer();transfer.items.add(blob);
     const event=new w.DragEvent('flow-ni-helper-file',{cancelable:true,dataTransfer:transfer});
     if(!valid()||input.dispatchEvent(event)||!status.classList.contains('info'))throw Error('helper');
     return job;
   }
   reader=new w.FileReader();
   reader.onerror=()=>{cleanup();settle('helper');};
   reader.onload=()=>{
    if(settled||!valid()){cleanup();settle('expired');return;}
    try{if(!command('helper-drop',reader.result.split(',')[1]))throw Error('helper');}
    catch{cleanup();settle('helper');}
   };
   reader.readAsDataURL(blob);
  }catch{cleanup();settle('helper');}
  return job;
 }
 return {start,busy};
}
