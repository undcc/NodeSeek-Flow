import {BACKUP_FILE_LIMIT,BACKUP_SET_LIMIT} from './backup-limits.mjs';

const volumeBytes=60*1024*1024;
const volumeTag='nodeseek-flow-volume';
const volumeHash=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
export async function archiveParts(text,kind){
 const raw=new Blob([text]);
 if(raw.size>BACKUP_SET_LIMIT)throw Error('本次备份超过 256 MiB 分卷处理上限，原数据已保留');
 if(raw.size<=BACKUP_FILE_LIMIT)return [];
 const bytes=new Uint8Array(await raw.arrayBuffer()),id=await volumeHash(bytes),count=Math.ceil(bytes.length/volumeBytes),parts=[];
 for(let index=0;index<count;index++){
  const chunk=bytes.subarray(index*volumeBytes,(index+1)*volumeBytes);
  const header={format:volumeTag,version:1,kind,id,total:bytes.length,count,index,sha256:await volumeHash(chunk)};
  parts.push({suffix:'.'+id.slice(0,10)+'.'+(index+1)+'-of-'+count+'.nsfpart',blob:new Blob([JSON.stringify(header)+'\n',chunk],{type:'application/octet-stream'})});
 }
 return parts;
}
export async function readArchive(files,kind,active=()=>true){
 const first=files[0],count=files.length;
 if(!first||count>Math.ceil(BACKUP_SET_LIMIT/volumeBytes))throw Error('请选择一份 JSON 或同一组全部分卷');
 if(files.some(f=>f.size>BACKUP_FILE_LIMIT))throw Error('单个备份文件超过 64 MiB');
 if(count===1){
  if(/\.nsfpart$/i.test(first.name))throw Error('缺少分卷，请同时选择全部分卷');
  return first.text();
 }
 if(!files.every(f=>/\.nsfpart$/i.test(f.name)))throw Error('请选择同一组分卷，不能混入其他文件');
 let id,bytes;
 const seen=new Set();
 for(const file of files){
  if(!active())throw Error('已取消导入');
  const prefix=new Uint8Array(await file.slice(0,512).arrayBuffer()),end=prefix.indexOf(10);
  let h;
  try{if(end>0)h=JSON.parse(new TextDecoder().decode(prefix.subarray(0,end)));}catch{}
  if(h?.format!==volumeTag||h.version!==1||h.kind!==kind||typeof h.id!=='string'||!/^[0-9a-f]{64}$/.test(h.id))throw Error('分卷类型或版本不匹配');
  const {index,total}=h;
  if(!Number.isSafeInteger(total)||total<=BACKUP_FILE_LIMIT||total>BACKUP_SET_LIMIT||h.count!==count||Math.ceil(total/volumeBytes)!==count||!Number.isInteger(index)||index<0||index>=count)throw Error('分卷不完整，请同时选择全部分卷');
  if(seen.has(index)||bytes&&(id!==h.id||bytes.length!==total))throw Error('分卷重复或来自不同备份');
  const start=index*volumeBytes;
  if(file.size-end-1!==Math.min(volumeBytes,total-start))throw Error('分卷长度错误');
  const chunk=new Uint8Array(await file.slice(end+1).arrayBuffer());
  if(await volumeHash(chunk)!==h.sha256)throw Error('分卷校验失败，请重新下载');
  id=h.id;bytes??=new Uint8Array(total);bytes.set(chunk,start);seen.add(index);
 }
 if(await volumeHash(bytes)!==id)throw Error('整份备份校验失败');
 return new TextDecoder('utf-8',{fatal:true}).decode(bytes);
}

const archiveWindows=new WeakMap();
export function closeArchiveParts(doc){archiveWindows.get(doc)?.();}
export async function saveArchive(doc,text,name,kind,single,active){
 const parts=await archiveParts(text,kind);
 if(!active())return 0;
 if(!parts.length){await single(text,name);return 1;}
 closeArchiveParts(doc);
 const win=doc.defaultView,dialog=doc.createElement('dialog'),links=[];
 dialog.setAttribute('aria-label','分卷下载');
 dialog.style.cssText='background:var(--flow-panel,Canvas);color:var(--flow-text,CanvasText);border:1px solid #94a3b8;border-radius:10px;padding:20px;width:min(360px,90vw);margin:auto';
 const note=doc.createElement('p');
 note.textContent='已发起 '+parts.length+' 个分卷下载。如有遗漏，点击对应分卷补下。导入时请同时选择全部分卷。';
 dialog.append(note);
 const close=()=>{
  if(archiveWindows.get(doc)!==close)return;
  archiveWindows.delete(doc);win.removeEventListener('pagehide',close);
  dialog.remove();win.setTimeout(()=>links.forEach(a=>win.URL.revokeObjectURL(a.href)),30000);
 };
 archiveWindows.set(doc,close);
 try{
  parts.forEach(({suffix,blob},i)=>{
   const a=doc.createElement('a');
   a.download=name.replace(/\.json$/i,'')+suffix;a.href=win.URL.createObjectURL(blob);
   a.textContent='下载第 '+(i+1)+' 卷 · '+(blob.size/1048576).toFixed(1)+' MiB';
   a.style.cssText='display:block;padding:6px 0;text-decoration:underline;color:inherit';
   links.push(a);dialog.append(a);
  });
  const done=doc.createElement('button');done.type='button';done.textContent='关闭';done.onclick=()=>dialog.close();
  dialog.append(done);dialog.addEventListener('close',close,{once:true});win.addEventListener('pagehide',close);
  doc.body.append(dialog);dialog.showModal();
  for(const link of links)link.click();
  return links.length;
 }catch(e){close();throw e;}
}
