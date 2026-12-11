import {keywordHighlightRanges,khNormalizeHex,khColorInk} from './keyword-highlights-core.mjs';

export function searchHighlightTerms(query){
 return [...new Set(String(query??'').trim().split(/\s+/u).filter(Boolean).map(term=>term.toLowerCase()))];
}
export function searchHighlightQuery(url){
 try{
  const u=new URL(url);
  if(u.protocol!=='https:'||!['nodeseek.com','www.nodeseek.com'].includes(u.hostname)||!/^\/search\/?$/.test(u.pathname))return '';
  return u.searchParams.get('q')||'';
 }catch{return '';}
}
export function searchHighlightRanges(text,query){
 return keywordHighlightRanges(text,searchHighlightTerms(query).map(value=>({value,tone:'amber',caseSensitive:false})));
}
export function searchHighlightColors(value){
 const color=khNormalizeHex(value)||'#FFE49A';
 return color==='#FFE49A'?{color,fill:'var(--flow-srh-amber-bg)',ink:'var(--flow-srh-amber-ink)'}:{color,fill:color,ink:khColorInk(color)};
}
