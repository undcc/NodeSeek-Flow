import {readArchive,saveArchive,closeArchiveParts} from './archive-volumes.mjs';
import {BACKUP_CHUNK_CHARS} from './backup-limits.mjs';
export function configurationControls(document,mount,{send,download,onApplied=()=>{},id=()=>crypto.randomUUID(),settingsPage=false}={}){
 if(!mount)return ()=>{};
 const backupHint='备份设置、常用语、收藏、用户标签、联系人、私信记录、自定义表情、最近查看、完整搜索记录及今日和昨日的浏览时长。导入可仅合并标签或覆盖恢复，按原账号归属处理。';
 mount.innerHTML=`<section class="flow-config"><h2>配置管理</h2><p>${backupHint}</p><div class="flow-config-actions"><button type="button" data-config-action="export">导出备份</button><button type="button" data-config-action="import">导入备份</button></div><button type="button" class="flow-config-danger" data-config-action="reset">恢复默认配置</button><input type="file" multiple accept=".json,.nsfpart,application/json" hidden aria-label="选择备份文件"><p class="flow-config-status" role="status" aria-live="polite"></p><dialog aria-labelledby="flow-config-confirm-title"><h2 id="flow-config-confirm-title">恢复默认配置？</h2><p>将恢复全部设置，高亮配色恢复为默认六色；清空屏蔽词、高亮词、手动屏蔽帖子、AFF 保留名单、常用语和自定义默认汇率。</p><p>评论收藏、用户标签、联系人、私信记录、最近查看、搜索记录、浏览时长和账号登录都会保留。</p><div class="flow-config-actions"><button type="button" data-config-cancel autofocus>取消</button><button type="button" class="flow-config-danger" data-config-confirm>恢复默认</button></div></dialog></section>`;
 if(settingsPage){
  const original=mount.querySelector('.flow-config'),dialog=original.querySelector('dialog'),file=original.querySelector('input'),status=original.querySelector('[role=status]');
  original.classList.add('group');original.innerHTML=`<div class="group-title"><h2>本地备份</h2></div><div class="backup-layout"><div class="setting-row"><div class="setting-copy"><div class="setting-name">导入与导出</div><p class="hint">${backupHint}</p><p class="hint" data-archive-usage aria-live="polite">正在统计私信记录…</p></div><div class="backup-actions"><button class="tool" type="button" data-config-action="export">导出备份</button><button class="save" type="button" data-config-action="import">导入备份</button></div></div><div class="setting-row" id="field-reset"><div class="setting-copy"><div class="setting-name">恢复默认配置</div><span class="hint">恢复全部设置和默认高亮配色，清空屏蔽与高亮规则、AFF 保留名单、常用语及自定义默认汇率。收藏、用户标签、联系人、私信记录、最近查看、搜索记录及浏览时长保留。</span></div><button type="button" class="danger" data-config-action="reset">恢复默认</button></div></div>`;
  dialog.querySelector('[data-config-confirm]').className='danger';original.append(file,status,dialog);
 }
 mount.querySelector('.flow-config').insertAdjacentHTML('beforeend',`<dialog data-config-import-dialog aria-labelledby="flow-config-import-title"><h2 id="flow-config-import-title">选择导入方式</h2><fieldset class="flow-config-modes"><legend>导入方式</legend><label><input type="radio" name="flow-backup-mode" value="merge-tags" checked><span><strong>仅合并标签</strong><small>补入备份中的标签，保留当前标签和来源；同名标签仅补回缺失的来源。收藏、备注及设置不变。</small></span></label><label><input type="radio" name="flow-backup-mode" value="replace"><span><strong>覆盖恢复</strong><small>用备份替换对应数据；备份之后新增的内容可能被覆盖。</small></span></label></fieldset><p class="hint">分卷备份请一次选中全部分卷。</p><div class="flow-config-actions"><button type="button" data-config-import-cancel>取消</button><button type="button" class="flow-config-primary" data-config-import-choose>选择备份文件</button></div></dialog>`);
 const view=mount.querySelector('.flow-config'),status=view.querySelector('[role=status]'),file=view.querySelector('input'),dialog=view.querySelector('dialog'),buttons=[...view.querySelectorAll('button')];
 const importDialog=view.querySelector('[data-config-import-dialog]');
 let busy=false,alive=true,interaction=0,importMode='merge-tags';
 const report=(text,error=false)=>{if(!alive)return;status.textContent=text;status.dataset.error=String(error);};
 const request=async message=>{const reply=await send(message);if(!reply?.ok)throw Error(reply?.error||'未收到保存结果，请重新打开设置查看');return reply.data;};
 const usage=view.querySelector('[data-archive-usage]');
 let readId=0;
 async function refreshUsage(){
  if(!usage)return;
  const serial=++readId;
  try{
   const {conversations,messages,bytes}=await request({type:'configuration:archive-usage'});
   if(!alive||readId!==serial)return;
   if(![conversations,messages,bytes].every(n=>Number.isSafeInteger(n)&&n>=0))throw Error();
   const size=bytes>=1048576?(bytes/1048576).toFixed(2)+' MiB':Math.ceil(bytes/1024)+' KiB';
   usage.textContent='本机全部账号私信 · '+conversations.toLocaleString()+' 个会话 · '+messages.toLocaleString()+' 条消息 · 约 '+size;
   usage.title='按本地私信目录和正文的 UTF-8 大小估算，不含临时分片和旧版本';
  }catch{if(alive&&serial===readId)usage.textContent='暂时无法统计私信占用';}
 }
 let cancelReview=null;
 function reviewPrivate(info){
  return new Promise(resolve=>{
   const box=document.createElement('dialog');
   box.setAttribute('aria-label','确认私信恢复范围');box.dataset.privateReview='';
   box.innerHTML='<h2>恢复备份中的私信？</h2><div data-loss></div><p>保留本机私信只恢复其他数据。覆盖将用备份替换全部账号的私信，无法撤销。</p><div class="flow-config-actions"><button type="button" data-choice="cancel">取消</button><button type="button" data-choice="replace" class="flow-config-danger danger">覆盖私信</button><button type="button" data-choice="keep" class="flow-config-primary save" autofocus>保留本机私信</button></div>';
   for(const a of info.accounts){
    const row=document.createElement('p');
    const changes=[];
    if(a.conversations)changes.push('移除 '+a.conversations+' 个会话');
    if(a.messages)changes.push('移除 '+a.messages+' 条消息');
    if(a.changed)changes.push('改写 '+a.changed+' 条消息');
    if(a.history)changes.push('移除 '+a.history+' 项历史版本或冲突记录');
    if(a.tasks)changes.push('移除或替换 '+a.tasks+' 条找回任务记录');
    if(a.seen)changes.push('移除 '+a.seen+' 条原站已见联系人记录');
    row.textContent=a.site.replace('https://','')+' · UID '+a.account+(a.removed?'（移除该账号的本地私信数据）':'')+'，将'+changes.join('，');
    box.querySelector('[data-loss]').append(row);
   }
   const finish=value=>{cancelReview=null;box.close?.();box.remove();resolve(value);};
   cancelReview=()=>finish('cancel');
   box.addEventListener('cancel',e=>{e.preventDefault();finish('cancel');});
   box.addEventListener('click',e=>{if(e.target.dataset.choice)finish(e.target.dataset.choice);});
   view.append(box);
   try{box.showModal();box.querySelector('[data-choice=keep]').focus();}
   catch{finish('cancel');}
  });
 }
 async function perform(kind,text){
  if(busy)return;interaction++;busy=true;buttons.forEach(b=>b.disabled=true);view.setAttribute('aria-busy','true');report(kind==='export'?'正在导出…':'正在保存…');
  let upload,downloadId;
  try{
   let payload=kind==='import'?{text,mode:importMode}:{};
   if(kind==='import'&&text.length>BACKUP_CHUNK_CHARS){
    const started=await request({type:'configuration:upload-start'});upload=started.transfer;let part=0;
    for(let at=0;at<text.length;){let end=Math.min(text.length,at+BACKUP_CHUNK_CHARS);if(end<text.length&&/[\uD800-\uDBFF]/.test(text[end-1]))end++;
     await request({type:'configuration:upload-chunk',transfer:started.transfer,part:part++,text:text.slice(at,end)});at=end;report('正在传输备份 '+Math.round(at/text.length*100)+'%…');}
    payload={transfer:started.transfer,mode:importMode};report('正在校验和恢复备份…');
   }
   const message={type:'configuration:'+kind,...(kind==='export'?{}:{id:id()}),...payload};
   let result=await request(message);
   while(result?.privateReview){
    if(!alive)return;
    report('请核对私信恢复范围');
    const choice=await reviewPrivate(result.privateReview);
    if(!alive||choice==='cancel'){report('已取消恢复');return;}
    message.privateChoice=choice;message.privateToken=result.privateReview.token;
    report('正在重新核对并恢复备份…');
    result=await request(message);
   }
   if(kind==='export'){
    const filename='nodeseek-flow-backup-'+result.exportedAt.replace(/[:.]/g,'-')+'.json';let output;
    if(result.transfer){downloadId=result.transfer;const chunks=[];for(let part=0;part<result.parts;part++){chunks.push((await request({type:'configuration:download',transfer:result.transfer,part})).text);report('正在导出备份 '+Math.round((part+1)/result.parts*100)+'%…');}output=chunks.join('');}
    else output=JSON.stringify(result);
    if(result.bytes!=null&&new Blob([output]).size!==result.bytes)throw Error('备份分段不完整');
    const count=await saveArchive(document,output,filename,'backup',download,()=>alive);
    report(count>1?'已发起 '+count+' 个分卷下载。':'备份已导出（'+(new Blob([output]).size/1048576).toFixed(2)+' MiB）。');
   }else{report(kind==='reset'?'已恢复默认配置，自定义规则已清空。':result?.mode==='merge-tags'?`标签合并完成：新增 ${result.addedTags} 个标签，补回 ${result.restoredSources} 条来源。请刷新 NodeSeek 页面。`:result?.full?(message.privateChoice==='keep'?'已保留本机私信，其他数据已导入。':'完整备份已导入。')+'请刷新已打开的 NodeSeek 页面后继续编辑。':'配置已导入。');upload=null;await onApplied(result);if(alive&&result?.full)void refreshUsage();}
  }catch(error){report(error.message,true);}
  finally{
   if(downloadId)await request({type:'configuration:download-end',transfer:downloadId}).catch(()=>{});
   if(upload)await request({type:'configuration:upload-end',transfer:upload}).catch(()=>{});
   busy=false;if(alive){buttons.forEach(b=>b.disabled=false);view.removeAttribute('aria-busy');}}
 }
 view.querySelector('[data-config-action=export]').addEventListener('click',()=>void perform('export'));
 view.querySelector('[data-config-action=import]').addEventListener('click',()=>{if(!busy){interaction++;importDialog.querySelector('[value=merge-tags]').checked=true;importDialog.showModal();}});
 importDialog.querySelector('[data-config-import-cancel]').addEventListener('click',()=>importDialog.close());
 importDialog.querySelector('[data-config-import-choose]').addEventListener('click',()=>{if(busy)return;importMode=importDialog.querySelector(':checked').value;importDialog.close();file.click();});
 view.querySelector('[data-config-action=reset]').addEventListener('click',()=>{if(!busy){interaction++;dialog.showModal();}});
 view.querySelector('[data-config-cancel]').addEventListener('click',()=>dialog.close());
 view.querySelector('[data-config-confirm]').addEventListener('click',()=>{dialog.close();void perform('reset');});
 file.addEventListener('change',async()=>{
  const files=Array.from(file.files||[]);file.value='';if(!files.length||busy)return;
  report('正在核对备份…');
  // File reading belongs to the same busy period; a second selection cannot race.
  busy=true;buttons.forEach(b=>b.disabled=true);interaction++;
  try{const text=await readArchive(files,'backup',()=>alive);busy=false;if(alive)await perform('import',text);}
  catch(error){busy=false;report('读取备份文件失败：'+error.message,true);}
  finally{if(alive&&!busy)buttons.forEach(b=>b.disabled=false);}
 });
 const initial=interaction;
 void request({type:'configuration:status'}).then(receipt=>{if(interaction!==initial||!receipt)return;report(receipt.success?(receipt.kind==='reset'?'上次已恢复默认配置。':receipt.mode==='merge-tags'?'上次标签已合并，请刷新 NodeSeek 页面。':receipt.full?'上次完整备份已导入，请刷新 NodeSeek 页面。':'上次配置已导入。'):'上次操作未完成，原配置已恢复。',!receipt.success);}).catch(error=>{if(interaction===initial)report(error.message,true);});
 void refreshUsage();
 return ()=>{alive=false;cancelReview?.();closeArchiveParts(document);if(dialog.open)dialog.close();if(importDialog.open)importDialog.close();};
}

export function configurationDownload(window,text,filename){
 const blob=new window.Blob([text],{type:'application/json'}),url=window.URL.createObjectURL(blob),link=window.document.createElement('a');
 link.href=url;link.download=filename;link.hidden=true;window.document.body.append(link);
 try{link.click();}finally{link.remove();window.setTimeout(()=>window.URL.revokeObjectURL(url),1000);}
}
