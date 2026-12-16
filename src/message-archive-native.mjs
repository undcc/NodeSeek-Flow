export function pmCurrentPeer(win){
 const {hash,pathname}=win.location;
 if(!/^\/notification\/?$/.test(pathname)||!hash.startsWith('#/message?'))return null;
 const params=new URLSearchParams(hash.slice(10)),uid=params.get('to');
 return params.get('mode')==='talk'&&/^[1-9]\d{0,15}$/.test(uid||'')&&Number.isSafeInteger(Number(uid))?uid:null;
}

export function messageArchiveNative(win){
 if(!/^\/notification\/?$/.test(win.location.pathname)||win!==win.top||typeof win.fetch!=='function')return {dispose(){}};
 const original=win.fetch;
 let closed=false,serial=0,sequence=0,location=win.location.href;
 function changed(){
  if(location!==win.location.href){location=win.location.href;serial++;}
 }
 win.addEventListener('hashchange',changed);
 function wrapped(...args){
  changed();
  const account=win.__config__?.user?.member_id,page=serial,startedAt=win.performance.now(),wallAt=Date.now(),requestId=++sequence;
  const result=original.apply(this,args);
  let peer,sent=false;
  try{
   const url=new URL(args[0]?.url||args[0],win.location.href);
   const match=/^\/api\/notification\/message\/with\/([1-9]\d*)$/.exec(url.pathname);
   const method=String(args[1]?.method||args[0]?.method||'GET').toUpperCase();
   if(url.origin===win.location.origin){
    if(match&&method==='GET')peer=match[1];
    if(method==='POST'&&url.pathname==='/api/notification/message/send'&&typeof args[1]?.body==='string'){
     peer=String(JSON.parse(args[1].body)?.receiverUid);sent=true;
    }
   }
  }catch{}
  const startedHere=sent&&pmCurrentPeer(win)===peer;
  function valid(){
   changed();
   return !closed&&win.__config__?.user?.member_id===account&&
    win.document.documentElement?.hasAttribute('data-flow-style')&&(sent?startedHere:page===serial&&pmCurrentPeer(win)===peer);
  }
  if(peer&&Number.isSafeInteger(account))void result.then(async response=>{
   if(!response.ok||!valid())return;
   const confirmedAt=sent?win.performance.now():startedAt,at=sent?Date.now():wallAt;
   const text=await response.clone().text();
   if(text.length>4*1024*1024||!valid())return;
   const body=JSON.parse(text);if(body?.success!==true)return;
   const detail={account:String(account),peer,startedAt:confirmedAt,wallAt:at,requestId};
   if(sent)detail.startedHere=true;else detail.response=body;
   win.document.dispatchEvent(new win.CustomEvent(sent?'flow-private-message-sent':'flow-private-message-observed',{detail:JSON.stringify(detail)}));
  }).catch(()=>{});
  return result;
 }
 win.fetch=wrapped;
 return {dispose(){closed=true;win.removeEventListener('hashchange',changed);if(win.fetch===wrapped)win.fetch=original;}};
}
