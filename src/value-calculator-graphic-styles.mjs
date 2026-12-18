import {
  TAU, SANS, MONO, SERIF,
  fmtNum, fmtCny, fmtDate,
  createHelpers, drawEquation,
} from './value-calculator-card-styles.mjs';

const { sin, cos } = Math;

export const washiCard = {
  measure(d) {
    const feeH = d.hasFees ? 50 + d.fees.length * 42 : 0;
    const rateH = Math.max(1, d.rateNotes.length) * 30;
    const quoteTop = 468 + feeH;
    const footerY = quoteTop + 190;
    return { width: 1400, height: footerY + rateH + 90, feeH, quoteTop, footerY };
  },
  draw(c, d, brand, u) {
    const m = this.measure(d);
    const ctx = createHelpers(c, m.width);
    const { fitText, rect, line, signature, oval, star } = ctx;
    const t = u * TAU;

    const washi = '#f8f2e4', vermilion = '#bc3a31', indigo = '#204051', pine = '#2a6f58', gold = '#c69948', ink = '#23201b', muted = '#736c60';
    rect(0, 0, 1400, m.height, washi);

    const wg = c.createRadialGradient(1160, 160, 10, 1160, 160, 220);
    wg.addColorStop(0, 'rgba(198,153,72,0.16)');
    wg.addColorStop(0.65, 'rgba(244,174,189,0.08)');
    wg.addColorStop(1, 'rgba(248,242,228,0)');
    c.fillStyle = wg;
    c.fillRect(880, 20, 500, 360);

    c.save();
    c.strokeStyle = 'rgba(182,155,105,0.10)';
    c.lineWidth = 1;
    for (let y = 18; y < m.height; y += 22) {
      c.beginPath();
      c.moveTo(20, y);
      c.lineTo(1380, y + ((y * 7) % 5) - 2);
      c.stroke();
    }
    c.restore();

    c.save();
    c.beginPath();
    c.rect(34, 34, 1332, m.height - 68);
    c.clip();
    const petalSeeds = [
      { x0: 1260, y0: 40, dx: -520, dy: 280, off: 0.00, r: 10, col: '#f3a8b8' },
      { x0: 1040, y0: 36, dx: -480, dy: 260, off: 0.18, r: 8.5, col: '#ea8ea3' },
      { x0: 840,  y0: 44, dx: -420, dy: 270, off: 0.36, r: 9.5, col: '#f5b8c6' },
      { x0: 1320, y0: 110, dx: -560, dy: 300, off: 0.54, r: 8,   col: '#ea8ea3' },
      { x0: 960,  y0: 34, dx: -460, dy: 250, off: 0.72, r: 9,   col: '#f3a8b8' },
      { x0: 720,  y0: 38, dx: -380, dy: 240, off: 0.88, r: 7.5, col: '#f5b8c6' },
    ];
    for (let i = 0; i < petalSeeds.length; i++) {
      const s = petalSeeds[i];
      const pu = (u + s.off) % 1;
      const px = s.x0 + s.dx * pu + 24 * sin(pu * TAU * 2 + i);
      const py = s.y0 + s.dy * pu + 12 * cos(pu * TAU + i);
      const alpha = Math.min(1, pu * 5, (1 - pu) * 5) * 0.72;
      const sx = 0.32 + 0.68 * Math.abs(cos(pu * TAU * 2 + i));
      c.save();
      c.globalAlpha = alpha;
      c.translate(px, py);
      c.rotate(pu * TAU + i);
      c.scale(sx, 1);
      c.beginPath();
      c.moveTo(0, -s.r);
      c.bezierCurveTo(s.r * 0.8, -s.r * 0.75, s.r, s.r * 0.4, 0, s.r);
      c.bezierCurveTo(-s.r, s.r * 0.4, -s.r * 0.8, -s.r * 0.75, 0, -s.r);
      c.fillStyle = s.col;
      c.fill();
      c.restore();
    }

    star(940, 152, 8, gold, 2 * t);
    star(1140, 272, 7, gold, 2 * t + 2.1);
    star(640, 146, 6.5, gold, 2 * t + 4.0);
    c.restore();

    rect(20, 20, 1360, m.height - 40, null, 6, indigo, 2);
    rect(30, 30, 1340, m.height - 60, null, 4, 'rgba(198,153,72,0.55)', 1.2);
    for (const [cx, cy] of [[30, 30], [1370, 30], [30, m.height - 30], [1370, m.height - 30]]) {
      rect(cx - 8, cy - 8, 16, 16, washi, 0, vermilion, 1.8);
    }

    const sealAlpha = 0.82 + 0.18 * (0.5 + 0.5 * sin(2 * t));
    c.save();
    c.globalAlpha = sealAlpha;
    rect(68, 52, 34, 52, vermilion, 4);
    fitText('余', 85, 74, { size: 18, color: '#fff8ee', weight: 700, family: SERIF, align: 'center', max: 28 });
    fitText('值', 85, 96, { size: 18, color: '#fff8ee', weight: 700, family: SERIF, align: 'center', max: 28 });
    c.restore();

    fitText('VPS 剩余价值', 118, 88, { size: 34, color: indigo, weight: 700, family: SERIF, max: 400 });
    fitText(`交易日 · ${fmtDate(d.v.trade)}`, 1332, 86, { size: 19, color: muted, family: SERIF, align: 'right', max: 320 });
    line(68, 118, 1332, 118, 'rgba(198,153,72,0.55)', 1.4);

    fitText('剩余价值 · 人民币', 68, 166, { size: 21, color: muted, family: SERIF, max: 420 });
    fitText(fmtCny(d.r.value), 64, 248, { size: 82, color: ink, weight: 700, max: 760 });
    fitText(`折合原币 ${fmtNum(d.r.original)} ${d.v.currency}`, 68, 286, { size: 21, color: muted, max: 460 });

    fitText('剩余时长', 1332, 166, { size: 21, color: muted, family: SERIF, align: 'right', max: 320 });
    fitText(`${d.r.left ?? '—'} 天`, 1332, 242, { size: 58, color: indigo, weight: 700, align: 'right', max: 340 });
    fitText(`/ ${d.r.days ?? '—'} 天 · ${d.pct}`, 1332, 284, { size: 21, color: muted, align: 'right', max: 340 });

    rect(68, 314, 1264, 6, '#e5dcc7', 3);
    const fillFrac = d.progress;
    if (fillFrac > 0) {
      const fw = Math.max(8, 1264 * fillFrac);
      rect(68, 314, fw, 6, indigo, 3);
      const pulse = 0.5 + 0.5 * sin(2 * t);
      c.save();
      c.globalAlpha = 0.28 * (1 - pulse * 0.5);
      oval(68 + fw, 317, 8 + 6 * pulse, 8 + 6 * pulse, vermilion);
      c.restore();
      oval(68 + fw, 317, 6.5, 6.5, vermilion, '#fff8ee', 2);
    }

    d.meta.forEach(([label, val], i) => {
      const x = 68 + i * 320;
      fitText(label, x, 366, { size: 19, color: muted, family: SERIF, max: 290 });
      fitText(val, x, 404, { size: 25, color: ink, weight: 600, max: 296 });
    });

    if (d.hasFees) {
      line(68, 434, 1332, 434, 'rgba(198,153,72,0.45)', 1, [5, 5]);
      fitText('其他费用', 68, 470, { size: 20, color: indigo, family: SERIF, weight: 700, max: 160 });
      d.fees.forEach((fee, i) => {
        const y = 470 + i * 42;
        fitText(fee.name || '其他费用', 236, y, { size: 21, color: ink, max: 440 });
        fitText(`${fmtNum(fee.amount)} ${fee.currency} · 折合 ${fmtCny(fee.value)}`, 1332, y, { size: 20, color: muted, align: 'right', max: 560 });
      });
    }

    rect(68, m.quoteTop, 1264, 168, '#f1e9d6', 6, 'rgba(198,153,72,0.65)', 1.5);
    drawEquation(ctx, d, {
      left: 104, right: 1296,
      labelY: m.quoteTop + 44, valY: m.quoteTop + 114, subY: m.quoteTop + 148,
      ink, muted, pos: vermilion, neg: pine, finalColor: indigo,
      termSize: 44, finalSize: 66, family: SERIF, numFamily: SANS,
      mediatorPill: { size: 16, color: vermilion, fill: 'rgba(188,58,49,0.09)', stroke: 'rgba(188,58,49,0.34)', h: 28, padX: 12, radius: 4 },
    });

    line(68, m.footerY, 1332, m.footerY, 'rgba(198,153,72,0.45)', 1);
    d.rateNotes.forEach((n, i) => fitText(n, 68, m.footerY + 36 + i * 30, { size: 17, color: muted, max: 820 }));
    signature(brand, 1332, m.footerY + 36 + (Math.max(1, d.rateNotes.length) - 1) * 30, muted, SERIF);
  },
};

export const pixelCard = {
  measure(d) {
    const feeH = d.hasFees ? 50 + d.fees.length * 42 : 0;
    const rateH = Math.max(1, d.rateNotes.length) * 30;
    const quoteTop = 470 + feeH;
    const footerY = quoteTop + 188;
    return { width: 1400, height: footerY + rateH + 74, feeH, quoteTop, footerY };
  },
  draw(c, d, brand, u) {
    const m = this.measure(d);
    const ctx = createHelpers(c, m.width);
    const { fitText, rect, signature } = ctx;
    const t = u * TAU;

    const bg = '#181a2b', panel = '#232742', gold = '#ffcd75', mint = '#38b764', coral = '#ef7d57', sky = '#41a6f6', white = '#f4f4f4', muted = '#94a3c8';
    rect(0, 0, 1400, m.height, '#101220');

    const drawPixelBox = (x, y, w, h, fill, border, step = 6) => {
      c.fillStyle = fill;
      c.fillRect(x + step, y, w - step * 2, h);
      c.fillRect(x, y + step, w, h - step * 2);
      c.fillStyle = border;
      c.fillRect(x + step, y, w - step * 2, step);
      c.fillRect(x + step, y + h - step, w - step * 2, step);
      c.fillRect(x, y + step, step, h - step * 2);
      c.fillRect(x + w - step, y + step, step, h - step * 2);
    };

    drawPixelBox(16, 16, 1368, m.height - 32, bg, '#566c86', 8);
    drawPixelBox(28, 28, 1344, m.height - 56, bg, '#333c57', 4);

    c.fillStyle = gold;
    c.fillRect(58, 52, 16, 16);
    c.fillStyle = coral;
    c.fillRect(62, 56, 8, 8);
    fitText('VPS 剩余价值', 90, 70, { size: 28, color: gold, weight: 700, family: MONO, max: 600 });
    fitText(`交易日 · ${fmtDate(d.v.trade)}`, 1342, 68, { size: 19, color: sky, weight: 700, family: MONO, align: 'right', max: 380 });
    c.fillStyle = '#333c57';
    c.fillRect(56, 94, 1288, 4);

    fitText('剩余价值 · CNY', 56, 140, { size: 20, color: muted, weight: 700, family: MONO, max: 380 });
    fitText(fmtCny(d.r.value), 52, 220, { size: 78, color: white, weight: 700, family: MONO, max: 620 });
    fitText(`折合原币 ${fmtNum(d.r.original)} ${d.v.currency}`, 56, 256, { size: 19, color: sky, family: MONO, max: 460 });

    fitText('HP · 剩余天数', 988, 140, { size: 19, color: mint, weight: 700, family: MONO, align: 'right', max: 260 });
    fitText(`${d.r.left ?? '—'} / ${d.r.days ?? '—'} 天`, 988, 212, { size: 48, color: gold, weight: 700, family: MONO, align: 'right', max: 290 });
    fitText(`剩余 ${d.pct}`, 988, 254, { size: 19, color: muted, family: MONO, align: 'right', max: 260 });

    const blocks = 24, bGap = 5, bW = (932 - (blocks - 1) * bGap) / blocks;
    const lit = Math.round(blocks * d.progress);
    const tipBlink = sin(4 * t) > 0;
    for (let i = 0; i < blocks; i++) {
      const bx = 56 + i * (bW + bGap);
      let col = '#2a304d';
      if (i < lit) {
        col = i === lit - 1 && tipBlink ? '#ffffff' : d.progress < 0.25 ? coral : d.progress < 0.5 ? gold : mint;
      }
      c.fillStyle = col;
      c.fillRect(bx, 282, bW, 18);
    }

    const pxBoxX = 1026, pxBoxY = 114, pxBoxW = 318, pxBoxH = 190;
    drawPixelBox(pxBoxX, pxBoxY, pxBoxW, pxBoxH, '#14172a', '#566c86', 5);
    c.fillStyle = '#232742';
    c.fillRect(pxBoxX + 5, pxBoxY + 5, pxBoxW - 10, 30);
    fitText('VPS 节点', pxBoxX + 18, pxBoxY + 26, { size: 14, color: gold, weight: 700, family: MONO, max: 200 });
    fitText('待机', pxBoxX + pxBoxW - 18, pxBoxY + 26, { size: 14, color: mint, weight: 700, family: MONO, align: 'right', max: 70 });

    c.save();
    c.beginPath();
    c.rect(pxBoxX + 6, pxBoxY + 36, pxBoxW - 12, pxBoxH - 42);
    c.clip();
    const px = 8, ox = pxBoxX + 78, oy = pxBoxY + 56;
    const frame = Math.floor(u * 8) % 4;
    const bobY = [0, -px, 0, px / 2][frame];

    c.fillStyle = '#0b0d18';
    c.fillRect(ox + px, oy + 14 * px, 12 * px, px);
    const drawPix = (gx, gy, w, h, col) => {
      c.fillStyle = col;
      c.fillRect(ox + gx * px, oy + gy * px + bobY, w * px, h * px);
    };
    drawPix(1, 2, 10, 10, sky);
    drawPix(2, 1, 8, 1, '#73eff7');
    drawPix(1, 10, 10, 2, '#29366f');
    drawPix(2, 3, 8, 6, bg);
    if (frame === 3) {
      drawPix(3, 5, 2, 1, '#73eff7');
      drawPix(7, 5, 2, 1, '#73eff7');
    } else {
      drawPix(3, 4, 2, 2, '#73eff7');
      drawPix(7, 4, 2, 2, '#73eff7');
    }
    drawPix(5, 7, 2, 1, gold);
    drawPix(2, 10, 2, 1, frame % 2 === 0 ? mint : '#1f5e3b');
    drawPix(5, 10, 2, 1, frame % 2 === 1 ? coral : '#6e3226');
    drawPix(3, 12, 2, frame === 1 ? 1 : 2, gold);
    drawPix(7, 12, 2, frame === 1 ? 2 : 1, gold);

    const coinW = [4, 2, 1, 2][frame];
    const coinX = ox + 16 * px + (4 - coinW) * px / 2;
    const coinY = oy + 4 * px + [0, -px, -px * 1.5, -px][frame];
    c.fillStyle = '#d98a2b';
    c.fillRect(coinX - 2, coinY, coinW * px + 4, 5 * px);
    c.fillStyle = gold;
    c.fillRect(coinX, coinY + 2, coinW * px, 5 * px - 4);
    if (coinW >= 4) {
      c.fillStyle = '#fff5cc';
      c.fillRect(coinX + px, coinY + px, px, 3 * px);
    }

    const pStar = (sx, sy, col, phase) => {
      const big = ((frame + phase) % 4) < 2;
      c.fillStyle = col;
      if (big) {
        c.fillRect(sx - 2, sy - 9, 4, 18);
        c.fillRect(sx - 9, sy - 2, 18, 4);
      } else {
        c.fillRect(sx - 2, sy - 2, 4, 4);
      }
    };
    pStar(pxBoxX + 42, pxBoxY + 84, gold, 0);
    pStar(pxBoxX + 276, pxBoxY + 76, '#73eff7', 2);
    c.restore();

    d.meta.forEach(([label, val], i) => {
      const x = 56 + i * 324;
      drawPixelBox(x, 332, 310, 88, panel, '#3e4c73', 4);
      fitText(label, x + 18, 364, { size: 18, color: muted, family: MONO, max: 274 });
      fitText(val, x + 18, 400, { size: 23, color: white, weight: 700, family: MONO, max: 274 });
    });

    if (d.hasFees) {
      fitText('+ 其他费用', 56, 458, { size: 19, color: gold, weight: 700, family: MONO, max: 180 });
      d.fees.forEach((fee, i) => {
        const y = 458 + i * 42;
        fitText(fee.name || '其他费用', 246, y, { size: 21, color: white, family: MONO, max: 440 });
        fitText(`${fmtNum(fee.amount)} ${fee.currency} = ${fmtCny(fee.value)}`, 1344, y, { size: 20, color: sky, family: MONO, align: 'right', max: 560 });
      });
    }

    drawPixelBox(56, m.quoteTop, 1288, 166, panel, gold, 6);
    drawEquation(ctx, d, {
      left: 92, right: 1288,
      labelY: m.quoteTop + 44, valY: m.quoteTop + 114, subY: m.quoteTop + 148,
      ink: white, muted, pos: coral, neg: mint, finalColor: gold,
      termSize: 42, finalSize: 64, family: MONO, numFamily: MONO,
      mediatorPill: { size: 16, color: bg, fill: sky, stroke: null, h: 26, padX: 12, radius: 0, family: MONO },
    });

    const triY = m.quoteTop + 132 + (Math.floor(u * 8) % 2 === 0 ? 0 : 7);
    c.fillStyle = gold;
    c.beginPath();
    c.moveTo(1306, triY);
    c.lineTo(1324, triY);
    c.lineTo(1315, triY + 12);
    c.closePath();
    c.fill();

    d.rateNotes.forEach((n, i) => fitText(n, 56, m.footerY + 34 + i * 30, { size: 17, color: muted, family: MONO, max: 820 }));
    signature(brand, 1344, m.footerY + 34 + (Math.max(1, d.rateNotes.length) - 1) * 30, muted, MONO);
  },
};

export const blueprintCard = {
  duration: 4800,
  frames: 240,
  measure(d) {
    const feeH = d.hasFees ? 50 + d.fees.length * 42 : 0;
    const rateH = Math.max(1, d.rateNotes.length) * 30;
    const quoteTop = 468 + feeH;
    const footerY = quoteTop + 188;
    return { width: 1400, height: footerY + rateH + 78, feeH, quoteTop, footerY };
  },
  draw(c, d, brand, u) {
    const m = this.measure(d);
    const ctx = createHelpers(c, m.width);
    const { fitText, rect, line, signature, oval } = ctx;
    const t = u * TAU;

    const bg = c.createLinearGradient(0, 0, 1400, m.height);
    bg.addColorStop(0, '#0c3b68');
    bg.addColorStop(1, '#082a4c');
    rect(0, 0, 1400, m.height, bg);

    c.save();
    for (let x = 0; x <= 1400; x += 20) {
      c.strokeStyle = x % 100 === 0 ? 'rgba(186,230,253,0.18)' : 'rgba(186,230,253,0.06)';
      c.lineWidth = x % 100 === 0 ? 1.2 : 0.8;
      c.beginPath(); c.moveTo(x, 0); c.lineTo(x, m.height); c.stroke();
    }
    for (let y = 0; y <= m.height; y += 20) {
      c.strokeStyle = y % 100 === 0 ? 'rgba(186,230,253,0.18)' : 'rgba(186,230,253,0.06)';
      c.lineWidth = y % 100 === 0 ? 1.2 : 0.8;
      c.beginPath(); c.moveTo(0, y); c.lineTo(1400, y); c.stroke();
    }
    c.restore();

    const white = '#f0f9ff', ice = '#7dd3fc', laser = '#38f8ff', muted = '#9cc9ea';

    rect(24, 24, 1352, m.height - 48, null, 0, 'rgba(240,249,255,0.68)', 2);
    rect(32, 32, 1336, m.height - 64, null, 0, 'rgba(125,211,252,0.34)', 1);

    for (let tx = 40; tx <= 1360; tx += 20) {
      line(tx, 102, tx, tx % 100 === 0 ? 113 : 108, 'rgba(125,211,252,0.5)', 1);
    }
    fitText('VPS 剩余价值', 60, 78, { size: 28, color: white, weight: 700, family: MONO, max: 520 });
    fitText(`交易日 · ${fmtDate(d.v.trade)}`, 1244, 76, { size: 17, color: laser, family: MONO, align: 'right', max: 380 });

    c.save();
    c.translate(1306, 68);
    oval(0, 0, 22, 22, null, ice, 1.4);
    c.rotate(t);
    line(-28, 0, 28, 0, ice, 1.2);
    line(0, -28, 0, 28, ice, 1.2);
    oval(0, -22, 3.2, 3.2, white);
    c.restore();
    line(32, 102, 1368, 102, 'rgba(240,249,255,0.45)', 1.5);

    fitText('剩余价值 · CNY', 60, 152, { size: 19, color: ice, family: MONO, max: 420 });
    fitText(fmtCny(d.r.value), 56, 236, { size: 84, color: white, weight: 700, family: MONO, max: 760 });
    fitText(`折合原币 ${fmtNum(d.r.original)} ${d.v.currency}`, 60, 274, { size: 21, color: muted, family: MONO, max: 460 });

    fitText('剩余天数', 1340, 152, { size: 19, color: ice, family: MONO, align: 'right', max: 340 });
    fitText(`${d.r.left ?? '—'} 天`, 1340, 228, { size: 54, color: white, weight: 700, family: MONO, align: 'right', max: 360 });
    fitText(`/ ${d.r.days ?? '—'} 天 · ${d.pct}`, 1340, 272, { size: 20, color: muted, family: MONO, align: 'right', max: 360 });

    const barL = 60, barW = 1280;
    line(barL, 304, barL + barW, 304, 'rgba(125,211,252,0.38)', 2);
    const fillFrac = d.progress;
    if (fillFrac > 0) {
      const fw = Math.max(8, barW * fillFrac);
      rect(barL, 298, fw, 12, 'rgba(125,211,252,0.35)', 2, white, 1.5);
      const span = Math.min(188, fw * 0.8);
      const x = barL - span + (fw + span) * u;
      const glint = c.createLinearGradient(x, 0, x + span, 0);
      glint.addColorStop(0, 'rgba(56,248,255,0)');
      glint.addColorStop(0.65, 'rgba(56,248,255,0.65)');
      glint.addColorStop(0.82, '#e0ffff');
      glint.addColorStop(1, 'rgba(56,248,255,0)');
      rect(barL + 1, 299, fw - 2, 10, glint, 1);
      line(barL + fw, 288, barL + fw, 320, laser, 2.2);
    }

    d.meta.forEach(([label, val], i) => {
      const x = 60 + i * 324;
      rect(x, 336, 308, 86, 'rgba(8,36,68,0.52)', 0, 'rgba(125,211,252,0.40)', 1.2);
      fitText(`// ${label}`, x + 16, 366, { size: 17, color: ice, family: MONO, max: 276 });
      fitText(val, x + 16, 404, { size: 24, color: white, weight: 600, family: MONO, max: 276 });
    });

    if (d.hasFees) {
      fitText('其他费用', 60, 460, { size: 18, color: ice, family: MONO, max: 180 });
      d.fees.forEach((fee, i) => {
        const y = 460 + i * 42;
        fitText(fee.name || '其他费用', 248, y, { size: 21, color: white, family: MONO, max: 440 });
        fitText(`${fmtNum(fee.amount)} ${fee.currency} · 折合 ${fmtCny(fee.value)}`, 1340, y, { size: 20, color: muted, family: MONO, align: 'right', max: 560 });
      });
    }

    rect(60, m.quoteTop, 1280, 166, 'rgba(7,31,58,0.62)', 0, white, 1.6);
    drawEquation(ctx, d, {
      left: 96, right: 1304,
      labelY: m.quoteTop + 44, valY: m.quoteTop + 114, subY: m.quoteTop + 148,
      ink: white, muted, pos: '#fda4af', neg: '#6ee7b7', finalColor: laser,
      termSize: 44, finalSize: 66, family: SANS, numFamily: MONO,
      mediatorPill: { size: 16, color: white, fill: 'rgba(125,211,252,0.16)', stroke: ice, h: 26, padX: 12, radius: 0, family: MONO },
    });

    line(60, m.footerY, 1340, m.footerY, 'rgba(125,211,252,0.35)', 1);
    d.rateNotes.forEach((n, i) => fitText(n, 60, m.footerY + 34 + i * 30, { size: 17, color: muted, family: MONO, max: 820 }));
    signature(brand, 1340, m.footerY + 34 + (Math.max(1, d.rateNotes.length) - 1) * 30, muted, MONO);
  },
};

export const GRAPHIC_CARDS = {
  washi: washiCard,
  pixel: pixelCard,
  blueprint: blueprintCard,
};
