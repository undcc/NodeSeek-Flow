export function userscriptPaintColors(css){
 const color=pattern=>{const value=css.match(pattern)?.[1];if(!/^#[\da-f]{3,8}$/i.test(value||''))throw Error('Missing appearance background');return value;};
 const colors={light:{white:color(/:root\s*\{\s*--flow-bg:([^;]+);/)},dark:{default:color(/html\[data-flow-style="dark"\]\s*\{\s*--flow-bg:([^;]+);/)}};
 for(const [theme,names]of [['light',['gray','rice']],['dark',['soft','warm']]])for(const name of names){
  colors[theme][name]=color(new RegExp('data-flow-'+theme+'-palette="'+name+'"[^{}]+\\{\\s*--flow-palette-bg:([^;]+);'));
 }
 return colors;
}

export function userscriptPrepaint(win,{hintKey,backgrounds},disabled=false){
 const noop={release(){},follow(){},painted(){},beforeStart(){return Promise.resolve();}};
 let doc,background;
 try{
  doc=win.document;const url=new URL(win.location.href);
  if(disabled||win!==win.top||!/^https:\/\/(www\.)?nodeseek\.com$/.test(url.origin)||url.hash.startsWith('#nsf-open=')||url.searchParams.has('flow-userscript'))return noop;
  if(!/^\/(?:$|page-\d+\/?$|categories\/[^/]+\/?$|post-\d+-\d+\/?$|notification\/?$|space\/\d+\/?$|search\/?$|setting\/?$|progress\/?$|credit\/?$|stardust\/list\/?$)/.test(url.pathname))return noop;
  if(doc.documentElement?.dataset.flowStyle||doc.querySelector('#flow-userscript-prepaint'))return noop;
  const hint=JSON.parse(win.localStorage.getItem(hintKey));
  if(hint?.version!==1||!['light','dark','system'].includes(hint.theme)||!Number.isInteger(hint.fontSize)||hint.fontSize<14||hint.fontSize>22)return noop;
  const theme=hint.theme==='system'?(win.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'):hint.theme;
  const palette=theme==='dark'?(hint.darkPalette??'default'):(hint.lightPalette??'white');
  background=backgrounds[theme]?.[palette];if(!/^#[\da-f]{3,8}$/i.test(background||''))return noop;
 }catch{return noop;}
 const attr='data-flow-userscript-prepaint';
 let stopped=false,layoutReady=false,root=null,style=null,observer=null,deadline=null,frame=null,backup=null;
 let appearanceStyle=null,verifiedCSS=null;
 let startPromise=null,startFrame=null,startTimer=null,resumeStart=null;
 const challenged=()=>!!doc.querySelector('#challenge-running,#challenge-stage,#cf-wrapper,.cf-browser-verification,input[name="cf-turnstile-response"]')||/just a moment|attention required/i.test(doc.title)||/^请稍候[\s.…。!！]*$/.test(doc.title.trim());
 function release(){
  if(stopped)return;stopped=true;
  observer?.disconnect();win.clearTimeout(deadline);win.clearTimeout(backup);if(frame!==null)win.cancelAnimationFrame(frame);
  root?.removeAttribute(attr);style?.remove();
  doc.removeEventListener('DOMContentLoaded',inspect);doc.removeEventListener('readystatechange',inspect);
  for(const name of ['pointerdown','keydown','focusin'])doc.removeEventListener(name,release,true);
  win.removeEventListener('pagehide',release);win.removeEventListener('pageshow',restored);
  resumeStart?.();
 }
 function beforeStart(){
  if(stopped||!root)return Promise.resolve();
  if(startPromise)return startPromise;
  startPromise=new Promise(resolve=>{
   resumeStart=()=>{win.clearTimeout(startTimer);if(startFrame!==null)win.cancelAnimationFrame(startFrame);startFrame=null;startTimer=null;resumeStart=null;resolve();};
   startTimer=win.setTimeout(()=>resumeStart?.(),120);
   startFrame=win.requestAnimationFrame(()=>{startFrame=win.requestAnimationFrame(()=>resumeStart?.());});
  });
  return startPromise;
 }
 function restored(event){if(event.persisted)release();}
 function invalidateStyles(records){
  if(records?.some(record=>record.target.nodeType===1&&record.target.matches('style,link')||record.target.parentElement?.closest('style')||[...record.addedNodes,...record.removedNodes].some(node=>node.nodeType===1&&(node.matches('style,link')||node.querySelector('style,link')))))verifiedCSS=null;
 }
 function cssReady(){
  invalidateStyles(observer?.takeRecords());
  const sheet=appearanceStyle?.isConnected&&!appearanceStyle.disabled&&!appearanceStyle.media?appearanceStyle.sheet:null;
  const inline=[];
  for(let i=0;i<root.style.length;i++){
   const name=root.style.item(i);
   if(name!=='--flow-sticky-header-height')inline.push([name,root.style.getPropertyValue(name),root.style.getPropertyPriority(name)]);
  }
  const state=JSON.stringify([inline,root.id,root.getAttribute('class'),root.dataset.flowStyle,root.dataset.flowLightPalette,root.dataset.flowDarkPalette]);
  if(sheet&&verifiedCSS?.sheet===sheet&&verifiedCSS.state===state&&verifiedCSS.count===doc.styleSheets.length)return true;
  const ready=!!win.getComputedStyle(root).getPropertyValue('--flow-surface').trim();
  verifiedCSS=ready&&sheet?{sheet,state,count:doc.styleSheets.length}:null;return ready;
 }
 function check(){
  if(frame!==null)win.cancelAnimationFrame(frame);frame=null;win.clearTimeout(backup);backup=null;
  if(stopped)return;
  try{
   if(challenged()){release();return;}
   if(!layoutReady&&appearanceStyle&&root?.dataset.flowStyle)cssReady();
   if(!doc.body||doc.readyState==='loading'&&!doc.querySelector('#nsk-frame')?.nextElementSibling)return;
   if(!doc.querySelector('#nsk-head,#nsk-frame,#nsk-body')){release();return;}
   if(!layoutReady||!root?.dataset.flowStyle||!cssReady())return;
   if(doc.querySelector('#nsk-body')&&doc.querySelector('#nsk-left-panel-container .category-list,#nsk-right-panel-container .category-list')&&!doc.querySelector('.flow-category-rail'))return;
   release();
  }catch{release();}
 }
 function inspect(records){
  if(stopped)return;
  try{
   if(Array.isArray(records))invalidateStyles(records);
   if(challenged()){release();return;}
   if(!root){
    const html=doc.documentElement;if(!html)return;
    if(html.dataset.flowStyle||doc.activeElement&&!['BODY','HTML'].includes(doc.activeElement.tagName)){release();return;}
    root=html;style=doc.createElement('style');style.id='flow-userscript-prepaint';
    style.textContent=`html[${attr}],html[${attr}] body{background-color:${background}!important;background-image:none!important}html[${attr}] body>*{opacity:0!important;visibility:hidden!important}`;
    (doc.head||root).append(style);root.setAttribute(attr,'');
   }
   if(frame===null){frame=win.requestAnimationFrame(check);backup=win.setTimeout(()=>{if(frame!==null)win.cancelAnimationFrame(frame);check();},120);}
  }catch{release();}
 }
 try{
  observer=new win.MutationObserver(inspect);observer.observe(doc,{childList:true,characterData:true,subtree:true,attributes:true,attributeFilter:['data-flow-style','id','class','name','media','disabled']});
  doc.addEventListener('DOMContentLoaded',inspect);doc.addEventListener('readystatechange',inspect);
  for(const name of ['pointerdown','keydown','focusin'])doc.addEventListener(name,release,true);
  win.addEventListener('pagehide',release);win.addEventListener('pageshow',restored);
  deadline=win.setTimeout(release,2400);inspect();
 }catch{release();}
 return {release,beforeStart,stylesheet(node){if(node?.tagName==='STYLE'&&node.ownerDocument===doc){appearanceStyle=node;verifiedCSS=null;}},painted(){if(stopped)return;layoutReady=true;check();if(!stopped)inspect();},follow(boot){boot?.ready?.then(result=>{if(result?.error)release();else inspect();},release);}};
}
