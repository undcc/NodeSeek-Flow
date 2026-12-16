import {cloneValue} from './clone.mjs';
import {pmBlockEnd} from './../src/message-archive-value.mjs';
import {messageArchiveGM} from './../src/message-archive-gm.mjs';
export function userscriptMessages(gm,prefix='nsf-us-v1:'){return messageArchiveGM(gm,{prefix:prefix+'private-messages:'});}
export function flowEvent(){
 const listeners=new Set();
 return {addListener:fn=>listeners.add(fn),removeListener:fn=>listeners.delete(fn),hasListener:fn=>listeners.has(fn),
  emit:(...args)=>{for(const fn of [...listeners])fn(...args);},listeners:()=>[...listeners]};
}

export function userscriptStorage(gm,{prefix='nsf-us-v1:',changed=flowEvent()}={}){
 const root=prefix+'local',clone=value=>value===undefined?undefined:cloneValue(value);
 const durationKey='flowBrowsingTimeV1',durationRoot=prefix+'browsing-time';
 const check=value=>{if(!value||value.schema!==1||!value.data||typeof value.data!=='object'||Array.isArray(value.data))throw Error('油猴存储格式不受支持，请保留数据');return value.data;};
 const read=async()=>{const raw=await gm.getValue(root);return raw===undefined?{}:check(raw);};
 const select=(all,keys)=>keys===null||keys===undefined?clone(all):Object.fromEntries((typeof keys==='string'?[keys]:Array.isArray(keys)?keys:Object.keys(keys)).filter(k=>Object.hasOwn(all,k)||!Array.isArray(keys)&&typeof keys==='object').map(k=>[k,clone(Object.hasOwn(all,k)?all[k]:keys[k])]));
 let tail=Promise.resolve();
 const serial=fn=>{const next=tail.then(fn);tail=next.catch(()=>{});return next;};
 const listener=gm.addValueChangeListener(root,(_key,oldValue,newValue)=>{
  try{const before=oldValue===undefined?{}:check(oldValue),after=newValue===undefined?{}:check(newValue),changes={};
   for(const key of new Set([...Object.keys(before),...Object.keys(after)]))if(JSON.stringify(before[key])!==JSON.stringify(after[key]))changes[key]={oldValue:clone(before[key]),newValue:clone(after[key])};
   if(Object.keys(changes).length)changed.emit(changes,'local');
  }catch{changed.emit({flowUserscriptStorageError:{newValue:true}},'local');}
 });
 const durationListener=gm.addValueChangeListener(durationRoot,(_key,oldValue,newValue)=>{changed.emit({[durationKey]:{oldValue:clone(oldValue),newValue:clone(newValue)}},'local');});
 const local={get:async keys=>{
  if(keys===durationKey){const value=await gm.getValue(durationRoot);return value===undefined?{}:{[durationKey]:clone(value)};}
  const all=await read(),wants=keys==null||(Array.isArray(keys)?keys.includes(durationKey):typeof keys==='object'&&Object.hasOwn(keys,durationKey));
  if(wants){const value=await gm.getValue(durationRoot);if(value!==undefined)all[durationKey]=value;}
  return select(all,keys);
 },set:patch=>serial(async()=>{
  if(!patch||typeof patch!=='object'||Array.isArray(patch))throw Error('存储写入无效');
  const shared=Object.fromEntries(Object.entries(patch).filter(([key])=>key!==durationKey));
  if(Object.keys(shared).length){const data={...await read(),...clone(shared)};await gm.setValue(root,{schema:1,data});const actual=await read();for(const key of Object.keys(shared))if(JSON.stringify(actual[key])!==JSON.stringify(shared[key]))throw Error('油猴数据写入校验失败');}
  if(Object.hasOwn(patch,durationKey)){await gm.setValue(durationRoot,clone(patch[durationKey]));if(JSON.stringify(await gm.getValue(durationRoot))!==JSON.stringify(patch[durationKey]))throw Error('油猴数据写入校验失败');}
 }),remove:keys=>serial(async()=>{const list=typeof keys==='string'?[keys]:keys,shared=list.filter(key=>key!==durationKey);if(shared.length){const data=await read();for(const key of shared)delete data[key];await gm.setValue(root,{schema:1,data});}if(list.includes(durationKey))await gm.deleteValue(durationRoot);})};
 let memory={};
 const session={get:async keys=>select(memory,keys),set:async patch=>{const changes={};for(const [key,value]of Object.entries(patch)){changes[key]={oldValue:clone(memory[key]),newValue:clone(value)};memory[key]=clone(value);}changed.emit(changes,'session');},remove:async keys=>{for(const k of typeof keys==='string'?[keys]:keys)delete memory[k];}};
 return {local,session,onChanged:changed,dispose:()=>{memory={};gm.removeValueChangeListener(listener);gm.removeValueChangeListener(durationListener);}};
}

// A single broker owns these stores; the forum cannot access GM values.
export function userscriptBodies(gm,prefix='nsf-us-v1:'){
 const root=prefix+'bodies';
 let tail=Promise.resolve();
 const serial=fn=>{const next=tail.then(fn);tail=next.catch(()=>{});return next;};
 const read=async()=>{const raw=await gm.getValue(root);if(raw===undefined)return [];if(raw.schema!==1||!Array.isArray(raw.items))throw Error('收藏正文格式不受支持');return cloneValue(raw.items);};
 const replace=async items=>{await gm.setValue(root,{schema:1,items:cloneValue(items)});if(JSON.stringify(await read())!==JSON.stringify(items))throw Error('收藏正文写入校验失败');};
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 return {all:()=>serial(read),replace:items=>serial(()=>replace(items)),get:key=>serial(async()=>(await read()).find(x=>same(x.key,key))?.data),
  put:(key,data)=>serial(async()=>{const items=(await read()).filter(x=>!same(x.key,key));items.push({key,data});await replace(items);}),
  remove:key=>serial(async()=>replace((await read()).filter(x=>!same(x.key,key)))),
  prune:(scope,live)=>serial(async()=>replace((await read()).filter(x=>x.key[0]!==scope||live.has(x.key[1]+':'+x.key[2]))))};
}

export function userscriptCredentials(gm,prefix='nsf-us-v1:'){
 const key=scope=>prefix+'nodeimage-credential:'+scope;
 return {get:scope=>gm.getValue(key(scope)),put:async(scope,value)=>{
  await gm.setValue(key(scope),value);
  if(JSON.stringify(await gm.getValue(key(scope)))!==JSON.stringify(value))throw Error('NodeImage credential storage unavailable');
 },remove:scope=>gm.deleteValue(key(scope))};
}

export function userscriptJournal(gm,prefix='nsf-us-v1:'){
 const key=k=>prefix+'journal:'+k;
 const block=(id,i)=>key('rollback:'+id+':'+i);
 const chunkChars=131072;
 const parts=ref=>ref.version===1?Math.ceil(ref.chars/chunkChars):ref.parts;
 function reference(record){
  const ref=record?.messageBlocks;
  if(ref===undefined)return null;
  if(![1,2].includes(ref?.version)||typeof ref.id!=='string'||!/^[a-f0-9-]{36}$/.test(ref.id)||!Number.isSafeInteger(ref.chars)||ref.chars<1||ref.chars>536870888)throw Error('私信恢复记录异常，请保留数据');
  const count=parts(ref);
  if(!Number.isSafeInteger(count)||count<Math.ceil(ref.chars/chunkChars)||count>Math.ceil(ref.chars/(chunkChars-1)))throw Error('私信恢复分段数量无效');
  return ref;
 }
 async function get(k){
  const v=await gm.getValue(key(k)),ref=k==='active'?reference(v):null;
  if(!ref)return v;
  const chunks=[];let left=ref.chars;
  for(let i=0;i<parts(ref);i++){
   const part=await gm.getValue(block(ref.id,i));
   const expected=Math.min(chunkChars,left);
   if(typeof part!=='string'||(part.length!==expected&&!(ref.version===2&&left>chunkChars&&part.length===chunkChars-1)))throw Error('私信恢复分段缺失，请保留数据');
   chunks.push(part);left-=part.length;
  }
  if(left!==0)throw Error('私信恢复分段不完整，请保留数据');
  const {messageBlocks,...rest}=v;
  return {...rest,privateMessages:JSON.parse(chunks.join(''))};
 }
 async function set(k,v){
  if(k==='active'&&v?.privateMessages?.length){
   const {privateMessages,...rest}=v;
   const prior=reference(await gm.getValue(key(k)));
   // Only the search write intent changes within a restore.
   if(prior&&prior.id===v.id)return gm.setValue(key(k),{...rest,messageBlocks:prior});
   const text=JSON.stringify(privateMessages);
   if(text.length>chunkChars){
    const ref=reference({messageBlocks:{version:1,id:v.id,chars:text.length}});
    if(prior)throw Error('上次恢复尚未完成，请保留数据');
    let created=0;
    try{
     for(let at=0;at<text.length;){
      const end=pmBlockEnd(text,at,chunkChars);
      if(end<text.length&&end-at<chunkChars)ref.version=2;
      const name=block(ref.id,created++),part=text.slice(at,end);at=end;
      await gm.setValue(name,part);
      if(await gm.getValue(name)!==part)throw Error('私信恢复分段写入失败，请检查本地存储空间');
     }
     if(ref.version===2)ref.parts=created;
     await gm.setValue(key(k),{...rest,messageBlocks:ref});
     return;
    }catch(error){
     try{
      if(await gm.getValue(key(k))===undefined){
       for(let i=0;i<created;i++)await gm.deleteValue(block(ref.id,i));
      }
     }catch{}
     throw error;
    }
   }
  }
  await gm.setValue(key(k),v);
  if(k.startsWith('chunk:')&&(await gm.getValue(key(k)))?.text!==v.text)throw Error('备份分段写入失败，请检查本地存储空间');
 }
 async function remove(k){
  const ref=k==='active'?reference(await gm.getValue(key(k))):null;
  await gm.deleteValue(key(k));
  if(ref){
   if(await gm.getValue(key(k))!==undefined)throw Error('恢复记录未释放');
   for(let i=0;i<parts(ref);i++)await gm.deleteValue(block(ref.id,i)).catch(()=>{});
  }
 }
 return {get,set,remove,prune:async now=>{
  const current=reference(await gm.getValue(key('active')));
  for(const k of await gm.listValues())if(k.startsWith(key(''))&&k!==key('active')){
   if(k.startsWith(key('rollback:'))){
    if(!current||!k.startsWith(key('rollback:'+current.id+':')))await gm.deleteValue(k);
   }else if((await gm.getValue(k))?.expires<now)await gm.deleteValue(k);
  }
 }};
}
