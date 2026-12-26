// Gerador procedural de texturas retrô (PS1 / Quake) em 128x128 com NearestFilter + mipmaps
// e sprites 2.5D em perspectiva para a arma em primeira pessoa.
// Zero dependências externas e carregamento instantâneo.

import * as THREE from 'three';
import { BASE_WEAPON_ART } from './base_weapon_art.js';
import { ODD_WEAPON_ART } from './odd_weapon_art.js';
import { drawGoldenSword } from './golden_sword.js';
import { COSMETICS } from './config.js';
import { drawHairstyleIcon } from './hairstyle_icons.js';
import { pantsDetailColor, paintOutfit, pieceHex } from './piece_colors.js';
import { mulberry32 } from './seeded_random.js';
import { isStubble, stubbleColor, stubbleOpacity } from './stubble.js';
import { cleftShadeHex } from './cosmetic_accessories.js';

export { mulberry32 };

export function createCanvas(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas;
}

export function configureRetroTexture(canvas, repeatX = 1, repeatY = 1) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function addGrain(ctx, w, h, seed, amount = 18) {
  const rand = mulberry32(seed);
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] === 0) continue;
    const n = (rand() - 0.5) * amount * 2;
    d[i] = Math.max(0, Math.min(255, d[i] + n));
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n));
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n));
  }
  ctx.putImageData(img, 0, 0);
}

// Textura 128x128: Concreto bege-areia envelhecido com juntas bem marcadas
function createConcreteWallCanvas() {
  const s = 128;
  const c = createCanvas(s, s);
  const ctx = c.getContext('2d');
  const rand = mulberry32(101);

  ctx.fillStyle = '#a29e96';
  ctx.fillRect(0, 0, s, s);

  const rows = 4;
  const rowH = s / rows;
  for (let r = 0; r < rows; r++) {
    const y = r * rowH;
    const offset = (r % 2) * 32;
    for (let x = -32; x < s; x += 64) {
      const shade = 152 + Math.floor(rand() * 18);
      ctx.fillStyle = `rgb(${shade}, ${shade - 4}, ${shade - 10})`;
      ctx.fillRect(x + offset + 2, y + 2, 60, rowH - 3);
    }
    ctx.fillStyle = '#625e57';
    ctx.fillRect(0, y, s, 2);
  }

  const grad = ctx.createLinearGradient(0, s - 34, 0, s);
  grad.addColorStop(0, 'rgba(35,30,22,0)');
  grad.addColorStop(1, 'rgba(28,24,18,0.58)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, s - 34, s, 34);

  for (let i = 0; i < 18; i++) {
    ctx.fillStyle = `rgba(48, 42, 32, ${0.12 + rand() * 0.18})`;
    ctx.fillRect(Math.floor(rand() * s), Math.floor(rand() * s), 6 + rand() * 14, 4 + rand() * 12);
  }

  addGrain(ctx, s, s, 102, 16);
  return c;
}

// Textura 128x128: Piso de asfalto/ardósia escuro para alto contraste com paredes e inimigos
function createFloorCanvas() {
  const s = 128;
  const c = createCanvas(s, s);
  const ctx = c.getContext('2d');
  const rand = mulberry32(202);

  ctx.fillStyle = '#56657c';
  ctx.fillRect(0, 0, s, s);

  const half = s / 2;
  for (let gx = 0; gx < 2; gx++) {
    for (let gy = 0; gy < 2; gy++) {
      const v = 98 + Math.floor(rand() * 14);
      ctx.fillStyle = `rgb(${v}, ${v + 13}, ${v + 34})`;
      ctx.fillRect(gx * half + 2, gy * half + 2, half - 4, half - 4);
    }
  }

  ctx.fillStyle = '#414d63';
  ctx.fillRect(0, 0, s, 2);
  ctx.fillRect(0, half, s, 2);
  ctx.fillRect(0, 0, 2, s);
  ctx.fillRect(half, 0, 2, s);

  for (let i = 0; i < 16; i++) {
    ctx.fillStyle = `rgba(48, 60, 88, ${0.14 + rand() * 0.18})`;
    ctx.fillRect(Math.floor(rand() * s), Math.floor(rand() * s), 8 + rand() * 16, 6 + rand() * 14);
  }

  addGrain(ctx, s, s, 203, 14);
  return c;
}

// Textura 128x128: Container / caixa metálica verde-oliva militar com rebites e detalhes amarelos
function createMetalCrateCanvas() {
  const s = 128;
  const c = createCanvas(s, s);
  const ctx = c.getContext('2d');
  const rand = mulberry32(303);

  ctx.fillStyle = '#366158';
  ctx.fillRect(0, 0, s, s);

  ctx.fillStyle = '#23413b';
  ctx.fillRect(0, 0, s, 10);
  ctx.fillRect(0, s - 10, s, 10);
  ctx.fillRect(0, 0, 10, s);
  ctx.fillRect(s - 10, 0, 10, s);

  ctx.fillStyle = '#477a6f';
  ctx.fillRect(14, 14, s - 28, s - 28);

  // Ripas horizontais de container
  ctx.fillStyle = '#2e524a';
  for (let y = 26; y < s - 22; y += 18) {
    ctx.fillRect(14, y, s - 28, 6);
  }

  // Faixa âmbar complementar de carga tática
  ctx.fillStyle = '#eab308';
  ctx.fillRect(16, 56, 36, 10);

  // Rebites claros
  ctx.fillStyle = '#b4cdc7';
  for (const rx of [16, 38, 90, 112]) {
    for (const ry of [4, s - 7]) {
      ctx.fillRect(rx, ry, 3, 3);
    }
  }

  ctx.fillStyle = 'rgba(220, 235, 215, 0.22)';
  ctx.fillRect(10, 10, s - 20, 2);
  ctx.fillRect(10, 10, 2, s - 20);

  addGrain(ctx, s, s, 304, 16);
  return c;
}

// Faixa zebrada em tons de cinza: acompanha a tinta do mapa
function drawGrayHazardStripe(ctx, s) {
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, s - 18, s, 12);
  ctx.fillStyle = '#4a4a4a';
  for (let x = -16; x < s + 16; x += 16) {
    ctx.beginPath();
    ctx.moveTo(x, s - 6);
    ctx.lineTo(x + 8, s - 6);
    ctx.lineTo(x + 14, s - 18);
    ctx.lineTo(x + 6, s - 18);
    ctx.closePath();
    ctx.fill();
  }
}

// Textura 128x128: Metal pintado claro e neutro; cada mapa o tinge com a sua cor de destaque
function createRustMetalCanvas() {
  const s = 128;
  const c = createCanvas(s, s);
  const ctx = c.getContext('2d');
  const rand = mulberry32(404);

  ctx.fillStyle = '#e4e4e4';
  ctx.fillRect(0, 0, s, s);

  for (let x = 0; x < s; x += 32) {
    ctx.fillStyle = x % 64 === 0 ? '#f4f4f4' : '#d2d2d2';
    ctx.fillRect(x + 2, 0, 28, s);
    ctx.fillStyle = '#7a7a7a';
    ctx.fillRect(x, 0, 2, s);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x + 2, 0, 2, s);
    ctx.fillStyle = '#8c8c8c';
    ctx.fillRect(x + 8, 8, 4, 4);
    ctx.fillRect(x + 8, s - 30, 4, 4);
  }

  for (let i = 0; i < 26; i++) {
    ctx.fillStyle = `rgba(90, 90, 90, ${0.1 + rand() * 0.18})`;
    ctx.fillRect(Math.floor(rand() * s), Math.floor(rand() * s), 3 + rand() * 9, 2 + rand() * 5);
  }

  drawGrayHazardStripe(ctx, s);

  addGrain(ctx, s, s, 405, 14);
  return c;
}

// Textura 128x128: Pedra / Tijolo antigo para o Aqueduto Superior (estilo Quake/PS1)
function createStoneBrickCanvas() {
  const s = 128;
  const c = createCanvas(s, s);
  const ctx = c.getContext('2d');
  const rand = mulberry32(505);

  ctx.fillStyle = '#36322d'; // Argamassa escura
  ctx.fillRect(0, 0, s, s);

  const rows = 4;
  const cols = 2;
  const rh = s / rows;
  const cw = s / cols;

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (cw / 2);
    for (let col = -1; col <= cols; col++) {
      const bx = col * cw + offset;
      const by = r * rh;
      const v = 108 + Math.floor(rand() * 26);
      ctx.fillStyle = `rgb(${v + 8}, ${v + 2}, ${v - 8})`;
      ctx.fillRect(bx + 2, by + 2, cw - 4, rh - 4);
      // Borda clara no topo de cada bloco de pedra
      ctx.fillStyle = 'rgba(235, 225, 205, 0.2)';
      ctx.fillRect(bx + 2, by + 2, cw - 4, 2);
    }
  }

  // Musgo discreto em algumas juntas (charme de aqueduto antigo)
  for (let i = 0; i < 14; i++) {
    ctx.fillStyle = `rgba(68, 92, 54, ${0.2 + rand() * 0.25})`;
    ctx.fillRect(Math.floor(rand() * s), Math.floor(rand() * s), 6 + rand() * 14, 3 + rand() * 7);
  }

  addGrain(ctx, s, s, 506, 18);
  return c;
}

// Textura 128x128: Tábuas de madeira rústica para caixotes e estruturas extras
function createWoodPlankCanvas() {
  const s = 128;
  const c = createCanvas(s, s);
  const ctx = c.getContext('2d');
  const rand = mulberry32(606);

  ctx.fillStyle = '#825530';
  ctx.fillRect(0, 0, s, s);

  for (let y = 0; y < s; y += 21) {
    const shade = 115 + Math.floor(rand() * 26);
    ctx.fillStyle = `rgb(${shade}, ${Math.floor(shade * 0.66)}, ${Math.floor(shade * 0.38)})`;
    ctx.fillRect(0, y + 1, s, 19);
    ctx.fillStyle = '#3d2412';
    ctx.fillRect(0, y, s, 2);
  }

  // Moldura de caixote de madeira
  ctx.strokeStyle = '#4f3018';
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, s - 8, s - 8);

  addGrain(ctx, s, s, 607, 15);
  return c;
}

// Textura 128x128: Muro perimetral (tijolo rosado pouco saturado + faixa clara)
function createPerimeterWallCanvas() {
  const s = 128;
  const c = createCanvas(s, s);
  const ctx = c.getContext('2d');
  const rand = mulberry32(707);

  ctx.fillStyle = '#96726e';
  ctx.fillRect(0, 0, s, s);

  const rows = 6;
  const rh = s / rows;
  for (let r = 0; r < rows; r++) {
    const y = Math.floor(r * rh);
    const offset = (r % 2) * 21;
    for (let x = -24; x < s; x += 42) {
      const rr = 162 + Math.floor(rand() * 24);
      const gg = 122 + Math.floor(rand() * 18);
      const bb = 116 + Math.floor(rand() * 14);
      ctx.fillStyle = `rgb(${rr}, ${gg}, ${bb})`;
      ctx.fillRect(x + offset + 2, y + 2, 38, Math.ceil(rh) - 3);
    }
    ctx.fillStyle = '#5a4250';
    ctx.fillRect(0, y, s, 2);
  }

  // Faixa horizontal clara no topo + faixa de destaque amarela para leitura instantânea dos limites
  ctx.fillStyle = '#eadfd0';
  ctx.fillRect(0, 0, s, 14);
  ctx.fillStyle = '#eab308';
  ctx.fillRect(0, 14, s, 6);
  ctx.fillStyle = '#3a2838';
  ctx.fillRect(0, 20, s, 3);

  // Rodapé escuro marcado na base do muro
  ctx.fillStyle = '#4a3446';
  ctx.fillRect(0, s - 14, s, 14);

  addGrain(ctx, s, s, 708, 14);
  return c;
}

// Textura 128x128: Chão de floresta (grama musgo + manchas de terra batida)
function createForestGrassCanvas() {
  const s = 128;
  const c = createCanvas(s, s);
  const ctx = c.getContext('2d');
  const rand = mulberry32(801);

  ctx.fillStyle = '#4c7c3c';
  ctx.fillRect(0, 0, s, s);

  // Manchas de grama clara/escura e terra batida
  for (let i = 0; i < 45; i++) {
    const isDirt = rand() < 0.25;
    ctx.fillStyle = isDirt
      ? `rgba(88, 66, 44, ${0.35 + rand() * 0.3})`
      : `rgba(${60 + Math.floor(rand() * 38)}, ${112 + Math.floor(rand() * 40)}, ${44 + Math.floor(rand() * 20)}, 0.55)`;
    ctx.fillRect(Math.floor(rand() * s), Math.floor(rand() * s), 6 + rand() * 18, 6 + rand() * 18);
  }

  // Tufos pixelados de capim
  ctx.fillStyle = '#82b450';
  for (let i = 0; i < 36; i++) {
    ctx.fillRect(Math.floor(rand() * s), Math.floor(rand() * s), 2, 5);
  }

  addGrain(ctx, s, s, 802, 16);
  return c;
}

// Textura 128x128: Paliçada de troncos verticais para o muro da floresta
function createForestPalisadeCanvas() {
  const s = 128;
  const c = createCanvas(s, s);
  const ctx = c.getContext('2d');
  const rand = mulberry32(803);

  ctx.fillStyle = '#4f321c';
  ctx.fillRect(0, 0, s, s);

  for (let x = 0; x < s; x += 16) {
    const shade = 78 + Math.floor(rand() * 28);
    ctx.fillStyle = `rgb(${shade + 18}, ${Math.floor(shade * 0.68)}, ${Math.floor(shade * 0.36)})`;
    ctx.fillRect(x + 1, 0, 14, s);
    ctx.fillStyle = '#26160b';
    ctx.fillRect(x, 0, 2, s);
  }

  // Travessas horizontais segurando a paliçada
  ctx.fillStyle = '#3b2413';
  ctx.fillRect(0, 24, s, 10);
  ctx.fillRect(0, s - 32, s, 10);

  // Folhagem verde no topo da paliçada
  ctx.fillStyle = '#2d4a26';
  ctx.fillRect(0, 0, s, 12);

  addGrain(ctx, s, s, 804, 15);
  return c;
}

// Areia do deserto com ondas sutis e pedrinhas (Vila do Deserto)
function createDesertSandCanvas() {
  const s = 128;
  const c = createCanvas(s, s);
  const ctx = c.getContext('2d');
  const rand = mulberry32(901);

  ctx.fillStyle = '#d4b17b';
  ctx.fillRect(0, 0, s, s);

  // Ondulação irregular: arcos curtos espalhados, sem faixas retas
  for (let i = 0; i < 46; i++) {
    const x = Math.floor(rand() * s);
    const y = Math.floor(rand() * s);
    const length = 10 + Math.floor(rand() * 18);
    for (let step = 0; step < length; step += 2) {
      const dy = Math.round(Math.sin((step / length) * Math.PI) * 4);
      ctx.fillStyle = 'rgba(244, 218, 168, 0.55)';
      ctx.fillRect((x + step) % s, (y - dy + s) % s, 3, 2);
      ctx.fillStyle = 'rgba(156, 118, 70, 0.3)';
      ctx.fillRect((x + step) % s, (y - dy + 2 + s) % s, 3, 2);
    }
  }
  for (let i = 0; i < 65; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(130, 96, 52, 0.35)' : 'rgba(242, 222, 180, 0.32)';
    ctx.fillRect(Math.floor(rand() * s), Math.floor(rand() * s), 3 + Math.floor(rand() * 5), 2 + Math.floor(rand() * 3));
  }

  addGrain(ctx, s, s, 902, 14);
  return c;
}

// Muro de arenito/adobe para o deserto
function createSandstoneWallCanvas() {
  const s = 128;
  const c = createCanvas(s, s);
  const ctx = c.getContext('2d');
  const rand = mulberry32(903);

  ctx.fillStyle = '#b98952';
  ctx.fillRect(0, 0, s, s);

  for (let row = 0; row < 4; row++) {
    const y = row * 32;
    const offset = (row % 2) * 32;
    for (let x = -32; x < s + 32; x += 64) {
      const shade = Math.floor((rand() - 0.5) * 22);
      ctx.fillStyle = `rgb(${186 + shade}, ${138 + shade}, ${84 + shade})`;
      ctx.fillRect(x + offset + 2, y + 2, 60, 28);
    }
    ctx.fillStyle = '#6f4d29';
    ctx.fillRect(0, y, s, 2);
  }

  addGrain(ctx, s, s, 904, 15);
  return c;
}

// Chão de neve com placas geladas (Base na Neve)
function createSnowGroundCanvas() {
  const s = 128;
  const c = createCanvas(s, s);
  const ctx = c.getContext('2d');
  const rand = mulberry32(905);

  ctx.fillStyle = '#e2ecf5';
  ctx.fillRect(0, 0, s, s);

  for (let i = 0; i < 55; i++) {
    ctx.fillStyle = rand() > 0.45 ? 'rgba(176, 198, 218, 0.42)' : 'rgba(248, 252, 255, 0.55)';
    ctx.fillRect(Math.floor(rand() * s), Math.floor(rand() * s), 8 + Math.floor(rand() * 14), 6 + Math.floor(rand() * 10));
  }

  addGrain(ctx, s, s, 906, 10);
  return c;
}

// Muro ártico de aço azulado e gelo no topo
function createSnowWallCanvas() {
  const s = 128;
  const c = createCanvas(s, s);
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#475c70';
  ctx.fillRect(0, 0, s, s);
  ctx.fillStyle = '#334454';
  for (let x = 0; x < s; x += 32) {
    ctx.fillRect(x, 0, 3, s);
  }
  ctx.fillStyle = '#dbe7f2';
  ctx.fillRect(0, 0, s, 14);
  ctx.fillStyle = '#94adc4';
  ctx.fillRect(0, 14, s, 4);

  addGrain(ctx, s, s, 908, 12);
  return c;
}

// Chão de gelo brilhante azulado com rachaduras sutis (Lago Congelado)
function createIceFloorCanvas() {
  const s = 128;
  const c = createCanvas(s, s);
  const ctx = c.getContext('2d');
  const rand = mulberry32(911);

  ctx.fillStyle = '#84cef0';
  ctx.fillRect(0, 0, s, s);

  // Reflexos irregulares no gelo, sem faixas retas
  ctx.fillStyle = 'rgba(235, 248, 255, 0.24)';
  for (let i = 0; i < 26; i++) {
    const x = Math.floor(rand() * s);
    const y = Math.floor(rand() * s);
    for (let part = 0; part < 4; part++) {
      ctx.fillRect(x + part * 3, y - part * 4, 6 + Math.floor(rand() * 12), 3 + Math.floor(rand() * 5));
    }
  }
  // Rachaduras sutis e manchas azul-profundo
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 8; i++) {
    const x1 = Math.floor(rand() * s);
    const y1 = Math.floor(rand() * s);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x1 + (rand() - 0.5) * 40, y1 + (rand() - 0.5) * 40);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(92, 162, 209, 0.25)';
  for (let i = 0; i < 20; i++) {
    ctx.fillRect(Math.floor(rand() * s), Math.floor(rand() * s), 12, 8);
  }

  addGrain(ctx, s, s, 912, 8);
  return c;
}

// Textura 128x128: Casca de árvore granulenta retrô
function createTreeBarkCanvas() {
  const s = 128;
  const c = createCanvas(s, s);
  const ctx = c.getContext('2d');
  const rand = mulberry32(913);

  ctx.fillStyle = '#4a2f1a';
  ctx.fillRect(0, 0, s, s);

  for (let x = 0; x < s; x += 8) {
    const shade = Math.floor(rand() * 24) - 12;
    ctx.fillStyle = `rgb(${74 + shade}, ${47 + Math.floor(shade * 0.7)}, ${26 + Math.floor(shade * 0.5)})`;
    ctx.fillRect(x, 0, 6, s);
    ctx.fillStyle = 'rgba(26, 15, 7, 0.45)';
    ctx.fillRect(x + 6, 0, 2, s);
  }
  for (let i = 0; i < 24; i++) {
    ctx.fillStyle = `rgba(30, 18, 9, ${0.2 + rand() * 0.25})`;
    ctx.fillRect(Math.floor(rand() * s), Math.floor(rand() * s), 3, 10 + Math.floor(rand() * 18));
  }

  addGrain(ctx, s, s, 914, 18);
  return c;
}

// Textura 128x128: Folhagem de pinheiro granulenta retrô
function createTreeFoliageCanvas() {
  const s = 128;
  const c = createCanvas(s, s);
  const ctx = c.getContext('2d');
  const rand = mulberry32(915);

  ctx.fillStyle = '#2b7034';
  ctx.fillRect(0, 0, s, s);

  for (let i = 0; i < 90; i++) {
    const shade = Math.floor(rand() * 28) - 14;
    ctx.fillStyle = `rgb(${50 + shade}, ${128 + shade}, ${56 + Math.floor(shade * 0.7)})`;
    ctx.fillRect(Math.floor(rand() * s), Math.floor(rand() * s), 4 + Math.floor(rand() * 8), 4 + Math.floor(rand() * 8));
  }

  addGrain(ctx, s, s, 916, 18);
  return c;
}

export function createArenaTextureSet() {
  if (typeof document === 'undefined') {
    return {
      concreteWall: null,
      perimeterWall: null,
      floor: null,
      metalCrate: null,
      rustMetal: null,
      stoneBrick: null,
      woodPlank: null,
      forestGrass: null,
      forestPalisade: null,
      desertSand: null,
      sandstoneWall: null,
      snowGround: null,
      snowWall: null,
      iceFloor: null,
      treeBark: null,
      treeFoliage: null,
    };
  }

  return {
    concreteWall: configureRetroTexture(createConcreteWallCanvas(), 1, 1),
    perimeterWall: configureRetroTexture(createPerimeterWallCanvas(), 1, 1),
    floor: configureRetroTexture(createFloorCanvas(), 14, 14),
    metalCrate: configureRetroTexture(createMetalCrateCanvas(), 1, 1),
    rustMetal: configureRetroTexture(createRustMetalCanvas(), 1, 1),
    stoneBrick: configureRetroTexture(createStoneBrickCanvas(), 1, 1),
    woodPlank: configureRetroTexture(createWoodPlankCanvas(), 1, 1),
    forestGrass: configureRetroTexture(createForestGrassCanvas(), 16, 16),
    forestPalisade: configureRetroTexture(createForestPalisadeCanvas(), 1, 1),
    desertSand: configureRetroTexture(createDesertSandCanvas(), 16, 16),
    sandstoneWall: configureRetroTexture(createSandstoneWallCanvas(), 1, 1),
    snowGround: configureRetroTexture(createSnowGroundCanvas(), 16, 16),
    snowWall: configureRetroTexture(createSnowWallCanvas(), 1, 1),
    iceFloor: configureRetroTexture(createIceFloorCanvas(), 16, 16),
    treeBark: configureRetroTexture(createTreeBarkCanvas(), 2, 2),
    treeFoliage: configureRetroTexture(createTreeFoliageCanvas(), 2, 2),
  };
}

// ---- Texturas 2D suaves para Sprites Billboard de Fumaça e Fogo ----

export function createSmokeTexture() {
  if (typeof document === 'undefined') return null;
  const s = 64;
  const c = createCanvas(s, s);
  const ctx = c.getContext('2d');
  const rand = mulberry32(901);

  // Lóbulos bem densos e opacos no miolo, suavizando apenas nas bordas para bloquear visão de verdade
  const blobs = [
    { x: 32, y: 32, r: 28, a: 1.0 },
    { x: 22, y: 26, r: 21, a: 0.96 },
    { x: 42, y: 28, r: 20, a: 0.96 },
    { x: 28, y: 41, r: 20, a: 0.94 },
    { x: 40, y: 40, r: 19, a: 0.92 },
    { x: 32, y: 21, r: 18, a: 0.92 },
  ];

  for (const b of blobs) {
    const g = ctx.createRadialGradient(b.x, b.y, 2, b.x, b.y, b.r);
    g.addColorStop(0, `rgba(235, 240, 245, ${b.a})`);
    g.addColorStop(0.62, `rgba(210, 216, 224, ${b.a * 0.95})`);
    g.addColorStop(0.84, `rgba(185, 192, 200, ${b.a * 0.48})`);
    g.addColorStop(1, 'rgba(170, 178, 188, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Ruído sutil apenas nos pixels visíveis
  const img = ctx.getImageData(0, 0, s, s);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 8) continue;
    const n = (rand() - 0.5) * 20;
    d[i] = Math.max(0, Math.min(255, d[i] + n));
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n));
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n));
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createFireTexture() {
  if (typeof document === 'undefined') return null;
  const s = 64;
  const c = createCanvas(s, s);
  const ctx = c.getContext('2d');

  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, 'rgba(255, 255, 235, 1)');
  g.addColorStop(0.28, 'rgba(255, 210, 75, 0.95)');
  g.addColorStop(0.62, 'rgba(240, 95, 25, 0.65)');
  g.addColorStop(1, 'rgba(180, 30, 10, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, s, s);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ---- Armas 2D Pixel-Art (64x36) extrudadas em 3D estilo Minecraft (com espessura real!) ----

const _extrudedWeaponCache = new Map();

function drawWeaponPixelArt64(weaponId) {
  const w = 64;
  const h = 36;
  const c = createCanvas(w, h);
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  const px = (x, y, rw, rh, color) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, rw, rh);
  };

  // Orientação no canvas: esquerda (x=0) = coronha/trás, direita (x=63) = boca do cano
  if (Object.hasOwn(ODD_WEAPON_ART, weaponId)) {
    ODD_WEAPON_ART[weaponId](px);
    return c;
  }
  if (Object.hasOwn(BASE_WEAPON_ART, weaponId)) {
    BASE_WEAPON_ART[weaponId](px);
    return c;
  }
  if (weaponId === 'golden_sword') {
    drawGoldenSword(px);
  } else if (weaponId === 'shotgun') {
    // Escopeta 64px: coronha de madeira, receptor metálico, cano + tubo inferior, telha de madeira
    // Coronha
    px(2, 18, 12, 7, '#7c4a26');
    px(4, 17, 12, 5, '#925930');
    px(12, 15, 7, 6, '#7c4a26');
    px(2, 18, 2, 7, '#27272a'); // Soleira
    // Receptor
    px(18, 12, 16, 7, '#3f444a');
    px(19, 12, 14, 2, '#6c757d'); // Brilho superior
    px(22, 14, 6, 2, '#212529'); // Janela de ejeção
    // Gatilho / guarda-mato
    px(18, 19, 6, 3, '#27272a');
    px(20, 19, 2, 2, '#111315');
    // Cano superior longo
    px(34, 12, 28, 3, '#525860');
    px(34, 12, 28, 1, '#868e96');
    px(60, 10, 2, 2, '#f59e0b'); // Massa de mira
    // Tubo inferior
    px(34, 16, 22, 2, '#343a40');
    // Telha de madeira (pump)
    px(36, 15, 13, 5, '#8b532b');
    px(37, 16, 11, 1, '#a46538');
    px(38, 18, 2, 2, '#5c3418');
    px(42, 18, 2, 2, '#5c3418');
    px(46, 18, 2, 2, '#5c3418');
  } else if (weaponId === 'sniper' || weaponId === 'rifle') {
    // Sniper 64px: coronha tática, receptor pesado, luneta telescópica detalhada, cano longo + freio de boca
    // Coronha
    px(1, 15, 13, 8, '#2b3036');
    px(3, 14, 11, 3, '#495057'); // Apoio de bochecha
    px(4, 18, 6, 3, '#171a1c'); // Recorte tático
    // Empunhadura
    px(14, 20, 4, 8, '#212529');
    px(13, 25, 4, 4, '#212529');
    // Receptor + carregador
    px(14, 13, 18, 7, '#495057');
    px(15, 13, 16, 2, '#7b848c');
    px(23, 20, 7, 7, '#27272a');
    px(24, 21, 5, 5, '#3b4148');
    // Guarda-mão + bipé dobrado
    px(32, 14, 14, 5, '#343a40');
    px(34, 15, 10, 1, '#5c646c');
    // Cano super longo + freio de boca
    px(46, 14, 14, 3, '#2b3036');
    px(46, 14, 14, 1, '#6c757d');
    px(60, 13, 3, 5, '#343a40'); // Freio de boca
    // Luneta telescópica
    px(19, 10, 2, 3, '#212529');
    px(27, 10, 2, 3, '#212529');
    px(14, 7, 21, 4, '#1f2328');
    px(16, 7, 17, 1, '#6c757d');
    px(13, 6, 4, 6, '#2b3036'); // Ocular
    px(33, 6, 5, 6, '#2b3036'); // Objetiva
    px(37, 7, 1, 4, '#3b82f6'); // Reflexo lente
  } else if (weaponId === 'ak47') {
    // AK-47 64px: coronha madeira, receptor escuro, carregador banana curvo, guarda-mão madeira, tubo de gás
    // Coronha de madeira
    px(2, 16, 13, 7, '#8b4e24');
    px(4, 15, 11, 3, '#a86432');
    px(2, 16, 2, 7, '#27272a');
    // Empunhadura
    px(16, 20, 4, 8, '#6e3d1c');
    px(15, 25, 4, 4, '#5c3116');
    // Receptor metálico
    px(15, 13, 18, 7, '#2d3136');
    px(16, 13, 16, 2, '#5c646c');
    px(22, 15, 7, 2, '#868e96'); // Ferrolho
    // Carregador banana curvo
    px(27, 20, 6, 6, '#232629');
    px(29, 25, 6, 6, '#2b3036');
    px(31, 30, 6, 4, '#232629');
    px(30, 21, 2, 11, '#3f454c');
    // Guarda-mão de madeira
    px(33, 13, 12, 6, '#9c5a2b');
    px(34, 13, 10, 2, '#b8723d');
    px(35, 16, 8, 1, '#6e3d1c');
    // Tubo de gás + cano + massa de mira icônica
    px(45, 12, 6, 2, '#343a40');
    px(45, 14, 16, 3, '#27272a');
    px(45, 14, 16, 1, '#6c757d');
    px(56, 9, 3, 5, '#27272a'); // Mira frontal AK
    px(60, 14, 3, 3, '#3f454c');
  } else if (weaponId === 'bazooka') {
    // Bazuca 64px: tubo largo verde-oliva, bocais metálicos reforçados, faixa amarela, mira e punho
    // Bocal traseiro alargado
    px(2, 10, 6, 14, '#36442f');
    px(2, 10, 6, 3, '#586e4d');
    px(1, 9, 2, 16, '#212529');
    // Tubo principal verde-oliva
    px(8, 12, 46, 10, '#4a5d40');
    px(8, 12, 46, 3, '#6c855e'); // Brilho superior
    px(8, 20, 46, 2, '#2d3927'); // Sombra inferior
    // Faixas amarelas militares
    px(42, 12, 5, 10, '#ca8a04');
    px(42, 12, 5, 3, '#facc15');
    // Anéis metálicos
    px(20, 11, 3, 12, '#2b3036');
    px(36, 11, 3, 12, '#2b3036');
    // Bocal frontal reforçado
    px(54, 11, 8, 12, '#36442f');
    px(54, 11, 8, 3, '#6c855e');
    px(60, 10, 3, 14, '#1f2326');
    // Mira lateral + empunhadura + apoio de ombro
    px(38, 6, 5, 6, '#27272a');
    px(40, 7, 2, 3, '#ef4444');
    px(26, 22, 5, 9, '#212529');
    px(14, 22, 8, 4, '#2b3036');
  } else if (weaponId === 'gravity_launcher') {
    px(5, 13, 46, 11, '#392458');
    px(12, 10, 29, 4, '#7e22ce');
    px(15, 15, 28, 4, '#c084fc');
    px(22, 23, 7, 10, '#221633');
    px(45, 7, 14, 23, '#6b21a8');
    px(49, 11, 13, 15, '#c084fc');
    px(53, 14, 10, 9, '#2e1065');
  } else if (weaponId === 'glue_launcher') {
    px(6, 15, 52, 9, '#365314');
    px(47, 13, 15, 7, '#65a30d');
    px(21, 7, 22, 12, '#84cc16');
    px(24, 9, 16, 4, '#d9f99d');
    px(26, 23, 8, 10, '#3f6212');
    px(59, 12, 4, 7, '#bef264');
  } else if (weaponId === 'blink_launcher') {
    px(8, 15, 46, 8, '#78350f');
    px(14, 10, 20, 6, '#b45309');
    px(23, 21, 7, 11, '#713f12');
    px(35, 8, 15, 5, '#fbbf24');
    px(35, 25, 15, 5, '#fbbf24');
    px(49, 11, 8, 16, '#fcd34d');
    px(56, 15, 5, 8, '#fef3c7');
  } else if (weaponId === 'wind_launcher') {
    px(2, 13, 13, 9, '#164e63');
    px(13, 10, 39, 13, '#155e75');
    px(13, 10, 39, 3, '#22d3ee');
    px(17, 15, 31, 3, '#a5f3fc');
    px(21, 10, 3, 13, '#0e7490');
    px(42, 10, 3, 13, '#0e7490');
    px(52, 8, 9, 17, '#0e7490');
    px(59, 9, 4, 15, '#67e8f9');
    px(27, 23, 6, 9, '#164e63');
    px(17, 23, 9, 4, '#0e7490');
  } else if (weaponId === 'rpg') {
    // RPG-7 64px: cone traseiro, tubo metálico, proteção de madeira, punhos e ogiva explosiva verde-oliva
    // Funil traseiro
    px(2, 12, 6, 10, '#343a40');
    px(1, 11, 2, 12, '#1f2326');
    // Tubo metálico principal
    px(8, 14, 38, 6, '#3f454c');
    px(8, 14, 38, 2, '#737c85');
    // Proteção térmica de madeira marrom
    px(18, 13, 16, 8, '#8b4e24');
    px(18, 13, 16, 2, '#b06a38');
    px(20, 19, 12, 2, '#5c3116');
    // Dois punhos (gatilho e apoio)
    px(28, 21, 4, 8, '#212529');
    px(38, 20, 4, 8, '#212529');
    // Mira frontal
    px(42, 10, 3, 4, '#27272a');
    // Ogiva explosiva PG-7V na ponta!
    px(46, 15, 5, 4, '#36442f');
    px(51, 12, 7, 10, '#4a5d40');
    px(51, 12, 7, 3, '#6c855e');
    px(58, 14, 4, 6, '#36442f');
    px(62, 16, 2, 2, '#cbd5e1'); // Ponta detonadora
  } else if (weaponId === 'minigun') {
    // Minigun 64px: alça superior, motor pesado, tambor grande de 300 munições, 3 canos paralelos + anéis
    // Alça superior estilo serra elétrica
    px(14, 6, 18, 3, '#27272a');
    px(14, 9, 3, 5, '#27272a');
    px(29, 9, 3, 5, '#27272a');
    // Motor traseiro robusto
    px(5, 13, 25, 11, '#334155');
    px(6, 13, 23, 3, '#64748b');
    px(8, 17, 14, 4, '#1e293b');
    px(2, 16, 4, 6, '#1f2326');
    // Tambor gigante de 300 munições embaixo
    px(12, 24, 15, 9, '#3f454c');
    px(14, 25, 11, 7, '#525860');
    px(16, 24, 3, 4, '#ca8a04'); // Fita de munição dourada
    px(20, 24, 3, 4, '#ca8a04');
    // Múltiplos canos rotativos longos
    px(30, 13, 32, 2, '#64748b');
    px(30, 16, 32, 2, '#94a3b8');
    px(30, 19, 32, 2, '#475569');
    px(30, 22, 32, 2, '#334155');
    // Anéis de fixação dos canos
    px(36, 12, 3, 13, '#1f2326');
    px(48, 12, 3, 13, '#1f2326');
    px(59, 12, 4, 13, '#27272a');
  } else if (weaponId === 'shorty') {
    // Shorty (doze curtinha cano serrado): cabo de madeira curto, receptor escuro, 2 canos curtos + telha madeira
    px(10, 19, 10, 6, '#7c4a26');
    px(12, 18, 9, 4, '#9e6236');
    px(20, 14, 14, 7, '#343a40');
    px(21, 14, 12, 2, '#64748b');
    px(34, 14, 18, 4, '#475569'); // Cano curto
    px(34, 14, 18, 1, '#94a3b8');
    px(34, 18, 14, 4, '#8b532b'); // Telha curta de madeira
    px(35, 19, 12, 1, '#b06a38');
    px(50, 12, 2, 2, '#f59e0b');
  } else if (weaponId === 'revolver') {
    // Revólver .357: cabo de madeira curvo, tambor giratório cinza, cão atrás e cano cromado/aço
    px(14, 20, 7, 10, '#7c4a26');
    px(12, 24, 6, 7, '#9e6236');
    px(18, 15, 16, 7, '#475569');
    px(22, 14, 9, 8, '#64748b'); // Tambor
    px(24, 15, 5, 2, '#94a3b8');
    px(24, 19, 5, 2, '#334155');
    px(17, 12, 3, 3, '#cbd5e1'); // Cão
    px(34, 14, 21, 4, '#94a3b8'); // Cano .357
    px(34, 14, 21, 1, '#e2e8f0');
    px(34, 18, 14, 2, '#475569');
    px(52, 12, 3, 2, '#f59e0b');
  } else if (weaponId === 'deagle') {
    // Desert Eagle: ferrolho largo prateado/aço, cano pesado triangular, punho preto grosso
    px(15, 20, 8, 11, '#1f2326');
    px(16, 21, 5, 9, '#334155');
    px(16, 13, 38, 7, '#94a3b8'); // Ferrolho pesado prateado
    px(17, 13, 36, 2, '#e2e8f0'); // Topo brilhante
    px(20, 18, 30, 2, '#475569');
    px(34, 14, 18, 3, '#cbd5e1');
    px(23, 20, 6, 4, '#27272a'); // Guarda-mato
    px(51, 11, 3, 2, '#f59e0b');
  } else if (weaponId === 'pistol9mm') {
    // Pistola 9mm (Glock): design compacto escuro/fosco, ferrolho reto e punho ergonômico
    px(18, 19, 7, 11, '#1e293b');
    px(19, 20, 4, 9, '#334155');
    px(18, 13, 28, 6, '#334155'); // Ferrolho
    px(19, 13, 26, 2, '#64748b');
    px(25, 19, 6, 4, '#1e293b'); // Guarda-mato
    px(20, 14, 4, 3, '#1e293b'); // Ranhuras
    px(44, 12, 2, 1, '#f8fafc');
  } else if (weaponId === 'uzi') {
    // Uzi: corpo quadrado compacto, punho central com carregador longo reto saindo do cabo, cano curto
    px(14, 12, 30, 8, '#2b3036'); // Corpo retangular clássico
    px(15, 12, 28, 2, '#525860');
    px(24, 20, 7, 9, '#1f2326'); // Punho central
    px(25, 29, 5, 6, '#3f454c'); // Carregador longo saindo do cabo
    px(44, 14, 10, 4, '#1f2326'); // Cano
    px(44, 14, 10, 1, '#64748b');
    px(16, 10, 3, 2, '#475569');
    px(40, 10, 3, 2, '#475569');
  } else if (weaponId === 'tec9') {
    // TEC-9: corpo cilíndrico escuro, cano perfurado ventilado longo e carregador frontal comprido
    px(14, 13, 24, 7, '#27272a');
    px(15, 13, 22, 2, '#525860');
    px(15, 20, 6, 10, '#1f2326'); // Punho traseiro
    px(30, 20, 5, 13, '#334155'); // Carregador longo frontal
    px(31, 21, 2, 11, '#64748b');
    px(38, 14, 18, 5, '#3f454c'); // Sobrecano perfurado
    px(41, 15, 2, 2, '#111315'); // Furos de ventilação
    px(46, 15, 2, 2, '#111315');
    px(51, 15, 2, 2, '#111315');
  } else if (weaponId === 'knife') {
    // Faca tática 64px: cabo emborrachado, guarda metálica, lâmina afiada
    px(10, 17, 16, 5, '#27272a');
    px(12, 18, 12, 2, '#3f454c');
    px(26, 14, 3, 11, '#525860'); // Guarda
    px(29, 15, 24, 5, '#94a3b8'); // Lâmina
    px(29, 15, 20, 2, '#e2e8f0'); // Fio brilhante
    px(53, 16, 5, 3, '#cbd5e1');
    px(58, 17, 3, 2, '#f8fafc');
    // Serrilha no dorso
    px(31, 20, 3, 1, '#475569');
    px(36, 20, 3, 1, '#475569');
  } else if (weaponId === 'katana') {
    // Katana 64px: cabo tsuka, tsuba dourada e lâmina longa levemente curva
    px(2, 18, 14, 4, '#1f2326');
    px(4, 19, 2, 2, '#991b1b');
    px(8, 19, 2, 2, '#991b1b');
    px(12, 19, 2, 2, '#991b1b');
    px(16, 14, 3, 12, '#d97706'); // Tsuba dourada
    px(19, 17, 16, 3, '#cbd5e1');
    px(35, 16, 15, 3, '#e2e8f0');
    px(50, 15, 10, 3, '#f1f5f9');
    px(60, 14, 3, 2, '#ffffff');
    // Dorso escuro da lâmina
    px(19, 19, 16, 1, '#64748b');
    px(35, 18, 15, 1, '#64748b');
    px(50, 17, 10, 1, '#64748b');
  } else if (weaponId === 'axe') {
    // Machado 64px: cabo longo de madeira + cabeça pesada de aço com fio claro
    px(4, 17, 46, 4, '#7c4a26');
    px(4, 17, 46, 1, '#a46538');
    px(6, 17, 4, 4, '#27272a'); // Ponteira do cabo
    // Cabeça do machado
    px(42, 13, 12, 12, '#475569');
    px(44, 8, 13, 19, '#64748b');
    px(46, 6, 12, 22, '#94a3b8');
    px(56, 7, 4, 20, '#e2e8f0'); // Fio afiado
    px(46, 16, 6, 6, '#334155');
  } else if (weaponId === 'sledgehammer') {
    // Marreta 64px: cabo reforçado + bloco maciço de ferro cinza escuro
    px(3, 17, 48, 4, '#8b532b');
    px(3, 17, 48, 1, '#b06a38');
    px(3, 16, 12, 6, '#1f2326'); // Empunhadura borracha
    // Cabeça pesada da marreta
    px(45, 7, 14, 22, '#334155');
    px(46, 8, 12, 20, '#475569');
    px(47, 7, 10, 3, '#94a3b8'); // Topo chanfrado
    px(47, 26, 10, 3, '#1e293b'); // Base sombreada
    px(44, 10, 2, 16, '#64748b');
    px(58, 10, 2, 16, '#64748b');
  } else if (weaponId === 'scythe') {
    // Foice 64px: cabo longo sombrio + lâmina longa curva para baixo/frente
    px(2, 15, 52, 4, '#3b2f2f');
    px(2, 15, 52, 1, '#6b5344');
    px(48, 13, 8, 7, '#475569'); // Encaixe metálico
    // Lâmina curva descendente
    px(52, 14, 7, 7, '#64748b');
    px(50, 20, 8, 6, '#94a3b8');
    px(45, 24, 9, 5, '#cbd5e1');
    px(38, 27, 9, 4, '#e2e8f0');
    px(32, 29, 7, 3, '#c084fc'); // Brilho roxo sutil na ponta
  } else if (weaponId === 'spear') {
    // Lança 64px: haste longa de madeira + anel dourado + ponta afiada de aço
    px(1, 17, 44, 3, '#7c4a26');
    px(1, 17, 44, 1, '#a86432');
    px(43, 16, 3, 5, '#d97706'); // Anel dourado
    // Ponta de lança longa
    px(46, 15, 6, 7, '#64748b');
    px(52, 16, 6, 5, '#94a3b8');
    px(58, 17, 4, 3, '#e2e8f0');
    px(62, 18, 2, 1, '#ffffff');
    px(47, 16, 10, 2, '#cbd5e1');
  } else if (weaponId === 'flamethrower') {
    // Lança-Chamas: tanque vermelho pressurizado embaixo, corpo metálico, bico ignitor com chama piloto azul/laranja
    px(6, 14, 14, 7, '#374151');
    px(16, 12, 26, 8, '#4b5563');
    px(18, 12, 22, 2, '#9ca3af');
    // Tanque de combustível vermelho pressurizado
    px(18, 20, 20, 9, '#b91c1c');
    px(20, 21, 16, 2, '#ef4444');
    px(22, 20, 2, 9, '#facc15');
    px(32, 20, 2, 9, '#facc15');
    // Empunhadura traseira
    px(10, 21, 5, 9, '#1f2937');
    // Cano longo e bico difusor
    px(42, 14, 15, 5, '#27272a');
    px(42, 14, 15, 1, '#6b7280');
    px(56, 13, 5, 7, '#78350f');
    // Chama piloto na ponta
    px(61, 15, 2, 3, '#f97316');
    px(62, 16, 2, 1, '#fef08a');
  } else if (weaponId === 'grenade_launcher') {
    // Lança-Granadas MGL: tambor rotativo grande de 6 tiros, coronha tática, cano largo
    px(3, 14, 12, 6, '#1f2937');
    px(3, 13, 3, 10, '#111827');
    px(15, 13, 10, 8, '#374151');
    px(15, 21, 5, 9, '#1f2937');
    // Tambor rotativo de 6 granadas
    px(24, 11, 15, 14, '#27272a');
    px(26, 12, 11, 3, '#52525b');
    px(26, 16, 11, 3, '#3f3f46');
    px(26, 20, 11, 3, '#18181b');
    px(28, 13, 3, 2, '#f59e0b');
    px(33, 17, 3, 2, '#f59e0b');
    // Cano largo + empunhadura frontal
    px(39, 13, 20, 7, '#334155');
    px(39, 13, 20, 2, '#64748b');
    px(44, 20, 5, 8, '#1f2937');
    px(48, 10, 3, 3, '#ef4444');
  } else if (weaponId === 'crossbow') {
    // Besta tática: coronha de madeira, trilho metálico, arco frontal e virote prateado
    px(4, 16, 14, 6, '#78350f');
    px(4, 16, 14, 2, '#a16207');
    px(18, 14, 32, 6, '#334155');
    px(18, 14, 32, 2, '#64748b');
    px(18, 20, 5, 8, '#451a03');
    // Arco frontal curvado + corda
    px(44, 7, 5, 22, '#1e293b');
    px(49, 9, 3, 5, '#475569');
    px(49, 22, 3, 5, '#475569');
    px(34, 11, 12, 1, '#cbd5e1');
    px(34, 23, 12, 1, '#cbd5e1');
    // Virote (flecha metálica) carregado
    px(24, 16, 34, 2, '#e2e8f0');
    px(56, 15, 5, 4, '#94a3b8');
    px(60, 16, 3, 2, '#ffffff');
  } else if (weaponId === 'railgun') {
    // Railgun eletromagnética: corpo futurista cinza-escuro, trilhos paralelos duplos e núcleo ciano brilhante
    px(4, 13, 14, 9, '#1e293b');
    px(18, 11, 22, 11, '#334155');
    px(20, 12, 18, 2, '#64748b');
    px(16, 22, 5, 8, '#0f172a');
    // Bobinas de energia ciano
    px(22, 15, 4, 4, '#38bdf8');
    px(28, 15, 4, 4, '#38bdf8');
    px(34, 15, 4, 4, '#7dd3fc');
    // Trilhos eletromagnéticos duplos (superior e inferior com fenda brilhante no meio)
    px(40, 12, 22, 3, '#475569');
    px(40, 12, 22, 1, '#94a3b8');
    px(40, 15, 20, 3, '#0ea5e9');
    px(42, 16, 18, 1, '#e0f2fe');
    px(40, 18, 22, 3, '#334155');
  } else if (weaponId === 'm4a1') {
    // M4A1 Silenciada: coronha ajustável, alça/trilho tático, carregador reto e silenciador longo
    px(3, 13, 12, 7, '#1f2937');
    px(3, 12, 3, 10, '#111827');
    px(15, 13, 20, 7, '#27272a');
    px(17, 10, 14, 3, '#18181b');
    px(17, 11, 14, 1, '#52525b');
    px(17, 20, 5, 9, '#18181b');
    px(26, 20, 5, 11, '#374151');
    px(27, 21, 2, 9, '#52525b');
    // Guarda-mão tático + cano + silenciador longo
    px(35, 13, 12, 6, '#1f2937');
    px(36, 14, 10, 1, '#4b5563');
    px(47, 14, 4, 4, '#374151');
    px(51, 13, 12, 6, '#111827');
    px(52, 14, 10, 1, '#4b5563');
  } else if (weaponId === 'arc_carbine') {
    px(3, 15, 54, 8, '#153044');
    px(10, 12, 34, 5, '#24556e');
    px(15, 17, 39, 3, '#52ddff');
    px(25, 22, 8, 9, '#153044');
    for (let x = 35; x < 60; x += 6) px(x, 12, 3, 13, '#7bf3ff');
  } else if (weaponId === 'mark_pistol') {
    px(19, 12, 34, 9, '#3f1740');
    px(17, 14, 42, 4, '#f472b6');
    px(22, 18, 9, 14, '#531e52');
    px(38, 10, 10, 5, '#be185d');
    px(54, 12, 5, 9, '#fbcfe8');
  } else if (weaponId === 'guard_blade') {
    px(4, 17, 17, 5, '#253754');
    px(21, 10, 5, 18, '#55cfff');
    px(26, 14, 29, 11, '#91a9c5');
    px(26, 14, 29, 3, '#e0f2fe');
    px(55, 17, 8, 5, '#b9daf2');
  } else if (weaponId === 'spring_staff') {
    px(3, 17, 52, 5, '#674023');
    px(8, 15, 12, 9, '#27272a');
    for (let x = 32; x < 58; x += 5) px(x, 13, 3, 13, '#facc15');
    px(57, 11, 6, 17, '#a16207');
  } else if (weaponId === 'throwing_knives') {
    // Uma única faca na mão, pronta para o arremesso.
    px(10, 16, 12, 4, '#1f2937');
    px(12, 17, 8, 2, '#dc2626');
    px(22, 15, 22, 6, '#94a3b8');
    px(24, 15, 18, 2, '#e2e8f0');
    px(44, 16, 8, 4, '#cbd5e1');
    px(52, 17, 5, 2, '#ffffff');
  } else {
    // SMG (Metralhadora) 64px: coronha retrátil, corpo compacto, trilho superior, carregador vertical, cano + supressor curto
    // Coronha metálica retrátil
    px(3, 13, 3, 9, '#2b3036');
    px(6, 14, 11, 2, '#495057');
    px(6, 19, 11, 2, '#343a40');
    // Corpo principal compacto
    px(16, 12, 26, 9, '#343a40');
    px(17, 12, 24, 2, '#6c757d');
    px(20, 15, 16, 2, '#212529'); // Detalhe lateral
    px(26, 14, 6, 3, '#495057');
    // Alça e massa de mira
    px(18, 9, 4, 3, '#212529');
    px(38, 9, 3, 3, '#212529');
    px(39, 9, 1, 2, '#f59e0b');
    // Empunhadura traseira
    px(18, 21, 5, 9, '#212529');
    px(17, 27, 5, 4, '#1a1d20');
    // Carregador longo levemente inclinado
    px(32, 21, 5, 11, '#2b3036');
    px(33, 22, 2, 9, '#495057');
    // Guarda-mão + cano
    px(42, 13, 10, 6, '#27272a');
    px(43, 14, 8, 1, '#525860');
    px(52, 14, 10, 4, '#212529');
    px(52, 14, 10, 1, '#6c757d');
  }

  return c;
}

// Converte a pixel-art 2D (64x36) em 1 BufferGeometry 3D extrudado (estilo item do Minecraft!)
// Orientado ao longo de -Z (boca do cano em -Z, coronha em +Z, espessura no eixo X).
export function createExtrudedWeaponGeometry(weaponId) {
  if (_extrudedWeaponCache.has(weaponId)) {
    return _extrudedWeaponCache.get(weaponId);
  }

  if (typeof document === 'undefined') {
    const fallback = new THREE.BoxGeometry(0.06, 0.12, 0.55);
    _extrudedWeaponCache.set(weaponId, fallback);
    return fallback;
  }

  const canvas = drawWeaponPixelArt64(weaponId);
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d');
  const data = ctx.getImageData(0, 0, w, h).data;

  const isCrossbow = weaponId === 'crossbow';
  const isOpaque = (x, y) => {
    if (x < 0 || x >= w || y < 0 || y >= h) return false;
    if (isCrossbow && ((x >= 44 && (y < 14 || y > 19)) || (x >= 34 && x <= 46 && (y === 11 || y === 23)))) {
      return false;
    }
    return data[(y * w + x) * 4 + 3] > 128;
  };

  // Escala em metros: 64px ≈ 0.78m de comprimento (armas longas um pouco maiores)
  const scaleMult =
    weaponId === 'bazooka' || weaponId === 'rpg' || weaponId === 'wind_launcher' || weaponId === 'sniper' ||
    weaponId === 'spear' || weaponId === 'scythe' || weaponId === 'katana' || weaponId === 'minigun' ||
    weaponId === 'golden_sword'
      ? 1.25
      : weaponId === 'knife' || weaponId === 'pistol9mm' || weaponId === 'revolver' || weaponId === 'deagle'
      ? 0.76
      : weaponId === 'shorty' || weaponId === 'uzi' || weaponId === 'tec9'
      ? 0.85
      : 1.0;
  const pixelSize = 0.0122 * scaleMult;
  const halfDepth =
    weaponId === 'bazooka' || weaponId === 'rpg' || weaponId === 'wind_launcher' || weaponId === 'sledgehammer' || weaponId === 'minigun'
      ? 0.052
      : weaponId === 'knife' || weaponId === 'katana' || weaponId === 'golden_sword'
      ? 0.018
      : weaponId === 'pistol9mm' || weaponId === 'revolver' || weaponId === 'deagle'
      ? 0.024
      : 0.032;

  // Mapa de relevo 3D low-poly por pixel: bordas chanfradas, centro elevado e detalhes em alto relevo
  const depthMap = new Float32Array(w * h);
  const isInterior = (x, y) => isOpaque(x, y) && isOpaque(x - 1, y) && isOpaque(x + 1, y) && isOpaque(x, y - 1) && isOpaque(x, y + 1);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!isOpaque(x, y)) continue;
      const idx = (y * w + x) * 4;
      const lum = (0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2]) / 255;
      const interior = isInterior(x, y);
      const deepInterior = interior && isInterior(x - 1, y) && isInterior(x + 1, y) && isInterior(x, y - 1) && isInterior(x, y + 1);
      let mult = deepInterior ? 1.18 : interior ? 0.98 : 0.72;
      mult = Math.max(0.64, Math.min(1.34, mult + (lum - 0.35) * 0.28));
      depthMap[y * w + x] = halfDepth * mult;
    }
  }

  const positions = [];
  const normals = [];
  const colors = [];

  const pushQuad = (p0, p1, p2, p3, n, r, g, b) => {
    positions.push(
      p0[0], p0[1], p0[2],
      p1[0], p1[1], p1[2],
      p2[0], p2[1], p2[2],
      p0[0], p0[1], p0[2],
      p2[0], p2[1], p2[2],
      p3[0], p3[1], p3[2]
    );
    for (let i = 0; i < 6; i++) {
      normals.push(n[0], n[1], n[2]);
      colors.push(r, g, b);
    }
  };

  const cx = w * 0.5;
  const cy = h * 0.5;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!isOpaque(x, y)) continue;

      const idx = (y * w + x) * 4;
      const r = data[idx] / 255;
      const g = data[idx + 1] / 255;
      const b = data[idx + 2] / 255;

      // Mapeia x -> -Z (frente da arma) e y -> -Y (cima/baixo)
      const z0 = -(x - cx) * pixelSize;
      const z1 = -(x + 1 - cx) * pixelSize;
      const y0 = -(y - cy) * pixelSize;
      const y1 = -(y + 1 - cy) * pixelSize;
      const d = depthMap[y * w + x];
      const xL = -d;
      const xR = d;

      // Face direita (+X)
      pushQuad([xR, y0, z0], [xR, y1, z0], [xR, y1, z1], [xR, y0, z1], [1, 0, 0], r, g, b);
      // Face esquerda (-X)
      pushQuad([xL, y0, z1], [xL, y1, z1], [xL, y1, z0], [xL, y0, z0], [-1, 0, 0], r * 0.9, g * 0.9, b * 0.9);

      // Bordas extrudadas e degraus de relevo entre pixels vizinhos
      const dTop = isOpaque(x, y - 1) ? depthMap[(y - 1) * w + x] : 0;
      if (d > dTop) {
        if (dTop === 0) {
          pushQuad([xL, y0, z0], [xR, y0, z0], [xR, y0, z1], [xL, y0, z1], [0, 1, 0], Math.min(1, r * 1.12), Math.min(1, g * 1.12), Math.min(1, b * 1.12));
        } else {
          pushQuad([dTop, y0, z0], [xR, y0, z0], [xR, y0, z1], [dTop, y0, z1], [0, 1, 0], Math.min(1, r * 1.1), Math.min(1, g * 1.1), Math.min(1, b * 1.1));
          pushQuad([xL, y0, z0], [-dTop, y0, z0], [-dTop, y0, z1], [xL, y0, z1], [0, 1, 0], Math.min(1, r * 1.1), Math.min(1, g * 1.1), Math.min(1, b * 1.1));
        }
      }
      const dBot = isOpaque(x, y + 1) ? depthMap[(y + 1) * w + x] : 0;
      if (d > dBot) {
        if (dBot === 0) {
          pushQuad([xL, y1, z1], [xR, y1, z1], [xR, y1, z0], [xL, y1, z0], [0, -1, 0], r * 0.72, g * 0.72, b * 0.72);
        } else {
          pushQuad([dBot, y1, z1], [xR, y1, z1], [xR, y1, z0], [dBot, y1, z0], [0, -1, 0], r * 0.74, g * 0.74, b * 0.74);
          pushQuad([xL, y1, z1], [-dBot, y1, z1], [-dBot, y1, z0], [xL, y1, z0], [0, -1, 0], r * 0.74, g * 0.74, b * 0.74);
        }
      }
      const dBack = isOpaque(x - 1, y) ? depthMap[y * w + (x - 1)] : 0;
      if (d > dBack) {
        if (dBack === 0) {
          pushQuad([xL, y0, z0], [xL, y1, z0], [xR, y1, z0], [xR, y0, z0], [0, 0, 1], r * 0.85, g * 0.85, b * 0.85);
        } else {
          pushQuad([dBack, y0, z0], [dBack, y1, z0], [xR, y1, z0], [xR, y0, z0], [0, 0, 1], r * 0.85, g * 0.85, b * 0.85);
          pushQuad([xL, y0, z0], [xL, y1, z0], [-dBack, y1, z0], [-dBack, y0, z0], [0, 0, 1], r * 0.85, g * 0.85, b * 0.85);
        }
      }
      const dFront = isOpaque(x + 1, y) ? depthMap[y * w + (x + 1)] : 0;
      if (d > dFront) {
        if (dFront === 0) {
          pushQuad([xR, y0, z1], [xR, y1, z1], [xL, y1, z1], [xL, y0, z1], [0, 0, -1], r * 0.85, g * 0.85, b * 0.85);
        } else {
          pushQuad([xR, y0, z1], [xR, y1, z1], [dFront, y1, z1], [dFront, y0, z1], [0, 0, -1], r * 0.85, g * 0.85, b * 0.85);
          pushQuad([-dFront, y0, z1], [-dFront, y1, z1], [xL, y1, z1], [xL, y0, z1], [0, 0, -1], r * 0.85, g * 0.85, b * 0.85);
        }
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeBoundingSphere();

  _extrudedWeaponCache.set(weaponId, geo);
  return geo;
}

// Gera ícone PNG (DataURL) da pixel-art 64x36 da arma para o Hub de Armas (M)
const _weaponIconCache = new Map();

export function createWeaponIconDataURL(weaponId) {
  if (_weaponIconCache.has(weaponId)) return _weaponIconCache.get(weaponId);
  if (typeof document === 'undefined') return '';
  const c = drawWeaponPixelArt64(weaponId);
  const url = c.toDataURL('image/png');
  _weaponIconCache.set(weaponId, url);
  return url;
}

// Mantido para compatibilidade caso algum módulo chame diretamente
export function createWeaponSpriteDataURL() {
  return '';
}

// Alto-forno aceso entre as chaminés, com a passarela atravessada.
function drawFoundryPreview(ctx, w) {
  const fill = (color, rects) => {
    ctx.fillStyle = color;
    for (const rect of rects) ctx.fillRect(...rect);
  };
  fill('#83afd1', [[0, 0, w, 80]]);
  fill('#6b5a4e', [[0, 62, w, 18]]);
  fill('#8a4a32', [[18, 8, 10, 56], [134, 16, 10, 48], [58, 22, 36, 42]]);
  fill('#c06020', [[55, 18, 42, 5], [64, 10, 24, 8], [16, 6, 14, 4], [132, 14, 14, 4], [4, 42, 152, 4]]);
  fill('#334155', [[4, 36, 152, 1], [20, 46, 3, 18], [46, 46, 3, 18], [110, 46, 3, 18], [138, 46, 3, 18], [100, 50, 26, 14]]);
  fill('#ffb347', [[68, 52, 16, 12]]);
}

// Catedral de pedra com duas pontes em arco no alto.
function drawCitadelPreview(ctx, w, h) {
  const fill = (color, rects) => {
    ctx.fillStyle = color;
    for (const rect of rects) ctx.fillRect(...rect);
  };
  fill('#bea3ce', [[0, 0, w, h]]);
  fill('#6b6478', [[0, 62, w, 18]]);
  fill('#4f4a5c', [[62, 26, 36, 38], [58, 14, 10, 50], [92, 14, 10, 50]]);
  fill('#8a4a3c', [[62, 20, 36, 6], [60, 6, 6, 8], [94, 6, 6, 8]]);
  fill('#e8d9a8', [[76, 32, 8, 14], [75, 52, 10, 12]]);
  // Pontes com pilares e ameias
  fill('#9a96a4', [[0, 40, 58, 5], [102, 40, 58, 5], [8, 45, 6, 19], [34, 45, 6, 19], [120, 45, 6, 19], [146, 45, 6, 19]]);
  fill('#9a96a4', [2, 18, 34, 50, 106, 122, 138, 154].map((x) => [x, 36, 5, 4]));
}

// Cidade ao entardecer sobre o corte do labirinto.
function drawMazeCityPreview(ctx, w) {
  const fill = (color, rects) => {
    ctx.fillStyle = color;
    for (const rect of rects) ctx.fillRect(...rect);
  };
  fill('#5a5f9e', [[0, 0, w, 18]]);
  fill('#e89a68', [[0, 18, w, 22]]);
  fill('#e8cfa0', [[12, 24, 20, 16], [52, 28, 18, 12], [112, 22, 22, 18], [140, 28, 14, 12]]);
  fill('#c8503a', [[10, 20, 24, 5], [50, 24, 22, 5], [110, 18, 26, 5], [138, 24, 18, 5]]);
  fill('#e8d8b0', [[84, 8, 12, 32]]);
  fill('#3c8c88', [[82, 5, 16, 4], [87, 0, 6, 5]]);
  fill('#ffd27a', [[87, 12, 6, 6], [18, 30, 5, 6], [118, 29, 5, 6]]);
  fill('#b89c7c', [[0, 40, 62, 5], [78, 40, 82, 5]]);
  fill('#161c30', [[62, 40, 16, 5], [0, 45, w, 35]]);
  fill('#4a5474', [[0, 45, 8, 35], [28, 45, 10, 26], [52, 54, 10, 26], [80, 45, 10, 24], [106, 56, 10, 24], [134, 45, 10, 26]]);
  fill('#7c5a44', [[64, 72, 8, 8], [72, 62, 8, 18]]);
  fill('#ff9a30', [[31, 56, 4, 6], [9, 62, 4, 6]]);
  fill('#40d8ff', [[91, 58, 4, 6], [145, 58, 4, 6]]);
  fill('#70ff70', [[56, 62, 3, 9], [112, 66, 3, 9]]);
}

// ---- Miniaturas procedurais de Mapas (160x80) para os Menus ----
const _mapPreviewCache = new Map();

export function createMapPreviewDataURL(mapId) {
  if (_mapPreviewCache.has(mapId)) return _mapPreviewCache.get(mapId);
  if (typeof document === 'undefined') return '';

  const w = 160;
  const h = 80;
  const c = createCanvas(w, h);
  const ctx = c.getContext('2d');

  if (mapId === 'random') {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#1e3a8a');
    grad.addColorStop(0.5, '#7c2d12');
    grad.addColorStop(1, '#14532d');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#fbbf24';
    ctx.font = '900 42px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('?', w / 2, h / 2 + 2);
  } else if (mapId === 'arena_01') {
    // Céu azul claro + aqueduto com arcos + torres + barracos
    const grad = ctx.createLinearGradient(0, 0, 0, 52);
    grad.addColorStop(0, '#6ba0cc');
    grad.addColorStop(1, '#c8ddf0');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, 52);
    ctx.fillStyle = '#5a626a';
    ctx.fillRect(0, 52, w, 28);
    // Aqueduto ao fundo
    ctx.fillStyle = '#8b7b6c';
    ctx.fillRect(24, 24, 112, 10);
    for (let x = 28; x <= 126; x += 22) {
      ctx.fillRect(x, 34, 8, 22);
    }
    // Torres laterais
    ctx.fillStyle = '#8c4e32';
    ctx.fillRect(10, 14, 18, 42);
    ctx.fillRect(132, 18, 18, 38);
    // Barracos nas laterais
    ctx.fillStyle = '#8a5a34';
    ctx.fillRect(36, 44, 22, 16);
    ctx.fillStyle = '#b45309';
    ctx.fillRect(34, 42, 26, 4);
    ctx.fillStyle = '#a34832';
    ctx.fillRect(102, 46, 22, 14);
  } else if (mapId === 'forest_camp') {
    const grad = ctx.createLinearGradient(0, 0, 0, 50);
    grad.addColorStop(0, '#6faed1');
    grad.addColorStop(1, '#bfe0d6');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, 50);
    ctx.fillStyle = '#3b5c2e';
    ctx.fillRect(0, 50, w, 30);
    // Pinheiros
    for (const [tx, ty] of [[18, 46], [42, 44], [116, 44], [142, 46], [80, 42]]) {
      ctx.fillStyle = '#4a2f1a';
      ctx.fillRect(tx - 2, ty, 4, 12);
      ctx.fillStyle = '#1f4520';
      ctx.beginPath();
      ctx.moveTo(tx, ty - 24);
      ctx.lineTo(tx - 11, ty + 2);
      ctx.lineTo(tx + 11, ty + 2);
      ctx.fill();
    }
    // Torre de vigia de 3 andares com duas pontes
    ctx.fillStyle = '#7c4d28';
    ctx.fillRect(67, 14, 26, 46);
    ctx.fillRect(34, 43, 92, 3);
    ctx.fillStyle = '#9a3412';
    ctx.fillRect(63, 9, 34, 5);
    ctx.fillStyle = '#2b1a0c';
    for (const wy of [20, 33, 49]) {
      ctx.fillRect(71, wy, 6, 5);
      ctx.fillRect(83, wy, 6, 5);
    }
  } else if (mapId === 'pyramid_oasis') {
    const grad = ctx.createLinearGradient(0, 0, 0, 52);
    grad.addColorStop(0, '#5ea1d4');
    grad.addColorStop(1, '#f3d9a8');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, 52);
    ctx.fillStyle = '#d9ae6c';
    ctx.fillRect(0, 52, w, 28);
    // Uma pirâmide só, à esquerda
    ctx.fillStyle = '#b47b3d';
    ctx.beginPath(); ctx.moveTo(4, 54); ctx.lineTo(38, 14); ctx.lineTo(72, 54); ctx.fill();
    ctx.fillStyle = '#8c5a28';
    ctx.beginPath(); ctx.moveTo(38, 14); ctx.lineTo(72, 54); ctx.lineTo(46, 54); ctx.fill();
    // Portal do templo: dois pilares, a verga e a passagem escura
    ctx.fillStyle = '#c58b4b';
    ctx.fillRect(112, 26, 10, 30);
    ctx.fillRect(138, 26, 10, 30);
    ctx.fillRect(108, 20, 44, 7);
    ctx.fillStyle = '#291c10';
    ctx.fillRect(122, 34, 16, 22);
    // Lago
    ctx.fillStyle = '#2f86b8';
    ctx.fillRect(50, 60, 64, 14);
    ctx.fillStyle = '#8fd0e8';
    ctx.fillRect(60, 64, 18, 2);
    ctx.fillRect(86, 69, 16, 2);
    // Palmeiras nas margens do lago
    for (const [tx, ty] of [[84, 38], [102, 44], [44, 48]]) {
      ctx.fillStyle = '#6b4423';
      ctx.fillRect(tx - 2, ty, 4, 62 - ty);
      ctx.fillStyle = '#2d6a2e';
      for (const side of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(tx, ty - 3); ctx.lineTo(tx + side * 13, ty + 5); ctx.lineTo(tx, ty + 3); ctx.fill();
        ctx.beginPath(); ctx.moveTo(tx, ty + 1); ctx.lineTo(tx + side * 8, ty - 9); ctx.lineTo(tx, ty - 3); ctx.fill();
      }
    }
  } else if (mapId === 'pyramid_ruins') {
    const grad = ctx.createLinearGradient(0, 0, 0, 52);
    grad.addColorStop(0, '#c27b43');
    grad.addColorStop(1, '#f6d39c');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, 52);
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(130, 18, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#d4a363';
    ctx.fillRect(0, 52, w, 28);
    // Grande Pirâmide central e duas pirâmides laterais
    ctx.fillStyle = '#b47b3d';
    ctx.beginPath(); ctx.moveTo(42, 54); ctx.lineTo(80, 14); ctx.lineTo(118, 54); ctx.fill();
    ctx.fillStyle = '#8c5a28';
    ctx.beginPath(); ctx.moveTo(80, 14); ctx.lineTo(118, 54); ctx.lineTo(88, 54); ctx.fill();
    ctx.fillStyle = '#c58b4b';
    ctx.beginPath(); ctx.moveTo(8, 56); ctx.lineTo(30, 32); ctx.lineTo(52, 56); ctx.fill();
    ctx.beginPath(); ctx.moveTo(108, 56); ctx.lineTo(132, 30); ctx.lineTo(154, 56); ctx.fill();
    // Entrada das catacumbas
    ctx.fillStyle = '#291c10';
    ctx.fillRect(72, 46, 16, 10);
  } else if (mapId === 'canyon_fortress') {
    const grad = ctx.createLinearGradient(0, 0, 0, 52);
    grad.addColorStop(0, '#c9447a');
    grad.addColorStop(1, '#ffc063');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, 52);
    ctx.fillStyle = '#5c8a46';
    ctx.fillRect(0, 52, w, 28);
    // Torre principal com ameias e estandarte
    ctx.fillStyle = '#8a6a5a';
    ctx.fillRect(64, 16, 32, 36);
    for (let x = 64; x < 96; x += 9) ctx.fillRect(x, 11, 5, 5);
    ctx.fillStyle = '#9b7ae6';
    ctx.fillRect(79, 1, 2, 10);
    ctx.fillRect(81, 1, 9, 5);
    // Muralha com ameias, duas torres de canto e portão
    ctx.fillStyle = '#a8806a';
    ctx.fillRect(28, 38, 104, 24);
    for (let x = 36; x < 122; x += 10) ctx.fillRect(x, 34, 6, 4);
    for (const tx of [14, 126]) {
      ctx.fillStyle = '#967260';
      ctx.fillRect(tx, 24, 20, 38);
      for (let x = tx; x < tx + 20; x += 8) ctx.fillRect(x, 20, 4, 4);
      ctx.fillStyle = '#291c10';
      ctx.fillRect(tx + 8, 30, 4, 8);
    }
    ctx.fillStyle = '#291c10';
    ctx.fillRect(72, 46, 16, 16);
    ctx.fillRect(74, 26, 4, 7);
    ctx.fillRect(82, 26, 4, 7);
    // Fosso com água e ponte de madeira
    ctx.fillStyle = '#2f78b4';
    ctx.fillRect(0, 62, w, 11);
    ctx.fillStyle = '#8fc8e8';
    for (const x of [16, 42, 108, 136]) ctx.fillRect(x, 67, 10, 2);
    ctx.fillStyle = '#7c4d28';
    ctx.fillRect(70, 62, 20, 11);
  } else if (mapId === 'desert_town') {
    const grad = ctx.createLinearGradient(0, 0, 0, 52);
    grad.addColorStop(0, '#78b4e3');
    grad.addColorStop(1, '#f3d9a8');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, 52);
    ctx.fillStyle = '#fde68a';
    ctx.beginPath();
    ctx.arc(132, 18, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#cfa96e';
    ctx.fillRect(0, 52, w, 28);
    // Casas de adobe
    ctx.fillStyle = '#b9834c';
    ctx.fillRect(14, 32, 34, 24);
    ctx.fillRect(110, 30, 36, 26);
    ctx.fillStyle = '#9c6838';
    ctx.fillRect(58, 38, 44, 18);
    ctx.fillStyle = '#3f2814';
    ctx.fillRect(26, 44, 10, 12);
    ctx.fillRect(122, 44, 10, 12);
    ctx.fillRect(74, 46, 12, 10);
    // Minarete
    ctx.fillStyle = '#e2c48f';
    ctx.fillRect(72, 12, 16, 44);
    ctx.fillRect(68, 24, 24, 4);
    ctx.fillStyle = '#8a5a44';
    ctx.fillRect(75, 6, 10, 6);
    ctx.fillRect(79, 1, 2, 5);
    ctx.fillStyle = '#3f2814';
    ctx.fillRect(77, 16, 6, 7);
    ctx.fillRect(77, 34, 6, 7);
  } else if (mapId === 'cargo_dock') {
    const grad = ctx.createLinearGradient(0, 0, 0, 50);
    grad.addColorStop(0, '#5f92bd');
    grad.addColorStop(1, '#b6cde0');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, 50);
    ctx.fillStyle = '#475569';
    ctx.fillRect(0, 50, w, 30);
    // Contêineres empilhados coloridos
    ctx.fillStyle = '#3f6212';
    ctx.fillRect(14, 38, 36, 18);
    ctx.fillStyle = '#9a3412';
    ctx.fillRect(16, 22, 32, 16);
    ctx.fillStyle = '#1e40af';
    ctx.fillRect(108, 38, 38, 18);
    ctx.fillStyle = '#b45309';
    ctx.fillRect(112, 22, 32, 16);
    // Guindaste de pórtico com contêiner pendurado
    ctx.fillStyle = '#e8590c';
    ctx.fillRect(52, 8, 5, 48);
    ctx.fillRect(103, 8, 5, 48);
    ctx.fillRect(46, 6, 68, 6);
    ctx.fillStyle = '#1f2937';
    ctx.fillRect(79, 12, 2, 16);
    ctx.fillStyle = '#4d7c0f';
    ctx.fillRect(68, 28, 24, 12);
  } else if (mapId === 'maze_city') {
    drawMazeCityPreview(ctx, w);
  } else if (mapId === 'sky_citadel') {
    drawCitadelPreview(ctx, w, h);
  } else if (mapId === 'sky_foundry') {
    drawFoundryPreview(ctx, w);
  } else if (mapId === 'ice_rink') {
    const grad = ctx.createLinearGradient(0, 0, 0, 50);
    grad.addColorStop(0, '#78bce8');
    grad.addColorStop(1, '#dcf0fc');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, 50);
    // Lago congelado brilhante
    ctx.fillStyle = '#92cdf0';
    ctx.fillRect(0, 50, w, 30);
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.fillRect(20, 54, 42, 4);
    ctx.fillRect(92, 64, 52, 4);
    const drawShape = (color, points) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      points.forEach(([px, py]) => ctx.lineTo(px, py));
      ctx.fill();
    };
    // Icebergs de degraus
    for (const [px, base] of [[6, 56], [134, 54]]) {
      drawShape('#eef9ff', [[px, base], [px + 4, base - 16], [px + 9, base - 16], [px + 12, base - 30],
        [px + 17, base - 30], [px + 22, base]]);
    }
    // Quebra-gelo: casco vermelho com a proa que afina
    drawShape('#b8362c', [[30, 46], [118, 46], [136, 42], [122, 62], [36, 62]]);
    drawShape('#7a5230', [[30, 44], [118, 44], [136, 40], [136, 42], [118, 46], [30, 46]]);
    // Casaria, ponte de comando e chaminé
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(40, 32, 30, 12);
    ctx.fillRect(40, 20, 20, 12);
    ctx.fillStyle = '#334155';
    ctx.fillRect(42, 23, 16, 4);
    ctx.fillRect(38, 18, 24, 3);
    ctx.fillStyle = '#b8362c';
    ctx.fillRect(44, 8, 9, 10);
    ctx.fillStyle = '#334155';
    ctx.fillRect(44, 6, 9, 3);
    // Mastro com vergas
    ctx.fillStyle = '#5b3a1e';
    ctx.fillRect(98, 8, 3, 36);
    ctx.fillRect(89, 18, 21, 2);
    ctx.fillRect(93, 12, 13, 2);
    // Gelo que prende o casco
    drawShape('#eef9ff', [[30, 66], [44, 56], [58, 62], [74, 57], [92, 63], [112, 56], [128, 65]]);
  } else {
    // snow_fort
    const grad = ctx.createLinearGradient(0, 0, 0, 50);
    grad.addColorStop(0, '#8dbbe6');
    grad.addColorStop(1, '#e2effa');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, 50);
    ctx.fillStyle = '#dde9f3';
    ctx.fillRect(0, 50, w, 30);
    // Torre de radar atrás da muralha do forte, hangar e pinheiros
    ctx.fillStyle = '#6b4a2f';
    ctx.fillRect(74, 14, 12, 30);
    ctx.fillStyle = '#7dd3fc';
    ctx.fillRect(68, 8, 24, 6);
    ctx.fillStyle = '#64748b';
    ctx.fillRect(48, 36, 64, 20);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(48, 33, 64, 4);
    ctx.fillStyle = '#334155';
    ctx.fillRect(74, 44, 12, 12);
    ctx.fillStyle = '#475569';
    ctx.fillRect(118, 30, 22, 26);
    ctx.fillStyle = '#b45309';
    ctx.fillRect(116, 27, 26, 4);
    for (const tx of [14, 146]) {
      ctx.fillStyle = '#1e3a2f';
      ctx.beginPath();
      ctx.moveTo(tx, 26);
      ctx.lineTo(tx - 9, 52);
      ctx.lineTo(tx + 9, 52);
      ctx.fill();
    }
  }

  const url = c.toDataURL('image/png');
  _mapPreviewCache.set(mapId, url);
  return url;
}

// ---- Ícones procedurais de Cosméticos (56x56) para a aba de Customização ----
const toCssColor = (color) => `#${color.toString(16).padStart(6, '0')}`;

// Desenho de cada estampa sobre as duas pernas do ícone (x 15..26 e 30..41).
const LEG_WEAR_ICON_MARKS = {
  jeans: [[16, 9, 1, 34], [39, 9, 1, 34], [18, 13, 7, 2], [31, 13, 7, 2]],
  ripped: [[17, 26, 7, 2], [18, 30, 7, 2], [31, 26, 7, 2], [32, 30, 7, 2]],
  cargo: [[12, 24, 6, 9], [38, 24, 6, 9]],
  plaid: [[15, 15, 11, 2], [30, 15, 11, 2], [15, 26, 11, 2], [30, 26, 11, 2], [15, 37, 11, 2], [30, 37, 11, 2], [20, 9, 2, 34], [34, 9, 2, 34]],
  sideStripe: [[15, 9, 3, 18], [38, 9, 3, 18]],
  foldedHem: [[14, 27, 13, 5], [29, 27, 13, 5]],
  flowers: [[18, 14, 6, 2], [20, 12, 2, 6], [33, 23, 6, 2], [35, 21, 2, 6], [19, 25, 4, 2], [33, 12, 4, 2]],
};

function drawLegWearIcon(ctx, style, colorHex, colors) {
  // "Da Roupa" não tem cor própria: o ícone é uma calça cinza com calçado escuro.
  const length = style.length ? Math.round(style.length * 56) : 34;
  ctx.fillStyle = colorHex;
  ctx.fillRect(15, 7, 26, 8);
  ctx.fillRect(15, 9, 11, length);
  ctx.fillRect(30, 9, 11, length);
  ctx.fillStyle = '#d9a982';
  ctx.fillRect(17, 9 + length, 7, 34 - length);
  ctx.fillRect(32, 9 + length, 7, 34 - length);
  ctx.fillStyle = toCssColor(pantsDetailColor(colors, style.detailColor) ?? 0x1e293b);
  for (const mark of LEG_WEAR_ICON_MARKS[style.pattern] ?? [[15, 9, 26, 3]]) ctx.fillRect(...mark);
  ctx.fillStyle = pieceHex(colors, 'shoes', toCssColor(style.shoeColor ?? 0x292524));
  const height = style.footwear === 'flipFlop' ? 3 : style.footwear === 'boot' ? 10 : 6;
  ctx.fillRect(12, 49 - height, 14, height);
  ctx.fillRect(30, 49 - height, 14, height);
}

function drawBearBeanieIcon(ctx, knitHex) {
  const disc = (color, x, y, radius) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  };
  for (const x of [14, 42]) disc(knitHex, x, 15, 8);
  ctx.fillStyle = knitHex;
  ctx.fillRect(16, 10, 24, 10);
  ctx.fillRect(13, 24, 4, 9);
  ctx.fillRect(39, 24, 4, 9);
  ctx.fillRect(14, 19, 28, 5);
  ctx.fillRect(14, 33, 2, 9);
  ctx.fillRect(40, 33, 2, 9);
  disc(knitHex, 15, 44, 3);
  disc(knitHex, 41, 44, 3);
}

function drawPoloIcon(ctx, polo) {
  ctx.fillStyle = toCssColor(polo.pantsColor);
  ctx.fillRect(18, 36, 9, 14);
  ctx.fillRect(29, 36, 9, 14);
  ctx.fillStyle = toCssColor(polo.trimColor);
  ctx.fillRect(20, 12, 6, 5);
  ctx.fillRect(30, 12, 6, 5);
  if (!polo.plainPolo) ctx.fillRect(16, 23, 24, 5);
  ctx.fillRect(8, 29, 8, 3);
  ctx.fillRect(40, 29, 8, 3);
  ctx.fillStyle = '#3f3f46';
  ctx.fillRect(27, 16, 2, 2);
  ctx.fillRect(27, 20, 2, 2);
}

// Na frente, 1 cm da sombra vale 1 pixel; a costeleta encosta na borda do rosto do ícone.
function drawStubbleIcon(ctx, faceId, shadeHex) {
  ctx.fillStyle = shadeHex;
  for (let row = 12; row < 42; row += 1) {
    for (let column = 14; column < 42; column += 1) {
      const offset = column + 0.5 - 28;
      const y = 26 - row - 0.5;
      const onSideburn = y > -2 && Math.abs(offset) > 8;
      const opacity = stubbleOpacity(faceId, onSideburn ? offset + Math.sign(offset) * 18 : offset, y);
      if (opacity === 0) continue;
      ctx.globalAlpha = opacity;
      ctx.fillRect(column, row, 1, 1);
    }
  }
  ctx.globalAlpha = 1;
}

// Queixo saliente: uma sombra embaixo dele e o sulco no meio.
function drawCleftChinIcon(ctx, skinHex) {
  ctx.fillStyle = cleftShadeHex(skinHex);
  ctx.fillRect(20, 40, 16, 2);
  ctx.fillRect(27, 33, 2, 7);
}

function drawPlainTeeIcon(ctx, tee, skinHex) {
  ctx.fillStyle = toCssColor(tee.pantsColor);
  ctx.fillRect(18, 36, 9, 14);
  ctx.fillRect(29, 36, 9, 14);
  ctx.fillStyle = skinHex;
  ctx.fillRect(9, 23, 6, 9);
  ctx.fillRect(41, 23, 6, 9);
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.fillRect(22, 12, 2, 3);
  ctx.fillRect(24, 15, 8, 2);
  ctx.fillRect(32, 12, 2, 3);
}

const _cosmeticIconCache = new Map();

export function createCosmeticIconDataURL(category, itemId, colorHex = '#64748b', background = '#11161d', colors = null,
  skinHex = '#d9a982') {
  const slot = { skinTone: 'skin', hairstyle: 'hair' }[category] ?? category;
  const paint = (original) => pieceHex(colors, slot, original);
  const bodyHex = paint(colorHex);
  const shoeHex = category === 'pants' ? pieceHex(colors, 'shoes', '') : '';
  // Só a manga curta e os cabelos mostram a pele: nos outros ícones ela não entra na chave.
  const showsSkin = category === 'hairstyle' || (category === 'outfit' && COSMETICS.outfits[itemId]?.plainTee);
  const shownSkinHex = showsSkin ? skinHex : '';
  const trimHex = category === 'outfit' || category === 'pants'
    ? pieceHex(colors, `${category}Trim`, '')
    : '';
  const key = `${category}:${itemId}:${background}:${bodyHex}:${paint('')}:${shoeHex}:${trimHex}:${colorHex}:${shownSkinHex}`;
  if (_cosmeticIconCache.has(key)) return _cosmeticIconCache.get(key);
  if (typeof document === 'undefined') return '';

  const s = 56;
  const c = createCanvas(s, s);
  const ctx = c.getContext('2d');
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, s, s);

  if (category === 'outfit') {
    // Silhueta de torso + mangas + calça
    ctx.fillStyle = bodyHex;
    ctx.fillRect(16, 12, 24, 24);
    ctx.fillRect(8, 14, 8, 18);
    ctx.fillRect(40, 14, 8, 18);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(18, 36, 9, 14);
    ctx.fillRect(29, 36, 9, 14);
    const outfit = COSMETICS.outfits[itemId] ? paintOutfit(COSMETICS.outfits[itemId], colors) : null;
    if (outfit?.trimColor) {
      drawPoloIcon(ctx, outfit);
    } else if (outfit?.plainTee) {
      drawPlainTeeIcon(ctx, outfit, skinHex);
    } else if (outfit?.chestIsTrim && pieceHex(colors, 'outfitTrim', '')) {
      // Só com cor escolhida: com a original, o ícone da jaqueta e do moletom não muda.
      ctx.fillStyle = toCssColor(outfit.shirtColor);
      ctx.fillRect(24, 12, 8, 22);
    } else if (itemId === 'terno') {
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(24, 12, 8, 16);
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(26, 14, 4, 14);
    } else if (itemId === 'policia') {
      ctx.fillStyle = '#facc15';
      ctx.fillRect(19, 17, 5, 5);
    } else if (itemId === 'frango') {
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(21, 16, 14, 16);
      ctx.fillStyle = '#f97316';
      ctx.fillRect(18, 44, 9, 6);
      ctx.fillRect(29, 44, 9, 6);
    } else if (itemId === 'casaco_inverno') {
      ctx.fillStyle = '#e7e5e4';
      ctx.fillRect(15, 10, 26, 6);
    } else if (itemId === 'exercito') {
      ctx.fillStyle = '#29361a';
      ctx.fillRect(18, 16, 7, 7);
      ctx.fillRect(30, 24, 8, 7);
    } else if (itemId === 'jason') {
      ctx.fillStyle = '#5c3a21';
      ctx.fillRect(23, 12, 10, 22);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(32, 17, 7, 2);
      ctx.fillRect(31, 21, 8, 2);
      ctx.fillRect(17, 25, 6, 2);
      ctx.fillStyle = '#291c10';
      ctx.fillRect(16, 32, 24, 4);
    } else if (itemId === 'breaking_bad') {
      ctx.fillStyle = '#eab308';
      ctx.fillRect(15, 9, 26, 6);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(27, 13, 2, 22);
    } else if (itemId === 't800') {
      ctx.fillStyle = '#27272a';
      ctx.fillRect(20, 12, 16, 12);
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(30, 14, 2, 19);
      ctx.fillStyle = '#94a3b8';
      ctx.beginPath();
      ctx.arc(23, 24, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#71717a';
      ctx.fillRect(17, 32, 22, 4);
    }
  } else if (category === 'hairstyle') {
    drawHairstyleIcon(ctx, itemId, bodyHex, skinHex);
  } else if (category === 'headgear') {
    // Cabeça base + acessório
    ctx.fillStyle = itemId === 'chicken_head' ? paint('#facc15') : '#d9a982';
    ctx.fillRect(16, 18, 24, 24);
    ctx.fillStyle = '#111827';
    ctx.fillRect(21, 27, 4, 4);
    ctx.fillRect(31, 27, 4, 4);

    if (itemId === 'cap') {
      ctx.fillStyle = paint('#1c1917');
      ctx.fillRect(14, 14, 28, 8);
      ctx.fillRect(14, 19, 34, 4);
    } else if (itemId === 'police_hat') {
      ctx.fillStyle = paint('#172554');
      ctx.fillRect(13, 12, 30, 10);
      ctx.fillStyle = '#09090b';
      ctx.fillRect(14, 20, 28, 3);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(25, 14, 6, 5);
    } else if (itemId === 'army_helmet') {
      ctx.fillStyle = paint('#3f5327');
      ctx.fillRect(13, 12, 30, 14);
    } else if (itemId === 'ski_mask' || itemId === 'skull_mask') {
      ctx.fillStyle = paint('#111827');
      ctx.fillRect(15, 17, 26, 26);
      ctx.fillStyle = '#d9a982';
      ctx.fillRect(19, 25, 18, 6);
      ctx.fillStyle = '#111827';
      ctx.fillRect(22, 26, 3, 3);
      ctx.fillRect(31, 26, 3, 3);
      if (itemId === 'skull_mask') {
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(25, 32, 6, 4);
        ctx.fillRect(21, 37, 14, 5);
      }
    } else if (itemId === 'gas_mask') {
      ctx.fillStyle = paint('#1f2937');
      ctx.fillRect(15, 17, 26, 26);
      ctx.fillStyle = '#0ea5e9';
      ctx.fillRect(19, 23, 18, 7);
      ctx.fillStyle = '#4b5563';
      ctx.fillRect(12, 33, 8, 7);
      ctx.fillRect(36, 33, 8, 7);
      ctx.fillRect(23, 33, 10, 9);
    } else if (itemId === 'chicken_head') {
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(23, 8, 10, 11);
      ctx.fillStyle = '#f97316';
      ctx.fillRect(23, 31, 10, 7);
    } else if (itemId === 'top_hat') {
      ctx.fillStyle = paint('#09090b');
      ctx.fillRect(10, 18, 36, 4);
      ctx.fillRect(17, 4, 22, 15);
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(17, 15, 22, 3);
    } else if (itemId === 'jason_mask') {
      ctx.fillStyle = paint('#e7e5e4');
      ctx.beginPath();
      ctx.arc(28, 29, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#09090b';
      ctx.fillRect(19, 25, 6, 5);
      ctx.fillRect(31, 25, 6, 5);
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(25, 17, 6, 5);
      ctx.fillRect(18, 33, 5, 3);
      ctx.fillRect(33, 33, 5, 3);
      ctx.fillStyle = '#57534e';
      ctx.fillRect(25, 35, 6, 4);
    } else if (itemId === 'heisenberg_hat') {
      // Cabeça careca + chapéu preto + óculos + cavanhaque
      ctx.fillStyle = paint('#111827');
      ctx.fillRect(10, 17, 36, 4);
      ctx.fillRect(17, 7, 22, 11);
      ctx.fillStyle = '#44403c';
      ctx.fillRect(17, 15, 22, 2);
      ctx.fillStyle = '#09090b';
      ctx.fillRect(17, 25, 9, 6);
      ctx.fillRect(30, 25, 9, 6);
      ctx.fillRect(26, 26, 4, 2);
      ctx.fillStyle = '#2b1d12';
      ctx.fillRect(22, 34, 12, 3);
      ctx.fillRect(24, 36, 8, 6);
    } else if (itemId === 't800_head') {
      // Metade direita cromada + olho vermelho cibernético
      ctx.fillStyle = paint('#94a3b8');
      ctx.fillRect(28, 17, 13, 26);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(30, 25, 7, 7);
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(33.5, 28.5, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(29, 35, 9, 4);
    } else if (itemId === 'headphones') {
      ctx.fillStyle = '#1f2937';
      ctx.fillRect(12, 11, 32, 4);
      ctx.fillRect(12, 11, 4, 18);
      ctx.fillRect(40, 11, 4, 18);
      ctx.fillStyle = paint('#f97316');
      ctx.fillRect(9, 24, 9, 15);
      ctx.fillRect(38, 24, 9, 15);
    } else if (itemId === 'bandana') {
      ctx.fillStyle = paint('#14b8a6');
      ctx.fillRect(15, 19, 26, 6);
      ctx.fillRect(41, 19, 6, 6);
      ctx.fillRect(42, 25, 3, 9);
      ctx.fillRect(47, 23, 3, 9);
    } else if (itemId === 'bear_beanie') {
      drawBearBeanieIcon(ctx, paint('#eadfc8'));
    }
  } else if (category === 'vest') {
    if (itemId === 'none') {
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(28, 28, 14, 0, Math.PI * 2);
      ctx.moveTo(18, 38);
      ctx.lineTo(38, 18);
      ctx.stroke();
    } else if (itemId === 'trench_coat') {
      ctx.fillStyle = paint('#292524');
      ctx.fillRect(13, 12, 11, 36);
      ctx.fillRect(32, 12, 11, 36);
      ctx.fillStyle = '#44403c';
      ctx.fillRect(18, 12, 5, 12);
      ctx.fillRect(33, 12, 5, 12);
      ctx.fillRect(13, 27, 30, 4);
      ctx.fillStyle = '#a16207';
      ctx.fillRect(25, 26, 6, 6);
    } else if (itemId === 'backpack') {
      ctx.fillStyle = paint('#475569');
      ctx.fillRect(14, 13, 28, 34);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(22, 8, 12, 5);
      ctx.fillRect(18, 29, 20, 14);
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(18, 22, 20, 2);
    } else {
      ctx.fillStyle = paint(
        itemId === 'police_vest' ? '#1e3a8a' :
        itemId === 'army_vest' ? '#365314' :
        itemId === 'gold_vest' ? '#eab308' : '#18181b');
      ctx.fillRect(14, 14, 28, 28);
      ctx.fillRect(16, 8, 7, 8);
      ctx.fillRect(33, 8, 7, 8);
      if (itemId === 'police_vest') {
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(14, 20, 28, 5);
      } else if (itemId === 'army_vest') {
        ctx.fillStyle = '#273b10';
        ctx.fillRect(17, 30, 6, 8);
        ctx.fillRect(25, 30, 6, 8);
        ctx.fillRect(33, 30, 6, 8);
      }
    }
  } else if (category === 'pants') {
    if (COSMETICS.pants[itemId]) drawLegWearIcon(ctx, COSMETICS.pants[itemId], bodyHex, colors);
  } else if (category === 'face') {
    // Rosto base + barba / óculos / tapa-olho; nas peças de pele, colorHex é a pele em uso.
    ctx.fillStyle = isStubble(itemId) || itemId === 'cleft_chin' ? colorHex : '#d9a982';
    ctx.fillRect(14, 12, 28, 30);
    ctx.fillStyle = '#111827';
    ctx.fillRect(19, 22, 4, 4);
    ctx.fillRect(33, 22, 4, 4);

    if (itemId === 'sunglasses' || itemId === 'aviator' || itemId === 'beard_sunglasses' || itemId === 'goatee_glasses') {
      ctx.fillStyle = paint(itemId === 'aviator' ? '#eab308' : '#09090b');
      ctx.fillRect(13, 20, 30, 3);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(15, 21, 11, 8);
      ctx.fillRect(30, 21, 11, 8);
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.fillRect(17, 22, 4, 2);
      ctx.fillRect(32, 22, 4, 2);
    }
    if (itemId === 'eyepatch' || itemId === 'beard_eyepatch') {
      const patchHex = itemId === 'eyepatch' ? paint('#09090b') : '#09090b';
      ctx.strokeStyle = patchHex;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(14, 17);
      ctx.lineTo(42, 28);
      ctx.stroke();
      ctx.fillStyle = patchHex;
      ctx.fillRect(16, 20, 10, 9);
    }
    if (isStubble(itemId)) drawStubbleIcon(ctx, itemId, paint(stubbleColor(colorHex)));
    if (itemId === 'cleft_chin') drawCleftChinIcon(ctx, colorHex);
    if (itemId === 'mustache') {
      ctx.fillStyle = paint('#2b1d12');
      ctx.fillRect(20, 31, 16, 4);
    }
    if (itemId === 'beard_short') {
      ctx.fillStyle = paint('#2b1d12');
      ctx.fillRect(16, 33, 24, 10);
      ctx.fillRect(20, 30, 16, 3);
    }
    if (itemId === 'beard_full' || itemId === 'beard_sunglasses' || itemId === 'beard_eyepatch') {
      ctx.fillStyle = paint('#2b1d12');
      ctx.fillRect(14, 31, 28, 13);
      ctx.fillRect(18, 42, 20, 7);
    }
    if (itemId === 'goatee_glasses') {
      ctx.fillStyle = paint('#2b1d12');
      ctx.fillRect(21, 31, 14, 3);
      ctx.fillRect(22, 34, 12, 9);
    }
    if (itemId === 'round_glasses') {
      ctx.fillStyle = 'rgba(186,230,253,0.55)';
      ctx.strokeStyle = paint('#78350f');
      ctx.lineWidth = 2;
      for (const x of [21, 35]) {
        ctx.beginPath();
        ctx.arc(x, 24, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.fillStyle = paint('#78350f');
      ctx.fillRect(26, 22, 4, 2);
    }
  } else {
    // skinTone
    ctx.fillStyle = bodyHex;
    ctx.fillRect(12, 12, 32, 32);
    ctx.fillStyle = '#111827';
    ctx.fillRect(19, 24, 5, 5);
    ctx.fillRect(32, 24, 5, 5);
  }

  const url = c.toDataURL('image/png');
  _cosmeticIconCache.set(key, url);
  return url;
}
