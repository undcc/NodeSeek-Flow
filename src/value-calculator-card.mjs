import { SHARE_BRAND_DATA_URL } from './post-share-brand.mjs';
import { buildCardModel } from './value-calculator-card-styles.mjs';
import { CLASSIC_CARDS } from './value-calculator-selected-styles.mjs';
import { DIGITAL_CARDS } from './value-calculator-digital-styles.mjs';
import { GRAPHIC_CARDS } from './value-calculator-graphic-styles.mjs';
import { encodeAnimatedGif } from './value-calculator-gif.mjs';

const gifTarget = 1_000_000;
const renderers = { ...CLASSIC_CARDS, ...DIGITAL_CARDS, ...GRAPHIC_CARDS };
let brand;

export async function createCard(values, result, notes, style) {
  if (!brand) {
    brand = new Image();
    brand.src = SHARE_BRAND_DATA_URL;
  }
  await Promise.all([brand.decode(), document.fonts.ready]);
  const model = buildCardModel(values, result, notes);
  const renderer = renderers[style];
  const {width, height} = renderer.measure(model);
  const {duration = 4800, frames = 58} = renderer;
  const draw = (ctx, phase) => {
    ctx.save();
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.scale(ctx.canvas.width / width, ctx.canvas.height / height);
    renderer.draw(ctx, model, brand, phase);
    ctx.restore();
  };
  // Attached and detached canvases can resolve text metrics differently.
  let still;
  const staticFrame = () => {
    if (still) return still;
    const frame = document.createElement('canvas');
    frame.width = width;
    frame.height = height;
    draw(frame.getContext('2d', {willReadFrequently:true}), 0);
    still = frame;
    return frame;
  };
  return {
    width, height, duration, draw, staticFrame,
    async encode(animated, signal) {
      if (animated) {
        const canvas = document.createElement('canvas');
        // Retain the timing and full resolution unless an unusually long quote exceeds the budget.
        let best;
        for (const size of [width, 1120, 840]) {
          signal.throwIfAborted();
          canvas.width = size;
          canvas.height = Math.round(height * size / width);
          const gif = await encodeAnimatedGif(canvas, draw, signal, {duration, frames});
          if (gif.size < gifTarget) return gif;
          if (!best || gif.size < best.size) best = gif;
        }
        return best;
      }
      return new Promise((resolve, reject) => {
        staticFrame().toBlob(blob => blob ? resolve(blob) : reject(Error('PNG export failed')), 'image/png');
      });
    }
  };
}
