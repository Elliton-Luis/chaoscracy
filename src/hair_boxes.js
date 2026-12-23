// Blocos dos cabelos cheios: [x0, y0, z0, x1, y1, z1] no espaço da cabeça, e o recorte que cada
// peça faz neles. O recorte garante que nada atravessa o rosto nem as peças de cabeça.

const SLIVER = 0.004;
const FAR = 1;

export const box = (x0, x1, y0, y1, z0, z1) => [x0, y0, z0, x1, y1, z1];
export const mirrored = ([x0, y0, z0, x1, y1, z1]) => [-x1, y0, z0, -x0, y1, z1];
export const bothSides = (item) => [item, mirrored(item)];
const above = (height) => box(-FAR, FAR, height, FAR, -FAR, FAR);

// Os olhos e o meio do rosto ficam sempre livres. O corte vai até dentro da cabeça, onde o
// cabelo não aparece.
const FACE_ZONE = box(-0.146, 0.146, -FAR, 0.074, -FAR, 0.02);

const GEAR_ZONES = {
  cap: [above(0.098)],
  police_hat: [above(0.106)],
  top_hat: [above(0.134)],
  army_helmet: [above(0.024)],
  bear_beanie: [above(0.084), ...bothSides(box(0.13, 0.2, -0.155, 0.09, -0.012, 0.114))],
  headphones: [
    above(0.196),
    ...bothSides(box(0.148, 0.3, -0.072, 0.3, -0.062, 0.062)),
  ],
  bandana: [
    box(-0.181, 0.181, 0.056, 0.124, -0.181, 0.181),
    box(-0.08, 0.08, -0.062, 0.128, 0.16, 0.218),
  ],
  jason_mask: [
    box(-0.176, 0.176, -0.172, 0.172, -FAR, -0.142),
    box(-0.175, 0.175, 0.004, 0.056, -0.182, 0.182),
  ],
  // A metade direita do T-800 é metal: lá não nasce cabelo.
  t800_head: [box(0, 0.178, -0.173, 0.181, -FAR, 0.165)],
};

// Tira "zone" de "item" e devolve os blocos que sobram.
function subtract(item, zone) {
  const overlaps = [0, 1, 2].every((axis) => item[axis] < zone[axis + 3] && item[axis + 3] > zone[axis]);
  if (!overlaps) return [item];
  const pieces = [];
  const rest = [...item];
  for (let axis = 0; axis < 3; axis++) {
    if (rest[axis] < zone[axis]) {
      const piece = [...rest];
      piece[axis + 3] = zone[axis];
      pieces.push(piece);
      rest[axis] = zone[axis];
    }
    if (rest[axis + 3] > zone[axis + 3]) {
      const piece = [...rest];
      piece[axis] = zone[axis + 3];
      pieces.push(piece);
      rest[axis + 3] = zone[axis + 3];
    }
  }
  return pieces;
}

// Gola alta do casaco de inverno e do traje com capuz.
const COLLAR_ZONE = box(-0.246, 0.246, -FAR, -0.059, -0.161, 0.184);

export function clipToGear(boxes, headId, { highCollar = false } = {}) {
  let pieces = boxes;
  const collar = highCollar ? [COLLAR_ZONE] : [];
  for (const zone of [FACE_ZONE, ...(GEAR_ZONES[headId] ?? []), ...collar]) {
    pieces = pieces.flatMap((item) => subtract(item, zone));
  }
  return pieces.filter((item) => [0, 1, 2].every((axis) => item[axis + 3] - item[axis] > SLIVER));
}
