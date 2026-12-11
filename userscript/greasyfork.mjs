import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {parse} from '@babel/parser';
import prettier from 'prettier';
import {buildUserscript} from './build.mjs';
import {greasyForkNotice,mountGreasyForkNotice,startGreasyForkNotice} from './greasyfork-notice.mjs';

const root=new URL('../',import.meta.url);
const cssNames=['appearanceCSS','settingsCSS','connectCSS','nqCSS'];
const nativeNames=['message-composer-native.js','platform-stickers-native.js'];
const hash=value=>createHash('sha256').update(value).digest('hex');
const format=value=>prettier.format(value,{parser:'babel',printWidth:120,useTabs:true});
const nativeCode=value=>'"("+(function(){\n'+value+'\n}).toString()+")();"';
function walk(value,visit){
 if(!value||typeof value!=='object')return;
 if(Array.isArray(value)){value.forEach(item=>walk(item,visit));return;}
 visit(value);for(const [key,item]of Object.entries(value))if(key!=='loc')walk(item,visit);
}
function replace(source,edits){
 let end=source.length;
 for(const edit of edits.sort((a,b)=>b.start-a.start)){
  assert(edit.end<=end,'Overlapping build replacements');
  source=source.slice(0,edit.start)+edit.text+source.slice(edit.end);end=edit.start;
 }
 return source;
}

export function loadGreasyForkLibraries(read){
 function load(name,key){
  const source=read(name);
  if(typeof source!=='string'||!source.trim())throw Error('Missing userscript library resource');
  const module={exports:{}};
  new Function('module','exports',source)(module,module.exports);
  const value=module.exports[key];if(typeof value!=='function')throw Error('Invalid userscript library export');
  return value;
 }
 return {Terminal:load('flowXterm','Terminal'),RE2JS:load('flowRE2','RE2JS')};
}

export function loadGreasyForkResources(read,names,counts,deferred=false){
 const css={};
 for(const [key,name]of Object.entries(names.css)){
  Object.defineProperty(css,key,{enumerable:true,get(){const value=read(name);if(typeof value!=='string'||!value.trim())throw Error('Missing stylesheet resource');return value;}});
 }
 let loaded;
 function catalog(){
 if(loaded)return loaded;
 const {images,...emojis}=JSON.parse(read(names.emojis));
 if(!images||!Object.keys(images).length||!Object.values(images).every(value=>typeof value==='string'&&/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(value)))throw Error('Invalid image resource');
 if(emojis?.version!==1||!Array.isArray(emojis.PLATFORM_STICKERS)||emojis.PLATFORM_STICKERS.length!==counts.groups||
  !emojis.PLATFORM_STICKERS.every(group=>typeof group.id==='string'&&typeof group.name==='string'&&typeof group.prefix==='string'&&Array.isArray(group.items)&&group.items.every(item=>typeof item.id==='string'&&typeof item.name==='string'&&typeof item.shortcode==='string'&&typeof item.url==='string'&&item.url.startsWith('https://')))||
  emojis.PLATFORM_STICKERS.reduce((n,group)=>n+group.items.length,0)!==counts.stickers||
  !Array.isArray(emojis.UNICODE_EMOJI?.items)||emojis.UNICODE_EMOJI.items.length!==counts.unicode||
  !emojis.UNICODE_EMOJI.items.every(item=>typeof item.id==='string'&&typeof item.name==='string'&&typeof item.value==='string'&&typeof item.section==='string'))throw Error('Invalid emoji resource');
 return loaded={emojis,images};
 }
 if(!deferred){for(const key of Object.keys(css))void css[key];catalog();}
 return {css,get emojis(){return catalog().emojis;},get images(){return catalog().images;}};
}

export async function buildGreasyFork(files,{resourceBase,local=false,maintenanceNotice=true}={}){
 const base=new URL(resourceBase);
 assert(!base.username&&!base.password&&!base.search&&!base.hash&&base.pathname.endsWith('/'),'Invalid resource base');
 assert(base.protocol==='https:'||(local&&base.protocol==='http:'&&base.hostname==='127.0.0.1'),'HTTPS resource base required');
 const original=await buildUserscript(files),source=original.output,edits=[],assets=[],libraries=[];
 let build;
 const regex=[];
 walk(parse(source),node=>{
  if(node.type==='VariableDeclarator'&&node.id.name==='build'){assert(!build);build=node;}
  if(node.type==='VariableDeclarator'&&node.id.name==='FlowListRE2')regex.push(node);
 });
 assert(build&&regex.length===2,'Unexpected userscript layout');
 const object=build.init.callee.body.body.find(node=>node.type==='ReturnStatement').argument;
 const data=object.properties.find(node=>node.type==='SpreadElement').argument.properties;
 const property=name=>{const values=data.filter(node=>(node.key.name??node.key.value)===name);assert.equal(values.length,1);return values[0].value;};
 const resourceNames={css:{},emojis:'flowEmojis'};
 function resource(name,content,extension){
  const sha256=hash(content),filename=name+'-'+sha256+'.'+extension;
  const url=new URL(filename,base).href+'#sha256='+sha256;
  assets.push({name,filename,content,sha256,url});return name;
 }
 for(const name of cssNames){
  const node=property(name);assert.equal(node.type,'StringLiteral');
  resourceNames.css[name]=resource(name,node.value,'css');
  edits.push({start:node.start,end:node.end,text:'flowResources.css.'+name});
 }
 const nativeNode=property('nativeScripts'),scripts=JSON.parse(source.slice(nativeNode.start,nativeNode.end));
 const images={},imageNames=new Map();
 const imageReference=value=>{if(!imageNames.has(value)){const name='image'+imageNames.size;imageNames.set(value,name);images[name]=value;}return 'flowResources.images.'+imageNames.get(value);};
 walk(parse(source),node=>{
  if(node.type==='StringLiteral'&&/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(node.value))edits.push({start:node.start,end:node.end,text:imageReference(node.value)});
  if(node.type==='TemplateElement'){
   const text=node.value.raw.replace(/data:image\/png;base64,[A-Za-z0-9+/]+={0,2}/g,value=>'${'+imageReference(value)+'}');
   if(text!==node.value.raw)edits.push({start:node.start,end:node.end,text});
  }
 });
 const catalog={version:1,images};let datasets=0;
 for(const script of scripts){
  const replacements=[];
  walk(parse(script.code),node=>{
   if(node.type!=='VariableDeclarator'||!['PLATFORM_STICKERS','UNICODE_EMOJI'].includes(node.id.name))return;
   assert(nativeNames.includes(script.name),'Unexpected emoji consumer');
   const value=JSON.parse(script.code.slice(node.init.start,node.init.end)),key=node.id.name;
   if(key in catalog)assert.deepEqual(value,catalog[key]);else catalog[key]=value;
   replacements.push({start:node.init.start,end:node.init.end,text:'FlowGreasyForkEmoji.'+key});datasets++;
  });
  script.code=format(replace(script.code,replacements));
 }
 assert.equal(datasets,4,'Both native consumers must contain the same data');
 resource(resourceNames.emojis,JSON.stringify(catalog,null,'\t')+'\n','json');
 edits.push({start:nativeNode.start,end:nativeNode.end,text:'['+scripts.map(({code,...metadata})=>'({...'+JSON.stringify(metadata)+',code:'+nativeCode(code)+'})').join(',\n')+']'});
 const nq=property('nqNative');edits.push({start:nq.start,end:nq.end,text:nativeCode(format(nq.value))});
 for(const node of regex)edits.push({start:node.init.start,end:node.init.end,text:'FlowGreasyForkDeps.RE2JS'});
 const xterm=Buffer.from(files['nq-xterm.js'],'base64').toString();
 const xtermIndex=source.indexOf(xterm);
 assert(xtermIndex>=0&&source.indexOf(xterm,xtermIndex+1)<0,'Expected one xterm bundle');
 edits.push({start:xtermIndex,end:xtermIndex+xterm.length,text:'globalThis.Terminal=FlowGreasyForkDeps.Terminal;'});
 for(const [name,path,url]of [
  ['xterm','node_modules/@xterm/xterm/lib/xterm.js','https://cdn.jsdelivr.net/npm/@xterm/xterm@5.5.0/lib/xterm.js'],
  ['re2js','node_modules/re2js/build/index.umd.js','https://cdn.jsdelivr.net/npm/re2js@2.10.0/build/index.umd.js']
 ]){
  const content=await readFile(new URL(path,root));
  if(name==='xterm')assert.equal(content.toString(),xterm);
  const sha256=hash(content);libraries.push({name,resourceName:name==='xterm'?'flowXterm':'flowRE2',url:url+'?flow-resource=1#sha256='+sha256,sha256,content});
 }
 const counts={groups:catalog.PLATFORM_STICKERS.length,stickers:catalog.PLATFORM_STICKERS.reduce((n,g)=>n+g.items.length,0),unicode:catalog.UNICODE_EMOJI.items.length};
 const dependencies='const FlowGreasyForkDeps=('+loadGreasyForkLibraries.toString()+')(GM_getResourceText);\n';
 const resources='const flowResources=('+loadGreasyForkResources.toString()+')(GM_getResourceText,'+JSON.stringify(resourceNames)+','+JSON.stringify(counts)+');\n';
 assert.equal(source.slice(build.start-6,build.start),'const ');
 edits.push({start:build.start-6,end:build.start-6,text:dependencies+resources});
 const end=source.indexOf('const adapter=',build.end);assert(end>build.end);
 const inject='const flowEmojiJSON=JSON.stringify(flowResources.emojis);\nfor(const script of build.nativeScripts){if('+JSON.stringify(nativeNames)+'.includes(script.name))script.code="(()=>{const FlowGreasyForkEmoji="+flowEmojiJSON+";\\n"+script.code+"\\n})();";}\n';
 edits.push({start:end,end,text:inject});
 let output=replace(source,edits);
 if(maintenanceNotice){
  let launch;
  walk(parse(output),node=>{
   if(node.type==='ExpressionStatement'&&node.expression.type==='AwaitExpression'&&node.expression.argument.callee?.object?.name==='adapter'&&node.expression.argument.callee?.property?.name==='startUserscript')launch=node;
  });
  assert(launch,'Expected userscript startup');
  const info='{isIncognito:!!GM_info.isIncognito,updateURL:GM_info.scriptUpdateURL||GM_info.script?.updateURL,downloadURL:GM_info.script?.downloadURL}';
  const data=JSON.stringify(greasyForkNotice);
  const call='('+startGreasyForkNotice.toString()+')(window,{getValue:GM_getValue,setValue:GM_setValue,info:'+info+'},'+data+','+mountGreasyForkNotice.toString()+');';
  output=replace(output,[{start:launch.start,end:launch.end,text:'if('+output.slice(launch.expression.start,launch.expression.end)+'){'+call+'}'}]);
 }
 const header=['// @homepageURL https://github.com/undcc/NodeSeek-Flow','// @supportURL https://github.com/undcc/NodeSeek-Flow/issues',...libraries.map(library=>'// @resource '+library.resourceName+' '+library.url),...assets.map(asset=>'// @resource '+asset.name+' '+asset.url),'// @grant GM_getResourceText'].join('\n');
 output=output.replace('// ==/UserScript==',header+'\n// ==/UserScript==');
 output=format(output);
 assert(Buffer.byteLength(output)<=2000000,'Greasy Fork candidate exceeds the 2 MB script limit');
 return {manifest:original.manifest,output,assets,libraries,counts,local,resourceBase:base.href,sha256:hash(output)};
}
