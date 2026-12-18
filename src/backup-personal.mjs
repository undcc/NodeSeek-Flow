import {CUSTOM_STICKERS_KEY,customStickersState} from './custom-stickers-core.mjs';
import {SEARCH_RECORDS_KEY,searchRecordsState} from './search-records-core.mjs';
import {configurationObject} from './configuration-rules.mjs';
import {tagPerson,tagStoredEntry,USER_TAGS_MAX_USERS} from './user-tags-core.mjs';
import {bookmarkFields} from './comment-bookmarks-store.mjs';
import {cbCheckSnapshot} from './bookmark-snapshot.mjs';
import {recentEntry,RECENT_HISTORY_LIMIT} from './recent-history-core.mjs';
import {messageArchiveBackupParse} from './message-archive-worker.mjs';
import {BROWSING_TIME_KEY} from './browsing-time-core.mjs';
import {browsingTimeBackup} from './browsing-time-store.mjs';
const bpScope=(s,guest=false)=>typeof s==='string'&&new RegExp('^https://(?:www\\.)?nodeseek\\.com\\|'+(guest?'(?:guest|[1-9]\\d{0,15})':'[1-9]\\d{0,15}')+'$').test(s);
const bpNumber=n=>Number.isSafeInteger(n)&&n>=0;
function bpObject(v){if(!v||typeof v!=='object'||Array.isArray(v))throw Error('个人数据格式无效');return v;}
function bpUnique(rows,key){if(new Set(rows.map(key)).size!==rows.length)throw Error('个人数据存在重复条目');}
function bpState(raw,fields){configurationObject(raw,fields);if(raw.version!==1||!bpNumber(raw.revision))throw Error('个人数据版本无效');return raw;}
function bpAccounts(raw,check){bpObject(raw);const result={};for(const [scope,state]of Object.entries(raw)){if(!bpScope(scope))throw Error('个人数据账号无效');result[scope]=check(state);}return result;}
function bpBookmarkState(raw){
 bpState(raw,['version','revision','entries']);if(!Array.isArray(raw.entries))throw Error('收藏列表无效');
 const entries=raw.entries.map(e=>{configurationObject(e,['postId','commentId','floor','page','title','author','excerpt','full']);const v=bookmarkFields(e);if(e.full!==undefined){if(e.full!==1)throw Error('收藏正文标记无效');v.full=1;}return v;});
 bpUnique(entries,e=>e.postId+':'+e.commentId);return {...raw,entries};
}
function bpContactsState(raw){
 bpState(raw,['version','revision','entries']);if(!Array.isArray(raw.entries)||raw.entries.length>5000)throw Error('联系人数量无效');
 const entries=raw.entries.map(e=>{
  configurationObject(e,['uid','name','avatar','lastMessage','pin','note']);const p=tagPerson(e);
  if(p.avatar!==e.avatar||!bpNumber(e.lastMessage)||e.lastMessage>8640000000000000||!bpNumber(e.pin)||e.pin>raw.revision||e.note!==undefined&&(typeof e.note!=='string'||e.note.length>80||/[\u0000-\u001f\u007f]/.test(e.note)))throw Error('联系人数据无效');
  return {...p,lastMessage:e.lastMessage,pin:e.pin,...(e.note!==undefined?{note:e.note}:{})};
 });bpUnique(entries,e=>e.uid);return {...raw,entries};
}
function bpTags(raw){
 bpState(raw,['version','revision','scopes']);bpObject(raw.scopes);const scopes={};
 for(const [scope,rows]of Object.entries(raw.scopes)){
  if(!bpScope(scope)||!Array.isArray(rows)||rows.length>USER_TAGS_MAX_USERS)throw Error('用户标签分区无效');
  scopes[scope]=rows.map(e=>{configurationObject(e,['uid','name','avatar','tags','revision','updatedAt','tagSources']);const v=tagStoredEntry(e,raw.revision);if(v.avatar!==e.avatar)throw Error('用户头像地址无效');return v;});bpUnique(scopes[scope],e=>e.uid);
 }return {...raw,scopes};
}
function bpRecent(raw){
 bpState(raw,['version','revision','scopes','clearedAt']);bpObject(raw.scopes);if(raw.clearedAt!==undefined&&!bpNumber(raw.clearedAt))throw Error('历史清空标记无效');
 const scopes={};for(const [scope,rows]of Object.entries(raw.scopes)){
  if(!bpScope(scope,true)||!Array.isArray(rows)||rows.length>RECENT_HISTORY_LIMIT)throw Error('最近查看分区无效');
  scopes[scope]=rows.map(e=>{configurationObject(e,['postId','title','visitedAt']);if(!recentEntry(e))throw Error('最近查看记录无效');return {...e};});bpUnique(scopes[scope],e=>e.postId);
 }return {...raw,scopes};
}
const bpEmpty=()=>({version:1,revision:0,scopes:{}});
const bpByPrefix=(raw,prefix)=>Object.fromEntries(Object.entries(raw).filter(([k])=>k.startsWith(prefix)).map(([k,v])=>[k.slice(prefix.length),v]));
export const BACKUP_PERSONAL_MODULES=Object.freeze([
 {id:'browsingTime',writer:'browsing-time-store.mjs',key:BROWSING_TIME_KEY,version:1,optional:true,
  read(raw,bodies,archives,time){return browsingTimeBackup.read(raw[this.key],time);},parse:browsingTimeBackup.parse,
  patch(data,current,time,uuid){return browsingTimeBackup.patch(data,current[this.key],time,uuid);}},
 {id:'privateMessages',writer:'message-archive-store.mjs',version:1,optional:true,async read(raw,bodies,archives){return archives?archives.backup():[];},parse:messageArchiveBackupParse,patch:()=>({})},
 {id:'bookmarks',writer:'comment-bookmarks-store.mjs',prefix:'flowCommentBookmarksV1:',version:1,
  async read(raw,bodies){const accounts=bpAccounts(bpByPrefix(raw,this.prefix),bpBookmarkState),snapshots=[];for(const [scope,s]of Object.entries(accounts))for(const e of s.entries)if(e.full===1){const key=[scope,e.postId,e.commentId],data=await bodies.get(key);if(!data)throw Error('收藏正文缺失，请保留本地数据并重试');snapshots.push({key,data});}return this.parse({accounts,snapshots});},
  parse(data){configurationObject(data,['accounts','snapshots']);const accounts=bpAccounts(data.accounts,bpBookmarkState);if(!Array.isArray(data.snapshots))throw Error('收藏正文无效');const refs=new Set();
   for(const [scope,s]of Object.entries(accounts))for(const e of s.entries)if(e.full===1)refs.add(JSON.stringify([scope,e.postId,e.commentId]));
   const snapshots=data.snapshots.map(s=>{configurationObject(s,['key','data']);const k=JSON.stringify(s.key);if(!Array.isArray(s.key)||s.key.length!==3||!refs.delete(k))throw Error('收藏正文与列表不一致');cbCheckSnapshot(s.data);return structuredClone(s);});
   if(refs.size)throw Error('备份缺少收藏正文');return {accounts,snapshots};
  },patch:data=>Object.fromEntries(Object.entries(data.accounts).map(([s,v])=>['flowCommentBookmarksV1:'+s,v]))},
 {id:'contacts',writer:'message-contacts-store.mjs',prefix:'flowMessageContactsV1:',version:1,
  read(raw){return this.parse(bpByPrefix(raw,this.prefix));},parse:data=>bpAccounts(data,bpContactsState),patch:data=>Object.fromEntries(Object.entries(data).map(([s,v])=>['flowMessageContactsV1:'+s,v]))},
 {id:'userTags',writer:'user-tags-store.mjs',key:'flowUserTagsV1',version:1,read(raw){return this.parse(raw[this.key]??bpEmpty());},parse:bpTags,patch:data=>({flowUserTagsV1:data})},
 {id:'customStickers',writer:'custom-stickers-store.mjs',key:CUSTOM_STICKERS_KEY,version:1,optional:true,read(raw){return customStickersState(raw[this.key]);},parse(data){if(data===undefined)throw Error('stickers_data');return customStickersState(data);},patch:data=>({[CUSTOM_STICKERS_KEY]:data})},
 {id:'searchRecords',writer:'search-records-store.mjs',key:SEARCH_RECORDS_KEY,version:1,optional:true,read(raw){return searchRecordsState(raw[this.key]);},parse:searchRecordsState,patch:data=>({[SEARCH_RECORDS_KEY]:data})},
 {id:'recentHistory',writer:'recent-history-store.mjs',key:'flowRecentHistoryV1',version:1,read(raw){return this.parse(raw[this.key]??bpEmpty());},parse:bpRecent,patch:data=>({flowRecentHistoryV1:data})}
]);
export function backupPersonalKey(key){return BACKUP_PERSONAL_MODULES.some(m=>m.key===key||m.prefix&&key.startsWith(m.prefix));}
export async function backupPersonalSnapshot(raw,bodies,archives,time=Date.now()){const data={};for(const m of BACKUP_PERSONAL_MODULES)data[m.id]={version:m.version,data:await m.read(raw,bodies,archives,time)};return data;}
export function backupPersonalDecode(raw){
 configurationObject(raw,BACKUP_PERSONAL_MODULES.map(m=>m.id));const result={};
 for(const m of BACKUP_PERSONAL_MODULES){const r=raw[m.id];if(r===undefined&&m.optional)continue;configurationObject(r,['version','data']);if(r.version!==m.version)throw Error('个人数据版本不受支持');result[m.id]={version:m.version,data:m.parse(r.data)};}
 return result;
}
export function backupPersonalPatch(data,current,now=Date.now(),uuid=()=>crypto.randomUUID()){
 const patch={};for(const m of BACKUP_PERSONAL_MODULES)if(data[m.id])Object.assign(patch,m.patch(data[m.id].data,current,now,uuid));
 let revision=0;for(const [k,v]of Object.entries({...current,...patch}))if(backupPersonalKey(k)&&bpNumber(v?.revision))revision=Math.max(revision,v.revision);
 for(const [k,v]of Object.entries(current))if(backupPersonalKey(k)&&bpNumber(v?.revision))revision=Math.max(revision,v.revision);
 revision++;if(!Number.isSafeInteger(revision))throw Error('个人数据修订号已超出范围');
 for(const m of BACKUP_PERSONAL_MODULES)if(m.prefix)for(const k of Object.keys(current))if(k.startsWith(m.prefix)&&!Object.hasOwn(patch,k))patch[k]={version:1,revision,entries:[]};
 for(const v of Object.values(patch))if(Object.hasOwn(v,'revision'))v.revision=revision;
 for(const rows of Object.values(patch.flowUserTagsV1.scopes))for(const e of rows)e.revision=revision;
 // Preserve imported timestamps; fence stale writes separately.
 patch.flowRecentHistoryV1.clearedAt=now;
 return patch;
}
