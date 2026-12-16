export const CUSTOM_STICKER_FRAGMENT='#flow-sticker-48-noshadow';
export function customStickerURL(value){
 if(typeof value!=='string'||value.length>2048||/[\s<>()[\]\\]/.test(value))return null;
 try{const u=new URL(value);return u.protocol==='https:'&&!u.port&&!u.username&&!u.password&&/(^|\.)nodeimage\.com$/i.test(u.hostname)&&!u.hash?u.href:null;}catch{return null;}
}
export function customStickerImage(value){
 if(typeof value!=='string'||!value.endsWith(CUSTOM_STICKER_FRAGMENT))return null;
 const url=customStickerURL(value.slice(0,-CUSTOM_STICKER_FRAGMENT.length));
 return url?{url:value,name:'自定义表情',custom:true}:null;
}
export function customStickerMarkdown(entry){const url=customStickerURL(entry.url);if(!url)throw Error('stickers_data');return '![自定义表情]('+url+CUSTOM_STICKER_FRAGMENT+')';}
