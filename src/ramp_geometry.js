// Geometria da prancha das rampas. Não depende de World.
import { RAMP_THICKNESS } from './ramp_solid.js';
import { createFaceList, describeRamp } from './ramp_faces.js';

export { createRampTrimGeometry, RAMP_FINISHES } from './ramp_trim.js';

export function createRampGeometry(ramp) {
  const { length, width, point, topAt, yLow, rise } = describeRamp(ramp);
  const bend = Math.min(length, length * (RAMP_THICKNESS / Math.max(0.001, rise)));
  const bottomAt = (u) => Math.max(yLow, topAt(u) - RAMP_THICKNESS);
  const inside = point(length * 0.75, width / 2, (topAt(length * 0.75) + bottomAt(length * 0.75)) / 2);
  const faces = createFaceList();
  const top = (u, v) => point(u, v, topAt(u));
  const bottom = (u, v) => point(u, v, bottomAt(u));
  faces.addFace([top(0, 0), top(length, 0), top(length, width), top(0, width)], inside);
  faces.addFace([bottom(0, 0), bottom(bend, 0), bottom(bend, width), bottom(0, width)], inside);
  faces.addFace([bottom(bend, 0), bottom(length, 0), bottom(length, width), bottom(bend, width)], inside);
  for (const v of [0, width]) faces.addFace([top(0, v), top(length, v), bottom(length, v), bottom(bend, v)], inside);
  faces.addFace([top(length, 0), top(length, width), bottom(length, width), bottom(length, 0)], inside);
  return faces.build();
}
