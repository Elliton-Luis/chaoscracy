import * as THREE from 'three';

export function applyHurricaneWind(vortex, body, dt, player = false) {
  // Só existe em mapa de dois andares: quem está sob a laje não sente o vento.
  if (body.y < vortex.shelterY) return;
  const dx = vortex.x - body.x;
  const dz = vortex.z - body.z;
  const dist = Math.hypot(dx, dz);
  if (dist >= vortex.radius) return;
  const proximity = 1 - dist / vortex.radius;
  const altitude = body.y - vortex.y;
  const heightBoost = player ? 1 + 0.9 * Math.min(1, Math.max(0, altitude / 10)) : 1;
  const canopyBoost = player && body.umbrellaOpen ? 1.55 : 1;
  const exposure = heightBoost * canopyBoost;
  const windStep = dt * Math.min(1, proximity * 8) * exposure;
  const ux = dx / Math.max(1, dist);
  const uz = dz / Math.max(1, dist);
  const inward = player ? 12 + 25 * proximity : 12 + 20 * proximity;
  const swirl = player ? 7 + 20 * proximity : 8 + 30 * proximity;
  body.vx += (ux * inward + uz * swirl) * windStep;
  body.vz += (uz * inward - ux * swirl) * windStep;

  const core = Math.max(0, 1 - dist / (vortex.radius * 0.46));
  const lift = core * Math.max(0, 1 - altitude / 11);
  body.vy += (player ? (2 * proximity + 55 * lift) * exposure : 9 * proximity + 46 * lift) * dt;
  if (player && body.vy > 0) body.grounded = false;
  const limit = player ? 18 : Math.max(34, body.launchSpeed ?? 0);
  const speed = Math.hypot(body.vx, body.vz);
  if (speed > limit) {
    body.vx *= limit / speed;
    body.vz *= limit / speed;
  }
}

export class Hurricane {
  constructor(scene, x, y, z, radius, travel) {
    Object.assign(this, { scene, x, y, z, radius });
    this.originX = x;
    this.originZ = z;
    this.travel = travel;
    this.travelTime = 0;
    const positions = [];
    const colors = [];
    const scale = Math.min(1, radius / 14);
    // Seis camadas de fitas 2D interrompidas, reunidas numa malha estática de 144 triângulos.
    for (let layer = 0; layer < 6; layer++) {
      const orbit = (0.8 + layer * 0.77) * scale;
      const height = 0.2 + layer * 1.55;
      for (let arc = 0; arc < 3; arc++) {
        const start = arc * Math.PI * 2 / 3 + layer * 0.63;
        const shade = new THREE.Color(arc === 1 ? 0x9ec5d4 : 0xe2edf5);
        const points = [];
        for (let i = 0; i <= 4; i++) {
          const t = i / 4;
          const angle = start + t * (1.3 + arc * 0.11);
          const width = Math.max(0.035, Math.sin(t * Math.PI) * (0.42 + layer * 0.055));
          const h = height + t * (0.65 + layer * 0.1);
          points.push([Math.cos(angle) * orbit, h, Math.sin(angle) * orbit, width]);
        }
        for (let i = 0; i < 4; i++) {
          const a = points[i];
          const b = points[i + 1];
          positions.push(a[0], a[1] - a[3], a[2], b[0], b[1] - b[3], b[2], b[0], b[1] + b[3], b[2],
            a[0], a[1] - a[3], a[2], b[0], b[1] + b[3], b[2], a[0], a[1] + a[3], a[2]);
          for (let v = 0; v < 6; v++) colors.push(shade.r, shade.g, shade.b);
        }
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    this.mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
      vertexColors: true, side: THREE.DoubleSide, transparent: true, opacity: 0.58,
      depthWrite: false, forceSinglePass: true,
    }));
    this.mesh.position.set(x, y, z);
    scene.add(this.mesh);
  }

  update(dt) {
    this.mesh.rotation.y = (this.mesh.rotation.y + dt * 3.5) % (Math.PI * 2);
  }

  moveToTime(seconds) {
    this.travelTime = seconds;
    const phase = seconds * 0.16;
    this.x = this.originX + Math.sin(phase) * this.travel;
    this.z = this.originZ + Math.sin(phase * 2) * this.travel * 0.78;
    this.mesh.position.set(this.x, this.y, this.z);
  }

  dispose() {
    this.scene.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
