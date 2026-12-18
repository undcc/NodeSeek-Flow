// MAIN: stable native indexes, native Vue menus and the sole NS editor.
// No fetch, submission, draft access, or arbitrary method bridge.
(()=>{'use strict';if(window.__flowDiscussionNative)return;window.__flowDiscussionNative=true;
 const COMMAND='flow-discussion-command-v1',RESULT='flow-discussion-result-v1';let current=null,active=false,template=null,syncing=false;
 const registry=new Map(),mounted=new Map(),watched=new Map();
 const stateKeys=['liked','likeCount','disliked','dislikeCount','upvoted','upvoteCount','pined'];
 const identity=()=>{const p=window.__config__?.postData,m=location.pathname.match(/^\/post-(\d+)-(\d+)\/?$/);if(!p||!m||p.postId!==Number(m[1])||!Array.isArray(p.comments))return null;return {p,key:location.pathname+':'+String(window.__config__.user?.member_id||0),account:String(window.__config__.user?.member_id||0)};};
 function clean(){for(const [vm,stops]of watched)stops.forEach(stop=>stop());watched.clear();for(const [el,vm]of mounted){vm.$destroy?.();el.remove();}mounted.clear();registry.clear();active=false;current=null;}
 function check(){const id=identity();if(!id)throw Error('不在可用帖子中');if(current&&(current.key!==id.key||current.array!==id.p.comments))clean();return id;}
 function fields(c){if(!Number.isSafeInteger(c?.commentId)||!Number.isSafeInteger(c.floorIndex)||c.floorIndex<0||typeof c.markdown!=='string'||c.markdown.length>2097152||!Number.isSafeInteger(c.poster?.uid)||typeof c.poster.name!=='string'||!c.time?.createdDate)throw Error('评论数据不完整');
  const result={commentId:c.commentId,floorIndex:c.floorIndex,hot:!!c.hot,pined:!!c.pined,markdown:c.markdown,poster:{name:c.poster.name,uid:c.poster.uid,isMe:!!c.poster.isMe},time:{createdDate:c.time.createdDate,editedDate:c.time.editedDate||null},blocked:!!c.blocked};
  for(const k of stateKeys)if(typeof c[k]==='boolean'||(Number.isSafeInteger(c[k])&&c[k]>=0))result[k]=c[k];return result;
 }
 function index(c,id){let i=id.p.comments.findIndex(x=>x.commentId===c.commentId);if(i<0){i=id.p.comments.length;id.p.comments.push(c);}else{const old=id.p.comments[i];if(old.floorIndex!==c.floorIndex||old.poster.uid!==c.poster.uid)throw Error('评论身份冲突');old.markdown=c.markdown;old.time=c.time;}
  registry.set(String(c.commentId),{index:i,floor:c.floorIndex,uid:c.poster.uid});return i;}
 function watch(vm){
  if(watched.has(vm)||typeof vm.$watch!=='function')return;
  const keys=vm.floorIndex===0?[...stateKeys,'collected','collectionCount']:stateKeys;
  const stops=keys.map(k=>vm.$watch(k,value=>{
   if(syncing||!active)return;
   const id=check(),record=registry.get(String(vm.commentId)),c=record&&id.p.comments[record.index];
   if(!c||c.commentId!==vm.commentId||c.floorIndex!==record.floor||c.poster.uid!==record.uid)return;
   if(k==='collected'||k==='collectionCount'){
    if(record.floor===0&&id.p.op?.uid===record.uid)id.p[k]=value;
    return;
   }
   syncing=true;
   try{c[k]=value;for(const other of watched.keys())if(other!==vm&&other.commentId===vm.commentId)other[k]=value;}
   finally{syncing=false;}
  },{sync:true}));
  watched.set(vm,stops);
 }
 function mountMenu(point,i,c){
  if(!template?.$root?.constructor||typeof template.setIndex!=='function')throw Error('原站操作菜单暂不可用');
  const vm=new template.$root.constructor({...template.$options,el:undefined,parent:undefined});
  vm.setIndex(i);vm.$mount(point);
  const el=vm.$el;el.dataset.flowNativeMenu=String(c.commentId);mounted.set(el,vm);watch(vm);
 }
 function mountOpening(input,id){
  const p=id.p,row=document.querySelector('.nsk-post>.content-item[id="0"][data-flow-discussion-opening]');
  if(!row||p.postPage<=1||row.querySelector(':scope>.comment-menu')||!template)return;
  const c=fields(input);
  if(c.floorIndex!==0||String(c.commentId)!==row.dataset.commentId||p.op?.uid!==c.poster.uid)return;
  if(![false,true,0,1].includes(p.collected)||!Number.isSafeInteger(p.collectionCount)||p.collectionCount<0)return;
  // Keep existing reply indexes stable and reuse the same opening on remount.
  if(p.comments.some(x=>(x.floorIndex===0||x.commentId===c.commentId)&&
   (x.floorIndex!==0||x.commentId!==c.commentId||x.poster.uid!==c.poster.uid)))return;
  const i=index(c,id),point=document.createElement('div');
  row.append(point);
  try{mountMenu(point,i,p.comments[i]);}
  catch{point.remove();} // An unavailable topic menu must not discard the discussion.
 }
 function prune(){for(const [el,vm]of mounted)if(!el.isConnected){watched.get(vm)?.forEach(stop=>stop());watched.delete(vm);vm.$destroy?.();const point=document.createElement('div');point.className='comment-menu-mount';point.dataset.flowNativeMount='';el.replaceWith(point);mounted.delete(el);}}
 document.addEventListener(COMMAND,event=>{let msg;try{msg=JSON.parse(event.detail);if(typeof msg.id!=='string'||msg.id.length>100||msg.path!==location.pathname)return;const id=check();let data;
  if(msg.op==='author'){
   const uid=id.p.op?.uid || id.p.comments.find(c=>c.floorIndex===0)?.poster?.uid;
   data={uid,pages:id.p.postPageCount};
  }else if(msg.op==='snapshot'){
   const rows=[...document.querySelectorAll('ul.comments>li.content-item')];
   if(rows.some(row=>{const vm=row.querySelector('.comment-menu')?.__vue__;return !vm||id.p.comments[vm.commentArrayIndex]?.commentId!==Number(row.dataset.commentId);}))throw Error('原站菜单尚未就绪');
   template=rows[0]?.querySelector('.comment-menu')?.__vue__;current={key:id.key,array:id.p.comments};active=true;
   for(const c of id.p.comments)index(fields(c),id);for(const row of rows)watch(row.querySelector('.comment-menu').__vue__);
   data={postId:id.p.postId,page:id.p.postPage,pages:id.p.postPageCount,account:id.account,key:id.key,comments:id.p.comments.map(fields),canReply:!!window.__config__.user};
  }else if(msg.op==='register'){
   if(!active||current?.key!==msg.key||!Array.isArray(msg.records)||msg.records.length>5000)throw Error('评论会话已失效');
   for(const input of msg.records){const c=fields(input);if(c.floorIndex===0)throw Error('不能追加主题');index(c,id);}data={registered:msg.records.length};
  }else if(msg.op==='mount'){
   if(!active||current?.key!==msg.key)throw Error('评论会话已失效');prune();let count=0;
   for(const point of document.querySelectorAll('[data-flow-native-mount]')){const row=point.closest('li.content-item'),r=registry.get(row?.dataset.commentId),c=r&&id.p.comments[r.index];
    if(!r||r.floor===0||c?.floorIndex!==r.floor||c.commentId!==Number(row.dataset.commentId)||c.poster.uid!==r.uid)throw Error('评论身份冲突');
    mountMenu(point,r.index,c);count++;
   }
   if(msg.opening)mountOpening(msg.opening,id);
   data={mounted:count};
  }else if(msg.op==='prune'){prune();data={ok:true};}
  else if(msg.op==='reset'){clean();data={reset:true};}else return;
  document.dispatchEvent(new CustomEvent(RESULT,{detail:JSON.stringify({id:msg.id,ok:true,data})}));
 }catch(e){if(msg?.id)document.dispatchEvent(new CustomEvent(RESULT,{detail:JSON.stringify({id:msg.id,ok:false,error:e.message})}));}});
 // Native replies append with setValue, which resets the CM5 caret to the start.
 document.addEventListener('flow-reply-end',event=>{
  const node=event.target,cm=node?.CodeMirror;
  if(!node?.isConnected||!node.matches?.('.nsk-post-wrapper .flow-reply-dock .CodeMirror')||
   cm?.getWrapperElement?.()!==node||cm.getOption('readOnly')||cm.somethingSelected())return;
  cm.setCursor({line:cm.lastLine(),ch:null});
 });
 // Capture before NS handlers: a stale/mutated array must never act on another floor.
 document.addEventListener('click',event=>{
  const menu=event.target.closest?.('[data-flow-native-menu]');if(!menu)return;
  try{
   const id=check(),r=registry.get(menu.dataset.flowNativeMenu),c=r&&id.p.comments[r.index],vm=mounted.get(menu);
   if(!active||!r||c?.commentId!==Number(menu.dataset.flowNativeMenu)||c.floorIndex!==r.floor||c.poster.uid!==r.uid||
    vm?.commentArrayIndex!==r.index||vm.commentId!==c.commentId||(r.floor===0&&id.p.op?.uid!==r.uid))throw Error('评论已变化，请刷新后操作');
  }catch(e){
   event.preventDefault();event.stopImmediatePropagation();menu.setAttribute('title',e.message);
   document.dispatchEvent(new CustomEvent('flow-discussion-undock'));
  }
 },true);
})();
