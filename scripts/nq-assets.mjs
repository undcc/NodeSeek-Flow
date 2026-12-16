import {readFile,writeFile,copyFile,mkdir} from 'node:fs/promises';
export async function nqAssets(root,dist=new URL('dist/',root)){
 const src=new URL('src/',root);
 const read=n=>readFile(new URL(n,src),'utf8'),plain=s=>s.replace(/^import .*;\n/gm,'').replace(/^export /gm,'');await mkdir(dist,{recursive:true});
 const core=plain(await read('nq-core.mjs')),ui=plain(await read('appearance-nq.mjs')),preview=plain(await read('terminal-measure.mjs'))+'\n'+plain(await read('nq-preview.mjs')),access=plain(await read('tq-access-client.mjs'));
 const css=await read('appearance-nq.css'),xtermCSS=(await readFile(new URL('node_modules/@xterm/xterm/css/xterm.css',root),'utf8')).replace(/\/\*[\s\S]*?\*\//g,comment=>/@license|copyright/i.test(comment)?comment:'').replace(/^[\t ]+$/gm,'');
 // Prefix selector lists, leaving declaration values, comments and keyframes intact.
 const scoped=xtermCSS.replace(/([^{}]+)\{/g,(full,selectors)=>{
  const clean=selectors.replace(/\/\*[\s\S]*?\*\//g,'').trim();if(!clean||clean.startsWith('@')||!clean.includes('.xterm'))return full;
  return selectors.replace(clean,clean.split(',').map(s=>'.flow-nq-terminal '+s.trim()).join(',\n'))+'{';
 });
 for(const file of ['nq-site.js','nq-site-native.js','tq-site-native.js','nq-site.css','nq-editor-native.js','tq-auth.html','tq-auth.js'])await copyFile(new URL(file,src),new URL(file,dist));
 await writeFile(new URL('tq-auth.css',dist),await read('typography.css')+'\n'+await read('tq-auth.css'));
 await copyFile(new URL('node_modules/@xterm/xterm/lib/xterm.js',root),new URL('nq-xterm.js',dist));
 await copyFile(new URL('node_modules/@xterm/xterm/LICENSE',root),new URL('xterm-LICENSE.txt',dist));
 await writeFile(new URL('nq-worker.js',dist),core+'\n'+plain(await read('nq-images.mjs'))+'\n'+plain(await read('tq-access.mjs'))+'\n'+plain(await read('nq-background.mjs')));
 return {content:core+'\n'+access+'\n'+ui+'\n'+preview,css:scoped+'\n'+css};
}
