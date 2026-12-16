import {BACKUP_PERSONAL_MODULES} from '../src/backup-personal.mjs';
import {readFile,readdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {CONFIGURATION_MODULES,configurationDefaults} from '../src/configuration-registry.mjs';
import {configurationFile,configurationDecode} from '../src/configuration-backup.mjs';

// Classify persistent storage writers.

export const CONFIGURATION_WRITERS=Object.groupBy(CONFIGURATION_MODULES,m=>m.writer);
const otherWriters={
 'message-archive-db.mjs':'account-scoped private message bodies registered in portable personal backups',
 'message-request-queue.mjs':'same-origin private-message request pacing and cooldown only; no message body or credential',
 'browsing-time-store.mjs':'account-scoped local browsing durations retained only for today and yesterday; excluded from portable backups and preference reset',
 'nodeimage-worker.mjs':'account-scoped local credentials in a separate extension database; Base64 encoding only; excluded from configuration, personal backups and restore journals',
 'update-notice-worker.mjs':'device-local release delivery baseline/read receipts; no user content/settings; retained across reset/backup import, excluded from portable backups',
 'first-action-hints-store.mjs':'account-scoped UI delivery receipts; no user content/settings; retained across upgrades/reset/backup import, excluded from portable backups',
 'appearance-discussion.mjs':'derived discussion startup hint',
 'appearance-core.mjs':'derived first-paint hint, refreshed from authoritative appearance',
 'user-level-cache.mjs':'cache',
 'hot-ranking-client.mjs':'public cache',
 'early-title-client.mjs':'public cache',
 'rulings-client.mjs':'session cache/cooldown',
 'attendance-guard.mjs':'session leases and server date',
 'account-card-cache.mjs':'account-scoped five-minute display cache in chrome.storage.session only; excluded from configuration backups',
 ...Object.fromEntries(BACKUP_PERSONAL_MODULES.map(m=>[m.writer,'registered durable personal data'])),
 'backup-store.mjs':'transaction coordinator for registered configuration and personal data',
 'backup-search.mjs':'registered native search history adapter',
 'backup-journal-db.mjs':'transient backup transfers and recovery journal',
 'bookmark-snapshot-db.mjs':'registered bookmark body adapter',
 'reading-requests.mjs':'request cooldown, no user content',
 'search-history-native.mjs':'native site history',
 'search-records-native.mjs':'native compatibility projection and durable pending capture journal; authoritative records registered in personal backup',
 'search-records-client.mjs':'removes acknowledged native pending capture journal entries; authoritative records registered in personal backup'
};
export async function checkConfiguration(){
 const ids=CONFIGURATION_MODULES.map(m=>m.id);
 for(const m of CONFIGURATION_MODULES)assert(typeof m.writer==='string'&&m.writer.endsWith('.mjs'),`${m.id}: declare its configuration writer`);
 const src=new URL('../src/',import.meta.url);
 for(const file of await readdir(src)){
  if(!/\.(mjs|js)$/.test(file))continue;
  const text=await readFile(new URL(file,src),'utf8');
  // Explicit chrome.storage.session is transient and cannot enter a local backup.
  const local=text.replace(/(?:chrome|api)\.storage\.session/g,'sessionArea');
  if(/\b(?:factory|indexedDB)\.open\s*\(|\blocalStorage\.(?:setItem|removeItem)\s*\(|\bstorage(?:\.local)?(?:\?\.)?\.?(?:set|setItem)\s*\(/.test(local))assert(CONFIGURATION_WRITERS[file]||otherWriters[file],`${file}: unclassified storage writer; register configuration or document its non-configuration category`);
 }
 const version=JSON.parse(await readFile(new URL('manifest.json',src),'utf8')).version;
 const defaults=configurationDefaults();assert.deepEqual(configurationDecode(JSON.stringify(configurationFile(defaults,undefined,version))),defaults,'New default fields must survive every module parser');
 return {modules:ids.length,keys:CONFIGURATION_MODULES.map(m=>m.key)};
}
if(process.argv[1]&&new URL('file://'+process.argv[1]).href===import.meta.url)console.log(JSON.stringify(await checkConfiguration(),null,2));
