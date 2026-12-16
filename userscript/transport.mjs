export async function userscriptTransport(gm,{id=crypto.randomUUID(),metadata,cryptoApi=crypto,prefix='nsf-us-v1:',pollMs=1500,timeoutMs=35000,canCollect=()=>false}={}){
 const subtle=cryptoApi.subtle,encoder=new TextEncoder(),decoder=new TextDecoder();
 const pair=await subtle.generateKey({name:'ECDH',namedCurve:'P-256'},false,['deriveKey']);
 const publicKey=await subtle.exportKey('jwk',pair.publicKey),peerKey=prefix+'peer:'+id;
 const b64=bytes=>{let out='';for(let at=0;at<bytes.length;at+=16384){const chunk=[];for(let i=at;i<Math.min(at+16384,bytes.length);i++)chunk.push(bytes[i]);out+=String.fromCharCode(...chunk);}return btoa(out);};
 const un64=text=>{const value=atob(text),out=new Uint8Array(value.length);for(let i=0;i<value.length;i++)out[i]=value.charCodeAt(i);return out;};
 const pending=new Map(),handling=new Set(),keys=new Map();let handler,closed=false,paused=false,scanning=false,rescan=false,collecting=false,epoch=0;
 const publish=()=>closed?Promise.resolve():gm.setValue(peerKey,{id,publicKey,...metadata(),seen:Date.now()});
 await publish();
 async function peers(){return (await Promise.all((await gm.listValues()).filter(k=>k.startsWith(prefix+'peer:')).map(k=>gm.getValue(k)))).filter(p=>p?.publicKey&&p.seen>Date.now()-60000);}
 async function peer(other,active){
  // Wait only for registration visibility. Never replay a handler.
  for(const delay of active?[0,25,75,150]:[0]){
   if(delay)await new Promise(resolve=>setTimeout(resolve,delay));
   if(active&&!active())break;
   let p;
   try{p=await gm.getValue(prefix+'peer:'+other);}catch(error){if(!active||delay===150)throw error;continue;}
   if(p==null)continue;
   if(p.id!==other||!p.publicKey||!Number.isFinite(p.seen)||p.seen<Date.now()-60000)break;
   return p;
  }
  throw Error('目标页面已关闭，请重新打开');
 }
 async function keyFor(other,registration){const p=registration||await peer(other),fingerprint=JSON.stringify(p.publicKey),cached=keys.get(other);if(cached?.fingerprint===fingerprint)return cached.key;
  let pub,key;try{pub=await subtle.importKey('jwk',p.publicKey,{name:'ECDH',namedCurve:'P-256'},false,[]);}catch(e){throw Error('通信公钥无效：'+e.message);}
  try{key=await subtle.deriveKey({name:'ECDH',public:pub},pair.privateKey,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);}catch(e){throw Error('通信密钥不可用：'+e.message);}keys.set(other,{fingerprint,key});return key;
 }
 async function send(to,payload,lifetime=timeoutMs){
  if(closed||paused)throw Error('页面已关闭或挂起');
  const nonce=cryptoApi.randomUUID(),iv=cryptoApi.getRandomValues(new Uint8Array(12)),aad=encoder.encode(id+'|'+to+'|'+nonce);
  const bytes=encoder.encode(JSON.stringify(payload));if(bytes.length>96*1024*1024)throw Error('消息过大');
  const cipher=await subtle.encrypt({name:'AES-GCM',iv,additionalData:aad},await keyFor(to),bytes);
  if(closed||paused)throw Error('页面已关闭或挂起');
  await gm.setValue(prefix+'mail:'+to+':'+nonce,{from:id,to,nonce,iv:b64(iv),cipher:b64(new Uint8Array(cipher)),expires:Date.now()+lifetime+10000});
  await gm.setValue(prefix+'wake:'+to,nonce);
 }
 async function scan(){
  if(closed||paused)return;
  if(scanning){rescan=true;return;}
  scanning=true;rescan=false;
  const generation=epoch;
  try{for(const k of await gm.listValues())if(k.startsWith(prefix+'mail:'+id+':')&&!handling.has(k)){
   if(closed||paused||generation!==epoch)break;
   handling.add(k);void (async()=>{
    try{const m=await gm.getValue(k);
     const active=()=>!closed&&!paused&&generation===epoch&&m?.expires>Date.now();
     if(!active()||m.to!==id||typeof m.from!=='string'||k!==prefix+'mail:'+id+':'+m.nonce)return;
     const sender=await peer(m.from,active);
     const bytes=await subtle.decrypt({name:'AES-GCM',iv:un64(m.iv),additionalData:encoder.encode(m.from+'|'+id+'|'+m.nonce)},await keyFor(m.from,sender),un64(m.cipher));
     if(!active())return;
     const payload=JSON.parse(decoder.decode(bytes));
     if(payload.reply){const item=pending.get(payload.reply);if(item&&item.to===m.from){pending.delete(payload.reply);clearTimeout(item.timer);payload.error?item.reject(Error(payload.error)):item.resolve(payload.value);}return;}
     if(closed||paused||!handler||typeof payload.request!=='string')return;
     const current=await peer(m.from,active);
     if(!active()||JSON.stringify(current.publicKey)!==JSON.stringify(sender.publicKey))return;
     try{const value=await handler(payload.value,current);await send(m.from,{reply:payload.request,value});}
     catch(error){await send(m.from,{reply:payload.request,error:String(error.message).slice(0,180)});}
    }catch{/* Invalid or expired ciphertext is never dispatched. */}
    finally{await gm.deleteValue(k);handling.delete(k);}
   })();
  }}finally{scanning=false;if(rescan&&!closed&&!paused)void scan();}
 }
 let listener,interval,heartbeat;
 async function collect(){
  if(closed||paused||collecting||!canCollect())return;
  collecting=true;
  try{for(const k of await gm.listValues()){
   if(closed||paused||!canCollect())return;
   if(![prefix+'mail:',prefix+'peer:',prefix+'open:'].some(p=>k.startsWith(p)))continue;
   const item=await gm.getValue(k);
   if(closed||paused||!canCollect())return;
   if(item?.expires<Date.now()||k.startsWith(prefix+'peer:')&&item?.seen<Date.now()-300000){
    await gm.deleteValue(k);
    if(!closed&&!paused&&canCollect()&&k.startsWith(prefix+'peer:'))await gm.deleteValue(prefix+'wake:'+item.id);
   }
  }}finally{collecting=false;}
 }
 function start(){listener=gm.addValueChangeListener(prefix+'wake:'+id,()=>void scan());interval=setInterval(()=>void scan(),pollMs);heartbeat=setInterval(()=>{void publish().catch(()=>{});void collect().catch(()=>{});},15000);}
 function stop(){epoch++;clearInterval(interval);clearInterval(heartbeat);gm.removeValueChangeListener(listener);for(const p of pending.values()){clearTimeout(p.timer);p.reject(Error('页面已关闭或挂起'));}pending.clear();}
 start();
 void collect().catch(()=>{});
 const call=(to,value,{timeoutMs:limit=timeoutMs}={})=>new Promise((resolve,reject)=>{
  const request=cryptoApi.randomUUID(),timer=setTimeout(()=>{pending.delete(request);reject(Error('后台响应超时，请保留数据并刷新页面重试'));},limit);
  pending.set(request,{to,resolve,reject,timer});void send(to,{request,value},limit).catch(error=>{clearTimeout(timer);pending.delete(request);reject(error);});
 });
 return {id,call,peers,publish,collect,onMessage:fn=>{handler=fn;void scan();},pause:async()=>{paused=true;stop();await publish();},resume:async()=>{if(closed||!paused)return;paused=false;await publish();start();void scan();},close:async()=>{closed=true;stop();keys.clear();await gm.deleteValue(peerKey);await gm.deleteValue(prefix+'wake:'+id);}};
}
