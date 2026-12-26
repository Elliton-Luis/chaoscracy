// Física e colisões leves (cilindro vs AABB + rampas inclinadas + step-up automático em escadas).
// Sem dependência de Three.js.
import { hasGrip } from './ice_grip.js';
import { isInWater, WATER } from './water.js';
import { doesSegmentCrossRamp, getRampCeilingOver, isBelowRampSlab, retreatFromRampCeiling } from './ramp_solid.js';

export function isOverHole(holes, x, z) {
  return Boolean(holes?.some((h) => x > h.minX && x < h.maxX && z > h.minZ && z < h.maxZ));
}

export function buildCollidersFromMap(mapData) {
  const half = mapData.size / 2;
  const wallH = mapData.wallHeight;
  const wallT = mapData.wallThickness;

  const colliders = [
    // Paredes externas da arena
    { minX: -half - wallT, maxX: half + wallT, minY: 0, maxY: wallH, minZ: -half - wallT, maxZ: -half },
    { minX: -half - wallT, maxX: half + wallT, minY: 0, maxY: wallH, minZ: half, maxZ: half + wallT },
    { minX: -half - wallT, maxX: -half, minY: 0, maxY: wallH, minZ: -half, maxZ: half },
    { minX: half, maxX: half + wallT, minY: 0, maxY: wallH, minZ: -half, maxZ: half },
  ];

  for (const obs of mapData.obstacles || []) {
    if (obs.noCollision) continue;
    colliders.push({
      minX: obs.x - obs.w / 2,
      maxX: obs.x + obs.w / 2,
      minY: obs.y - obs.h / 2,
      maxY: obs.y + obs.h / 2,
      minZ: obs.z - obs.d / 2,
      maxZ: obs.z + obs.d / 2,
      mat: obs.mat,
    });
  }

  // Troncos das árvores low-poly também servem como cobertura real
  for (const tree of mapData.trees || []) {
    const r = 0.42 * (tree.scale ?? 1);
    colliders.push({
      minX: tree.x - r,
      maxX: tree.x + r,
      minY: 0,
      maxY: 4.5 * (tree.scale ?? 1),
      minZ: tree.z - r,
      maxZ: tree.z + r,
    });
  }

  // Fora da enumeração: a lista continua só de blocos, e a linha de visão acha as rampas nela.
  Object.defineProperty(colliders, 'ramps', { value: mapData.ramps ?? [] });
  return colliders;
}

export function getRampHeightAt(ramp, x, z) {
  let t = 0;
  if (ramp.dir === '+z') {
    t = (z - ramp.minZ) / Math.max(0.001, ramp.maxZ - ramp.minZ);
  } else if (ramp.dir === '-z') {
    t = (ramp.maxZ - z) / Math.max(0.001, ramp.maxZ - ramp.minZ);
  } else if (ramp.dir === '+x') {
    t = (x - ramp.minX) / Math.max(0.001, ramp.maxX - ramp.minX);
  } else if (ramp.dir === '-x') {
    t = (ramp.maxX - x) / Math.max(0.001, ramp.maxX - ramp.minX);
  }
  t = clamp(t, 0, 1);
  return ramp.yLow + (ramp.yHigh - ramp.yLow) * t;
}

export function stepPlayerPhysics(state, input, colliders, dt, cfg, ramps = [], surfaceOpts = null) {
  const radius = cfg.RADIUS;
  const height = cfg.HEIGHT;
  const inWater = isInWater(state, surfaceOpts?.waterZones);

  // Direção desejada no plano XZ a partir do yaw do jogador
  const forwardX = -Math.sin(state.yaw);
  const forwardZ = -Math.cos(state.yaw);
  const rightX = Math.cos(state.yaw);
  const rightZ = -Math.sin(state.yaw);

  let wishX = forwardX * input.moveZ + rightX * input.moveX;
  let wishZ = forwardZ * input.moveZ + rightZ * input.moveX;
  const wishLen = Math.hypot(wishX, wishZ);
  if (wishLen > 0) {
    wishX /= wishLen;
    wishZ /= wishLen;
  }

  const weaponMult = input.speedMult ?? 1;
  const stanceMult = input.crouch
    ? (cfg.CROUCH_MULTIPLIER ?? 0.55)
    : input.sprint
    ? (cfg.SPRINT_MULTIPLIER ?? 1.42)
    : 1;

  // Momentum ao correr e pular: até 90° de curva continua ganhando; acima de 90° perde por inércia
  let momentum = state.momentum ?? 0;
  const maxMomentum = 0.24;
  if (wishLen > 0 && !input.crouch) {
    if (state._momDirX === undefined) {
      state._momDirX = wishX;
      state._momDirZ = wishZ;
    }
    const dot = wishX * state._momDirX + wishZ * state._momDirZ;
    if (dot >= -0.01) {
      // Curva <= 90°: continua ganhando momentum ao correr (especialmente com sprint) e mantém direção
      const gainRate = input.sprint ? 0.14 : 0.05;
      momentum = Math.min(maxMomentum, momentum + gainRate * dt);
      const turnBlend = Math.min(1, 10 * dt);
      const nx = state._momDirX + (wishX - state._momDirX) * turnBlend;
      const nz = state._momDirZ + (wishZ - state._momDirZ) * turnBlend;
      const nLen = Math.hypot(nx, nz) || 1;
      state._momDirX = nx / nLen;
      state._momDirZ = nz / nLen;
    } else {
      // Curva > 90°: perde momentum por inércia proporcionalmente ao ângulo contrário
      momentum = Math.max(0, momentum - (0.65 + (-dot) * 1.4) * dt);
      if (momentum <= 0.01) {
        momentum = 0;
        state._momDirX = wishX;
        state._momDirZ = wishZ;
      }
    }
  } else {
    momentum = Math.max(0, momentum - (input.crouch ? 1.5 : 0.9) * dt);
    if (momentum === 0) {
      state._momDirX = undefined;
      state._momDirZ = undefined;
    }
  }
  state.momentum = momentum;

  const waterMult = inWater ? WATER.SPEED_MULTIPLIER : 1;
  const maxSpeed = cfg.MOVE_SPEED * weaponMult * stanceMult * (1 + momentum) * waterMult;
  const targetVx = wishX * maxSpeed + (input.pullX ?? 0);
  const targetVz = wishZ * maxSpeed + (input.pullZ ?? 0);

  const gripped = state.grounded && surfaceOpts?.gripZones &&
    hasGrip(state, surfaceOpts.gripZones, colliders, ramps, radius);
  const friction = gripped ? 1 : surfaceOpts?.friction ?? 1.0;
  const accel = state.grounded ? cfg.GROUND_ACCEL * friction : cfg.AIR_ACCEL;
  const blend = Math.min(1, accel * dt);
  state.vx += (targetVx - state.vx) * blend;
  state.vz += (targetVz - state.vz) * blend;

  const jumpHeld = Boolean(input.manualJump ?? input.jump);
  const jumpPressed = jumpHeld && !state._chaosJumpHeld;
  state._chaosJumpHeld = jumpHeld;
  if (state.grounded) state._chaosAirJumpUsed = false;

  // Pulo com altura base 15% menor, recuperando 100% ao atingir o momentum máximo
  const jumpScale = Math.sqrt(0.85) + (1 - Math.sqrt(0.85)) * Math.min(1, (state.momentum ?? 0) / maxMomentum);
  if (!inWater && input.jump && state.grounded) {
    state.vy = cfg.JUMP_SPEED * jumpScale;
    state.grounded = false;
    if (wishLen > 0 && !input.crouch) {
      const jumpDot = state._momDirX !== undefined ? (wishX * state._momDirX + wishZ * state._momDirZ) : 1;
      if (jumpDot >= -0.01) {
        state.momentum = Math.min(maxMomentum, (state.momentum ?? 0) + 0.04);
      }
    }
    const boost = cfg.JUMP_SPEED_BOOST ?? 1.10;
    const curSpd = Math.hypot(state.vx, state.vz);
    if (wishLen > 0) {
      const boosted = cfg.sprintJumpLaunch && input.sprint ? maxSpeed * 1.65
        : Math.min(maxSpeed * 1.18, Math.max(curSpd * boost, maxSpeed * boost));
      state.vx = wishX * boosted;
      state.vz = wishZ * boosted;
    } else if (curSpd > 0.5) {
      const boosted = Math.min(maxSpeed * 1.18, curSpd * boost);
      state.vx = (state.vx / curSpd) * boosted;
      state.vz = (state.vz / curSpd) * boosted;
    }
  } else if (cfg.flapWings) {
    if (!inWater && !state.grounded && jumpPressed && canFlap(state, surfaceOpts?.arenaHalfSize ?? Infinity)) {
      state.vy = Math.max(state.vy, cfg.JUMP_SPEED * FLAP_JUMP_RATIO);
    }
  } else if (!inWater && cfg.doubleJump && !state.grounded && !state._chaosAirJumpUsed && jumpPressed) {
    state._chaosAirJumpUsed = true;
    state.vy = cfg.JUMP_SPEED * jumpScale * 0.9;
  }

  // Puxão ativo da Ventosa (desentupidor): puxa forte até o alvo e solta na hora ao bater!
  let grappling = false;
  if (state.grapple) {
    const gx = state.grapple.x - state.x;
    const gy = state.grapple.y - (state.y + height * 0.5);
    const gz = state.grapple.z - state.z;
    const gDist = Math.hypot(gx, gy, gz);
    state.grapple.ttl -= dt;
    if (gDist <= 1.25 || state.grapple.ttl <= 0) {
      state.grapple = null;
    } else {
      grappling = true;
      const scale = state.grapple.speed / gDist;
      state.vx = gx * scale;
      state.vy = gy * scale;
      state.vz = gz * scale;
      state.grounded = false;
    }
  }

  // Gravidade (ou levitação lenta para cima quando atingido pela Pistola Levitadora)
  if (!grappling) {
    if (surfaceOpts?.levitating) {
      const targetRise = 2.3;
      state.vy += (targetRise - state.vy) * Math.min(1, dt * 6);
      state.grounded = false;
      surfaceOpts?.applyWind?.(state, dt);
    } else {
      const dive = !state.grounded && input.crouch && cfg.diveGravity && state.vy <= 0 ? cfg.diveGravity : 1;
      const buoyancy = inWater ? WATER.GRAVITY_MULTIPLIER : 1;
      state.vy -= cfg.GRAVITY * dt * (surfaceOpts?.gravityMult ?? 1) * dive * buoyancy;
      surfaceOpts?.applyWind?.(state, dt);
      if (state.umbrellaOpen) state.vy = Math.max(state.vy, -2.3);
      if (inWater) state.vy = Math.max(state.vy, -WATER.MAX_FALL_SPEED);
    }
  }

  // Integração horizontal + colisão cilindro vs AABB e rampas sólidas (com step-up automático em degraus <= 0.42m)
  const prevX = state.x;
  const prevZ = state.z;
  state.x += state.vx * dt;
  state.z += state.vz * dt;
  const preColX = state.x;
  const preColZ = state.z;
  const touchingWall = resolveHorizontalCollisions(state, radius, height, colliders, surfaceOpts?.stickyWalls, ramps, prevX, prevZ);
  const hitWall = touchingWall || Math.abs(state.x - preColX) > 1e-4 || Math.abs(state.z - preColZ) > 1e-4;
  if (grappling && hitWall) {
    state.grapple = null;
    grappling = false;
    state.vx *= 0.25;
    state.vz *= 0.25;
    state.vy = Math.min(state.vy, 1.5);
  } else if (touchingWall && !state.grounded) {
    state.vy = Math.max(state.vy, -0.4);
  }

  // Integração vertical + colisão chão, topo de blocos e rampas inclinadas
  const wasGrounded = state.grounded;
  const preLandVy = state.vy;
  const prevY = state.y;
  state.y += state.vy * dt;
  const arenaHalfSize = surfaceOpts?.arenaHalfSize ?? Infinity;
  resolveVerticalCollisions(state, prevY, radius, height, colliders, ramps, arenaHalfSize, surfaceOpts?.groundHoles, prevX, prevZ);
  if (grappling && (state.grounded || Math.abs(state.vy) < 0.05)) {
    state.grapple = null;
    state.vx *= 0.25;
    state.vz *= 0.25;
  }
  if (state.grounded && state.umbrellaOpen) state.umbrellaOpen = false;
  if (!wasGrounded && state.grounded && state.foamBounce) {
    state.foamBounce = false;
    state.vy = Math.max(7.2, Math.min(13, Math.abs(preLandVy) * 0.85));
    state.grounded = false;
  }

  // Efeito bouncy ao aterrissar: registra impacto para squash/câmera e dá um leve quique em quedas altas
  state.landImpact = 0;
  if (!wasGrounded && state.grounded && preLandVy < -2.8) {
    state.landImpact = Math.min(1.0, Math.abs(preLandVy) / 11);
    if (preLandVy < -9.0 && !input.crouch && !input.jump) {
      state.vy = Math.min(4.2, Math.abs(preLandVy) * 0.28);
      state.grounded = false;
    }
  }
}

const MAX_STEP_HEIGHT = 0.42;
const FLAP_JUMP_RATIO = 0.7;
// A colisão da rampa deixa quem anda ao lado dela um pouco abaixo do piso; até aqui o piso ainda segura.
const FLOOR_SNAP_DEPTH = 0.45;
const FLAP_CEILING = 24;

function canFlap(state, arenaHalfSize) {
  return state.y <= FLAP_CEILING && Math.abs(state.x) <= arenaHalfSize && Math.abs(state.z) <= arenaHalfSize;
}

function resolveHorizontalCollisions(state, radius, height, colliders, stickyWalls, ramps = [], prevX = state.x, prevZ = state.z) {
  const playerBottom = state.y;
  const playerTop = state.y + height;
  let touchingWall = false;

  for (const box of colliders) {
    // Ignora se não há sobreposição vertical
    if (playerTop <= box.minY + 0.01 || playerBottom >= box.maxY - 0.05) {
      continue;
    }

    const closestX = clamp(state.x, box.minX, box.maxX);
    const closestZ = clamp(state.z, box.minZ, box.maxZ);
    const dx = state.x - closestX;
    const dz = state.z - closestZ;
    const distSq = dx * dx + dz * dz;
    if (stickyWalls && box.maxY - state.y > MAX_STEP_HEIGHT && distSq <= (radius + 0.04) ** 2) touchingWall = true;

    if (distSq < radius * radius) {
      // Step-up automático para escadas e degraus baixos (<= 0.42m)
      const stepDelta = box.maxY - state.y;
      if (stepDelta > 0 && stepDelta <= MAX_STEP_HEIGHT && state.vy <= 2.5) {
        state.y = box.maxY;
        if (state.vy < 0) state.vy = 0;
        state.grounded = true;
        continue;
      }

      if (distSq > 1e-8) {
        const dist = Math.sqrt(distSq);
        const overlap = radius - dist;
        const nx = dx / dist;
        const nz = dz / dist;
        state.x += nx * overlap;
        state.z += nz * overlap;

        const vn = state.vx * nx + state.vz * nz;
        if (vn < 0) {
          state.vx -= vn * nx;
          state.vz -= vn * nz;
        }
      } else {
        const penLeft = Math.abs(state.x - box.minX);
        const penRight = Math.abs(box.maxX - state.x);
        const penBack = Math.abs(state.z - box.minZ);
        const penFront = Math.abs(box.maxZ - state.z);
        const minPen = Math.min(penLeft, penRight, penBack, penFront);

        if (minPen === penLeft) {
          state.x = box.minX - radius;
          state.vx = Math.min(0, state.vx);
        } else if (minPen === penRight) {
          state.x = box.maxX + radius;
          state.vx = Math.max(0, state.vx);
        } else if (minPen === penBack) {
          state.z = box.minZ - radius;
          state.vz = Math.min(0, state.vz);
        } else {
          state.z = box.maxZ + radius;
          state.vz = Math.max(0, state.vz);
        }
      }
    }
  }

  // Colisão horizontal sólida com laterais e costas das rampas (impede atravessar de lado ou por trás!)
  for (const ramp of ramps) {
    const closestX = clamp(state.x, ramp.minX, ramp.maxX);
    const closestZ = clamp(state.z, ramp.minZ, ramp.maxZ);
    const dx = state.x - closestX;
    const dz = state.z - closestZ;
    const distSq = dx * dx + dz * dz;
    if (distSq >= radius * radius) continue;

    const rampY = getRampHeightAt(ramp, closestX, closestZ);
    if (state.y >= rampY - 0.05) continue;
    // Quem cabe embaixo da prancha anda livre no vão.
    const ceiling = getRampCeilingOver(ramp, state.x, state.z, radius);
    if (ceiling === null || playerTop <= ceiling + 0.01) continue;

    // Verifica se o jogador já estava acima da superfície da rampa no tick anterior (ex.: subindo ou pulando nela)
    const prevClosestX = clamp(prevX, ramp.minX, ramp.maxX);
    const prevClosestZ = clamp(prevZ, ramp.minZ, ramp.maxZ);
    const prevRampY = getRampHeightAt(ramp, prevClosestX, prevClosestZ);
    const wasOverRamp =
      prevX + radius > ramp.minX &&
      prevX - radius < ramp.maxX &&
      prevZ + radius > ramp.minZ &&
      prevZ - radius < ramp.maxZ;

    // Veio por baixo: volta por onde veio, sem subir na rampa nem sair pelo outro lado.
    if (getRampCeilingOver(ramp, prevX, prevZ, radius - 1e-3) !== null &&
        isBelowRampSlab(ramp, prevClosestX, state.y, prevClosestZ) &&
        retreatFromRampCeiling(state, ramp, radius, height)) {
      if (stickyWalls) touchingWall = true;
      continue;
    }

    if (wasOverRamp && state.y >= prevRampY - 0.45) {
      // Subindo/pulando sobre a rampa: desliza por cima da superfície sem atravessar!
      state.y = rampY;
      if (state.vy < 0) state.vy = 0;
      state.grounded = state.vy <= 0;
      continue;
    }

    // Entrada pela ponta baixa da rampa (step-up suave)
    const stepDelta = rampY - state.y;
    if (stepDelta > 0 && stepDelta <= MAX_STEP_HEIGHT) {
      state.y = rampY;
      if (state.vy < 0) state.vy = 0;
      state.grounded = state.vy <= 0;
      continue;
    }

    // Bloqueia atravessar as laterais e a traseira alta da rampa!
    if (stickyWalls) touchingWall = true;
    if (distSq > 1e-8) {
      const dist = Math.sqrt(distSq);
      const overlap = radius - dist;
      const nx = dx / dist;
      const nz = dz / dist;
      state.x += nx * overlap;
      state.z += nz * overlap;
      const vn = state.vx * nx + state.vz * nz;
      if (vn < 0) {
        state.vx -= vn * nx;
        state.vz -= vn * nz;
      }
    } else {
      const penLeft = Math.abs(state.x - ramp.minX);
      const penRight = Math.abs(ramp.maxX - state.x);
      const penBack = Math.abs(state.z - ramp.minZ);
      const penFront = Math.abs(ramp.maxZ - state.z);
      const minPen = Math.min(penLeft, penRight, penBack, penFront);

      if (minPen === penLeft) {
        state.x = ramp.minX - radius;
        state.vx = Math.min(0, state.vx);
      } else if (minPen === penRight) {
        state.x = ramp.maxX + radius;
        state.vx = Math.max(0, state.vx);
      } else if (minPen === penBack) {
        state.z = ramp.minZ - radius;
        state.vz = Math.min(0, state.vz);
      } else {
        state.z = ramp.maxZ + radius;
        state.vz = Math.max(0, state.vz);
      }
    }
  }

  return touchingWall;
}

function resolveVerticalCollisions(state, prevY, radius, height, colliders, ramps, arenaHalfSize, holes, prevX = state.x, prevZ = state.z) {
  state.grounded = false;

  // O piso visível termina na borda da arena. Não puxe de volta quem já caiu abaixo dele.
  if (prevY >= -FLOOR_SNAP_DEPTH && state.y <= 0 && Math.abs(state.x) <= arenaHalfSize && Math.abs(state.z) <= arenaHalfSize &&
      !isOverHole(holes, state.x, state.z)) {
    state.y = 0;
    if (state.vy < 0) state.vy = 0;
    state.grounded = true;
  }

  // Rampas inclinadas sólidas: impede cair/atravessar mesmo pulando na subida!
  for (const ramp of ramps) {
    if (
      state.x + radius < ramp.minX ||
      state.x - radius > ramp.maxX ||
      state.z + radius < ramp.minZ ||
      state.z - radius > ramp.maxZ
    ) {
      continue;
    }

    const rampY = getRampHeightAt(ramp, state.x, state.z);
    const prevRampY = getRampHeightAt(ramp, clamp(prevX, ramp.minX, ramp.maxX), clamp(prevZ, ramp.minZ, ramp.maxZ));

    // Batendo a cabeça no fundo inclinado, ou já no vão: a face de cima não puxa quem está embaixo.
    const ceiling = getRampCeilingOver(ramp, state.x, state.z, radius);
    const headWasUnder = ceiling !== null && prevY + height <= ceiling + 0.14;
    if (state.vy > 0 && headWasUnder && state.y + height >= ceiling) {
      state.y = Math.max(prevY, ceiling - height);
      state.vy = 0;
      continue;
    }
    if (headWasUnder || isBelowRampSlab(ramp, clamp(prevX, ramp.minX, ramp.maxX), prevY, clamp(prevZ, ramp.minZ, ramp.maxZ))) continue;

    // Se estava acima (ou na superfície) da rampa e cruzou para baixo (mesmo pulando subindo a rampa!)
    const wasAbove = prevY >= Math.min(rampY, prevRampY) - 0.55;
    if (wasAbove && state.y <= rampY + (state.vy <= 0.5 ? 0.18 : 0.0)) {
      state.y = rampY;
      if (state.vy <= 0.5) {
        state.vy = 0;
        state.grounded = true;
      }
    }
  }

  // Blocos AABB (plataformas, degraus, caixas)
  for (const box of colliders) {
    const closestX = clamp(state.x, box.minX, box.maxX);
    const closestZ = clamp(state.z, box.minZ, box.maxZ);
    const dx = state.x - closestX;
    const dz = state.z - closestZ;
    if (dx * dx + dz * dz >= radius * radius) {
      continue;
    }

    // Aterrissando em cima de um obstáculo/plataforma
    if (state.vy <= 0 && prevY >= box.maxY - 0.12 && state.y <= box.maxY) {
      state.y = box.maxY;
      state.vy = 0;
      state.grounded = true;
    }
    // Batendo a cabeça embaixo de um obstáculo/passarela
    else if (state.vy > 0 && prevY + height <= box.minY + 0.12 && state.y + height >= box.minY) {
      state.y = box.minY - height;
      state.vy = 0;
    }
  }
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

// Verifica linha de visão direta entre dois pontos contra os blocos e as rampas do mapa (sem alocações).
export function hasLineOfSight(ax, ay, az, bx, by, bz, colliders) {
  const dx = bx - ax;
  const dy = by - ay;
  const dz = bz - az;

  for (let i = 0; i < colliders.length; i++) {
    const box = colliders[i];
    let tMin = 0;
    let tMax = 1;

    if (Math.abs(dx) < 1e-8) {
      if (ax < box.minX || ax > box.maxX) continue;
    } else {
      const inv = 1 / dx;
      let t1 = (box.minX - ax) * inv;
      let t2 = (box.maxX - ax) * inv;
      if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
      if (t1 > tMin) tMin = t1;
      if (t2 < tMax) tMax = t2;
      if (tMin > tMax) continue;
    }

    if (Math.abs(dy) < 1e-8) {
      if (ay < box.minY || ay > box.maxY) continue;
    } else {
      const inv = 1 / dy;
      let t1 = (box.minY - ay) * inv;
      let t2 = (box.maxY - ay) * inv;
      if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
      if (t1 > tMin) tMin = t1;
      if (t2 < tMax) tMax = t2;
      if (tMin > tMax) continue;
    }

    if (Math.abs(dz) < 1e-8) {
      if (az < box.minZ || az > box.maxZ) continue;
    } else {
      const inv = 1 / dz;
      let t1 = (box.minZ - az) * inv;
      let t2 = (box.maxZ - az) * inv;
      if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
      if (t1 > tMin) tMin = t1;
      if (t2 < tMax) tMax = t2;
      if (tMin > tMax) continue;
    }

    if (tMax > 0.001 && tMin < 0.999) {
      return false;
    }
  }
  const ramps = colliders.ramps;
  for (let i = 0; i < (ramps?.length ?? 0); i++) {
    if (doesSegmentCrossRamp(ax, ay, az, bx, by, bz, ramps[i])) return false;
  }
  return true;
}
