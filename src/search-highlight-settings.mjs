import {searchHighlightColors} from './search-highlights-core.mjs';

export function searchHighlightSettings(state,row){
 const enabled=state.searchResultHighlight,{color,fill,ink}=searchHighlightColors(state.searchResultHighlightColor);
 const title=enabled?'<mark>记录</mark>一次家庭<mark>网络</mark>整理过程':'记录一次家庭网络整理过程';
 return `<div class="flow-shs" style="--flow-srh-fill:${fill};--flow-srh-ink:${ink}">${row('searchResultHighlight','搜索结果高亮','高亮匹配的关键词。')}
 <div class="flow-shs-color-row"><span>高亮颜色</span><button type="button" class="flow-shs-color-button" data-search-highlight-color aria-label="修改搜索结果高亮颜色" ${enabled?'':'disabled'}><span class="flow-shs-color-dot" style="background:${color}" aria-hidden="true"></span><span>${color}</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 5 4 4M4 20l4-1L20 7a2.8 2.8 0 0 0-4-4L4 15l-1 6Z"/></svg></button></div>
 <div class="flow-shs-preview" role="group" aria-label="搜索结果高亮效果预览"><span class="flow-shs-status" ${enabled?'hidden':''}>已关闭</span><div class="flow-shs-title">${title}</div></div></div>`;
}
