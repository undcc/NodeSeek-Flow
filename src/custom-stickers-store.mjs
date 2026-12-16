import {CUSTOM_STICKERS_KEY,CUSTOM_STICKERS_LIMIT,customStickerEntry,customStickersState} from './custom-stickers-core.mjs';
export function customStickersStore(storage){
 let queue=Promise.resolve();
 async function run(op,scope,message,current){
  if(!['get','add','remove'].includes(op)||!/^https:\/\/(?:www\.)?nodeseek\.com\|[1-9]\d{0,15}$/.test(scope))throw Error('stickers_scope');
  const state=customStickersState((await storage.get(CUSTOM_STICKERS_KEY))[CUSTOM_STICKERS_KEY]);
  const entries=state.scopes[scope]||[];
  if(op==='get')return {revision:state.revision,entries};
  if(op==='add'){
   const entry=customStickerEntry(message.entry),existing=entries.find(e=>e.id===entry.id);
   if(existing){if(JSON.stringify(existing)!==JSON.stringify(entry))throw Error('stickers_conflict');return {revision:state.revision,entries};}
   if(entries.length>=CUSTOM_STICKERS_LIMIT)throw Error('stickers_capacity');
   state.scopes[scope]=[entry,...entries];
  }else{
   if(!Array.isArray(message.ids)||!message.ids.length||message.ids.length>CUSTOM_STICKERS_LIMIT||message.ids.some(id=>typeof id!=='string'))throw Error('stickers_data');
   state.scopes[scope]=entries.filter(e=>!message.ids.includes(e.id));
  }
  if(!await current())throw Error('stickers_expired');
  if(!Number.isSafeInteger(++state.revision))throw Error('stickers_data');
  await storage.set({[CUSTOM_STICKERS_KEY]:state});return {revision:state.revision,entries:state.scopes[scope]};
 }
 return {dispatch(op,scope,message={},current=()=>true){const result=queue.then(()=>run(op,scope,message,current));queue=result.catch(()=>{});return result;}};
}
