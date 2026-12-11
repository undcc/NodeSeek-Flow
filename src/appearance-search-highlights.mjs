import {searchHighlightQuery,searchHighlightRanges,searchHighlightColors} from './search-highlights-core.mjs';

export function appearanceSearchHighlights(doc,{topLevel=true}={}){
 const win=doc.defaultView,name='flow-search-results';
 const selector='#nsk-body-left .post-list-item .post-title a[href]';
 let active=false,color='',style=null,owned=null;
 function reset(){
  if(owned&&win.CSS?.highlights?.get(name)===owned)win.CSS.highlights.delete(name);
  owned=null;style?.remove();style=null;active=false;color='';
 }
 function sync(on,value){
  const query=searchHighlightQuery(win.location.href);
  if(!on||!topLevel||!query.trim()||!doc.documentElement.hasAttribute('data-flow-style')||!win.CSS?.highlights||typeof win.Highlight!=='function'){reset();return;}
  const colors=searchHighlightColors(value);
  if(!active||color!==colors.color){
   style??=doc.createElement('style');style.dataset.flowOwned='';
   style.textContent=`html[data-flow-style] ::highlight(${name}){background-color:${colors.fill};color:${colors.ink}}@media(forced-colors:active){html[data-flow-style] ::highlight(${name}){background-color:Highlight;color:HighlightText}}`;
   if(!style.isConnected)(doc.head||doc.documentElement).append(style);
   color=colors.color;active=true;
  }
  const ranges=[];
  for(const anchor of doc.querySelectorAll(selector)){
   if(anchor.closest('[data-flow-owned]:not(.flow-list-card),.flow-hot-ranking,.flow-recent-card,.search-overlay,.selector'))continue;
   let url;try{url=new URL(anchor.getAttribute('href'),win.location.href);}catch{continue;}
   if(url.origin!==win.location.origin||!/^\/post-\d+-\d+\/?$/.test(url.pathname))continue;
   const nodes=[],walker=doc.createTreeWalker(anchor,win.NodeFilter.SHOW_TEXT);let node,text='';
   while((node=walker.nextNode())){
    const excluded=node.parentElement?.closest('[data-flow-owned],.nsk-badge,svg,script,style');
    if(excluded&&anchor.contains(excluded))continue;
    nodes.push({node,start:text.length,end:text.length+node.length});text+=node.data;
   }
   for(const hit of searchHighlightRanges(text,query))for(const part of nodes){
    const start=Math.max(hit.start,part.start),end=Math.min(hit.end,part.end);
    if(start>=end)continue;
    const range=doc.createRange();range.setStart(part.node,start-part.start);range.setEnd(part.node,end-part.start);ranges.push(range);
   }
  }
  owned=new win.Highlight(...ranges);win.CSS.highlights.set(name,owned);
 }
 return {sync,reset};
}
