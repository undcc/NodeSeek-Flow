import {terminalMeasureFilter,terminalPageObserver} from './terminal-measure.mjs';
import {PLATFORM_STICKERS} from './platform-stickers-data.mjs';
import {UNICODE_EMOJI,unicodeEmojiGlyph,unicodeEmojiNavigation} from './unicode-emoji.mjs';
import {platformCodec,platformStickerRequest,platformStickerImage,decoratePlatformImages} from './platform-stickers.mjs';

// Native Vue/CodeMirror retain ownership of editing, validation, drafts and sends.
export function platformStickersNative(w){
 const d=w.document,owned=()=>w===w.top||(()=>{try{return w.frameElement?.matches('iframe.flow-topic-frame[data-flow-preview-frame]');}catch{return false;}})();
 if(!owned())return {destroy(){}};
 const enabled=()=>d.documentElement?.hasAttribute('data-flow-style');
 const originalFetch=w.fetch,adapters=new Map();let frame=0,dead=false,parserHook=null;
 function fetchWithStickers(input,init){return Reflect.apply(originalFetch,this,[input,enabled()?platformStickerRequest(input,init,w.location.origin):init]);}
 if(typeof originalFetch==='function')w.fetch=fetchWithStickers;
 function hookParser(){
  const proto=w.markdownit?.prototype;
  if(!proto||typeof proto.render!=='function'||parserHook?.proto===proto)return;
  const original=proto.render;
  function render(value,...args){
   if(!enabled()||typeof value!=='string')return Reflect.apply(original,this,[value,...args]);
   const html=Reflect.apply(original,this,[platformCodec.encode(value).markdown,...args]);
   if(!/<img\b/i.test(html))return html;
   const template=d.createElement('template');template.innerHTML=html;return decoratePlatformImages(template.content)?template.innerHTML:html;
  }
  proto.render=render;parserHook={proto,original,render};
 }
 function attach(root,expression,cm){
  const panel=d.createElement('div');panel.className='flow-platform-panel';panel.hidden=true;panel.setAttribute('aria-label','平台表情');
  const buttons=[],a={root,expression,cm,panel,buttons,category:null,route:w.location.href};
  const valid=()=>enabled()&&root.isConnected&&cm===root.querySelector('.CodeMirror')?.CodeMirror&&a.route===w.location.href&&!cm.getOption?.('readOnly');
  function close(focus=false){panel.hidden=true;a.category=null;root.removeAttribute('data-flow-platform-open');const current=buttons.find(b=>b.getAttribute('aria-expanded')==='true');buttons.forEach(b=>b.setAttribute('aria-expanded','false'));if(focus)current?.focus();}
  function open(group,button,keyboard=false){
   if(!valid())return;
   if(a.category===group.id&&!panel.hidden){close();return;}
   expression.querySelector('.exp-item.current-group')?.click();
   a.category=group.id;root.dataset.flowPlatformOpen='';buttons.forEach(b=>b.setAttribute('aria-expanded',String(b===button)));panel.replaceChildren();
   const grid=d.createElement('div');grid.className='flow-platform-grid';
   for(const item of group.items){const b=d.createElement('button');b.type='button';b.title=item.value?item.name+' '+item.value:item.shortcode;b.setAttribute('aria-label','插入 '+(item.value?item.name:item.shortcode));b.append(item.value?unicodeEmojiGlyph(d,item):platformStickerImage(d,item));b.addEventListener('click',()=>{
    if(!valid())return;
    cm.replaceSelection(item.value||item.shortcode,'end','+input');cm.focus();
   });grid.append(b);}
   panel.append(grid);panel.hidden=false;
   if(group.type==='unicode'){unicodeEmojiNavigation(grid);if(keyboard)grid.firstElementChild?.focus({preventScroll:true});}
  }
  for(const group of [...PLATFORM_STICKERS,UNICODE_EMOJI]){const b=d.createElement('button');b.type='button';b.className='flow-platform-category';b.textContent=group.name;b.setAttribute('aria-expanded','false');b.addEventListener('click',event=>open(group,b,event.detail===0));buttons.push(b);expression.append(b);}
  expression.after(panel);
  const keepSelection=e=>{if(e.target.closest('button'))e.preventDefault();};
  const nativeClick=e=>{if(!e.target.closest('.flow-platform-category'))close();};
  const escape=e=>{if(e.key==='Escape'&&!panel.hidden){e.preventDefault();e.stopPropagation();close(true);}};
  const outside=e=>{if(!panel.hidden&&!panel.contains(e.target)&&!expression.contains(e.target))close();};
  expression.addEventListener('mousedown',keepSelection);panel.addEventListener('mousedown',keepSelection);expression.addEventListener('click',nativeClick);root.addEventListener('keydown',escape);d.addEventListener('click',outside,true);
  a.destroy=()=>{close();buttons.forEach(b=>b.remove());panel.remove();expression.removeEventListener('mousedown',keepSelection);expression.removeEventListener('click',nativeClick);root.removeEventListener('keydown',escape);d.removeEventListener('click',outside,true);};
  adapters.set(root,a);
 }
 function sync(){
  frame=0;if(dead)return;hookParser();
  for(const [root,a] of adapters)if(!enabled()||!root.isConnected||a.route!==w.location.href||root.querySelector('.CodeMirror')?.CodeMirror!==a.cm){a.destroy();adapters.delete(root);}
  if(!enabled())return;
  for(const root of d.querySelectorAll('.md-editor')){
   if(adapters.has(root))continue;
   const expression=root.querySelector('.expression'),cm=root.querySelector('.CodeMirror')?.CodeMirror;
   if(expression&&cm?.replaceSelection&&cm?.getValue)attach(root,expression,cm);
  }
  for(const root of d.querySelectorAll('.post-content,.markHtml-wrapper,.message-content'))decoratePlatformImages(root);
 }
 function schedule(){if(!frame&&!dead)frame=w.requestAnimationFrame(sync);}
 const observer=terminalPageObserver(w,records=>{const measuring=terminalMeasureFilter();if(records.some(r=>!measuring(r)&&!(r.target.nodeType===1?r.target:r.target.parentElement)?.closest('.CodeMirror,.flow-platform-panel,.flow-compose-stickers')&&!(r.type==='attributes'&&r.attributeName==='class'&&r.target.matches?.('img.flow-platform-emoji'))))schedule();});
 if(d.documentElement)observer.observe(d.documentElement,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['data-flow-style','class']});
 function loaded(){if(d.documentElement)observer.observe(d.documentElement,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['data-flow-style','class']});schedule();}
 d.addEventListener('DOMContentLoaded',loaded);w.addEventListener('hashchange',schedule);sync();
 return {sync,destroy(){dead=true;observer.disconnect();d.removeEventListener('DOMContentLoaded',loaded);w.removeEventListener('hashchange',schedule);if(frame)w.cancelAnimationFrame(frame);for(const a of adapters.values())a.destroy();adapters.clear();if(w.fetch===fetchWithStickers)w.fetch=originalFetch;if(parserHook?.proto.render===parserHook.render)parserHook.proto.render=parserHook.original;}};
}
