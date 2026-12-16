import {GifReader} from 'omggif';
import {GIFEncoder,quantize,applyPalette} from 'gifenc/dist/gifenc.esm.js';
export const CUSTOM_STICKER_SIZE=48;
const MAX_PIXELS=4194304,MAX_FRAMES=500,MAX_DECODED=100000000;
export function customStickerFileType(bytes){
 const text=(start,n)=>String.fromCharCode(...bytes.subarray(start,start+n));
 if(/^GIF8[79]a$/.test(text(0,6)))return 'image/gif';
 if(bytes[0]===137&&text(1,7)==='PNG\r\n\x1a\n'){
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  for(let i=8;i+12<=bytes.length;){const n=view.getUint32(i);if(text(i+4,4)==='acTL')throw Error('stickers_animation');if(n>bytes.length-i-12)throw Error('stickers_file');i+=n+12;}
  return 'image/png';
 }
 if(bytes[0]===255&&bytes[1]===216&&bytes[2]===255)return 'image/jpeg';
 if(text(0,4)==='RIFF'&&text(8,4)==='WEBP'){
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  for(let i=12;i+8<=bytes.length;){const n=view.getUint32(i+4,true);if(['ANIM','ANMF'].includes(text(i,4)))throw Error('stickers_animation');if(n>bytes.length-i-8)throw Error('stickers_file');i+=8+n+(n%2);}
  return 'image/webp';
 }
 if(text(4,4)==='ftyp'&&text(8,32).includes('avif')&&!text(8,32).includes('avis'))return 'image/avif';
 throw Error('stickers_file');
}
function dimensions(width,height){if(!width||!height||width*height>MAX_PIXELS||width>8192||height>8192)throw Error('stickers_dimensions');}
export function customStickerGIFPlan(bytes){
 const reader=new GifReader(bytes);dimensions(reader.width,reader.height);
 const count=reader.numFrames();if(!count||count>MAX_FRAMES||count*reader.width*reader.height>MAX_DECODED)throw Error('stickers_frames');
 for(let i=0;i<count;i++){const f=reader.frameInfo(i);if(f.x+f.width>reader.width||f.y+f.height>reader.height||f.disposal>3)throw Error('stickers_file');}
 return reader;
}
export async function prepareCustomSticker(file,doc,{valid=()=>true}={}){
 if(!file?.size||file.size>8388608)throw Error('stickers_file');
 const bytes=new Uint8Array(await file.arrayBuffer()),type=customStickerFileType(bytes),w=doc.defaultView;
 const check=()=>{if(!valid())throw Error('stickers_expired');};check();
 const canvas=doc.createElement('canvas');canvas.width=canvas.height=CUSTOM_STICKER_SIZE;
 const out=canvas.getContext('2d',{willReadFrequently:true});if(!out)throw Error('stickers_file');
 function fit(source,width,height){const scale=Math.min(48/width,48/height);out.clearRect(0,0,48,48);out.drawImage(source,(48-width*scale)/2,(48-height*scale)/2,width*scale,height*scale);}
 if(type==='image/gif'){
  const reader=customStickerGIFPlan(bytes),source=doc.createElement('canvas');source.width=reader.width;source.height=reader.height;
  const context=source.getContext('2d'),rgba=new Uint8Array(reader.width*reader.height*4),gif=GIFEncoder();
  const transparent=Array.from({length:reader.numFrames()},(_,i)=>reader.frameInfo(i)).some(f=>f.transparent_index!==null);
  const background=(!transparent&&(bytes[10]&128))?[...bytes.subarray(13+bytes[11]*3,16+bytes[11]*3),255]:[0,0,0,0];
  const clear=(x,y,width,height)=>{for(let row=y;row<y+height;row++)for(let col=x;col<x+width;col++)rgba.set(background,(row*reader.width+col)*4);};
  clear(0,0,reader.width,reader.height);
  for(let i=0;i<reader.numFrames();i++){
   check();const info=reader.frameInfo(i),previous=info.disposal===3?rgba.slice():null;
   reader.decodeAndBlitFrameRGBA(i,rgba);context.putImageData(new w.ImageData(new Uint8ClampedArray(rgba),reader.width,reader.height),0,0);fit(source,reader.width,reader.height);
   const pixels=out.getImageData(0,0,48,48).data,palette=quantize(pixels,255,{format:'rgb565'});
   const indexed=applyPalette(pixels,palette,'rgb565');for(let j=0;j<indexed.length;j++)indexed[j]=pixels[j*4+3]<128?0:indexed[j]+1;palette.unshift([0,0,0]);
   gif.writeFrame(indexed,48,48,{palette,transparent:true,transparentIndex:0,delay:info.delay*10,repeat:reader.loopCount()??-1,dispose:2});
   if(info.disposal===2)clear(info.x,info.y,info.width,info.height);else if(previous)rgba.set(previous);
   await new Promise(resolve=>w.setTimeout(resolve,0));
  }
  check();gif.finish();const blob=new w.Blob([gif.bytes()],{type:'image/gif'});if(blob.size>8388608)throw Error('stickers_frames');return blob;
 }
 const url=w.URL.createObjectURL(new w.Blob([bytes],{type})),image=new w.Image();
 try{image.src=url;await image.decode();check();dimensions(image.naturalWidth,image.naturalHeight);fit(image,image.naturalWidth,image.naturalHeight);const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));check();if(!blob)throw Error('stickers_file');return blob;}finally{image.src='';w.URL.revokeObjectURL(url);}
}
