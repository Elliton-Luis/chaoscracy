import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PLAYER } from './config.js';
import { hasLineOfSight, stepPlayerPhysics } from './physics.js';
import { HUNTER_HEIGHT, HUNTER_RADIUS, HunterNavigation } from './hunter_navigation.js';

export const HUNTER_ID = '#immortal-hunter';
export const HUNTER_NAME = 'Caçador Imortal';
const SPEED = 5.0;
const BODY_RADIUS = 0.55;
const HUNTER_PHYSICS = { ...PLAYER, HEIGHT: HUNTER_HEIGHT, RADIUS: HUNTER_RADIUS, MOVE_SPEED: SPEED, JUMP_SPEED_BOOST: 1 };
const EMPTY_RAMPS = [];
const NO_TERRAIN = {};
// Abaixo disto, ou do fundo mais fundo do mapa, é queda no vazio.
const VOID_DEPTH = -3;
const UP = new THREE.Vector3(0, 1, 0);

function sculpt(parent, material, define) {
  const pieces = [];
  function add(source, color) {
    const geo = source.index ? source.toNonIndexed() : source;
    if (geo !== source) source.dispose();
    const rgb = new THREE.Color(color);
    const colors = new Float32Array(geo.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) rgb.toArray(colors, i);
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    pieces.push(geo);
  }
  define({
    facet(x, y, z, sx, sy, sz, color, detail = 0) {
      const g = new THREE.IcosahedronGeometry(1, detail).scale(sx, sy, sz).translate(x, y, z);
      add(g, color);
    },
    branch(a, b, root, tip, color) {
      const from = new THREE.Vector3(...a);
      const to = new THREE.Vector3(...b);
      const axis = to.clone().sub(from);
      const middle = from.addScaledVector(axis, 0.5);
      const g = new THREE.CylinderGeometry(tip, root, axis.length(), 5);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, axis.normalize()));
      add(g.translate(middle.x, middle.y, middle.z), color);
    },
  });
  const mesh = new THREE.Mesh(mergeGeometries(pieces), material);
  pieces.forEach((g) => g.dispose());
  parent.add(mesh);
}

function buildSilhouette(root) {
  const hide = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const eyesMat = new THREE.MeshBasicMaterial({ vertexColors: true });
  const head = new THREE.Group();
  head.position.set(0, 2.91, 0.14);
  root.add(head);
  sculpt(root, hide, ({ facet, branch }) => {
    facet(0, 1.68, -0.06, 0.46, 0.43, 0.36, 0x322b35, 1);
    branch([0, 1.71, -0.11], [0, 2.51, -0.15], 0.33, 0.57, 0x27242d);
    facet(0, 2.38, 0.01, 0.72, 0.45, 0.43, 0x3f3441, 1);
    branch([0, 2.45, -0.09], [0, 2.98, 0.13], 0.32, 0.19, 0x453943);
    for (const sign of [-1, 1]) {
      facet(sign * 0.49, 2.49, -0.03, 0.33, 0.30, 0.34, 0x514252);
      for (let rib = 0; rib < 3; rib++) {
        const y = 2.45 - rib * 0.15;
        branch([sign * 0.13, y, 0.38], [sign * (0.47 - rib * 0.055), y + 0.09, 0.27], 0.035, 0.018, 0x74606a);
      }
    }
  });
  sculpt(head, hide, ({ facet, branch }) => {
    facet(0, 0.13, 0.1, 0.38, 0.38, 0.37, 0xbcb0a4, 1);
    facet(0, -0.09, 0.38, 0.25, 0.23, 0.48, 0x989087, 1);
    facet(0, -0.13, 0.73, 0.18, 0.10, 0.13, 0x29232c);
    for (const s of [-1, 1]) {
      facet(s * 0.24, 0.13, 0.36, 0.16, 0.135, 0.12, 0x211720);
      branch([s * 0.21, 0.23, -0.03], [s * 0.54, 0.39, -0.05], 0.13, 0.012, 0x65545c);
      const a = [s * 0.22, 0.38, -0.08];
      const b = [s * 0.48, 0.67, -0.19];
      const c = [s * 0.69, 0.99, -0.21];
      branch(a, b, 0.09, 0.065, 0x63565a);
      branch(b, c, 0.065, 0.04, 0x98846f);
      branch(c, [s * 0.72, 1.35, -0.14], 0.04, 0.006, 0xb6a187);
      branch(b, [s * 0.48, 1.02, 0.09], 0.045, 0.005, 0xb6a187);
      branch(c, [s * 0.96, 1.18, -0.33], 0.035, 0.004, 0xb6a187);
    }
  });
  sculpt(head, eyesMat, ({ facet }) => {
    for (const s of [-1, 1]) {
      facet(s * 0.25, 0.13, 0.461, 0.105, 0.055, 0.055, 0xff1b26, 1);
      facet(s * 0.25, 0.13, 0.508, 0.038, 0.032, 0.02, 0xff9b70);
    }
  });
  const limbs = [];
  for (const s of [-1, 1]) {
    const leg = new THREE.Group();
    leg.position.set(s * 0.27, 1.63, -0.06);
    root.add(leg);
    sculpt(leg, hide, ({ facet, branch }) => {
      branch([0, 0, 0], [s * 0.05, -0.54, 0.23], 0.24, 0.15, 0x4e3b43);
      branch([s * 0.05, -0.54, 0.23], [s * 0.09, -1.02, -0.22], 0.15, 0.1, 0x40303a);
      branch([s * 0.09, -1.02, -0.22], [s * 0.08, -1.45, 0.02], 0.1, 0.09, 0x57444c);
      for (const hoof of [-1, 1]) facet(s * 0.08 + hoof * 0.084, -1.47, 0.09, 0.112, 0.145, 0.21, 0x1e1822, 1);
    });
    const arm = new THREE.Group();
    arm.position.set(s * 0.59, 2.44, 0);
    root.add(arm);
    sculpt(arm, hide, ({ facet, branch }) => {
      branch([0, 0, 0], [s * 0.20, -0.62, -0.04], 0.19, 0.12, 0x3f3441);
      branch([s * 0.20, -0.62, -0.04], [s * 0.16, -1.14, 0.14], 0.13, 0.087, 0x4b3946);
      facet(s * 0.16, -1.15, 0.15, 0.13, 0.18, 0.14, 0x51424a);
      for (let claw = -1; claw <= 1; claw++) branch([s * 0.16 + claw * 0.065, -1.22, 0.20],
        [s * 0.16 + claw * 0.08, -1.43, 0.27], 0.027, 0.006, 0xa5918c);
    });
    limbs.push({ arm, leg, s });
  }
  return { head, limbs };
}

function buildAura() {
  const geo = new THREE.BufferGeometry();
  const points = [];
  for (let i = 0; i < 26; i++) {
    const a = i * 2.39996;
    const r = 0.42 + (i % 7) * 0.12;
    points.push(Math.cos(a) * r, 0.16 + (i % 13) * 0.24, Math.sin(a) * r);
  }
  geo.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  return new THREE.Points(geo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { opacity: { value: 0.38 } },
    vertexShader: `void main() {
      vec4 p = modelViewMatrix * vec4(position, 1.0);
      gl_PointSize = clamp(220.0 / max(-p.z, 0.1), 2.0, 105.0);
      gl_Position = projectionMatrix * p;
    }`,
    fragmentShader: `uniform float opacity; void main() {
      float d = length(gl_PointCoord - vec2(0.5));
      gl_FragColor = vec4(0.064, 0.030, 0.085, opacity * (1.0 - smoothstep(0.03, 0.5, d)));
    }`,
  }));
}

export class ImmortalHunter {
  constructor(scene, spawn) {
    this.home = { x: spawn.x, y: spawn.y, z: spawn.z };
    Object.assign(this, { scene, x: spawn.x, y: spawn.y, z: spawn.z, yaw: 0, pitch: 0,
      vx: 0, vy: 0, vz: 0, grounded: true, slowTime: 0, wakeTime: 1.2, stride: 0, pace: 0 });
    this.route = [];
    this.search = null;
    this.replanIn = 0;
    this.moveInput = { moveX: 0, moveZ: 0, jump: false, speedMult: 1 };
    this.root = new THREE.Group();
    Object.assign(this, buildSilhouette(this.root));
    this.aura = buildAura();
    this.root.add(this.aura);
    this.hitMesh = new THREE.Mesh(new THREE.CylinderGeometry(BODY_RADIUS, BODY_RADIUS, 3.5, 8),
      new THREE.MeshBasicMaterial({ visible: false }));
    this.hitMesh.position.y = 1.75;
    this.hitMesh.userData.playerId = HUNTER_ID;
    this.root.add(this.hitMesh);
    scene.add(this.root);
    this.syncPosition();
  }

  syncPosition() {
    this.root.position.set(this.x, this.y, this.z);
    this.root.rotation.y = this.yaw;
    this.root.updateMatrixWorld(true);
  }

  // terrain é o mapa: dele saem groundHoles e waterZones.
  step(dt, players, half, colliders, ramps = EMPTY_RAMPS, terrain = NO_TERRAIN) {
    const { groundHoles, waterZones, hunterNodes } = terrain;
    const lowest = ramps.reduce((deepest, ramp) => Math.min(deepest, ramp.yLow - 1), VOID_DEPTH);
    let target;
    let best = Infinity;
    for (const player of players.values()) {
      if (!player.alive || player.isDummy || player.y < lowest || player.spawnProtectionTimer > 0) continue;
      const distance = (player.x - this.x) ** 2 + (player.y - this.y) ** 2 + (player.z - this.z) ** 2;
      if (distance < best) { target = player; best = distance; }
    }
    this.wakeTime = Math.max(0, this.wakeTime - dt);
    this.slowTime = Math.max(0, this.slowTime - dt);
    let facing = this.yaw;
    const input = this.moveInput;
    input.moveZ = 0;
    input.jump = false;
    if (target) {
      const dx = target.x - this.x;
      const dz = target.z - this.z;
      const distance = Math.hypot(dx, dz);
      if (distance > 0.01) facing = Math.atan2(dx, dz);
      this.pitch = -Math.atan2(target.y + 1.4 - (this.y + 2.95), Math.max(1, distance));
      if (this.wakeTime === 0) {
        const goal = { x: target.x, y: groundHoles?.length ? target.y : Math.max(0, target.y), z: target.z };
        this.updateRoute(dt, target, goal, { colliders, ramps, half, holes: groundHoles, extraNodes: hunterNodes });
        while (this.route.length && Math.hypot(this.x - this.route[0].x, this.y - this.route[0].y, this.z - this.route[0].z) < 0.36) {
          this.route.shift();
        }
        // Sem rota pronta, anda direto se o trecho é livre; se não é, espera.
        const next = this.route[0] ?? (this.navigation.canGoStraight(this, goal) ? goal : null);
        if (next) {
          const mx = next.x - this.x;
          const mz = next.z - this.z;
          this.yaw = Math.atan2(mx, mz);
          input.moveZ = -1;
          input.speedMult = this.slowTime > 0 ? 0.3 : 1;
          input.jump = this.grounded && this.slowTime <= 0 && this.navigation.shouldJump(this, mx, mz);
        }
      }
    } else {
      this.route.length = 0;
      this.routeTarget = null;
      this.search = null;
    }
    // Impulsos ainda deslocam o Caçador, mas passam pelas mesmas colisões dos jogadores.
    stepPlayerPhysics(this, input, colliders, dt, HUNTER_PHYSICS, ramps, { groundHoles, waterZones });
    if (this.y < lowest) Object.assign(this, this.home, { vx: 0, vy: 0, vz: 0 });
    this.yaw = facing;
    this.x = THREE.MathUtils.clamp(this.x, -half, half);
    this.z = THREE.MathUtils.clamp(this.z, -half, half);
    this.pace = Math.min(1, Math.hypot(this.vx, this.vz) / SPEED);
    this.syncPosition();
    if (target && this.wakeTime === 0 && Math.abs(target.y - this.y) < 1.3 && this.contains(target.x, target.y + 0.7, target.z, 0.4) &&
        hasLineOfSight(this.x, this.y + 0.95, this.z, target.x, target.y + 0.75, target.z, colliders)) {
      this.wakeTime = 0.75;
      return target;
    }
    return null;
  }

  // A busca da rota avança um pouco por passo; até ela acabar, vale a rota atual.
  updateRoute(dt, target, goal, { colliders, ramps, half, holes, extraNodes }) {
    if (this.navigation?.colliders !== colliders) {
      this.navigation = new HunterNavigation(colliders, ramps, half, holes, extraNodes);
      this.search = null;
    }
    if (this.search && !this.routeTarget.alive) this.search = null;
    this.replanIn -= dt;
    const movedGoal = this.goal && Math.hypot(goal.x - this.goal.x, goal.y - this.goal.y, goal.z - this.goal.z) > 1.2;
    const stuck = this.slowTime <= 0 && Math.hypot(this.vx, this.vz) < 0.3;
    const wantsRoute = target !== this.routeTarget || (this.replanIn <= 0 && (!this.route.length || movedGoal || stuck));
    if (!this.search && this.grounded && wantsRoute) {
      this.routeTarget = target;
      this.goal = goal;
      this.search = this.navigation.plan({ x: this.x, y: this.y, z: this.z }, goal);
      this.replanIn = 0.34;
    }
    if (!this.search) {
      this.navigation.warmUp();
      return;
    }
    const result = this.search.next();
    if (!result.done) return;
    this.route = this.navigation.dropPassed(this, result.value);
    this.search = null;
  }

  contains(x, y, z, padding = 0) {
    return y >= this.y - padding && y <= this.y + 3.5 + padding &&
      Math.hypot(x - this.x, z - this.z) <= BODY_RADIUS + padding;
  }

  repel(source, strength, fallbackX = 0, fallbackZ = 0) {
    let dx = this.x - source.x;
    let dz = this.z - source.z;
    if (Math.hypot(dx, dz) < 0.09) { dx = fallbackX || -Math.sin(this.yaw); dz = fallbackZ || -Math.cos(this.yaw); }
    const factor = strength / Math.max(0.01, Math.hypot(dx, dz));
    this.vx += dx * factor;
    this.vz += dz * factor;
    const cap = Math.min(1, 27 / Math.max(1, Math.hypot(this.vx, this.vz)));
    this.vx *= cap;
    this.vz *= cap;
  }

  snapshot() {
    return [this.x, this.y, this.z, this.yaw, this.pitch, this.pace, this.slowTime > 0 ? 1 : 0];
  }

  receive(pose) {
    if (!Array.isArray(pose) || pose.length !== 7 || !pose.every(Number.isFinite)) return;
    if (!this.remotePose) this.applyPose(pose, 1);
    this.remotePose = pose;
  }

  applyPose([x, y, z, yaw, pitch, pace, slowed], blend) {
    this.x += (x - this.x) * blend;
    this.y += (y - this.y) * blend;
    this.z += (z - this.z) * blend;
    this.yaw += Math.atan2(Math.sin(yaw - this.yaw), Math.cos(yaw - this.yaw)) * blend;
    this.pitch = pitch;
    this.pace = pace;
    this.slowTime = slowed;
    this.syncPosition();
  }

  update(dt) {
    if (this.remotePose) this.applyPose(this.remotePose, Math.min(1, dt * 21));
    this.stride = (this.stride + dt * 7.8 * this.pace) % (Math.PI * 2);
    const swing = Math.sin(this.stride) * this.pace;
    for (const { arm, leg, s } of this.limbs) {
      arm.rotation.x = -s * swing * 0.38;
      leg.rotation.x = s * swing * 0.52;
    }
    this.head.rotation.x = THREE.MathUtils.clamp(this.pitch, -0.5, 0.65);
    this.aura.rotation.y += dt * 0.72;
    this.aura.material.uniforms.opacity.value = this.slowTime > 0 ? 0.54 : 0.38;
  }

  dispose() {
    this.scene.remove(this.root);
    const materials = new Set();
    this.root.traverse((obj) => {
      obj.geometry?.dispose();
      if (obj.material) materials.add(obj.material);
    });
    materials.forEach((material) => material.dispose());
  }
}
