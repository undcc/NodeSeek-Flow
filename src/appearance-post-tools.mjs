// Native controls only. Never infer a user's vote from a public count.
export function postTools(doc){
  const records=new Map(),win=doc.defaultView;let active=false;
  const changes=new win.MutationObserver(rs=>{for(const r of rs){const n=r.target.closest?.('.menu-item');if(n&&records.has(n))state(n);}});
  const watch={attributes:true,attributeFilter:['class','style','aria-pressed']};
  function state(n){
    const color=n.style.color.replaceAll(' ','').toLowerCase();
    const selected=n.classList.contains('clicked')||n.getAttribute('aria-pressed')==='true'||['red','#f00','#ff0000','rgb(255,0,0)'].includes(color);
    if(n.classList.contains('flow-action-selected')!==selected)n.classList.toggle('flow-action-selected',selected);
  }
  function escape(e){if(e.key==='Escape')for(const n of records.keys())n.classList.add('flow-tooltip-dismissed');}
  function release(n,r){for(const [k,v]of r.attrs)v===null?n.removeAttribute(k):n.setAttribute(k,v);n.classList.remove('flow-icon-action','flow-action-selected','flow-tooltip-dismissed');n.removeEventListener('keydown',r.key);for(const event of ['pointerleave','blur','pointerenter','focus'])n.removeEventListener(event,r.clear);records.delete(n);}
  function sync(){
    if(!doc.location.pathname.startsWith('/post-')){reset();return;}
    if(!active){active=true;doc.addEventListener('keydown',escape);}
    let removed=false;
    for(const [n,r]of records)if(!n.isConnected){release(n,r);removed=true;}
    if(removed){changes.disconnect();for(const n of records.keys())changes.observe(n,watch);}
    for(const n of doc.querySelectorAll('.comment-menu .menu-item')){
      if(!records.has(n)){
        const label=(n.title||n.textContent.trim()).replace('（模拟）','');
        if(!['点赞','加鸡腿','反对','收藏','引用','回复'].includes(label))continue;
        const attrs=['role','tabindex','aria-label','title','data-flow-action','data-flow-tooltip'].map(k=>[k,n.getAttribute(k)]);
        const key=e=>{if((e.key==='Enter'||e.key===' ')&&!n.matches('a,button,[disabled],[aria-disabled="true"]')){e.preventDefault();n.click();}};
        const clear=()=>n.classList.remove('flow-tooltip-dismissed');
        records.set(n,{attrs,key,clear});n.dataset.flowAction=label;n.setAttribute('aria-label',label);
        if(!n.matches('button,a,input')&&!n.hasAttribute('tabindex')){n.setAttribute('role','button');n.setAttribute('tabindex','0');n.addEventListener('keydown',key);}
        if(['引用','回复'].includes(label)&&n.querySelector('svg')){n.classList.add('flow-icon-action');n.dataset.flowTooltip=label;n.removeAttribute('title');for(const event of ['pointerleave','blur','pointerenter','focus'])n.addEventListener(event,clear);}
        changes.observe(n,watch);
      }
      state(n);
    }
  }
  function reset(){changes.disconnect();doc.removeEventListener('keydown',escape);active=false;for(const [n,r]of records)release(n,r);}
  return {sync,reset};
}
