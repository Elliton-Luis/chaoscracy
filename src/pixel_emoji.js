// Emoji redesenhado em poucos pixels, para combinar com a tela da urna.
import { createCanvas } from './textures.js';

const PIXELS = 24;
const FONT_SIZE = 20;
const MIN_ALPHA = 110;
const cache = new Map();

export function createPixelEmojiDataURL(emoji) {
  if (cache.has(emoji)) return cache.get(emoji);
  const canvas = createCanvas(PIXELS, PIXELS);
  const ctx = canvas.getContext('2d');
  ctx.font = `${FONT_SIZE}px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(emoji, PIXELS / 2, PIXELS / 2 + 1);
  const image = ctx.getImageData(0, 0, PIXELS, PIXELS);
  for (let i = 3; i < image.data.length; i += 4) image.data[i] = image.data[i] < MIN_ALPHA ? 0 : 255;
  ctx.putImageData(image, 0, 0);
  const url = canvas.toDataURL();
  cache.set(emoji, url);
  return url;
}

export function createPixelEmoji(emoji, className) {
  const image = document.createElement('img');
  image.className = className;
  image.src = createPixelEmojiDataURL(emoji);
  image.alt = '';
  return image;
}
