import {checkedProductVersion} from './extension-version.mjs';
export const UPDATE_NOTICE_KEY = 'flowUpdateNoticeV1';
export function compareReleaseVersions(a,b){
 const x=checkedProductVersion(a).split('.').map(Number),y=checkedProductVersion(b).split('.').map(Number);
 for(let i=0;i<4;i++){const delta=(x[i]||0)-(y[i]||0);if(delta)return Math.sign(delta);}
 return 0;
}
export function checkedReleaseNotes(releases){
 if(!Array.isArray(releases))throw Error('更新记录格式无效');
 const versions=[];
 for(const entry of releases){
  checkedProductVersion(entry?.version);
  if(versions.some(v=>compareReleaseVersions(v,entry.version)===0)||typeof entry.announce!=='boolean'||!Array.isArray(entry.items)||!entry.items.length)throw Error('更新记录或提醒决定不完整');
  if(entry.items.some(item=>!item||typeof item.title!=='string'||!item.title.trim()||typeof item.detail!=='string'||Object.hasOwn(item,'group')&&(typeof item.group!=='string'||!item.group.trim())))throw Error('更新内容格式无效');
  if(Object.hasOwn(entry,'noticeItems')&&(!Array.isArray(entry.noticeItems)||!entry.noticeItems.length||entry.noticeItems.some(item=>!item||typeof item.title!=='string'||!item.title.trim()||typeof item.detail!=='string')))throw Error('更新摘要格式无效');
  versions.push(entry.version);
 }
 return releases.slice().sort((a,b)=>compareReleaseVersions(b.version,a.version));
}
export function checkedNoticeState(value){
 if(!value||value.schemaVersion!==1||!Array.isArray(value.readVersions))throw Error('更新提醒状态无法读取，原记录已保留');
 checkedProductVersion(value.baselineVersion);
 value.readVersions.forEach(checkedProductVersion);
 return value;
}
export function noticeSnapshot(releases,currentVersion,state){
 const history=checkedReleaseNotes(releases).filter(e=>compareReleaseVersions(e.version,currentVersion)<=0);
 const unread=state?history.filter(e=>e.announce&&compareReleaseVersions(e.version,state.baselineVersion)>0&&!state.readVersions.includes(e.version)).map(e=>e.version):[];
 return {version:currentVersion,history,unread};
}
export function noticeItems(history,versions){
 const seen=new Set(),items=[];
 for(const entry of history.filter(e=>versions.includes(e.version))){
  for(const item of entry.noticeItems??entry.items){const key=JSON.stringify([item.title,item.detail]);if(!seen.has(key)){seen.add(key);items.push(item);}}
 }
 return items;
}
