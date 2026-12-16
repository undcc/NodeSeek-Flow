// Account-scoped UI receipts only. Never rewrite saved content or preferences.
export function firstActionHintsStore(storage){
  let queue=Promise.resolve();
  async function claim(kind,scope){
    if(!['blocked','bookmark','recovery'].includes(kind)||!/^https:\/\/(?:www\.)?nodeseek\.com\|(?:guest|[1-9]\d{0,15})$/.test(scope)||kind!=='blocked'&&scope.endsWith('|guest'))throw Error('提示来源无效');
    const key='flowFirstActionHintV1:'+kind+':'+scope,raw=(await storage.get(key))[key];
    if(raw===true)return {show:false};
    if(raw!==undefined)throw Error('提示记录无法读取，原记录已保留');
    await storage.set({[key]:true});
    return {show:true};
  }
  return (kind,scope)=>{const job=queue.then(()=>claim(kind,scope));queue=job.catch(()=>{});return job;};
}
