import {BACKUP_FILE_LIMIT,BACKUP_SET_LIMIT} from './backup-limits.mjs';
import {configurationObject} from './configuration-rules.mjs';
import {configurationDecode,configurationFile} from './configuration-backup.mjs';
import {backupPersonalDecode} from './backup-personal.mjs';
import {BACKUP_SEARCH_ORIGINS,backupSearchRecords} from './backup-search.mjs';
import {checkedProductVersion} from './extension-version.mjs';
export function backupJSON(text,transfer=false){
 if(typeof text!=='string'||new TextEncoder().encode(text).byteLength>(transfer?BACKUP_SET_LIMIT:BACKUP_FILE_LIMIT))throw Error(transfer?'备份超过 256 MiB 分卷处理上限':'备份文件超过 64 MiB');
 let file;try{file=JSON.parse(text);}catch{throw Error('不是有效的 JSON 备份文件');}
 const stack=[[file,0]];let nodes=0;
 while(stack.length){const [v,d]=stack.pop();if(d>96||++nodes>4000000)throw Error('备份结构过大');if(v&&typeof v==='object')for(const [k,x]of Object.entries(v)){if(['__proto__','constructor','prototype'].includes(k))throw Error('备份包含不支持的字段');stack.push([x,d+1]);}}
 return file;
}
export function backupFile(configuration,data,searchHistory,legacy=null,now=new Date(),version){
 const records=[...new Map((Array.isArray(legacy)?legacy:[legacy]).filter(v=>v!==null&&v!==undefined).map(v=>[JSON.stringify(v),v])).values()];
 return {format:'nodeseek-flow-backup',schemaVersion:1,exportedAt:now.toISOString(),productVersion:checkedProductVersion(version),configuration:configurationFile(configuration,now,version),data,searchHistory:{version:1,origins:searchHistory},legacy:{version:1,records}};
}
export function backupDecode(file){
 configurationObject(file,['format','schemaVersion','exportedAt','productVersion','configuration','data','searchHistory','legacy']);
 if(file.format!=='nodeseek-flow-backup'||file.schemaVersion!==1||typeof file.exportedAt!=='string'||!Number.isFinite(Date.parse(file.exportedAt))||typeof file.productVersion!=='string')throw Error('备份版本不受支持，请更新 NodeSeek Flow');
 const configuration=configurationDecode(JSON.stringify(file.configuration)),data=backupPersonalDecode(file.data);
 configurationObject(file.searchHistory,['version','origins']);if(file.searchHistory.version!==1)throw Error('搜索历史版本无效');configurationObject(file.searchHistory.origins,BACKUP_SEARCH_ORIGINS);
 const search=Object.fromEntries(Object.entries(file.searchHistory.origins).map(([o,r])=>[o,backupSearchRecords(r)]));
 configurationObject(file.legacy,['version','records']);if(file.legacy.version!==1||!Array.isArray(file.legacy.records)||file.legacy.records.some(v=>!v||typeof v!=='object'||Array.isArray(v)))throw Error('历史兼容数据无效');
 if(configuration.nseAppearance.settings.recordRecentHistory===false&&Object.values(data.recentHistory.data.scopes).some(rows=>rows.length))throw Error('备份的最近查看开关与记录不一致，请保留原文件');
 if(configuration.nseAppearance.settings.showBrowsingStats===false&&Object.keys(data.browsingTime?.data.scopes||{}).length)throw Error('备份的浏览统计开关与时长不一致，请保留原文件');
 return {configuration,data,search,legacy:structuredClone(file.legacy.records)};
}
export function backupEncode(file){const text=JSON.stringify(file);backupDecode(backupJSON(text,true));return text;}
