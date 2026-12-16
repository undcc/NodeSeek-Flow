// Only the local history tail is windowed. Native links keep their original parent.
const returns = new WeakMap();

export function messageListReturn(link) {
  return returns.get(link.parentElement)?.(link);
}

export function messageWindowShift(list, records) {
  if (!list?.classList.contains('flow-pm-window') || !records.some(r => r.target === list)) return false;
  return records.every(r => {
    if (r.type !== 'childList') return false;
    if (r.target === list) {
      return [...r.addedNodes, ...r.removedNodes].every(node =>
        node.nodeType === 1 && node.matches('[data-flow-owned]:is(.flow-pm-contact,.flow-pm-pin,.flow-pm-spacer)'));
    }
    return r.target.closest?.('.flow-pm-contact[data-flow-owned]')?.parentElement === list;
  });
}

export function messageHistoryWindow(list, {paint, linkFor, alive, capture}) {
  const doc = list.ownerDocument, win = doc.defaultView;
  const spacer = () => {
    const node = doc.createElement('span');
    node.className = 'flow-pm-spacer';
    node.dataset.flowOwned = '';
    node.setAttribute('aria-hidden', 'true');
    return node;
  };
  const above = spacer(), below = spacer();
  let rows = [], prefix = [], heights = [], offsets = [0], width = 0, estimate = 64;
  let start = 0, end = 0, frame = 0, anchor = null, watching = false;
  let resizedContent = false;
  const observer = win.ResizeObserver && new win.ResizeObserver(() => {resizedContent = true; schedule();});
  const usable = () => list.isConnected && alive() && !doc.documentElement.classList.contains('flow-message-dialog-open');
  function watch(on) {
    if (watching === on) return;
    watching = on;
    const method = on ? 'addEventListener' : 'removeEventListener';
    win[method]('scroll', schedule, {passive:true});
    win[method]('resize', schedule);
    list[method]('keydown', keydown);
    list.classList.toggle('flow-pm-window', on);
    if (on) {
      observer?.observe(list);
    } else {
      observer?.disconnect();
      if (frame) win.cancelAnimationFrame(frame);
      frame = 0;
      above.remove();
      below.remove();
    }
  }
  function rebuild(from = 0) {
    for (let i = from; i < rows.length; i++) offsets[i+1] = offsets[i] + (heights[i] || estimate);
  }
  function indexAt(y) {
    let lo = 0, hi = rows.length;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      if (offsets[mid] <= y) lo = mid;
      else hi = mid;
    }
    return lo;
  }
  function space() {
    above.style.height = offsets[start] + 'px';
    below.style.height = (offsets[rows.length] - offsets[end]) + 'px';
  }
  function measure() {
    let dirty = rows.length;
    for (let i = start; i < end; i++) {
      const height = linkFor(rows[i].uid)?.getBoundingClientRect().height;
      if (height && height !== heights[i]) {
        heights[i] = height;
        dirty = Math.min(dirty, i);
      }
    }
    if (dirty < rows.length) {
      rebuild(dirty);
      space();
    }
  }
  function mount(first, force) {
    const count = Math.max(32, Math.ceil(win.innerHeight / 64) + 16);
    const next = Math.max(0, Math.min(first - 9, rows.length - count));
    const last = Math.min(rows.length, next + count);
    if (!force && next === start && last === end) return;
    start = next;
    end = last;
    space();
    paint(rows.slice(start, end), below, force);
    const firstLink = linkFor(rows[start].uid);
    if (above.nextElementSibling !== firstLink) firstLink.before(above);
  }
  function move(delta) {
    if (Math.abs(delta) > 0.5) win.scrollBy({top:delta, behavior:'instant'});
  }
  function position() {
    if (!watching || !usable()) return null;
    const y = -above.getBoundingClientRect().top;
    if (y <= 0) return null;
    const i = indexAt(y + 0.75);
    return {uid:rows[i].uid, top:offsets[i]-y, height:heights[i] || estimate};
  }
  function show(uid, top, pin = false) {
    if (!usable()) return;
    if (watching) {
      const i = rows.findIndex(row => row.uid === uid);
      if (i >= 0 && (i < start || i >= end)) mount(i, false);
      measure();
    }
    const link = linkFor(uid);
    if (!link?.isConnected || link.matches('.flow-pm-filtered,.flow-pm-hidden')) return;
    const target = pin ? link.nextElementSibling : link;
    const rect = link.getBoundingClientRect();
    if (top !== undefined) move(rect.top - top);
    else if (rect.top < -0.5) move(rect.top);
    else if (rect.bottom > win.innerHeight) move(rect.bottom - win.innerHeight);
    anchor = position();
    return target;
  }
  function draw(force = false, restore = null) {
    if (!watching || !usable()) return;
    const resized = width !== list.clientWidth;
    if (resized) resetSizes();
    const y = -above.getBoundingClientRect().top, first = indexAt(y + 0.75);
    const last = indexAt(y + win.innerHeight);
    const prior = restore || (resized ? anchor : null);
    const retained = prior ? rows.findIndex(row => row.uid === prior.uid) : -1;
    const edge = y + win.innerHeight >= offsets[rows.length] - 1 ? rows.length : first;
    const delta = offsets[edge] - y;
    const shift = force || resized || (first < start + 4 && start > 0) || (last >= end - 4 && end < rows.length);
    if (shift || resizedContent) {
      resizedContent = false;
      if (shift) mount(retained >= 0 ? retained : first, force);
      measure();
      if (retained >= 0) {
        const height = heights[retained] || estimate;
        show(prior.uid, prior.top * height / prior.height);
      }
      // A shorter tail can already have clamped the document scroll position.
      else if (y > 0) move(offsets[edge] + above.getBoundingClientRect().top - delta);
    }
    anchor = position();
  }
  function schedule() {
    if (!frame && watching && usable()) frame = win.requestAnimationFrame(() => {
      frame = 0;
      draw();
    });
  }
  function resetSizes() {
    width = list.clientWidth;
    estimate = win.innerWidth <= 700 ? 96 : 64;
    heights = [];
    offsets = [0];
    rebuild();
  }
  function update(leading, history, changed, preserve) {
    const prior = changed && preserve ? position() : null;
    prefix = leading;
    rows = history;
    watch(rows.length > 48 && !!win.requestAnimationFrame);
    if (!watching) {
      anchor = null;
      start = end = 0;
      paint(rows, null, true);
      return;
    }
    if (below !== list.lastElementChild) list.append(below);
    if (!above.parentNode) below.before(above);
    if (changed || !end) {
      start = end = 0;
      anchor = null;
      resetSizes();
    }
    if (usable()) draw(true, prior);
    else mount(start + 9, true);
  }
  function keydown(e) {
    if (e.altKey || e.metaKey || e.ctrlKey || e.defaultPrevented) return;
    const pin = e.target.matches('.flow-pm-pin');
    const link = pin ? e.target.previousElementSibling : e.target;
    if (link?.parentElement !== list || !link.matches('a[href]')) return;
    const uid = new URLSearchParams(link.hash.split('?')[1]).get('to');
    const p = prefix.indexOf(uid), i = p < 0 ? prefix.length + rows.findIndex(r => r.uid === uid) : p;
    if (p < 0 && i < prefix.length) return;
    const total = prefix.length + rows.length;
    let target = {Home:0, End:total-1, ArrowUp:i-1, ArrowDown:i+1}[e.key];
    if (e.key === 'Tab') {
      if (e.shiftKey === pin) return;
      target = i + (e.shiftKey ? -1 : 1);
    }
    if (!Number.isInteger(target) || target < 0 || target >= total) return;
    const next = target < prefix.length ? prefix[target] : rows[target-prefix.length].uid;
    const button = e.key === 'Tab' ? e.shiftKey : pin;
    const node = show(next, undefined, button);
    if (node) {
      e.preventDefault();
      node.focus({preventScroll:true});
    }
  }
  function focusVisible() {
    if (!watching) return false;
    for (let i = start; i < end; i++) {
      const link = linkFor(rows[i].uid), rect = link.getBoundingClientRect();
      if (rect.top >= -1 && rect.bottom <= win.innerHeight + 1) {
        link.focus({preventScroll:true});
        return true;
      }
    }
    return false;
  }
  returns.set(list, capture);
  return {update, show, position, focusVisible, dispose() {
    returns.delete(list);
    watch(false);
  }};
}
