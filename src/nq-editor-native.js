// MAIN world only: guarded long-report insertion into the one existing CM5 instance.
(() => {
 const snapshots=new WeakMap();
 document.addEventListener('flow-nq-range',event=>{
  const node=event.target,dm=/^\/notification\/?$/.test(location.pathname)&&/^#\/message\?/.test(location.hash)&&new URLSearchParams(location.hash.split('?')[1]).get('mode')==='talk';
  const allowed=node?.matches?.('#editor .md-editor .CodeMirror')||dm&&node?.matches?.('#nsk-frame .nsk-notification .message-input>div.input-area .CodeMirror')&&!node.closest('.flow-conversation-pending,.flow-system-notifications');
  const cm=allowed&&node.CodeMirror;
  if(!node?.isConnected||!document.documentElement.hasAttribute('data-flow-style')||!cm?.changeGeneration||!cm?.isClean||!cm?.replaceRange||cm.getOption?.('readOnly'))return;
  let m;try{m=JSON.parse(event.detail);}catch{return;}
  if(!/^[a-z0-9-]{36}$/.test(m?.id))return;
  if(m.op==='remember'){snapshots.set(node,{id:m.id,generation:cm.changeGeneration(true),from:cm.getCursor('from'),to:cm.getCursor('to'),href:location.href});event.preventDefault();return;}
  if(m.op==='forget'){if(snapshots.get(node)?.id===m.id)snapshots.delete(node);return;}
  const old=snapshots.get(node);if(old?.id!==m.id||old.href!==location.href||!cm.isClean(old.generation))return;
  if(m.op==='check'){event.preventDefault();return;}
  if(m.op!=='insert'||typeof m.text!=='string'||m.text.length>1048576||!m.text.startsWith(':::: tabs')||!node.getClientRects().length)return;
  cm.replaceRange(m.text,old.from,old.to,'flow-nq-import');snapshots.delete(node);event.preventDefault();
 });
})();
