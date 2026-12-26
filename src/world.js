// Construção da arena 3D low-poly estilo PS2 com otimizações de performance:
// - Objetos estáticos com matrixAutoUpdate = false
// - Object Pooling via THREE.InstancedMesh (1 draw call para traçadores, 1 para marcas de tiro 10s, 1 para faíscas)
// - Zero alocações de memória durante o loop de jogo.

import * as THREE from 'three';
import { LeaderMarker } from './leader_marker.js';
import { ZoneMarker } from './zone_marker.js';
import { TeamMarkers } from './team_markers.js';
import { EFFECTS, PLAYER, WEAPONS } from './config.js';
import { buildCollidersFromMap, getRampHeightAt, isOverHole } from './physics.js';
import { clearBodyGroundFinder, setBodyGroundFinder } from './body_ground.js';
import { applyHurricaneWind, Hurricane } from './hurricane.js';
import { shouldDetonateNear } from './proximity_fuse.js';
import { HUNTER_ID, ImmortalHunter } from './hunter.js';
import { CompanyEncounter, CRYSTAL_BOSS_ID, GHOST_ID } from './company.js';
import { createArenaTextureSet, createFireTexture, createSmokeTexture } from './textures.js';
import { batchStaticMeshes, DenseInstances, SpatialMeshGrid } from './render_optimization.js';
import { getMapVisual } from './map_visuals.js';
import { createGroundSurface } from './ground_surface.js';
import { createHorizon } from './map_horizon.js';
import { PlayerShadows } from './player_shadows.js';
import { Lanterns } from './lanterns.js';
import { WaterSurface } from './water_surface.js';
import { createPlant, createPlantShapes, isPlant } from './map_plants.js';

// Trecho máximo que um projétil percorre antes de conferir acertos de novo (m).
const MAX_ROCKET_PART_DISTANCE = 0.75;

// Objetos temporários reutilizáveis (evita spikes de Garbage Collection)
const _pos = new THREE.Vector3();
const _from = new THREE.Vector3();
const _to = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _normal = new THREE.Vector3();
const _scale = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _rollQuat = new THREE.Quaternion();
const _mat = new THREE.Matrix4();
const _color = new THREE.Color();
const _zAxis = new THREE.Vector3(0, 0, 1);
const _zNeg = new THREE.Vector3(0, 0, -1);

const BLACKOUT_LIGHT_SCALE = 0.35;

export class World {
  constructor(scene, mapData) {
    this.scene = scene;
    this.mapData = mapData;
    this.particleScale = 1;
    this.group = new THREE.Group();
    this.solidMeshes = [];
    this._projGeos = new Map();
    this._projMats = new Map();
    this.colliders = buildCollidersFromMap(mapData);
    this.ramps = mapData.ramps || [];
    this.visual = getMapVisual(mapData.id);

    this._setupLighting();
    this._buildGeometry();
    this._initEffectPools();
    this.playerShadows = new PlayerShadows(this.group);
    this.findGroundBelow = (point) => this.getGroundBelow(point);
    setBodyGroundFinder(this.findGroundBelow);
    this.scene.add(this.group);
  }

  _setupLighting() {
    const { sky, fog, sun, hemisphere, fill } = this.visual;

    this.scene.background = new THREE.Color(sky.top);
    const size = this.mapData.size || 40;
    this.scene.fog = new THREE.Fog(fog, size * 0.75, size * 2.1);

    // Domo de céu pré-assado (1 draw call): gradiente suave do horizonte claro até o azul do topo
    const skyRadius = Math.min(320, Math.max(150, size * 1.9));
    const skyGeo = new THREE.SphereGeometry(skyRadius, 16, 10);
    const skyPos = skyGeo.attributes.position;
    const skyColors = new Float32Array(skyPos.count * 3);
    const topCol = new THREE.Color(sky.top);
    const horizonCol = new THREE.Color(sky.horizon);
    const cTmp = new THREE.Color();
    for (let i = 0; i < skyPos.count; i++) {
      const ny = Math.max(0, Math.min(1, (skyPos.getY(i) / skyRadius + 0.15) / 1.15));
      cTmp.copy(horizonCol).lerp(topCol, Math.pow(ny, 0.72));
      skyColors[i * 3] = cTmp.r;
      skyColors[i * 3 + 1] = cTmp.g;
      skyColors[i * 3 + 2] = cTmp.b;
    }
    skyGeo.setAttribute('color', new THREE.BufferAttribute(skyColors, 3));
    const skyMat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
    });
    const skyDome = new THREE.Mesh(skyGeo, skyMat);
    this.skyDome = skyDome;
    this.baseSky = this.scene.background;
    this.baseFog = this.scene.fog;
    this.blackoutFog = new THREE.Fog(0x101a36, 12, 45);
    this.companyFog = new THREE.Fog(0x24243b, size * 0.19, size * 0.95);
    this._freezeStatic(skyDome);
    this.horizon = createHorizon(this.visual, size);
    skyDome.add(this.horizon);
    this.group.add(skyDome);

    // Iluminação atmosférica de 3 pontos (key quente, bounce celeste e contra-luz suave)
    const hemiLight = new THREE.HemisphereLight(hemisphere.sky, hemisphere.ground, hemisphere.intensity);
    hemiLight.position.set(0, 42, 0);
    hemiLight.matrixAutoUpdate = false;
    hemiLight.updateMatrix();
    this.group.add(hemiLight);

    const sunDir = new THREE.Vector3().copy(sun.direction).normalize();
    this._sunDirection = sunDir;
    const dirLight = new THREE.DirectionalLight(sun.color, sun.intensity);
    dirLight.position.copy(sunDir).multiplyScalar(56);
    dirLight.matrixAutoUpdate = false;
    dirLight.updateMatrix();
    this.group.add(dirLight);

    const fillLight = new THREE.DirectionalLight(fill.color, fill.intensity);
    fillLight.position.set(-sunDir.x, 0.45, -sunDir.z).multiplyScalar(40);
    fillLight.matrixAutoUpdate = false;
    fillLight.updateMatrix();
    this.group.add(fillLight);
    this.mapLights = [[hemiLight, hemisphere.intensity], [dirLight, sun.intensity], [fillLight, fill.intensity]];

    // Disco solar sutil no céu na direção da luz principal
    const sunRadius = Math.max(125, size * 1.65);
    const sunHalo = new THREE.Mesh(
      new THREE.CircleGeometry(14, 20),
      new THREE.MeshBasicMaterial({ color: sun.color, transparent: true, opacity: 0.3, fog: false, depthWrite: false })
    );
    sunHalo.position.copy(sunDir).multiplyScalar(sunRadius);
    sunHalo.lookAt(0, 0, 0);
    this._freezeStatic(sunHalo);
    const sunCore = new THREE.Mesh(
      new THREE.CircleGeometry(5.5, 16),
      new THREE.MeshBasicMaterial({ color: sun.color, transparent: true, opacity: 0.85, fog: false, depthWrite: false })
    );
    sunCore.position.copy(sunDir).multiplyScalar(sunRadius - 0.5);
    sunCore.lookAt(0, 0, 0);
    this._freezeStatic(sunCore);
    skyDome.add(sunHalo, sunCore);
  }

  // Pre-baked lighting suave via vertex colors (AO de contato no chão + bounce direcional, 0 custo em runtime)
  _tileBoxUVs(geo, w, h, d) {
    const uv = geo.attributes.uv;
    if (!uv) return geo;
    const tile = 2.6;
    const scaleFace = (faceIdx, fw, fh) => {
      const sx = fw / tile;
      const sy = fh / tile;
      const base = faceIdx * 4;
      for (let k = 0; k < 4; k++) {
        uv.setXY(base + k, uv.getX(base + k) * sx, uv.getY(base + k) * sy);
      }
    };
    scaleFace(0, d, h);
    scaleFace(1, d, h);
    scaleFace(2, w, d);
    scaleFace(3, w, d);
    scaleFace(4, w, h);
    scaleFace(5, w, h);
    uv.needsUpdate = true;
    return geo;
  }

  _bakeVertexLighting(geo, worldCenterY = 0, height = 2) {
    const pos = geo.attributes.position;
    const norm = geo.attributes.normal;
    if (!pos) return geo;
    const colors = new Float32Array(pos.count * 3);
    const halfH = Math.max(0.1, height / 2);

    for (let i = 0; i < pos.count; i++) {
      const wy = worldCenterY + pos.getY(i);
      const nx = norm ? norm.getX(i) : 0;
      const ny = norm ? norm.getY(i) : 1;
      const nz = norm ? norm.getZ(i) : 0;

      // AO suave próximo ao chão (y ≈ 0) + gradiente vertical sutil
      const groundAO = wy < 0.85 ? 0.83 + (Math.max(0, wy) / 0.85) * 0.17 : 1.0;
      const localGrad = 0.96 + Math.max(0, Math.min(1, (pos.getY(i) + halfH) / (halfH * 2))) * 0.06;

      // Iluminação direcional pré-assada (sol do perfil do mapa, sombra azulada no lado oposto)
      const sunDot = nx * this._sunDirection.x + ny * this._sunDirection.y + nz * this._sunDirection.z;
      const dirBake = 0.91 + Math.max(-1, Math.min(1, sunDot)) * 0.11;

      const shade = Math.max(0.74, Math.min(1.08, groundAO * localGrad * dirBake));
      // Leve calor no sol e leve frescor na sombra
      const warm = sunDot > 0 ? 0.018 * sunDot : 0;
      const cool = sunDot < 0 ? -0.022 * sunDot : 0;

      colors[i * 3] = Math.min(1.1, shade + warm);
      colors[i * 3 + 1] = Math.min(1.1, shade + warm * 0.5);
      colors[i * 3 + 2] = Math.min(1.1, shade + cool);
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return geo;
  }

  _freezeStatic(mesh) {
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    mesh.updateMatrixWorld(true);
    return mesh;
  }

  _buildGeometry() {
    const { size, wallHeight, wallThickness, obstacles } = this.mapData;
    const half = size / 2;
    const staticSources = [];

    // Texturas procedurais retrô 128x128 com densidade de pixels uniforme (2.6m por tile)
    this.textures = createArenaTextureSet();
    if (this.textures.floor) {
      this.textures.floor.repeat.set(1, 1);
    }

    const makeMat = (tex, fallbackColor, baked = false) =>
      new THREE.MeshLambertMaterial({
        color: tex ? 0xffffff : fallbackColor,
        map: tex || null,
        flatShading: true,
        vertexColors: baked,
      });

    // Materiais compartilhados (muro perimetral e chão configuráveis por mapa)
    const perimSrc = this.mapData.perimeterMat === 'forestWall'
      ? this.textures.forestPalisade
      : this.mapData.perimeterMat === 'sandstoneWall'
        ? this.textures.sandstoneWall
        : this.mapData.perimeterMat === 'snowWall'
          ? this.textures.snowWall
          : this.textures.perimeterWall;
    const wallTexLong = perimSrc ? perimSrc.clone() : null;
    if (wallTexLong) {
      wallTexLong.needsUpdate = true;
      wallTexLong.repeat.set(1, 1);
    }
    this._extraTextures = wallTexLong ? [wallTexLong] : [];

    if (this.textures.forestGrass) this.textures.forestGrass.repeat.set(1, 1);
    if (this.textures.desertSand) this.textures.desertSand.repeat.set(1, 1);
    if (this.textures.snowGround) this.textures.snowGround.repeat.set(1, 1);
    if (this.textures.iceFloor) this.textures.iceFloor.repeat.set(1, 1);

    this.materials = {
      floor: makeMat(this.textures.floor, 0x31373d, false),
      grass: makeMat(this.textures.forestGrass, 0x364d2e, false),
      sand: makeMat(this.textures.desertSand, 0xc8a673, false),
      snow: makeMat(this.textures.snowGround, 0xd5e1eb, false),
      ice: makeMat(this.textures.iceFloor, 0x9fd3f0, false),
      perimeter: makeMat(wallTexLong, 0xc25d38, true),
      concrete: makeMat(this.textures.concreteWall, 0x928878, true),
      crate: makeMat(this.textures.metalCrate, 0x485c45, true),
      rust: new THREE.MeshLambertMaterial({
        color: this.visual.accent,
        map: this.textures.rustMetal || null,
        flatShading: true,
        vertexColors: true,
      }),
      brick: makeMat(this.textures.stoneBrick, 0x7c6c5e, true),
      darkStone: new THREE.MeshLambertMaterial({
        color: this.textures.stoneBrick ? 0xaec4f0 : 0x6b7a96,
        map: this.textures.stoneBrick || null,
        flatShading: true,
        vertexColors: true,
      }),
      wood: makeMat(this.textures.woodPlank, 0x825530, true),
      bark: makeMat(this.textures.treeBark, 0x4a2f1a, false),
      foliage: makeMat(this.textures.treeFoliage, 0x264d23, false),
    };

    const rawFloorMat = this.materials[this.mapData.floorMat] || this.materials.floor;
    // O piso (PlaneGeometry) não usa vertexColors; evita chão preto quando floorMat é 'rust'/'brick'!
    const floorMat = rawFloorMat.vertexColors
      ? new THREE.MeshLambertMaterial({
          color: rawFloorMat.color.getHex(),
          map: rawFloorMat.map,
          flatShading: true,
          vertexColors: false,
        })
      : rawFloorMat;
    if (floorMat !== rawFloorMat) this.materials._floorRuntime = floorMat;
    this.baseFloorMaterial = floorMat;
    this.floors = [];
    const holes = this.mapData.groundHoles ?? [];
    const xs = [...new Set([-half, half, ...holes.flatMap((h) => [h.minX, h.maxX])])].sort((a, b) => a - b);
    const zs = [...new Set([-half, half, ...holes.flatMap((h) => [h.minZ, h.maxZ])])].sort((a, b) => a - b);
    for (let i = 1; i < xs.length; i++) for (let j = 1; j < zs.length; j++) {
      const x = (xs[i] + xs[i - 1]) / 2, z = (zs[j] + zs[j - 1]) / 2;
      if (holes.some((h) => x > h.minX && x < h.maxX && z > h.minZ && z < h.maxZ)) continue;
      const w = xs[i] - xs[i - 1], d = zs[j] - zs[j - 1];
      const geo = new THREE.PlaneGeometry(w, d);
      const uv = geo.attributes.uv;
      for (let k = 0; k < uv.count; k++) uv.setXY(k, (xs[i - 1] + half + uv.getX(k) * w) / 2.6,
        (half - zs[j] + uv.getY(k) * d) / 2.6);
      const floor = new THREE.Mesh(geo, floorMat);
      floor.position.set(x, 0, z);
      floor.rotation.x = -Math.PI / 2;
      this._freezeStatic(floor);
      floor.visible = false;
      this.floors.push(floor);
      this.group.add(floor);
      this.solidMeshes.push(floor);
    }
    const ground = createGroundSurface(this.mapData, floorMat, this.visual);
    this.floorMesh = ground.floorMesh;
    this.groundDetailMesh = ground.groundDetailMesh;
    this._extraTextures.push(ground.texture);
    this.group.add(this.floorMesh, this.groundDetailMesh);

    const wallSpecs = [
      { x: 0, y: wallHeight / 2, z: -half - wallThickness / 2, w: size + wallThickness * 2, h: wallHeight, d: wallThickness },
      { x: 0, y: wallHeight / 2, z: half + wallThickness / 2, w: size + wallThickness * 2, h: wallHeight, d: wallThickness },
      { x: -half - wallThickness / 2, y: wallHeight / 2, z: 0, w: wallThickness, h: wallHeight, d: size },
      { x: half + wallThickness / 2, y: wallHeight / 2, z: 0, w: wallThickness, h: wallHeight, d: size },
    ];

    for (const w of wallSpecs) {
      const box = this._tileBoxUVs(new THREE.BoxGeometry(w.w, w.h, w.d), w.w, w.h, w.d);
      const geo = this._bakeVertexLighting(box, w.y, w.h);
      const mesh = new THREE.Mesh(geo, this.materials.perimeter);
      mesh.position.set(w.x, w.y, w.z);
      this._freezeStatic(mesh);
      this.group.add(mesh);
      this.solidMeshes.push(mesh);
    }

    for (const obs of obstacles) {
      const mat = this._obstacleMaterial(obs);
      const box = this._tileBoxUVs(new THREE.BoxGeometry(obs.w, obs.h, obs.d), obs.w, obs.h, obs.d);
      const geo = this._bakeVertexLighting(box, obs.y, obs.h);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(obs.x, obs.y, obs.z);
      this._freezeStatic(mesh);
      this.group.add(mesh);
      staticSources.push(mesh);
      if (!obs.noCollision) {
        this.solidMeshes.push(mesh);
      }
    }
    this._addPracticeCourseMarkers();

    // Alçapões / bueiros discretos no chão para passagens subterrâneas secretas
    if (this.mapData.secretPortals && this.mapData.secretPortals.length > 0) {
      const hatchGeo = new THREE.BoxGeometry(1.5, 0.08, 1.5);
      const frameGeo = new THREE.BoxGeometry(1.72, 0.05, 1.72);
      const hatchMat = new THREE.MeshLambertMaterial({ color: 0x262b30, flatShading: true });
      const frameMat = new THREE.MeshLambertMaterial({ color: 0x4b5563, flatShading: true });
      for (const sp of this.mapData.secretPortals) {
        for (const pt of [
          { x: sp.ax, y: sp.ay || 0, z: sp.az },
          { x: sp.bx, y: sp.by || 0, z: sp.bz },
        ]) {
          const frame = new THREE.Mesh(frameGeo, frameMat);
          frame.position.set(pt.x, pt.y + 0.025, pt.z);
          this._freezeStatic(frame);
          const hatch = new THREE.Mesh(hatchGeo, hatchMat);
          hatch.position.set(pt.x, pt.y + 0.04, pt.z);
          this._freezeStatic(hatch);
          this.group.add(frame, hatch);
        }
      }
    }

    // Rampas inclinadas (cunhas prismáticas reais com colisão de tiros e marcas de bala)
    for (const ramp of this.ramps) {
      const mat = this.materials[ramp.mat] || this.materials.concrete;
      const geo = this._bakeVertexLighting(this._createRampGeometry(ramp), 0, (ramp.yHigh - ramp.yLow) || 2);
      const mesh = new THREE.Mesh(geo, mat);
      this._freezeStatic(mesh);
      this.group.add(mesh);
      staticSources.push(mesh);
      this.solidMeshes.push(mesh);
    }

    // Árvores low-poly (pinheiros PS1) com tronco sólido para cobertura
    if (this.mapData.trees && this.mapData.trees.length > 0) {
      const trunkGeo = new THREE.CylinderGeometry(0.32, 0.44, 3.2, 6);
      const coneLowGeo = new THREE.ConeGeometry(2.1, 3.4, 6);
      const coneTopGeo = new THREE.ConeGeometry(1.5, 2.8, 6);
      const plantShapes = createPlantShapes();

      for (const t of this.mapData.trees) {
        if (isPlant(t)) {
          this._addPlant(createPlant(t, plantShapes, this.materials), staticSources);
          continue;
        }
        const sc = t.scale ?? 1;
        const trunk = new THREE.Mesh(trunkGeo, this.materials.bark);
        trunk.position.set(t.x, 1.6 * sc, t.z);
        trunk.scale.set(sc, sc, sc);
        this._freezeStatic(trunk);
        this.group.add(trunk);
        this.solidMeshes.push(trunk);

        const c1 = new THREE.Mesh(coneLowGeo, this.materials.foliage);
        c1.position.set(t.x, 4.1 * sc, t.z);
        c1.scale.set(sc, sc, sc);
        this._freezeStatic(c1);
        this.group.add(c1);

        const c2 = new THREE.Mesh(coneTopGeo, this.materials.foliage);
        c2.position.set(t.x, 5.9 * sc, t.z);
        c2.scale.set(sc, sc, sc);
        this._freezeStatic(c2);
        this.group.add(c2);
        staticSources.push(trunk, c1, c2);
      }
    }
    this.staticBatches = batchStaticMeshes(this.group, staticSources);
    this.spatialGrid = new SpatialMeshGrid(this.solidMeshes, 12);
    this._addWater();
  }

  _addPlant(parts, staticSources) {
    for (const mesh of parts) {
      this._freezeStatic(mesh);
      this.group.add(mesh);
      staticSources.push(mesh);
    }
    this.solidMeshes.push(parts[0]);
  }

  _addWater() {
    if (!this.mapData.waterZones?.length) return;
    this.water = new WaterSurface(this.mapData.waterZones);
    this.group.add(this.water.surface, this.water.tint);
  }

  updateWater(camera) {
    this.water?.update(camera);
  }

  _obstacleMaterial({ mat, paint }) {
    if (paint === undefined) return this.materials[mat] || this.materials.crate;
    return this.materials[`paint_${paint}`] ??= new THREE.MeshLambertMaterial({ color: paint, flatShading: true, vertexColors: true });
  }

  _addPracticeCourseMarkers() {
    if (!this.mapData.practiceCourses) return;
    for (const { pads, color, checkpoints } of this.mapData.practiceCourses) {
      const material = new THREE.MeshBasicMaterial({ color });
      const checkpointMat = new THREE.MeshBasicMaterial({ color: 0x86efac });
      const add = (geometry, x, y, z, mat = material) => {
        const marker = new THREE.Mesh(geometry, mat);
        marker.position.set(x, y, z);
        this._freezeStatic(marker);
        this.group.add(marker);
      };
      pads.forEach(([x, y, z, size], i) => {
        const stripe = new THREE.BoxGeometry(size * 0.76, 0.025, i === 0 ? 0.45 : 0.16);
        add(stripe, x, y + 0.019, z + size * 0.34);
        if (checkpoints.includes(i) && i !== 0) add(new THREE.BoxGeometry(size * 0.65, 0.035, 0.48), x, y + 0.028, z, checkpointMat);
      });
      const [x, y, z, size] = pads.at(-1);
      const edge = size * 0.38;
      add(new THREE.BoxGeometry(0.08, 1.9, 0.08), x + edge, y + 0.95, z - edge);
      add(new THREE.BoxGeometry(0.75, 0.4, 0.05), x + edge - 0.37, y + 1.65, z - edge);
    }
  }

  _createRampGeometry(r) {
    const { minX, maxX, minZ, maxZ, yLow, yHigh, dir } = r;
    // Alturas nos 4 cantos (NW, NE, SW, SE)
    const hNW = (dir === '-z' || dir === '-x') ? yHigh : yLow;
    const hNE = (dir === '-z' || dir === '+x') ? yHigh : yLow;
    const hSW = (dir === '+z' || dir === '-x') ? yHigh : yLow;
    const hSE = (dir === '+z' || dir === '+x') ? yHigh : yLow;

    const positions = [];
    const uvs = [];
    const tile = 2.6;
    const dist3 = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const addQuad = (a, b, c, d) => {
      const uLen = Math.max(dist3(a, b), dist3(d, c)) / tile;
      const vLen = Math.max(dist3(a, d), dist3(b, c)) / tile;
      positions.push(
        a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2],
        a[0], a[1], a[2], c[0], c[1], c[2], d[0], d[1], d[2],
      );
      uvs.push(
        0, 0, uLen, 0, uLen, vLen,
        0, 0, uLen, vLen, 0, vLen,
      );
    };
    const addTri = (a, b, c) => {
      const uLen = dist3(a, b) / tile;
      const vLen = dist3(b, c) / tile;
      positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
      uvs.push(0, 0, uLen, 0, uLen, vLen);
    };
    const addSide = (botA, topA, topB, botB) => {
      const hA = topA[1] - botA[1];
      const hB = topB[1] - botB[1];
      if (hA <= 0.001 && hB <= 0.001) return;
      if (hA <= 0.001) {
        addTri(botA, topB, botB);
      } else if (hB <= 0.001) {
        addTri(botA, topA, botB);
      } else {
        addQuad(botA, topA, topB, botB);
      }
    };

    const nwTop = [minX, hNW, minZ];
    const neTop = [maxX, hNE, minZ];
    const swTop = [minX, hSW, maxZ];
    const seTop = [maxX, hSE, maxZ];

    const nwBot = [minX, yLow, minZ];
    const neBot = [maxX, yLow, minZ];
    const swBot = [minX, yLow, maxZ];
    const seBot = [maxX, yLow, maxZ];

    // Superfície inclinada superior (winding CCW visto de cima)
    addQuad(nwTop, swTop, seTop, neTop);
    // Lados verticais fechados (sem triângulos degenerados na ponta baixa)
    addSide(nwBot, nwTop, neTop, neBot); // Norte (-Z)
    addSide(seBot, seTop, swTop, swBot); // Sul (+Z)
    addSide(swBot, swTop, nwTop, nwBot); // Oeste (-X)
    addSide(neBot, neTop, seTop, seBot); // Leste (+X)

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.computeVertexNormals();
    return geo;
  }

  setFlagPose(state, carrier, localId, now) {
    if (!state && !this.flagVisual) return;
    if (!this.flagVisual) {
      const group = new THREE.Group();
      const pole = new THREE.Mesh(new THREE.BoxGeometry(0.055, 1.6, 0.055), new THREE.MeshBasicMaterial({ color: 0xfff1b8 }));
      const cloth = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.52, 0.055), new THREE.MeshBasicMaterial({ color: 0xffb21e }));
      pole.position.y = 0.8;
      cloth.position.set(0.43, 1.29, 0);
      group.add(pole, cloth);
      group.renderOrder = 10;
      this.flagVisual = group;
      this.group.add(group);
    }
    const flag = this.flagVisual;
    flag.visible = Boolean(state && (!state.carrierId || (carrier?.alive && carrier.id !== localId)));
    if (!flag.visible) return;
    const point = carrier || state.position;
    flag.position.set(point.x, point.y + (carrier ? 1.5 * (carrier.chaosBodyScale ?? 1) : 0.05), point.z);
    flag.rotation.y = now / 620;
    const ping = Boolean(carrier && now % 4000 < 900);
    for (const part of flag.children) {
      part.material.depthTest = !ping;
      part.material.depthWrite = !ping;
      part.renderOrder = ping ? 30 : 0;
    }
  }

  _initEffectPools() {
    // 1. Pool de Traçadores Animados (InstancedMesh — 1 draw call)
    const tracerCount = EFFECTS.TRACER_POOL_SIZE;
    const tracerGeo = new THREE.BoxGeometry(0.028, 0.028, 1);
    const tracerMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.tracerMesh = new THREE.InstancedMesh(tracerGeo, tracerMat, tracerCount);
    this.tracerMesh.frustumCulled = false;
    this.tracerInstances = new DenseInstances(this.tracerMesh, true);
    this.tracerSlots = [];
    for (let i = 0; i < tracerCount; i++) {
      this.tracerSlots.push({
        active: false,
        age: 0,
        duration: 0.08,
        speed: 180,
        distance: 1,
        fx: 0, fy: 0, fz: 0,
        dx: 0, dy: 0, dz: -1,
        quat: new THREE.Quaternion(),
      });
    }
    this.tracerCursor = 0;
    this.tracerMesh.instanceMatrix.needsUpdate = true;
    this.tracerMesh.instanceColor.needsUpdate = true;
    this.scene.add(this.tracerMesh);

    // 2. Pool de Marcas de Tiro nas Paredes (InstancedMesh — 1 draw call, somem em 10s)
    const holeCount = EFFECTS.BULLET_HOLE_POOL_SIZE;
    const holeGeo = new THREE.CircleGeometry(0.068, 6);
    const holeMat = new THREE.MeshBasicMaterial({
      color: 0x111317,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    this.holeMesh = new THREE.InstancedMesh(holeGeo, holeMat, holeCount);
    this.holeMesh.frustumCulled = false;
    this.holeInstances = new DenseInstances(this.holeMesh);
    this.holeSlots = [];
    for (let i = 0; i < holeCount; i++) {
      this.holeSlots.push({
        active: false,
        age: 0,
        lifetime: EFFECTS.BULLET_HOLE_LIFETIME,
        px: 0, py: 0, pz: 0,
        quat: new THREE.Quaternion(),
        baseScale: 1,
      });
    }
    this.holeCursor = 0;
    this.holeMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(this.holeMesh);

    // 2b. Pool de Marcas de Armas Brancas: Cortes (lâminas) e Amassos (marreta) — somem em 10s
    const slashCount = 48;
    const slashGeo = new THREE.PlaneGeometry(0.68, 0.048);
    const slashMat = new THREE.MeshBasicMaterial({
      color: 0x0b0d10,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    this.slashMesh = new THREE.InstancedMesh(slashGeo, slashMat, slashCount);
    this.slashMesh.frustumCulled = false;
    this.slashInstances = new DenseInstances(this.slashMesh);
    this.slashSlots = [];
    for (let i = 0; i < slashCount; i++) {
      this.slashSlots.push({
        active: false,
        age: 0,
        lifetime: EFFECTS.BULLET_HOLE_LIFETIME,
        px: 0, py: 0, pz: 0,
        quat: new THREE.Quaternion(),
        sx: 1, sy: 1,
      });
    }
    this.slashCursor = 0;
    this.slashMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(this.slashMesh);

    const dentCount = 32;
    const dentGeo = new THREE.CircleGeometry(0.24, 7);
    const dentMat = new THREE.MeshBasicMaterial({
      color: 0x16191d,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    this.dentMesh = new THREE.InstancedMesh(dentGeo, dentMat, dentCount);
    this.dentMesh.frustumCulled = false;
    this.dentInstances = new DenseInstances(this.dentMesh);
    this.dentSlots = [];
    for (let i = 0; i < dentCount; i++) {
      this.dentSlots.push({
        active: false,
        age: 0,
        lifetime: EFFECTS.BULLET_HOLE_LIFETIME,
        px: 0, py: 0, pz: 0,
        quat: new THREE.Quaternion(),
        baseScale: 1,
      });
    }
    this.dentCursor = 0;
    this.dentMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(this.dentMesh);

    // 3. Pool de Faíscas de Impacto (InstancedMesh — 1 draw call)
    const sparkCount = EFFECTS.SPARK_POOL_SIZE;
    const sparkGeo = new THREE.BoxGeometry(0.045, 0.045, 0.045);
    const sparkMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.sparkMesh = new THREE.InstancedMesh(sparkGeo, sparkMat, sparkCount);
    this.sparkMesh.frustumCulled = false;
    this.sparkInstances = new DenseInstances(this.sparkMesh, true);
    this.sparkSlots = [];
    for (let i = 0; i < sparkCount; i++) {
      this.sparkSlots.push({
        active: false,
        age: 0,
        duration: 0.2,
        px: 0, py: 0, pz: 0,
        vx: 0, vy: 0, vz: 0,
      });
    }
    this.sparkCursor = 0;
    this.sparkMesh.instanceMatrix.needsUpdate = true;
    this.sparkMesh.instanceColor.needsUpdate = true;
    this.scene.add(this.sparkMesh);

    // 4. Pools instanciados (billboard) de Fumaça Suave e Fogo: apenas 2 draw calls fixos no total!
    this.smokeTexture = createSmokeTexture();
    this.fireTexture = createFireTexture();

    const smokeCount = EFFECTS.SMOKE_POOL_SIZE || 110;
    const smokeGeo = new THREE.PlaneGeometry(1, 1);
    const smokeMat = new THREE.MeshBasicMaterial({
      map: this.smokeTexture,
      color: 0xffffff,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    smokeMat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aOpacity;\nvarying float vOpacity;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvOpacity = aOpacity;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vOpacity;')
        .replace('#include <dithering_fragment>', 'gl_FragColor.a *= vOpacity;\n#include <dithering_fragment>');
    };
    this.smokeMesh = new THREE.InstancedMesh(smokeGeo, smokeMat, smokeCount);
    this.smokeMesh.frustumCulled = false;
    this.smokeInstances = new DenseInstances(this.smokeMesh, true, true);
    this.smokeSlots = [];
    for (let i = 0; i < smokeCount; i++) {
      this.smokeSlots.push({
        active: false,
        px: 0, py: 0, pz: 0,
        rot: 0,
        age: 0,
        duration: 1.2,
        startScale: 0.4,
        endScale: 2.0,
        maxOpacity: 0.65,
        vx: 0, vy: 0, vz: 0,
      });
    }
    this.smokeCursor = 0;
    this.scene.add(this.smokeMesh);

    const fireCount = EFFECTS.FIRE_POOL_SIZE || 28;
    const fireGeo = new THREE.PlaneGeometry(1, 1);
    const fireMat = new THREE.MeshBasicMaterial({
      map: this.fireTexture,
      color: 0xffffff,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    this.fireMesh = new THREE.InstancedMesh(fireGeo, fireMat, fireCount);
    this.fireMesh.frustumCulled = false;
    this.fireInstances = new DenseInstances(this.fireMesh, true);
    this.fireSlots = [];
    for (let i = 0; i < fireCount; i++) {
      this.fireSlots.push({
        active: false,
        molotov: false,
        px: 0, py: 0, pz: 0,
        rot: 0,
        colorHex: 0xffd166,
        age: 0,
        duration: 0.34,
        startScale: 0.8,
        endScale: 3.6,
        vx: 0, vy: 0, vz: 0,
      });
    }
    this.fireCursor = 0;
    this.scene.add(this.fireMesh);

    // 5. Mísseis / RPGs ativos voando no ar (com hitbox interceptável por balas!)
    this.rockets = new Map();
    this._rocketRay = new THREE.Raycaster();

    // 6. Granadas / Flash / Bombas de Recursão ativas
    this.grenades = new Map();
  }

  getColliders() {
    return this.colliders;
  }

  setChaosIce(active) {
    this._chaosIce = Boolean(active);
    this.floorMesh.material = active ? this.materials.ice : this.baseFloorMaterial;
  }

  setChaosBlackout(active) {
    this._blackoutActive = active;
    if (active) this.lanterns ??= new Lanterns(this.scene);
    else this._removeLanterns();
    this.updateAtmosphere();
  }

  updateLanterns(camera, players) {
    this.lanterns?.update(camera, players);
  }

  _removeLanterns() {
    this.lanterns?.dispose();
    this.lanterns = null;
  }

  updateAtmosphere() {
    const dim = Boolean(this.company?.bossEnabled && this.company.hp > 0);
    if (dim === this._companyDim && this._blackoutActive === this._appliedBlackout) return;
    this._companyDim = dim;
    this._appliedBlackout = this._blackoutActive;
    const fog = this._blackoutActive ? this.blackoutFog : dim ? this.companyFog : this.baseFog;
    this.skyDome.visible = fog === this.baseFog;
    this.scene.background = fog === this.baseFog ? this.baseSky : fog.color;
    this.scene.fog = fog;
    const lightScale = this._blackoutActive ? BLACKOUT_LIGHT_SCALE : dim ? 0.58 : 1;
    for (const [light, intensity] of this.mapLights) light.intensity = intensity * lightScale;
  }

  getRamps() {
    return this.ramps;
  }

  getSolidMeshes() {
    return this.solidMeshes;
  }

  getSolidMeshesForRay(origin, dir, maxRange = 120) {
    if (this.spatialGrid) return this.spatialGrid.queryRay(origin, dir, maxRange);
    return this.solidMeshes;
  }

  getSolidMeshesNearSegment(x0, z0, x1, z1, pad = 0.4) {
    if (this.spatialGrid) return this.spatialGrid.querySegment(x0, z0, x1, z1, pad);
    return this.solidMeshes;
  }

  _getCachedGeo(key, factory) {
    if (!this._projGeos) this._projGeos = new Map();
    let geo = this._projGeos.get(key);
    if (!geo) {
      geo = factory();
      this._projGeos.set(key, geo);
    }
    return geo;
  }

  _getCachedMat(key, factory) {
    if (!this._projMats) this._projMats = new Map();
    let mat = this._projMats.get(key);
    if (!mat) {
      mat = factory();
      this._projMats.set(key, mat);
    }
    return mat;
  }

  getSpawnPoint(index) {
    const spawns = this.mapData.spawns;
    return spawns[index % spawns.length];
  }

  getRandomSpawnPoint(avoidPlayers = [], selfId = null, random = Math.random) {
    const spawns = this.mapData.spawns || [{ x: 0, y: 0, z: 0, yaw: 0 }];
    if (this.mapData.id === 'shooting_range') return { ...spawns[0] };

    const half = (this.mapData.size || 60) / 2;
    const margin = Math.min(8, half * 0.2);
    const span = Math.max(4, half - margin);
    const radius = PLAYER.RADIUS + 0.45;
    const holes = this.mapData.groundHoles || [];
    const colliders = this.colliders || [];
    const ramps = this.ramps || [];
    const others = [...avoidPlayers].filter((p) => p && p.alive && p.id !== selfId);

    const isSafe = (x, z) => {
      if (holes.some((h) => x + radius > h.minX && x - radius < h.maxX && z + radius > h.minZ && z - radius < h.maxZ)) {
        return false;
      }
      if (ramps.some((r) => x + radius > r.minX && x - radius < r.maxX && z + radius > r.minZ && z - radius < r.maxZ)) {
        return false;
      }
      for (const b of colliders) {
        if (b.maxY <= 0.05 || b.minY >= PLAYER.HEIGHT + 0.1) continue;
        if (x + radius > b.minX && x - radius < b.maxX && z + radius > b.minZ && z - radius < b.maxZ) {
          return false;
        }
      }
      return true;
    };

    const minDistToOthers = (x, z) => {
      if (!others.length) return Infinity;
      let best = Infinity;
      for (const p of others) {
        const d = Math.hypot(p.x - x, p.z - z);
        if (d < best) best = d;
      }
      return best;
    };

    const valid = [];
    for (let attempt = 0; attempt < 48 && valid.length < 10; attempt++) {
      const x = (random() * 2 - 1) * span;
      const z = (random() * 2 - 1) * span;
      if (!isSafe(x, z)) continue;
      valid.push({
        x: Math.round(x * 100) / 100,
        y: 0,
        z: Math.round(z * 100) / 100,
        yaw: Math.atan2(x, z),
      });
    }

    if (valid.length > 0) {
      if (!others.length) {
        return valid[Math.floor(random() * valid.length)];
      }
      // Escolhe entre os pontos livres mais distantes dos rivais vivos
      valid.sort((a, b) => minDistToOthers(b.x, b.z) - minDistToOthers(a.x, a.z));
      const topPool = valid.slice(0, Math.min(3, valid.length));
      return topPool[Math.floor(random() * topPool.length)];
    }

    const pick = spawns[Math.floor(random() * spawns.length)];
    return { ...pick };
  }

  addTracer(from, to, colorHex = 0xfef08a, duration = 0.075, speed = 180) {
    _from.set(from.x, from.y, from.z);
    _to.set(to.x, to.y, to.z);
    _dir.subVectors(_to, _from);
    const dist = _dir.length();
    if (dist < 0.05) return;
    _dir.divideScalar(dist);

    const idx = this.tracerCursor;
    this.tracerCursor = (this.tracerCursor + 1) % this.tracerSlots.length;

    const slot = this.tracerSlots[idx];
    slot.active = true;
    slot.age = 0;
    slot.duration = Math.max(duration, Math.min(0.14, dist / speed));
    slot.speed = speed;
    slot.distance = dist;
    slot.fx = from.x;
    slot.fy = from.y;
    slot.fz = from.z;
    slot.dx = _dir.x;
    slot.dy = _dir.y;
    slot.dz = _dir.z;
    slot.quat.setFromUnitVectors(_zAxis, _dir);

    this.tracerInstances.setColor(idx, _color.setHex(colorHex));
  }

  updateConfettiMarkers(players, now, traceShooter = false, localId = null) {
    let index = 0;
    for (const p of players.values()) {
      if (!p.alive || p.id === localId || !(p.oddStatus.reveal > now || (traceShooter && p.oddStatus.shotTrace > now))) continue;
      this.confettiMarkers ??= [];
      if (!this.confettiMarkers[index]) {
        this.confettiMarkerGeo ??= new THREE.OctahedronGeometry(0.135, 0);
        this.confettiMarkerMat ??= new THREE.MeshBasicMaterial({ color: 0xff70cf, depthTest: false, depthWrite: false, fog: false });
        const marker = new THREE.Mesh(this.confettiMarkerGeo, this.confettiMarkerMat);
        marker.renderOrder = 20;
        this.group.add(marker);
        this.confettiMarkers.push(marker);
      }
      const marker = this.confettiMarkers[index++];
      marker.position.set(p.x, p.y + (p.crouching ? 1.34 : 2.05) * (p.chaosBodyScale ?? 1), p.z);
      marker.rotation.y = now / 260;
      marker.visible = true;
    }
    for (; index < (this.confettiMarkers?.length ?? 0); index++) this.confettiMarkers[index].visible = false;
  }

  updateLeaderMarker(leader, now) {
    if (!leader && !this.leaderMarker) return;
    this.leaderMarker ??= new LeaderMarker(this.group);
    this.leaderMarker.update(leader, now);
  }

  updateZoneMarker(state, localId, teamState, now) {
    if (!state?.zone && !this.zoneMarker) return;
    this.zoneMarker ??= new ZoneMarker(this.group);
    this.zoneMarker.update(state, localId, teamState, now);
  }

  updateTeamMarkers(players, localPlayer, teamState) {
    if (!teamState && !this.teamMarkers) return;
    this.teamMarkers ??= new TeamMarkers(this.group);
    this.teamMarkers.update(players, localPlayer, teamState);
  }

  addBulletHole(point, normal, lifetime = EFFECTS.BULLET_HOLE_LIFETIME) {
    if (!point || !normal) return;

    const idx = this.holeCursor;
    this.holeCursor = (this.holeCursor + 1) % this.holeSlots.length;

    const slot = this.holeSlots[idx];
    slot.active = true;
    slot.age = 0;
    slot.lifetime = lifetime;
    slot.baseScale = 0.85 + Math.random() * 0.35;

    _normal.set(normal.x, normal.y, normal.z).normalize();
    // Pequeno offset na direção da normal para evitar z-fighting
    slot.px = point.x + _normal.x * 0.009;
    slot.py = point.y + _normal.y * 0.009;
    slot.pz = point.z + _normal.z * 0.009;
    slot.quat.setFromUnitVectors(_zAxis, _normal);

    _pos.set(slot.px, slot.py, slot.pz);
    _scale.setScalar(slot.baseScale);
    _mat.compose(_pos, slot.quat, _scale);
    this.holeInstances.setMatrix(idx, _mat);
  }

  addMeleeMark(point, normal, markType = 'slash', lifetime = EFFECTS.BULLET_HOLE_LIFETIME) {
    if (!point || !normal) return;
    _normal.set(normal.x, normal.y, normal.z).normalize();

    if (markType === 'dent') {
      const idx = this.dentCursor;
      this.dentCursor = (this.dentCursor + 1) % this.dentSlots.length;
      const slot = this.dentSlots[idx];
      slot.active = true;
      slot.age = 0;
      slot.lifetime = lifetime;
      slot.baseScale = 0.85 + Math.random() * 0.45;
      slot.px = point.x + _normal.x * 0.01;
      slot.py = point.y + _normal.y * 0.01;
      slot.pz = point.z + _normal.z * 0.01;
      slot.quat.setFromUnitVectors(_zAxis, _normal);

      _pos.set(slot.px, slot.py, slot.pz);
      _scale.setScalar(slot.baseScale);
      _mat.compose(_pos, slot.quat, _scale);
      this.dentInstances.setMatrix(idx, _mat);
      return;
    }

    // Corte de lâmina (slash) ou perfuração de lança (pierce)
    const idx = this.slashCursor;
    this.slashCursor = (this.slashCursor + 1) % this.slashSlots.length;
    const slot = this.slashSlots[idx];
    slot.active = true;
    slot.age = 0;
    slot.lifetime = lifetime;
    slot.sx = markType === 'pierce' ? 0.28 : 0.75 + Math.random() * 0.45;
    slot.sy = markType === 'pierce' ? 1.8 : 0.9 + Math.random() * 0.35;
    slot.px = point.x + _normal.x * 0.01;
    slot.py = point.y + _normal.y * 0.01;
    slot.pz = point.z + _normal.z * 0.01;

    slot.quat.setFromUnitVectors(_zAxis, _normal);
    // Inclinação diagonal natural para cortes de espada/faca/machado/foice
    const rollAngle = markType === 'pierce' ? 0 : (Math.random() > 0.5 ? 0.55 : -0.55) + (Math.random() - 0.5) * 0.35;
    _quat.setFromAxisAngle(_zAxis, rollAngle);
    slot.quat.multiply(_quat);

    _pos.set(slot.px, slot.py, slot.pz);
    _scale.set(slot.sx, slot.sy, 1);
    _mat.compose(_pos, slot.quat, _scale);
    this.slashInstances.setMatrix(idx, _mat);
  }

  addImpactSparks(point, normal = null, colorHex = 0xfde047, count = 3) {
    if (!point) return;
    const scaledCount = Math.max(1, Math.round(count * (this.particleScale ?? 1)));
    const nx = normal ? normal.x : 0;
    const ny = normal ? normal.y : 1;
    const nz = normal ? normal.z : 0;

    for (let i = 0; i < scaledCount; i++) {
      const idx = this.sparkCursor;
      this.sparkCursor = (this.sparkCursor + 1) % this.sparkSlots.length;
      const s = this.sparkSlots[idx];
      s.active = true;
      s.age = 0;
      s.duration = 0.14 + Math.random() * 0.12;
      s.fragmentScale = 0;
      s.px = point.x + nx * 0.02;
      s.py = point.y + ny * 0.02;
      s.pz = point.z + nz * 0.02;
      const spd = 2.5 + Math.random() * 4.5;
      s.vx = (nx + (Math.random() - 0.5) * 1.4) * spd;
      s.vy = (ny + Math.random() * 0.9) * spd;
      s.vz = (nz + (Math.random() - 0.5) * 1.4) * spd;

      this.sparkInstances.setColor(idx, _color.setHex(colorHex));
    }
  }

  addFragDebris(point) {
    const colors = [0x282221, 0x493531, 0x735249, 0xbb542d, 0xff9340];
    for (let i = 0; i < 28; i++) {
      const idx = this.sparkCursor;
      this.sparkCursor = (idx + 1) % this.sparkSlots.length;
      const s = this.sparkSlots[idx];
      const angle = (i + Math.random()) * Math.PI * 2 / 28;
      const speed = 3.5 + Math.random() * 6;
      Object.assign(s, {
        active: true, age: 0, duration: 0.48 + Math.random() * 0.43,
        px: point.x, py: point.y + 0.12, pz: point.z,
        vx: Math.cos(angle) * speed, vy: 3.8 + Math.random() * 5, vz: Math.sin(angle) * speed,
        fragmentScale: 1.8 + Math.random() * 3.8,
      });
      this.sparkInstances.setColor(idx, _color.setHex(colors[i % colors.length]));
    }
  }

  addSmokePuff(point, {
    color = 0x9ca3af,
    startScale = 0.35,
    endScale = 1.4,
    duration = 0.85,
    maxOpacity = 0.55,
    vx = 0,
    vy = 0.8,
    vz = 0,
  } = {}) {
    if (!point) return;
    const idx = this.smokeCursor;
    this.smokeCursor = (this.smokeCursor + 1) % this.smokeSlots.length;
    const s = this.smokeSlots[idx];
    s.active = true;
    s.age = 0;
    s.duration = duration;
    s.startScale = startScale;
    s.endScale = endScale;
    s.maxOpacity = maxOpacity;
    s.px = point.x;
    s.py = point.y;
    s.pz = point.z;
    s.vx = vx;
    s.vy = vy;
    s.vz = vz;
    s.rot = Math.random() * Math.PI * 2;
    this.smokeInstances.setColor(idx, _color.setHex(color));
    this.smokeInstances.setOpacity(idx, maxOpacity);
    _pos.set(s.px, s.py, s.pz);
    _quat.setFromAxisAngle(_zAxis, s.rot);
    _scale.set(startScale, startScale, 1);
    _mat.compose(_pos, _quat, _scale);
    this.smokeInstances.setMatrix(idx, _mat);
  }

  addFirePuff(point, {
    color = 0xffb703,
    startScale = 0.7,
    endScale = 3.2,
    duration = 0.32,
    vx = 0,
    vy = 0.6,
    vz = 0,
    molotov = false,
  } = {}) {
    if (!point) return;
    const idx = this.fireCursor;
    this.fireCursor = (this.fireCursor + 1) % this.fireSlots.length;
    const f = this.fireSlots[idx];
    f.active = true;
    f.molotov = molotov;
    f.age = 0;
    f.duration = duration;
    f.startScale = startScale;
    f.endScale = endScale;
    f.px = point.x;
    f.py = point.y;
    f.pz = point.z;
    f.vx = vx;
    f.vy = vy;
    f.vz = vz;
    f.colorHex = color;
    f.rot = Math.random() * Math.PI * 2;
    this.fireInstances.setColor(idx, _color.setHex(color));
    _pos.set(f.px, f.py, f.pz);
    _quat.setFromAxisAngle(_zAxis, f.rot);
    _scale.set(startScale, startScale, 1);
    _mat.compose(_pos, _quat, _scale);
    this.fireInstances.setMatrix(idx, _mat);
  }

  // Jato de chamas 2D em camadas (billboards sobrepostos: núcleo amarelo -> laranja -> vermelho subindo)
  addFlameStream(origin, endPoint) {
    if (!origin || !endPoint) return;
    const dx = endPoint.x - origin.x;
    const dy = endPoint.y - origin.y;
    const dz = endPoint.z - origin.z;
    const layers = [
      { t: 0.12, color: 0xfef08a, s0: 0.24, s1: 0.55, dur: 0.16, vy: 0.6 },
      { t: 0.30, color: 0xfbbf24, s0: 0.34, s1: 0.85, dur: 0.20, vy: 0.9 },
      { t: 0.52, color: 0xf97316, s0: 0.44, s1: 1.15, dur: 0.24, vy: 1.2 },
      { t: 0.74, color: 0xea580c, s0: 0.52, s1: 1.35, dur: 0.27, vy: 1.4 },
      { t: 0.94, color: 0xdc2626, s0: 0.56, s1: 1.45, dur: 0.30, vy: 1.6 },
    ];
    for (const l of layers) {
      const spread = 0.08 + l.t * 0.32;
      this.addFirePuff(
        {
          x: origin.x + dx * l.t + (Math.random() - 0.5) * spread,
          y: origin.y + dy * l.t + (Math.random() - 0.5) * spread,
          z: origin.z + dz * l.t + (Math.random() - 0.5) * spread,
        },
        {
          color: l.color,
          startScale: l.s0,
          endScale: l.s1,
          duration: l.dur,
          vy: l.vy,
        }
      );
    }
    if (Math.random() < 0.45) {
      this.addSmokePuff(endPoint, {
        color: 0x332b26,
        startScale: 0.45,
        endScale: 1.35,
        duration: 0.48,
        vy: 1.4,
      });
    }
  }

  addExplosion(point, radius = 4.5, colorHex = 0xf97316) {
    if (!point) return;
    const scaleFactor = Math.max(1.05, radius / 4.0);

    // Camada 1: núcleo de fogo brilhante intenso (5 sprites billboard sobrepostos)
    this.addFirePuff(point, {
      color: 0xffffff,
      startScale: 1.1 * scaleFactor,
      endScale: 4.2 * scaleFactor,
      duration: 0.24,
      vy: 0.4,
    });
    for (let i = 0; i < 4; i++) {
      this.addFirePuff(
        {
          x: point.x + (Math.random() - 0.5) * 1.2,
          y: point.y + (Math.random() - 0.5) * 0.9,
          z: point.z + (Math.random() - 0.5) * 1.2,
        },
        {
          color: i % 2 === 0 ? 0xffd166 : colorHex,
          startScale: 1.0 * scaleFactor,
          endScale: 4.6 * scaleFactor,
          duration: 0.36 + Math.random() * 0.14,
          vx: (Math.random() - 0.5) * 2.0,
          vy: 1.0 + Math.random() * 1.1,
          vz: (Math.random() - 0.5) * 2.0,
        }
      );
    }

    // Camada 2: nuvem densa de fumaça suave em múltiplas camadas (escalável pelo preset gráfico)
    const smokeColors = [0x2f3338, 0x4b5159, 0x6f7782, 0x3d424a];
    const smokePuffs = Math.max(5, Math.round(14 * (this.particleScale ?? 1)));
    for (let i = 0; i < smokePuffs; i++) {
      const ang = (i / smokePuffs) * Math.PI * 2 + Math.random() * 0.4;
      const dist = (0.3 + Math.random() * 1.45) * scaleFactor;
      this.addSmokePuff(
        {
          x: point.x + Math.cos(ang) * dist,
          y: point.y + Math.random() * 1.1,
          z: point.z + Math.sin(ang) * dist,
        },
        {
          color: smokeColors[i % smokeColors.length],
          startScale: (1.0 + Math.random() * 0.7) * scaleFactor,
          endScale: (3.8 + Math.random() * 2.0) * scaleFactor,
          duration: 1.35 + Math.random() * 0.75,
          maxOpacity: 0.74,
          vx: Math.cos(ang) * (1.1 + Math.random() * 1.4),
          vy: 1.3 + Math.random() * 1.6,
          vz: Math.sin(ang) * (1.1 + Math.random() * 1.4),
        }
      );
    }

    // Camada 3: faíscas incandescentes voando
    this.addImpactSparks(point, { x: 0, y: 1, z: 0 }, 0xfb923c, 20);
  }

  // ---- Mísseis / RPGs voando no ar (com fumaça na cauda e hitbox interceptável) ----

  addWindBurst(point, radius, color) {
    this.addSmokePuff(point, {
      color, startScale: 0.65, endScale: radius, duration: 0.35, maxOpacity: 0.8,
    });
    for (let i = 0; i < 10; i++) {
      const angle = (i / 10) * Math.PI * 2;
      this.addSmokePuff(point, {
        color: i % 2 === 0 ? 0xecfeff : color,
        startScale: 0.3,
        endScale: 2,
        duration: 0.45,
        maxOpacity: 0.66,
        vx: Math.cos(angle) * radius * 2,
        vy: 0.8,
        vz: Math.sin(angle) * radius * 2,
      });
    }
  }

  setHurricane(active) {
    if (active === Boolean(this.hurricane)) return;
    if (!active) {
      this.hurricane.dispose();
      this.hurricane = null;
      return;
    }
    const radius = Math.min(24, Math.max(10, this.mapData.size * 0.36)) * 0.9;
    const offset = Math.min(5, this.mapData.size * 0.14);
    const candidates = [[0, 0], [offset, 0], [0, offset], [-offset, 0], [0, -offset]];
    const [x, z] = candidates.find(([x, z]) => !this.colliders.some((box) =>
      box.maxY > 0.25 && box.minY < 3 && x + 0.8 > box.minX && x - 0.8 < box.maxX &&
      z + 0.8 > box.minZ && z - 0.8 < box.maxZ)) ?? candidates[0];
    const travel = Math.min(this.mapData.size * 0.32, this.mapData.size / 2 - Math.max(Math.abs(x), Math.abs(z)) - 2);
    this.hurricane = new Hurricane(this.scene, x, this.getGroundBelow({ x, y: 1, z }).y, z, radius, travel);
    for (const grenade of this.grenades.values()) {
      if (grenade.grenadeType !== 'molotov') continue;
      grenade.extinguished = true;
      if (grenade.ember) grenade.ember.visible = false;
    }
    for (const flame of this.fireSlots) {
      if (!flame.molotov) continue;
      flame.active = false;
      flame.sprite.visible = false;
    }
  }

  setCompanyRoster(roster, players) {
    const hunter = roster.includes('hunter');
    const boss = roster.includes('crystal');
    const ghost = roster.includes('ghost');
    if (!hunter && this.hunter) {
      this.hunter.dispose();
      this.hunter = null;
    }
    if (!boss && !ghost && this.company) {
      this.company?.dispose();
      this.company = null;
    }
    if (hunter && !this.hunter) {
      const spawn = this._findCompanySpawn(players);
      this.hunter = new ImmortalHunter(this.scene, { x: spawn.x, y: spawn.y ?? 0, z: spawn.z });
    }
    if ((boss || ghost) && !this.company) {
      const spawn = this._findCompanySpawn(players, this.hunter);
      this.company = new CompanyEncounter(this.scene, { x: spawn.x, y: spawn.y ?? 0, z: spawn.z });
    }
    this.company?.setMonsters(boss, ghost);
    this.updateAtmosphere();
  }

  _findCompanySpawn(players, avoid = null) {
    const candidates = this.mapData.spawns;
    let spawn = candidates[0];
    let best = -1;
    for (const point of candidates) {
      let clearance = avoid ? (avoid.x - point.x) ** 2 + (avoid.z - point.z) ** 2 : Infinity;
      for (const p of players.values()) {
        if (p.alive && !p.isDummy) clearance = Math.min(clearance, (p.x - point.x) ** 2 + (p.z - point.z) ** 2);
      }
      if (clearance > best) { spawn = point; best = clearance; }
    }
    return spawn;
  }

  stepHurricane(dt) {
    const vortex = this.hurricane;
    if (vortex) vortex.moveToTime(vortex.travelTime + dt);
  }

  applyPlayerWind(body, dt) {
    applyHurricaneWind(this.hurricane, body, dt, true);
  }

  spawnRocket({ id, shooterId, ownerDeaths, weaponId, origin, direction, speed, splashRadius, damage, gravity = 0 }) {
    if (this.rockets.has(id)) return this.rockets.get(id);

    // Limite de segurança para nunca acumular projéteis e travar a cena
    if (this.rockets.size >= 36) {
      const oldestId = this.rockets.keys().next().value;
      if (oldestId) this.removeRocket(oldestId);
    }

    const group = new THREE.Group();
    const cfg = WEAPONS[weaponId];
    const utilityColor = cfg?.windImpulse || cfg?.utilityImpact ? cfg.tracerColor : null;
    const isPellet = cfg?.utilityImpact === 'pellet';

    let hitMesh = null;
    let flame = null;
    let knife = null;

    if (cfg?.isThrowingKnife) {
      knife = new THREE.Group();
      const bladeGeo = this._getCachedGeo('knife_blade', () => new THREE.ConeGeometry(0.095, 0.44, 4));
      const bladeMat = this._getCachedMat('knife_blade', () => new THREE.MeshLambertMaterial({ color: 0xe2e8f0 }));
      const blade = new THREE.Mesh(bladeGeo, bladeMat);
      blade.rotation.x = -Math.PI / 2;
      blade.scale.x = 0.34;
      blade.position.z = -0.12;
      const handleGeo = this._getCachedGeo('knife_handle', () => new THREE.BoxGeometry(0.065, 0.075, 0.18));
      const handleMat = this._getCachedMat('knife_handle', () => new THREE.MeshLambertMaterial({ color: 0x3f3029 }));
      const handle = new THREE.Mesh(handleGeo, handleMat);
      handle.position.z = 0.16;
      knife.add(blade, handle);
      group.add(knife);
    } else {
      const bodyColor = utilityColor ?? (weaponId === 'rpg' ? 0x3f5233 : 0x525860);
      const noseColor = utilityColor != null ? 0xe0faff : weaponId === 'rpg' ? 0x657d54 : 0xca8a04;
      const tailColor = utilityColor ?? 0xffa94d;
      const bodyMat = this._getCachedMat(`r_body_${bodyColor}`, () => new THREE.MeshLambertMaterial({ color: bodyColor, flatShading: true }));
      const noseMat = this._getCachedMat(`r_nose_${noseColor}`, () => new THREE.MeshLambertMaterial({ color: noseColor, flatShading: true }));
      const tailMat = this._getCachedMat(`r_tail_${tailColor}`, () => new THREE.MeshBasicMaterial({ color: tailColor }));

      const bodyGeoKey = isPellet ? 'r_pellet' : utilityColor != null ? 'r_orb' : 'r_cyl';
      const bodyGeometry = this._getCachedGeo(bodyGeoKey, () => (
        isPellet ? new THREE.IcosahedronGeometry(0.1, 1)
          : utilityColor != null ? new THREE.IcosahedronGeometry(0.19, 1)
            : new THREE.CylinderGeometry(0.055, 0.055, 0.52, 6)
      ));
      const body = new THREE.Mesh(bodyGeometry, bodyMat);
      body.rotation.x = Math.PI / 2;

      const noseGeoKey = utilityColor != null ? 'r_nose_ring' : 'r_nose_cone';
      const noseGeo = this._getCachedGeo(noseGeoKey, () => (
        utilityColor != null ? new THREE.TorusGeometry(0.19, 0.023, 4, 12) : new THREE.ConeGeometry(0.075, 0.24, 6)
      ));
      const nose = new THREE.Mesh(noseGeo, noseMat);
      nose.rotation.x = utilityColor != null ? 0 : -Math.PI / 2;
      nose.position.z = utilityColor != null ? 0 : -0.34;

      const flameGeo = this._getCachedGeo('r_flame', () => new THREE.OctahedronGeometry(0.07, 0));
      flame = new THREE.Mesh(flameGeo, tailMat);
      nose.visible = flame.visible = !isPellet;
      flame.position.z = 0.3;

      // Hitbox generosa e justa para permitir estourar o míssil no ar com tiros!
      const hitGeo = this._getCachedGeo('r_hit', () => new THREE.BoxGeometry(0.42, 0.42, 0.9));
      const hitMat = this._getCachedMat('r_hit', () => new THREE.MeshBasicMaterial({ visible: false }));
      hitMesh = new THREE.Mesh(hitGeo, hitMat);
      hitMesh.userData.rocketId = id;
      group.add(body, nose, flame, hitMesh);
    }
    group.position.set(origin.x, origin.y, origin.z);

    _dir.set(direction.x, direction.y, direction.z).normalize();
    _quat.setFromUnitVectors(_zNeg, _dir);
    group.quaternion.copy(_quat);
    group.updateMatrixWorld(true);
    this.scene.add(group);

    const rocket = {
      id,
      shooterId,
      ownerDeaths,
      weaponId,
      x: origin.x,
      y: origin.y,
      z: origin.z,
      dx: _dir.x,
      dy: _dir.y,
      dz: _dir.z,
      vx: _dir.x * speed,
      vy: _dir.y * speed,
      vz: _dir.z * speed,
      gravity,
      speed,
      originX: origin.x,
      originY: origin.y,
      originZ: origin.z,
      launchSpeed: speed,
      isPellet,
      bouncesLeft: cfg?.projectileBounces ?? 0,
      bounceCount: 0,
      bounceRestitution: cfg?.bounceRestitution ?? 0.82,
      bounceVerticalMult: cfg?.bounceVerticalMult ?? 1,
      minFloorBounceVy: cfg?.minFloorBounceVy ?? 0,
      infiniteBounce: Boolean(cfg?.infiniteBounce),
      infiniteFloorBounce: Boolean(cfg?.infiniteFloorBounce),
      splashRadius,
      proximityRadius: cfg?.proximityRadius ?? 0,
      damage,
      age: 0,
      maxAge: cfg?.projectileLifetime ?? 3.5,
      trailColor: utilityColor ?? 0xcbd5e1,
      smokeAcc: 0,
      group,
      hitMesh,
      flame,
      knife,
    };

    this.rockets.set(id, rocket);
    return rocket;
  }

  getRocketHitMeshes(out = []) {
    for (const r of this.rockets.values()) {
      if (!r.knife) out.push(r.hitMesh);
    }
    return out;
  }

  removeRocket(id) {
    const r = this.rockets.get(id);
    if (!r) return null;
    this.scene.remove(r.group);
    this.rockets.delete(id);
    return r;
  }

  stepRockets(dt, players, onDetonate) {
    const toDetonate = [];

    for (const r of this.rockets.values()) {
      r.age += dt;
      // Partes curtas impedem que um projétil rápido atravesse o alvo entre dois passos.
      const parts = Math.max(1, Math.ceil(Math.hypot(r.vx, r.vy, r.vz) * dt / MAX_ROCKET_PART_DISTANCE));
      let detonation = null;
      for (let part = 0; part < parts && !detonation; part++) {
        detonation = this._advanceRocket(r, dt / parts, players);
      }
      if (detonation) toDetonate.push(detonation);
    }

    for (const item of toDetonate) {
      if (onDetonate) onDetonate(item.rocket, item.point, item.directHitPlayerId);
    }
  }

  _advanceRocket(r, dt, players) {
    this._steerRocket(r, dt);
    const stepDist = r.speed * dt;

    const wall = this._collideRocketWithSolids(r, stepDist);
    if (wall) return wall.detonation;

    // Avança posição
    r.x += r.dx * stepDist;
    r.y += r.dy * stepDist;
    r.z += r.dz * stepDist;
    r.group.position.set(r.x, r.y, r.z);
    if (r.knife) r.knife.rotation.x += dt * 25;
    else r.flame.rotation.z += dt * 18;
    r.group.updateMatrixWorld(true);

    const direct = this._detonateOnDirectHit(r, players);
    if (direct) return direct;

    if (shouldDetonateNear(r, players, this.getColliders())) {
      return { rocket: r, point: { x: r.x, y: r.y, z: r.z }, directHitPlayerId: null };
    }

    this._trailRocketSmoke(r, dt);
    return this._detonateOutOfBounds(r);
  }

  _steerRocket(r, dt) {
    if (this.hurricane) applyHurricaneWind(this.hurricane, r, dt);
    if (r.gravity > 0 || this.hurricane || r.redirected) {
      r.vy -= r.gravity * dt;
      const mag = Math.hypot(r.vx, r.vy, r.vz) || 1;
      r.speed = mag;
      r.dx = r.vx / mag;
      r.dy = r.vy / mag;
      r.dz = r.vz / mag;
      _dir.set(r.dx, r.dy, r.dz);
      r.group.quaternion.setFromUnitVectors(_to.set(0, 0, -1), _dir);
    }
  }

  _collideRocketWithSolids(r, stepDist) {
    // Checa colisão com paredes / obstáculos / chão no segmento do passo
    _from.set(r.x, r.y, r.z);
    _dir.set(r.dx, r.dy, r.dz);
    this._rocketRay.set(_from, _dir);
    this._rocketRay.near = 0;
    this._rocketRay.far = stepDist + (r.isPellet ? 0 : 0.28);

    const candidates = this.getSolidMeshesNearSegment(r.x, r.z, r.x + r.dx * stepDist, r.z + r.dz * stepDist, 0.35);
    const wallHits = this._rocketRay.intersectObjects(candidates, false);
    if (wallHits.length > 0) {
      const hit = wallHits[0];
      if (hit.face && r.age < r.maxAge) {
        _normal.copy(hit.face.normal).transformDirection(hit.object.matrixWorld).normalize();
        const isFloor = _normal.y > 0.55;
        const canBounce = r.infiniteBounce || (r.infiniteFloorBounce ? isFloor : r.bouncesLeft > 0);
        if (canBounce) {
          this._bounceRocket(r, hit, isFloor);
          return { detonation: null };
        }
      }
      const point = { x: hit.point.x, y: hit.point.y, z: hit.point.z };
      return { detonation: { rocket: r, point, directHitPlayerId: null } };
    }
    return null;
  }

  // Usa em _normal a normal da superfície atingida.
  _bounceRocket(r, hit, isFloor) {
    if (!r.infiniteBounce && !r.infiniteFloorBounce) r.bouncesLeft--;
    r.bounceCount++;
    _pos.set(r.vx, r.vy, r.vz).reflect(_normal).multiplyScalar(r.bounceRestitution);
    if (isFloor) {
      if (r.bounceVerticalMult !== 1) _pos.y *= r.bounceVerticalMult;
      if (r.minFloorBounceVy > 0) _pos.y = Math.max(_pos.y, r.minFloorBounceVy);
    }
    this.redirectProjectile(r, _pos.x, _pos.y, _pos.z);
    _from.copy(hit.point).addScaledVector(_normal, 0.055);
    r.x = _from.x; r.y = _from.y; r.z = _from.z;
    r.group.position.copy(_from);
    r.group.updateMatrixWorld(true);
    this.addImpactSparks(hit.point, _normal, r.trailColor, 3);
  }

  _detonateOnDirectHit(r, players) {
    let hitPlayerId = null;
    if (this.hunter?.contains(r.x, r.y, r.z, 0.15)) hitPlayerId = HUNTER_ID;
    if (!hitPlayerId && this.company) {
      for (const id of [CRYSTAL_BOSS_ID, GHOST_ID]) {
        const target = this.company.getTarget(id);
        const boss = id === CRYSTAL_BOSS_ID;
        if (target && Math.hypot(r.x - target.x, r.z - target.z) <= (boss ? 1.25 : 0.43) &&
            r.y >= target.y && r.y <= target.y + (boss ? 3.6 : 1.9)) {
          hitPlayerId = id;
          break;
        }
      }
    }
    for (const p of players.values()) {
      if (hitPlayerId) break;
      if (!p.alive) continue;
      if (p.id === r.shooterId && (r.knife || r.age < 0.14)) continue;
      const horizDist = Math.hypot(r.x - p.x, r.z - p.z);
      const hitHeight = r.isPellet && p.crouching ? PLAYER.CROUCH_EYE_HEIGHT + 0.15 : 1.9;
      if (horizDist <= 0.55 && r.y >= p.y - 0.1 && r.y <= p.y + hitHeight) {
        hitPlayerId = p.id;
        break;
      }
    }

    if (!hitPlayerId) return null;
    return { rocket: r, point: { x: r.x, y: r.y, z: r.z }, directHitPlayerId: hitPlayerId };
  }

  _trailRocketSmoke(r, dt) {
    // Fumaça suave saindo da cauda enquanto voa!
    r.smokeAcc += dt;
    if (!r.knife && !r.isPellet && r.smokeAcc >= 0.028) {
      r.smokeAcc = 0;
      this.addSmokePuff(
        {
          x: r.x - r.dx * 0.35 + (Math.random() - 0.5) * 0.08,
          y: r.y - r.dy * 0.35 + (Math.random() - 0.5) * 0.08,
          z: r.z - r.dz * 0.35 + (Math.random() - 0.5) * 0.08,
        },
        {
          color: r.trailColor,
          startScale: 0.24,
          endScale: 1.15,
          duration: 0.72,
          maxOpacity: 0.52,
          vx: (Math.random() - 0.5) * 0.4,
          vy: 0.45 + Math.random() * 0.3,
          vz: (Math.random() - 0.5) * 0.4,
        }
      );
    }
  }

  // Barreiras invisíveis (laterais, teto, chão e tempo máximo) para nenhum míssil voar infinitamente
  _detonateOutOfBounds(r) {
    const maxBound = this.mapData.size / 2 + 1.5;
    const maxCeiling = 48;
    const inside = r.age < r.maxAge && r.y > 0.05 && r.y < maxCeiling &&
      Math.abs(r.x) < maxBound && Math.abs(r.z) < maxBound;
    if (inside) return null;
    return {
      rocket: r,
      point: {
        x: Math.max(-maxBound, Math.min(maxBound, r.x)),
        y: Math.max(0.1, Math.min(maxCeiling, r.y)),
        z: Math.max(-maxBound, Math.min(maxBound, r.z)),
      },
      directHitPlayerId: null,
    };
  }

  redirectProjectile(projectile, vx, vy, vz) {
    Object.assign(projectile, { vx, vy, vz, redirected: true });
  }

  // ---- Granadas, Flashbang e Bombas de Recursão (com física de arco e quique) ----

  getGroundBelow(point) {
    _from.set(point.x, point.y + 0.08, point.z);
    _dir.set(0, -1, 0);
    this._rocketRay.set(_from, _dir);
    this._rocketRay.near = 0;
    this._rocketRay.far = Infinity;
    const [hit] = this._rocketRay.intersectObjects(this.getSolidMeshesNearSegment(point.x, point.z, point.x, point.z, 0.25), false);
    return { x: point.x, y: (hit?.point.y ?? 0) + 0.05, z: point.z };
  }

  findBlinkLanding(point, rocket, players, shooterId) {
    const margin = PLAYER.RADIUS + 0.08;
    const limit = this.mapData.size / 2 - margin;
    for (const setback of [0.65, 1.15, 1.75, 2.45]) {
      const x = point.x - rocket.dx * setback;
      const z = point.z - rocket.dz * setback;
      if (Math.abs(x) >= limit || Math.abs(z) >= limit) continue;
      _from.set(x, point.y - rocket.dy * setback + 0.16, z);
      _dir.set(0, -1, 0);
      this._rocketRay.set(_from, _dir);
      this._rocketRay.near = 0;
      this._rocketRay.far = 4.5;
      const [floor] = this._rocketRay.intersectObjects(this.getSolidMeshesNearSegment(x, z, x, z, 0.25), false);
      if (!floor) continue;
      const y = floor.point.y + 0.06;
      const blocked = this.colliders.some((b) => y < b.maxY && y + PLAYER.HEIGHT > b.minY &&
        x + margin > b.minX && x - margin < b.maxX && z + margin > b.minZ && z - margin < b.maxZ);
      if (blocked) continue;
      if ([...players.values()].some((p) => p.alive && p.id !== shooterId &&
        Math.abs(p.y - y) < PLAYER.HEIGHT && Math.hypot(p.x - x, p.z - z) < PLAYER.DIAMETER)) continue;
      return { x, y, z };
    }
    return null;
  }

  spawnGrenade({ id, shooterId, grenadeType, origin, velocity, fuse = 2.0, color = 0x4d7c0f, directImpactDamage = 0, weaponId = null }) {
    if (this.grenades.has(id)) return this.grenades.get(id);

    if (this.grenades.size >= 16) {
      const oldestId = this.grenades.keys().next().value;
      if (oldestId) this.removeGrenade(oldestId);
    }

    const group = new THREE.Group();
    const bodyMat = this._getCachedMat(`g_body_${color}`, () => new THREE.MeshLambertMaterial({ color, flatShading: true }));
    const capMat = this._getCachedMat('g_cap', () => new THREE.MeshLambertMaterial({ color: 0x27272a, flatShading: true }));

    const molotov = grenadeType === 'molotov';
    const bodyGeoKey = molotov ? 'g_molotov' : grenadeType === 'flash' ? 'g_flash' : 'g_frag';
    const bodyGeo = this._getCachedGeo(bodyGeoKey, () => (
      molotov ? new THREE.CylinderGeometry(0.073, 0.085, 0.23, 6)
        : grenadeType === 'flash' ? new THREE.CylinderGeometry(0.065, 0.065, 0.2, 6)
          : new THREE.IcosahedronGeometry(0.11, 0)
    ));
    const body = new THREE.Mesh(bodyGeo, bodyMat);
    const capGeo = this._getCachedGeo(molotov ? 'g_cap_m' : 'g_cap_s', () => new THREE.BoxGeometry(0.06, molotov ? 0.11 : 0.06, 0.06));
    const cap = new THREE.Mesh(capGeo, capMat);
    cap.position.y = molotov ? 0.16 : 0.11;
    group.add(body, cap);
    const extinguished = molotov && Boolean(this.hurricane);
    let ember = null;
    if (molotov && !extinguished) {
      const emberGeo = this._getCachedGeo('g_ember', () => new THREE.OctahedronGeometry(0.05));
      const emberMat = this._getCachedMat('g_ember', () => new THREE.MeshBasicMaterial({ color: 0xff9e2c }));
      ember = new THREE.Mesh(emberGeo, emberMat);
      ember.position.y = 0.245;
      group.add(ember);
    }
    group.position.set(origin.x, origin.y, origin.z);
    this.scene.add(group);

    const g = {
      id,
      shooterId,
      grenadeType,
      x: origin.x,
      y: origin.y,
      z: origin.z,
      vx: velocity.x,
      vy: velocity.y,
      vz: velocity.z,
      fuse,
      group,
      ember,
      extinguished,
      directImpactDamage,
      weaponId,
      impactHitIds: new Set(),
    };
    this.grenades.set(id, g);
    return g;
  }

  removeGrenade(id) {
    const g = this.grenades.get(id);
    if (!g) return null;
    this.scene.remove(g.group);
    this.grenades.delete(id);
    return g;
  }

  stepGrenades(dt, onBounce, onDetonate, players = null, onDirectHit = null) {
    const toDetonate = [];
    const r = 0.14;
    const maxBound = this.mapData.size / 2 - r;

    for (const g of this.grenades.values()) {
      g.fuse -= dt;
      if (this.hurricane) applyHurricaneWind(this.hurricane, g, dt);
      g.vy -= 18 * dt;

      const prevY = g.y;
      const nextX = g.x + g.vx * dt;
      let nextY = g.y + g.vy * dt;
      const nextZ = g.z + g.vz * dt;

      let bounced = false;

      // 1. Colisão horizontal com obstáculos AABB e limites da arena
      let hitX = Math.abs(nextX) >= maxBound;
      let hitZ = Math.abs(nextZ) >= maxBound;

      for (const box of this.colliders) {
        if (prevY + r <= box.minY + 0.04 || prevY - r >= box.maxY - 0.04) continue;
        if (nextX + r > box.minX && nextX - r < box.maxX && g.z + r > box.minZ && g.z - r < box.maxZ) {
          hitX = true;
        }
        if (g.x + r > box.minX && g.x - r < box.maxX && nextZ + r > box.minZ && nextZ - r < box.maxZ) {
          hitZ = true;
        }
      }

      if (hitX) {
        g.vx = -g.vx * 0.52;
        bounced = true;
      } else {
        g.x = Math.max(-maxBound, Math.min(maxBound, nextX));
      }

      if (hitZ) {
        g.vz = -g.vz * 0.52;
        bounced = true;
      } else {
        g.z = Math.max(-maxBound, Math.min(maxBound, nextZ));
      }

      // 2. Colisão vertical: chão (y=0), rampas inclinadas e topo/fundo de plataformas AABB
      // Sobre um buraco, ou já abaixo do piso, só rampas e blocos seguram.
      let floorY = prevY >= 0 && !isOverHole(this.mapData.groundHoles, g.x, g.z) ? r : -Infinity;

      // Rampas
      for (const ramp of this.ramps) {
        if (g.x + r < ramp.minX || g.x - r > ramp.maxX || g.z + r < ramp.minZ || g.z - r > ramp.maxZ) {
          continue;
        }
        const ry = getRampHeightAt(ramp, g.x, g.z) + r;
        if (prevY >= ry - 0.4 && ry > floorY) {
          floorY = ry;
        }
      }

      // Topo e teto de blocos/platôs/aqueduto
      for (const box of this.colliders) {
        if (g.x + r <= box.minX || g.x - r >= box.maxX || g.z + r <= box.minZ || g.z - r >= box.maxZ) {
          continue;
        }
        const topY = box.maxY + r;
        if (g.vy <= 0 && prevY >= box.maxY - 0.15 && nextY <= topY && topY > floorY) {
          floorY = topY;
        } else if (g.vy > 0 && prevY <= box.minY + 0.15 && nextY + r >= box.minY) {
          nextY = box.minY - r;
          g.vy = -g.vy * 0.45;
          bounced = true;
        }
      }

      if (nextY <= floorY) {
        g.y = floorY;
        if (Math.abs(g.vy) > 1.2) bounced = true;
        g.vy = Math.abs(g.vy) > 0.8 ? -g.vy * 0.42 : 0;
        const isIce = Boolean(this.mapData.icePhysics || this._chaosIce);
        // No gelo, granadas, flash, recursão e MGL deslizam quase sem atrito pelo chão inteiro!
        const slideDrag = isIce ? 0.996 : 0.78;
        g.vx *= slideDrag;
        g.vz *= slideDrag;
      } else {
        g.y = nextY;
      }

      // 3. Impacto direto das granadas de lançadores (MGL / Recursão) em jogadores rivais
      if (g.directImpactDamage > 0 && players && onDirectHit) {
        const hitR = PLAYER.RADIUS + r + 0.16;
        const hitRSq = hitR * hitR;
        for (const p of players.values()) {
          if (!p.alive || p.id === g.shooterId || g.impactHitIds.has(p.id)) continue;
          const dx = g.x - p.x;
          const dz = g.z - p.z;
          if (dx * dx + dz * dz <= hitRSq && g.y >= p.y - 0.1 && g.y <= p.y + PLAYER.HEIGHT + 0.15) {
            g.impactHitIds.add(p.id);
            g.vx *= -0.35;
            g.vz *= -0.35;
            g.vy = Math.max(1.5, Math.abs(g.vy) * 0.35);
            onDirectHit(g, p);
            break;
          }
        }
      }

      g.group.position.set(g.x, g.y, g.z);
      g.group.rotation.x += g.vz * dt * 2.5;
      g.group.rotation.z -= g.vx * dt * 2.5;

      const shatters = g.grenadeType === 'molotov' && (bounced || nextY <= floorY);
      if (bounced && !shatters && onBounce) {
        onBounce(g);
      }

      if (shatters || g.fuse <= 0) {
        toDetonate.push({
          grenade: g,
          point: { x: g.x, y: g.y, z: g.z },
        });
      }
    }

    for (const item of toDetonate) {
      if (onDetonate) onDetonate(item.grenade, item.point);
    }
  }

  updateEffects(dt, onGhostShot, cameraQuat = null) {
    if (this.company) {
      this.company.update(dt, onGhostShot);
      this.updateAtmosphere();
    }
    this.hunter?.update(dt);
    this.hurricane?.update(dt);
    // Atualiza traçadores animados (projétil viajando até o impacto)
    for (let i = 0; i < this.tracerSlots.length; i++) {
      const t = this.tracerSlots[i];
      if (!t.active) continue;
      t.age += dt;

      if (t.age >= t.duration) {
        t.active = false;
        this.tracerInstances.remove(i);
      } else {
        const progress = t.age / t.duration;
        const headDist = Math.min(t.distance, Math.max(1.2, progress * t.distance * 1.35));
        const segLen = Math.min(headDist, Math.max(0.8, t.distance * 0.28, 3.2));
        const midDist = headDist - segLen * 0.5;
        const thickness = 1 - progress * 0.55;

        _pos.set(t.fx + t.dx * midDist, t.fy + t.dy * midDist, t.fz + t.dz * midDist);
        _scale.set(thickness, thickness, segLen);
        _mat.compose(_pos, t.quat, _scale);
        this.tracerInstances.setMatrix(i, _mat);
      }
    }

    // Atualiza marcas de tiro nas paredes (duram 10s e encolhem suavemente nos últimos 1.5s)
    for (let i = 0; i < this.holeSlots.length; i++) {
      const h = this.holeSlots[i];
      if (!h.active) continue;
      h.age += dt;

      if (h.age >= h.lifetime) {
        h.active = false;
        this.holeInstances.remove(i);
      } else if (h.age > h.lifetime - 1.5) {
        const fade = Math.max(0, (h.lifetime - h.age) / 1.5);
        _pos.set(h.px, h.py, h.pz);
        _scale.setScalar(h.baseScale * fade);
        _mat.compose(_pos, h.quat, _scale);
        this.holeInstances.setMatrix(i, _mat);
      }
    }

    // Atualiza marcas de cortes de armas brancas (somem em 10s)
    for (let i = 0; i < this.slashSlots.length; i++) {
      const s = this.slashSlots[i];
      if (!s.active) continue;
      s.age += dt;
      if (s.age >= s.lifetime) {
        s.active = false;
        this.slashInstances.remove(i);
      } else if (s.age > s.lifetime - 1.5) {
        const fade = Math.max(0, (s.lifetime - s.age) / 1.5);
        _pos.set(s.px, s.py, s.pz);
        _scale.set(s.sx * fade, s.sy * fade, 1);
        _mat.compose(_pos, s.quat, _scale);
        this.slashInstances.setMatrix(i, _mat);
      }
    }

    // Atualiza marcas de amassos da marreta (somem em 10s)
    for (let i = 0; i < this.dentSlots.length; i++) {
      const d = this.dentSlots[i];
      if (!d.active) continue;
      d.age += dt;
      if (d.age >= d.lifetime) {
        d.active = false;
        this.dentInstances.remove(i);
      } else if (d.age > d.lifetime - 1.5) {
        const fade = Math.max(0, (d.lifetime - d.age) / 1.5);
        _pos.set(d.px, d.py, d.pz);
        _scale.setScalar(d.baseScale * fade);
        _mat.compose(_pos, d.quat, _scale);
        this.dentInstances.setMatrix(i, _mat);
      }
    }

    // Atualiza faíscas de impacto
    for (let i = 0; i < this.sparkSlots.length; i++) {
      const s = this.sparkSlots[i];
      if (!s.active) continue;
      s.age += dt;

      if (s.age >= s.duration) {
        s.active = false;
        this.sparkInstances.remove(i);
      } else {
        s.vy -= 14 * dt;
        s.px += s.vx * dt;
        s.py += s.vy * dt;
        s.pz += s.vz * dt;
        const shrink = 1 - s.age / s.duration;
        _pos.set(s.px, s.py, s.pz);
        if (s.fragmentScale) {
          _quat.setFromAxisAngle(_zAxis, s.age * 12 + i);
          const size = s.fragmentScale * Math.min(1, shrink * 3);
          _scale.set(size, size * 0.67, size * 0.82);
        } else {
          _quat.identity();
          _scale.setScalar(shrink);
        }
        _mat.compose(_pos, _quat, _scale);
        this.sparkInstances.setMatrix(i, _mat);
      }
    }

    // Atualiza instâncias billboard de fumaça suave (1 único draw call!)
    for (let i = 0; i < this.smokeSlots.length; i++) {
      const s = this.smokeSlots[i];
      if (!s.active) continue;
      s.age += dt;
      if (s.age >= s.duration) {
        s.active = false;
        this.smokeInstances.remove(i);
      } else {
        const t = s.age / s.duration;
        s.px += s.vx * dt;
        s.py += s.vy * dt;
        s.pz += s.vz * dt;
        // Desacelera movimento lateral suavemente
        const drag = Math.max(0, 1 - dt * 1.8);
        s.vx *= drag;
        s.vz *= drag;
        const sc = s.startScale + (s.endScale - s.startScale) * t;
        const fadeIn = t < 0.08 ? t / 0.08 : 1;
        const fadeOut = t > 0.72 ? (1 - t) / 0.28 : 1;
        const opacity = s.maxOpacity * fadeIn * fadeOut;
        _pos.set(s.px, s.py, s.pz);
        _rollQuat.setFromAxisAngle(_zAxis, s.rot);
        if (cameraQuat) _quat.copy(cameraQuat).multiply(_rollQuat);
        else _quat.copy(_rollQuat);
        _scale.set(sc, sc, 1);
        _mat.compose(_pos, _quat, _scale);
        this.smokeInstances.setMatrix(i, _mat);
        this.smokeInstances.setOpacity(i, opacity);
      }
    }

    // Atualiza instâncias billboard de fogo da explosão (1 único draw call, fade aditivo via cor!)
    for (let i = 0; i < this.fireSlots.length; i++) {
      const f = this.fireSlots[i];
      if (!f.active) continue;
      f.age += dt;
      if (f.age >= f.duration) {
        f.active = false;
        this.fireInstances.remove(i);
      } else {
        const t = f.age / f.duration;
        f.px += f.vx * dt;
        f.py += f.vy * dt;
        f.pz += f.vz * dt;
        const sc = f.startScale + (f.endScale - f.startScale) * Math.sqrt(t);
        const opacity = Math.max(0, 1 - t * t);
        _pos.set(f.px, f.py, f.pz);
        _rollQuat.setFromAxisAngle(_zAxis, f.rot);
        if (cameraQuat) _quat.copy(cameraQuat).multiply(_rollQuat);
        else _quat.copy(_rollQuat);
        _scale.set(sc, sc, 1);
        _mat.compose(_pos, _quat, _scale);
        this.fireInstances.setMatrix(i, _mat);
        this.fireInstances.setColor(i, _color.setHex(f.colorHex).multiplyScalar(opacity));
      }
    }
  }

  dispose() {
    clearBodyGroundFinder(this.findGroundBelow);
    this._removeLanterns();
    this.water?.dispose();
    this.setCompanyRoster([]);
    this.setHurricane(false);
    this.scene.remove(this.group);
    this.playerShadows.dispose();
    this.teamMarkers?.dispose();
    const geometries = new Set();
    const materials = new Set(Object.values(this.materials));
    this.group.traverse((obj) => {
      if (obj.geometry) geometries.add(obj.geometry);
      if (obj.material) materials.add(obj.material);
    });
    geometries.forEach((geo) => geo.dispose());
    materials.forEach((mat) => mat.dispose());
    if (this.textures) {
      for (const tex of Object.values(this.textures)) {
        tex?.dispose();
      }
    }
    if (this._extraTextures) {
      for (const tex of this._extraTextures) {
        tex?.dispose();
      }
    }
    this.scene.remove(this.tracerMesh);
    this.scene.remove(this.holeMesh);
    this.scene.remove(this.slashMesh);
    this.scene.remove(this.dentMesh);
    this.scene.remove(this.sparkMesh);
    for (const mesh of [this.tracerMesh, this.holeMesh, this.slashMesh, this.dentMesh, this.sparkMesh]) mesh.dispose();
    this.scene.remove(this.smokeMesh);
    this.scene.remove(this.fireMesh);
    this.smokeMesh.geometry.dispose();
    this.smokeMesh.material.dispose();
    this.smokeMesh.dispose();
    this.fireMesh.geometry.dispose();
    this.fireMesh.material.dispose();
    this.fireMesh.dispose();
    for (const id of [...this.rockets.keys()]) {
      this.removeRocket(id);
    }
    for (const id of [...this.grenades.keys()]) {
      this.removeGrenade(id);
    }
    if (this._projGeos) {
      for (const geo of this._projGeos.values()) geo?.dispose();
      this._projGeos.clear();
    }
    if (this._projMats) {
      for (const mat of this._projMats.values()) mat?.dispose();
      this._projMats.clear();
    }
    this.smokeTexture?.dispose();
    this.fireTexture?.dispose();
    this.tracerMesh.geometry.dispose();
    this.tracerMesh.material.dispose();
    this.holeMesh.geometry.dispose();
    this.holeMesh.material.dispose();
    this.slashMesh.geometry.dispose();
    this.slashMesh.material.dispose();
    this.dentMesh.geometry.dispose();
    this.dentMesh.material.dispose();
    this.sparkMesh.geometry.dispose();
    this.sparkMesh.material.dispose();
  }
}
