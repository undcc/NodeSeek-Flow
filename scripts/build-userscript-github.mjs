import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve,join,relative,isAbsolute,sep} from 'node:path';
import {pathToFileURL} from 'node:url';
import {parseArgs} from 'node:util';
import {createHash} from 'node:crypto';
import {buildGitHubUserscript} from '../userscript/github.mjs';
import {userscriptFiles} from '../userscript/build.mjs';

const {values}=parseArgs({options:{input:{type:'string'},out:{type:'string'},resources:{type:'string'},local:{type:'boolean',default:false},'private-maps':{type:'string'}}});
if(!values.input||!values.out)throw Error('Required: --input <Firefox build> --out <new directory> [--local --resources <test base URL>]');
const out=resolve(values.out),mapDir=values['private-maps']&&resolve(values['private-maps']);
if(mapDir){const path=relative(out,mapDir);assert(path==='..'||path.startsWith('..'+sep)||isAbsolute(path),'Private maps must be outside the output directory');}
const result=await buildGitHubUserscript(await userscriptFiles(pathToFileURL(resolve(values.input)+'/')),{resourceBase:values.resources,local:values.local,sourceMaps:!!mapDir});
await mkdir(out,{recursive:false});await mkdir(join(out,'assets'));
for(const asset of result.assets)await writeFile(join(out,'assets',asset.filename),asset.content,{flag:'wx'});
const filename='NodeSeek-Flow.min.user.js';
await writeFile(join(out,filename),result.output,{flag:'wx'});
const metadata={filename:'NodeSeek-Flow.min.meta.js',sha256:createHash('sha256').update(result.metadata).digest('hex'),bytes:Buffer.byteLength(result.metadata)};
await writeFile(join(out,metadata.filename),result.metadata,{flag:'wx'});
const manifest={version:result.manifest.version,localOnly:result.local,resourceBase:result.resourceBase,script:{filename,sha256:result.sha256,bytes:Buffer.byteLength(result.output)},metadata,source:{sha256:result.sourceSha256,bytes:result.sourceBytes},compiler:result.compiler,nativeUnits:result.nativeUnits,counts:result.counts,assets:result.assets.map(({content,...asset})=>({...asset,bytes:Buffer.byteLength(content)})),libraries:result.libraries.map(({content,...library})=>({...library,bytes:content.length}))};
await writeFile(join(out,'resources.json'),JSON.stringify(manifest,null,2)+'\n',{flag:'wx'});
if(mapDir){
 await mkdir(mapDir,{recursive:false});
 for(const map of result.maps)await writeFile(join(mapDir,map.filename),map.content,{flag:'wx'});
 await writeFile(join(mapDir,'index.json'),JSON.stringify({scriptSha256:result.sha256,sourceSha256:result.sourceSha256,prefixLines:result.prefixLines,compiler:result.compiler,maps:result.maps.map(map=>map.filename)},null,2)+'\n',{flag:'wx'});
}
console.log(JSON.stringify(manifest,null,2));
