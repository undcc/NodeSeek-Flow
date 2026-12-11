export function tqAccessClient(chrome){
 if(chrome.runtime.id==='nodeseek-flow-userscript'||!/^(?:chrome|moz)-extension:\/\//.test(chrome.runtime.getURL('')))return null;
 let granted=false,generation=0;
 const send=m=>{try{return chrome.runtime.sendMessage(m).then(r=>{if(!r?.ok)throw Error(r?.error||'无法检查 TQ 网站权限，请重试。');return r.data;});}catch(error){return Promise.reject(error);}};
 function refresh(){
  const current=++generation;
  return send({type:'tq:access'}).then(r=>{if(current===generation)granted=r.granted===true;},()=>{if(current===generation)granted=false;});
 }
 return {refresh,prepare(url){
  if(!url.startsWith('https://tcpquality.ibsgss.uk/')||granted)return null;
  const current=++generation;
  return send({type:'tq:request',url}).then(result=>{if(current===generation)granted=result.granted===true||result.ready===true;return result;});
 }};
}
