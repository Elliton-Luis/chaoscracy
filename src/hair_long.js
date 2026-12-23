// Cabelos compridos. "head" fica preso à cabeça; "tail" cai pelas costas e balança.
// Atrás do tronco, a queda começa em z 0.22, fora dos coletes e do sobretudo. Dos lados, o cabelo
// para acima dos ombros (y -0.115).

import { bothSides, box } from './hair_boxes.js';

const BACK = 0.22;

// Alto da cabeça e nuca, comuns aos cabelos que cobrem tudo.
export const scalp = ({ height = 0.19, side = 0.166 } = {}) => [
  box(-side, side, 0.146, height, -0.156, 0.166),
  box(-side, side, -0.052, 0.156, 0.142, 0.182),
];

// Mechas verticais da nuca para baixo: uma por posição em x, cada uma com o próprio comprimento.
function strips(count, { width, step, top, bottoms, depth }) {
  return Array.from({ length: count }, (_, index) => {
    const x = (index - (count - 1) / 2) * step;
    const z = BACK + (index % 2) * 0.008;
    return box(x - width / 2, x + width / 2, bottoms[index % bottoms.length], top + (index % 3) * 0.003, z, z + depth);
  });
}

// Gomos alternados: dão a trama das tranças e as ondas.
function segments({ x, z, top, bottom, step, width, shift, depth }) {
  const count = Math.ceil((top - bottom) / step);
  const size = (top - bottom) / count;
  return Array.from({ length: count }, (_, index) => {
    const offset = shift[index % shift.length];
    const half = width[index % width.length] / 2;
    const y = top - index * size;
    return box(x + offset - half, x + offset + half, y - size - 0.002, y, z, z + depth);
  });
}

function longStraight() {
  return {
    head: [
      ...scalp().slice(1),
      // Risca no meio: os dois lados do alto quase se encontram.
      ...bothSides(box(0.004, 0.172, 0.146, 0.198, -0.162, 0.17)),
      ...bothSides(box(0.152, 0.184, -0.115, 0.17, -0.06, 0.17)),
    ],
    tail: [box(-0.172, 0.172, -0.5, 0.06, BACK, BACK + 0.04)],
  };
}

function longWavy() {
  const waves = [0, 0.014, 0, -0.014];
  const lock = (x) => segments({ x, z: BACK, top: 0.06, bottom: -0.25, step: 0.045, width: [0.088, 0.078], shift: waves, depth: 0.045 });
  const sideLock = (x) => segments({ x, z: -0.04, top: 0.15, bottom: -0.115, step: 0.044, width: [0.034, 0.05], shift: [0, 0.008], depth: 0.2 });
  return {
    head: [...scalp({ height: 0.202, side: 0.172 }), ...sideLock(0.172), ...sideLock(-0.172)],
    tail: [-0.13, -0.044, 0.044, 0.13].flatMap(lock),
  };
}

function dreads() {
  const top = [-0.12, -0.06, 0, 0.06, 0.12].flatMap((x, column) => [-0.1, -0.035, 0.03, 0.095].map((z, row) => {
    const lift = ((column + 2 * row) % 3) * 0.012;
    return box(x - 0.026, x + 0.026, 0.146, 0.188 + lift, z - 0.028, z + 0.028);
  }));
  const hanging = [-0.04, 0.015, 0.07, 0.125].flatMap((z, index) => bothSides(
    box(0.15 + (index % 2) * 0.012, 0.192 + (index % 2) * 0.012, [-0.115, -0.08, -0.105, -0.095][index], 0.158 - index * 0.004, z - 0.022, z + 0.022),
  ));
  return {
    head: [...scalp({ height: 0.168 }), ...top, ...hanging],
    tail: strips(7, { width: 0.042, step: 0.054, top: 0.11, bottoms: [-0.2, -0.27, -0.16, -0.25, -0.18], depth: 0.042 }),
  };
}

function boxBraids() {
  const braid = (x, z, bottom) => segments({ x, z, top: 0.08, bottom, step: 0.034, width: [0.03, 0.02], shift: [0], depth: 0.026 });
  const sideBraid = (z, index) => bothSides(box(0.154 + (index % 2) * 0.008, 0.176 + (index % 2) * 0.008, -0.115, 0.16 - index * 0.004, z, z + 0.022));
  const rows = [-0.14, -0.084, -0.028, 0.028, 0.084, 0.14].map((x) => box(x - 0.022, x + 0.022, 0.146, 0.178, -0.158, 0.17));
  return {
    head: [...rows, ...scalp().slice(1), ...[-0.04, 0, 0.04, 0.08, 0.12].flatMap(sideBraid)],
    tail: [-0.15, -0.1, -0.05, 0, 0.05, 0.1, 0.15].flatMap((x, index) => braid(x, BACK + (index % 2) * 0.012, index % 2 ? -0.44 : -0.49)),
  };
}

function ponytail() {
  return {
    head: [
      ...scalp({ height: 0.176, side: 0.158 }),
      ...bothSides(box(0.146, 0.158, 0.046, 0.152, -0.06, 0.147)),
      box(-0.05, 0.05, 0.07, 0.15, 0.17, 0.236),
    ],
    tail: [
      box(-0.055, 0.055, -0.02, 0.13, BACK + 0.008, BACK + 0.095),
      box(-0.064, 0.064, -0.17, -0.016, BACK + 0.004, BACK + 0.086),
      box(-0.046, 0.046, -0.26, -0.166, BACK, BACK + 0.064),
      box(-0.024, 0.024, -0.31, -0.256, BACK, BACK + 0.04),
    ],
  };
}

function bob() {
  return {
    head: [
      ...scalp({ height: 0.21, side: 0.178 }),
      // Franja reta.
      box(-0.176, 0.176, 0.076, 0.168, -0.184, -0.146),
      // Laterais que abrem na altura do queixo, num corte reto.
      ...bothSides(box(0.152, 0.192, -0.115, 0.19, -0.11, 0.172)),
      ...bothSides(box(0.158, 0.212, -0.115, -0.05, -0.106, 0.176)),
      box(-0.19, 0.19, -0.052, 0.19, 0.15, 0.2),
    ],
    tail: [box(-0.19, 0.19, -0.115, -0.03, BACK - 0.02, BACK + 0.026)],
  };
}

function mullet() {
  return {
    head: [
      ...scalp({ height: 0.196, side: 0.162 }),
      ...bothSides(box(0.146, 0.162, 0.05, 0.156, -0.12, 0.147)),
      ...bothSides(box(0.146, 0.176, -0.11, 0.07, 0.076, 0.16)),
    ],
    tail: [
      box(-0.15, 0.15, -0.12, 0.05, BACK, BACK + 0.05),
      box(-0.18, 0.18, -0.21, -0.116, BACK + 0.004, BACK + 0.06),
      ...[-0.135, -0.045, 0.045, 0.135].map((x) => box(x - 0.028, x + 0.028, -0.27, -0.206, BACK + 0.008, BACK + 0.052)),
    ],
  };
}

export const LONG_STYLES = {
  long_straight: longStraight,
  long_wavy: longWavy,
  dreads,
  box_braids: boxBraids,
  ponytail,
  bob,
  mullet,
};
