import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import {parse} from '@babel/parser';
import {transform,version as esbuildVersion} from 'esbuild';
import {buildResourceSource} from './resource-source.mjs';

const hash=value=>createHash('sha256').update(value).digest('hex');
export const githubReleaseBase='https://raw.githubusercontent.com/undcc/NodeSeek-Flow/userscript-dist/';
const options={minify:true,treeShaking:false,target:'es2022',format:'iife',charset:'utf8',legalComments:'inline'};
function visit(value,fn){
 if(!value||typeof value!=='object')return;
 if(Array.isArray(value)){for(const item of value)visit(item,fn);return;}
 fn(value);for(const [key,item]of Object.entries(value))if(key!=='loc')visit(item,fn);
}
function nativeFunction(value){
 if(value?.type!=='BinaryExpression'||value.operator!=='+'||value.right.type!=='StringLiteral'||value.right.value!==')();')return null;
 const left=value.left;
 if(left.type!=='BinaryExpression'||left.operator!=='+'||left.left.type!=='StringLiteral'||left.left.value!=='(')return null;
 const call=left.right,member=call.callee;
 if(call.type!=='CallExpression'||call.arguments.length||member?.type!=='MemberExpression'||member.computed||member.property.name!=='toString'||member.object.type!=='FunctionExpression')return null;
 return member.object;
}

export async function minifyUserscript(source,{sourceMaps=false}={}){
 const ast=parse(source),start=ast.program.body[0]?.start;
 assert(Number.isInteger(start)&&source.slice(0,start).startsWith('// ==UserScript=='),'Userscript metadata is missing');
 const prefix=source.slice(0,start),units=[],edits=[],maps=[];
 let serialized=0;
 visit(ast,node=>{
  if(node.type==='CallExpression'&&node.callee.type==='MemberExpression'&&node.callee.object.type==='FunctionExpression'&&node.callee.property.name==='toString')serialized++;
  if(node.type!=='ObjectProperty')return;
  const fn=nativeFunction(node.value);if(!fn)return;
  const key=node.key.name??node.key.value;
  assert(['code','nqNative'].includes(key),'Unexpected serialized page function');
  units.push({node:node.value,fn,key});
 });
 assert.equal(serialized,11,'Expected all page functions');
 assert.equal(units.length,serialized,'Every page function must be isolated');
 for(const [index,unit]of units.entries()){
  const name=unit.key==='nqNative'?'nq-tq-native':'page-native-'+String(index+1).padStart(2,'0');
  const input='('+source.slice(unit.fn.start,unit.fn.end)+')();';
  const result=await transform(input,{...options,sourcefile:name+'.js',sourcemap:sourceMaps?'external':false});
  assert.equal(result.warnings.length,0,'Unexpected page-script transform warning');
  edits.push({start:unit.node.start,end:unit.node.end,value:JSON.stringify(result.code)});
  unit.summary={name,inputBytes:Buffer.byteLength(input),bytes:Buffer.byteLength(result.code),sha256:hash(result.code)};
  if(sourceMaps)maps.push({filename:name+'.js.map',content:result.map});
 }
 let body=source.slice(start),end=source.length;
 for(const edit of edits.sort((a,b)=>b.start-a.start)){
  assert(edit.start>=start&&edit.end<=end,'Overlapping page-script transforms');
  body=body.slice(0,edit.start-start)+edit.value+body.slice(edit.end-start);end=edit.start;
 }
 const result=await transform(body,{...options,sourcefile:'NodeSeek-Flow.readable.js',sourcemap:sourceMaps?'external':false});
 assert.equal(result.warnings.length,0,'Unexpected userscript transform warning');
 const output=prefix+result.code;
 assert(!output.includes('sourceMappingURL='),'Source maps must remain separate');
 if(sourceMaps)maps.push({filename:'NodeSeek-Flow.min.user.js.map',content:result.map});
 return {output,sha256:hash(output),sourceSha256:hash(source),sourceBytes:Buffer.byteLength(source),nativeUnits:units.map(unit=>unit.summary),maps,prefixLines:(prefix.match(/\n/g)||[]).length,compiler:{name:'esbuild',version:esbuildVersion,target:options.target}};
}

export async function buildGitHubUserscript(files,{sourceMaps=false,local=false,resourceBase=githubReleaseBase+'assets/'}={}){
 assert(local||resourceBase===githubReleaseBase+'assets/','Invalid release resource base');
 const readable=await buildResourceSource(files,{local,resourceBase});
 const packed=await packResources(readable,{sourceMaps});
 if(!local)packed.output=packed.output.replace('// ==/UserScript==','// @downloadURL '+githubReleaseBase+'NodeSeek-Flow.min.user.js\n// @updateURL '+githubReleaseBase+'NodeSeek-Flow.min.meta.js\n// ==/UserScript==');
 const result=await minifyUserscript(packed.output,{sourceMaps});
 const metadata=result.output.slice(0,result.output.indexOf('// ==/UserScript==\n')+'// ==/UserScript==\n'.length);
 return {...readable,...result,metadata,sourceSha256:readable.sha256,sourceBytes:Buffer.byteLength(readable.output),assets:packed.assets,libraries:[],maps:[...result.maps,...packed.maps]};
}

export async function decodeResources(read,entries,initial=entries.map(entry=>entry.name)){
 const values=new Map(),pending=new Map(),catalog=new Map(entries.map(entry=>[entry.name,entry]));
 function load(name){
  if(pending.has(name))return pending.get(name);
  const task=Promise.resolve().then(async()=>{
   const entry=catalog.get(name);if(!entry)throw Error('Unknown cached resource');
   const packed=JSON.parse(read(name));
   if(packed.format!=='gzip-base64'||typeof packed.data!=='string'||!/^[A-Za-z0-9+/]+={0,2}$/.test(packed.data))throw Error('Invalid cached resource');
   const raw=atob(packed.data),bytes=new Uint8Array(raw.length);for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
   const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
   const data=await new Response(stream).arrayBuffer();if(data.byteLength!==entry.bytes)throw Error('Invalid cached resource size');
   const digest=await crypto.subtle.digest('SHA-256',data);
   if(Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('')!==entry.sha256)throw Error('Invalid cached resource digest');
   values.set(name,new TextDecoder('utf-8',{fatal:true}).decode(data));
  });pending.set(name,task);return task;
 }
 const get=name=>{if(!values.has(name))throw Error('Missing cached resource');return values.get(name);};
 get.load=names=>Promise.all(names.map(load));await get.load(initial);return get;
}

export function loadGitHubLibraries(read){
 const cached=new Map();let terminal;
 function load(name,key){
  if(cached.has(name)){const saved=cached.get(name);if(saved.error)throw saved.error;return saved.value;}
  try{const source=read(name);if(typeof source!=='string'||!source.trim())throw Error('Missing userscript library resource');const box={exports:{}};new Function('module','exports',source)(box,box.exports);const value=box.exports[key];if(typeof value!=='function')throw Error('Invalid userscript library export');cached.set(name,{value});return value;}
  catch(error){cached.set(name,{error});throw error;}
 }
 return {loadTerminal:()=>terminal??=read.load(['flowXterm']).then(()=>load('flowXterm','Terminal')),RE2JS:class{
  static compile(...args){return load('flowRE2','RE2JS').compile(...args);}
  static get CASE_INSENSITIVE(){return load('flowRE2','RE2JS').CASE_INSENSITIVE;}
 }};
}

async function packResources(readable,{sourceMaps}){
 let source=readable.output,build,resourceCall,libraryCall,emojiDeclaration,emojiLoop;
 const ast=parse(source);
 visit(ast,node=>{
  if(node.type==='VariableDeclarator'){
   if(node.id.name==='build'){assert(!build);build=node;}
   if(node.id.name==='flowResources')resourceCall=node.init;
   if(node.id.name==='FlowGreasyForkDeps')libraryCall=node.init;
  }
  if(node.type==='VariableDeclaration'&&node.declarations.some(n=>n.id.name==='flowEmojiJSON'))emojiDeclaration=node;
  if(node.type==='ForOfStatement'&&source.slice(node.right.start,node.right.end)==='build.nativeScripts'&&source.slice(node.start,node.end).includes('flowEmojiJSON'))emojiLoop=node;
 });
 assert(build,'Expected userscript build');
 const ret=build.init.callee.body.body.find(node=>node.type==='ReturnStatement');
 assert.equal(ret.argument.type,'ObjectExpression');
 const deps=['document','structuredClone','flowResources','FlowGreasyForkDeps'],modules=[],edits=[],maps=[];
 assert(resourceCall&&libraryCall&&emojiDeclaration&&emojiLoop,'Expected resource initialization');
 edits.push({start:resourceCall.end-1,end:resourceCall.end-1,text:',true'});
 edits.push({start:libraryCall.callee.start,end:libraryCall.callee.end,text:loadGitHubLibraries.toString()});
 const spread=ret.argument.properties.find(node=>node.type==='SpreadElement');assert.equal(spread.argument.type,'ObjectExpression');
 const fields=spread.argument.properties.map(node=>{
  const key=node.key.name??node.key.value,expression=source.slice(node.value.start,node.value.end);
  if(key==='nqNative')return source.slice(node.start,node.end);
  if(key==='nativeScripts'){
   const inject=source.slice(emojiDeclaration.start,emojiDeclaration.end)+'\n'+source.slice(emojiLoop.start,emojiLoop.end).replace('build.nativeScripts','scripts');
   return 'get nativeScripts(){if(!flowData.nativeScripts){const scripts='+expression+';'+inject+';flowData.nativeScripts=scripts;}return flowData.nativeScripts;}';
  }
  return 'get '+key+'(){return flowData.'+key+'??=('+expression+');}';
 });
 edits.push({start:spread.start,end:spread.end,text:fields.join(',')});
 edits.push({start:emojiDeclaration.start,end:emojiDeclaration.end,text:''},{start:emojiLoop.start,end:emojiLoop.end,text:''});
 const contentEdits=[];
 const eager='globalThis.Terminal = FlowGreasyForkDeps.Terminal;';assert.equal(source.split(eager).length,2);const eagerAt=source.indexOf(eager);contentEdits.push({start:eagerAt,end:eagerAt+eager.length,text:''});
 let terminalLoader;visit(ast,node=>{if(node.type==='FunctionDeclaration'&&node.id.name==='nqTerminal')terminalLoader=node;});
 assert(terminalLoader,'Expected terminal loader');
 contentEdits.push({start:terminalLoader.body.start+1,end:terminalLoader.body.end-1,text:'if(globalThis.Terminal)return Promise.resolve(globalThis.Terminal);return flowNqTerminalLoad??=FlowGreasyForkDeps.loadTerminal().then(value=>globalThis.Terminal=value).catch(()=>null);'});

 for(const key of ['settings','background','content']){
  const node=ret.argument.properties.find(node=>node.type==='ObjectMethod'&&node.key.name===key);assert(node,'Expected module entry');
  const params=node.params.map(node=>source.slice(node.start,node.end)).join(',');
  const {start,end}=node.body;
  let body=source.slice(start,end);
  // Apply nested transforms before replacing the whole method.
  if(key==='content'){
   let boundary=end;
   for(const edit of contentEdits.sort((a,b)=>b.start-a.start)){
    assert(edit.start>=start&&edit.end<=boundary,'Unexpected terminal transform');
    body=body.slice(0,edit.start-start)+edit.text+body.slice(edit.end-start);
    boundary=edit.start;
   }
  }
  const expression='(function('+deps.join(',')+'){return function('+params+')'+body+'})';
  const name='flowModule'+key[0].toUpperCase()+key.slice(1);
  const result=await transform('"use strict";module.exports='+expression+';',{minify:true,treeShaking:false,target:'es2022',charset:'utf8',legalComments:'inline',sourcefile:name+'.js',sourcemap:sourceMaps?'external':false});
  assert.equal(result.warnings.length,0,'Unexpected module transform warning');
  const sha256=hash(result.code),filename=name+'-'+sha256+'.js',url=new URL(filename,readable.resourceBase).href+'#sha256='+sha256;
  modules.push({name,content:result.code,sha256,url});
  if(sourceMaps)maps.push({filename:name+'.js.map',content:result.map});
  edits.push({start:node.start,end:node.end,text:key+':flowModule('+JSON.stringify(name)+')'});
 }
 const helper=`const flowData={};const flowModule=name=>{let implementation;return function(...args){if(!implementation){const text=GM_getResourceText(name);if(typeof text!=="string"||!text.trim())throw Error("Missing userscript module resource");const box={exports:{}};new Function("module","exports",text)(box,box.exports);implementation=box.exports(${deps.join(',')});if(typeof implementation!=="function")throw Error("Invalid userscript module resource");}return Reflect.apply(implementation,this,args);};};\n`;
 edits.push({start:ret.start,end:ret.start,text:helper});
 for(const edit of edits.sort((a,b)=>b.start-a.start))source=source.slice(0,edit.start)+edit.text+source.slice(edit.end);
 source=source.replace('// ==/UserScript==',modules.map(item=>'// @resource '+item.name+' '+item.url).join('\n')+'\n// ==/UserScript==');
 const assets=[],entries=[];
 for(const item of [...readable.assets,...modules,...readable.libraries]){
  const name=item.resourceName??item.name,raw=Buffer.from(item.content);
  assert.equal(hash(raw),item.sha256);
  const content=JSON.stringify({format:'gzip-base64',data:gzipSync(raw,{level:9}).toString('base64')})+'\n';
  const sha256=hash(content),filename=name+'-'+sha256+'.json',url=new URL(filename,readable.resourceBase).href+'#sha256='+sha256;
  assert.equal(source.split(item.url).length,2);source=source.replace(item.url,url);
  assets.push({name,filename,url,sha256,content,decoded:{bytes:raw.length,sha256:item.sha256}});
  entries.push({name,sha256:item.sha256,bytes:raw.length});
 }
 const replacements=[];visit(parse(source),node=>{if(node.type==='Identifier'&&node.name==='GM_getResourceText')replacements.push(node);});
 assert.equal(replacements.length,3,'Expected resource readers');
 for(const node of replacements.sort((a,b)=>b.start-a.start))source=source.slice(0,node.start)+'flowPackedRead'+source.slice(node.end);
 const anchor='async function flowStart() {\n\t"use strict";';assert.equal(source.split(anchor).length,2);
 source=source.replace(anchor,anchor+'\nconst flowPackedRead=await ('+decodeResources.toString()+')(GM_getResourceText,'+JSON.stringify(entries)+',[]);');
 const ready='const adapter =';assert.equal(source.split(ready).length,2);
 const groups={appearance:['appearanceCSS'],content:['appearanceCSS','flowEmojis','flowRE2','flowModuleContent'],background:['flowModuleBackground','flowEmojis','flowRE2'],settings:['settingsCSS','flowModuleSettings','flowEmojis','flowRE2'],connect:['connectCSS','flowEmojis'],nodeimage:['flowEmojis'],nq:['nqCSS','flowEmojis','flowRE2']};
 source=source.replace(ready,'build.prepare=phase=>{const names=('+JSON.stringify(groups)+')[phase];if(!names)throw Error("Unknown userscript resource phase");return flowPackedRead.load(names);};\n'+ready);
 return {output:source,assets,maps};
}
