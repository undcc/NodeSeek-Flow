import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {githubReleaseBase} from '../userscript/github.mjs';
import {resolve,join} from 'node:path';
import {createHash} from 'node:crypto';
import {parseArgs} from 'node:util';
import vm from 'node:vm';
import {gunzipSync} from 'node:zlib';

const {values}=parseArgs({options:{dir:{type:'string'}}});
if(!values.dir)throw Error('Required: --dir <GitHub userscript build>');
const dir=resolve(values.dir),manifest=JSON.parse(await readFile(join(dir,'resources.json'),'utf8'));
const hash=value=>createHash('sha256').update(value).digest('hex');
assert.equal(manifest.script.filename,'NodeSeek-Flow.min.user.js');
const source=await readFile(join(dir,manifest.script.filename),'utf8');
assert(Buffer.byteLength(source)<750000,'GitHub userscript exceeds the size budget');
assert.equal(hash(source),manifest.script.sha256);assert.equal(Buffer.byteLength(source),manifest.script.bytes);
assert(source.startsWith('// ==UserScript==\n'));assert(source.includes('// @version '+manifest.version+'\n'));
assert.equal(manifest.metadata.filename,'NodeSeek-Flow.min.meta.js');
const metadata=await readFile(join(dir,manifest.metadata.filename),'utf8');
assert.equal(hash(metadata),manifest.metadata.sha256);assert.equal(Buffer.byteLength(metadata),manifest.metadata.bytes);
assert.equal(metadata,source.slice(0,source.indexOf('// ==/UserScript==\n')+'// ==/UserScript==\n'.length));
if(manifest.localOnly){assert(!metadata.includes('@downloadURL'));assert(!metadata.includes('@updateURL'));}
else{
 assert.equal(manifest.resourceBase,githubReleaseBase+'assets/');
 for(const [key,name]of [['downloadURL',manifest.script.filename],['updateURL',manifest.metadata.filename]])assert(metadata.includes('// @'+key+' '+githubReleaseBase+name+'\n'));
}
assert.deepEqual((await readdir(dir)).sort(),['NodeSeek-Flow.min.meta.js','NodeSeek-Flow.min.user.js','assets','resources.json']);
assert.deepEqual((await readdir(join(dir,'assets'))).sort(),manifest.assets.map(x=>x.filename).sort());
assert(!source.includes('sourceMappingURL='));assert.equal(manifest.nativeUnits.length,11);
assert.deepEqual(manifest.assets.map(a=>a.name).sort(),['appearanceCSS','connectCSS','flowEmojis','flowModuleBackground','flowModuleContent','flowModuleSettings','flowRE2','flowXterm','nqCSS','settingsCSS']);
for(const asset of manifest.assets){
 assert(!asset.filename.includes('/')&&!asset.filename.includes('\\'));
 const content=await readFile(join(dir,'assets',asset.filename));assert.equal(hash(content),asset.sha256);assert.equal(content.length,asset.bytes);
 assert(source.includes('// @resource '+asset.name+' '+asset.url+'\n'));
 const packed=JSON.parse(content);assert.equal(packed.format,'gzip-base64');
 const decoded=gunzipSync(Buffer.from(packed.data,'base64'),{maxOutputLength:2000000});
 assert.equal(decoded.length,asset.decoded.bytes);assert.equal(hash(decoded),asset.decoded.sha256);
 if(['flowModuleSettings','flowModuleBackground','flowModuleContent','flowXterm','flowRE2'].includes(asset.name))new vm.Script(decoded.toString());
}
for(const library of manifest.libraries)assert(source.includes('// @resource '+library.resourceName+' '+library.url+'\n'));
assert.equal((source.match(/^\/\/ @resource /gm)||[]).length,manifest.assets.length+manifest.libraries.length);
new vm.Script(source);console.log('GitHub userscript metadata, assets and syntax verified');
