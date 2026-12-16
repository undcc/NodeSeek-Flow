// Edit existing CodeMirror only; no network or credential access.
(() => {
 const snapshots=new WeakMap(),progress=new WeakMap(),helperGuards=new WeakMap();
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
   if(m.op==='remember'){snapshots.set(node,{id:m.id,gen:cm.changeGeneration(),from:cm.getCursor('from'),to:cm.getCursor('to')});e.preventDefault();return;}
   const old=snapshots.get(node);
   if(m.op==='helper-unwatch'){
     const guard=helperGuards.get(node);if(guard?.id!==m.id)return;
     cm.off('beforeChange',guard.capture);helperGuards.delete(node);e.preventDefault();return;
   }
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
       event.preventDefault();guard.dispatched=true;node.dispatchEvent(event);e.preventDefault();
     }catch{}
     return;
   }
   if(old?.id===m.id&&m.op==='helper-watch'&&cm.isClean(old.gen)&&cm.on&&cm.off&&!helperGuards.has(node)){
     const capture=(_,change)=>{
       if(change.origin!=null)return;
       const match=/^\n!\[[^\]\r\n]*\]\((https:\/\/[^\s]+)\)\n$/.exec(change.text.join('\n'));
       if(!match)return;
       change.cancel();cm.off('beforeChange',capture);helperGuards.delete(node);
       queueMicrotask(()=>node.dispatchEvent(new CustomEvent('flow-ni-helper-result',{detail:JSON.stringify({id:m.id,url:match[1]})})));
     };
     helperGuards.set(node,{id:m.id,capture});cm.on('beforeChange',capture);e.preventDefault();return;
   }
   if(old?.id===m.id&&m.op==='forget'){snapshots.delete(node);e.preventDefault();return;}
   if(old?.id===m.id&&m.op==='check'&&cm.isClean(old.gen)){e.preventDefault();return;}
   if(old?.id!==m.id||!['insert','here'].includes(m.op)||typeof m.url!=='string'||!/^https:\/\/[a-z0-9.-]+\//i.test(m.url)||/[\s<>()[\]\\]/.test(m.url))return;
   if(m.op==='insert'&&!cm.isClean(old.gen))return;
   const here=m.op==='here';
   cm.replaceRange('![]('+m.url+')',here?cm.getCursor('from'):old.from,here?cm.getCursor('to'):old.to,'+input');
   snapshots.delete(node);cm.focus();e.preventDefault();
 });
})();
