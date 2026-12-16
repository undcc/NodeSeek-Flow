import {customStickerURL} from './custom-stickers-codec.mjs';
export const CUSTOM_STICKERS_KEY='flowCustomStickersV1';
export const CUSTOM_STICKERS_LIMIT=200;
export function customStickerEntry(value){
 if(!value||Object.keys(value).some(k=>!['id','name','url','mime'].includes(k))||!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(value.id)||typeof value.name!=='string'||!value.name.trim()||value.name.length>80||/[\u0000-\u001f\u007f]/.test(value.name)||customStickerURL(value.url)!==value.url||!['image/png','image/gif'].includes(value.mime))throw Error('stickers_data');
 return {id:value.id,name:value.name,url:value.url,mime:value.mime};
}
export function customStickersState(raw){
 if(raw===undefined)return {version:1,revision:0,scopes:{}};
 if(!raw||Object.keys(raw).some(k=>!['version','revision','scopes'].includes(k))||raw.version!==1||!Number.isSafeInteger(raw.revision)||raw.revision<0||!raw.scopes||typeof raw.scopes!=='object'||Array.isArray(raw.scopes))throw Error('stickers_data');
 const scopes={};for(const [scope,entries]of Object.entries(raw.scopes)){
  if(!/^https:\/\/(?:www\.)?nodeseek\.com\|[1-9]\d{0,15}$/.test(scope)||!Array.isArray(entries)||entries.length>CUSTOM_STICKERS_LIMIT)throw Error('stickers_data');
  scopes[scope]=entries.map(customStickerEntry);if(new Set(entries.map(e=>e.id)).size!==entries.length)throw Error('stickers_data');
 }return {version:1,revision:raw.revision,scopes};
}
