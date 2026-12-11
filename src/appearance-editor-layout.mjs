// Keep native modes and CodeMirror intact; give hidden control rows to the preview.
export function editorLayout(doc){
  const win=doc.defaultView,records=new Map();let frame=0,active=false;
  const changed=new win.MutationObserver(schedule);
  const resized=win.ResizeObserver?new win.ResizeObserver(schedule):null;
  const set=(node,key,value)=>{if(node.style.getPropertyValue(key)!==value)node.style.setProperty(key,value);};
  function measure(){
    if(frame)win.cancelAnimationFrame(frame);frame=0;
    if(!active)return;
    changed.disconnect();
    for(const [node,r] of records){
      const body=node.querySelector('#editor-body'),input=node.querySelector('#cm-editor-wrapper'),area=node.querySelector('.content-area');
      if(!node.isConnected||!body||!input||!area){release(node,r);continue;}
      const preview=node.querySelector('.markHtml-wrapper'),bar=body.querySelector('.mde-toolbar');
      const isPreview=input.style.display==='none'&&!!preview&&preview.style.display!=='none'&&!body.classList.contains('fullscreen-editor');
      if(bar){const height=bar.getBoundingClientRect().height;if(height>0)r.barHeight=height;if(r.bar!==bar){if(r.bar)resized?.unobserve(r.bar);r.bar=bar;resized?.observe(bar);}}
      else if(!isPreview)r.barHeight=0; // Respect the user's native toolbox-off state.
      const strip=input.querySelector('.flow-ni-strip');
      if(strip!==r.strip){if(r.strip)resized?.unobserve(r.strip);r.strip=strip;if(strip)resized?.observe(strip);}
      const uploadHeight=strip?.getBoundingClientRect().height||0;
      // The image adapter removes/recreates its strip across native modes.
      // Retain the last visible strip allowance until the editor itself is released.
      if(uploadHeight>0)r.uploadHeight=uploadHeight;
      if(r.uploadHeight||node.style.getPropertyValue('--flow-editor-upload-height'))set(node,'--flow-editor-upload-height',r.uploadHeight+'px');
      const expression=node.querySelector('.expression');
      if(!isPreview){
        const e=expression?.getBoundingClientRect(),f=node.querySelector('.topic-select')?.getBoundingClientRect();
        const sharedRow=e&&f&&e.height>0&&f.height>0&&e.top<f.bottom&&f.top<e.bottom;
        r.expressionHeight=e&&!sharedRow?e.height:0;
        set(node,'--flow-editor-footer-height',(sharedRow?Math.max(e.height,f.height):0)+'px');
        node.classList.toggle('flow-editor-shared-footer',!!sharedRow);
      }
      set(node,'--flow-editor-preview-extra',(isPreview?r.barHeight+r.expressionHeight:0)+'px');
      if(node.classList.contains('flow-editor-preview')!==isPreview)node.classList.toggle('flow-editor-preview',isPreview);
    }
    observe();
  }
  function observe(){for(const node of records.keys())changed.observe(node,{childList:true,subtree:true,attributes:true,attributeFilter:['style','class','hidden']});}
  function schedule(){if(active&&records.size&&!frame)frame=win.requestAnimationFrame(measure);}
  function release(node,r){node.classList.remove('flow-editor-preview','flow-editor-shared-footer');node.style.removeProperty('--flow-editor-upload-height');node.style.removeProperty('--flow-editor-preview-extra');node.style.removeProperty('--flow-editor-footer-height');if(!r.hadStyle&&!node.style.cssText)node.removeAttribute('style');if(r.bar)resized?.unobserve(r.bar);if(r.strip)resized?.unobserve(r.strip);records.delete(node);}
  function beforeMode(event){if(event.target.closest?.('.md-editor .tab-option'))measure();}
  function sync(){
    if(!active){active=true;win.addEventListener('resize',schedule);doc.addEventListener('click',beforeMode,true);}
    for(const node of doc.querySelectorAll('.md-editor')){
      if(records.has(node)||!node.querySelector('#editor-body .content-area #cm-editor-wrapper'))continue;
      records.set(node,{barHeight:0,expressionHeight:0,bar:null,strip:null,uploadHeight:0,hadStyle:node.hasAttribute('style')});
    }
    changed.disconnect();
    for(const [node,r] of records)if(!node.isConnected)release(node,r);
    observe();schedule();
  }
  function reset(){active=false;doc.removeEventListener('click',beforeMode,true);changed.disconnect();resized?.disconnect();if(frame)win.cancelAnimationFrame(frame);frame=0;win.removeEventListener('resize',schedule);for(const [node,r]of records)release(node,r);}
  return {sync,reset};
}
