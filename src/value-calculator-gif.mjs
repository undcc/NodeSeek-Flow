// Minimal deterministic GIF89a encoder with median-cut 256-color quantization
// and dirty-rectangle sub-frame encoding for seamless infinite loops.

function buildPalette(rgbaBuffers, maxColors = 256) {
  const hist = new Map();
  for (const buf of rgbaBuffers) {
    const stride = buf.length > 1800000 ? 16 : 4;
    for (let i = 0; i < buf.length; i += stride) {
      const a = buf[i + 3];
      if (a < 16) continue;
      const r = buf[i];
      const g = buf[i + 1];
      const b = buf[i + 2];
      const key = (r << 16) | (g << 8) | b;
      hist.set(key, (hist.get(key) || 0) + 1);
    }
  }

  const buckets = [];
  const entries = [];
  for (const [key, count] of hist.entries()) {
    entries.push({
      r: (key >> 16) & 255,
      g: (key >> 8) & 255,
      b: key & 255,
      count,
    });
  }

  if (entries.length === 0) {
    return Array.from({ length: maxColors }, () => [255, 255, 255]);
  }

  // Preserve flat fills, paper grain and hairlines before quantizing gradients.
  entries.sort((a, b) => b.count - a.count);
  const anchors = entries.splice(0, Math.min(24, entries.length - 1));
  function makeBox(list) {
    let rMin = 255, rMax = 0, gMin = 255, gMax = 0, bMin = 255, bMax = 0, total = 0;
    for (const e of list) {
      if (e.r < rMin) rMin = e.r;
      if (e.r > rMax) rMax = e.r;
      if (e.g < gMin) gMin = e.g;
      if (e.g > gMax) gMax = e.g;
      if (e.b < bMin) bMin = e.b;
      if (e.b > bMax) bMax = e.b;
      total += e.count;
    }
    const rRange = rMax - rMin;
    const gRange = gMax - gMin;
    const bRange = bMax - bMin;
    const maxRange = Math.max(rRange, gRange, bRange);
    return { list, rRange, gRange, bRange, maxRange, total };
  }

  buckets.push(makeBox(entries));
  while (buckets.length + anchors.length < maxColors) {
    let bestIdx = -1;
    let bestScore = -1;
    for (let i = 0; i < buckets.length; i++) {
      const box = buckets[i];
      if (box.list.length <= 1 || box.maxRange === 0) continue;
      const score = box.maxRange * Math.log2(box.total + 2);
      if (score > bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }
    if (bestIdx < 0) break;
    const box = buckets.splice(bestIdx, 1)[0];
    const ch = box.rRange >= box.gRange && box.rRange >= box.bRange
      ? 'r'
      : box.gRange >= box.bRange
        ? 'g'
        : 'b';
    box.list.sort((a, b) => a[ch] - b[ch]);
    let half = box.total / 2;
    let acc = 0;
    let split = 1;
    for (let i = 0; i < box.list.length - 1; i++) {
      acc += box.list[i].count;
      if (acc >= half) {
        split = i + 1;
        break;
      }
    }
    buckets.push(makeBox(box.list.slice(0, split)));
    buckets.push(makeBox(box.list.slice(split)));
  }

  const palette = buckets.map(box => {
    let r = 0, g = 0, b = 0, total = 0;
    for (const e of box.list) {
      r += e.r * e.count;
      g += e.g * e.count;
      b += e.b * e.count;
      total += e.count;
    }
    return [
      Math.min(255, Math.round(r / total)),
      Math.min(255, Math.round(g / total)),
      Math.min(255, Math.round(b / total)),
    ];
  });
  for (const {r, g, b} of anchors) palette.push([r, g, b]);
  while (palette.length < maxColors) palette.push(palette[0] || [0, 0, 0]);
  return palette;
}

function makeColorMapper(palette) {
  const cache = new Uint8Array(1 << 24); // RGB key, value = opaque palette index + 1
  const n = palette.length;
  const pr = new Int32Array(n);
  const pg = new Int32Array(n);
  const pb = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    pr[i] = palette[i][0];
    pg[i] = palette[i][1];
    pb[i] = palette[i][2];
  }
  return function mapRgba(rgba) {
    const count = rgba.length >> 2;
    const out = new Uint8Array(count);
    for (let i = 0, p = 0; i < count; i++, p += 4) {
      if (rgba[p + 3] < 128) { out[i] = 255; continue; }
      const r = rgba[p];
      const g = rgba[p + 1];
      const b = rgba[p + 2];
      const key = (r << 16) | (g << 8) | b;
      let idx = cache[key];
      if (idx === 0) {
        let best = 0;
        let bestDist = 1e9;
        for (let k = 0; k < n; k++) {
          const dr = r - pr[k];
          const dg = g - pg[k];
          const db = b - pb[k];
          const d = dr * dr * 2 + dg * dg * 4 + db * db;
          if (d < bestDist) {
            bestDist = d;
            best = k;
            if (d === 0) break;
          }
        }
        idx = best + 1;
        cache[key] = idx;
      }
      out[i] = idx - 1;
    }
    return out;
  };
}

function lzwEncode(indices, minCodeSize, deferClear = false) {
  const clearCode = 1 << minCodeSize;
  const eoiCode = clearCode + 1;
  const maxTable = 4096;
  const chunks = [];
  let block = new Uint8Array(256);
  let blockLen = 0;
  let bitBuf = 0;
  let bitCount = 0;

  const flushBlock = () => {
    if (blockLen === 0) return;
    const out = new Uint8Array(blockLen + 1);
    out[0] = blockLen;
    out.set(block.subarray(0, blockLen), 1);
    chunks.push(out);
    blockLen = 0;
  };

  const emitCode = (code, size) => {
    bitBuf |= code << bitCount;
    bitCount += size;
    while (bitCount >= 8) {
      block[blockLen++] = bitBuf & 0xff;
      bitBuf >>= 8;
      bitCount -= 8;
      if (blockLen === 255) flushBlock();
    }
  };

  let codeSize = minCodeSize + 1;
  let nextCode = eoiCode + 1;
  const tableKeys = new Int32Array(8192);
  const tableVals = new Int16Array(8192);
  const transparentNext = new Uint16Array(maxTable);
  let start = 0, checkpoint = 0, windowSize = 0, minSpan = 0;
  tableKeys.fill(-1);

  const resetTable = () => {
    tableKeys.fill(-1);
    transparentNext.fill(0);
    codeSize = minCodeSize + 1;
    nextCode = eoiCode + 1;
  };

  emitCode(clearCode, codeSize);
  let prefix = indices[0];
  for (let i = 1; i < indices.length; i++) {
    const k = indices[i];
    // Most delta pixels are transparent. Avoid hashing long runs of them.
    if (!k && transparentNext[prefix]) {
      prefix = transparentNext[prefix];
      continue;
    }
    const key = (prefix << 8) | k;
    let slot = Math.imul(key, 2654435761) >>> 19;
    let found = -1;
    while (tableKeys[slot] !== -1) {
      if (tableKeys[slot] === key) {
        found = tableVals[slot];
        break;
      }
      slot = (slot + 1) & 8191;
    }
    if (found !== -1) {
      prefix = found;
    } else {
      emitCode(prefix, codeSize);
      if (nextCode < maxTable) {
        if (!k) transparentNext[prefix] = nextCode;
        tableKeys[slot] = key;
        tableVals[slot] = nextCode++;
        if (nextCode > (1 << codeSize) && codeSize < 12) codeSize++;
      } else {
        // A full GIF dictionary can still encode repeating textures efficiently.
        // Clear it once the last 64 codes cover too few pixels.
        if (deferClear && !checkpoint) {
          checkpoint = i;
          minSpan = (i - start) * 64 * 0.65 / (maxTable - eoiCode - 1);
        }
        if (!deferClear || ++windowSize === 64) {
          if (!deferClear || i - checkpoint < minSpan) {
            emitCode(clearCode, codeSize);
            resetTable();
            start = i;
            checkpoint = 0;
          } else {
            checkpoint = i;
          }
          windowSize = 0;
        }
      }
      prefix = k;
    }
  }
  emitCode(prefix, codeSize);
  if (nextCode === (1 << codeSize) && codeSize < 12) codeSize++;
  emitCode(eoiCode, codeSize);
  if (bitCount > 0) {
    block[blockLen++] = bitBuf & 0xff;
    if (blockLen === 255) flushBlock();
  }
  flushBlock();

  let total = 2; // minCodeSize + block terminator 0x00
  for (const c of chunks) total += c.length;
  const out = new Uint8Array(total);
  out[0] = minCodeSize;
  let off = 1;
  for (const c of chunks) {
    out.set(c, off);
    off += c.length;
  }
  out[off] = 0;
  return out;
}

function interlace(pixels, width, height) {
  const rows = new Uint8Array(pixels.length);
  let offset = 0;
  for (const [first, step] of [[0, 8], [4, 8], [2, 4], [1, 2]]) {
    for (let y = first; y < height; y += step) {
      rows.set(pixels.subarray(y * width, (y + 1) * width), offset);
      offset += width;
    }
  }
  return rows;
}

// Disposal 1 allows either repeating an unchanged pixel or leaving it transparent.
function compressFrame(previous, current, width, [fx, fy, fw, fh], color) {
  const sparse = new Uint8Array(fw * fh);
  const solid = previous && new Uint8Array(sparse.length);
  const joined = previous && new Uint8Array(sparse.length);
  let highest = 0;
  for (let y = 0; y < fh; y++) {
    const start = (fy + y) * width + fx;
    let last = -1;
    for (let x = 0; x < fw; x++) {
      const p = start + x, dest = y * fw + x;
      if (previous && previous[p] === current[p]) {
        if (x && current[p] === current[p - 1]) solid[dest] = solid[dest - 1];
        continue;
      }
      const index = color(current[p]);
      sparse[dest] = index;
      highest = Math.max(highest, index);
      if (previous) {
        solid[dest] = joined[dest] = index;
        // Bridge short gaps in moving gradients without redrawing entire rows.
        if (last >= 0 && x - last <= 7) {
          for (let k = 1; k < x - last; k++) joined[dest - k] = color(current[p - k]);
        }
        last = x;
      }
    }
  }
  const bits = Math.max(2, Math.ceil(Math.log2(highest + 1)));
  let best = sparse, data = lzwEncode(sparse, bits);
  const tryEncoding = (pixels, size, deferClear) => {
    const candidate = lzwEncode(pixels, size, deferClear);
    if (candidate.length < data.length) {
      data = candidate;
      best = pixels;
    }
  };
  if (previous) {
    tryEncoding(solid, 8, false);
    tryEncoding(joined, 8, true);
  }
  if (fh >= 8) {
    const rows = interlace(best, fw, fh);
    tryEncoding(rows, data[0], true);
    if (!previous) tryEncoding(rows, data[0], false);
    if (best === rows) return {data, flags: 0x40};
  }
  return {data, flags: 0};
}

export function diffRect(prev, next, width, height) {
  if (!prev) return [0, 0, width, height];
  let x0 = width, y0 = height, x1 = -1, y1 = -1;
  for (let y = 0; y < height; y++) {
    const rowOff = y * width;
    for (let x = 0; x < width; x++) {
      if (prev[rowOff + x] !== next[rowOff + x]) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < x0) return null;
  return [x0, y0, x1 - x0 + 1, y1 - y0 + 1];
}

export async function encodeAnimatedGif(canvas, draw, signal, {duration, frames: frameCount}) {
  const { width, height } = canvas;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const loop = 0;
  const frame = i => {
    signal.throwIfAborted();
    draw(ctx, i / frameCount);
    return ctx.getImageData(0, 0, width, height).data;
  };

  const samples = [];
  for (let i = 0; i < 6; i++) {
    const data = frame(Math.floor(i * frameCount / 6));
    const sample = new Uint8Array(Math.ceil(data.length / 36) * 4);
    for (let p = i * 4, j = 0; p < data.length; p += 36, j += 4) {
      sample[j] = data[p];
      sample[j+1] = data[p+1];
      sample[j+2] = data[p+2];
      sample[j+3] = data[p+3];
    }
    samples.push(sample);
    await new Promise(resolve => setTimeout(resolve, 0));
  }
  const palette = buildPalette(samples, 255);
  const mapRgba = makeColorMapper(palette);
  palette.push([255, 255, 255]);
  const parts = [];

  // Header + Logical Screen Descriptor (Global Color Table 256 colors)
  const header = new Uint8Array(13);
  header.set([0x47, 0x49, 0x46, 0x38, 0x39, 0x61], 0); // GIF89a
  header[6] = width & 0xff;
  header[7] = (width >> 8) & 0xff;
  header[8] = height & 0xff;
  header[9] = (height >> 8) & 0xff;
  header[10] = 0xf7; // GCT flag=1, color res=7, sort=0, size=7 (256 colors)
  header[11] = 0;
  header[12] = 0;
  parts.push(header);

  // Give moving colors the lowest indices so small deltas can use shorter codes.
  // Index 0 is transparent. RGB values and nearest-color choices stay unchanged.
  const gct = new Uint8Array(768);
  gct.set(palette[255]);
  const remap = new Uint8Array(256);
  let nextIndex = 1;
  const color = index => {
    if (index === 255) return 0;
    if (!remap[index]) {
      gct.set(palette[index], nextIndex * 3);
      remap[index] = nextIndex++;
    }
    return remap[index];
  };
  parts.push(gct);

  // NETSCAPE2.0 Infinite Loop Application Extension
  parts.push(new Uint8Array([
    0x21, 0xff, 0x0b,
    0x4e, 0x45, 0x54, 0x53, 0x43, 0x41, 0x50, 0x45, 0x32, 0x2e, 0x30,
    0x03, 0x01, loop & 0xff, (loop >> 8) & 0xff, 0x00,
  ]));

  // Round absolute timestamps so centisecond delays add up to the intended loop.
  let previous = null, control, first;
  const timestamp = i => Math.round(i * duration / (10 * frameCount));
  for (let i = 0; i < frameCount; i++) {
    const indexed = mapRgba(frame(i));
    const delayCs = timestamp(i + 1) - timestamp(i);
    const bounds = diffRect(previous, indexed, width, height);
    if (!bounds) {
      const held = control[4] + (control[5] << 8) + delayCs;
      control[4] = held & 0xff;
      control[5] = held >> 8;
      await new Promise(resolve => setTimeout(resolve, 0));
      continue;
    }
    const [fx, fy, fw, fh] = bounds;
    control = new Uint8Array([
      0x21, 0xf9, 0x04, 0x05,
      delayCs & 0xff, (delayCs >> 8) & 0xff,
      0x00, 0x00,
    ]);
    parts.push(control);

    // Image Descriptor
    const descriptor = new Uint8Array([
      0x2c,
      fx & 0xff, (fx >> 8) & 0xff,
      fy & 0xff, (fy >> 8) & 0xff,
      fw & 0xff, (fw >> 8) & 0xff,
      fh & 0xff, (fh >> 8) & 0xff,
      0x00,
    ]);
    parts.push(descriptor);
    if (previous) {
      const {data, flags} = compressFrame(previous, indexed, width, bounds, color);
      descriptor[9] = flags;
      parts.push(data);
    } else {
      // Reserve the first frame until the animated colors have been assigned.
      first = {indexed, bounds, descriptor, slot: parts.length};
      parts.push(null);
    }
    previous = indexed;
    if (i % 2 === 0) {
      await new Promise(resolve => setTimeout(resolve, 0));
    }
  }

  signal.throwIfAborted();
  const {data, flags} = compressFrame(null, first.indexed, width, first.bounds, color);
  first.descriptor[9] = flags;
  parts[first.slot] = data;
  parts.push(new Uint8Array([0x3b])); // GIF Trailer

  return new Blob(parts, { type: 'image/gif' });
}
