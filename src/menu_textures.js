// Texturas pequenas da urna do menu, com semente fixa, entregues em variáveis CSS.
// Só clareiam ou escurecem: a cor de base vem das variáveis --urna-* do CSS.
import { createCanvas, mulberry32 } from './textures.js';

const PLASTIC = { size: 64, seed: 1401, grain: 0.05, specks: 90, speckStrength: 0.12 };
const SCREEN = { size: 32, seed: 1402, grain: 0.03, lineGap: 2, lineShade: 0.035 };

function shadePixel(ctx, x, y, strength) {
  const channel = strength > 0 ? 255 : 0;
  ctx.fillStyle = `rgba(${channel}, ${channel}, ${channel}, ${Math.abs(strength)})`;
  ctx.fillRect(x, y, 1, 1);
}

function drawGrain(ctx, size, rand, grain) {
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) shadePixel(ctx, x, y, (rand() - 0.5) * 2 * grain);
  }
}

function createPlasticCanvas() {
  const { size, seed, grain, specks, speckStrength } = PLASTIC;
  const canvas = createCanvas(size, size);
  const ctx = canvas.getContext('2d');
  const rand = mulberry32(seed);
  drawGrain(ctx, size, rand, grain);
  for (let i = 0; i < specks; i++) {
    const strength = rand() < 0.5 ? speckStrength : -speckStrength / 2;
    shadePixel(ctx, Math.floor(rand() * size), Math.floor(rand() * size), strength);
  }
  return canvas;
}

function createScreenCanvas() {
  const { size, seed, grain, lineGap, lineShade } = SCREEN;
  const canvas = createCanvas(size, size);
  const ctx = canvas.getContext('2d');
  drawGrain(ctx, size, mulberry32(seed), grain);
  ctx.fillStyle = `rgba(0, 0, 0, ${lineShade})`;
  for (let y = 0; y < size; y += lineGap) ctx.fillRect(0, y, size, 1);
  return canvas;
}

export function applyMenuTextures(elements) {
  const plastic = `url(${createPlasticCanvas().toDataURL()})`;
  const screen = `url(${createScreenCanvas().toDataURL()})`;
  for (const element of elements) {
    element.style.setProperty('--urna-plastic-texture', plastic);
    element.style.setProperty('--urna-screen-texture', screen);
  }
}
