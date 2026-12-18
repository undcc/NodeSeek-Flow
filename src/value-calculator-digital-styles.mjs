import {
  TAU, SANS, MONO,
  fmtNum, fmtCny, fmtDate,
  createHelpers, drawEquation, traceBorderLight,
} from './value-calculator-card-styles.mjs';

const { sin, cos } = Math;

export const terminalCard = {
  measure(d) {
    const feeH = d.hasFees ? 48 + d.fees.length * 40 : 0;
    const rateH = Math.max(1, d.rateNotes.length) * 30;
    const quoteTop = 456 + feeH;
    const footerY = quoteTop + 186;
    return { width: 1400, height: footerY + rateH + 74, feeH, quoteTop, footerY };
  },
  draw(c, d, brand, u) {
    const m = this.measure(d);
    const ctx = createHelpers(c, m.width);
    const { fitText, rect, line, signature, oval } = ctx;
    const t = u * TAU;
    const green = '#34d399', amber = '#fbbf24', cyan = '#38bdf8', ink = '#e6edf3', muted = '#8b9eb3';

    rect(0, 0, 1400, m.height, '#080c11');
    rect(16, 16, 1368, m.height - 32, '#0d131b', 14, '#213447', 1.8);

    rect(16, 16, 1368, 56, '#131d29', 14);
    rect(16, 56, 1368, 16, '#131d29');
    line(16, 72, 1384, 72, '#213447', 1.2);
    oval(48, 44, 7, 7, '#ff5f56');
    oval(72, 44, 7, 7, '#ffbd2e');
    oval(96, 44, 7, 7, '#27c93f');

    const cmd = 'nodeseek@flow:~$ vps-value';
    const cmdW = fitText(cmd, 128, 51, { size: 20, color: '#94a8be', family: MONO, max: 760 });
    if (sin(4 * t) > -0.15) rect(128 + cmdW + 8, 34, 11, 21, green, 2);

    const livePulse = 0.4 + 0.6 * (0.5 + 0.5 * sin(2 * t));
    rect(1214, 30, 136, 28, 'rgba(52,211,153,0.10)', 14, 'rgba(52,211,153,0.34)', 1);
    c.save();
    c.globalAlpha = livePulse;
    oval(1234, 44, 5, 5, green);
    c.restore();
    fitText('VPS · CNY', 1248, 50, { size: 15, color: '#6ee7b7', weight: 600, family: MONO, max: 94 });

    c.save();
    c.fillStyle = 'rgba(56,189,248,0.05)';
    for (let gx = 48; gx < 1360; gx += 32) {
      for (let gy = 96; gy < m.height - 40; gy += 32) c.fillRect(gx, gy, 2, 2);
    }
    c.restore();

    fitText('> VPS 剩余价值 · CNY', 56, 122, { size: 18, color: green, weight: 600, family: MONO, max: 440 });
    fitText(fmtCny(d.r.value), 52, 206, { size: 78, color: ink, weight: 700, family: MONO, max: 700 });
    fitText(`折合原币 ${fmtNum(d.r.original)} ${d.v.currency}`, 56, 246, { size: 20, color: muted, family: MONO, max: 690 });

    line(56, 276, 772, 276, '#213447', 1);
    d.meta.forEach(([label, val], i) => {
      const col = i % 2, row = Math.floor(i / 2);
      const x = 56 + col * 366, y = 302 + row * 62;
      rect(x, y, 350, 52, '#111a24', 7, '#1e3043', 1);
      fitText(`$ ${label}`, x + 14, y + 32, { size: 15, color: muted, family: MONO, max: 112 });
      fitText(val, x + 336, y + 33, { size: 19, color: ink, weight: 600, family: MONO, align: 'right', max: 214 });
    });

    const rx = 804, ry = 98, rw = 540, rh = 318;
    rect(rx, ry, rw, rh, '#091018', 10, '#1e364c', 1.4);
    fitText('剩余天数', rx + 20, ry + 30, { size: 15, color: cyan, weight: 600, family: MONO, max: 290 });
    fitText('TTL', rx + rw - 20, ry + 30, { size: 14, color: green, family: MONO, align: 'right', max: 130 });
    line(rx + 18, ry + 44, rx + rw - 18, ry + 44, '#182a3b', 1);

    fitText(`${d.r.left ?? '—'} 天`, rx + 20, ry + 110, { size: 56, color: amber, weight: 700, family: MONO, max: 260 });
    fitText(`/ ${d.r.days ?? '—'} 天`, rx + rw - 20, ry + 86, { size: 22, color: ink, weight: 600, family: MONO, align: 'right', max: 200 });
    fitText(`剩余比例 ${d.pct}`, rx + rw - 20, ry + 114, { size: 17, color: muted, family: MONO, align: 'right', max: 200 });

    // Each terminal cell represents one percent of the billing period.
    const cols = 20, rows = 5;
    const lit = Math.round(d.progress * cols * rows);
    const sweep = (cols + 8) * u - 4;
    for (let i = 0; i < cols * rows; i++) {
      const col = i % cols, row = Math.floor(i / cols);
      const x = rx + 22 + col * 25, y = ry + 149 + row * 29;
      rect(x, y, 20, 22, i < lit ? '#209c79' : '#1a2a38', 3);
      if (i < lit) {
        const distance = col + row * 0.4 - sweep;
        c.save();
        c.globalAlpha = 0.18 + 0.68 * Math.exp(-distance * distance / 3);
        rect(x, y, 20, 22, '#79ffd2', 3);
        c.restore();
      }
    }

    if (d.hasFees) {
      const fy = 436;
      fitText('// 其他费用', 56, fy + 20, { size: 18, color: cyan, family: MONO, max: 180 });
      d.fees.forEach((fee, i) => {
        const y = fy + 20 + i * 40;
        fitText(`• ${fee.name || '其他费用'}`, 250, y, { size: 20, color: ink, family: MONO, max: 440 });
        fitText(`${fmtNum(fee.amount)} ${fee.currency} -> ${fmtCny(fee.value)}`, 1344, y, { size: 19, color: muted, family: MONO, align: 'right', max: 560 });
      });
    }

    rect(56, m.quoteTop, 1288, 162, '#0a1219', 10, '#224156', 1.4);
    drawEquation(ctx, d, {
      left: 88, right: 1312,
      labelY: m.quoteTop + 42, valY: m.quoteTop + 112, subY: m.quoteTop + 144,
      ink, muted, pos: '#f87171', neg: green, finalColor: amber,
      termSize: 42, finalSize: 64, family: SANS, numFamily: MONO,
      mediatorPill: { size: 16, color: cyan, fill: 'rgba(56,189,248,0.12)', stroke: 'rgba(56,189,248,0.32)', h: 26, padX: 12, family: MONO },
    });

    line(56, m.footerY, 1344, m.footerY, '#1c2f42', 1);
    d.rateNotes.forEach((n, i) => fitText(`# ${n}`, 56, m.footerY + 34 + i * 30, { size: 16, color: muted, family: MONO, max: 820 }));
    signature(brand, 1344, m.footerY + 34 + (Math.max(1, d.rateNotes.length) - 1) * 30, muted, MONO);
  },
};

export const cyberCard = {
  measure(d) {
    const feeH = d.hasFees ? 50 + d.fees.length * 42 : 0;
    const rateH = Math.max(1, d.rateNotes.length) * 30;
    const quoteTop = 456 + feeH;
    const footerY = quoteTop + 190;
    return { width: 1400, height: footerY + rateH + 80, feeH, quoteTop, footerY };
  },
  draw(c, d, brand, u) {
    const m = this.measure(d);
    const ctx = createHelpers(c, m.width);
    const { fitText, rect, line, signature } = ctx;
    const cyan = '#00f0ff', magenta = '#ff2a85', yellow = '#f5e642', ink = '#f1f5ff', muted = '#8e9bc2';

    const bg = c.createLinearGradient(0, 0, 1400, m.height);
    bg.addColorStop(0, '#070614');
    bg.addColorStop(0.55, '#0c0b22');
    bg.addColorStop(1, '#120820');
    rect(0, 0, 1400, m.height, bg);

    c.save();
    c.beginPath();
    c.rect(20, m.height - 150, 1360, 130);
    c.clip();
    c.strokeStyle = 'rgba(0,240,255,0.12)';
    c.lineWidth = 1;
    for (let i = -8; i <= 8; i++) {
      c.beginPath();
      c.moveTo(700 + i * 70, m.height - 150);
      c.lineTo(700 + i * 170, m.height);
      c.stroke();
    }
    for (let r = 0; r < 6; r++) {
      const f = ((r / 6) + u) % 1;
      const gy = m.height - 150 + f * f * 150;
      c.beginPath();
      c.moveTo(20, gy);
      c.lineTo(1380, gy);
      c.stroke();
    }
    c.restore();

    const ch = 28;
    const pts = [
      [18 + ch, 18], [1382 - ch, 18], [1382, 18 + ch], [1382, m.height - 18 - ch],
      [1382 - ch, m.height - 18], [18 + ch, m.height - 18], [18, m.height - 18 - ch], [18, 18 + ch],
    ];
    c.save();
    c.beginPath();
    c.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
    c.closePath();
    c.strokeStyle = 'rgba(0,240,255,0.34)';
    c.lineWidth = 2;
    c.stroke();
    c.restore();

    traceBorderLight(c, pts, u, cyan, 1, 0, 26, 11, 3.6);
    traceBorderLight(c, pts, u, magenta, -1, 0.5, 26, 11, 3.6);

    rect(56, 46, 12, 34, cyan, 2);
    fitText('VPS 剩余价值', 82, 74, { size: 32, color: ink, weight: 700, max: 360 });

    fitText(`交易日 · ${fmtDate(d.v.trade)}`, 1344, 72, { size: 18, color: magenta, weight: 600, family: MONO, align: 'right', max: 180 });
    line(56, 100, 1344, 100, 'rgba(0,240,255,0.22)', 1.2);

    fitText('剩余价值 · CNY', 56, 148, { size: 20, color: cyan, family: MONO, max: 460 });
    fitText(fmtCny(d.r.value), 52, 236, { size: 84, color: ink, weight: 700, family: MONO, max: 760 });
    fitText(`${fmtNum(d.r.original)} ${d.v.currency}`, 56, 276, { size: 22, color: muted, family: MONO, max: 520 });

    fitText('剩余天数', 1344, 148, { size: 20, color: magenta, family: MONO, align: 'right', max: 380 });
    fitText(`${d.r.left ?? '—'} 天`, 1344, 228, { size: 60, color: cyan, weight: 700, family: MONO, align: 'right', max: 380 });
    fitText(`/ ${d.r.days ?? '—'} 天 · ${d.pct}`, 1344, 274, { size: 21, color: muted, family: MONO, align: 'right', max: 380 });

    const barSegs = 36, gap = 6, barW = 1288, segW = (barW - (barSegs - 1) * gap) / barSegs;
    const filled = Math.round(barSegs * d.progress);
    const wavePos = ((u * 2) % 1) * Math.max(1, filled);
    for (let i = 0; i < barSegs; i++) {
      const bx = 56 + i * (segW + gap);
      const isOn = i < filled;
      const boost = isOn ? Math.max(0, 1 - Math.abs(i - wavePos) / 3.5) : 0;
      const col = !isOn ? '#171a33' : boost > 0.4 ? '#c4fcff' : i > barSegs * 0.65 ? magenta : cyan;
      rect(bx, 304, segW, 13, col, 2);
    }

    d.meta.forEach(([label, val], i) => {
      const x = 56 + i * 324;
      fitText(label, x, 360, { size: 19, color: muted, family: MONO, max: 300 });
      fitText(val, x, 398, { size: 24, color: ink, weight: 600, family: MONO, max: 304 });
    });

    if (d.hasFees) {
      line(56, 428, 1344, 428, 'rgba(0,240,255,0.18)', 1);
      fitText('附加费用', 56, 466, { size: 20, color: cyan, family: MONO, max: 160 });
      d.fees.forEach((fee, i) => {
        const y = 466 + i * 42;
        fitText(fee.name || '其他费用', 230, y, { size: 22, color: ink, max: 440 });
        fitText(`${fmtNum(fee.amount)} ${fee.currency} · 折合 ${fmtCny(fee.value)}`, 1344, y, { size: 20, color: muted, family: MONO, align: 'right', max: 560 });
      });
    }

    rect(56, m.quoteTop, 1288, 166, 'rgba(13,18,40,0.86)', 10, 'rgba(0,240,255,0.42)', 1.5);
    drawEquation(ctx, d, {
      left: 92, right: 1308,
      labelY: m.quoteTop + 44, valY: m.quoteTop + 114, subY: m.quoteTop + 148,
      ink, muted, pos: magenta, neg: '#2dd4bf', finalColor: yellow,
      termSize: 44, finalSize: 66, family: SANS, numFamily: MONO,
      mediatorPill: { size: 16, color: yellow, fill: 'rgba(245,230,66,0.12)', stroke: 'rgba(245,230,66,0.38)', h: 26, padX: 12, family: MONO },
    });

    line(56, m.footerY, 1344, m.footerY, 'rgba(0,240,255,0.18)', 1);
    d.rateNotes.forEach((n, i) => fitText(n, 56, m.footerY + 34 + i * 30, { size: 17, color: muted, family: MONO, max: 820 }));
    signature(brand, 1344, m.footerY + 34 + (Math.max(1, d.rateNotes.length) - 1) * 30, muted, MONO);
  },
};

export const auroraCard = {
  measure(d) {
    const feeH = d.hasFees ? 50 + d.fees.length * 42 : 0;
    const rateH = Math.max(1, d.rateNotes.length) * 30;
    const quoteTop = 456 + feeH;
    const footerY = quoteTop + 190;
    return { width: 1400, height: footerY + rateH + 86, feeH, quoteTop, footerY };
  },
  draw(c, d, brand, u) {
    const m = this.measure(d);
    const ctx = createHelpers(c, m.width);
    const { fitText, rect, line, signature, oval } = ctx;
    const t = u * TAU;

    rect(0, 0, 1400, m.height, '#e9f1ff');
    const blobs = [
      [340, 270, 520, 'rgba(59,130,246,0.52)'],
      [1300, 210, 540, 'rgba(139,92,246,0.50)'],
      [980, m.height - 40, 540, 'rgba(16,185,129,0.42)'],
      [88, m.height - 160, 460, 'rgba(236,72,153,0.36)'],
    ];
    for (const [bx, by, br, col] of blobs) {
      const g = c.createRadialGradient(bx, by, 10, bx, by, br);
      g.addColorStop(0, col);
      g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g;
      c.fillRect(0, 0, 1400, m.height);
    }

    c.save();
    c.shadowColor = 'rgba(30,58,138,0.12)';
    c.shadowBlur = 28;
    c.shadowOffsetY = 8;
    rect(28, 28, 1344, m.height - 56, 'rgba(255,255,255,0.72)', 26);
    c.restore();

    const sx = 700 + 700 * cos(t), sy = m.height / 2 + 360 * sin(t);
    const rim = c.createLinearGradient(sx - 420, sy - 320, sx + 420, sy + 320);
    rim.addColorStop(0, 'rgba(255,255,255,0.98)');
    rim.addColorStop(0.32, 'rgba(99,102,241,0.72)');
    rim.addColorStop(0.66, 'rgba(20,184,166,0.68)');
    rim.addColorStop(1, 'rgba(255,255,255,0.98)');
    rect(28, 28, 1344, m.height - 56, null, 26, rim, 2.6);

    const ink = '#0f172a', muted = '#475569', indigo = '#4f46e5';

    const pulse = 0.5 + 0.5 * sin(2 * t);
    oval(80, 74, 14 + 3 * pulse, 14 + 3 * pulse, 'rgba(99,102,241,0.16)');
    oval(80, 74, 11, 11, 'rgba(255,255,255,0.8)', indigo, 2);
    oval(80, 74, 4.5, 4.5, indigo);
    fitText('VPS 剩余价值', 108, 84, { size: 30, color: ink, weight: 700, max: 420 });
    line(68, 114, 1332, 114, 'rgba(99,102,241,0.16)', 1.2);

    fitText('剩余价值 · CNY', 68, 162, { size: 22, color: muted, max: 460 });
    fitText(fmtCny(d.r.value), 64, 248, { size: 84, color: ink, weight: 700, max: 780 });
    fitText(`${fmtNum(d.r.original)} ${d.v.currency}`, 68, 286, { size: 22, color: muted, max: 500 });

    fitText('剩余天数', 1332, 162, { size: 22, color: muted, align: 'right', max: 320 });
    fitText(`${d.r.left ?? '—'} 天`, 1332, 238, { size: 58, color: indigo, weight: 700, align: 'right', max: 360 });
    fitText(`/ ${d.r.days ?? '—'} 天 · ${d.pct}`, 1332, 282, { size: 21, color: muted, align: 'right', max: 360 });

    rect(68, 308, 1264, 10, 'rgba(99,102,241,0.14)', 5);
    const fillFrac = d.progress;
    if (fillFrac > 0) {
      const fw = Math.max(10, 1264 * fillFrac);
      const pg = c.createLinearGradient(68, 0, 1332, 0);
      pg.addColorStop(0, '#38bdf8');
      pg.addColorStop(0.5, '#6366f1');
      pg.addColorStop(1, '#ec4899');
      rect(68, 308, fw, 10, pg, 5);
      c.save();
      c.beginPath();
      c.roundRect(68, 308, fw, 10, 5);
      c.clip();
      const gx = 68 - 180 + (fw + 360) * ((u * 2) % 1);
      const sg = c.createLinearGradient(gx, 0, gx + 180, 0);
      sg.addColorStop(0, 'rgba(255,255,255,0)');
      sg.addColorStop(0.5, 'rgba(255,255,255,0.75)');
      sg.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = sg;
      c.fillRect(gx, 308, 180, 10);
      c.restore();
      oval(68 + fw, 313, 7, 7, '#ffffff', indigo, 2.4);
    }

    d.meta.forEach(([label, val], i) => {
      const x = 68 + i * 320;
      rect(x, 340, 304, 84, 'rgba(255,255,255,0.66)', 14, 'rgba(255,255,255,0.96)', 1.4);
      fitText(label, x + 20, 370, { size: 18, color: muted, max: 264 });
      fitText(val, x + 20, 406, { size: 24, color: ink, weight: 600, max: 264 });
    });

    if (d.hasFees) {
      const fy = 446;
      fitText('其他费用', 68, fy + 22, { size: 20, color: indigo, weight: 600, max: 160 });
      d.fees.forEach((fee, i) => {
        const y = fy + 22 + i * 42;
        fitText(fee.name || '其他费用', 236, y, { size: 21, color: ink, max: 440 });
        fitText(`${fmtNum(fee.amount)} ${fee.currency} · 折合 ${fmtCny(fee.value)}`, 1332, y, { size: 20, color: muted, align: 'right', max: 560 });
      });
    }

    rect(68, m.quoteTop, 1264, 166, 'rgba(255,255,255,0.72)', 18, 'rgba(255,255,255,0.98)', 1.8);
    drawEquation(ctx, d, {
      left: 104, right: 1296,
      labelY: m.quoteTop + 44, valY: m.quoteTop + 114, subY: m.quoteTop + 148,
      ink, muted, pos: '#dc2626', neg: '#059669', finalColor: indigo,
      termSize: 44, finalSize: 68,
      mediatorPill: { size: 16, color: indigo, fill: 'rgba(99,102,241,0.12)', stroke: 'rgba(99,102,241,0.28)', h: 28, padX: 12 },
    });

    line(68, m.footerY, 1332, m.footerY, 'rgba(99,102,241,0.15)', 1);
    d.rateNotes.forEach((n, i) => fitText(n, 68, m.footerY + 36 + i * 30, { size: 17, color: muted, max: 820 }));
    signature(brand, 1332, m.footerY + 36 + (Math.max(1, d.rateNotes.length) - 1) * 30, muted);
  },
};

export const DIGITAL_CARDS = {
  terminal: terminalCard,
  cyber: cyberCard,
  aurora: auroraCard,
};
