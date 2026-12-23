// Cabelos cheios: os curtos ficam aqui e os compridos em hair_long.js. Cada cabelo vira no máximo
// duas malhas, a que fica presa à cabeça e a que balança.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { bothSides, box, clipToGear } from './hair_boxes.js';
import { LONG_STYLES, scalp } from './hair_long.js';

// Ponto em torno do qual o comprimento balança, na nuca.
const TAIL_PIVOT = [0, 0.02, 0.22];
// Com a mochila, o que passa abaixo da alça cai por fora dela.
const PACK_LINE = -0.11;
const PACK_OFFSET = 0.155;

// Cacho de cubos dentro de um elipsoide. Os tamanhos alternam para a superfície ficar crespa.
function cluster({ center, radius, step, sizes, floor }) {
  const boxes = [];
  const reach = radius.map((value) => Math.ceil(value / step));
  for (let i = -reach[0]; i <= reach[0]; i++) {
    for (let j = -reach[1]; j <= reach[1]; j++) {
      for (let k = -reach[2]; k <= reach[2]; k++) {
        const at = [center[0] + i * step, center[1] + j * step, center[2] + k * step];
        const inside = [i, j, k].reduce((sum, n, axis) => sum + (n * step / radius[axis]) ** 2, 0) <= 1;
        const hidden = Math.abs(at[0]) < 0.1 && at[1] < 0.11 && Math.abs(at[2]) < 0.1;
        const half = sizes[Math.abs(i + 2 * j + 3 * k) % sizes.length] / 2;
        if (!inside || hidden || at[1] - half < floor) continue;
        boxes.push(box(at[0] - half, at[0] + half, at[1] - half, at[1] + half, at[2] - half, at[2] + half));
      }
    }
  }
  return boxes;
}

const afro = () => ({
  head: [
    ...cluster({ center: [0, 0.092, 0.028], radius: [0.27, 0.235, 0.23], step: 0.066, sizes: [0.072, 0.084, 0.078], floor: -0.06 }),
    // Fecha a testa, acima dos olhos.
    box(-0.163, 0.163, 0.074, 0.19, -0.168, -0.14),
  ],
});

const curly = () => ({
  head: [
    // Base rente à cabeça, para não aparecer pele entre os cachos.
    ...scalp({ height: 0.186, side: 0.17 }),
    ...bothSides(box(0.146, 0.17, -0.062, 0.17, -0.064, 0.168)),
    box(-0.162, 0.162, -0.1, 0.0, 0.144, 0.172),
    // Linha reta do cabelo na testa.
    box(-0.164, 0.164, 0.112, 0.182, -0.166, -0.14),
    ...cluster({ center: [0, 0.05, 0.018], radius: [0.212, 0.19, 0.19], step: 0.048, sizes: [0.043, 0.062, 0.052], floor: -0.115 }),
    // Os cachos que descem até o queixo passam por fora das alças dos coletes.
    ...bothSides(box(0.197, 0.228, -0.152, -0.066, -0.052, 0.008)),
    ...bothSides(box(0.201, 0.234, -0.138, -0.058, 0.022, 0.084)),
  ],
});

function cornrows() {
  const rows = [-0.132, -0.088, -0.044, 0, 0.044, 0.088, 0.132].flatMap((x) => [
    box(x - 0.014, x + 0.014, 0.156, 0.176, -0.158, 0.158),
    box(x - 0.014, x + 0.014, -0.06, 0.17, 0.146, 0.171),
  ]);
  const sideRows = [0.035, 0.085, 0.128].flatMap((y) => bothSides(box(0.146, 0.165, y - 0.013, y + 0.013, -0.09, 0.152)));
  return { head: [...rows, ...sideRows] };
}

const bun = () => ({
  head: [
    ...scalp({ height: 0.175, side: 0.157 }),
    ...bothSides(box(0.146, 0.157, 0.05, 0.152, -0.07, 0.147)),
    box(-0.052, 0.052, 0.168, 0.196, 0.022, 0.13),
    box(-0.082, 0.082, 0.19, 0.3, 0.012, 0.14),
    box(-0.06, 0.06, 0.296, 0.326, 0.034, 0.118),
    box(-0.098, 0.098, 0.214, 0.276, 0.04, 0.112),
  ],
});

// Crista alta e contínua, da testa até a nuca. As larguras alternam para as faces não coincidirem.
function mohawk() {
  const heights = [0.085, 0.12, 0.142, 0.156, 0.15, 0.132, 0.108];
  const spikes = heights.map((height, index) => {
    const half = index % 2 ? 0.027 : 0.022;
    const z = -0.166 + index * 0.048;
    return box(-half, half, 0.146, 0.16 + height, z, z + 0.052);
  });
  return { head: [...spikes, box(-0.032, 0.032, -0.06, 0.2, 0.144, 0.194)] };
}

const quiff = () => ({
  head: [
    box(-0.12, 0.12, 0.146, 0.27, -0.19, -0.09),
    box(-0.11, 0.11, 0.262, 0.3, -0.166, -0.07),
    box(-0.13, 0.13, 0.146, 0.232, -0.096, 0.02),
    box(-0.14, 0.14, 0.146, 0.198, 0.014, 0.162),
    // Une o topete ao cabelo dos lados e da nuca.
    box(-0.161, 0.161, 0.142, 0.174, -0.158, 0.167),
    box(-0.156, 0.156, 0.02, 0.158, 0.144, 0.164),
    ...bothSides(box(0.146, 0.157, 0.052, 0.15, -0.09, 0.148)),
  ],
});

const buzz = () => ({
  head: [
    box(-0.156, 0.156, 0.148, 0.169, -0.156, 0.156),
    box(-0.156, 0.156, -0.05, 0.154, 0.144, 0.157),
    ...bothSides(box(0.144, 0.157, 0.046, 0.15, -0.11, 0.146)),
  ],
});

const STYLES = { afro, curly, cornrows, bun, mohawk, quiff, buzz, ...LONG_STYLES };

export const FULL_STYLES = new Set(Object.keys(STYLES));

function moveOutOfBackpack(tail) {
  const moved = [];
  for (const [x0, y0, z0, x1, y1, z1] of tail) {
    if (y1 > PACK_LINE) moved.push(box(x0, x1, Math.max(y0, PACK_LINE), y1, z0, z1));
    if (y0 < PACK_LINE) moved.push(box(x0, x1, y0, Math.min(y1, PACK_LINE), z0 + PACK_OFFSET, z1 + PACK_OFFSET));
  }
  if (!tail.some((item) => item[1] < PACK_LINE)) return moved;
  // Ponte por cima da mochila, para o comprimento não ficar solto no ar.
  const left = Math.min(...tail.map((item) => item[0]));
  const right = Math.max(...tail.map((item) => item[3]));
  const [, , z] = TAIL_PIVOT;
  moved.push(box(left, right, PACK_LINE - 0.004, PACK_LINE + 0.026, z + 0.002, z + PACK_OFFSET + 0.03));
  return moved;
}

// Blocos finais, já recortados pelas peças: servem à malha e à conferência por script.
export function fullHairBoxes(style, { headId, vestId, highCollar }) {
  const { head, tail = [] } = STYLES[style]();
  const hanging = vestId === 'backpack' ? moveOutOfBackpack(tail) : tail;
  return { head: clipToGear(head, headId, { highCollar }), tail: clipToGear(hanging, headId, { highCollar }) };
}

function createMesh(boxes, material, [px, py, pz]) {
  const parts = boxes.map(([x0, y0, z0, x1, y1, z1]) => new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0)
    .translate((x0 + x1) / 2 - px, (y0 + y1) / 2 - py, (z0 + z1) / 2 - pz));
  const mesh = new THREE.Mesh(mergeGeometries(parts), material);
  mesh.position.set(px, py, pz);
  for (const part of parts) part.dispose();
  return mesh;
}

// Devolve a malha que balança, ou null.
export function addFullHair(head, style, { hairMaterial, ...wearing }) {
  const boxes = fullHairBoxes(style, wearing);
  if (boxes.head.length) head.add(createMesh(boxes.head, hairMaterial, [0, 0, 0]));
  if (!boxes.tail.length) return null;
  const tail = createMesh(boxes.tail, hairMaterial, TAIL_PIVOT);
  head.add(tail);
  return tail;
}
