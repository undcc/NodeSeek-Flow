import {flowIcon} from './appearance-dom.mjs';
import {levelUserId} from './appearance-user-levels.mjs';

export function contactMatches(query, uid, name, tags, note) {
  const term = query.trim().toLowerCase();
  return !term || uid === term || [name, ...tags].some(value => value.toLowerCase().includes(term))
    || (note || '').toLowerCase().replace(/\s+/g, '').includes(term.replace(/\s+/g, ''));
}

export function messageContactTools(doc, {refresh, writeNote, focusResults}) {
  const make = (tag, cls, text) => {
    const el = doc.createElement(tag);
    el.className = cls; el.dataset.flowOwned = '';
    if (text) el.textContent = text;
    return el;
  };
  function button(cls, text, fn) {
    const el = make('button', cls, text);
    el.type = 'button'; el.addEventListener('click', fn); return el;
  }
  const search = make('div','flow-pm-search');
  search.setAttribute('role','search');
  const field = make('div','flow-pm-search-field'), input = make('input','flow-pm-query');
  input.type = 'search'; input.placeholder = '搜索用户名、UID、标签或备注';
  input.setAttribute('aria-label', input.placeholder); input.autocomplete = 'off';
  const clear = button('flow-pm-clear','',resetQuery);
  clear.setAttribute('aria-label','清除搜索'); clear.append(flowIcon(doc,'close'));
  const count = make('span','flow-pm-count'); count.setAttribute('role','status');
  field.append(flowIcon(doc,'search'),input,clear); search.append(field,count);
  const empty = make('div','flow-pm-empty');
  empty.append(make('p','','没有找到匹配的会话或消息'),make('p','flow-pma-muted','可搜索已保存的私信正文、用户名、UID、标签或备注。'),button('','查看全部会话',resetQuery));
  input.addEventListener('input',refresh);
  input.addEventListener('keydown',e=>{if(e.key==='Escape' && !e.isComposing && input.value){e.preventDefault();resetQuery();}});
  function resetQuery(){input.value='';input.dispatchEvent(new doc.defaultView.Event('input',{bubbles:true}));if(!focusResults?.())input.focus({preventScroll:true});}
  function listState(list, matches, messages=0, pending=false) {
    if (list.previousElementSibling !== search) list.before(search);
    if (list.nextElementSibling !== empty) list.after(empty);
    const query = input.value.trim();
    clear.hidden = !input.value;
    const text = pending&&!matches?'搜索中…':matches+' 个会话'+(messages?' · '+messages+' 条消息':'');
    if (count.textContent !== text) count.textContent = text;
    if(count.getAttribute('aria-busy')!==String(pending))count.setAttribute('aria-busy',String(pending));
    empty.hidden = pending || !query || matches !== 0;
  }
  function clearList(){search.remove();empty.remove();}

  const strip = make('div','flow-pm-note-strip');
  const trigger = button('flow-pm-note-trigger','',()=>edit(form.hidden)), caption = make('span','');
  trigger.append(flowIcon(doc,'pen'),caption);
  const form = make('form','flow-pm-note-form'), value = make('input','');
  form.setAttribute('popover','manual');form.setAttribute('role','dialog');form.setAttribute('aria-label','私信备注');
  value.id = 'flow-pm-note-value'; value.maxLength = 80;
  value.placeholder = '请输入'; value.setAttribute('aria-label','私信备注'); value.autocomplete = 'off';
  const save = make('button','flow-pm-note-save','保存'); save.type='submit';
  form.append(value,save); form.hidden=true; strip.append(trigger,form);
  const face = make('a','flow-pm-peer-avatar'), initial = make('span',''), photo = make('img','avatar');
  photo.alt='';face.append(photo,initial);
  let target=null, presentedUid=null, current='', original='', generation=0, header=null, title=null, listening=false;
  const contexts = new Set(), win=doc.defaultView;
  function placeEditor() {
    if(form.hidden || !header?.isConnected)return;
    const anchor=trigger.getBoundingClientRect(), box=form.getBoundingClientRect(), input=value.getBoundingClientRect();
    const bounds=(header.closest('.flow-message-dialog') || header).getBoundingClientRect();
    const left=anchor.left+anchor.width/2-(input.left-box.left+input.width/2);
    form.style.left=Math.max(bounds.left+12,Math.min(left,bounds.right-box.width-12))+'px';
    form.style.top=Math.min(anchor.bottom+6,(win.visualViewport?.height||win.innerHeight)+(win.visualViewport?.offsetTop||0)-box.height-12)+'px';
  }
  function outside(e){if(!form.hidden && !form.contains(e.target) && !trigger.contains(e.target))edit(false,false);}
  function listen(on){
    if(listening===on)return;listening=on;
    const action=on?'addEventListener':'removeEventListener';
    doc[action]('pointerdown',outside);doc[action]('focusin',outside);
    win[action]('resize',placeEditor);win.visualViewport?.[action]('resize',placeEditor);
  }
  function edit(open, focus=true) {
    if (!target) return;
    generation++;save.disabled=false;
    if(open)original=current;
    value.value = open ? current : '';
    value.setCustomValidity('');
    if(!open && !form.hidden)form.hidePopover?.();
    form.hidden = !open; trigger.setAttribute('aria-expanded',String(open));
    if(open){form.showPopover?.();placeEditor();}
    if(focus)(open ? value : trigger).focus({preventScroll:true});
  }
  form.addEventListener('keydown',e=>{
    if(e.key==='Escape' && !e.isComposing){e.preventDefault();e.stopPropagation();edit(false);}
    if(e.key==='Enter' && e.isComposing)e.preventDefault();
  });
  form.addEventListener('input',()=>value.setCustomValidity(''));
  form.addEventListener('submit',async e=>{
    e.preventDefault(); if(!target || save.disabled)return;
    const token=generation;
    save.disabled=true;
    try {
      const ok=await writeNote(target,value.value,original);
      if(generation!==token)return;
      if(ok)edit(false);
      else if(!form.hidden){value.setCustomValidity('未能保存，可能已在其他标签页修改。请收起后重新编辑。');value.reportValidity();}
    } finally { if(generation===token)save.disabled=false; }
  });
  function clearEditor(){
    listen(false);
    if(target)edit(false,false);
    generation++; target=presentedUid=null;current='';value.value='';caption.textContent='';
    save.disabled=false;form.hidden=true;strip.remove();face.remove();
    header?.classList.remove('flow-pm-heading');title?.classList.remove('flow-pm-peer-title');
    for(const span of contexts)span.replaceWith(...span.childNodes);
    contexts.clear();header=title=null;
  }
  function editor(head, person, note='', {ready=true, verified=true}={}) {
    const name=head?.querySelector(':scope>.app-title');
    if(!head || !name || !person){clearEditor();return;}
    if(presentedUid!==person.uid || header!==head){
      clearEditor();header=head;title=name;head.append(strip);title.prepend(face);
      presentedUid=person.uid;
      head.classList.add('flow-pm-heading');title.classList.add('flow-pm-peer-title');
      trigger.setAttribute('aria-expanded','false');listen(true);
    }
    // Keep native Vue text nodes and restore them when the appearance is disabled.
    for(const child of [...title.childNodes])if(child.nodeType===3 && child.textContent.trim()){
      const span=make('span','flow-pm-title-context');span.hidden=true;child.before(span);span.append(child);contexts.add(span);
    }
    // Unlock actions after identity and storage checks without moving the title.

    target=ready?person:null;current=note;trigger.disabled=!ready;
    const href=verified?'/space/'+person.uid:null;
    if(href){if(face.getAttribute('href')!==href)face.setAttribute('href',href);}else face.removeAttribute('href');
    const label=verified?person.name+' 的个人主页':person.name;if(face.getAttribute('aria-label')!==label)face.setAttribute('aria-label',label);
    const nativePhoto=[...head.parentElement.querySelectorAll('.message-wrapper .message-item>a[href]')].find(a=>levelUserId(a.href,doc.location.href)===person.uid)?.querySelector('img');
    // Reuse the already displayed peer image; do not widen persisted-avatar rules.
    const src=verified && (nativePhoto?.currentSrc || nativePhoto?.src || person.avatar);
    if(src){if(photo.getAttribute('src')!==src)photo.src=src;}else photo.removeAttribute('src');
    photo.hidden=!src;initial.hidden=!!src;
    if(initial.textContent!==person.name.slice(0,1))initial.textContent=person.name.slice(0,1);
    const text=note?'备注：'+note:'私信备注';
    if(caption.textContent!==text)caption.textContent=text;
    trigger.setAttribute('aria-label',note?'编辑私信备注：'+note:'添加私信备注');
    trigger.removeAttribute('title');trigger.dataset.flowTip=note?'编辑备注':'私信备注';trigger.dataset.flowTipMaxWidth='600';
  }
  function reset(){clearList();input.value='';clearEditor();}
  return {input, listState, clearList, editor, reset};
}
