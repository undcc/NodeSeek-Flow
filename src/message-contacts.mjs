import {messageHistoryWindow, messageWindowShift} from './message-history-window.mjs';
import {contactMatches, messageContactTools} from './message-contact-tools.mjs';
import {tagUserId, tagAvatar} from './user-tags-core.mjs';
import {levelUserId, messagePeerId} from './appearance-user-levels.mjs';


const dates = new Intl.DateTimeFormat('zh-CN',{year:'numeric',month:'numeric',day:'numeric',hour:'numeric',minute:'numeric',second:'numeric',hour12:false});
function messageTime(value) {
  const parsed = typeof value === 'string' ? Date.parse(value.trim()) : NaN;
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}
function contactName(link) {
  const label = link.querySelector('.middle .name');
  if (!label) return '';
  return [...label.childNodes].filter(n => !n.hasAttribute?.('data-flow-owned')).map(n => n.textContent).join('').trim();
}
function rowPerson(link, uid) {
  const name = contactName(link);
  return name ? {uid, name, avatar:tagAvatar(link.querySelector('img.avatar')?.src), lastMessage:messageTime(link.querySelector('.right')?.textContent)} : null;
}

// Verify recipients without incoming avatars through the native response.

export function conversationContact(panel, account, uid, base, allowEmpty = false) {
  const title = panel.querySelector('.app-switch>.app-title b')?.textContent.trim();
  const rows = [...panel.querySelectorAll('.message-wrapper .message-item')];
  if (!title || (!rows.length && !allowEmpty) || !panel.querySelector('.message-wrapper') || uid === account) return null;
  let peer = null, lastMessage = 0;
  for (const row of rows) {
    const author = row.querySelector(':scope>a[href]');
    const id = author && levelUserId(author.href, base);
    if (id !== account && id !== uid) return null;
    if (id === uid) peer = author;
    lastMessage = Math.max(lastMessage, messageTime(row.querySelector('.msg-time>span')?.textContent));
  }
  return {person:{uid, name:title, avatar:tagAvatar(peer?.querySelector('img')?.src), lastMessage}, verified:!!peer};
}
export function verifiedMessagePeer(json, account, uid, allowEmpty = false) {
  const target = json?.talkTo, rows = json?.msgArray;
  if (!tagUserId(account) || !tagUserId(uid) || account === uid || uid === '5230' || json?.success !== true || String(target?.member_id) !== uid || typeof target.member_name !== 'string' || !target.member_name.trim() || target.member_name.length > 100 || /[\u0000-\u001f\u007f]/.test(target.member_name) || !Array.isArray(rows) || (!rows.length && !allowEmpty)) return null;
  let lastMessage = 0;
  for (const row of rows) {
    const from = String(row?.sender_id), to = String(row?.receiver_id);
    if (!((from === account && to === uid) || (from === uid && to === account))) return null;
    lastMessage = Math.max(lastMessage, messageTime(row.created_at));
  }
  return {uid, name:target.member_name.trim(), avatar:'', lastMessage};
}

export function messageContacts(doc, {accountOf, api, request=doc.defaultView.fetch?.bind(doc.defaultView), report=()=>{}, tagsFor=()=>[],archive:providedArchive=null}) {
  const win = doc.defaultView;
  let owner = null, revision = -1, entries = [], boundList = null, seen = '', stopped = false, readSerial = 0;
  const controls = new Map(), local = new Map(), lookups = new Map(), busy = new Set();
  const data = (type, fields={}) => api({type:`message-contacts:${type}`, account:owner, ...fields});
  const live = account => owner === account && accountOf(doc) === account && doc.documentElement.hasAttribute('data-flow-style');
  let editingPeer = null, verifiedOutgoing = null, routeUid = null;
  const notes=new Map();
  let view=null, catalog=null, originals=new Map(), filter=null, searchAnchor=null, generation=0;
  const linkFor=uid=>local.get(uid)||originals.get(uid);
  function capture(link) {
    if(!view || !boundList?.classList.contains('flow-pm-window'))return null;
    const uid=messagePeerId(link.href,doc.location.href), top=link.getBoundingClientRect().top;
    const account=owner, token=generation, term=tools.input.value;
    return ()=>{
      if(token===generation && live(account) && tools.input.value===term)view?.show(uid,top);
    };
  }
  const archive=providedArchive||{reset(){},sync(){},entries:()=>[],matches:()=>false,hit:()=>null,isComposing:()=>false,isRecovered:()=>false};
  const tools = messageContactTools(doc, {refresh:filterList, focusResults:()=>tools.input.getBoundingClientRect().top<0 && view?.focusVisible(), writeNote:async(person,note,previous)=>{
    const account=owner;
    if (!live(account) || messagePeerId(doc.location.href,doc.location.href)!==person.uid || editingPeer?.uid!==person.uid) return false;
    try { accept(account, await data('note',{person,note,previous})); return live(account); }
    catch { if(live(account)) report('私信备注保存失败，请重试。'); return false; }
  }});
  function syncEditor() {
    const uid=messagePeerId(doc.location.href,doc.location.href);
    const panel=doc.querySelector('#nsk-frame .nsk-notification:not(.flow-message-dialog-background *)');
    const head=panel?.querySelector('.app-switch>.app-title b')?.closest('.app-switch');
    const record=tagUserId(owner) && uid && uid!=='5230' && panel && conversationContact(panel,owner,uid,doc.location.href,true);
    const confirmed=record && verifiedOutgoing?.uid===uid && verifiedOutgoing.name===record.person.name;
    editingPeer=record && (record.verified || confirmed) ? {...record.person,avatar:record.person.avatar || (confirmed ? new URL('/avatar/'+uid+'.png',doc.location.href).href : '')} : null;
    // Disable links and note writes until the peer is verified.

    const name=head?.querySelector('.app-title b')?.textContent.trim();
    const display=editingPeer || record?.person || (tagUserId(uid) && uid!=='5230' && uid!==owner && name ? {uid,name,avatar:''} : null);
    tools.editor(head,display,notes.get(uid),{ready:revision>=0 && !!editingPeer,verified:!!editingPeer});
    if(owner)archive.sync(owner,{searchInput:tools.input,known:entries,uid});
    return record;
  }
  function accept(account, state) {
    if (!live(account) || state.revision < revision) return;
    revision = state.revision; entries = state.entries;
    notes.clear();for(const entry of entries)if(entry.note)notes.set(entry.uid,entry.note);
    render();syncEditor();
  }
  async function reload() {
    if (!owner) return;
    const account = owner, serial = ++readSerial;
    try { const state = await data('get'); if (serial === readSerial) accept(account, state); }
    catch { if (live(account)) report('私信联系人读取失败，刷新后可重试。'); }
  }
  function clearList() {
    view?.dispose();view=null;catalog=filter=null;originals.clear();
    for (const [link, button] of controls) {link.classList.remove('flow-pm-hidden'); button.remove();}
    for(const a of boundList?.querySelectorAll(':scope>a') || []){
      a.classList.remove('flow-pm-filtered','flow-pm-recovered','flow-pma-has-hit','flow-pm-last');a.querySelectorAll('.flow-pma-recovered-tag,.flow-pm-row-note,.flow-pm-uid,.flow-pma-hit-preview,.flow-pma-hit-time').forEach(n=>n.remove());
    }
    tools.clearList();
    controls.clear();
    for (const row of local.values()) row.remove();
    local.clear(); boundList?.classList.remove('flow-pm-list'); boundList = null;
  }
  function reset() {
    generation++;searchAnchor=null;archive.reset();
    tools.reset();notes.clear();editingPeer=verifiedOutgoing=routeUid=null;
    for(const n of doc.querySelectorAll('.flow-message-dialog-background .flow-pm-row-note,.flow-message-dialog-background .flow-pm-search,.flow-message-dialog-background .flow-pm-empty'))n.remove();
    owner = null; revision = -1; entries = []; seen = ''; stopped = false; readSerial++;
    busy.clear(); for (const job of lookups.values()) job.abort(); lookups.clear(); clearList();
  }
  async function save(action, person, pinned) {
    const account = owner;
    if (!account || !live(account)) return;
    try { accept(account, await data(action, {person, ...(action === 'pin' ? {pinned} : {})})); }
    catch { if (live(account)) report('未能保存私信联系人，请重试。'); }
  }
  async function verifyOutgoing(uid, account) {
    if (!request || lookups.has(uid) || stopped) return;
    const controller = new win.AbortController(); lookups.set(uid, controller);
    const deadline = win.setTimeout(() => controller.abort(), 10000);
    try {
      let json;
      if(providedArchive)json=await archive.fetchPeer(uid);
      else{
        const res=await request(`/api/notification/message/with/${uid}`,{credentials:'same-origin',mode:'same-origin',redirect:'error',signal:controller.signal});
        if([401,403,429].includes(res.status))stopped=true;
        if(!res.ok||!/application\/json/i.test(res.headers.get('content-type')||''))throw Error();
        json=await res.json();
      }
      if (!live(account) || controller.signal.aborted || messagePeerId(doc.location.href,doc.location.href)!==uid) return;
      const person = verifiedMessagePeer(json, account, uid, true);
      if (person && live(account) && !controller.signal.aborted && messagePeerId(doc.location.href,doc.location.href)===uid) {
        verifiedOutgoing=person;
        // Opening an empty conversation does not add it to history.

        if(json.msgArray.length)await save('remember',person);else syncEditor();
      }
    } catch { if (live(account) && !controller.signal.aborted) report('暂未能核实这段历史对话。'); }
    finally { win.clearTimeout(deadline); if (lookups.get(uid) === controller) lookups.delete(uid); }
  }
  function makePin(link) {
    const button = doc.createElement('button'); button.type = 'button'; button.className = 'flow-pm-pin'; button.dataset.flowOwned = '';
    button.addEventListener('keydown',e=>{if(e.key==='Escape')button.classList.add('flow-tooltip-dismissed');});
    for(const type of ['mouseleave','blur'])button.addEventListener(type,()=>button.classList.remove('flow-tooltip-dismissed'));
    button.innerHTML = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="m16 3 5 5-3 1-4 4v4l-2 2-7-7 2-2h4l4-4 1-3Z"/><path d="m9 15-6 6"/></svg>';
    button.addEventListener('click', async () => {
      const uid = messagePeerId(link.href, doc.location.href), person = uid && rowPerson(link,uid);
      if (!person || busy.has(uid)) return;
      const token=generation, list=boundList, focused=doc.activeElement===button || doc.activeElement===doc.body;
      busy.add(uid); const pinned = button.getAttribute('aria-pressed') !== 'true';
      try { await save('pin', person, pinned); } finally { if(token===generation)busy.delete(uid); }
      if (focused && token===generation && list===boundList && (doc.activeElement===button || doc.activeElement===doc.body)) {
        view?.show(uid,undefined,true)?.focus({preventScroll:true});
      }
    });
    return button;
  }
  function setPin(link, on, hidden=false) {
    let button = controls.get(link);
    if (!button) {button = makePin(link); controls.set(link,button);}
    if (link.nextElementSibling !== button) link.after(button);
    const label = on ? '取消置顶' : '置顶';
    button.dataset.flowTooltip = label; button.setAttribute('aria-label',label+' · '+(rowPerson(link,messagePeerId(link.href,doc.location.href))?.name || ''));
    button.setAttribute('aria-pressed',String(on)); button.hidden = hidden;
  }
  function localLink(entry, original) {
    let link = local.get(entry.uid);
    if (!link) {
      link = doc.createElement('a'); link.dataset.flowOwned = ''; link.className = 'flow-pm-contact';
      link.href = `#/message?mode=talk&to=${entry.uid}`;
      link.innerHTML = '<div class="talk-item"><div class="flow-pm-avatar"><img class="avatar" alt=""><span></span></div><div class="middle"><div class="name"></div><div class="content"></div></div><div class="right"></div></div>';
      local.set(entry.uid,link);
    }
    const person = original && rowPerson(original,entry.uid) || entry;
    const label = link.querySelector('.name');
    if (label.firstChild?.nodeType !== 3) label.prepend(doc.createTextNode(person.name));
    else if (label.firstChild.data !== person.name) label.firstChild.data = person.name;
    const setText = (selector,value) => {const el=link.querySelector(selector); if (el.textContent !== value) el.textContent=value;};
    setText('.content',original?.querySelector('.content')?.textContent || entry.excerpt || '已保存历史会话，点击查看记录');
    setText('.right',original?.querySelector('.right')?.textContent || (entry.lastMessage ? dates.format(entry.lastMessage) : ''));
    const img = link.querySelector('img'); const src = original?.querySelector('img.avatar')?.src || person.avatar;
    if (src && img.getAttribute('src') !== src) img.src=src;
    if (!src && img.hasAttribute('src')) img.removeAttribute('src');
    img.hidden=!src; const initial=link.querySelector('.flow-pm-avatar>span'); initial.hidden=!!src;
    if (initial.textContent !== person.name[0]) initial.textContent=person.name[0];
    const dot = link.querySelector('.unviewed'), unread=!!original?.querySelector('.unviewed');
    if (unread && !dot) {const mark=doc.createElement('i');mark.className='unviewed';img.parentNode.append(mark);} else if (!unread && dot) dot.remove();
    return link;
  }
  function render() {
    const panel = doc.querySelector('#nsk-frame .nsk-notification:not(.flow-message-dialog-background *)');
    const list = panel?.querySelector('.talk-list');
    if (boundList !== list) {clearList(); boundList=list;}
    if (!owner || revision < 0 || !list || list.querySelector('.flow-notification-loading') || /^(Loading|加载中)[.…。]*$/i.test(list.textContent.trim())) return;
    originals=new Map();
    for (const a of list.querySelectorAll(':scope>a:not(.flow-pm-contact)')) {
      const uid=messagePeerId(a.href,doc.location.href); if (uid) originals.set(uid,a);
    }
    const savedRows=archive.entries();
    const nativeIds=[...originals.keys()].join(',');
    if(!catalog || catalog.saved!==savedRows || catalog.contacts!==entries || catalog.nativeIds!==nativeIds){
      catalog=buildCatalog(savedRows,nativeIds);
    }
    if(!view)view=messageHistoryWindow(list,{paint,linkFor,capture,alive:()=>list===boundList && live(owner)});
    for (const [a,b] of controls) if (!list.contains(a)) {b.remove();controls.delete(a);}
    list.classList.add('flow-pm-list');
    for (const [uid,a] of originals) {
      const hidden=catalog.pinnedIds.has(uid);
      a.classList.toggle('flow-pm-hidden',hidden);setPin(a,false,hidden);
    }
    let cursor=list.firstElementChild;
    for (const p of catalog.pinned) {
      const a=localLink(p,originals.get(p.uid)); if (a!==cursor) list.insertBefore(a,cursor);
      setPin(a,true); cursor=controls.get(a).nextElementSibling;
    }
    filterList();
  }
  function buildCatalog(saved,nativeIds) {
    const localRows = new Map(saved.map(row=>[row.uid,row]));
    for (const p of entries) {
      const saved=localRows.get(p.uid);
      const newer=saved && saved.lastMessage >= (p.lastMessage||0);
      localRows.set(p.uid,saved?{...p,lastMessage:Math.max(p.lastMessage||0,saved.lastMessage||0),
        excerpt:(newer&&saved.excerpt)||p.excerpt||saved.excerpt}:p);
    }
    const rows = [...localRows.values()];
    const pinned = rows.filter(p=>p.pin).sort((a,b)=>b.pin-a.pin);
    const history = rows.filter(p=>!p.pin && !originals.has(p.uid)).sort((a,b)=>
      (b.lastMessage||0)-(a.lastMessage||0)||a.uid.length-b.uid.length||a.uid.localeCompare(b.uid));
    return {saved,contacts:entries,nativeIds,pinned,history,pinnedIds:new Set(pinned.map(p=>p.uid))};
  }
  function filterList(event) {
    const list=boundList;
    if(!list || !owner || !view || !catalog || revision<0 || archive.isComposing() || event?.isComposing)return;
    const query=tools.input.value.trim();
    if(event?.type==='input' && filter?.value===tools.input.value)return;
    const changed=query!==(filter?.query||'');
    if(changed && query && !filter?.query)searchAnchor=view.position();
    const terms=[...new Set(query.toLowerCase().split(/\s+/u).filter(Boolean))];
    const matchedTerms={}, leading=[];
    let messages=0;
    function matches(uid,name) {
      if(!query)return true;
      const tags=tagsFor(uid,owner),note=notes.get(uid)||'';
      const included=terms.filter(w=>contactMatches(w,uid,name,tags,note));
      if(included.length)matchedTerms[uid]=included;
      const hit=archive.hit(uid);
      if(hit)messages+=hit.count;
      return !!hit || terms.length===included.length || contactMatches(query,uid,name,tags,note) || archive.matches(uid);
    }
    for(const p of catalog.pinned)if(matches(p.uid,contactName(local.get(p.uid))))leading.push(p.uid);
    for(const [uid,a] of originals)if(!catalog.pinnedIds.has(uid)&&matches(uid,contactName(a)))leading.push(uid);
    const history=query?catalog.history.filter(p=>matches(p.uid,p.name)):catalog.history;
    const last=history.at(-1)?.uid||leading.at(-1);
    const visible=new Set(leading);
    const rebuild=changed || filter?.catalog!==catalog || filter?.history.length!==history.length ||
      (query && history.some((entry,i)=>entry!==filter.history[i]));
    filter={query,terms,matchedTerms,last,catalog,history,value:tools.input.value};
    for(const [uid,a] of originals)decorate(a,uid,visible.has(uid));
    for(const p of catalog.pinned)decorate(local.get(p.uid),p.uid,visible.has(p.uid));
    tools.listState(list,leading.length+history.length,messages,archive.isPending?.(query));
    view.update(leading,history,rebuild,!changed);
    if(changed){
      if(query && searchAnchor && !doc.documentElement.classList.contains('flow-message-dialog-open')){
        win.scrollBy({top:tools.input.getBoundingClientRect().top-100,behavior:'instant'});
      }
      if(!query && searchAnchor){view.show(searchAnchor.uid,searchAnchor.top);searchAnchor=null;}
    }
  }
  function paint(rows,below,force) {
    const wanted=new Set(rows.map(row=>row.uid));
    for(const [uid,a] of local){
      if(wanted.has(uid)||catalog.pinnedIds.has(uid))continue;
      controls.get(a)?.remove();controls.delete(a);a.remove();local.delete(uid);
    }
    let after=below;
    for(let i=rows.length-1;i>=0;i--){
      const p=rows[i], current=local.get(p.uid);
      const a=current && !force?current:localLink(p,null), b=controls.get(a);
      if(a.parentElement!==boundList || !b || b.nextElementSibling!==after)boundList.insertBefore(a,after);
      if(force || !current || !b){
        setPin(a,false);
        decorate(a,p.uid,true);
      }
      after=a;
    }
    archive.highlightList?.(boundList,filter.query,filter.matchedTerms);
  }
  function decorate(a,uid,visible) {
    const {query,terms,last}=filter, note=notes.get(uid)||'';
    a.classList.toggle('flow-pm-filtered',!visible);
    a.classList.toggle('flow-pm-last',visible && uid===last);
    const recovered=archive.isRecovered(uid);
    a.classList.toggle('flow-pm-recovered',recovered);
    adorn(a,'flow-pma-recovered-tag',recovered?'找回':'');
    const pin=controls.get(a);
    if(pin)pin.classList.toggle('flow-pm-filtered',!visible);
    adorn(a.querySelector('.talk-item'),'flow-pm-row-note',note && '备注：'+note);
    adorn(a.querySelector('.middle'),'flow-pm-uid',terms.includes(uid) ? 'UID '+uid : '');
    const hit=query&&archive.hit(uid);
    a.classList.toggle('flow-pma-has-hit',!!hit);
    const date=hit&&new Date(hit.created_at);
    const time=date&&Number.isFinite(date.getTime())?dates.format(date).replace(/:\d{2}$/,''):'';
    adorn(a.querySelector('.talk-item'),'flow-pma-hit-time',time);
    const parent=a.querySelector('.middle');
    if(parent){
      let snippet=parent.querySelector('.flow-pma-hit-preview');
      if(!hit)snippet?.remove();
      else{
        const source=hit.content,lower=source.toLowerCase();
        const at=Math.min(...terms.map(w=>lower.indexOf(w)).filter(n=>n>=0),source.length);
        const before=Array.from(source.slice(0,at)),start=before.length>14?'…'+before.slice(-8).join(''):before.join('');
        const end=Array.from(source.slice(at,at+300)),length=42+Math.max(0,...terms.map(w=>w.length));
        const excerpt=start+end.slice(0,length).join('')+(end.length>length||source.length>at+300?'…':'');
        if(!snippet){snippet=doc.createElement('span');snippet.dataset.flowOwned='';snippet.className='flow-pma-hit-preview';parent.append(snippet);}
        adorn(snippet,'flow-pma-excerpt',excerpt);
        adorn(snippet,'flow-pma-hit-badge',hit.count>1?hit.count+' 条匹配':'');
      }
    }
  }
  function adorn(parent,cls,text) {
    if(!parent)return;
    let el=parent.querySelector(':scope>.'+cls);
    if(!text){el?.remove();return;}
    if(!el){el=doc.createElement('span');el.dataset.flowOwned='';el.className=cls;parent.append(el);}
    if(el.textContent!==text)el.textContent=text;
  }
  function sync(on) {
    if (!on || !/^\/notification\/?$/.test(doc.location.pathname)) {if(owner || doc.querySelector('.flow-pm-heading'))reset();return;}
    const account=accountOf(doc);
    if (!tagUserId(account)) {if(owner || (account==='guest' && doc.querySelector('.flow-pm-heading')))reset();if(account!=='guest')syncEditor();return;}
    if (owner!==account) {if(owner)reset();owner=account;void reload();}
    const uid=messagePeerId(doc.location.href,doc.location.href);
    if(routeUid!==uid){
      for(const job of lookups.values())job.abort();lookups.clear();
      routeUid=uid;verifiedOutgoing=null;seen='';
    }
    render(); const record=syncEditor();
    if (!uid || uid==='5230') {seen='';verifiedOutgoing=null;return;}
    if (!record) return;
    const key=JSON.stringify(record);
    if (seen===key) return; seen=key;
    if (record.verified) void save('remember',record.person);
    else if(verifiedOutgoing?.uid!==uid)void verifyOutgoing(uid,owner);
  }
  return {sync, reset, reload, windowShift:records=>messageWindowShift(boundList,records),
    refreshArchive(){render();syncEditor();},refreshSearch(){if(owner && tools.input.value && live(owner))filterList();}, storageKey:()=>owner && `flowMessageContactsV1:${win.location.origin}|${owner}`};
}
