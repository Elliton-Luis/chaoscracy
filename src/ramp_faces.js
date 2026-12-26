// Faces das peças de uma rampa, nos eixos próprios dela: `u` sobe, `v` atravessa, `y` é a altura.
import * as THREE from 'three';

const TEXTURE_TILE = 2.6;

export function describeRamp(ramp) {
  const { minX, maxX, minZ, maxZ, yLow, yHigh, dir } = ramp;
  const alongX = dir.endsWith('x');
  const forward = dir.startsWith('+');
  const length = alongX ? maxX - minX : maxZ - minZ;
  const width = alongX ? maxZ - minZ : maxX - minX;
  const start = alongX ? (forward ? minX : maxX) : (forward ? minZ : maxZ);
  const along = (u) => start + (forward ? u : -u);
  const point = (u, v, y) => alongX ? [along(u), y, minZ + v] : [minX + v, y, along(u)];
  const topAt = (u) => yLow + (yHigh - yLow) * (u / length);
  // Área no plano do chão entre duas posições ao longo e através da rampa.
  const area = (u0, u1, v0, v1) => {
    const [ax, , az] = point(u0, v0, 0), [bx, , bz] = point(u1, v1, 0);
    return { minX: Math.min(ax, bx), maxX: Math.max(ax, bx), minZ: Math.min(az, bz), maxZ: Math.max(az, bz) };
  };
  return { length, width, point, topAt, area, yLow, yHigh, rise: yHigh - yLow };
}

export function createFaceList() {
  const positions = [], normals = [], uvs = [], indices = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), normal = new THREE.Vector3();
  // `inside` é um ponto dentro da peça: ele decide para que lado a face olha.
  const addFace = (corners, inside) => {
    const points = corners.filter((p, i) => Math.hypot(...p.map((n, k) => n - corners[(i + 1) % corners.length][k])) > 1e-6);
    if (points.length < 3) return;
    a.fromArray(points[0]);
    normal.fromArray(points[1]).sub(a).cross(c.fromArray(points[2]).sub(a)).normalize();
    if (normal.dot(b.fromArray(inside).sub(a)) > 0) {
      points.reverse();
      normal.negate();
    }
    const first = positions.length / 3;
    const flat = Math.abs(normal.y) > 0.5, sideways = Math.abs(normal.x) > Math.abs(normal.z);
    for (const [x, y, z] of points) {
      positions.push(x, y, z);
      normals.push(normal.x, normal.y, normal.z);
      uvs.push((flat || !sideways ? x : z) / TEXTURE_TILE, (flat ? z : y) / TEXTURE_TILE);
    }
    for (let i = 2; i < points.length; i++) indices.push(first, first + i - 1, first + i);
  };
  const build = () => {
    if (!indices.length) return null;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    return geo;
  };
  return { addFace, build };
}

// Perfil visto de lado (pares `u`, `y`) esticado de v0 a v1; `hidden` são as bordas sem face.
export function addExtrusion(faces, { point }, profile, [v0, v1], hidden = [], sides = [v0, v1]) {
  const middle = [0, 1].map((k) => profile.reduce((sum, corner) => sum + corner[k], 0) / profile.length);
  const inside = point(middle[0], (v0 + v1) / 2, middle[1]);
  for (const v of sides) faces.addFace(profile.map(([u, y]) => point(u, v, y)), inside);
  profile.forEach(([u, y], i) => {
    if (hidden.includes(i)) return;
    const [nu, ny] = profile[(i + 1) % profile.length];
    faces.addFace([point(u, v0, y), point(nu, v0, ny), point(nu, v1, ny), point(u, v1, y)], inside);
  });
}
