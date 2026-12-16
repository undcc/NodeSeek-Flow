// Only the recognized editor helper receives files; its credentials stay with it.
export function helperImageState(root){
 const status=root.querySelector('#nodeimage-status'),login=root.querySelector('.nodeimage-login-btn');
 if(login&&!login.hidden&&login.ownerDocument.defaultView.getComputedStyle(login).display!=='none')return 'helper-authorization';
 if(/正在上传|上传中|重试上传/.test(status?.textContent||''))return 'busy';
 return status?'ready':'helper';
}

export function helperImageUploads(doc){
 const w=doc.defaultView,jobs=new WeakMap();
 function start(input,blob,{id,command,valid,insert=true}){
  if(jobs.has(input))throw Error('duplicate');
  const status=input.closest('.md-editor,.message-input')?.querySelector('#nodeimage-status');
  if(!status||!command('helper-watch'))throw Error('helper');
  let resolve,reject,settled=false,finished=false,timer,observer,reader;
  const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});
  const settle=(error,result)=>{if(settled)return;settled=true;error?reject(Error(error)):resolve(result);};
  const cleanup=()=>{if(finished)return;finished=true;w.clearTimeout(timer);observer?.disconnect();if(reader?.readyState===1)reader.abort();input.removeEventListener('flow-ni-helper-result',result);command('helper-unwatch');jobs.delete(input);};
  const result=event=>{
   let data;try{data=JSON.parse(event.detail);}catch{return;}if(data.id!==id)return;
   cleanup();if(settled)return;
   if(!valid()){settle('expired');return;}
   let url;try{url=new URL(data.url);}catch{settle('helper-failed');return;}
   if(url.protocol!=='https:'||url.port||url.username||url.password||!/(^|\.)nodeimage\.com$/i.test(url.hostname)||/[\s<>()[\]\\]/.test(data.url)){settle('helper-failed');return;}
   if(insert&&!command('insert',url.href)){settle('expired');return;}
   settle(null,{url:url.href});
  };
  const failed=()=>{
   if(!status.classList.contains('error'))return;
   cleanup();settle(valid()?'helper-failed':'expired');
  };
  const job={promise,uncertain:false,cancel:()=>settle('expired')};jobs.set(input,job);
  input.addEventListener('flow-ni-helper-result',result);
  observer=new w.MutationObserver(failed);observer.observe(status,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['class']});
  // An unresolved upload keeps its insertion guard, including after closing the dialog.
  timer=w.setTimeout(()=>{job.uncertain=true;settle('helper-uncertain');},120000);
  try{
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
 return {start,busy:input=>jobs.has(input)};
}
