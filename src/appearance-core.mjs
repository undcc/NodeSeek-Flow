export const LIGHT_PALETTES=Object.freeze([['white','默认白'],['gray','柔灰'],['rice','暖米']].map(Object.freeze));
export const DARK_PALETTES=Object.freeze([['default','默认深灰'],['soft','柔和灰黑'],['warm','暖黑']].map(Object.freeze));
export const READ_TITLE_COLORS=Object.freeze([['original','浅灰'],['middle','中灰'],['clear','深灰']].map(Object.freeze));
export const USER_TAG_STYLES=Object.freeze([['default','默认'],['blue','蓝色'],['green','绿色'],['purple','紫色'],['orange','橙色'],['rose','玫红']].map(Object.freeze));

export const APPEARANCE_DEFAULTS = Object.freeze({theme:'light',lightPalette:'white',darkPalette:'default',density:'compact',readingDensity:'standard',fontSize:14,showSignatures:false,uniformSignatureFont:true,showAds:false,replyDockEnabled:true,topicPreviewEnabled:true, commentLinkPreviewEnabled:true,searchResultHighlight:true,searchResultHighlightColor:'#FFE49A',postOpenMode:'current',quickNavCollapsed:false,showHotRanking:true,showBrowsingStats:true,recordRecentHistory:true,directExternalLinks:true,showUserLevels:true,badgeSize:'standard',tagStyle:'default',readTitleColor:'middle',userLevelDisplay:'level-days',showUserLevelsInList:false,showUserLevelsInPost:true,showUserLevelsInComments:false,showUserLevelsInProfile:true,showUserLevelsInMessages:true});
export const FONT_PRESETS = Object.freeze([{value:14,label:'标准'},{value:16,label:'舒适'}].map(Object.freeze));
// Normalize font sizes to the supported presets.
// Leave stored preferences unchanged on read.
export function presetFont(value){
  if(!Number.isInteger(value)||value<14||value>22)throw Error('阅读字号无效');
  return FONT_PRESETS.reduce((best,p)=>Math.abs(p.value-value)<Math.abs(best-value)?p.value:best,14);
}
export const RELEASE_CAPABILITIES = Object.freeze({appearance:true,directExternalLinks:true,userLevels:true,preview:true,recentHistory:true,hotRankings:true,nqImport:true,valueCalculator:true,postShare:true,nested:true,attendance:true,backup:true});
export function appearancePatch(patch) {
  if(!patch || typeof patch!=='object' || Array.isArray(patch))throw Error('外观设置格式无效');
  const out={};
  for(const [key,value] of Object.entries(patch)) {
    if(!Object.hasOwn(APPEARANCE_DEFAULTS,key))throw Error('此版本仅支持外观设置');
    if(typeof APPEARANCE_DEFAULTS[key]==='boolean'&&typeof value!=='boolean')throw Error('外观开关无效');
    if(key==='postOpenMode'&&!['current','new'].includes(value))throw Error('帖子打开方式无效');
    if(key==='theme'&&!['light','dark','system'].includes(value))throw Error('主题无效');
    if(key==='lightPalette'&&!LIGHT_PALETTES.some(([id])=>id===value))throw Error('浅色配色无效');
    if(key==='darkPalette'&&!DARK_PALETTES.some(([id])=>id===value))throw Error('深色配色无效');
    if(key==='readingDensity'&&!['standard','compact'].includes(value))throw Error('排版选项无效');
    if(key==='density'&&!['comfortable','compact'].includes(value))throw Error('密度无效');
    if(key==='badgeSize' && !['standard','comfortable'].includes(value))throw Error('标签大小无效');
    if(key==='tagStyle'&&!USER_TAG_STYLES.some(([id])=>id===value))throw Error('用户标签样式无效');
    if(key==='readTitleColor'&&!READ_TITLE_COLORS.some(([id])=>id===value))throw Error('已读标题颜色无效');
    if(key==='userLevelDisplay'&&!['level','level-days'].includes(value))throw Error('等级显示内容无效');
    if(key==='fontSize'&&!FONT_PRESETS.some(p=>p.value===value))throw Error('请选择预设字号');
    if(key==='searchResultHighlightColor'&&(typeof value!=='string'||!/^#[0-9A-F]{6}$/i.test(value)))throw Error('高亮颜色无效');
    out[key]=key==='searchResultHighlightColor'?value.toUpperCase():value;
  }
  return out;
}
// Ignore unsupported fields on read; reject them on write.
export function currentAppearanceFields(value){
  if(!value||typeof value!=='object'||Array.isArray(value))throw Error('外观设置格式无效');
  const {style,layout,...current}=value;return current;
}
// List density stays compact independently of reading size.
export function appearanceSettings(value={}) {
  if(!value||typeof value!=='object'||Array.isArray(value))throw Error('外观设置格式无效');
  const normalized=currentAppearanceFields(value);if(Object.hasOwn(normalized,'fontSize'))normalized.fontSize=presetFont(normalized.fontSize);
  const known=Object.fromEntries(Object.entries(normalized).filter(([key])=>Object.hasOwn(APPEARANCE_DEFAULTS,key)));
  const retained=Object.fromEntries(Object.entries(normalized).filter(([key])=>!Object.hasOwn(APPEARANCE_DEFAULTS,key)));
  // Preserve unrecognized preference fields.
  const validate=(value,depth=0)=>{
    if(depth>16)throw Error('外观设置层级过深');
    if(value===null||typeof value==='boolean'||typeof value==='string'||(typeof value==='number'&&Number.isFinite(value)))return;
    if(!value||typeof value!=='object'||(!Array.isArray(value)&&![Object.prototype,null].includes(Object.getPrototypeOf(value))))throw Error('外观设置格式无效');
    for(const [key,item] of Object.entries(value)){if(['__proto__','prototype','constructor'].includes(key))throw Error('外观设置包含不支持的字段');validate(item,depth+1);}
  };
  validate(retained);
  return {...APPEARANCE_DEFAULTS,...retained,...appearancePatch(known),density:'compact'};
}
// Untrusted, origin-local paint hints.

export const APPEARANCE_HINT_KEY='nodeSeekFlow.appearance.v1';
export function readAppearanceHint(storage){
  try{
    const value=JSON.parse(storage.getItem(APPEARANCE_HINT_KEY));
    if(value?.version!==1||!['light','dark','system'].includes(value.theme)||!Number.isInteger(value.fontSize)||value.fontSize<14||value.fontSize>22)return null;
    if(value.showAds!==undefined&&typeof value.showAds!=='boolean')return null;
    if(value.showSignatures!==undefined&&typeof value.showSignatures!=='boolean')return null;
    if(value.uniformSignatureFont!==undefined&&typeof value.uniformSignatureFont!=='boolean')return null;
    return appearanceSettings({theme:value.theme,lightPalette:value.lightPalette??APPEARANCE_DEFAULTS.lightPalette,darkPalette:value.darkPalette??APPEARANCE_DEFAULTS.darkPalette,fontSize:value.fontSize,readingDensity:value.readingDensity??APPEARANCE_DEFAULTS.readingDensity,showSignatures:value.showSignatures??APPEARANCE_DEFAULTS.showSignatures,uniformSignatureFont:value.uniformSignatureFont??true,showAds:value.showAds??false,tagStyle:value.tagStyle??APPEARANCE_DEFAULTS.tagStyle,readTitleColor:value.readTitleColor??APPEARANCE_DEFAULTS.readTitleColor});
  }catch{return null;}
}
export function writeAppearanceHint(storage,settings){
  try{
    if(!settings){storage.removeItem(APPEARANCE_HINT_KEY);return;}
    const {theme,lightPalette,darkPalette,readingDensity,fontSize,showSignatures,uniformSignatureFont,showAds,tagStyle,readTitleColor}=appearanceSettings(settings),value=JSON.stringify({version:1,theme,lightPalette,darkPalette,readingDensity,fontSize,showSignatures,uniformSignatureFont,showAds,tagStyle,readTitleColor});
    if(storage.getItem(APPEARANCE_HINT_KEY)!==value)storage.setItem(APPEARANCE_HINT_KEY,value);
  }catch{/* Blocked/quota-limited site storage must not break the extension. */}
}
export async function readAppearance(storage) {
  const {nseAppearance}=await storage.get('nseAppearance');
  if(nseAppearance){
    if(nseAppearance.version!==1)throw Error('外观数据版本不支持，已保留原数据');
    return appearanceSettings(nseAppearance.settings);
  }
  // Read the source preference record only during migration.
  const {nse}=await storage.get('nse');
  return legacyAppearance(nse?.settings||{});
}
// Import visual preferences without modifying the source record.
export function legacyAppearance(value={}) {
  const result={};
  for(const key of ['theme','density','fontSize'])if(Object.hasOwn(value,key)) {
    try{Object.assign(result,appearancePatch({[key]:key==='fontSize'?presetFont(value[key]):value[key]}));}catch{/* Keep the visual default. */}
  }
  return appearanceSettings(result);
}

// Path-only classification: no account state or page data is read.
export function appearancePage(pathname) {
  if(/^\/notification\/?$/.test(pathname))return 'notification';
  if(/^\/new-discussion\/?$/.test(pathname))return 'compose';
  if (/^\/post-\d+-\d+\/?$/.test(pathname)) return 'post';
  if (/^\/space\/\d+\/?$/.test(pathname)) return 'profile';
  if (/^\/setting\/?$/.test(pathname)) return 'settings';
  if (/^\/progress\/?$/.test(pathname)) return 'account-progress';
  if (/^\/credit\/?$/.test(pathname)) return 'account-credit';
  if (/^\/stardust\/list\/?$/.test(pathname)) return 'account-stardust';
  if (pathname === '/register.html') return 'register';
  if (pathname === '/emailSignIn.html') return 'email-login';
  if (pathname === '/smsSignIn.html') return 'sms-login';
  if (pathname === '/signIn.html') return 'login';
  return null;
}

// Only our top-level settings documents may access shared configuration tools.
export function settingsPageSender(sender,id){
 try{
  const runtime=globalThis.browser?.runtime||globalThis.chrome?.runtime;
  const base=new URL(runtime?.id===id?runtime.getURL('/'):`chrome-extension://${id}/`),u=new URL(sender.url);
  return sender.id===id&&!sender.tab?.incognito&&(sender.frameId===undefined||sender.frameId===0)&&u.protocol===base.protocol&&u.host===base.host&&!u.username&&!u.password&&['/options.html','/popup.html'].includes(u.pathname)&&!u.search&&(!sender.origin||sender.origin===`${base.protocol}//${base.host}`);
 }catch{return false;}
}
