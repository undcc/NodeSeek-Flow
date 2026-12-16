export function messageArchiveDB(factory){
 let opening;
 const open=()=>opening??=new Promise((resolve,reject)=>{const q=factory.open('flowPrivateMessagesV1',1);q.onupgradeneeded=()=>q.result.createObjectStore('records');q.onerror=()=>{opening=null;reject(q.error);};q.onsuccess=()=>{q.result.onversionchange=()=>{q.result.close();opening=null;};resolve(q.result);};});
 async function transact(mode,fn){const db=await open();return new Promise((resolve,reject)=>{const tx=db.transaction('records',mode);let result;try{result=fn(tx.objectStore('records'));}catch(e){tx.abort();reject(e);return;}tx.oncomplete=()=>resolve(typeof result==='function'?result():result?.result);tx.onabort=()=>reject(tx.error||Error('私信保存失败'));});}
 function putBatch(store,items,start=0){
  let last;
  const end=Math.min(start+128,items.length);
  for(let i=start;i<end;i++)last=store.put(items[i].data,items[i].key);
  // Continue from a request callback to keep a single rollback boundary.
  if(end<items.length)last.onsuccess=()=>{
   try{putBatch(store,items,end);}catch{store.transaction.abort();}
  };
 }
 return {get:key=>transact('readonly',s=>s.get(key)),atomic:items=>transact('readwrite',s=>putBatch(s,items)),
  getMany:keys=>transact('readonly',s=>{const reads=keys.map(k=>s.get(k));return ()=>reads.map(q=>q.result);}),
  keys:prefix=>transact('readonly',s=>{const q=s.getAllKeys();return ()=>q.result.filter(k=>String(k).startsWith(prefix));}),
  removeMany:keys=>transact('readwrite',s=>{for(const key of keys)s.delete(key);}),
  all:prefix=>transact('readonly',s=>{const items=[],q=s.openCursor();q.onsuccess=()=>{const c=q.result;if(c){if(!prefix||String(c.key).startsWith(prefix))items.push({key:c.key,data:c.value});c.continue();}};return ()=>items;}),
  replace:items=>transact('readwrite',s=>{s.clear();for(const {key,data}of items)s.put(data,key);}),remove:key=>transact('readwrite',s=>s.delete(key))};
}
