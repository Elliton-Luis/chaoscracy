// Ícones dos cabelos: o rosto visto de frente, com o cabelo de cada estilo por cima.

import { ELASTIC_COLOR } from './hair_strands.js';

const SHINE_COLOR = '#ffffff';
// Só no ícone: o grisalho é mais claro que na malha e tem contorno, para aparecer no fundo.
const ICON_GRAY = '#f1f5f9';
const OUTLINE_COLOR = '#111827';
// Meio-tom claro: contrasta com o cabelo escuro e com o branco, no modo claro e no escuro.
const BACKDROP_COLOR = '#aab4c2';
const ELASTIC_HEX = `#${ELASTIC_COLOR.toString(16).padStart(6, '0')}`;

// Retângulos [x, y, largura, altura] na cor do cabelo, num quadro de 56 pontos.
const HAIR_RECTS = {
  default: [[13, 11, 30, 9], [13, 20, 3, 8], [40, 20, 3, 8]],
  friar: [[13, 21, 30, 4], [13, 25, 4, 9], [39, 25, 4, 9]],
  sides_only: [[8, 21, 8, 12], [40, 21, 8, 12]],
  top_only: [[18, 9, 20, 9]],
  comb_over: [[11, 23, 5, 17], [40, 23, 5, 17], [13, 17, 24, 2], [13, 13, 29, 2], [13, 20, 8, 2]],
  sparse_top: [[16, 9, 2, 9], [21, 12, 2, 6], [26, 6, 2, 12], [30, 13, 2, 5], [34, 8, 2, 10],
    [38, 11, 2, 7], [19, 15, 2, 3]],
};

// Cabelos cheios: o que fica atrás do rosto é desenhado antes dele.
const BACK_RECTS = {
  afro: [[8, 8, 40, 26], [12, 4, 32, 6], [5, 14, 46, 14]],
  long_straight: [[10, 14, 36, 40]],
  long_wavy: [[11, 14, 34, 24], [8, 24, 8, 6], [40, 24, 8, 6], [11, 32, 8, 6], [37, 32, 8, 6], [8, 38, 8, 6], [40, 38, 8, 6]],
  curly: [[10, 12, 36, 24], [7, 18, 6, 6], [43, 18, 6, 6], [7, 30, 6, 6], [43, 30, 6, 6], [11, 36, 7, 6], [38, 36, 7, 6]],
  dreads: [[9, 16, 6, 30], [17, 16, 5, 34], [34, 16, 5, 34], [41, 16, 6, 30]],
  box_braids: [[8, 16, 3, 36], [13, 16, 3, 40], [40, 16, 3, 40], [45, 16, 3, 36]],
  ponytail: [[39, 10, 9, 8], [44, 16, 8, 22], [46, 38, 4, 7]],
  bob: [[9, 14, 38, 30]],
  mullet: [[11, 30, 34, 14], [9, 40, 6, 9], [19, 42, 5, 8], [32, 42, 5, 8], [41, 40, 6, 9]],
};
const FRONT_RECTS = {
  afro: [[14, 10, 28, 12], [12, 16, 5, 10], [39, 16, 5, 10]],
  long_straight: [[13, 11, 14, 11], [29, 11, 14, 11], [12, 20, 5, 30], [39, 20, 5, 30]],
  long_wavy: [[13, 10, 30, 11], [12, 20, 6, 8], [38, 20, 6, 8]],
  curly: [[13, 10, 9, 10], [23, 8, 10, 11], [34, 10, 9, 10], [11, 20, 7, 8], [38, 20, 7, 8]],
  dreads: [[14, 10, 6, 13], [22, 8, 5, 12], [29, 9, 5, 13], [36, 10, 6, 12]],
  box_braids: [[15, 12, 4, 9], [21, 11, 4, 9], [27, 11, 4, 9], [33, 11, 4, 9], [38, 12, 4, 9]],
  cornrows: [[17, 12, 2, 8], [21, 11, 2, 9], [25, 11, 2, 9], [29, 11, 2, 9], [33, 11, 2, 9], [37, 12, 2, 8]],
  ponytail: [[15, 12, 26, 8], [36, 9, 8, 6]],
  bun: [[15, 13, 26, 7], [22, 2, 12, 11], [20, 5, 16, 5]],
  mohawk: [[25, 2, 6, 18], [23, 8, 10, 4]],
  quiff: [[17, 4, 22, 9], [15, 10, 26, 10]],
  bob: [[13, 11, 30, 13], [10, 20, 7, 22], [39, 20, 7, 22]],
  buzz: [[16, 15, 24, 4], [16, 19, 3, 6], [37, 19, 3, 6]],
  mullet: [[15, 11, 26, 9], [13, 16, 4, 10], [39, 16, 4, 10]],
};

// Cada fio é uma linha só, do alto da cabeça para fora.
const STRAND_LINES = {
  strand_wavy: [[28, 18], [34, 15], [22, 10], [34, 5], [28, 2]],
  strand_braid: [[28, 18], [38, 14], [46, 18], [43, 23], [47, 28], [43, 33], [46, 39]],
};

function drawStrand(ctx, points, hairHex, width) {
  ctx.strokeStyle = hairHex;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for (const point of points.slice(1)) ctx.lineTo(...point);
  ctx.stroke();
}

function drawShine(ctx) {
  ctx.fillStyle = SHINE_COLOR;
  ctx.fillRect(21, 12, 2, 10);
  ctx.fillRect(17, 16, 10, 2);
}

export function drawHairstyleIcon(ctx, styleId, hairHex, skinHex) {
  ctx.fillStyle = BACKDROP_COLOR;
  ctx.fillRect(0, 0, 56, 56);
  ctx.fillStyle = hairHex;
  for (const rect of BACK_RECTS[styleId] ?? []) ctx.fillRect(...rect);
  ctx.fillStyle = skinHex;
  ctx.fillRect(16, 18, 24, 26);
  ctx.fillStyle = '#111827';
  ctx.fillRect(21, 29, 4, 4);
  ctx.fillRect(31, 29, 4, 4);
  ctx.fillStyle = hairHex;
  for (const rect of HAIR_RECTS[styleId] ?? FRONT_RECTS[styleId] ?? []) ctx.fillRect(...rect);
  const line = STRAND_LINES[styleId];
  // O fio aparece bem mais grosso que na escala do boneco, para ser visto no ícone.
  if (line) drawStrand(ctx, line, hairHex, 4);
  if (styleId === 'strand_braid') {
    ctx.fillStyle = ELASTIC_HEX;
    ctx.fillRect(43, 39, 6, 3);
  }
  if (styleId === 'comb_over') {
    for (const x of [11, 40]) {
      ctx.fillStyle = OUTLINE_COLOR;
      ctx.fillRect(x - 1, 22, 7, 9);
      ctx.fillStyle = ICON_GRAY;
      ctx.fillRect(x, 23, 5, 7);
    }
  }
  if (styleId === 'shiny_bald') drawShine(ctx);
}
