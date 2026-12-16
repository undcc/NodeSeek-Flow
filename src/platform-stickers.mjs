import {customStickerImage} from './custom-stickers-codec.mjs';
import {PLATFORM_STICKERS} from './platform-stickers-data.mjs';
import {createCodec} from './platform-stickers-codec.mjs';

export const platformCodec=createCodec(PLATFORM_STICKERS,{resolveImage:customStickerImage});

// Plain private messages remain plain except for explicitly recognized stickers.
export function platformPlainMarkdown(value){
 const parts=platformCodec.segments(value);
 if(!parts.some(p=>p.item&&(!p.legacy||p.item.custom)))return null;
 return parts.map(p=>p.item&&(!p.legacy||p.item.custom)?platformCodec.encode(p.raw).markdown:
  (p.text??p.raw).replace(/([\\`*_{}\[\]()#+.!<>|~-])/g,'\\$1')).join('');
}

// Adapt a copy of the native JSON payload, never the editor/model or its drafts.
// Only the five observed same-origin POST contracts are eligible.
export function platformStickerRequest(input,init,origin){
 if(!init||typeof init.body!=='string'||String(init.method).toUpperCase()!=='POST')return init;
 if(typeof input!=='string'&&!(input instanceof URL))return init;
 let url,body;try{url=new URL(String(input),origin);body=JSON.parse(init.body);}catch{return init;}
 if(url.origin!==origin||url.search||url.hash||!body||typeof body.content!=='string')return init;
 const mode=/^\/api\/content\/(new-discussion|edit-discussion|new-comment|edit-comment)$/.exec(url.pathname);
 const pm=url.pathname==='/api/notification/message/send';
 if(!mode&&!pm||mode&&body.mode!==mode[1]||pm&&(typeof body.markdown!=='boolean'||!Number.isSafeInteger(body.receiverUid)))return init;
 const content=pm&&!body.markdown?platformPlainMarkdown(body.content):platformCodec.encode(body.content).markdown;
 if(content===null||content===body.content&&!(pm&&!body.markdown&&platformCodec.segments(content).some(p=>p.item?.custom)))return init;
 return {...init,body:JSON.stringify({...body,content,...(pm?{markdown:true}:{})})};
}

export function platformStickerImage(d,item){
 const img=d.createElement('img');img.src=item.url;img.alt=item.shortcode;img.title=item.shortcode;
 img.className='flow-platform-emoji';img.loading='lazy';img.decoding='async';img.referrerPolicy='no-referrer';
 return img;
}

export function decoratePlatformImages(root){
 let changed=false;
 for(const img of root.querySelectorAll('img[src]')){
  if(customStickerImage(img.getAttribute('src'))&&!img.classList.contains('flow-custom-emoji')){img.classList.add('flow-custom-emoji');changed=true;}
  if(platformCodec.byUrl.has(img.getAttribute('src'))&&!img.classList.contains('flow-platform-emoji')){img.classList.add('flow-platform-emoji');changed=true;}
 }
 return changed;
}
