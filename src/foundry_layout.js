// Planta do andar alto da Fundição Celeste: pisos das passarelas e rampas que sobem até eles.
import { makeRamp } from './map_blocks.js';

export const HIGH_FLOOR = 8;
export const PLATEAU_TOP = 12.4;
export const DECK_SLAB = 0.3;
export const FURNACES = [{ x: -22, z: -12, height: 19 }, { x: 22, z: -12, height: 17 }];
export const FURNACE_GALLERY_HALF = 5;
export const FURNACE_BODY = 5;
// Onde a plataforma interna do galpão encontra a passarela leste.
export const SHED_DOOR = { minX: 35.3, maxX: 35.7, minZ: 19, maxZ: 22.6 };

const rect = (minX, maxX, minZ, maxZ) => ({ minX, maxX, minZ, maxZ });

export const CATWALKS = [
  rect(-38, -35.2, -29.2, 45.5),
  rect(35.7, 38, -29.2, 45.5),
  rect(-38, 38, 45.5, 48.5),
  rect(-70, -38, 36.2, 39.2),
  rect(38, 70, 36.2, 39.2),
  rect(-70, -48, -32.8, -29.8),
  rect(48, 70, -32.8, -29.8),
  rect(-35.2, -27, -13.5, -10.5),
  rect(27, 35.7, -13.5, -10.5),
];

// Cada galeria são quatro pisos em volta do corpo do forno.
export const GALLERIES = FURNACES.flatMap(({ x, z }) => {
  const [out, core] = [FURNACE_GALLERY_HALF, FURNACE_BODY / 2];
  return [
    rect(x - out, x + out, z - out, z - core), rect(x - out, x + out, z + core, z + out),
    rect(x - out, x - core, z - core, z + core), rect(x + core, x + out, z - core, z + core),
  ];
});

// Pisos de 8 m que o mapa já tinha: a ponte norte e os dois andares das torres.
export const OLD_DECKS = [rect(-38, 38, -32.8, -29.2), rect(-48, -38, -36, -26), rect(38, 48, -36, -26)];

// O que já ocupa a borda desses pisos e não pode receber guarda-corpo por cima.
export const RAIL_BLOCKERS = [
  rect(-20.25, -15.75, -29.6, -29.2), rect(15.75, 20.25, -29.6, -29.2), rect(-2.5, 2.5, -32.8, -32.4),
  ...[-47, -39, 39, 47].flatMap((x) => [-35, -27].map((z) => rect(x - 0.5, x + 0.5, z - 0.5, z + 0.5))),
  rect(38, 48, -26.4, -26), rect(-48, -38, -26.4, -26), SHED_DOOR,
];

const climb = (minX, minZ, maxZ, dir) => makeRamp(minX, minX + 2.6, 0, HIGH_FLOOR, minZ, maxZ, dir, 'rust');

export const CLIMBS = [
  climb(-44.4, -52, -36, '+z'), climb(41.8, -52, -36, '+z'),
  climb(-19.3, -52, -32.8, '+z'), climb(16.7, -52, -32.8, '+z'),
  climb(-20, 48.5, 61.5, '-z'), climb(16.7, 48.5, 61.5, '-z'),
  climb(-64, 39.2, 52.2, '-z'), climb(61.4, 39.2, 52.2, '-z'),
  climb(-64, -51, -32.8, '+z'), climb(61.4, -51, -32.8, '+z'),
  // Do miolo do pátio para as passarelas do sul e para as galerias dos altos-fornos.
  climb(-50, 23.2, 36.2, '+z'), climb(47.4, 23.2, 36.2, '+z'),
  climb(3.4, 48.5, 61.5, '-z'), climb(34, 48.5, 61.5, '-z'),
  // Dentro do galpão: do chão à plataforma, em que se entra de lado no alto da rampa.
  makeRamp(29.6, 31, 0, HIGH_FLOOR, 16, 26.5, '-z', 'rust'),
  climb(-23.3, -7, 6, '-z'), climb(20.7, -7, 6, '-z'),
  climb(-70, 23.2, 36.2, '+z'), climb(67.4, 23.2, 36.2, '+z'),
  climb(-70, -29.8, -15.8, '-z'), climb(67.4, -29.8, -15.8, '-z'),
  // Do miolo norte para a ponte, por uma falha da esteira.
  climb(-11.6, -29.2, -15, '-z'), climb(9, -29.2, -15, '-z'),
];

// Rampa central: do pátio direto ao platô. O trecho alto dela já faz parte do andar alto.
export const CENTRAL_CLIMB = makeRamp(3.3, 5.9, 0, PLATEAU_TOP, -4, 26, '-z', 'rust');
export const CENTRAL_HIGH_PART = makeRamp(3.3, 5.9, PLATEAU_TOP * 19 / 30, PLATEAU_TOP, -4, 7, '-z', 'rust');

export const PLATEAU_RAMPS = [
  makeRamp(-1.5, 1.5, HIGH_FLOOR, PLATEAU_TOP, -29.2, -20, '+z', 'rust'),
];
