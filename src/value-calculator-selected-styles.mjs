import {
  TAU, SANS, MONO, SERIF,
  fmtNum, fmtCny, fmtDate, premiumTint,
  createHelpers, drawEquation, drawCloud, traceBorderLight, clamp,
} from './value-calculator-card-styles.mjs';

const { sin, cos } = Math;

export const defaultCard = {
  duration: 2400,
  frames: 29,
  measure(d) {
    const feeH = d.hasFees ? 28 + d.fees.length * 44 : 0;
    const rateH = Math.max(1, d.rateNotes.length) * 32;
    const detailTop = 430;
    const footer = detailTop + 190 + feeH + 20;
    return { width: 1400, height: footer + rateH + 54, detailTop, feeH, footer };
  },
  draw(c, d, brand, u) {
    const m = this.measure(d);
    const ctx = createHelpers(c, m.width);
    const { fitText, rect, signature, oval } = ctx;
    const ink = '#1e293b', muted = '#64748b', line = '#e2e8f0', blue = '#365f88';
    const rule = y => rect(56, y, 1288, 2, line);
    const t = u * TAU;

    rect(0, 0, 1400, m.height, '#ffffff');
    rect(0, 0, 1400, 8, ink);
    fitText('VPS 剩余价值', 56, 70, { size: 30, color: ink, weight: 600, max: 480 });

    rect(1182, 44, 162, 34, '#f4f7fa', 17, '#dbe4ee', 1.2);
    oval(1204, 61, 4.6, 4.6, '#10b981');
    fitText(`剩余 ${d.pct}`, 1218, 67, { size: 16, color: blue, weight: 600, family: MONO, max: 118 });
    rule(98);

    const dispVal = d.r.value;
    fitText('剩余价值 · CNY', 56, 148, { size: 25, color: muted, max: 480 });
    fitText(fmtCny(dispVal), 52, 228, { size: 78, color: ink, weight: 600, max: 820 });
    fitText(`${fmtNum(d.r.original)} ${d.v.currency}`, 58, 266, { size: 24, color: muted, max: 620 });

    fitText('剩余天数', 1344, 148, { size: 25, color: muted, align: 'right', max: 320 });
    fitText(`${d.r.left ?? '—'} 天`, 1344, 223, { size: 54, color: blue, weight: 600, align: 'right', max: 360 });
    fitText(`/ ${d.r.days ?? '—'} 天`, 1344, 266, { size: 24, color: muted, align: 'right', max: 360 });

    const fillFrac = d.progress;
    rect(56, 294, 1288, 10, '#edf1f5', 5);
    if (fillFrac > 0) {
      const fw = Math.max(10, 1288 * fillFrac);
      const pg = c.createLinearGradient(56, 0, 56 + fw, 0);
      pg.addColorStop(0, '#6985a3');
      pg.addColorStop(1, '#365f88');
      rect(56, 294, fw, 10, pg, 5);

      c.save();
      c.beginPath();
      c.roundRect(56, 294, fw, 10, 5);
      c.clip();
      const sx = 56 - 200 + (fw + 400) * u;
      const sg = c.createLinearGradient(sx, 294, sx + 200, 294);
      sg.addColorStop(0, 'rgba(255,255,255,0)');
      sg.addColorStop(0.5, 'rgba(255,255,255,0.68)');
      sg.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = sg;
      c.fillRect(sx, 294, 200, 10);
      c.restore();

      const ep = 0.5 + 0.5 * sin(t);
      c.save();
      c.globalAlpha = 0.28 * (1 - ep * 0.5);
      oval(56 + fw, 299, 8 + 5 * ep, 8 + 5 * ep, blue);
      c.restore();
      oval(56 + fw, 299, 5.5, 5.5, '#ffffff', blue, 2.4);
    }

    d.meta.forEach(([label, value], i) => {
      const x = 56 + i * 336;
      fitText(label, x, 348, { size: 24, color: muted, max: 290 });
      fitText(value, x, 386, { size: 26, color: ink, weight: 500, max: 296 });
    });
    rule(414);

    const quoteTop = m.detailTop + m.feeH;
    if (d.hasFees) {
      fitText('其他费用', 56, m.detailTop + 26, { size: 24, color: muted, max: 180 });
      d.fees.forEach((fee, i) => {
        const fy = m.detailTop + 26 + i * 44;
        fitText(fee.name || '其他费用', 260, fy, { size: 24, color: ink, max: 440 });
        fitText(`${fmtNum(fee.amount)} ${fee.currency} · 折合 ${fmtCny(fee.value)}`, 1344, fy, { size: 23, color: muted, align: 'right', max: 600 });
      });
      rule(quoteTop);
    }

    drawEquation(ctx, d, {
      left: 56, right: 1344,
      labelY: quoteTop + 34, valY: quoteTop + 114, subY: quoteTop + 154,
      ink, muted, pos: '#b23b49', neg: '#23745b',
      termSize: 50, finalSize: 78,
    });

    rule(m.footer);
    d.rateNotes.forEach((note, i) => fitText(note, 56, m.footer + 46 + i * 32, { size: 18, color: muted, max: 850 }));
    signature(brand, 1344, m.footer + 46 + (Math.max(1, d.rateNotes.length) - 1) * 32, muted);
    c.strokeStyle = '#cbd5e1';
    c.lineWidth = 2;
    c.strokeRect(1, 1, 1398, m.height - 2);
  },
};

export const obsidianCard = {
  measure(d) {
    const feeH = d.hasFees ? 48 + d.fees.length * 42 : 0;
    const rateH = Math.max(1, d.rateNotes.length) * 30;
    const quoteTop = 446 + feeH;
    const footerY = quoteTop + 194;
    return { width: 1400, height: footerY + rateH + 94, feeH, quoteTop, footerY };
  },
  draw(c, d, brand, u) {
    const m = this.measure(d);
    const ctx = createHelpers(c, m.width);
    const { fitText, rect, signature, star } = ctx;
    const t = u * TAU;

    const bg = c.createLinearGradient(0, 0, 1400, m.height);
    bg.addColorStop(0, '#17161a');
    bg.addColorStop(0.45, '#101012');
    bg.addColorStop(1, '#191714');
    rect(0, 0, 1400, m.height, bg);

    const sheen = c.createRadialGradient(340, 110, 10, 340, 110, 620);
    sheen.addColorStop(0, 'rgba(218,188,125,0.11)');
    sheen.addColorStop(1, 'rgba(218,188,125,0)');
    rect(0, 0, 1400, m.height, sheen);

    const goldBorder = c.createLinearGradient(0, 0, 1400, m.height);
    goldBorder.addColorStop(0, '#dfc084');
    goldBorder.addColorStop(0.5, '#6e5a37');
    goldBorder.addColorStop(1, '#dfc084');
    rect(14, 14, 1372, m.height - 28, null, 18, goldBorder, 2);
    rect(24, 24, 1352, m.height - 48, null, 13, 'rgba(218,188,125,0.22)', 1);

    const r0 = 18;
    const borderPts = [
      [14 + r0, 14], [1386 - r0, 14], [1386, 14 + r0], [1386, m.height - 14 - r0],
      [1386 - r0, m.height - 14], [14 + r0, m.height - 14], [14, m.height - 14 - r0], [14, 14 + r0],
    ];
    traceBorderLight(c, borderPts, u, '#f7dfa4', 1, 0, 26, 12, 2.8);
    traceBorderLight(c, borderPts, u, '#d7ad5c', 1, 0.5, 22, 12, 2.4);

    const ivory = '#f5f0e6', gold = '#e1c282', muted = '#b5a88f';

    c.save();
    c.fillStyle = gold;
    c.translate(76, 74);
    c.rotate(Math.PI / 4);
    c.fillRect(-7, -7, 14, 14);
    c.restore();
    star(76, 74, 13, '#fff3c4', 0);
    fitText('VPS 剩余价值', 102, 84, { size: 30, color: ivory, weight: 600, max: 480 });
    fitText(`交易日 · ${fmtDate(d.v.trade)}`, 1332, 82, { size: 17, color: '#9f8a62', family: MONO, align: 'right', max: 320 });

    const goldRule = c.createLinearGradient(68, 0, 1332, 0);
    goldRule.addColorStop(0, 'rgba(225,194,130,0.45)');
    goldRule.addColorStop(0.5, 'rgba(225,194,130,0.18)');
    goldRule.addColorStop(1, 'rgba(225,194,130,0.45)');
    rect(68, 114, 1264, 1, goldRule);

    fitText('剩余价值 · CNY', 68, 162, { size: 22, color: muted, max: 480 });
    fitText(fmtCny(d.r.value), 64, 246, { size: 84, color: ivory, weight: 600, max: 800 });
    fitText(`${fmtNum(d.r.original)} ${d.v.currency}`, 68, 286, { size: 22, color: muted, max: 520 });

    fitText('剩余天数', 1332, 162, { size: 22, color: muted, align: 'right', max: 320 });
    fitText(`${d.r.left ?? '—'} 天`, 1332, 236, { size: 58, color: gold, weight: 600, align: 'right', max: 360 });
    fitText(`/ ${d.r.days ?? '—'} 天  ·  ${d.pct}`, 1332, 278, { size: 22, color: muted, align: 'right', max: 360 });

    rect(68, 310, 1264, 7, '#26231e', 3.5);
    const fillFrac = d.progress;
    if (fillFrac > 0) {
      const fw = Math.max(8, 1264 * fillFrac);
      const pGrad = c.createLinearGradient(68, 0, 1332, 0);
      pGrad.addColorStop(0, '#9c7c44');
      pGrad.addColorStop(1, '#f0d79f');
      rect(68, 310, fw, 7, pGrad, 3.5);

      c.save();
      c.beginPath();
      c.roundRect(68, 310, fw, 7, 3.5);
      c.clip();
      const sx = 68 - 180 + (fw + 360) * ((u * 2) % 1);
      const sg = c.createLinearGradient(sx, 310, sx + 180, 310);
      sg.addColorStop(0, 'rgba(255,250,230,0)');
      sg.addColorStop(0.5, 'rgba(255,250,230,0.85)');
      sg.addColorStop(1, 'rgba(255,250,230,0)');
      c.fillStyle = sg;
      c.fillRect(sx, 310, 180, 7);
      c.restore();

      star(68 + fw, 313.5, 11, '#fff3c4', 2 * t + 1.1);
    }

    d.meta.forEach(([label, val], i) => {
      const x = 68 + i * 320;
      fitText(label, x, 362, { size: 20, color: muted, max: 290 });
      fitText(val, x, 400, { size: 25, color: ivory, weight: 500, max: 296 });
    });

    if (d.hasFees) {
      rect(68, 430, 1264, 1, 'rgba(225,194,130,0.20)');
      fitText('其他费用', 68, 468, { size: 20, color: muted, max: 160 });
      d.fees.forEach((fee, i) => {
        const y = 468 + i * 42;
        fitText(fee.name || '其他费用', 230, y, { size: 22, color: ivory, max: 440 });
        fitText(`${fmtNum(fee.amount)} ${fee.currency} · 折合 ${fmtCny(fee.value)}`, 1332, y, { size: 21, color: muted, align: 'right', max: 560 });
      });
    }

    rect(68, m.quoteTop, 1264, 170, '#18161a', 14, 'rgba(225,194,130,0.41)', 1.4);
    star(1322, m.quoteTop + 10, 7, '#f5d996', 2.5);
    drawEquation(ctx, d, {
      left: 104, right: 1296,
      labelY: m.quoteTop + 46, valY: m.quoteTop + 116, subY: m.quoteTop + 150,
      ink: ivory, muted, pos: '#e57373', neg: '#5bc49f', finalColor: '#edd093',
      termSize: 44, finalSize: 68,
      mediatorPill: { size: 17, color: gold, fill: 'rgba(225,194,130,0.10)', stroke: 'rgba(225,194,130,0.28)', h: 28, padX: 12 },
    });

    rect(68, m.footerY, 1264, 1, 'rgba(225,194,130,0.20)');
    d.rateNotes.forEach((n, i) => fitText(n, 68, m.footerY + 38 + i * 30, { size: 18, color: muted, max: 820 }));
    signature(brand, 1332, m.footerY + Math.max(1, d.rateNotes.length) * 30 + 50, muted);
  },
};

export const airmailCard = {
  duration: 3200,
  frames: 100,
  measure(d) {
    const feeH = d.hasFees ? 50 + d.fees.length * 42 : 0;
    const rateH = Math.max(1, d.rateNotes.length) * 30;
    const quoteTop = 486 + feeH;
    const footerY = quoteTop + 190;
    return { width: 1400, height: footerY + rateH + 124, feeH, quoteTop, footerY };
  },
  draw(c, d, brand, u) {
    const m = this.measure(d);
    const ctx = createHelpers(c, m.width);
    const { fitText, rect, line, signature, shape } = ctx;
    const t = u * TAU;

    rect(0, 0, 1400, m.height, '#e2dfd7');
    const sx = 28, sy = 28, sw = 1344, sh = m.height - 56;
    const rHole = 10, step = 34;

    const stampPath = () => {
      c.beginPath();
      c.moveTo(sx, sy);
      const topCount = Math.floor((sw - 40) / step);
      const topStart = sx + (sw - (topCount - 1) * step) / 2;
      for (let i = 0; i < topCount; i++) {
        const cx = topStart + i * step;
        c.lineTo(cx - rHole, sy);
        c.arc(cx, sy, rHole, Math.PI, 0, true);
      }
      c.lineTo(sx + sw, sy);
      const sideCount = Math.floor((sh - 40) / step);
      const sideStart = sy + (sh - (sideCount - 1) * step) / 2;
      for (let i = 0; i < sideCount; i++) {
        const cy = sideStart + i * step;
        c.lineTo(sx + sw, cy - rHole);
        c.arc(sx + sw, cy, rHole, -Math.PI / 2, Math.PI / 2, true);
      }
      c.lineTo(sx + sw, sy + sh);
      for (let i = topCount - 1; i >= 0; i--) {
        const cx = topStart + i * step;
        c.lineTo(cx + rHole, sy + sh);
        c.arc(cx, sy + sh, rHole, 0, Math.PI, true);
      }
      c.lineTo(sx, sy + sh);
      for (let i = sideCount - 1; i >= 0; i--) {
        const cy = sideStart + i * step;
        c.lineTo(sx, cy + rHole);
        c.arc(sx, cy, rHole, Math.PI / 2, -Math.PI / 2, true);
      }
      c.closePath();
    };

    c.save();
    c.shadowColor = 'rgba(30,35,45,0.14)';
    c.shadowBlur = 16;
    c.shadowOffsetY = 5;
    stampPath();
    c.fillStyle = '#fdfaf2';
    c.fill();
    c.restore();

    const bx = sx + 22, by = sy + 22, bw = sw - 44, bh = sh - 44;
    c.save();
    c.beginPath();
    c.roundRect(bx, by, bw, bh, 4);
    c.clip();
    const stripeW = 28;
    for (let x = bx - bh; x < bx + bw + bh; x += stripeW * 2) {
      c.fillStyle = '#c43e3b';
      c.beginPath();
      c.moveTo(x, by); c.lineTo(x + stripeW, by);
      c.lineTo(x + stripeW - bh, by + bh); c.lineTo(x - bh, by + bh);
      c.closePath(); c.fill();
      c.fillStyle = '#254a7a';
      c.beginPath();
      c.moveTo(x + stripeW + 10, by); c.lineTo(x + stripeW * 2 - 4, by);
      c.lineTo(x + stripeW * 2 - 4 - bh, by + bh); c.lineTo(x + stripeW + 10 - bh, by + bh);
      c.closePath(); c.fill();
    }
    c.restore();

    const ix = bx + 13, iy = by + 13, iw = bw - 26, ih = bh - 26;
    rect(ix, iy, iw, ih, '#fdfaf1', 2, '#d9d0be', 1.2);
    const navy = '#1e3f6b', red = '#b93836', ink = '#212b36', muted = '#677483';

    c.save();
    c.strokeStyle = 'rgba(30,63,107,0.28)';
    c.lineWidth = 2.2;
    for (let k = 0; k < 4; k++) {
      c.beginPath();
      const baseY = iy + 36 + k * 14;
      for (let x = ix + iw - 350; x <= ix + iw - 128; x += 5) {
        const wy = baseY + sin((x - ix) / 13) * 4.2;
        if (x === ix + iw - 350) c.moveTo(x, wy);
        else c.lineTo(x, wy);
      }
      c.stroke();
    }
    c.translate(ix + iw - 82, iy + 58);
    c.rotate(-0.18);
    c.globalAlpha = 0.89;
    c.strokeStyle = 'rgba(30,63,107,0.44)';
    c.fillStyle = 'rgba(30,63,107,0.56)';
    c.lineWidth = 2;
    c.beginPath(); c.arc(0, 0, 38, 0, TAU); c.stroke();
    c.lineWidth = 1;
    c.beginPath(); c.arc(0, 0, 30, 0, TAU); c.stroke();
    c.font = `700 11px ${MONO}`;
    c.textAlign = 'center';
    c.fillText('交易凭证', 0, -6);
    c.font = `600 10px ${MONO}`;
    c.fillText(fmtDate(d.v.trade), 0, 11);
    c.restore();

    const padX = ix + 44, padR = ix + iw - 44;
    fitText('VPS 剩余价值', padX, iy + 72, { size: 34, color: navy, weight: 700, family: SERIF, max: 480 });

    c.save();
    c.strokeStyle = '#d4cab6';
    c.lineWidth = 1.6;
    c.setLineDash([7, 7]);
    c.lineDashOffset = -42 * u;
    c.beginPath();
    c.moveTo(padX, iy + 108);
    c.lineTo(padR, iy + 108);
    c.stroke();
    c.restore();

    c.save();
    c.beginPath();
    c.rect(padX, iy + 92, padR - padX, 32);
    c.clip();
    const planeX = padX - 32 + (padR - padX + 112) * ((u + 0.16) % 1);
    const planeY = iy + 108 + 2.5 * sin(4 * t);
    c.translate(planeX, planeY);

    const tg = c.createLinearGradient(-70, 0, -14, 0);
    tg.addColorStop(0, 'rgba(30,63,107,0)');
    tg.addColorStop(1, 'rgba(30,63,107,0.38)');
    c.strokeStyle = tg;
    c.lineWidth = 2;
    c.beginPath(); c.moveTo(-70, 0); c.lineTo(-14, 0); c.stroke();
    shape([-16, -9, 18, 0, -16, 9, -10, 0], '#fffefa', navy, 2);
    shape([-10, 0, 18, 0, -12, 4], red);
    c.restore();

    fitText('剩余价值 · CNY', padX, iy + 154, { size: 21, color: muted, max: 420 });
    fitText(fmtCny(d.r.value), padX - 4, iy + 236, { size: 82, color: ink, weight: 700, max: 700 });
    fitText(`折合原币 ${fmtNum(d.r.original)} ${d.v.currency}`, padX, iy + 276, { size: 22, color: muted, max: 460 });

    fitText('剩余天数', padR, iy + 154, { size: 21, color: muted, align: 'right', max: 360 });
    fitText(`${d.r.left ?? '—'} / ${d.r.days ?? '—'} 天`, padR, iy + 228, { size: 48, color: navy, weight: 700, align: 'right', max: 390 });

    rect(padR - 350, iy + 258, 350, 10, '#e8e0cf', 5);
    const fillFrac = d.progress;
    if (fillFrac > 0) {
      const fw = Math.max(8, 350 * fillFrac);
      rect(padR - 350, iy + 258, fw, 10, navy, 5);
      c.save();
      c.beginPath();
      c.roundRect(padR - 350, iy + 258, fw, 10, 5);
      c.clip();
      const shx = (padR - 350) - 90 + (fw + 180) * ((u * 2) % 1);
      const sg = c.createLinearGradient(shx, 0, shx + 90, 0);
      sg.addColorStop(0, 'rgba(255,255,255,0)');
      sg.addColorStop(0.5, 'rgba(255,255,255,0.55)');
      sg.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = sg;
      c.fillRect(shx, iy + 258, 90, 10);
      c.restore();
    }
    fitText(`剩余 ${d.pct}`, padR, iy + 292, { size: 18, color: muted, align: 'right', family: MONO, max: 320 });

    line(padX, iy + 314, padR, iy + 314, '#d4cab6', 1.5, [6, 6]);
    const colW = (padR - padX) / 4;
    d.meta.forEach(([label, val], i) => {
      const x = padX + i * colW;
      fitText(label, x, iy + 354, { size: 19, color: muted, max: colW - 20 });
      fitText(val, x, iy + 392, { size: 25, color: ink, weight: 600, max: colW - 20 });
    });

    if (d.hasFees) {
      const fy = iy + 418;
      line(padX, fy, padR, fy, '#d4cab6', 1, [6, 6]);
      fitText('其他费用', padX, fy + 36, { size: 20, color: navy, weight: 600, max: 130 });
      d.fees.forEach((fee, i) => {
        const y = fy + 36 + i * 42;
        fitText(fee.name || '其他费用', padX + 140, y, { size: 21, color: ink, max: 440 });
        fitText(`${fmtNum(fee.amount)} ${fee.currency} · 折合 ${fmtCny(fee.value)}`, padR, y, { size: 20, color: muted, align: 'right', max: 540 });
      });
    }

    rect(padX, m.quoteTop, padR - padX, 166, '#f4efe2', 8, '#cfc4ad', 1.5);
    drawEquation(ctx, d, {
      left: padX + 36, right: padR - 36,
      labelY: m.quoteTop + 44, valY: m.quoteTop + 114, subY: m.quoteTop + 146,
      ink, muted, pos: red, neg: '#1f6f54', finalColor: navy,
      termSize: 44, finalSize: 66,
      mediatorPill: { size: 17, color: navy, fill: '#e6ecf5', stroke: '#c4d3e6', h: 28, padX: 12 },
    });

    line(padX, m.footerY, padR, m.footerY, '#d9d0be', 1);
    d.rateNotes.forEach((n, i) => fitText(n, padX, m.footerY + 34 + i * 30, { size: 17, color: muted, max: 760 }));
    signature(brand, padR, m.footerY + Math.max(1, d.rateNotes.length) * 30 + 46, muted);

    c.save();
    stampPath();
    c.strokeStyle = '#cbc3b2';
    c.lineWidth = 1.4;
    c.stroke();
    c.restore();
  },
};

export const boardingCard = {
  measure(d) {
    const feeH = d.hasFees ? 56 + d.fees.length * 42 : 0;
    const rateH = Math.max(1, d.rateNotes.length) * 30;
    const minBodyH = Math.max(560, 520 + feeH + rateH);
    const height = 24 + 88 + minBodyH + 24;
    return { width: 1400, height, feeH, rateH };
  },
  draw(c, d, brand, u) {
    const m = this.measure(d);
    const ctx = createHelpers(c, m.width);
    const { fitText, rect, line, pill, signature, shape, oval, star } = ctx;
    const t = u * TAU;

    rect(0, 0, 1400, m.height, '#e9e4d9');
    const tx = 24, ty = 24, tw = 1352, th = m.height - 48, splitX = 948, notchR = 16;

    const ticketPath = () => {
      c.beginPath();
      c.moveTo(tx + 18, ty);
      c.lineTo(splitX - notchR, ty);
      c.arc(splitX, ty, notchR, Math.PI, 0, true);
      c.lineTo(tx + tw - 18, ty);
      c.quadraticCurveTo(tx + tw, ty, tx + tw, ty + 18);
      c.lineTo(tx + tw, ty + th - 18);
      c.quadraticCurveTo(tx + tw, ty + th, tx + tw - 18, ty + th);
      c.lineTo(splitX + notchR, ty + th);
      c.arc(splitX, ty + th, notchR, 0, Math.PI, true);
      c.lineTo(tx + 18, ty + th);
      c.quadraticCurveTo(tx, ty + th, tx, ty + th - 18);
      c.lineTo(tx, ty + 18);
      c.quadraticCurveTo(tx, ty, tx + 18, ty);
      c.closePath();
    };

    c.save();
    ticketPath();
    c.fillStyle = '#fcfaf2';
    c.fill();
    c.clip();

    const navy = '#1b365d', ink = '#192638', muted = '#647080', edge = '#d8d0bf';
    rect(tx, ty, tw, 88, navy);
    rect(tx, ty + 88, tw, 4, '#c7a45c');
    fitText('VPS 剩余价值', tx + 44, ty + 54, { size: 30, color: '#ffffff', weight: 700, max: 300 });
    fitText('最终结算', splitX + 36, ty + 54, { size: 24, color: '#ffffff', weight: 600, max: 180 });

    c.save();
    c.beginPath();
    c.rect(332, 26, 598, 84);
    c.clip();
    c.translate(632, 68);
    c.lineCap = 'round';
    c.lineJoin = 'round';
    for (let i = 0; i < 5; i++) {
      const cu = (u + i * 0.2 + 0.06) % 1;
      const cx = 305 - 610 * cu;
      c.save();
      c.globalAlpha = Math.min(1, 9 * cu, 9 * (1 - cu)) * 0.28;
      drawCloud(c, cx, [24, -6, 16, -12, 24][i], [0.58, 0.82, 0.61, 0.67, 0.92][i], '#a0c4e8');
      c.restore();
    }
    star(-196, -16, 7, '#e6c27f', t * 2);
    star(180, 12, 6, '#f5db9d', t * 2 + 3);
    c.save();
    c.translate(20 * sin(t), -4 * cos(2 * t));
    c.rotate(-0.045 + 0.045 * sin(2 * t));
    for (const [i, wy] of [-6, 2, 9].entries()) {
      const wx = -92 + 8 * cos(2 * t + i);
      const g = c.createLinearGradient(wx - 115, 0, wx, 0);
      g.addColorStop(0, 'rgba(185,216,250,0)');
      g.addColorStop(1, 'rgba(222,236,255,0.68)');
      shape([wx - 110 + i * 18, wy, wx, wy], null, g, 2.2);
    }
    shape([6, -6, -26, -24, -16, -24, 33, -7], '#93b3d3');
    shape([-60, 0, -75, -27, -63, -27, -36, -5], '#e5b054');
    shape([-62, -13, -67, -21, -56, -21, -47, -13], '#fce7b2');
    c.beginPath();
    c.moveTo(-72, -5); c.lineTo(44, -9);
    c.bezierCurveTo(62, -9, 64, -2, 73, 3);
    c.bezierCurveTo(80, 9, 71, 13, 50, 13);
    c.lineTo(-30, 13); c.quadraticCurveTo(-64, 9, -72, -5);
    c.fillStyle = '#fbfcfa'; c.fill();
    shape([-63, 2, -28, 7, 69, 7, 64, 11, 43, 13, -30, 13, -51, 8], '#aec8df');
    shape([49, -5, 58, -5, 65, 0, 52, 0], '#315278');
    for (let wx = -32; wx < 44; wx += 9) rect(wx, -3, 4.4, 5, '#254a73', 1.6);
    shape([-53, 3, -79, -5, -69, -6, -40, 1], '#c1d7e8');
    rect(6, 9, 21, 11, '#d6a151', 5, '#f1d595', 1.5);
    shape([24, 5, -19, 27, -36, 27, -8, 5], '#eaf1f8', '#9fb6d0', 1.25);
    shape([-35, 27, -28, 21, -9, 21, -19, 27], '#e5b054');
    oval(-34, 26, 2.5, 2.5, '#e5534b');
    star(-34, 26, 5.5, '#fff1c8', t * 4);
    c.restore();
    c.restore();

    rect(splitX, ty + 92, tx + tw - splitX, th - 92, '#f5f1e4');
    line(splitX, ty + 20, splitX, ty + th - 20, '#c3b9a4', 2, [8, 8]);

    const lx = tx + 44, lr = splitX - 36;
    fitText('剩余价值 · CNY', lx, ty + 148, { size: 21, color: muted, weight: 500, max: 420 });
    fitText(fmtCny(d.r.value), lx - 4, ty + 228, { size: 74, color: ink, weight: 700, max: 500 });
    fitText(`${fmtNum(d.r.original)} ${d.v.currency}`, lx, ty + 266, { size: 22, color: muted, max: 420 });

    fitText('剩余天数', lr, ty + 148, { size: 21, color: muted, weight: 500, align: 'right', max: 300 });
    fitText(`${d.r.left ?? '—'} / ${d.r.days ?? '—'} 天`, lr, ty + 218, { size: 42, color: navy, weight: 700, align: 'right', max: 310 });
    fitText(`剩余比例 ${d.pct}`, lr, ty + 258, { size: 20, color: muted, align: 'right', max: 260 });

    const barW = lr - lx;
    rect(lx, ty + 286, barW, 8, '#e6dfd0', 4);
    const fillFrac = d.progress;
    if (fillFrac > 0) {
      const fillW = Math.max(8, barW * fillFrac);
      rect(lx, ty + 286, fillW, 8, navy, 4);
      const pulse = 0.5 + 0.5 * sin(2 * t);
      c.save();
      c.globalAlpha = 0.25 * (1 - pulse * 0.6);
      oval(lx + fillW, ty + 290, 9 + 6 * pulse, 9 + 6 * pulse, '#b84038');
      c.restore();
      rect(lx + fillW - 7, ty + 283, 14, 14, '#b84038', 7);
    }

    const gridY = ty + 324, col2X = lx + 430;
    const [m0, m1, m2, m3] = d.meta;
    [[m0, lx, gridY], [m1, col2X, gridY], [m2, lx, gridY + 86], [m3, col2X, gridY + 86]].forEach(([[label, val], x, y]) => {
      fitText(label, x, y + 22, { size: 19, color: muted, max: 390 });
      fitText(val, x, y + 58, { size: 26, color: ink, weight: 600, max: 400 });
    });
    line(lx, gridY + 76, lr, gridY + 76, edge, 1);

    if (d.hasFees) {
      const fy = gridY + 172;
      line(lx, fy - 14, lr, fy - 14, edge, 1.5, [6, 6]);
      fitText('其他费用', lx, fy + 22, { size: 20, color: muted, weight: 500, max: 180 });
      d.fees.forEach((fee, i) => {
        const y = fy + 58 + i * 42;
        fitText(fee.name || '其他费用', lx, y, { size: 22, color: ink, max: 380 });
        fitText(`${fmtNum(fee.amount)} ${fee.currency} · 折合 ${fmtCny(fee.value)}`, lr, y, { size: 21, color: muted, align: 'right', max: 440 });
      });
    }

    const leftFootY = ty + th - m.rateH - 78;
    line(lx, leftFootY, lr, leftFootY, edge, 1);
    d.rateNotes.forEach((n, i) => fitText(n, lx, leftFootY + 34 + i * 30, { size: 17, color: muted, max: lr - lx - 10 }));
    signature(brand, lr, leftFootY + m.rateH + 42, muted);

    const sx2 = splitX + 36, sr = tx + tw - 36, sw2 = sr - sx2;
    fitText('最终交易金额', sx2, ty + 148, { size: 21, color: muted, weight: 500, max: sw2 });
    fitText(fmtCny(d.r.finalPrice), sx2, ty + 222, { size: 58, color: navy, weight: 700, max: sw2 });
    pill(d.mediator ? '含中介费' : '不含中介费', sx2, ty + 258, {
      size: 17, color: navy, fill: '#e6ebf3', stroke: '#cad5e6', h: 30, padX: 14, align: 'left',
    });
    line(sx2, ty + 294, sr, ty + 294, edge, 1.5, [6, 6]);

    const pColor = premiumTint(d.r.premium, '#b84038', '#1f6e58', muted);
    const items = [
      ['剩余价值', fmtCny(d.r.value), ink],
      [d.r.premium < 0 ? '− 折价' : '+ 溢价', d.r.premium == null ? '—' : fmtCny(Math.abs(d.r.premium)), pColor],
    ];
    if (d.hasFees) items.push(['+ 其他费用', fmtCny(d.r.feeTotal), ink]);
    items.forEach(([lbl, val, col], i) => {
      const y = ty + 336 + i * 44;
      fitText(lbl, sx2, y, { size: 20, color: col === ink ? muted : col, max: 140 });
      fitText(val, sr, y, { size: 23, color: col, weight: 600, align: 'right', max: 210 });
    });

    const bcBottom = ty + th - 30, bcTop = bcBottom - 70;
    line(sx2, bcTop - 16, sr, bcTop - 16, edge, 1);
    const pattern = [3, 2, 6, 2, 2, 4, 2, 5, 3, 2, 7, 2, 3, 2, 2, 5, 3, 4, 2, 6, 2, 3, 2, 5, 2, 4, 3, 2, 6, 2, 3, 2, 4, 3, 5, 2, 3];
    const totalUnits = pattern.reduce((a, b) => a + b, 0);
    const scale = sw2 / totalUnits;
    let bx = sx2;
    for (let i = 0; i < pattern.length; i++) {
      const w = pattern[i] * scale;
      if (i % 2 === 0) rect(bx, bcTop, w, 44, '#24344c');
      bx += w;
    }
    const scanPhase = clamp((u - 0.1) / 0.44);
    if (u >= 0.1 && u <= 0.54) {
      const syLine = bcTop + 44 * (0.5 - 0.5 * cos(scanPhase * TAU));
      c.save();
      c.globalAlpha = 0.72 * sin(scanPhase * Math.PI);
      c.fillStyle = '#d1433b';
      c.shadowColor = '#d1433b';
      c.shadowBlur = 10;
      c.fillRect(sx2 - 4, syLine, sw2 + 8, 2.5);
      c.restore();
    }
    fitText(`交易凭条 · ${fmtDate(d.v.trade)}`, (sx2 + sr) / 2, bcBottom, {
      size: 14, color: muted, family: MONO, align: 'center', max: sw2,
    });
    c.restore();

    c.save();
    ticketPath();
    c.strokeStyle = '#c8bfae';
    c.lineWidth = 1.5;
    c.stroke();
    c.restore();
  },
};

export const CLASSIC_CARDS = {
  default: defaultCard,
  obsidian: obsidianCard,
  airmail: airmailCard,
  boarding: boardingCard,
};
