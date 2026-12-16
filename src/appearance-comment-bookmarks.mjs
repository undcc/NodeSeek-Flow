import {captureBookmarkBody} from './appearance-bookmark-capture.mjs';
import {renderBookmarkBody} from './appearance-bookmark-render.mjs';
import {discussionRefs,discussionRoute} from './discussion-core.mjs';
// snapshots of individual native replies, never the site's post collection.
const cbPositive=s=>typeof s==='string'&&/^[1-9]\d{0,15}$/.test(s)&&Number.isSafeInteger(Number(s));
const cbText=(s,max)=>Array.from(s.replace(/\s+/g,' ').trim()).slice(0,max).join('');
const cbRow='ul.comments li.content-item[data-comment-id]';
const cbKey=e=>e.postId+':'+e.commentId;
export function bookmarkReply(row,location){
  const m=location.pathname.match(/^\/post-(\d+)-(\d+)\/?$/);
  const meta=row.querySelector(':scope>.nsk-content-meta-info'),link=meta?.querySelector('.floor-link[href]'),body=row.querySelector(':scope>.post-content');
  if(!m||!cbPositive(row.dataset.commentId)||!link||!body||row.matches('.blocked-comment,[data-flow-block-placeholder]'))return null;
  let url;try{url=new URL(link.getAttribute('href'),location.href);}catch{return null;}
  const p=url.pathname.match(/^\/post-(\d+)-(\d+)\/?$/),floor=url.hash.slice(1);
  if(url.origin!==location.origin||p?.[1]!==m[1]||!cbPositive(p[2])||!cbPositive(floor)||link.textContent.trim()!=='#'+floor)return null;
  return {postId:p[1],commentId:row.dataset.commentId,page:p[2],floor};
}
export function bookmarkExcerpt(body){
  const quotes=new Set(),parts=[],heads=new Set(),route=discussionRoute(body.ownerDocument.location.href);
  if(route){const floor=Number(body.parentNode?.dataset.flowFloor||body.parentNode?.querySelector(':scope>.nsk-content-meta-info .floor-link')?.textContent.trim().slice(1));
    if(floor>0)for(const ref of discussionRefs(body,route,floor).direct){if(ref.target){heads.add(ref.target);if(ref.mention)heads.add(ref.mention);quotes.add('#'+ref.floor);}}
  }
  function visit(n){
    if(n.nodeType===3){parts.push(n.textContent);return;}
    if(n.nodeType!==1||heads.has(n)||n.matches('script,style,.signature,[data-flow-owned],.flow-discussion-context,img,video,audio,button'))return;
    if(n.matches('blockquote,.flow-discussion-quote-reply')){
      for(const a of n.querySelectorAll('a[href]'))if(/^#\d+$/.test(a.textContent.trim()))quotes.add(a.textContent.trim());
      return;
    }
    const block=n.matches('p,li,div,br,pre,h1,h2,h3,tr');if(block)parts.push(' ');
    for(const c of n.childNodes)visit(c);
    if(block)parts.push(' ');
  }
  visit(body);
  return cbText(parts.join(''),180)||cbText([...quotes].map(q=>'引用 '+q).join('、'),180)||'查看原评论';
}
export function appearanceCommentBookmarks(doc,{api,accountOf,report,topLevel=true,onFirstAction=()=>{}}){
  const win=doc.defaultView,rows=new Map(),pending=new Map(),owned=new Set();
  let account=null,path='',epoch=0,revision=-1,entries=[],byId=new Map(),bar,library,observer,mode='posts',located='',readFailed=false;
  const node=(tag,cls,txt)=>{const n=doc.createElement(tag);if(cls)n.className='flow-cb-'+cls;if(txt!=null)n.textContent=txt;return n;};
  const own=n=>{n.dataset.flowOwned='';owned.add(n);return n;};
  const active=()=>doc.documentElement.hasAttribute('data-flow-style');
  const live=t=>t===epoch&&!!account&&active()&&doc.location.pathname===path&&accountOf(doc)===account;
  const storageKey=()=>account?'flowCommentBookmarksV1:'+doc.location.origin+'|'+account:'';
  function star(){
    const s=doc.createElementNS('http://www.w3.org/2000/svg','svg'),p=doc.createElementNS(s.namespaceURI,'path');
    s.setAttribute('viewBox','0 0 24 24');s.setAttribute('aria-hidden','true');p.setAttribute('d','m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-2.9-5.6 2.9 1.1-6.2L3 9.6l6.2-.9Z');s.append(p);return s;
  }
  function button(cls,txt,fn){const b=node('button',cls,txt);b.type='button';b.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();fn(b);});return b;}
  function link(cls,txt,href){const a=node('a',cls,txt);a.href=href;return a;}
  const captures=new Set();
  function rowState(b,e,list=false){
    const on=list||byId.has(cbKey(e));const hint=pending.has(cbKey(e))?(pending.get(cbKey(e))==='remove'?'正在取消收藏…':'正在收藏…'):on?'取消收藏':'收藏评论';
    b.setAttribute('aria-pressed',String(on));b.setAttribute('aria-busy',String(pending.has(cbKey(e))));b.dataset.hint=hint;b.dataset.flowTip=hint;
    b.setAttribute('aria-label',hint+'，第 '+e.floor+' 楼');b.setAttribute('aria-disabled',String(pending.has(cbKey(e))||revision<0));
  }
  function surface(container){
    observer?.disconnect();
    if(!container)return;
    const focus=doc.activeElement?.closest('.flow-cb-remove'),idx=focus&&container.contains(focus)?[...container.querySelectorAll('.flow-cb-remove')].indexOf(focus):-1;
    container.replaceChildren();
    if(!entries.length){
      const msg=node('div','empty',readFailed?'评论收藏暂时无法读取':revision<0?'正在读取收藏…':'还没有收藏的评论');
      if(readFailed)msg.append(button('retry','重试',reload));else if(revision>=0){
        const hint=node('small'),icon=node('span','hint-star');icon.setAttribute('role','img');icon.setAttribute('aria-label','五角星');icon.append(star());
        hint.append('点亮评论右上角的',icon,'，就能在这里找回。');msg.append(hint);
      }
      container.append(msg);
    }else{
      const ul=node('ul','list'),t=epoch,jobs=new Map();
      async function load(host,e){
        try{const snap=await api({type:'comment-bookmarks:detail',account,entry:{postId:e.postId,commentId:e.commentId}});
          if(live(t)&&host.isConnected)renderBookmarkBody(host,snap);}
        catch{if(live(t)&&host.isConnected)host.replaceChildren(node('small','legacy','暂时无法读取完整评论'),button('retry','重试',()=>load(host,e)));}
      }
      if(win.IntersectionObserver)observer=new win.IntersectionObserver(batch=>{for(const x of batch)if(x.isIntersecting){observer?.unobserve(x.target);const e=jobs.get(x.target);if(e){jobs.delete(x.target);void load(x.target,e);}}},{rootMargin:'300px'});
      for(const e of entries){
        const li=node('li'),article=node('article','entry'),by=node('div','byline');
        by.append(node('b',null,e.author),node('span',null,'#'+e.floor));
        const body=node('div','body');body.append(node('p','excerpt',e.excerpt));article.append(by,body);
        if(e.full===1)jobs.set(body,e);else body.append(node('small','legacy','仅保存了文字摘录'));
        const a=link('source',e.title,'/post-'+e.postId+'-1'),arrow=node('span',null,' ↗');arrow.setAttribute('aria-hidden','true');a.append(arrow);article.append(a);
        const b=button('remove',null,()=>mutate('remove',e));b.append(star());rowState(b,e,true);li.append(article,b);ul.append(li);
      }
      container.append(ul);
      for(const [host,e] of jobs){if(observer)observer.observe(host);else void load(host,e);}
    }
    if(idx>=0){const buttons=container.querySelectorAll('.flow-cb-remove');(buttons[Math.min(idx,buttons.length-1)]||bar?.lastElementChild)?.focus({preventScroll:true});}
  }
  function paint(){for(const [row,r] of rows){if(row.isConnected)rowState(r.b,r.e);}
    if(library&&mode==='comments')surface(library);
  }
  function accept(state){if(state?.version!==1||!Array.isArray(state.entries)||!Number.isSafeInteger(state.revision))throw Error('无法读取收藏');
    if(state.revision<revision||(revision===state.revision&&!readFailed))return;
    readFailed=false;revision=state.revision;entries=state.entries;byId=new Map(entries.map(e=>[cbKey(e),e]));paint();
  }
  async function reload(){const t=epoch;if(!live(t))return;
    try{const state=await api({type:'comment-bookmarks:get',account});if(live(t))accept(state);}
    catch{if(live(t)){readFailed=true;paint();}}
  }
  async function mutate(op,entry,body){
    const t=epoch,key=cbKey(entry);if(!live(t)||revision<0||pending.has(key))return;
    pending.set(key,op);for(const r of rows.values())if(cbKey(r.e)===key)rowState(r.b,r.e);
    const ctl=new AbortController();captures.add(ctl);
    try{if(body)entry={...entry,snapshot:await captureBookmarkBody(body,ctl.signal)};if(!live(t))return;
      const state=await api({type:'comment-bookmarks:'+op,account,entry});if(live(t)){pending.delete(key);accept(state);for(const r of rows.values())if(cbKey(r.e)===key)rowState(r.b,r.e);if(op==='save'&&byId.has(key)){const owner=account;onFirstAction('bookmark',owner,()=>win.location.assign('/space/'+owner+'?flow-view=comments#/collections'));}}}
    catch(err){if(live(t)){pending.delete(key);for(const r of rows.values())if(cbKey(r.e)===key)rowState(r.b,r.e);report(/附件|评论结构|评论文字|嵌入/.test(err.message)?err.message+'（未收藏）':'评论收藏未更改，请重试。');}}
    finally{captures.delete(ctl);}
  }
  function toggle(row){
    const e=bookmarkReply(row,doc.location);if(!e||!row.isConnected||!live(epoch))return;
    if(byId.has(cbKey(e))){void mutate('remove',e);return;}
    const h=doc.querySelector('.nsk-post .post-title h1,.nsk-post h1'),title=h?.querySelector('a[href]')||h;
    const author=row.querySelector(':scope>.nsk-content-meta-info .author-info .author-name,:scope>.nsk-content-meta-info .author-name');
    if(!title?.textContent.trim()||!author?.textContent.trim()){report('未找到这条评论的作者或帖子标题');return;}
    const cleanTitle=title.cloneNode(true);cleanTitle.querySelectorAll('[data-flow-owned],button').forEach(n=>n.remove());
    void mutate('save',{...e,title:cbText(cleanTitle.textContent,300),author:cbText(author.textContent,100),excerpt:bookmarkExcerpt(row.querySelector(':scope>.post-content'))},row.querySelector(':scope>.post-content'));
  }
  function mountPost(){
    // Restrict navigation to the original identity, never a different reply at the saved floor.
    const target=doc.location.hash.match(/^#flow-comment-([1-9]\d*)$/)?.[1];let destination;
    for(const [row,r] of rows)if(!row.isConnected||!row.matches(cbRow)){r.b.remove();row.classList.remove('flow-cb-row');rows.delete(row);}
    for(const row of doc.querySelectorAll(cbRow)){
      const e=bookmarkReply(row,doc.location),old=rows.get(row);
      if(!e){old?.b.remove();if(row.classList.contains('flow-cb-row'))row.classList.remove('flow-cb-row');rows.delete(row);continue;}
      if(!old||old.b.parentNode!==row){
        old?.b.remove();const b=button('toggle',null,()=>toggle(row));b.dataset.flowOwned='';b.append(star());
        row.insertBefore(b,row.querySelector(':scope>.flow-discussion-children'));rows.set(row,{e,b});rowState(b,e);
      }
      else{
        for(let n=old.b.previousElementSibling;n;n=n.previousElementSibling){
          if(!n.classList.contains('flow-discussion-children'))continue;
          const focused=doc.activeElement===old.b;
          row.insertBefore(old.b,n);
          if(focused)old.b.focus({preventScroll:true});
          break;
        }
        if(cbKey(old.e)!==cbKey(e)||old.e.floor!==e.floor){old.e=e;rowState(old.b,e);}
      }
      if(!row.classList.contains('flow-cb-row'))row.classList.add('flow-cb-row');
      if(e.commentId===target&&(!destination||!row.closest('.flow-discussion-featured')))destination=row;
    }
    if(!target)located='';
    if(target&&!destination&&located!==('missing:'+target)&&doc.readyState==='complete'&&doc.querySelector('.comments')){
      located='missing:'+target;report('本页未找到原评论，已保存的摘录仍在评论收藏中。');
    }
    if(target&&located!==target&&destination&&!destination.closest('[hidden]')){
      const floor=destination.querySelector(':scope>.nsk-content-meta-info .floor-link');floor.focus({preventScroll:true});destination.scrollIntoView?.({block:'center'});located=target;
    }
  }
  function switchMode(next,updateURL){
    mode=next;const comments=mode==='comments';bar.parentNode.toggleAttribute('data-flow-cb-comments',comments);
    [...bar.children].forEach((b,i)=>b.setAttribute('aria-pressed',String(i===Number(comments))));
    library.hidden=!comments;if(comments)surface(library);
    if(updateURL){const u=new URL(doc.location.href);if(comments)u.searchParams.set('flow-view','comments');else u.searchParams.delete('flow-view');win.history.replaceState(win.history.state,'',u.href);}
  }
  function mountProfile(){
    const tab=doc.querySelector('.selector>a[href="#/collections"]'),host=tab?.parentElement,hr=host?.querySelector(':scope>.hr');
    if(!hr)return;
    if(bar?.parentNode===host&&library?.parentNode===host)return;
    bar?.parentNode?.removeAttribute('data-flow-cb-comments');bar?.remove();library?.remove();
    bar=own(node('nav','tabs'));bar.setAttribute('aria-label','收藏类别');bar.append(button('tab','帖子',()=>switchMode('posts',true)),button('tab','评论',()=>switchMode('comments',true)));
    library=own(node('section','library'));library.setAttribute('aria-label','收藏的评论');hr.after(bar,library);
    switchMode(new URL(doc.location.href).searchParams.get('flow-view')==='comments'?'comments':'posts',false);
  }
  function reset(){
    if(!account)return;
    epoch++;bar?.parentNode?.removeAttribute('data-flow-cb-comments');for(const n of owned)n.remove();owned.clear();
    for(const [row,r]of rows){r.b.remove();row.classList.remove('flow-cb-row');}rows.clear();pending.clear();entries=[];byId.clear();account=null;path='';readFailed=false;revision=-1;located='';
    observer?.disconnect();observer=null;for(const ctl of captures)ctl.abort();captures.clear();
    doc.querySelectorAll('dialog.flow-cb-viewer[data-flow-owned]').forEach(n=>n.remove());bar=library=null;
  }
  function sync(on){
    const route=doc.location.pathname,post=/^\/post-[1-9]\d*-[1-9]\d*\/?$/.test(route),profile=topLevel&&/^\/space\/[1-9]\d*\/?$/.test(route)&&/^#\/collections(?:[/?]|$)/.test(doc.location.hash);
    if(!on||(!post&&!profile)||!active()||globalThis.chrome?.extension?.inIncognitoContext){reset();return;}
    const id=accountOf(doc);
    if(!cbPositive(id)||(profile&&route.replace(/\/$/,'')!=='/space/'+id)){reset();return;}
    if(account!==id||path!==route){reset();epoch++;account=id;path=route;void reload();}
    if(post)mountPost();else mountProfile();
  }
  return {sync,reset,storageKey,changed:reload};
}
