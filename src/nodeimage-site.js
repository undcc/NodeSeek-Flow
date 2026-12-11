// NodeImage authorization bridge.
// Keep credentials out of page messages and URLs.
(() => {
 if(location.origin!=='https://www.nodeimage.com'||location.pathname!=='/'||window!==top)return;
 chrome.runtime.onMessage.addListener((m,s,reply)=>{
   if(s.id!==chrome.runtime.id||s.tab)return;
   if(m?.type==='ni-site:ready'){reply({ready:true});return;}
   if(m?.type!=='ni-site:file')return;
   (async()=>{
     const {mime,bytes,key}=m;
     if(!['image/png','image/jpeg','image/webp','image/gif','image/avif'].includes(mime)||typeof bytes!=='string'||bytes.length>11184812||typeof key!=='string')throw Error('file');
     const form=new FormData(),binary=atob(bytes),decoded=new Uint8Array(binary.length);
     for(let i=0;i<binary.length;i++)decoded[i]=binary.charCodeAt(i);
     form.append('image',new Blob([decoded],{type:mime}),'image.'+(mime==='image/jpeg'?'jpg':mime.slice(6)));
     // Use the supplied key without falling back to a different signed-in account.

     let webKey;try{
       const probe=await fetch('https://api.nodeimage.com/api/user/api-key',{credentials:'include',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(8000)});
       if(probe.ok)webKey=(await probe.json())?.api_key;
     }catch{/* Key-only clients use the documented API, never the wrong session. */}
     const sessionMatches=typeof webKey==='string'&&webKey===key;
     let r;try{
       const options=sessionMatches?{credentials:'include'}:{credentials:'omit',headers:{Accept:'application/json','X-API-Key':key}};
       const endpoint=sessionMatches?'https://api.nodeimage.com/upload':'https://api.nodeimage.com/api/upload';
       r=await fetch(endpoint,{method:'POST',...options,redirect:'error',body:form,signal:AbortSignal.timeout(25000)});
     }catch(e){throw Error(e.name==='TimeoutError'?'timeout':'network');}
     const body=r.ok?await r.json().catch(()=>null):null;
     const direct=sessionMatches?body?.url:body?.links?.direct;
     return {status:r.status,success:body?.success!==false,url:typeof direct==='string'?direct:null};

   })().then(reply,e=>reply({error:e.message}));return true;
 });
})();
