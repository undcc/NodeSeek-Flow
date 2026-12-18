import {pageObserver,editorObserver} from './appearance-dom.mjs';
import {appearanceBrowsingTime} from './appearance-browsing-time.mjs';
import {messageArchiveClient} from './message-archive-client.mjs';
import {appearanceSearchHighlights} from './appearance-search-highlights.mjs';
import {commentLinkPreview} from './appearance-comment-link-preview.mjs';
import {postOpening} from './post-opening.mjs';
import {installSearchRecordsClient} from './search-records-client.mjs';
import {stickyHeaderLayout} from './sticky-header.mjs';
import {flowBackupSend,initializeBackupDocument,cancelBackupReads} from './backup-site-client.mjs';
import {installBackupSearchBridge} from './backup-search.mjs';
import {flowTooltips} from './appearance-tooltips.mjs';
initializeBackupDocument();
installBackupSearchBridge(window,chrome);
installSearchRecordsClient(window,chrome);
import {paintAppearanceRoot,appearanceHeaderShells,claimAppearanceDocument} from './appearance-startup.mjs';

const flowFrame=isFlowPreviewFrame(document);
const flowTop=window===window.top;
if(flowFrame)document.documentElement?.setAttribute("data-flow-preview-frame", "");
const flowInitialize=(flowTop||flowFrame)&&!globalThis.__nodeSeekFlowAppearance;
const flowClaimed=flowInitialize&&claimAppearanceDocument(document);
if(flowInitialize&&!flowClaimed){
  globalThis.__nodeSeekFlowAppearance=true;
  globalThis.__flowAppearanceBoot?.handoff();
  // Preserve existing controls and unsaved drafts when their old context is gone.
  const refresh=()=>{if(!document.body||document.querySelector('#flow-status'))return;const n=document.createElement('div');n.id='flow-status';n.className='flow-status';n.dataset.flowOwned='';n.setAttribute('role','status');n.textContent='扩展连接已更新，请刷新页面';document.body.append(n);};
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',refresh,{once:true});else refresh();
}
if (flowClaimed) {
  // The realm guard also prevents repeated setup within the current sandbox.
  globalThis.__nodeSeekFlowAppearance=true;
  let settings=null,request=0,pendingStatus='',authoritative=false,previewDisposed=false,suspended=false,parsedFrame=false;
  let previewInitialized=!flowFrame,previewCancel=null,previewAgain=false,previewFollowup=null,readingValue,readingPending=false;
  flowTooltips(document,{enabled:()=>document.documentElement.hasAttribute('data-flow-style')});
  const earlyAppearance=globalThis.__flowAppearanceBoot;earlyAppearance?.handoff();
  let initialAppearance=earlyAppearance?.ready;
  const stickyHeader=stickyHeaderLayout(document);
  const PageObserver=pageObserver(document),EditorObserver=editorObserver(document,PageObserver);
  const media=matchMedia('(prefers-color-scheme: dark)'),adapter=appearanceDOM(document,{PageObserver,navigation:earlyAppearance?.navigation,quickNavigationOptions:{readCollapsed:()=>settings?.quickNavCollapsed===true,saveCollapsed:async value=>{try{await api({type:'appearance:patch',patch:{quickNavCollapsed:value}});await load();}catch(error){showStatus('快捷导航状态保存失败：'+error.message);throw error;}}}}),postLinks=postOpening(document,{preview:flowFrame}),recent=appearanceRecentHistory(document,{topLevel:flowTop,onPreview:(...args)=>preview.openPost(...args)}),preview=topicPreview(document,{onView:doc=>{recent.previewChanged(doc);browsing.previewChanged(doc);}}),levels=userLevels(document,{notificationAccount:userTagsAccount,cacheClient:levelCacheClient(message=>chrome.runtime.sendMessage(message))}),hot=appearanceHotRanking(document,{topLevel:flowTop,onPreview:preview.openPost}),attendance=appearanceAttendance(document,{topLevel:flowTop,afterBalance:()=>{if(!previewDisposed&&!suspended&&settings)adapter.sync();}});
  const accountCache=appearanceAccountCache(document,{topLevel:flowTop});
  const browsing=appearanceBrowsingTime(document,{accountOf:accountCardIdentity,topLevel:flowTop,privateMode:()=>!!chrome.extension?.inIncognitoContext});
  const firstHints=appearanceFirstActionHints(document,{api,accountOf:doc=>userTagsAccount(doc)||'guest',topLevel:flowTop});
  const onFirstAction=(...args)=>{void firstHints.show(...args);};
  const bookmarks=appearanceCommentBookmarks(document,{api,accountOf:userTagsAccount,report:showStatus,topLevel:flowTop,onFirstAction});
  const externalLinks=appearanceExternalLinks(document,{PageObserver,onContext:context=>api({type:'affiliate:context',...context})});
  let attendancePrefRevision=0;
  async function loadAttendancePreference(){const token=++attendancePrefRevision;try{const saved=await chrome.storage.local.get(ATTENDANCE_SETTINGS_KEY);if(token===attendancePrefRevision&&!previewDisposed&&!suspended)attendance.setAutomatic(attendanceSettings(saved[ATTENDANCE_SETTINGS_KEY]).mode);}catch{if(token===attendancePrefRevision&&!suspended)attendance.setAutomatic('off');}}
  void loadAttendancePreference();
  let affiliateState=AFFILIATE_DEFAULTS,affiliateLoaded=false,affiliateRequest=0;
  function syncAffiliate(){if(flowFrame&&!previewInitialized)apply();else externalLinks.sync({active:!!(authoritative&&settings),direct:!!settings?.directExternalLinks,affiliate:affiliateLoaded?affiliateState:AFFILIATE_DEFAULTS});}
  async function loadAffiliate(){const token=++affiliateRequest;try{const saved=await chrome.storage.local.get(AFFILIATE_SETTINGS_KEY);if(token!==affiliateRequest||previewDisposed||suspended)return;affiliateState=affiliateSettings(saved[AFFILIATE_SETTINGS_KEY]);affiliateLoaded=true;syncAffiliate();}catch{if(token===affiliateRequest&&!previewDisposed&&!suspended){affiliateLoaded=false;affiliateState=AFFILIATE_DEFAULTS;syncAffiliate();}}}
  const earlyTitle=appearanceEarlyTitle(document,{topLevel:flowTop,preview:flowFrame});
  const pmArchive=messageArchiveClient(document,{api,accountOf:userTagsAccount,highlight:()=>settings,report:showStatus,refresh:()=>pmContacts.refreshArchive()});
  const pmContacts = messageContacts(document, {accountOf:userTagsAccount, api, archive:pmArchive,tagsFor:(uid,owner)=>tags.labelsFor(uid,owner), report:showStatus});
  function syncLevels(){levels.sync(authoritative&&settings.showUserLevels,{list:settings.showUserLevelsInList,post:settings.showUserLevelsInPost,comments:settings.showUserLevelsInComments,profile:settings.showUserLevelsInProfile,messages:settings.showUserLevelsInMessages},settings.userLevelDisplay);}
  const profiles=appearanceProfileCard(document,{afterChange:()=>{if(settings&&!previewDisposed&&!suspended){syncLevels();tags.sync(authoritative);rulings.sync(authoritative);}},acceptLevel:(id,detail,at)=>levels.seed(id,detail,at)});
  const tags=appearanceUserTags(document,{PageObserver,topLevel:flowTop,closeProfile:()=>profiles.close(),onTagsChanged:()=>pmContacts.refreshSearch()});
  const profileActions=appearanceProfileActions(document);
  const rulings=appearanceRulings(document,{topLevel:flowTop,closeProfile:()=>profiles.close()});
  const searchHighlights=appearanceSearchHighlights(document,{topLevel:flowTop});
  const filters=appearanceListFilters(document,{api,accountOf:userTagsAccount,topLevel:flowTop,report:showStatus,onFirstAction});

  const postShareEntryVisible=RELEASE_CAPABILITIES.postShare;
  const postShare=appearancePostShare(document,{accountOf:userTagsAccount});
  const phrases=appearanceQuickPhrases(document,{EditorObserver,api,account:()=>userTagsAccount(document)});
  const nq=appearanceNq(document,{EditorObserver,api,account:()=>userTagsAccount(document),access:tqAccessClient(chrome)}),nqPreview=appearanceNqPreview(document,{EditorObserver});
  let niExternal=false,niLoaded=false;
  const ni=nodeImageEditors(document,{EditorObserver,account:()=>userTagsAccount(document),api,externalOnly:()=>niExternal});
  const customStickers=appearanceCustomStickers(document,{EditorObserver,api,account:()=>userTagsAccount(document),uploads:ni});
  const valueCalculator=appearanceValueCalculator(document,{EditorObserver,api:message=>api({...message,account:userTagsAccount(document)}),uploads:ni,account:()=>userTagsAccount(document),topLevel:flowTop,preview:flowFrame});
  let niRequest=0;
  async function loadNodeImagePreference(){if(!/^\/(?:new-discussion|post-\d+-\d+|notification)\/?$/.test(location.pathname))return;const token=++niRequest;try{const r=await chrome.storage.local.get('flowNiExternalOnly');if(token!==niRequest||previewDisposed||suspended)return;niExternal=r.flowNiExternalOnly===true;niLoaded=true;if(flowFrame&&!previewInitialized)apply();else syncUploadEditors();}catch{}}
  void loadNodeImagePreference();
  chrome.storage.onChanged.addListener((r,area)=>{if(previewDisposed||suspended)return;if(area==='local'&&r.nseUserLevelCache)levels.cacheChanged(r.nseUserLevelCache.newValue);if(area==='local'&&r.flowNiExternalOnly){niExternal=r.flowNiExternalOnly.newValue===true;if(flowFrame&&!previewInitialized)apply();else ni.refresh();}});
  chrome.runtime.onMessage?.addListener((m,s,reply)=>{if(s.id!==chrome.runtime.id||previewDisposed||suspended)return;if(m?.type?.startsWith('nq:')){reply(RELEASE_CAPABILITIES.nqImport?nq.message(m):{ok:false,error:'nq_import_disabled'});return;}if(m?.type==='browsing-time:confirm')reply({confirmed:!!(flowTop&&authoritative&&settings&&browsing.confirm(m.account))});if(m?.type==='account-card:confirm')reply({confirmed:!!(flowTop&&authoritative&&settings&&!previewDisposed&&!suspended&&accountCardIdentity(document)===m.uid)});if(m?.type==='message-archive:confirm')reply({confirmed:!!(flowTop&&authoritative&&settings&&userTagsAccount(document)===m.account)});if(m?.type==='list-filters:confirm-account')reply({confirmed:!!(authoritative&&settings&&filters.confirm(m.account))});if(flowTop&&m?.type==='list-filters:open'&&(s.url===chrome.runtime.getURL('popup.html')||settingsPageSender(s,chrome.runtime.id))){if(authoritative&&settings){if(m.view==='posts')filters.openLibrary();else void filters.open();reply({ok:true});}else reply({ok:false});}if(m?.type==='nodeimage:confirm')reply({ok:ni.confirm(m.ticket,m.account)});if(m?.type==='nodeimage:confirm-upload')reply({ok:ni.current(m.id,m.account)});});
  chrome.runtime.onMessage?.addListener((m,s,reply)=>{
    if(s.id!==chrome.runtime.id||previewDisposed||suspended)return;
    if(m?.type==='preview:describe-document')reply({href:flowFrame&&authoritative&&settings
      &&isFlowPreviewFrame(document)&&userTagsAccount(document)===m.account
      &&previewPostURL(location.href,location.origin)?location.href:null});
    if(m?.type==='affiliate:resolve-context')reply({url:externalLinks.resolveContext(m.nonce,m.linkUrl)});
    if(m?.type==='affiliate:menu-error')showStatus(m.text||'链接已变化，请重新右键选择');
    if(m?.type==='early-title:describe-preview')reply({href:flowFrame&&authoritative&&settings&&isFlowPreviewFrame(document)
      &&earlyTitlePage(document)?.id===m.id?location.href:null});
    if(flowTop&&(m?.type==='affiliate:confirm-preview'||m?.type==='early-title:confirm-preview'))reply({confirmed:!!(authoritative&&settings&&preview.ownsPostDocument(m.href))});
  });
  if (flowTop) chrome.runtime.onMessage?.addListener((message, sender, respond) => {
    if (message?.type !== 'user-tags:confirm-preview' || sender.id !== chrome.runtime.id) return;
    const confirmed = authoritative && settings && preview.ownsPostDocument(message.href)
      && userTagsAccount(document) === message.account;
    respond({confirmed: Boolean(confirmed)});
  });
  const discussion=appearanceDiscussion(document,{afterChange:()=>{if(!previewDisposed&&!suspended&&settings){adapter.sync();syncLevels();tags.sync(authoritative);bookmarks.sync(authoritative);}}});
  const commentLinks=commentLinkPreview(document,{PageObserver,queue:discussion.queue,accountOf:userTagsAccount});
  const pagination=appearancePagination(document,{queue:discussion.queue,afterChange:()=>{if(!previewDisposed&&!suspended&&settings){adapter.sync();pmContacts.sync(flowTop && authoritative);preview.sync();firstHints.sync(authoritative);filters.sync(authoritative);searchHighlights.sync(authoritative&&settings.searchResultHighlight,settings.searchResultHighlightColor);syncLevels();tags.sync(authoritative);bookmarks.sync(authoritative);}}});
  let readingPrefs={...DISCUSSION_DEFAULTS};
  let readingRequest=0;
  async function loadReadingPreference(){const token=++readingRequest;try{const value=await chrome.storage.local.get(DISCUSSION_KEY);if(token!==readingRequest||previewDisposed||suspended)return;readingPrefs=discussionSettings(value?.[DISCUSSION_KEY]);if(document.documentElement.dataset.flowCollapseLong!==String(readingPrefs.collapseLong))document.documentElement.dataset.flowCollapseLong=String(readingPrefs.collapseLong);if(readingPrefs.enabled&&/^\/post-/.test(location.pathname))document.documentElement?.setAttribute('data-flow-discussion-loading','');readingValue=value?.[DISCUSSION_KEY];if(flowFrame&&!previewInitialized){readingPending=true;apply();}else{discussion.settingsChanged(readingValue);pagination.sync(readingPrefs.enabled||readingPrefs.autoPagination);}}catch{}}
  void loadReadingPreference();
  try{if(/^\/post-/.test(location.pathname)&&localStorage.getItem('flowDiscussionEnabledHintV2')==='true')document.documentElement?.setAttribute('data-flow-discussion-loading','');}catch{}
  const loadingGuard=setTimeout(()=>{if(!document.querySelector('.flow-discussion-toolbar'))document.documentElement?.removeAttribute('data-flow-discussion-loading');},8000);
  try{settings=earlyAppearance?.settings||readAppearanceHint(localStorage);}catch{/* Site storage can be disabled. */}
  const themeSync=appearanceTheme(document,{save:async theme=>{await api({type:'appearance:patch',patch:{theme}});await load();},report:showStatus});
  const element=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
  const observer=new PageObserver(records=>{
    if(previewDisposed||suspended)return;
    // Adapt only closed parser subtrees.

    if(document.readyState==='loading'&&!parsedFrame){if(domReady()){parsedFrame=true;apply();}else applyRoot();return;}
    if(!settings)return;
    if(!appearancePageChanged(records))return;
    // Tags observe the list directly. Only level badges need to follow recycled rows.
    if(pmContacts.windowShift(records)){syncLevels();return;}
    apply();
  });
  function observe(){if(previewDisposed||suspended)return;observer.observe(document,{childList:true,characterData:true,subtree:true,attributes:true,attributeFilter:['href']});}
  function domReady(){return document.readyState!=='loading'||!!document.querySelector('#nsk-frame')?.nextElementSibling;}
  function applyRoot(){
    if(previewDisposed||suspended)return;
    const root=document.documentElement;if(!root)return;
    if(flowFrame)root.setAttribute("data-flow-preview-frame", "");
    if(!settings)return;
    paintAppearanceRoot(document,settings,media.matches);
    if(flowFrame&&!previewInitialized){
      postLinks.sync(authoritative?settings.postOpenMode:'current');
      externalLinks.sync({active:authoritative,direct:!!settings.directExternalLinks,affiliate:affiliateLoaded?affiliateState:AFFILIATE_DEFAULTS});
      if(authoritative)notifyPreviewBodyReady(document);
      return;
    }
    appearanceHeaderShells(document,true);
    adapter.prime();
    stickyHeader.sync(flowTop);
    accountCache.sync(authoritative);
    // Public cached rankings may mount once their own native anchor is complete.
    hot.sync(authoritative&&settings.showHotRanking!==false);
    themeSync.sync(authoritative?settings:null,root.dataset.flowStyle);
  }
  function clearRoot(){browsing.reset();firstHints.reset();stickyHeader.sync(false);accountCache.reset();appearanceHeaderShells(document,false);document.documentElement?.removeAttribute('data-flow-separate-categories');document.documentElement?.removeAttribute('data-flow-list-page');themeSync.sync(null);valueCalculator.reset();customStickers.sync(false);ni.sync(false);phrases.sync(false);nq.sync(false);nqPreview.sync(false);const root=document.documentElement;if(!root)return;delete root.dataset.flowPreviewButtons;delete root.dataset.flowReplyDock;delete root.dataset.flowStyle;delete root.dataset.flowDensity;delete root.dataset.flowPage;delete root.dataset.flowSignatures;delete root.dataset.flowAds;delete root.dataset.flowReadingSize;delete root.dataset.flowBadgeSize;root.style.removeProperty('--flow-font');}
  function cancelPreviewInitialization(){
    previewCancel?.();previewCancel=null;previewAgain=false;clearTimeout(previewFollowup);previewFollowup=null;
  }
  function restoreAppearance(error){cancelPreviewInitialization();postLinks.reset();externalLinks.reset();commentLinks.reset();pagination.reset();discussion.reset();attendance.reset();recent.reset();bookmarks.reset();earlyTitle.reset();hot.reset();rulings.reset();filters.reset();searchHighlights.reset();postShare.reset();profiles.reset();profileActions.reset();tags.reset();levels.reset();pmContacts.reset();preview.reset();adapter.reset();clearRoot();showStatus('外观适配未完成，已还原原站。'+error.message);}
  function syncUploadEditors(){ni.sync(!!(niLoaded&&authoritative&&settings));customStickers.sync(!!(niLoaded&&authoritative&&settings&&!chrome.extension?.inIncognitoContext));valueCalculator.sync(!!(RELEASE_CAPABILITIES.valueCalculator&&niLoaded&&authoritative&&settings&&!chrome.extension?.inIncognitoContext&&(flowTop||flowFrame)));}
  function syncEditors(){
    syncUploadEditors();
    phrases.sync(!!(authoritative&&settings&&!chrome.extension?.inIncognitoContext));
    nq.sync(!!(RELEASE_CAPABILITIES.nqImport&&authoritative&&settings&&!chrome.extension?.inIncognitoContext));
    nqPreview.sync(!!(authoritative&&settings&&/^\/(?:new-discussion|post-\d+-\d+)\/?$/.test(location.pathname)));
  }
  function syncPostFeatures(){
    if(settings){commentLinks.sync(authoritative&&settings.commentLinkPreviewEnabled);adapter.sync();pmContacts.sync(flowTop && authoritative);preview.sync();syncLevels();profiles.sync(authoritative);tags.sync(authoritative);profileActions.sync(authoritative);rulings.sync(authoritative);firstHints.sync(authoritative);filters.sync(authoritative);searchHighlights.sync(authoritative&&settings.searchResultHighlight,settings.searchResultHighlightColor);postShare.sync(authoritative&&postShareEntryVisible);}
  }
  function syncReadingFeatures(){
    if(settings){appearanceHeaderShells(document,true);hot.sync(authoritative&&settings.showHotRanking!==false);bookmarks.sync(authoritative);earlyTitle.sync(authoritative);recent.sync(authoritative&&settings.recordRecentHistory!==false);attendance.sync(authoritative);accountCache.sync(authoritative);browsing.sync(authoritative&&settings.showBrowsingStats!==false);if(authoritative){if(readingPending){readingPending=false;discussion.settingsChanged(readingValue);}discussion.sync();pagination.sync(readingPrefs.enabled||readingPrefs.autoPagination);}}
  }
  function apply(){
    if(previewDisposed||suspended)return;
    observer.disconnect();
    try{
      applyRoot();
      postLinks.sync(authoritative&&settings?settings.postOpenMode:'current');
      externalLinks.sync({active:!!(authoritative&&settings),direct:!!settings?.directExternalLinks,affiliate:affiliateLoaded?affiliateState:AFFILIATE_DEFAULTS});
      if(!domReady())return;
      parsedFrame=true;
      if(flowFrame&&!previewInitialized){
        if(!authoritative||!settings)return;
        if(previewCancel){previewAgain=true;return;}
        const token=request,owner=userTagsAccount(document),href=location.href;
        previewAgain=false;
        const valid=()=>!previewDisposed&&!suspended&&authoritative&&!!settings&&request===token&&location.href===href&&userTagsAccount(document)===owner&&isFlowPreviewFrame(document);
        const stage=fn=>()=>{observer.disconnect();try{fn();}finally{observe();}};
        previewCancel=previewInitialization(window,[syncEditors,syncPostFeatures,()=>{syncReadingFeatures();previewInitialized=true;applyRoot();if(pendingStatus)showStatus(pendingStatus);}].map(stage),{
          valid,
          complete:finished=>{previewCancel=null;previewInitialized=finished;if(!finished||previewAgain){previewFollowup=setTimeout(()=>{previewFollowup=null;apply();},0);}},
          failed:error=>{previewCancel=null;restoreAppearance(error);}
        });
        return;
      }
      syncEditors();syncPostFeatures();syncReadingFeatures();
      if(pendingStatus)showStatus(pendingStatus);
      if(flowFrame&&authoritative&&settings)notifyPreviewBodyReady(document);
    }catch(error){restoreAppearance(error);}
    finally{observe();}
  }
  function showStatus(text){if(previewDisposed||suspended)return;if(!document.body||document.readyState==='loading'){pendingStatus=text;return;}pendingStatus='';let n=document.querySelector('#flow-status');if(!n){n=element('div','flow-status');n.id='flow-status';n.setAttribute('role','status');n.dataset.flowOwned='';document.body.append(n);}n.textContent=text;}
  async function api(message){const response=await flowBackupSend(message);if(!response?.ok)throw Object.assign(Error(response?.error||'扩展连接已更新，请刷新页面'),{code:response?.code});return response.data;}
  // Read authoritative preferences directly from extension storage.
  // Apply cached paint hints until those preferences load.

  function cache(value){try{writeAppearanceHint(localStorage,value);}catch{/* Getter may throw. */}}
  async function load(){if(previewDisposed||suspended)return;cancelPreviewInitialization();const token=++request;try{const pending=initialAppearance;initialAppearance=null;const early=pending?await pending:null;if(early?.error)throw early.error;const result=early?early.settings:await readAppearance(chrome.storage.local);if(token===request){settings=result;authoritative=true;cache(settings);apply();}}catch(e){if(token===request){settings=null;cache(null);postLinks.reset();externalLinks.reset();commentLinks.reset();pagination.reset();discussion.reset();attendance.reset();recent.reset();bookmarks.reset();earlyTitle.reset();hot.reset();rulings.reset();filters.reset();searchHighlights.reset();postShare.reset();profiles.reset();profileActions.reset();tags.reset();levels.reset();pmContacts.reset();preview.reset();adapter.reset();clearRoot();showStatus(e.message);}}}
  if(flowTop)chrome.runtime.onMessage.addListener((message,sender,respond)=>{
    if(message?.type!=='attendance:completed'||sender.id!==chrome.runtime.id||previewDisposed||suspended)return;
    attendance.completed(message.uid);respond({ok:true});
  });
  chrome.storage.onChanged.addListener((changes,area)=>{if(previewDisposed||suspended)return;if(area==='local'&&changes[KEYWORD_HIGHLIGHTS_KEY])filters.highlightChanged();if(area==='local'&&changes.flowBackupGenerationV1){bookmarks.reset();pmContacts.reset();tags.reset();recent.reset();if(settings)apply();}if(area==='local'&&changes[ATTENDANCE_SETTINGS_KEY])void loadAttendancePreference();if(area==='local'&&changes[AFFILIATE_SETTINGS_KEY])loadAffiliate();if(area==='local' && Object.hasOwn(changes,pmContacts.storageKey()))void pmContacts.reload();if(area==='local'&&Object.hasOwn(changes,bookmarks.storageKey()))bookmarks.changed();if(area==='local'&&changes[RECENT_HISTORY_KEY])recent.changed();if(area==='local'&&changes[LIST_FILTERS_KEY])filters.changed();if(area==='local'&&changes.flowQuickPhrasesV1)phrases.changed();if(area==='local'&&changes[USER_TAGS_KEY])tags.changed();if(area==='local'&&changes.flowDiscussionSettingsV1){readingValue=changes.flowDiscussionSettingsV1.newValue;readingPrefs=discussionSettings(readingValue);if(flowFrame&&!previewInitialized){readingPending=true;apply();}else{discussion.settingsChanged(readingValue);pagination.sync(readingPrefs.enabled||readingPrefs.autoPagination);}}if(area==='local'&&(changes.nseAppearance||changes.nse))load();});
  media.addEventListener('change',()=>{if(settings?.theme==='system')apply();});
  window.addEventListener('popstate',apply);
  // The parent releases its own frame before removal; late async reads must not restart it.
  if(flowFrame)document.addEventListener('flow-preview-dispose',()=>{
    if(previewDisposed)return;previewDisposed=true;cancelPreviewInitialization();cancelBackupReads();stickyHeader.dispose();themeSync.dispose();valueCalculator.reset();customStickers.sync(false);ni.sync(false);phrases.sync(false);nq.sync(false);nqPreview.sync(false);request++;observer.disconnect();clearTimeout(loadingGuard);
    postLinks.reset();externalLinks.dispose();commentLinks.dispose();pagination.reset();discussion.dispose();attendance.reset();recent.reset();bookmarks.reset();earlyTitle.reset();hot.reset();rulings.reset();filters.reset();searchHighlights.reset();postShare.reset();profiles.reset();profileActions.reset();tags.reset();levels.suspend();preview.reset();adapter.reset();
  },{once:true});
  window.addEventListener('pagehide',()=>{browsing.pagehide();suspended=true;cancelPreviewInitialization();previewInitialized=!flowFrame;authoritative=false;request++;affiliateRequest++;attendancePrefRevision++;niRequest++;readingRequest++;observer.disconnect();firstHints.reset();pmContacts.reset();accountCache.reset();themeSync.suspend();valueCalculator.reset();customStickers.sync(false);ni.sync(false);phrases.sync(false);nq.sync(false);nqPreview.sync(false);postLinks.reset();externalLinks.reset();commentLinks.reset();pagination.reset();discussion.reset();attendance.reset();recent.reset();bookmarks.reset();earlyTitle.reset();hot.reset();rulings.reset();filters.reset();searchHighlights.reset();postShare.reset();profiles.reset();profileActions.reset();tags.reset();levels.suspend();preview.reset();cancelBackupReads();});
  window.addEventListener('hashchange',apply);
  window.addEventListener('pageshow',event=>{if(event.persisted&&!previewDisposed){suspended=false;load();loadAffiliate();void loadAttendancePreference();void loadNodeImagePreference();void loadReadingPreference();}});
  document.addEventListener('readystatechange',apply);
  applyRoot();
  observe();
  load();
  loadAffiliate();
}
