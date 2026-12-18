// Isolated-world bridge. Normal report visits claim no task and remain untouched.
(() => {
 let task=null,stopped=false,leaving=false,banner,bodyObserver;
 const isTq=location.origin==='https://tcpquality.ibsgss.uk';
 const cancelled=isTq?'已取消导入。':'已取消导入。已完成的主机商提交会保留。';
 const api=async m=>{const r=await chrome.runtime.sendMessage(m);if(!r?.ok)throw Error(r?.error||'报告导入连接已断开。');return r.data;};
 const command=m=>document.dispatchEvent(new CustomEvent('flow-nq-site-command',{detail:JSON.stringify({id:task.id,...m})}));
 function status(text){if(banner)banner.querySelector('span').textContent=text;}
 function stop(text){if(stopped)return;stopped=true;bodyObserver?.disconnect();command({op:'stop'});status(text);banner?.querySelector('button')?.remove();}
 document.addEventListener('flow-nq-site-response',async event=>{
  let m;try{m=JSON.parse(event.detail);}catch{return;}
  if(m.kind==='ready'){if(task&&!stopped)command({op:'begin',url:task.url});return;}
  if(!task||stopped||m.id!==task.id)return;
  try{
   if(m.kind==='progress'){status(String(m.message).slice(0,140));return;}
   if(m.kind==='permit'){
    const result=await api({type:'nq:permit',id:task.id,step:m.step});if(!stopped)command({op:'permit',step:m.step,allowed:result.allowed===true});return;
   }
   if(m.kind==='result'){
    if(typeof m.text!=='string'||m.text.length>1048576)throw Error('报告内容过大。');
    status('正在插入 NodeSeek 编辑器…');const result=await api({type:'nq:result',id:task.id,text:m.text});stop(result.inserted?'已导入，可返回编辑器预览。':'未覆盖正文，请返回编辑器查看提示。');return;
   }
   if(m.kind==='error'){const message=String(m.message||'报告导出未完成。').slice(0,140);await api({type:'nq:failed',id:task.id,message});stop(message);}
  }catch(error){
   const message=error?.message==='报告导出格式不匹配，正文未改动。'?'报告导出格式不匹配，':undefined;
   stop(message?error.message:'导入已停止，正文未改动。');
   void api({type:'nq:failed',id:task.id,message}).catch(()=>{});
  }
 });
 chrome.runtime.onMessage.addListener((m,s,reply)=>{
  if(s.id!==chrome.runtime.id)return;
  if(m.type==='nq:probe'){reply({ok:!leaving&&!stopped,url:location.href});return;}
  if(task&&m.type==='nq:stop'&&m.id===task.id){stop(String(m.message||(isTq?'导入已停止。':'导入已停止。已完成的主机商提交会保留。')).slice(0,180));reply({ok:true});}
 });
 void api({type:'nq:claim'}).then(result=>{
  if(!result)return;task=result;if(leaving){void api({type:'nq:leaving',id:task.id}).catch(()=>{});return;}
  banner=document.createElement('div');banner.id='flow-nq-assist';const text=document.createElement('span'),cancel=document.createElement('button');text.setAttribute('role','status');text.textContent=isTq?'正在加载 TQ 报告…':'正在加载 NQ 报告…';cancel.textContent='取消导入';cancel.type='button';banner.append(text,cancel);
  const attach=()=>{if(!document.body||stopped)return;bodyObserver?.disconnect();document.body.append(banner);};
  if(document.body)attach();else{bodyObserver=new MutationObserver(attach);bodyObserver.observe(document,{childList:true,subtree:true});}
  cancel.addEventListener('click',()=>{stop(cancelled);void api({type:'nq:cancel',id:task.id}).catch(()=>{});});
  command({op:'begin',url:task.url});
 }).catch(()=>{});
 window.addEventListener('pagehide',()=>{leaving=true;bodyObserver?.disconnect();if(task&&!stopped)void api({type:'nq:leaving',id:task.id}).catch(()=>{});},{once:true});
})();
