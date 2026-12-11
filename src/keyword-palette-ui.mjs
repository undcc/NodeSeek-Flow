import {KEYWORD_HIGHLIGHT_TONES,khToneHex,khNormalizeHex,khColorInk} from './keyword-highlights-core.mjs';
export function keywordPaletteUI(document,{request,onChange=()=>{}}){
 let instance;
 return {choose(color,save,onClose){instance??=createKeywordPaletteDialog(document,{request,onChange});return instance.choose(color,save,onClose);},open(){instance??=createKeywordPaletteDialog(document,{request,onChange});return instance.open();},refresh(){return instance?.refresh();},dispose(){instance?.dispose();instance=null;}};
}
function createKeywordPaletteDialog(document,{request,onChange}){
 let selection=null,selectionClose=null;
 let colors=[],revision=0,ready=false,busy=false,disposed=false,loadEpoch=0,editing=null,hsv={h:270,s:.6,v:.9};
 const normalize=khNormalizeHex,ink=khColorInk;
 function rgb({h,s,v}){const c=v*s,x=c*(1-Math.abs((h/60)%2-1)),m=v-c;return (h<60?[c,x,0]:h<120?[x,c,0]:h<180?[0,c,x]:h<240?[0,x,c]:h<300?[x,0,c]:[c,0,x]).map(n=>Math.round((n+m)*255));}
 const toHex=value=>'#'+rgb(value).map(n=>n.toString(16).padStart(2,'0')).join('').toUpperCase();
 function fromHex(hex){const [r,g,b]=hex.slice(1).match(/../g).map(n=>parseInt(n,16)/255),v=Math.max(r,g,b),m=Math.min(r,g,b),d=v-m;return {h:d?((v===r?(g-b)/d+(g<b?6:0):v===g?(b-r)/d+2:(r-g)/d+4)*60):0,s:v?d/v:0,v};}
  const dialog=document.createElement('dialog');
  dialog.id='flow-kp-dialog';dialog.dataset.flowOwned='';dialog.className='flow-kp-dialog';dialog.setAttribute('aria-labelledby','flow-kp-title');
  dialog.innerHTML=`<div class="flow-kp-head"><h2 id="flow-kp-title">高亮颜色</h2><button type="button" class="flow-kp-icon" id="flow-kp-close" aria-label="关闭高亮颜色"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></button></div>
  <div class="flow-kp-scroll"><p class="flow-kp-error" id="flow-kp-load-error" role="alert" hidden></p><section id="flow-kp-library"><div id="flow-kp-colors"></div><button type="button" class="flow-kp-add" id="flow-kp-add" aria-describedby="flow-kp-limit">＋ 添加颜色</button><span id="flow-kp-limit" class="flow-kp-sr">最多保留 6 种颜色。</span><div class="flow-kp-footer"><button type="button" class="flow-kp-text" id="flow-kp-restore">恢复默认颜色</button><button type="button" class="flow-kp-button" id="flow-kp-done">完成</button></div></section>
  <form id="flow-kp-editor" hidden novalidate><div class="flow-kp-wheel-wrap"><canvas id="flow-kp-wheel" width="440" height="440" tabindex="0" role="slider" aria-label="色盘：左右调整色相，上下调整饱和度" aria-valuemin="0" aria-valuemax="359" aria-valuenow="270" aria-describedby="flow-kp-wheel-help"></canvas><span id="flow-kp-cursor" aria-hidden="true"></span></div><p id="flow-kp-wheel-help" class="flow-kp-sr">左右方向键调整色相，上下方向键调整饱和度；按住 Shift 加快调整。也可输入 HEX 色值。</p><div class="flow-kp-brightness"><label for="flow-kp-brightness">明度</label><input id="flow-kp-brightness" type="range" min="0" max="100" value="90"><output id="flow-kp-brightness-value">90%</output></div><div class="flow-kp-hex-row"><div class="flow-kp-hex-field"><label for="flow-kp-hex">HEX 色值</label><div class="flow-kp-hex-input"><span id="flow-kp-sample" aria-label="所选颜色文字示例">Aa</span><input id="flow-kp-hex" type="text" maxlength="7" autocomplete="off" spellcheck="false" aria-describedby="flow-kp-hex-error" placeholder="#7C5CBF"></div></div></div><p class="flow-kp-error" id="flow-kp-hex-error" role="alert" hidden></p><div class="flow-kp-footer flow-kp-editor-footer"><button type="button" class="flow-kp-button" id="flow-kp-editor-cancel">取消</button><button type="submit" class="flow-kp-button flow-kp-save" id="flow-kp-save">添加颜色</button></div></form></div><p id="flow-kp-status" class="flow-kp-sr" role="status"></p>`;
  document.body.append(dialog);
  const confirm=document.createElement('dialog');confirm.id='flow-kp-confirm';confirm.dataset.flowOwned='';confirm.className='flow-kp-dialog flow-kp-confirm';confirm.setAttribute('aria-labelledby','flow-kp-confirm-title');
  confirm.innerHTML='<h2 id="flow-kp-confirm-title">恢复默认颜色？</h2><p class="flow-kp-note">当前色板将替换为默认的 6 种颜色。</p><p class="flow-kp-note">已添加关键词的颜色不变。</p><div class="flow-kp-footer flow-kp-editor-footer"><button type="button" class="flow-kp-button" id="flow-kp-keep" autofocus>取消</button><button type="button" class="flow-kp-button flow-kp-danger" id="flow-kp-confirm-restore">恢复默认</button></div>';
  document.body.append(confirm);
  const $=selector=>dialog.querySelector(selector);
  const wheel=$('#flow-kp-wheel'),context=wheel.getContext('2d');
  const editIcon='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 5 4 4M4 20l4-1L20 7a2.8 2.8 0 0 0-4-4L4 15l-1 6Z"/></svg>';
  const deleteIcon='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 10v7m4-7v7"/></svg>';
  function changed(){render();onChange();}
  function setBusy(value){busy=value;dialog.querySelectorAll('button,input,canvas').forEach(e=>{if(e.tagName!=='CANVAS')e.disabled=value||!ready&&!['flow-kp-close','flow-kp-done','flow-kp-editor-cancel'].includes(e.id);});confirm.querySelectorAll('button').forEach(e=>e.disabled=value);$('#flow-kp-add').disabled=value||!ready||colors.length>=6;}
  function failure(error){const message=error?.message==='highlights_conflict'?'颜色已在其他页面修改，请重新打开颜色设置。':'读取或保存颜色失败，请重试。';const target=$('#flow-kp-editor').hidden?$('#flow-kp-load-error'):$('#flow-kp-hex-error');target.textContent=message;target.hidden=false;}
  async function load(){const job=++loadEpoch;try{const next=await request({type:'keyword-palette:get'});if(disposed||job!==loadEpoch||next.revision<revision)return;colors=next.colors.map(id=>({id,hex:khToneHex(id)}));revision=next.revision;ready=true;$('#flow-kp-load-error').hidden=true;render();}catch(e){if(!disposed)failure(e);}}
  async function commit(next){if(busy||!ready||disposed)return false;setBusy(true);try{const result=await request({type:'keyword-palette:put',colors:next.map(c=>c.id),baseRevision:revision});if(disposed)return false;colors=result.colors.map(id=>({id,hex:khToneHex(id)}));revision=result.revision;$('#flow-kp-load-error').hidden=true;changed();return true;}catch(e){if(!disposed)failure(e);return false;}finally{if(!disposed)setBusy(false);}}

  function render(){
    $('#flow-kp-colors').replaceChildren();
    for(const color of colors){
      const row=document.createElement('div');row.className='flow-kp-color';
      const edit=document.createElement('button');edit.type='button';edit.className='flow-kp-color-edit';edit.setAttribute('aria-label','编辑颜色 '+color.hex);
      const swatch=document.createElement('span');swatch.className='flow-kp-color-dot';swatch.style.background=color.hex;
      const copy=document.createElement('span');copy.className='flow-kp-color-copy';const code=document.createElement('small');code.textContent=color.hex;copy.append(code);
      const icon=document.createElement('span');icon.innerHTML=editIcon;icon.className='flow-kp-edit-icon';edit.append(swatch,copy,icon);edit.addEventListener('click',()=>openEditor(color));
      const remove=document.createElement('button');remove.type='button';remove.className='flow-kp-icon flow-kp-delete';remove.setAttribute('aria-label','删除颜色 '+color.hex);remove.innerHTML=deleteIcon;
      remove.addEventListener('click',async()=>{const index=colors.indexOf(color);if(!await commit(colors.filter(c=>c.id!==color.id)))return;$('#flow-kp-status').textContent='已删除颜色，已有关键词颜色不变';const buttons=$('#flow-kp-colors').querySelectorAll('.flow-kp-delete');(buttons[Math.min(index,buttons.length-1)]||$('#flow-kp-add')).focus();});
      row.append(edit,remove);$('#flow-kp-colors').append(row);
    }
    if(!colors.length){const p=document.createElement('p');p.className='flow-kp-empty';p.textContent='还没有颜色';$('#flow-kp-colors').append(p);}
    $('#flow-kp-add').disabled=busy||!ready||colors.length>=6;
  }
  function showLibrary(focus=true){dialog.dataset.view='library';$('#flow-kp-title').textContent='高亮颜色';$('#flow-kp-library').hidden=false;$('#flow-kp-editor').hidden=true;render();if(focus)$('#flow-kp-done').focus();}
  function setError(message=''){$('#flow-kp-hex-error').textContent=message;$('#flow-kp-hex-error').hidden=!message;$('#flow-kp-hex').setAttribute('aria-invalid',String(!!message));}
  let lastBrightness=-1;
  function draw(){
    const size=wheel.width,half=size/2;
    if(lastBrightness!==hsv.v){const data=context.createImageData(size,size);for(let y=0;y<size;y++)for(let x=0;x<size;x++){
      const dx=(x-half)/half,dy=(y-half)/half,s=Math.hypot(dx,dy),i=(y*size+x)*4;
      if(s<=1){const values=rgb({h:(Math.atan2(dy,dx)*180/Math.PI+360)%360,s,v:hsv.v});data.data[i]=values[0];data.data[i+1]=values[1];data.data[i+2]=values[2];data.data[i+3]=Math.min(255,Math.max(0,(1-s)*half*255));}
    }context.putImageData(data,0,0);lastBrightness=hsv.v;}
    const angle=hsv.h*Math.PI/180;$('#flow-kp-cursor').style.left=(50+Math.cos(angle)*hsv.s*50)+'%';$('#flow-kp-cursor').style.top=(50+Math.sin(angle)*hsv.s*50)+'%';
    const hex=toHex(hsv);$('#flow-kp-hex').value=hex;$('#flow-kp-sample').style.background=hex;$('#flow-kp-sample').style.color=ink(hex);
    $('#flow-kp-brightness').value=Math.round(hsv.v*100);$('#flow-kp-brightness-value').value=Math.round(hsv.v*100)+'%';
    $('#flow-kp-brightness').style.setProperty('--flow-kp-bright',toHex({...hsv,v:1}));
    wheel.setAttribute('aria-valuenow',String(Math.round(hsv.h)));wheel.setAttribute('aria-valuetext',`色相 ${Math.round(hsv.h)} 度，饱和度 ${Math.round(hsv.s*100)}%，${hex}`);
  }
  function openEditor(color){if(!ready||busy)return;dialog.dataset.view='editor';editing=color?.id||null;hsv=fromHex(color?.hex||'#7C5CBF');$('#flow-kp-library').hidden=true;$('#flow-kp-editor').hidden=false;$('#flow-kp-title').textContent=color?'编辑颜色':'添加颜色';$('#flow-kp-save').textContent=color?'保存颜色':'添加颜色';setError();draw();wheel.focus();}
  function pick(event){const box=wheel.getBoundingClientRect(),x=(event.clientX-box.left)/box.width*2-1,y=(event.clientY-box.top)/box.height*2-1;hsv={...hsv,h:(Math.atan2(y,x)*180/Math.PI+360)%360,s:Math.min(1,Math.hypot(x,y))};setError();draw();}
  wheel.addEventListener('pointerdown',event=>{if(event.button!==0||busy||!ready)return;wheel.setPointerCapture(event.pointerId);pick(event);wheel.focus();});
  wheel.addEventListener('pointermove',event=>{if(!busy&&ready&&wheel.hasPointerCapture(event.pointerId))pick(event);});
  wheel.addEventListener('pointerup',event=>{if(wheel.hasPointerCapture(event.pointerId))wheel.releasePointerCapture(event.pointerId);});
  wheel.addEventListener('keydown',event=>{if(busy||!ready||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(event.key))return;event.preventDefault();const step=event.shiftKey?10:1;if(event.key==='Home')hsv.s=0;else if(event.key==='End')hsv.s=1;else if(event.key==='ArrowLeft'||event.key==='ArrowRight')hsv.h=(hsv.h+(event.key==='ArrowLeft'?-step:step)+360)%360;else hsv.s=Math.max(0,Math.min(1,hsv.s+(event.key==='ArrowDown'?-step:step)/100));setError();draw();});
  $('#flow-kp-brightness').addEventListener('input',event=>{hsv.v=Number(event.target.value)/100;setError();draw();});
  $('#flow-kp-hex').addEventListener('input',event=>{const value=event.target.value,hex=normalize(value);setError();if(hex){hsv=fromHex(hex);draw();event.target.value=value;}});
  $('#flow-kp-hex').addEventListener('blur',()=>{const hex=normalize($('#flow-kp-hex').value);if(!hex)setError('请输入 3 位或 6 位 HEX 色值。');else $('#flow-kp-hex').value=hex;});
  $('#flow-kp-editor').addEventListener('submit',async event=>{event.preventDefault();if(busy||!ready||disposed)return;const hex=normalize($('#flow-kp-hex').value);if(!hex){setError('请输入 3 位或 6 位 HEX 色值。');$('#flow-kp-hex').focus();return;}if(selection){const save=selection;setBusy(true);try{await save(hex);if(!disposed&&selection===save){selection=null;dialog.close();}}catch(error){if(!disposed&&selection===save)failure(error);}finally{if(!disposed)setBusy(false);}return;}if(!editing&&colors.length>=6){setError('最多保留 6 种颜色，请先删除一种。');return;}if(colors.some(c=>c.id!==editing&&c.hex===hex)){setError('这个颜色已经在常用色中了。');$('#flow-kp-hex').focus();return;}
    const color={id:hex,hex};if(await commit(editing?colors.map(c=>c.id===editing?color:c):[...colors,color])){showLibrary();$('#flow-kp-status').textContent='已保存颜色 '+hex;}
  });
  $('#flow-kp-add').addEventListener('click',()=>openEditor());$('#flow-kp-editor-cancel').addEventListener('click',()=>{if(selection){selection=null;dialog.close();}else showLibrary();});
  for(const id of ['#flow-kp-close','#flow-kp-done'])$(id).addEventListener('click',()=>dialog.close());
  dialog.addEventListener('cancel',event=>{if(busy){event.preventDefault();return;}if(selection){selection=null;return;}if(!$('#flow-kp-editor').hidden){event.preventDefault();showLibrary();}});
  $('#flow-kp-restore').addEventListener('click',()=>{confirm.showModal();confirm.querySelector('#flow-kp-keep').focus();});
  confirm.querySelector('#flow-kp-keep').addEventListener('click',()=>confirm.close());
  confirm.querySelector('#flow-kp-confirm-restore').addEventListener('click',async()=>{if(await commit(KEYWORD_HIGHLIGHT_TONES.map(id=>({id,hex:khToneHex(id)})))){confirm.close();$('#flow-kp-status').textContent='已恢复默认 6 色，已有关键词颜色不变';}else{confirm.close();}});
  async function open(){if(busy||disposed)return;selection=null;selectionClose=null;showLibrary(false);if(!dialog.open)dialog.showModal();$('#flow-kp-close').focus();ready=false;setBusy(true);await load();if(!disposed)setBusy(false);}
  function choose(color,save,onClose){if(busy||disposed)return;loadEpoch++;selection=save;selectionClose=onClose;ready=true;setBusy(false);if(!dialog.open)dialog.showModal();openEditor({hex:normalize(color)||'#FFE49A'});$('#flow-kp-title').textContent='搜索结果高亮颜色';$('#flow-kp-save').textContent='使用此颜色';}
  dialog.addEventListener('close',()=>{if(dialog.open)return;selection=null;const done=selectionClose;selectionClose=null;if(!disposed)done?.();});
  return {open,choose,refresh(){if(dialog.open&&$('#flow-kp-editor').hidden&&!busy)return load();},dispose(){disposed=true;confirm.close();dialog.close();confirm.remove();dialog.remove();}};
}
