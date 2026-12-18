// the native canonical heading, current URL and readable thread must agree.
import {recentPostId} from './recent-history-core.mjs';

const earlyCalendar=new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',year:'numeric',month:'numeric',day:'numeric'});
const earlyClock=new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const earlyText=s=>s.trim().replace(/\s+/g,' ');

export function earlyTitleTime(at,now=Date.now()){
  const date=earlyCalendar.format(at);
  let label;
  if(date===earlyCalendar.format(now))label='今天';
  else if(date===earlyCalendar.format(now-86400000))label='昨天';
  else {
    const parts=Object.fromEntries(earlyCalendar.formatToParts(at).map(p=>[p.type,p.value]));
    const year=earlyCalendar.formatToParts(now).find(p=>p.type==='year').value;
    label=(parts.year===year?'':parts.year+'年')+parts.month+'月'+parts.day+'日';
  }
  return label+' '+earlyClock.format(at)+' 收录';
}

export function earlyTitlePage(doc){
  const id=recentPostId(doc.location.href,doc.location.origin);
  if(!id||doc.querySelector('#nsk-body-left .md-editor .title-input > #mde-title'))return null;
  const heading=doc.querySelector('#nsk-body-left .nsk-post .post-title h1');
  const anchor=heading?.querySelector('a[href]');
  if(!anchor || recentPostId(anchor.getAttribute('href'),doc.location.origin)!==id || heading.closest('[hidden]'))return null;
  const post=heading.closest('.nsk-post');
  if(!post.querySelector('.content-item .post-content')&&!doc.querySelector('#nsk-body-left .comments .content-item'))return null;
  const root=heading.closest('.post-title');
  if(root.querySelector('[data-private="true"],[aria-label="私有"],[title="私有"]') ||
     [...root.querySelectorAll('span')].some(el=>!anchor.contains(el)&&el.textContent.trim()==='私有'))return null;
  const title=earlyText(anchor.textContent);
  return title ? {id,heading,title} : null;
}

export function appearanceEarlyTitle(doc,{topLevel=doc.defaultView===doc.defaultView?.top,preview=false,send=m=>chrome.runtime.sendMessage(m)}={}){
  let current=null,button=null,note=null,record=null;
  function removeUI(){
    button?.remove();note?.remove();
    current?.heading.classList.remove('flow-has-early-title');
    button=null;note=null;
  }
  function reset(){removeUI();current=null;record=null;}
  function render(page){
    if(!record || earlyText(record.earlyTitle)===page.title){if(button)removeUI();return;}
    if(button?.isConnected && note?.isConnected)return;
    removeUI();
    const node=(tag,cls,text)=>{
      const el=doc.createElement(tag);el.className=cls;
      if(text!==undefined)el.textContent=text;
      return el;
    };
    button=node('button','flow-early-toggle','查看早期标题');button.type='button';
    button.setAttribute('aria-expanded','false');button.setAttribute('aria-controls','flow-early-note');
    note=node('section','flow-early-note');note.id='flow-early-note';note.hidden=true;
    note.setAttribute('aria-label','最早收录的标题');
    const clock=node('time','flow-early-time');
    clock.dateTime=new Date(record.firstObservedAtMs).toISOString();
    note.append(node('p','',record.earlyTitle),clock);
    button.addEventListener('click',()=>{
      const live=earlyTitlePage(doc);
      if(!live||live.id!==page.id||live.heading!==page.heading){reset();return;}
      if(earlyText(record.earlyTitle)===live.title){removeUI();return;}
      note.hidden=!note.hidden;
      if(!note.hidden)clock.textContent=earlyTitleTime(record.firstObservedAtMs);
      button.textContent=note.hidden?'查看早期标题':'收起早期标题';
      button.setAttribute('aria-expanded',String(!note.hidden));
    });
    page.heading.classList.add('flow-has-early-title');
    page.heading.after(button,note);
  }
  function sync(enabled){
    const page=enabled&&(topLevel||preview)&&earlyTitlePage(doc);
    if(!page){if(current)reset();return;}
    if(current?.heading===page.heading && current.id===page.id){render(page);return;}
    reset();current=page;
    const request=current;
    Promise.resolve().then(()=>current===request&&earlyTitlePage(doc)?.heading===page.heading
      ? send({type:'early-title:get',id:page.id}) : null).then(reply=>{
      const live=earlyTitlePage(doc);
      if(current!==request||live?.heading!==request.heading||live.id!==request.id||!reply?.ok)return;
      const value=reply.data?.record;
      if(!value||value.postId!==page.id||typeof value.earlyTitle!=='string'||!value.earlyTitle.trim()||
         !Number.isSafeInteger(value.firstObservedAtMs)||value.firstObservedAtMs<=0||value.firstObservedAtMs>8640000000000000)return;
      record=value;render(live);
      if(!reply.data.cached)return send({type:'early-title:remember',id:page.id,record:value});
    }).catch(()=>{});
  }
  return {sync,reset};
}
