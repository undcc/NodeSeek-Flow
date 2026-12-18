// Edit existing CodeMirror only; no network or credential access.
(() => {
 const snapshots=new WeakMap(),progress=new WeakMap(),helperGuards=new WeakMap();
 // The message helper keeps its first drop listener across toolbar replacements.
 let messageSource;
 function watchHelper(node,cm,id,original){
   const message=node.closest('.nsk-notification .message-input');
   const source=message&&messageSource?messageSource.deref():node;
   const writer=source?.CodeMirror;
   if(!writer?.on||!writer.off||helperGuards.has(node)||(source!==node&&source.isConnected))return false;
   const guard={id,source,dispatched:false,stop};
   function stop(){
     writer.off('beforeChange',capture);
     node.removeEventListener('flow-ni-helper-stop',cancel);
     node.removeEventListener('flow-ni-helper-file',send);
     helperGuards.delete(node);
   }
   function cancel(event){if(event.detail===id)stop();}
   function capture(_,change){
     if(!guard.dispatched||change.origin!=null)return;
     const text=change.text.join('\n');
     const match=/^\n!\[[^\]\r\n]*\]\((https:\/\/[^\s]+)\)\n$/.exec(text);
     // The helper inserts one wrapped line at the original CodeMirror cursor object.
     if(!match&&(!message||change.from!==change.to||change.from!==writer.getCursor()||!/^\n[^\r\n]*\n$/.test(text)))return;
     change.cancel();stop();
     queueMicrotask(()=>node.dispatchEvent(new CustomEvent('flow-ni-helper-result',{detail:JSON.stringify({id,url:match?.[1]})})));
   }
   function send(event){
     const files=event.dataTransfer?.files;
     if(guard.dispatched||!node.isConnected||node.CodeMirror!==cm||snapshots.get(node)?.id!==id||
        files?.length!==1||!files[0].type.startsWith('image/'))return;
     const drop=new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:event.dataTransfer});
     drop.preventDefault();guard.dispatched=true;source.dispatchEvent(drop);
     event.preventDefault();
   }
   helperGuards.set(node,guard);
   writer.on('beforeChange',capture);
   node.addEventListener('flow-ni-helper-stop',cancel);
   if(original)node.addEventListener('flow-ni-helper-file',send);
   return true;
 }
 // Visual bookmark only: never enters getValue(), history, drafts or submitted text.
 document.addEventListener('flow-ni-progress',e=>{
   const node=e.target,cm=node?.matches?.('.md-editor .CodeMirror,.message-input .CodeMirror')&&node.CodeMirror;
   if(!cm)return;
   if(e.detail==='hide'){progress.get(node)?.clear();progress.delete(node);node.classList.remove('flow-ni-upload-pending');e.preventDefault();return;}
   if(e.detail!=='show'||!document.documentElement.hasAttribute('data-flow-style')||!cm.setBookmark)return;
   if(!progress.has(node)){
     const widget=document.createElement('span');widget.className='flow-ni-inline-progress';widget.textContent='[图片上传中...]';widget.setAttribute('aria-hidden','true');
     progress.set(node,cm.setBookmark(cm.getCursor('from'),{widget,insertLeft:true}));node.classList.add('flow-ni-upload-pending');
   }
   e.preventDefault();
 });
 document.addEventListener('flow-ni-range',e=>{
   const node=e.target,cm=node?.matches?.('.md-editor .CodeMirror,.message-input .CodeMirror')&&node.CodeMirror;
   if(!cm?.getCursor||!cm?.changeGeneration||!cm?.replaceRange||!document.documentElement.hasAttribute('data-flow-style'))return;
   let m;try{m=JSON.parse(e.detail);}catch{return;}
   if(typeof m?.id!=='string'||m.id.length!==36)return;
   if(m.op==='helper-bind'){
     const root=node.closest('.nsk-notification .message-input');
     if(!root?.querySelector('#nodeimage-toolbar-container.nodeimage-toolbar-container .nodeimage-login-btn')||
        !root.querySelector('#nodeimage-status')||document.querySelector('.CodeMirror')!==node)return;
     if(!messageSource)messageSource=new WeakRef(node);
     e.preventDefault();return;
   }
   if(m.op==='remember'){snapshots.set(node,{id:m.id,cm,doc:cm.getDoc?.(),gen:cm.changeGeneration(),from:cm.getCursor('from'),to:cm.getCursor('to')});e.preventDefault();return;}
   const old=snapshots.get(node);
   if(m.op==='helper-unwatch'){
     const guard=helperGuards.get(node);if(guard?.id!==m.id)return;
     guard.stop();e.preventDefault();return;
   }
   if(old?.id===m.id&&m.op==='forget'){snapshots.delete(node);e.preventDefault();return;}
   if(old&&(old.cm!==cm||old.doc!==cm.getDoc?.()))return;
   if(old?.id===m.id&&m.op==='current'){e.preventDefault();return;}
   if(old?.id===m.id&&m.op==='helper-drop'){
     const guard=helperGuards.get(node);
     if(guard?.id!==m.id||guard.dispatched||!cm.isClean(old.gen)||typeof m.bytes!=='string'||!m.bytes.length||m.bytes.length>11184812)return;
     try{
       const binary=atob(m.bytes),bytes=new Uint8Array(binary.length);
       for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);if(!bytes.length||bytes.length>8388608)return;
       // Page-owned files remain visible to page upload handlers.
       const mime=m.mime||'image/png';if(!['image/png','image/gif'].includes(mime))return;
       const transfer=new DataTransfer();transfer.items.add(new File([bytes],mime==='image/gif'?'image.gif':m.mime?'image.png':'VPS剩余价值.png',{type:mime}));
       const event=new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:transfer});
       event.preventDefault();guard.dispatched=true;guard.source.dispatchEvent(event);e.preventDefault();
     }catch{}
     return;
   }
   if(old?.id===m.id&&(m.op==='helper-file-watch'||m.op==='helper-watch'&&cm.isClean(old.gen))){
     if(watchHelper(node,cm,m.id,m.op==='helper-file-watch'))e.preventDefault();
     return;
   }
   if(old?.id===m.id&&m.op==='check'&&cm.isClean(old.gen)){e.preventDefault();return;}
   if(old?.id!==m.id||!['insert','here'].includes(m.op))return;
   const urls=Array.isArray(m.url)?m.url:[m.url];
   if(!urls.length||urls.some(url=>typeof url!=='string'||!/^https:\/\/[a-z0-9.-]+\//i.test(url)||/[\s<>()[\]\\]/.test(url)))return;
   if(m.op==='insert'&&!cm.isClean(old.gen))return;
   const here=m.op==='here',from=here?cm.getCursor('from'):old.from,to=here?cm.getCursor('to'):old.to;
   const lines=urls.map(url=>'![]('+url+')'),markdown=lines.join('\n');
   cm.replaceRange(markdown,from,to,'+input');
   if(Array.isArray(m.url)&&cm.getRange){
     const end={line:from.line+lines.length-1,ch:(lines.length===1?from.ch:0)+lines.at(-1).length};
     if(cm.getRange(from,end)!==markdown)return;
   }
   snapshots.delete(node);cm.focus();e.preventDefault();
 });
})();
