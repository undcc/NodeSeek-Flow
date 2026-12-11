export const greasyForkNotice={
 title:'Greasy Fork 版停止维护',
 description:'由于 GF 版在页面刷新时仍有样式闪烁，加载体验不够理想，现已停止维护。当前版本仍可继续使用，也可前往 GitHub 获取新版，体验更快的加载和更平滑的刷新效果。',
 url:'https://github.com/undcc/NodeSeek-Flow',
 css:`
#flow-gf-maintenance{box-sizing:border-box;width:min(460px,calc(100% - 32px));max-width:none;max-height:calc(100dvh - 32px);margin:auto;padding:24px;border:1px solid var(--flow-line);border-radius:10px;background:var(--flow-surface);color:var(--flow-text);box-shadow:0 12px 40px -8px rgb(0 0 0 / 18%),0 4px 12px -2px rgb(0 0 0 / 8%);font-family:var(--flow-font-sans);overflow:auto}
#flow-gf-maintenance *{box-sizing:border-box}
#flow-gf-maintenance::backdrop{background:rgb(15 23 42 / 35%)}
html[data-flow-style="dark"] #flow-gf-maintenance::backdrop{background:rgb(0 0 0 / 48%)}
#flow-gf-maintenance header{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:0 0 16px;padding:0;background:transparent;box-shadow:none}
#flow-gf-maintenance h2{margin:0;font-size:var(--flow-type-16);font-weight:600;line-height:1.5;color:var(--flow-text)}
#flow-gf-maintenance h2:focus{outline:none}
#flow-gf-maintenance button,#flow-gf-maintenance a{font-family:inherit;cursor:pointer;box-shadow:none;text-decoration:none;transition:background .16s,color .16s}
#flow-gf-maintenance [data-close]{display:inline-flex;align-items:center;justify-content:center;flex:none;width:32px;height:32px;min-height:0;margin:-4px -8px -4px 0;padding:0;border:0;border-radius:6px;background:transparent;color:var(--flow-muted)}
#flow-gf-maintenance [data-close]:hover{background:var(--flow-soft);color:var(--flow-text)}
#flow-gf-maintenance svg{width:16px;height:16px;flex:none;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}
#flow-gf-maintenance p{margin:0;color:var(--flow-secondary);font-size:var(--flow-type-14);font-weight:400;line-height:1.85;overflow-wrap:anywhere}
#flow-gf-maintenance footer{display:flex;justify-content:flex-end;gap:10px;margin:24px 0 0;padding:0;border:0;background:transparent;box-shadow:none}
#flow-gf-maintenance footer>*{display:inline-flex;align-items:center;justify-content:center;gap:7px;min-height:36px;margin:0;padding:0 14px;border:1px solid transparent;border-radius:6px;font-size:var(--flow-type-13);font-weight:500;line-height:1.4;white-space:nowrap}
#flow-gf-maintenance [data-later]{background:var(--flow-soft);color:var(--flow-secondary)}
#flow-gf-maintenance [data-later]:hover{background:color-mix(in srgb,var(--flow-secondary) 12%,var(--flow-surface))}
#flow-gf-maintenance a{background:var(--flow-text);color:var(--flow-surface)}
#flow-gf-maintenance a:hover{background:color-mix(in srgb,var(--flow-text) 88%,var(--flow-surface))}
#flow-gf-maintenance a svg{width:15px;height:15px}
#flow-gf-maintenance :is(button,a):focus-visible{outline:2px solid var(--flow-accent);outline-offset:3px}
@media(max-width:480px){#flow-gf-maintenance{padding:20px;width:calc(100% - 24px);max-height:calc(100dvh - 24px)}#flow-gf-maintenance header{gap:4px}#flow-gf-maintenance [data-close]{width:44px;height:44px;margin:-10px -8px -10px 0}#flow-gf-maintenance footer{gap:8px;margin-top:22px}#flow-gf-maintenance footer>*{min-height:44px;padding-inline:12px}#flow-gf-maintenance p{line-height:1.8}}
@media(any-pointer:coarse){#flow-gf-maintenance [data-close]{min-width:44px;min-height:44px}#flow-gf-maintenance footer>*{min-height:44px}}
@media(prefers-reduced-motion:reduce){#flow-gf-maintenance :is(button,a){transition:none}}
@media(forced-colors:active){#flow-gf-maintenance,#flow-gf-maintenance footer>*{border-color:CanvasText}#flow-gf-maintenance :is(button,a):focus-visible{outline-color:Highlight}}
`
};

export function mountGreasyForkNotice(doc,notice){
 if(!doc.body||doc.getElementById('flow-gf-maintenance'))return null;
 const dialog=doc.createElement('dialog');if(typeof dialog.showModal!=='function')return null;
 const previous=doc.activeElement,style=doc.createElement('style');let removed=false,closeTimer;
 style.textContent=notice.css;dialog.id='flow-gf-maintenance';
 dialog.setAttribute('aria-labelledby','flow-gf-maintenance-title');dialog.setAttribute('aria-describedby','flow-gf-maintenance-description');
 dialog.innerHTML='<header><h2 id="flow-gf-maintenance-title" tabindex="-1"></h2><button type="button" data-close aria-label="关闭提示"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></button></header><p id="flow-gf-maintenance-description"></p><footer><button type="button" data-later>暂不更换</button><a target="_blank" rel="noopener noreferrer">前往 GitHub<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6M20 4 10 14M10 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-5"/></svg></a></footer>';
 const title=dialog.querySelector('h2');title.textContent=notice.title;
 dialog.querySelector('p').textContent=notice.description;dialog.querySelector('a').href=notice.url;
 function close(){
  if(removed)return;removed=true;doc.defaultView.clearTimeout(closeTimer);const restore=dialog.contains(doc.activeElement);
  if(dialog.open)dialog.close();dialog.remove();style.remove();doc.defaultView.removeEventListener('pagehide',close);
  if(restore&&previous?.isConnected)previous.focus?.({preventScroll:true});
 }
 for(const item of dialog.querySelectorAll('button'))item.addEventListener('click',close);
 dialog.querySelector('a').addEventListener('click',()=>{doc.defaultView.clearTimeout(closeTimer);closeTimer=doc.defaultView.setTimeout(close,0);});
 dialog.addEventListener('cancel',event=>{event.preventDefault();close();});dialog.addEventListener('close',close);
 doc.defaultView.addEventListener('pagehide',close,{once:true});
 try{doc.head.append(style);doc.body.append(dialog);dialog.showModal();title.focus({preventScroll:true});}
 catch(error){close();throw error;}
 return {close,element:dialog};
}

export function startGreasyForkNotice(win,gm,notice,mount){
 const noop=()=>{};
 if(gm.info.isIncognito||win!==win.top||!/^https:\/\/(www\.)?nodeseek\.com$/.test(win.location.origin)||new URL(win.location.href).searchParams.has('flow-userscript'))return noop;
 try{
  const source=new URL(gm.info.updateURL||gm.info.downloadURL);
  if(source.protocol!=='https:'||!['greasyfork.org','update.greasyfork.org'].includes(source.hostname)||!/^(?:\/[a-z]{2}(?:-[A-Za-z]+)?)?\/scripts\/609488(?:\/|-|$)/.test(source.pathname))return noop;
 }catch{return noop;}
 const doc=win.document,key='nsf-us-v1:gf-maintenance-v1',retryDelays=[300,600,900,1200];let cancelled=false,timer,panel,retries=0;
 function dispose(){cancelled=true;win.clearTimeout(timer);doc.removeEventListener('DOMContentLoaded',schedule);doc.removeEventListener('visibilitychange',schedule);win.removeEventListener('pagehide',dispose);panel?.close();}
 function available(){return !cancelled&&doc.visibilityState!=='hidden'&&doc.querySelector('#nsk-body')&&!doc.querySelector('dialog[open]')&&!Array.from(doc.querySelectorAll('[popover]')).some(node=>node.matches(':popover-open'))&&!doc.activeElement?.matches?.('input,textarea,select')&&!doc.activeElement?.isContentEditable;}
 function ready(){
  if(doc.documentElement?.dataset.flowStyle&&!doc.documentElement.hasAttribute('data-flow-userscript-prepaint'))return true;
  if(retries<retryDelays.length){win.clearTimeout(timer);timer=win.setTimeout(run,retryDelays[retries++]);}
  return false;
 }
 async function display(){
  if(!available()||!ready())return;
  const seen=await gm.getValue(key);if(seen!==undefined||!available()||!ready())return;
  panel=mount(doc,notice);if(!panel)return;
  try{await gm.setValue(key,true);}catch{panel.close();}
 }
 async function run(){
  try{
   if(win.navigator.locks?.request)await win.navigator.locks.request('NodeSeekFlow.GFMaintenance.v1',{ifAvailable:true},lock=>lock?display():undefined);
   else await display();
  }catch{}
 }
 function schedule(){
  if(cancelled||doc.readyState==='loading'||doc.visibilityState==='hidden')return;
  retries=0;win.clearTimeout(timer);timer=win.setTimeout(run,600);
 }
 doc.addEventListener('DOMContentLoaded',schedule,{once:true});doc.addEventListener('visibilitychange',schedule);
 win.addEventListener('pagehide',dispose,{once:true});schedule();return dispose;
}
