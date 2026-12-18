import { day } from './value-calculator-core.mjs';

export const TAU = Math.PI * 2;

export const SANS = '-apple-system,BlinkMacSystemFont,"PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif';
export const MONO = 'ui-monospace,"SF Mono",Menlo,Monaco,Consolas,"PingFang SC",monospace';
export const SERIF = '"Songti SC","STSong","Noto Serif SC",Georgia,"Times New Roman",serif';

export const METHOD_NAMES = {
  original: '原邮',
  email: '改邮',
  push: 'PUSH',
  exchange: '交易所',
  root: 'ROOT',
  other: '其他',
};

export const clamp = (v, min = 0, max = 1) => Math.max(min, Math.min(max, v));

export function fmtNum(v) {
  if (v == null || v === '' || !Number.isFinite(Number(v))) return '—';
  return Number(v).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export const fmtCny = v => (v == null || !Number.isFinite(Number(v)) ? '—' : `¥ ${fmtNum(v)}`);
export const fmtDate = v => (Number.isFinite(day(v)) ? v : '—');
export const methodText = v => METHOD_NAMES[v.method] || '—';

export function premiumTint(premium, pos, neg, neutral) {
  if (premium > 0) return pos;
  if (premium < 0) return neg;
  return neutral;
}

export function buildCardModel(v, r, rateNotes) {
  const fees = r.fees || [];
  const hasFees = fees.length > 0;
  const mediator = v.mediatorEnabled === true || v.mediatorEnabled === 'on';
  const progress = r.days > 0 && r.left != null ? clamp(r.left / r.days) : 0;
  const pct = r.days > 0 && r.left != null ? `${(progress * 100).toFixed(1)}%` : '—';
  const meta = [
    ['续费金额', `${fmtNum(v.price)} ${v.currency || 'USD'} / ${r.days ?? '—'} 天`],
    ['交付方式', methodText(v)],
    ['交易日期', fmtDate(v.trade)],
    ['到期日期', fmtDate(v.expiry)],
  ];
  return { v, r, fees, hasFees, mediator, progress, pct, meta, rateNotes };
}

export function createHelpers(c, width) {
  const fitText = (value, x, y, {
    size = 26,
    color = '#1e293b',
    weight = 400,
    max = width - 112,
    align = 'left',
    family = SANS,
    minSize = 13,
    baseline = 'alphabetic',
  } = {}) => {
    c.save();
    c.textAlign = align;
    c.textBaseline = baseline;
    c.fillStyle = color;
    let chosen = size;
    c.font = `${weight} ${chosen}px ${family}`;
    const str = String(value);
    while (c.measureText(str).width > max && chosen > minSize) {
      chosen -= 1;
      c.font = `${weight} ${chosen}px ${family}`;
    }
    c.fillText(str, x, y, max);
    const measured = c.measureText(str).width;
    c.restore();
    return measured;
  };

  const rect = (x, y, w, h, fill, radius = 0, stroke = null, lineWidth = 1) => {
    c.save();
    c.beginPath();
    if (radius > 0) c.roundRect(x, y, w, h, radius);
    else c.rect(x, y, w, h);
    if (fill) {
      c.fillStyle = fill;
      c.fill();
    }
    if (stroke) {
      c.strokeStyle = stroke;
      c.lineWidth = lineWidth;
      c.stroke();
    }
    c.restore();
  };

  const line = (x1, y1, x2, y2, color, widthPx = 1, dash = []) => {
    c.save();
    c.strokeStyle = color;
    c.lineWidth = widthPx;
    c.setLineDash(dash);
    c.beginPath();
    c.moveTo(x1, y1);
    c.lineTo(x2, y2);
    c.stroke();
    c.restore();
  };

  const pill = (text, x, y, {
    size = 18,
    weight = 500,
    color = '#334155',
    fill = '#eef2f7',
    stroke = null,
    padX = 14,
    h = 32,
    radius = 999,
    align = 'left',
    family = SANS,
  } = {}) => {
    c.save();
    c.font = `${weight} ${size}px ${family}`;
    const tw = c.measureText(String(text)).width;
    const w = Math.ceil(tw + padX * 2);
    const left = align === 'right' ? x - w : align === 'center' ? x - w / 2 : x;
    const top = y - h / 2;
    rect(left, top, w, h, fill, radius, stroke, 1);
    c.fillStyle = color;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(String(text), left + w / 2, y + 0.5);
    c.restore();
    return { left, width: w };
  };

  const signature = (brand, right, baseline, color = '#64748b', family = SANS) => {
    c.save();
    c.font = `400 19px ${family}`;
    c.fillStyle = color;
    c.textAlign = 'left';
    c.textBaseline = 'alphabetic';
    const prefix = '由';
    const caption = 'NodeSeek Flow 插件生成';
    const pw = c.measureText(prefix).width;
    const cw = c.measureText(caption).width;
    const left = right - pw - 36 - cw;
    c.fillText(prefix, left, baseline);
    if (brand) c.drawImage(brand, left + pw + 6, baseline - 20, 24, 24);
    c.fillText(caption, left + pw + 36, baseline);
    c.restore();
  };

  const shape = (coords, fill, stroke = null, lineWidth = 2) => {
    c.beginPath();
    c.moveTo(coords[0], coords[1]);
    for (let i = 2; i < coords.length; i += 2) c.lineTo(coords[i], coords[i + 1]);
    if (fill) c.closePath();
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = lineWidth; c.stroke(); }
  };

  const oval = (x, y, rx, ry, fill, stroke = null, lineWidth = 2) => {
    c.beginPath();
    c.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), 0, 0, TAU);
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = lineWidth; c.stroke(); }
  };

  const star = (x, y, r, color, phase) => {
    const s = r * (0.25 + 0.75 * (0.5 + 0.5 * Math.cos(phase)) ** 2);
    c.save();
    c.translate(x, y);
    c.scale(s, s);
    c.beginPath();
    c.moveTo(0, -1.2);
    c.quadraticCurveTo(0.14, -0.14, 1, 0);
    c.quadraticCurveTo(0.14, 0.14, 0, 1.2);
    c.quadraticCurveTo(-0.14, 0.14, -1, 0);
    c.quadraticCurveTo(-0.14, -0.14, 0, -1.2);
    c.closePath();
    c.fillStyle = color;
    c.fill();
    c.restore();
  };

  return { c, fitText, rect, line, pill, signature, shape, oval, star };
}

export function drawEquation(ctx, d, {
  left,
  right,
  labelY,
  valY,
  subY,
  ink,
  muted,
  pos,
  neg,
  finalColor = ink,
  termSize = 44,
  finalSize = 68,
  family = SANS,
  numFamily = SANS,
  mediatorPill = null,
}) {
  const { r, hasFees } = d;
  const pColor = premiumTint(r.premium, pos, neg, muted);
  const sign = r.premium < 0 ? '−' : '+';
  const span = right - left;
  const showAbsPrem = r.premium == null ? '—' : fmtCny(Math.abs(r.premium));

  if (!hasFees) {
    const valW = Math.floor(span * 0.27);
    const op1X = left + Math.floor(span * 0.305);
    const premX = left + Math.floor(span * 0.35);
    const premW = Math.floor(span * 0.25);
    const eqX = left + Math.floor(span * 0.635);
    const finalW = Math.floor(span * 0.33);

    ctx.fitText('剩余价值', left, labelY, { size: 22, color: muted, family, max: valW });
    ctx.fitText(fmtCny(r.value), left, valY, { size: termSize, color: ink, weight: 600, family: numFamily, max: valW });
    ctx.fitText(sign, op1X, valY - 4, { size: 32, color: pColor, weight: 500, align: 'center', family: numFamily, max: 36 });
    ctx.fitText(r.premium < 0 ? '折价' : '溢价', premX, labelY, { size: 22, color: pColor, family, max: premW });
    ctx.fitText(showAbsPrem, premX, valY, { size: termSize, color: pColor, weight: 600, family: numFamily, max: premW });
    ctx.fitText('=', eqX, valY - 4, { size: 32, color: muted, weight: 500, align: 'center', family: numFamily, max: 36 });
    ctx.fitText('最终交易金额', right, labelY, { size: 22, color: muted, align: 'right', family, max: finalW });
    ctx.fitText(fmtCny(r.finalPrice), right, valY, { size: finalSize, color: finalColor, weight: 700, align: 'right', family: numFamily, max: finalW });
  } else {
    const valW = Math.floor(span * 0.21);
    const op1X = left + Math.floor(span * 0.23);
    const premX = left + Math.floor(span * 0.26);
    const premW = Math.floor(span * 0.19);
    const op2X = left + Math.floor(span * 0.475);
    const feeX = left + Math.floor(span * 0.505);
    const feeW = Math.floor(span * 0.175);
    const eqX = left + Math.floor(span * 0.705);
    const finalW = Math.floor(span * 0.265);

    ctx.fitText('剩余价值', left, labelY, { size: 20, color: muted, family, max: valW });
    ctx.fitText(fmtCny(r.value), left, valY, { size: termSize - 8, color: ink, weight: 600, family: numFamily, max: valW });
    ctx.fitText(sign, op1X, valY - 4, { size: 28, color: pColor, weight: 500, align: 'center', family: numFamily, max: 32 });
    ctx.fitText(r.premium < 0 ? '折价' : '溢价', premX, labelY, { size: 20, color: pColor, family, max: premW });
    ctx.fitText(showAbsPrem, premX, valY, { size: termSize - 8, color: pColor, weight: 600, family: numFamily, max: premW });
    ctx.fitText('+', op2X, valY - 4, { size: 28, color: muted, weight: 500, align: 'center', family: numFamily, max: 32 });
    ctx.fitText('其他费用', feeX, labelY, { size: 20, color: muted, family, max: feeW });
    ctx.fitText(fmtCny(r.feeTotal), feeX, valY, { size: termSize - 8, color: ink, weight: 600, family: numFamily, max: feeW });
    ctx.fitText('=', eqX, valY - 4, { size: 28, color: muted, weight: 500, align: 'center', family: numFamily, max: 32 });
    ctx.fitText('最终交易金额', right, labelY, { size: 20, color: muted, align: 'right', family, max: finalW });
    ctx.fitText(fmtCny(r.finalPrice), right, valY, { size: finalSize - 10, color: finalColor, weight: 700, align: 'right', family: numFamily, max: finalW });
  }

  const medLabel = d.mediator ? '含中介费' : '不含中介费';
  if (mediatorPill) {
    ctx.pill(medLabel, right, subY - 6, { ...mediatorPill, align: 'right' });
  } else {
    ctx.fitText(medLabel, right, subY, { size: 20, color: muted, align: 'right', family, max: 360 });
  }
}

export function drawCloud(c, x, y, s, fill) {
  c.save();
  c.translate(x, y);
  c.scale(s, s);
  c.beginPath();
  c.moveTo(-36, 0);
  c.bezierCurveTo(-48, -2, -44, -20, -29, -17);
  c.bezierCurveTo(-27, -39, 5, -42, 12, -23);
  c.bezierCurveTo(25, -30, 34, -19, 33, -12);
  c.bezierCurveTo(49, -13, 48, 0, 36, 0);
  c.closePath();
  c.fillStyle = fill;
  c.fill();
  c.restore();
}

export function traceBorderLight(c, pts, u, col, dir = 1, offset = 0, trailSteps = 24, stepPx = 11, lw = 3.2) {
  const segLens = [];
  let totalLen = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    segLens.push(len);
    totalLen += len;
  }
  const pointAt = dist => {
    let d0 = ((dist % totalLen) + totalLen) % totalLen;
    for (let i = 0; i < pts.length; i++) {
      if (d0 <= segLens[i]) {
        const f = d0 / segLens[i];
        const a = pts[i], b = pts[(i + 1) % pts.length];
        return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
      }
      d0 -= segLens[i];
    }
    return pts[0];
  };
  const head = ((u * dir + offset) % 1 + 1) % 1 * totalLen;
  c.save();
  c.lineCap = 'round';
  for (let k = 0; k < trailSteps; k++) {
    const p1 = pointAt(head - dir * k * stepPx);
    const p2 = pointAt(head - dir * (k + 1) * stepPx);
    c.strokeStyle = col;
    c.globalAlpha = (1 - k / trailSteps) * 0.9;
    c.lineWidth = Math.max(0.8, lw * (1 - k / (trailSteps * 1.4)));
    c.beginPath();
    c.moveTo(p1[0], p1[1]);
    c.lineTo(p2[0], p2[1]);
    c.stroke();
  }
  const hp = pointAt(head);
  c.globalAlpha = 1;
  c.fillStyle = '#ffffff';
  c.beginPath();
  c.arc(hp[0], hp[1], Math.max(2, lw * 0.9), 0, TAU);
  c.fill();
  c.restore();
}
