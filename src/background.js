importScripts('appearance-core.js','appearance-store.js','hot-ranking-client.js','user-level-cache.js','attendance-guard.js','account-card-cache.js','recent-history.js','browsing-time-worker.js','user-tags.js','nodeimage-worker.js','message-contacts-store.js','comment-bookmarks-store.js','affiliate-worker.js','quick-phrases-store.js','custom-stickers-store.js','rulings-client.js','list-filters.js','keyword-highlights.js','preview-sender.js','nq-worker.js','configuration.js','search-records-worker.js','post-share-worker.js','value-rates-worker.js','update-notice-worker.js');
const updateNotices=updateNoticeService(chrome);
const noticeError=error=>console.warn('Update notice:',error.message);
chrome.runtime.onInstalled.addListener(details=>{void updateNotices.installed(details).catch(noticeError);});
chrome.runtime.onStartup.addListener(()=>{void updateNotices.restoreIcon().catch(noticeError);});
void updateNotices.restoreIcon().catch(noticeError);
const valueRates=RELEASE_CAPABILITIES.valueCalculator?valueRatesService({local:chrome.storage.local,session:chrome.storage.session}):null;
const configuration=configurationStore(chrome.storage.local);
const backupBodies=bookmarkSnapshotDB(indexedDB);
const privateMessages=createMessageArchiveStore(createMessageArchiveDB(indexedDB));
const backup=fullBackupStore({storage:chrome.storage.local,configuration,bodies:backupBodies,archives:privateMessages,journal:backupJournalDB(indexedDB),search:backupSearchAdapter(chrome)});
void backup.recover().catch(()=>{});
const backupFailure=error=>({ok:false,error:error.message,...(error.code==='backup_generation_stale'?{code:error.code}:{})});
const previewSender=(sender,account)=>resolvePreviewSender(sender,chrome.runtime.id,account,(...args)=>chrome.tabs.sendMessage(...args));
const tqAccess=RELEASE_CAPABILITIES.nqImport?tqAccessService(chrome):null;
const nqService=RELEASE_CAPABILITIES.nqImport?nqBackground(chrome,{access:tqAccess,scope:async(sender,account)=>userTagsScope(await previewSender(sender,account),chrome.runtime.id,account,confirmTagPreview)}):null;
const shareAssets=RELEASE_CAPABILITIES.postShare?postShareAssetService(chrome.runtime.id,{prepareRequest:postShareReferrerAccess(new URL(chrome.runtime.getURL('/')).hostname,chrome.declarativeNetRequest)}):null;
const listFilters=listFiltersStore(chrome.storage.local);
const keywordHighlights=keywordHighlightsStore(chrome.storage.local);
async function confirmFilterAccount(sender,account){const options={frameId:sender.frameId};if(sender.documentId)options.documentId=sender.documentId;const result=await chrome.tabs.sendMessage(sender.tab.id,{type:'list-filters:confirm-account',account},options);return result?.confirmed===true;}
const customStickers=customStickersStore(chrome.storage.local);
const quickPhrases=quickPhrasesStore(chrome.storage.local);
const affiliateService=affiliateBackground(chrome);
const firstHints=firstActionHintsStore(chrome.storage.local);
const bookmarkStore=commentBookmarksStore(chrome.storage.local,backupBodies);
const attendanceAutomatic=attendanceAutomaticStore(chrome.storage.local);
const accountCards=accountCardCache(chrome.storage.session);
const attendanceDays=attendanceDayCache(chrome.storage.session);
const attendanceLeases=attendanceGuard(chrome.storage.session);
const rulings=rulingsClient(chrome.storage.session);
const earlyTitles=earlyTitleClient(chrome.storage.local);
const hotRankings=hotRankingClient(chrome.storage.local);
const appearanceStore=new AppearanceStore(chrome.storage.local,{publish:configuration.publish});
const userTags=userTagsStore(chrome.storage.local);
const contactIndex = messageContactsStore(chrome.storage.local);
const searchRecords=searchRecordsStore(chrome.storage.local);
const recentHistory=recentHistoryStore(chrome.storage.local);
const browsingTime=browsingTimeService(chrome);
const levelCache=userLevelCache(chrome.storage.local,{enabled:async()=>{const s=await readAppearance(chrome.storage.local);return s.showUserLevels;}});
chrome.storage.onChanged.addListener((changes,area)=>{
  if(area==='local'&&changes.nseAppearance){const s=appearanceSettings(changes.nseAppearance.newValue?.settings);if(!s.showUserLevels)void levelCache.dispatch('clear-all').catch(()=>{});}
});
async function confirmTagPreview(tabId, href, account) {
  const reply = await chrome.tabs.sendMessage(tabId, {type:'user-tags:confirm-preview', href, account}, {frameId:0});
  return reply?.confirmed === true;
}

chrome.runtime.onMessage.addListener((message,sender,respond)=>{
  if(sender.id!==chrome.runtime.id)return;
  if(['tq:access','tq:request'].includes(message?.type)){
    try{if(!tqAccess)throw Error('TQ 授权不可用。');tqAccess.message(message,sender).then(data=>respond({ok:true,data}),error=>respond({ok:false,error:error.message}));}
    catch(error){respond({ok:false,error:error.message});}return true;
  }
  if(message?.type?.startsWith('search-records:')){
    const source=searchRecordsSender(sender,chrome.runtime.id),op=message.type.slice('search-records:'.length);
    if(!source){respond({ok:false,error:'搜索记录来源无效'});return;}
    backup.run(async()=>{if(op!=='get')await backup.requireGeneration(message);return searchRecords.dispatch(op,message,source);}).then(data=>respond({ok:true,data}),error=>respond(backupFailure(error)));return true;
  }
  if(message?.type?.startsWith('update-notice:')){
    if(!updateNoticeSender(sender,chrome)){respond({ok:false,error:'更新记录来源无效'});return;}
    updateNotices.dispatch(message).then(data=>respond({ok:true,data}),error=>respond({ok:false,error:error.message}));return true;
  }
  if(['post-share:asset','post-share:cancel'].includes(message?.type)){
    if(!shareAssets){respond({ok:false,error:'post_share_disabled'});return;}
    previewSender(sender,message.account).then(current=>shareAssets.message(message,current))
      .then(data=>respond({ok:true,data}),error=>respond({ok:false,error:error.message}));return true;
  }
  if(message?.type?.startsWith('value-rates:')){
    if(!valueRates){respond({ok:false,error:'value_calculator_disabled'});return;}
    const task=previewSender(sender,message.account).then(async current=>{
      const allowed=valueRatesSender(current,chrome.runtime.id)||(current.frameId>0&&await userTagsScope(current,chrome.runtime.id,message.account,confirmTagPreview));
      if(!allowed)throw Error('汇率请求来源无效');
      return message.type==='value-rates:save-default'?backup.run(()=>valueRates.dispatch(message)):valueRates.dispatch(message);
    });
    task.then(data=>respond({ok:true,data}),error=>respond({ok:false,error:error.message}));return true;
  }
  if(message?.type?.startsWith('nq:')){if(!nqService){respond({ok:false,error:'nq_import_disabled'});return;}nqService.message(message,sender).then(data=>respond({ok:true,data}),error=>respond({ok:false,error:error.message}));return true;}
  if(message?.type?.startsWith('configuration:')){
    const source=message.type==='configuration:image-helper'?previewSender(sender,message.account):Promise.resolve(sender);
    source.then(current=>{
      const allowed=message.type==='configuration:image-helper'?configurationPreferenceSender(current,chrome.runtime.id):configurationPopupSender(current,chrome.runtime.id);
      if(!allowed)throw Error('配置操作来源无效');
      return backup.dispatch(message);
    }).then(data=>respond({ok:true,data}),error=>respond({ok:false,error:error.message}));return true;
  }
  if(message?.type?.startsWith('list-filters:')){
    previewSender(sender,message.account).then(async current=>{const scope=await listFiltersScope(current,chrome.runtime.id,message.account,confirmFilterAccount,confirmTagPreview);if(!scope)throw Error('filters_sender');if(message.type==='list-filters:hint')return backup.run(()=>firstHints('blocked',scope));return backup.run(()=>listFilters.dispatch(message.type.slice('list-filters:'.length),scope,message,()=>confirmFilterAccount(current,message.account)));}).then(data=>respond({ok:true,data}),error=>respond({ok:false,error:error.message}));return true;
  }
  if(['keyword-palette:get','keyword-palette:put'].includes(message?.type)){
    Promise.resolve().then(async()=>{
      let current=async()=>true;
      if(!configurationPopupSender(sender,chrome.runtime.id)){
        const source=await previewSender(sender,message.account),scope=await listFiltersScope(source,chrome.runtime.id,message.account,confirmFilterAccount,confirmTagPreview);
        if(!scope)throw Error('highlights_sender');current=()=>confirmFilterAccount(source,message.account);
      }
      return backup.run(()=>keywordHighlights.dispatch('palette-'+message.type.split(':')[1],null,message,current));
    }).then(data=>respond({ok:true,data}),error=>respond({ok:false,error:error.message}));return true;
  }
  if(message?.type?.startsWith('keyword-highlights:')){
    previewSender(sender,message.account).then(async current=>{const scope=await listFiltersScope(current,chrome.runtime.id,message.account,confirmFilterAccount,confirmTagPreview);if(!scope)throw Error('highlights_sender');return backup.run(()=>keywordHighlights.dispatch(message.type.slice('keyword-highlights:'.length),scope,message,()=>confirmFilterAccount(current,message.account)));}).then(data=>respond({ok:true,data}),error=>respond({ok:false,error:error.message}));return true;
  }
  if(message?.type?.startsWith('custom-stickers:')){
    previewSender(sender,message.account).then(async source=>{
      const scope=await listFiltersScope(source,chrome.runtime.id,message.account,confirmFilterAccount,confirmTagPreview);
      if(!scope)throw Error('stickers_scope');
      return backup.run(async()=>{if(message.type!=='custom-stickers:get')await backup.requireGeneration(message);return customStickers.dispatch(message.type.slice('custom-stickers:'.length),scope,message,()=>confirmFilterAccount(source,message.account));});
    }).then(data=>respond({ok:true,data}),error=>respond(backupFailure(error)));return true;
  }
  if(message?.type?.startsWith('quick-phrases:')){
    previewSender(sender,message.account).then(async current=>{
      if(!quickPhrasesSender(current,chrome.runtime.id)||(current.frameId>0&&!await userTagsScope(current,chrome.runtime.id,message.account,confirmTagPreview)))throw Error('phrases_sender');
      return backup.run(async()=>{if(message.type!=='quick-phrases:get')await backup.requireGeneration(message);return quickPhrases.dispatch(message.type.slice('quick-phrases:'.length),message);});
    }).then(data=>respond({ok:true,data}),error=>respond(backupFailure(error)));return true;
  }
  if(message?.type?.startsWith('affiliate:')){backup.run(()=>affiliateService.message(message,sender)).then(data=>respond({ok:true,data}),error=>respond({ok:false,error:error.message}));return true;}
  if(message?.type?.startsWith('nodeimage:')){previewSender(sender,message.account).then(current=>niDispatch(message,current)).then(data=>respond({ok:true,data}),error=>respond({ok:false,error:error.message}));return true;}
  if (['message-contacts:get','message-contacts:remember','message-contacts:pin','message-contacts:note'].includes(message?.type)) {
    const scope = messageContactScope(sender, chrome.runtime.id, message.account);
    if (!scope) {respond({ok:false,error:'联系人账号不可用'});return;}
    backup.run(async()=>{if(message.type!=='message-contacts:get')await backup.requireGeneration(message);return contactIndex.dispatch(message.type.split(':')[1],scope,message);}).then(data=>respond({ok:true,data}),err=>respond(backupFailure(err)));
    return true;
  }
  if(message?.type?.startsWith('message-archive:')){
    const scope=messageContactScope(sender,chrome.runtime.id,message.account);
    if(!scope){respond({ok:false,error:'私信账号不可用'});return;}
    if(message.type==='message-archive:cancel-search'){privateMessages.cancelSearch(scope,message.searchId);respond({ok:true,data:{}});return;}
    if(message.type==='message-archive:release-search'){privateMessages.clearSearch(scope);respond({ok:true,data:{}});return;}
    const op=message.type.slice('message-archive:'.length);
    const job=op==='search'?privateMessages.reserveSearch(scope,message.searchId):null;
    backup.run(async()=>{
      if(job?.cancelled)return [];
      const options={frameId:sender.frameId,...(sender.documentId?{documentId:sender.documentId}:{})};
      const confirmed=await chrome.tabs.sendMessage(sender.tab.id,{type:'message-archive:confirm',account:message.account},options);
      if(confirmed?.confirmed!==true)throw Error('私信账号已变化，请刷新页面');
      if(op==='hint')return firstHints('recovery',scope);
      if(!['get','detail','search','download-part'].includes(op))await backup.requireGeneration(message);
      return privateMessages.dispatch(op,scope,message,job);
    }).finally(()=>job?.release()).then(data=>respond({ok:true,data}),error=>respond(backupFailure(error)));return true;
  }
  if(['comment-bookmarks:get','comment-bookmarks:save','comment-bookmarks:remove','comment-bookmarks:detail','comment-bookmarks:hint'].includes(message?.type)){
    const op=message.type.slice('comment-bookmarks:'.length);
    previewSender(sender,message.account).then(async sender=>{
      const scope=await userTagsScope(sender,chrome.runtime.id,message.account,confirmTagPreview);
      if(!scope)throw Error('当前账号不可用');
      const path=new URL(sender.url).pathname,post=path.match(/^\/post-([1-9]\d*)-[1-9]\d*\/?$/);
      const own=path.replace(/\/$/,'')==='/space/'+message.account;
      if((op==='detail'&&(!own||sender.frameId!==0))||(!own&&!post)||(op==='save'&&!post)||(post&&!['get','hint'].includes(op)&&message.entry?.postId!==post[1]))throw Error('收藏来源不匹配');
      if(op==='hint')return backup.run(()=>firstHints('bookmark',scope));
      return backup.run(async()=>{if(['save','remove'].includes(op))await backup.requireGeneration(message);return bookmarkStore(op,scope,message.entry);});
    }).then(data=>respond({ok:true,data}),err=>respond(backupFailure(err)));
    return true;
  }
  if(['user-tags:get','user-tags:put'].includes(message?.type)){
    previewSender(sender,message.account)
      .then(async current => {
        const scope=await userTagsScope(current,chrome.runtime.id,message.account,confirmTagPreview);
        if (!scope) throw Error('tags_sender');
        return backup.run(async()=>{if(message.type==='user-tags:put')await backup.requireGeneration(message);return userTags.dispatch(message.type.split(':').pop(),scope,message);});
      })
      .then(data => respond({ok:true,data}), error => respond(backupFailure(error)));
    return true;
  }
  if(['browsing-time:get','browsing-time:put'].includes(message?.type)){
    backup.run(()=>browsingTime.message(message,sender)).then(data=>respond({ok:true,data}),error=>respond({ok:false,error:error.message}));return true;
  }
  if(['recent-history:get','recent-history:put'].includes(message?.type)){
    const scope=recentHistoryScope(sender,chrome.runtime.id,message.account);
    if(!scope){respond({ok:false,error:'recent_sender'});return;}
    backup.run(async()=>{if(message.type==='recent-history:put')await backup.requireGeneration(message);return recentHistory.dispatch(message.type.split(':').pop(),scope,message.entry);}).then(data=>respond({ok:true,data}),error=>respond(backupFailure(error)));return true;
  }
  if(['levels:cache:get','levels:cache:peek','levels:cache:put','levels:cache:clear'].includes(message?.type)){
    const scope=levelCacheScope(sender,chrome.runtime.id,message.account);
    if(!scope){respond({ok:false,error:'level_sender'});return;}
    levelCache.dispatch(message.type.split(':').pop(),scope,message).then(data=>respond({ok:true,data}),error=>respond({ok:false,error:error.message}));return true;
  }
  if(['attendance:settings-get','attendance:settings-set','attendance:attempt-start','attendance:attempt-finish'].includes(message?.type)){
    const settingsMessage=message.type.startsWith('attendance:settings-');
    const scope=settingsMessage?'settings':attendanceScope(sender,chrome.runtime.id,message.uid);
    if(!scope||!attendanceSettingsSender(sender,chrome.runtime.id)){respond({ok:false,error:'attendance_sender'});return;}
    backup.run(()=>attendanceAutomatic(scope,sender.tab?.id,message)).then(data=>respond({ok:true,data}),error=>respond({ok:false,error:error.message}));return true;
  }
  if(['account-card:get','account-card:remember'].includes(message?.type)){
    const origin=accountCardScope(sender,chrome.runtime.id);
    if(!origin){respond({ok:false});return;}
    const options={frameId:0};if(sender.documentId)options.documentId=sender.documentId;
    chrome.tabs.sendMessage(sender.tab.id,{type:'account-card:confirm',uid:message.uid},options)
      .then(r=>r?.confirmed?accountCards(origin,message):null)
      .then(data=>respond({ok:true,data}),()=>respond({ok:false}));return true;
  }
  if(['attendance:acquire','attendance:release','attendance:cached','attendance:remember'].includes(message?.type)){
    const scope=attendanceScope(sender,chrome.runtime.id,message.uid);
    if(!scope){respond({ok:false,error:'attendance_sender'});return;}
    Promise.resolve().then(()=>['attendance:cached','attendance:remember'].includes(message.type)?attendanceDays(scope,message):attendanceLeases(scope,sender.tab.id,{...message,documentId:sender.documentId})).then(data=>{
      if(message.type==='attendance:release')for(const waiter of data?.notify||[]){
        if(!Number.isInteger(waiter.tabId))continue;
        const options={frameId:0,...(waiter.documentId?{documentId:waiter.documentId}:{})};
        void chrome.tabs.sendMessage(waiter.tabId,{type:'attendance:completed',uid:message.uid},options).catch(()=>{});
      }
      respond({ok:true,data:message.type==='attendance:release'?{}:data});
    },error=>respond({ok:false,error:error.message}));return true;
  }
  if(message?.type==='early-title:get'||message?.type==='early-title:remember'){
    earlyTitleAllowed(sender,chrome.runtime.id,message.id,(...args)=>chrome.tabs.sendMessage(...args)).then(async allowed=>{
      if(!allowed)return {ok:false};
      const data=await (message.type==='early-title:get'?earlyTitles.get(message.id):earlyTitles.remember(message.id,message.record));
      return {ok:true,data};
    }).then(respond,()=>respond({ok:false}));return true;
  }
  if(message?.type==='rulings:get'){
    const scope=rulingsScope(sender,chrome.runtime.id,message.account);
    if(!scope){respond({ok:false,error:'rulings_sender'});return;}
    rulings.get(scope,message).then(data=>respond({ok:true,data}),error=>respond({ok:false,error:error.message,retryAt:error.retryAt}));return true;
  }
  if(['hot-ranking:get','hot-ranking:cached'].includes(message?.type)){
    if(!hotRankingSender(sender,chrome.runtime.id)){respond({ok:false,error:'hot_sender'});return;}
    Promise.resolve().then(async()=> (await readAppearance(chrome.storage.local)).showHotRanking===false?{snapshot:null,disabled:true}:message.type==='hot-ranking:cached'?hotRankings.cached():hotRankings.get()).then(data=>respond({ok:true,data}),()=>respond({ok:false,error:'hot_unavailable'}));return true;
  }
  backup.run(()=>appearanceStore.dispatch(message)).then(data=>respond({ok:true,data}),error=>respond({ok:false,error:error.message}));
  return true;
});
