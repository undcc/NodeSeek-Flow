import {readFile} from 'node:fs/promises';
import {RELEASE_NOTES} from '../src/release-notes.mjs';
import {checkedReleaseNotes,compareReleaseVersions} from '../src/update-notice-core.mjs';
export async function checkReleaseNotes(releases=RELEASE_NOTES){
 const {version}=JSON.parse(await readFile(new URL('../src/manifest.json',import.meta.url),'utf8'));
 const entries=checkedReleaseNotes(releases);
 for(const entry of entries){
  const {date}=entry;
  if(typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date){
   throw Error(entry.version+' 缺少有效的定版日期（YYYY-MM-DD）');
  }
 }
 if(!entries.some(e=>compareReleaseVersions(e.version,version)===0))throw Error('当前版本缺少用户指定的更新记录及提醒决定');
 if(entries.some(e=>compareReleaseVersions(e.version,version)>0))throw Error('更新记录包含尚未安装的未来版本');
 return {version,versions:entries.map(e=>e.version)};
}
