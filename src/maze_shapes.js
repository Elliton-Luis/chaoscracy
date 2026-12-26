// Blocos do labirinto: cor por vértice (`tint`) e material aceso (`glow`).
import { makeBox } from './map_blocks.js';

export const COLORS = {
  stoneNorthWest: 0xc49a80, stoneNorthEast: 0x7ea6c4, stoneSouthWest: 0x8fb58c, stoneSouthEast: 0xaa8cbc,
  stone: 0x9ea6b8, darkStone: 0x6c7488, street: 0xc4ccd8, plaza: 0xffcc98, cream: 0xffe6bc, ochre: 0xf0b060,
  rose: 0xf29c86, blue: 0xa6c4e8, sage: 0xbcd6a4, roofRed: 0xc8503a, roofTeal: 0x3c8c88, roofPlum: 0x84508c,
  wood: 0xc89468, darkWood: 0x7c5a44, leaves: 0x9ccc70,
};
export const GLOWS = { orange: 0xff9a30, cyan: 0x40d8ff, green: 0x70ff70, magenta: 0xff60d0,
  window: 0xffd27a, water: 0x3cb8e8 };

export const tinted = (minX, maxX, minY, maxY, minZ, maxZ, mat, color) =>
  ({ ...makeBox(minX, maxX, minY, maxY, minZ, maxZ, mat), tint: color });

// Bloco pelo centro da base.
export const block = (x, base, z, w, h, d, mat, color) =>
  tinted(x - w / 2, x + w / 2, base, base + h, z - d / 2, z + d / 2, mat, color);

export const stone = (x, base, z, w, h, d, color = COLORS.stone) => block(x, base, z, w, h, d, 'darkStone', color);
export const wood = (x, base, z, w, h, d, color = COLORS.wood) => block(x, base, z, w, h, d, 'wood', color);

export const decoration = (piece) => ({ ...piece, noCollision: true });

// Enfeite aceso, sem colisão: não usa luz dinâmica.
export const glow = (x, base, z, w, h, d, color) =>
  decoration({ x, y: base + h / 2, z, w, h, d, mat: 'concrete', glow: color });
