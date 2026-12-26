// Dois altos-fornos, com a galeria de 8 m em volta, e as duas chaminés.
import { makeBlock } from './map_blocks.js';
import { FURNACE_BODY, FURNACES } from './foundry_layout.js';

const CHIMNEYS = [{ x: -29, z: -47, height: 28 }, { x: 31, z: 60, height: 25 }];

const MOUTH_COLOR = 0xff5a0a;
const TAP_DEPTH = 0.12;
const glow = (box, paint) => ({ ...box, paint });

// O corpo é uma peça só, do chão ao topo: a galeria fica em volta dele.
function makeFurnace({ x, z, height }) {
  return [
    makeBlock(x, 0, z, FURNACE_BODY, height, FURNACE_BODY, 'brick'),
    makeBlock(x, height, z, FURNACE_BODY + 0.6, 0.8, FURNACE_BODY + 0.6, 'rust'),
    // Boca acesa no topo e porta de corrida no pé, nas faces norte e sul.
    glow(makeBlock(x, height + 0.8, z, 3.6, 1.6, 3.6, 'rust'), MOUTH_COLOR),
    ...[-1, 1].map((side) => glow(
      makeBlock(x, 0.3, z + side * (FURNACE_BODY / 2 + TAP_DEPTH / 2), 2.2, 2, TAP_DEPTH, 'rust'), MOUTH_COLOR)),
  ];
}

function makeChimney({ x, z, height }) {
  return [
    makeBlock(x, 0, z, 3, height, 3, 'brick'),
    makeBlock(x, height, z, 3.6, 0.6, 3.6, 'concrete'),
    makeBlock(x, height + 0.6, z, 2.4, 0.8, 2.4, 'darkStone'),
  ];
}

export const makeFurnacesAndChimneys = () => [...FURNACES.flatMap(makeFurnace), ...CHIMNEYS.flatMap(makeChimney)];
