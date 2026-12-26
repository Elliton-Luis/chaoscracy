// Acabamento das rampas: vigas laterais, travessas, apoios e escoras.
import * as THREE from 'three';
import { RAMP_THICKNESS } from './ramp_solid.js';
import { addExtrusion, createFaceList, describeRamp } from './ramp_faces.js';
import { findEndGap, findSupportBase, isAreaFree } from './ramp_supports.js';

const OVERHANG = 0.04;
// Um pouco além das vigas, para as faces não piscarem.
const TIE_OVERHANG = 0.048;
const SINK = 0.03;
const INSET = 0.01;
const LONG_RUN = 6;
const TWO_SUPPORTS_RUN = 10;
const TIE_LENGTH = 0.24;
const TIE_DROP = 0.06;
// Passa um pouco da ponta, para não piscar com a face final da prancha.
const TIE_PAST_END = 0.005;
const BRACED_HEIGHT = 2.5;
const BRACE = { run: 1.1, depth: 0.18 };
// Vigas e apoios usam o material da rampa; o tom e as medidas mudam o acabamento.
export const RAMP_FINISHES = {
  wood: { beamDepth: 0.58, beamWidth: 0.18, post: 0.26, tint: [0.62, 0.55, 0.5] },
  rust: { beamDepth: 0.54, beamWidth: 0.14, post: 0.22, tint: [0.52, 0.54, 0.6] },
  brick: { beamDepth: 0.62, beamWidth: 0.3, post: 0.44, tint: [0.72, 0.7, 0.68] },
  concrete: { beamDepth: 0.58, beamWidth: 0.24, post: 0.34, tint: [0.66, 0.67, 0.68] },
  ice: { beamDepth: 0.6, beamWidth: 0.28, post: 0.38, tint: [0.72, 0.88, 1.05] },
};

// Viga afinada até o piso: começa sem altura, para a ponta baixa não ter dente.
function addBeam(faces, shape, across, depth) {
  const { length, topAt, yLow, rise } = shape;
  const start = length * (SINK / rise);
  if (!(start < length)) return;
  const bend = length * (depth / rise);
  const lower = bend < length ? [[length, topAt(length) - depth], [bend, yLow]] : [[length, yLow]];
  addExtrusion(faces, shape, [[start, yLow], [length, topAt(length) - SINK], ...lower], across, [0, 1, 3]);
}

// Travessa sob a prancha, entre as posições u0 e u1; `sides` vazio quando as vigas tapam as pontas.
function addTie(faces, shape, [u0, u1], depth, across, sides = across) {
  const { topAt, yLow } = shape;
  const lower = (u) => [u, Math.max(yLow, topAt(u) - depth)];
  if (!(topAt(u0) - SINK > yLow)) return;
  addExtrusion(faces, shape, [[u0, topAt(u0) - SINK], [u1, topAt(u1) - SINK], lower(u1), lower(u0)],
    across, [0], sides);
}

// Rampa que sai de uma laje: a travessa de baixo encosta na borda dela.
function addStartTie(faces, shape) {
  const { width, topAt, yLow } = shape;
  const under = yLow - RAMP_THICKNESS;
  addExtrusion(faces, shape, [[0, yLow - 0.005], [TIE_LENGTH, topAt(TIE_LENGTH) - SINK], [TIE_LENGTH, under], [0, under]],
    [-TIE_OVERHANG, width + TIE_OVERHANG], [0]);
}

// Fecha só no desenho a folga entre a ponta alta e o piso de destino.
function addLandingLip(faces, shape, ramp, surroundings) {
  const gap = findEndGap(shape, ramp, surroundings);
  if (!gap.canClose) return;
  const { length, width, yHigh } = shape;
  const end = length + gap.size;
  addExtrusion(faces, shape, [[length, yHigh - 0.005], [end, yHigh - 0.005], [end, yHigh - RAMP_THICKNESS],
    [length, yHigh - RAMP_THICKNESS]], [0, width], [3]);
}

function addBrace(faces, shape, ramp, surroundings, u, base, across, depth) {
  const { topAt, area } = shape;
  const head = topAt(u) - depth;
  const tip = u - BRACE.run;
  const foot = head - BRACE.run;
  if (head - base < BRACED_HEIGHT || tip < 0 || !isAreaFree(area(tip, u, ...across), foot, head, ramp, surroundings)) return;
  const reach = topAt(tip) - depth + 0.08;
  addExtrusion(faces, shape, [[u, foot], [u, foot + BRACE.depth], [tip, reach + BRACE.depth], [tip, reach]],
    across, [0, 2]);
}

function addSupports(faces, shape, ramp, surroundings, { post, beamDepth }) {
  const { length, width, topAt, area } = shape;
  const last = length - post - 0.05;
  for (const u of length > TWO_SUPPORTS_RUN ? [length * 0.55, last] : [last]) {
    for (const v of [INSET, width - INSET - post]) {
      const base = findSupportBase(area(u, u + post, v, v + post), ramp, surroundings);
      if (base === null) continue;
      const head = topAt(u) - 0.05;
      addExtrusion(faces, shape, [[u, base], [u + post, base], [u + post, head], [u, head]], [v, v + post], [0, 2]);
      if (u === last) addBrace(faces, shape, ramp, surroundings, u, base, [v, v + post], beamDepth);
    }
  }
}

function tintVertices(geo, tint) {
  const colors = new Float32Array(geo.attributes.position.count * 3);
  for (let i = 0; i < colors.length; i++) colors[i] = tint[i % 3];
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

// Tudo numa geometria só; `surroundings` tem os blocos, as rampas e os buracos do mapa.
export function createRampTrimGeometry(ramp, surroundings) {
  const finish = RAMP_FINISHES[ramp.mat] ?? RAMP_FINISHES.concrete;
  const shape = describeRamp(ramp);
  const { length, width, yLow } = shape;
  const { beamWidth, beamDepth } = finish;
  const faces = createFaceList();
  addBeam(faces, shape, [-OVERHANG, beamWidth], beamDepth);
  addBeam(faces, shape, [width - beamWidth, width + OVERHANG], beamDepth);
  addTie(faces, shape, [length - TIE_LENGTH, length + TIE_PAST_END], beamDepth + TIE_DROP, [-TIE_OVERHANG, width + TIE_OVERHANG]);
  if (length > LONG_RUN) {
    addTie(faces, shape, [length * 0.55 - TIE_LENGTH, length * 0.55], beamDepth - TIE_DROP,
      [beamWidth, width - beamWidth], []);
  }
  if (yLow > 0.05) addStartTie(faces, shape);
  addLandingLip(faces, shape, ramp, surroundings);
  addSupports(faces, shape, ramp, surroundings, finish);
  const geo = faces.build();
  return geo && tintVertices(geo, finish.tint);
}
