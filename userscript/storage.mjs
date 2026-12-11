import {cloneValue} from './clone.mjs';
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
 return {get:k=>gm.getValue(key(k)),set:(k,v)=>gm.setValue(key(k),v),remove:k=>gm.deleteValue(key(k)),prune:async now=>{
  for(const k of await gm.listValues())if(k.startsWith(prefix+'journal:')&&k!==key('active')){const v=await gm.getValue(k);if(v?.expires<now)await gm.deleteValue(k);}
 }};
}
