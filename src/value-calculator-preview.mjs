import {createCard} from './value-calculator-card.mjs';

export function createPreview(dialog, onChange) {
  const $ = selector => dialog.querySelector(selector);
  const checkbox = $('#vc-animated');
  const canvas = $('#vc-result-image');
  const ctx = canvas.getContext('2d', {willReadFrequently:true});
  const status = $('#vc-status');
  const save = $('#vc-save-image');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let current, frame;

  function discard() {
    cancelAnimationFrame(frame);
    current?.controller.abort();
    if (current?.url) URL.revokeObjectURL(current.url);
    current = null;
    save.disabled = true;
    onChange();
  }

  function play() {
    cancelAnimationFrame(frame);
    const card = current?.card;
    if (!card) return;
    if (!current.animated) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(card.staticFrame(), 0, 0);
      return;
    }
    card.draw(ctx, 0);
    if (reducedMotion.matches) return;
    const start = performance.now();
    function tick(now) {
      if (!dialog.open) return;
      card.draw(ctx, Math.max(0, now - start) % card.duration / card.duration);
      frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
  }
  reducedMotion.addEventListener('change', play);

  async function render(values, result, notes, style, alt) {
    if (!dialog.open) return;
    const animated = checkbox.checked;
    const key = JSON.stringify([values, result, notes, style, animated]);
    if (key === current?.key) return;
    discard();
    const item = {key, animated, controller: new AbortController()};
    current = item;
    status.hidden = true;
    save.querySelector('span').textContent = animated ? '保存 GIF' : '保存 PNG';
    try {
      const card = await createCard(values, result, notes, style);
      if (item !== current) return;
      item.card = card;
      if (canvas.width !== card.width) canvas.width = card.width;
      if (canvas.height !== card.height) canvas.height = card.height;
      canvas.dataset.style = style;
      canvas.setAttribute('aria-label', alt);
      play();
      canvas.hidden = false;
      $('#vc-image-empty').hidden = true;
      save.disabled = false;
      onChange();
    } catch {
      if (item !== current) return;
      discard();
      canvas.hidden = true;
      $('#vc-image-empty').hidden = false;
      status.hidden = false;
      status.textContent = '预览失败，请修改输入后重试';
    }
  }

  // Save and insertion share one encoded file until the card changes.
  async function exportImage() {
    const item = current;
    if (!item?.card || !dialog.open) return;
    save.disabled = true;
    status.hidden = true;
    try {
      item.pending ??= item.card.encode(item.animated, item.controller.signal);
      const blob = await item.pending;
      if (item !== current) return;
      if (!dialog.open) return;
      item.blob = blob;
      item.url ??= URL.createObjectURL(blob);
      return item.url;
    } catch {
      if (item !== current) return;
      item.pending = null;
      status.hidden = false;
      status.textContent = item.animated ? 'GIF 导出失败，请重试或取消勾选动效' : '图片导出失败，请重试';
    } finally {
      if (item === current) save.disabled = false;
    }
  }

  return {
    render, exportImage,
    get ready() { return !!current?.card; },
    get blob() { return current?.blob; },
    get url() { return current?.url; },
    destroy() {
      reducedMotion.removeEventListener('change', play);
      discard();
    },
    resetFormat() {
      discard();
      checkbox.checked = true;
    }
  };
}
