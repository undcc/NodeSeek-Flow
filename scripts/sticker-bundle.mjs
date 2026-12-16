import {build} from 'esbuild';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
export async function bundleCustomStickers(root){
 // Expose the pinned decoder as ESM so the unused GIF writer can be omitted.
 const readerOnly={name:'gif-reader',setup(builder){builder.onLoad({filter:/omggif[\\/]omggif\.js$/},async args=>{
  const source=await readFile(args.path,'utf8');
  if(createHash('sha256').update(source).digest('hex')!=='bd898d5b7e43038c7b4c26bf1e1057fe23a44f90312469d802a4e7caf3ae3b12')throw Error('Unexpected GIF decoder source');
  return {contents:source.replace('try { exports.GifWriter = GifWriter; exports.GifReader = GifReader } catch(e) {}','export { GifReader };'),loader:'js'};
 });}};
 const result=await build({absWorkingDir:fileURLToPath(root),entryPoints:['src/appearance-custom-stickers.mjs'],bundle:true,write:false,format:'iife',globalName:'FlowCustomStickers',platform:'browser',target:'es2020',legalComments:'none',plugins:[readerOnly]});
 return result.outputFiles[0].text+'\nconst {appearanceCustomStickers}=FlowCustomStickers;';
}
