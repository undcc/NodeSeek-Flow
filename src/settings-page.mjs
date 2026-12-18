import {searchHighlightSettings} from './search-highlight-settings.mjs';
import {searchRecordsViewMount} from './search-records-view.mjs';
import {searchRecordsAdapter} from './search-records-client.mjs';
import {updateNoticeUI} from './update-notice-ui.mjs';
import {keywordPaletteUI} from './keyword-palette-ui.mjs';
import {USER_TAG_STYLES,READ_TITLE_COLORS,LIGHT_PALETTES,DARK_PALETTES,RELEASE_CAPABILITIES} from './appearance-core.mjs';
import {configurationControls,configurationDownload} from './configuration-controls.mjs';
import {settingsPhrases} from './settings-phrases.mjs';
import {flowTooltips} from './appearance-tooltips.mjs';
import {extensionVersion} from './extension-version.mjs';
// Both extension surfaces use the existing worker stores; opening never writes defaults.
export function settingsPage(document,api,{popupMode=false}={}){
const productVersion=extensionVersion(api.runtime);
const tooltips=flowTooltips(document);
const window=document.defaultView,location=window.location,$=s=>document.querySelector(s);
let state=null,domainsDraft='',domainsBase='',page='',query='',busy=false,alive=true,readEpoch=0,refreshTimer,feedbackTimer,disposeBackup=()=>{};
let backupGeneration=api.storage.local.get('flowBackupGenerationV1').then(saved=>saved.flowBackupGenerationV1||'').catch(()=>null);
const request=async message=>{if(message.type.startsWith('quick-phrases:')&&message.type!=='quick-phrases:get'){const generation=await (message.backupGeneration??backupGeneration);if(generation===null)throw Error('无法读取备份状态，请刷新页面');message={...message,backupGeneration:generation};}const reply=await api.runtime.sendMessage(message);if(!reply?.ok)throw Object.assign(Error(reply?.error||'未收到保存结果，请重新打开设置'),{code:reply?.code});return reply.data;};
const updateNotice=updateNoticeUI(document,{request,version:productVersion,popupMode});
void updateNotice.load().then(()=>{
 if(!alive||!state)return;
 const placeholder=$('#app .header-actions > .version, #app .popup > header > .version');
 if(!placeholder)return;
 placeholder.outerHTML=updateNotice.header();
 updateNotice.mount($('#app'));
});
const keywordColors=keywordPaletteUI(document,{request});
let historyAdapter=searchRecordsAdapter(api),historyView=null;
function mountHistory(){historyView?.dispose();historyView=null;const root=$('[data-search-records-settings]');if(root)historyView=searchRecordsViewMount(root,{adapter:historyAdapter,settings:true});}
const phrases=settingsPhrases(document,{request,changes:api.storage.onChanged,generation:()=>backupGeneration});
function message(text,error=false){window.clearTimeout(feedbackTimer);$('#feedback').textContent=text;$('#feedback').dataset.error=String(error);if(!error)feedbackTimer=window.setTimeout(()=>{$('#feedback').textContent='';},4000);}
function setBusy(value){document.querySelectorAll('[data-search-highlight-color]').forEach(n=>n.disabled=value||!state?.searchResultHighlight);document.querySelector('#app')?.setAttribute('aria-busy',String(value));document.querySelectorAll('[data-key],[data-save-domains]').forEach(n=>n.disabled=value||(n.dataset.key==='autoPagination'&&state?.nested));}
async function appliedBackup(result){
 const previousGeneration=backupGeneration,previousHistory=historyAdapter;let resolveGeneration;
 if(result?.success&&typeof result.backupGeneration==='string'){
  // New drafts wait for this receipt; existing drafts retain their baseline.
  backupGeneration=new Promise(resolve=>{resolveGeneration=resolve;});
  historyAdapter=searchRecordsAdapter(api,{backupGeneration});
 }
 try{
 if(result?.mode!=='merge-tags'){
  // The immediate refresh below supersedes the storage change from this import.
  window.clearTimeout(refreshTimer);
  domainsDraft=domainsBase='';
 }
 if(result?.mode==='merge-tags')await Promise.all([request({type:'quick-phrases:get'}),previousHistory.get()]);
 else if(!await refresh())return;
 if(result?.success&&typeof result.backupGeneration==='string'){
  const saved=await api.storage.local.get('flowBackupGenerationV1');
  if(!alive)return;
  if((saved.flowBackupGenerationV1||'')!==result.backupGeneration){message('数据已恢复，请刷新当前页面后再编辑',true);return;}
  resolveGeneration(result.backupGeneration);mountHistory();
 }
 if(result?.mode!=='merge-tags')message('配置已更新。');
 }finally{resolveGeneration?.(previousGeneration);}
}
function mountBackup(){disposeBackup=configurationControls(document,$('#configuration-settings'),{settingsPage:true,send:message=>api.runtime.sendMessage(message),download:(text,name)=>configurationDownload(window,text,name),onApplied:appliedBackup});}
const icons={appearance:'M12 3a9 9 0 1 0 0 18h1a2 2 0 0 0 1-3.7 1.8 1.8 0 0 1 1-3.3h2a4 4 0 0 0 4-4c0-4-4-7-9-7Z M7 10h.01 M10 6h.01 M15 6h.01',reading:'M4 4h6l2 2 2-2h6v15h-6l-2 2-2-2H4Z M12 6v15',users:'M16 20v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M9 10a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M17 4a4 4 0 0 1 0 8 M22 20v-2a4 4 0 0 0-3-3.9',links:'M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-2 2 M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l2-2',rules:'M4 4h16l-6 7v8l-4 2V11Z',backup:'M12 3v12 M8 11l4 4 4-4 M4 15v5h16v-5',about:'M12 8h.01 M12 11v6 M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0',search:'M21 21l-5-5 M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0',check:'m5 12 4 4 10-10'};
const icon=(name,cls='')=>`<svg class="icon ${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${icons[name]||icons.appearance}"/></svg>`;
icons.versions=icons.about;icons.tools='M4 4h6v6H4Z M14 4h6v6h-6Z M4 14h6v6H4Z M14 14h6v6h-6Z';
const categories=[['appearance','外观与显示'],['reading','阅读体验'],['tools','工具与记录'],['rules','屏蔽与高亮'],['backup','数据与备份'],['versions','关于版本']];
const brand=()=>`<div class="brand"><img class="brand-symbol" src="icon-128.png" width="32" height="32" alt="" aria-hidden="true"><div><strong>NodeSeek Flow</strong></div></div>`;
const esc=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const switchControl=(key,label)=>`<label class="toggle"><input type="checkbox" data-key="${key}" aria-label="${label}" ${(state[key]||(key==='autoPagination'&&state.nested))?'checked':''} ${key==='autoPagination'&&state.nested?'disabled':''}><span class="switch-track"></span></label>`;
const row=(key,label,hint='',control='',example='',hidden=false)=>`<div class="setting-row" id="field-${key}" ${hidden?'hidden':''}><div class="setting-copy">${example?`<div class="setting-title"><div class="setting-name">${label}</div>${examplePreview(example)}</div>`:`<div class="setting-name">${label}</div>`}${hint?`<span class="hint">${hint}</span>`:''}</div>${control||switchControl(key,label)}</div>`;
const segment=(key,label,items)=>`<div class="segment" role="group" aria-label="${label}">${items.map(([value,text])=>`<label><input type="radio" name="${key}" data-key="${key}" value="${value}" ${String(state[key])===value?'checked':''}>${text}</label>`).join('')}</div>`;
const themes=()=>segment('theme','颜色主题',[['light','浅色'],['dark','深色'],['system','跟随系统']]);
const paletteRows=()=>row('lightPalette','浅色配色','',segment('lightPalette','浅色配色',LIGHT_PALETTES),'',state.theme!=='light')+row('darkPalette','深色配色','',segment('darkPalette','深色配色',DARK_PALETTES),'',state.theme!=='dark');
const visibleFieldId=id=>(id==='lightPalette'&&state.theme!=='light')||(id==='darkPalette'&&state.theme!=='dark')?'theme':id;
const readTitleColors=()=>row('readTitleColor','已读标题颜色','调整已读帖子标题的颜色深浅。',segment('readTitleColor','已读标题颜色',READ_TITLE_COLORS))+`<div class="read-color-example" role="group" aria-label="已读与未读标题预览"><div><span class="read-color-state">未读</span><span class="read-color-title">周末折腾小主机，记录一次桌面升级</span></div><div><span class="read-color-state">已读</span><span class="read-color-title read-color-visited">周末折腾小主机，记录一次桌面升级</span></div></div>`;
const sizes=()=>segment('fontSize','阅读字号',[['14','标准'],['16','舒适']]);
const densityPreview=()=>`<div class="live-preview density-preview" data-density-preview="${state.readingDensity}" role="group" aria-label="页面排版示例"><small>排版示例</small><div class="density-preview-list">${[['山','记录一次周末的小主机升级','山岚 · 5 分钟前 · 12 条回复'],['林','分享几个日常常用的小工具','林间 · 10 分钟前 · 8 条回复']].map(([avatar,title,meta])=>`<div class="density-preview-item"><span class="density-preview-avatar" aria-hidden="true">${avatar}</span><div class="density-preview-copy"><div class="density-preview-title">${title}</div><div class="density-preview-meta">${meta}</div></div></div>`).join('')}</div></div>`;
const exampleLevel=(size,days)=>`<span class="example-level lo-badge" data-lo-style="mist" data-level="6" data-size="${size}" ${days?'data-with-tenure':''}><span class="example-level-value">Lv6</span>${days?'<span class="example-tenure">365天</span>':''}</span>`;
const tagStyleIcon='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 13 11 22 2 13V4h9l9 9Z" transform="translate(1 -2)"/><circle cx="7" cy="7" r="1"/></svg>';
function tagStyleOptions(){return `<div class="tag-style-setting" id="field-tagStyle"><fieldset class="tag-style-options"><legend class="setting-name">自定义标签样式</legend><div class="tag-style-grid">${USER_TAG_STYLES.map(([value,label])=>`<label class="tag-style-option" data-tag-palette="${value}"><input type="radio" name="tagStyle" data-key="tagStyle" value="${value}" ${state.tagStyle===value?'checked':''} aria-label="${label}"><span class="tag-style-option-head"><span>${label}</span>${icon('check','tag-style-check')}</span><span class="tag-style-chip">${tagStyleIcon}<span>技术交流</span></span></label>`).join('')}</div></fieldset></div>`;}
const exampleMarkup=kind=>`<span class="example-caption">示例</span>${exampleLevel(state.badgeSize,state.userLevelDisplay==='level-days')}${kind==='size'?`<span class="example-tag" data-size="${state.badgeSize}">${tagStyleIcon}<span>技术交流</span></span>`:''}`;
const examplePreview=kind=>`<div class="badge-example" data-badge-example="${kind}" aria-label="${kind==='size'?'等级与用户标签':'等级显示'}示例">${exampleMarkup(kind)}</div>`;
function updateExamples(){document.querySelectorAll('[data-badge-example]').forEach(n=>n.innerHTML=exampleMarkup(n.dataset.badgeExample));}

const group=(title,body,note='')=>`<section class="group"><div class="group-title"><h2>${title}</h2></div>${body}${note?`<p class="group-foot">${note}</p>`:''}</section>`;
function applyAppearance(){document.documentElement.dataset.lightPalette=state.lightPalette;document.documentElement.dataset.darkPalette=state.darkPalette;document.documentElement.dataset.flowReadTitleColor=state.readTitleColor;document.documentElement.dataset.tagStyle=state.tagStyle;document.documentElement.dataset.theme=state.theme==='system'?(window.matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light'):state.theme;document.documentElement.dataset.flowReadingSize=Number(state.fontSize)===16?'comfortable':'standard';}

const popupGroup=body=>`<div class="popup-group">${body}</div>`;
function popup(){return `<main class="popup-stage"><section class="popup" aria-label="浏览器图标弹窗"><header>${brand()}${updateNotice.header()}</header><div class="popup-body">${popupGroup(row('theme','颜色主题','',themes())+paletteRows())}${popupGroup(commentReading(true))}${popupGroup(row('aff','清理 AFF 推广参数','如需保留，可右键选择「保留 AFF 打开」'))}</div><footer><a class="primary" href="options.html#appearance" data-open-options>查看所有设置</a></footer></section></main>`;}
function appearance(){return group('主题与排版',row('theme','颜色主题','选择「跟随系统」时，自动切换浅色或深色。',themes())+paletteRows()+readTitleColors()+row('readingDensity','页面排版','调整帖子列表、正文和评论的留白，字号保持不变。',segment('readingDensity','页面排版',[['standard','标准'],['compact','紧凑']]))+densityPreview()+row('fontSize','阅读字号','调整帖子标题、正文和评论的阅读字号。',sizes())+`<div class="live-preview"><small>字号预览</small><div class="sample-title">记录日常，分享发现</div><div class="sample-body">聊聊最近的体验，让每一次分享都更容易阅读。</div><div class="sample-comment">评论：说说你的想法，一起交流。</div></div>`)+group('侧栏显示',row('showHotRanking','显示热榜','在侧栏显示「热榜」，支持实时榜、日榜和周榜。')+row('showAds','显示 NodeSeek 侧栏广告','仅控制侧栏广告，保留社区服务入口。'))+group('用户等级与标签',row('showUserLevels','显示用户等级','在所选位置显示用户等级，未知等级不显示。')+(state.showUserLevels?`<div class="child-options">${row('userLevelDisplay','显示内容','天数表示加入 NodeSeek 的时长。',segment('userLevelDisplay','等级显示内容',[['level','仅等级'],['level-days','等级＋天数']]),'content')}<div class="child-field" role="group" aria-labelledby="level-locations-label"><div class="setting-name" id="level-locations-label">显示位置</div><div class="checks">${[['showUserLevelsInList','帖子列表'],['showUserLevelsInPost','帖子作者'],['showUserLevelsInComments','评论区'],['showUserLevelsInProfile','主页与资料卡'],['showUserLevelsInMessages','私信']].map(([k,l])=>`<label><input type="checkbox" data-key="${k}" ${state[k]?'checked':''}>${l}</label>`).join('')}</div></div></div>`:'')+row('badgeSize','等级与用户标签大小','同时调整等级徽章和自定义用户标签。',segment('badgeSize','等级与标签大小',[['standard','标准'],['comfortable','舒适']]),'size')+tagStyleOptions());}
function commentReading(compact=false){return row('nested','评论增强（楼中楼）',compact?'开启时默认关闭「显示签名栏」，可手动开启。':'开启时默认关闭「显示签名栏」，可手动开启。评论不超过 20 页时自动整理，超过 20 页需点击「整理评论」；未完成时可重新整理。')+(state.nested?`<div class="child-options">${row('showMentions','显示回复头 @ 用户名',compact?'':'显示楼中楼评论开头的「@用户名」，方便识别回复对象。')}</div>`:'')+row('autoPagination','自动加载下一页',state.nested?'楼中楼已包含此功能，无需单独开启。':compact?'滚动到评论底部时加载。':'滚动到评论底部时，继续加载下一页。')+row('showSignatures','显示签名栏',compact?'':'显示帖子和评论作者的签名。')+(state.showSignatures?`<div class="child-options" role="group" aria-label="签名字号">${row('uniformSignatureFont','统一签名栏字号','关闭后保留签名原有字号。')}</div>`:'')+row('collapseLong','自动折叠长回复',compact?'仅折叠评论，不影响正文。':'仅折叠较长的评论，不折叠帖子正文。');}
function reading(){return group('帖子与回复',row('postOpenMode','帖子打开方式','适用于帖子标题，以及正文和评论中的站内链接。',segment('postOpenMode','帖子打开方式',[['current','当前标签页'],['new','新标签页']]))+row('topicPreviewEnabled','显示预览按钮','在帖子列表显示「预览」按钮，免跳转快速查看正文。')+row('commentLinkPreviewEnabled','评论链接悬停预览','悬停评论中的站内帖子链接，查看标题、作者、分类、时间和正文摘要。')+row('replyDockEnabled','悬浮回复框','桌面端回复时悬浮显示输入框；关闭后恢复原站位置。'))+group('评论阅读',commentReading());}
function tools(){return group('常用工具',row('attendance','自动签到','登录后，每天首次打开 NodeSeek 时自动签到。',`<select data-key="attendance" aria-label="自动签到方式">${[['off','关闭'],['fixed','鸡腿 ×5'],['random','试试手气']].map(([v,t])=>`<option value="${v}" ${state.attendance===v?'selected':''}>${t}</option>`).join('')}</select>`)+row('externalImage','图片上传方式',state.externalImage==='external'?'仅使用已有 NodeImage 助手，不启用 Flow 上传。':'优先使用已安装的 NodeImage 助手上传；未检测到助手时，由 Flow 上传至 NodeImage，首次需授权 NodeImage。',`<select data-key="externalImage" aria-label="图片上传方式"><option value="auto" ${state.externalImage==='auto'?'selected':''}>自动识别助手</option><option value="external" ${state.externalImage==='external'?'selected':''}>仅使用已有助手</option></select>`)+row('phrases','常用语','与输入框中的常用语共用同一份列表。','<a class="button-link manage-link manage-tool" href="#phrases">管理常用语</a>'))+group('本地记录',row('showBrowsingStats','显示浏览统计','在个人卡片显示浏览时长；关闭后停止统计，并清空本浏览器保存的全部浏览时长数据。')+row('recordRecentHistory','最近查看','显示「最近查看」模块；关闭后隐藏模块、停止记录并清空已有记录。')+'<div id="field-searchHistory" data-search-records-settings></div>')+group('外部链接',row('directExternalLinks','外链直达','跳过站内中转页，直接打开外部链接。')+row('aff','清理 AFF 推广参数','清理链接中已识别的推广参数。右键选择「保留 AFF 打开」，可临时保留推广参数。')+(state.aff?`<div class="rule-editor"><label for="domains">保留 AFF 的域名（每行一个）</label><p class="hint domain-scope">名单内域名始终保留 AFF，子域名需另填。</p><textarea id="domains" placeholder="example.com&#10;shop.example.com" spellcheck="false">${esc(domainsDraft)}</textarea><div class="editor-footer"><span class="hint" id="domains-hint">${domainsDraft===state.domains?'':'有未保存的修改'}</span><button class="save" data-save-domains>保存名单</button></div></div>`:''));}
function rules(){return group('关键词与屏蔽',row('keywords','关键词管理','在 NodeSeek 页面管理帖子列表的屏蔽词与高亮词。','<button class="button-link manage-link manage-tool" data-open-filters="keywords">管理关键词</button>')+row('highlightColors','高亮颜色','自定义关键词高亮的常用色，最多 6 种。','<button class="button-link manage-link manage-tool" data-keyword-colors>设置颜色</button>')+row('posts','手动屏蔽帖子','管理手动屏蔽的帖子，可随时取消屏蔽。','<button class="button-link manage-link manage-tool" data-open-filters="posts">查看屏蔽帖子</button>'))+group('搜索结果',searchHighlightSettings(state,row));}
function backup(){return '<div id="configuration-settings"></div>';}
const content={appearance,reading,tools,rules,backup,versions:()=>updateNotice.history(),phrases:()=>phrases.render()};
const categoryAliases={users:'appearance',links:'tools',about:'backup'};
function render(){if(!state)return;normalizeRoute();historyView?.dispose();historyView=null;updateNotice.beforeRender();disposeBackup();page=popupMode?'popup':location.hash.slice(1).split('/')[0]||'appearance';page=categoryAliases[page]||page;if(!content[page]&&page!=='popup')page='appearance';applyAppearance();document.querySelectorAll('[data-view]').forEach(a=>a.setAttribute('aria-current',(a.dataset.view==='popup')===(page==='popup')?'page':'false'));
if(page==='popup')$('#app').innerHTML=popup();else {const [,title]=page==='phrases'?['phrases','常用语']:categories.find(x=>x[0]===page);$('#app').innerHTML=`<header class="options-header"><div class="options-header-inner">${brand()}<div class="header-actions">${updateNotice.header()}</div></div></header><div class="options-layout"><aside class="sidebar"><div class="sidebar-label">插件设置</div><nav class="side-nav" aria-label="设置分类">${categories.map(([id,label])=>`<a href="#${id}" ${id===(page==='phrases'?'tools':page)?'aria-current="page"':''}>${icon(id)}${label}</a>`).join('')}</nav></aside><main class="main"><div class="page-heading"><div>${page==='phrases'?'<a class="settings-back" href="#tools">返回工具与记录</a>':''}<h1>${title}</h1>${page==='phrases'?'<p class="hint">与输入框中的常用语共用同一份列表。</p>':''}</div></div><div class="search-wrap" ${page==='phrases'?'hidden':''}>${icon('search')}<input id="settings-search" type="search" aria-label="搜索设置" placeholder="搜索设置" autocomplete="off"><button class="search-clear" aria-label="清空搜索" hidden>×</button></div><div id="settings-content">${content[page]()}</div></main></div>`;}
if(page==='backup')mountBackup();mountHistory();
if(query&&page!=='popup'&&page!=='phrases'){$('#settings-search').value=query;search(query);}
updateNotice.mount($('#app'));
setBusy(busy);
const active=$('.side-nav [aria-current=page]');if(active&&window.innerWidth<=760){const nav=$('.side-nav');nav.scrollLeft=active.offsetLeft-nav.offsetLeft-(nav.clientWidth-active.offsetWidth)/2;}
}
const searchItems=[['rules','searchResultHighlight','搜索结果高亮','搜索、关键词、高亮颜色、HEX、自定义颜色'],['reading','postOpenMode','帖子打开方式','当前标签页、新标签页、新窗口、打开帖子'],['tools','searchHistory','搜索记录','搜索历史、编辑、删除、置顶、清空、展示数量、最多显示、10、20、50、100'],['versions','versionHistory','关于版本','更新记录、版本号、更新日志、更新内容、历史版本'],['appearance','readingDensity','页面排版','标准、紧凑、密度、间距、留白'],['rules','highlightColors','高亮颜色','关键词、常用色、色板、HEX、自定义颜色'],['reading','topicPreviewEnabled','显示预览按钮','帖子预览、按钮、显示、隐藏'],['reading','commentLinkPreviewEnabled','评论链接悬停预览','作者 分类 时间 正文 摘要 链接 悬停'],['tools','showBrowsingStats','显示浏览统计','浏览时长、今日、昨日、时间、圆环、关闭、清空统计'],['tools','recordRecentHistory','最近查看','浏览记录、本机记录、历史、模块、隐藏、停止记录、清空已有记录'],['reading','replyDockEnabled','悬浮回复框','回复、输入框、停靠、浮动、原站位置'],['appearance','showHotRanking','显示热榜','侧栏、实时、日榜、周榜'],['appearance','theme','颜色主题','浅色、深色、跟随系统'],['appearance','lightPalette','浅色配色','默认白、柔灰、暖米、背景颜色'],['appearance','darkPalette','深色配色','默认深灰、柔和灰黑、暖黑、背景颜色'],['appearance','readTitleColor','已读标题颜色','浅灰、中灰、深灰、已读、颜色'],['appearance','fontSize','阅读字号','标准、舒适、标题、正文、评论'],['reading','showSignatures','显示签名栏','帖子和评论签名'],['reading','showSignatures','统一签名栏字号','签名、字体、12px、原有字号、取消统一'],['appearance','showAds','显示 NodeSeek 侧栏广告','侧栏推广、社区服务'],['reading','nested','评论增强（楼中楼）','嵌套、回复关系'],['reading','autoPagination','自动加载下一页','翻页、浏览'],['reading','collapseLong','自动折叠长回复','折叠评论'],['tools','attendance','自动签到','鸡腿 ×5、试试手气'],['appearance','showUserLevels','显示用户等级','等级、加入天数、显示位置、标签大小'],['tools','directExternalLinks','外链直达','外部链接、跳转'],['tools','aff','清理 AFF 推广参数','保留域名、名单'],['tools','externalImage','图片上传方式','上传、图片、NodeImage、自动识别助手'],['rules','keywords','关键词管理','屏蔽词、高亮词、帖子、规则、过滤'],['rules','posts','手动屏蔽帖子','取消屏蔽'],['phrases','','常用语','快捷回复、管理、短语'],['reading','nested','显示回复头 @ 用户名','楼中楼、回复对象、提及'],['appearance','badgeSize','等级与用户标签大小','标准、舒适、标签大小'],['appearance','tagStyle','自定义标签样式','颜色、默认、蓝色、绿色、紫色、橙色、玫红'],['appearance','showUserLevels','等级显示位置','帖子列表、帖子作者、评论区、主页、资料卡、私信'],['backup','reset','数据与备份','配置、导入、导出、恢复默认、重置']];
function search(query){historyView?.dispose();historyView=null;const q=query.trim().toLowerCase();$('.search-clear').hidden=!q;disposeBackup();if(!q){$('#settings-content').innerHTML=content[page]();if(page==='backup')mountBackup();mountHistory();updateNotice.mountHistory($('#settings-content'));setBusy(busy);return;}const found=searchItems.filter(r=>visibleFieldId(r[1])===r[1]).filter(r=>r.slice(2).join(' ').toLowerCase().includes(q));$('#settings-content').innerHTML=found.length?`<p class="hint" role="status" style="margin-bottom:12px">找到 ${found.length} 项设置</p>`+found.map(([p,id,t,d])=>`<a class="result" href="#${p}/${id}"><small>${categories.find(r=>r[0]===(p==='phrases'?'tools':p))[1]}</small><h2>${t}</h2><p>${d}</p></a>`).join(''):`<div class="group empty"><div>${icon('search')}</div><h2>没有找到相关设置</h2><button data-clear-search>清空搜索</button></div>`;}
function focusKey(key){document.querySelector(`[data-key="${key}"]:checked`)?.focus({preventScroll:true});if(!document.activeElement?.dataset.key)document.querySelector(`[data-key="${key}"]`)?.focus({preventScroll:true});}
async function refresh(){
 const epoch=++readEpoch;
 try{
  const [appearance,discussion,affiliate,attendance,image]=await Promise.all([
   request({type:'appearance:get'}),request({type:'discussion:get'}),request({type:'affiliate:get'}),request({type:'attendance:settings-get'}),api.storage.local.get('flowNiExternalOnly')
  ]);
  if(!alive||epoch!==readEpoch)return;
  const domains=affiliate.settings.excludedHosts.join('\n');
  if(!state||domainsDraft===domainsBase){domainsDraft=domains;domainsBase=domains;}
  state={...appearance.settings,...discussion.settings,nested:discussion.settings.enabled,aff:affiliate.settings.enabled,domains,attendance:attendance.settings.mode,externalImage:image.flowNiExternalOnly===true?'external':'auto'};
  const active=document.activeElement,key=active?.dataset.key,id=active?.id,start=active?.selectionStart,end=active?.selectionEnd;
  const popupScroll=$('.popup-body')?.scrollTop;
  render();
  if(popupScroll!==undefined&&$('.popup-body'))$('.popup-body').scrollTop=popupScroll;
  if(id==='domains'||id==='settings-search'){const field=document.getElementById(id);field?.focus({preventScroll:true});try{field?.setSelectionRange(start,end);}catch{}}
  else if(key)focusKey(key);
  else if(active?.matches('[data-search-highlight-color]'))document.querySelector('[data-search-highlight-color]')?.focus({preventScroll:true});
  return true;
 }catch(error){
  if(!alive||epoch!==readEpoch)return;
  message('读取设置失败：'+error.message,true);
  if(!state)$('#app').innerHTML=`<div class="loading-state"><p>暂时无法读取设置，原配置未改变。</p><button data-retry>重试</button>${popupMode?'<button data-open-options>打开完整设置</button>':'<button data-config-recover>导入备份或恢复默认</button>'}</div>`;
  else if(busy)render();
 }
}
async function save(messageData,key){
 if(busy)return;busy=true;setBusy(true);
 try{await request(messageData);await refresh();}
 catch(error){await refresh();message('保存失败：'+error.message,true);}
 finally{busy=false;setBusy(false);if(key)focusKey(key);}
}
function change(event){
 const node=event.target,key=node.dataset.key;if(!key||!state||busy)return;
 const value=node.type==='checkbox'?node.checked:node.value;
 let cmd;
 if(['nested','autoPagination','collapseLong','showMentions'].includes(key))cmd={type:'discussion:patch',patch:{[key==='nested'?'enabled':key]:value}};
 else if(key==='aff')cmd={type:'affiliate:set-enabled',enabled:value};
 else if(key==='attendance')cmd={type:'attendance:settings-set',mode:value};
 else if(key==='externalImage')cmd={type:'configuration:image-helper',enabled:value==='external'};
 else cmd={type:'appearance:patch',patch:{[key]:key==='fontSize'?Number(value):value}};
 void save(cmd,key);
}
function input(event){
 if(event.target.id==='settings-search'){query=event.target.value;search(query);}
 if(event.target.id==='domains'){domainsDraft=event.target.value;$('#domains-hint').textContent=domainsDraft===state.domains?'':'有未保存的修改';event.target.removeAttribute('aria-invalid');}
}
async function saveDomains(){
 if(busy)return;busy=true;setBusy(true);
 try{
  const result=await request({type:'affiliate:set-excluded-hosts',text:domainsDraft,baseExcludedHosts:domainsBase?domainsBase.split('\n'):[]});
  domainsDraft=result.settings.excludedHosts.join('\n');domainsBase=domainsDraft;await refresh();if($('#domains-hint'))$('#domains-hint').textContent='已保存';
 }catch(error){
  const field=$('#domains'),hint=$('#domains-hint');
  if(hint)hint.textContent=error.message;if(field){field.setAttribute('aria-invalid','true');field.setAttribute('aria-describedby','domains-hint');field.focus();}
  else message(error.message,true);
 }finally{busy=false;setBusy(false);}
}
async function openFilters(view,button){
 button.disabled=true;
 try{
  const tabs=await api.tabs.query({currentWindow:true});tabs.sort((a,b)=>Number(b.active)-Number(a.active));
  for(const tab of tabs){if(tab.incognito)continue;
   try{const reply=await api.tabs.sendMessage(tab.id,{type:'list-filters:open',view},{frameId:0});if(reply?.ok){const active=await api.tabs.update(tab.id,{active:true});try{if(Number.isInteger(active?.windowId))await api.windows?.update?.(active.windowId,{focused:true});}catch{}return;}}catch{}
  }
  message('请先打开或刷新一个 NodeSeek 页面，再点击此按钮。',true);
 }catch(error){message('无法打开管理页：'+error.message,true);}finally{button.disabled=false;}
}
function click(event){
 const target=event.target;
 const result=target.closest('a.result');if(result&&result.hash===location.hash){event.preventDefault();navigate();}
 if(!popupMode&&target.closest('.flow-update-notice .flow-update-more')&&location.hash==='#versions'){event.preventDefault();navigate();}

 if(target.closest('[data-search-highlight-color]')&&!busy&&state?.searchResultHighlight)keywordColors.choose(state.searchResultHighlightColor,async color=>{
  if(!alive||busy)throw Error('设置暂不可用');busy=true;setBusy(true);
  try{await request({type:'appearance:patch',patch:{searchResultHighlightColor:color}});if(alive)await refresh();}
  finally{busy=false;if(alive){setBusy(false);document.querySelector('[data-search-highlight-color]')?.focus({preventScroll:true});}}
 },()=>{if(alive)document.querySelector('[data-search-highlight-color]')?.focus({preventScroll:true});});
 if(target.closest('[data-keyword-colors]'))void keywordColors.open();
 if(target.closest('[data-retry]'))void refresh();
 if(target.closest('[data-config-recover]')){disposeBackup();$('#app').innerHTML='<main class="loading-state"><div id="configuration-settings"></div><button data-retry>重新读取设置</button></main>';mountBackup();}
 if(target.closest('[data-open-options]')){event.preventDefault();void api.runtime.openOptionsPage().catch(error=>message('无法打开设置：'+error.message,true));}
 if(target.closest('.search-clear,[data-clear-search]')){query='';$('#settings-search').value='';search('');$('#settings-search').focus();}
 if(target.closest('[data-save-domains]'))void saveDomains();
 const filters=target.closest('[data-open-filters]');if(filters)void openFilters(filters.dataset.openFilters,filters);
}
const fieldCategories=Object.fromEntries(searchItems.filter(([,id])=>id).map(([category,id])=>[id,category]));
Object.assign(fieldCategories,{phrases:'tools',domains:'tools',showMentions:'reading',uniformSignatureFont:'reading',userLevelDisplay:'appearance',...Object.fromEntries(['showUserLevelsInList','showUserLevelsInPost','showUserLevelsInComments','showUserLevelsInProfile','showUserLevelsInMessages'].map(key=>[key,'appearance']))});
function normalizeRoute(){
 if(popupMode)return;
 const [category,field]=location.hash.slice(1).split('/'),target=fieldCategories[field]||categoryAliases[category]||category;
 if(target&&target!==category)window.history.replaceState(null,'','#'+target+(field?'/'+field:''));
}
function focusField(){const id=location.hash.split('/')[1];if(!id)return window.scrollTo?.(0,0);const visible=visibleFieldId(id),fallback={domains:'aff',showMentions:'nested',uniformSignatureFont:'showSignatures',userLevelDisplay:'showUserLevels'};const target=document.getElementById('field-'+visible)||document.getElementById('field-'+(fallback[visible]||(visible.startsWith('showUserLevelsIn')?'showUserLevels':'')));if(target){target.classList.add('field-highlight');target.scrollIntoView?.({block:'center'});target.setAttribute('tabindex','-1');target.focus({preventScroll:true});}}
function navigate(){if(!state)return;query='';render();focusField();}
function changed(changes,area){
 if(area==='local'&&changes.flowKeywordHighlightsV1)void keywordColors.refresh();
 if(area!=='local'||!['nseAppearance','flowDiscussionSettingsV1','flowAffiliateSettingsV1','flowAttendanceSettingsV1','flowNiExternalOnly'].some(k=>k in changes))return;
 window.clearTimeout(refreshTimer);
 refreshTimer=window.setTimeout(()=>{if(!busy&&!document.querySelector('.flow-config[aria-busy=true]'))void refresh();},30);
}
const media=window.matchMedia('(prefers-color-scheme:dark)'),themeChanged=()=>{if(state?.theme==='system')applyAppearance();};
document.addEventListener('change',change);document.addEventListener('input',input);document.addEventListener('click',click);
window.addEventListener('hashchange',navigate);media.addEventListener('change',themeChanged);api.storage.onChanged.addListener(changed);
const ready=refresh().then(()=>{if(alive&&state&&!popupMode)focusField();});
function dispose(){historyView?.dispose();updateNotice.dispose();keywordColors.dispose();tooltips.destroy();alive=false;readEpoch++;window.clearTimeout(refreshTimer);window.clearTimeout(feedbackTimer);disposeBackup();phrases.dispose();document.removeEventListener('change',change);document.removeEventListener('input',input);document.removeEventListener('click',click);window.removeEventListener('hashchange',navigate);window.removeEventListener('pagehide',leave);window.removeEventListener('pageshow',resume);media.removeEventListener('change',themeChanged);api.storage.onChanged.removeListener(changed);}
// Cached documents retain their controls and drafts; only final navigation disposes them.
const leave=event=>{if(!event.persisted)dispose();},resume=event=>{if(event.persisted&&alive)void refresh();};
window.addEventListener('pagehide',leave);window.addEventListener('pageshow',resume);return {ready,refresh,dispose};
}
