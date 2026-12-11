// Share the fixed header height with content offsets and anchor clearance.
export function stickyHeaderLayout(doc,selector='header:has(#nsk-head)'){
  const win=doc.defaultView,root=doc.documentElement;
  let header=null,observer=null,enabled=false;
  function measure(){
    if(!enabled||!header)return;
    const height=Math.ceil(header.getBoundingClientRect().height);
    if(height<=0)return;
    const value=height+'px';
    if(root.style.getPropertyValue('--flow-sticky-header-height')!==value)root.style.setProperty('--flow-sticky-header-height',value);
  }
  function stop(){observer?.disconnect();observer=null;header=null;win.removeEventListener('resize',measure);root.style.removeProperty('--flow-sticky-header-height');}
  function sync(on){
    enabled=on===true;
    const next=enabled?doc.querySelector(selector):null;
    if(next===header){if(!enabled)stop();return;}
    stop();header=next;
    if(!header)return;
    if(win.ResizeObserver){observer=new win.ResizeObserver(measure);observer.observe(header);}else measure();
    win.addEventListener('resize',measure);
  }
  return {sync,dispose(){enabled=false;stop();}};
}
