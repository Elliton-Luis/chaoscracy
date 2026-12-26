// Entidade de jogador (local e remoto) com visual low-poly estilo PS2.
// Duas skins de roupa comum + 3 modelos low-poly de armas (1ª e 3ª pessoa).

import * as THREE from 'three';
import { COSMETICS, DEFAULT_APPEARANCE, MATCH, PLAYER, SKINS } from './config.js';
import { AIM_DEPTH, aimHeightFor } from './aim_pose.js';
import { findBodyGroundBelow } from './body_ground.js';
import { createExtrudedWeaponGeometry } from './textures.js';
import { createReloadVisual, reloadPose, updateReloadVisual } from './reload_visual.js';
import { addBackpack, addBandana, addBearBeanie, addCleftChin, addHeadphones, addPoloDetails, addRoundCollar,
  addRoundGlasses, createArm } from './cosmetic_accessories.js';
import { createLegPivots } from './leg_wear.js';
import { addHairstyle, updateHairstyle } from './hairstyles.js';
import { normalizeAppearance, skinInUseHex } from './appearance.js';
import { paintOutfit, pieceColor } from './piece_colors.js';
import { addStubble, isStubble } from './stubble.js';

// Acima desta velocidade, o jogador foi teletransportado.
const HAIR_WARP_SPEED = 30;

const PLATE_VESTS = new Set(['kevlar', 'police_vest', 'army_vest', 'gold_vest']);
const MASKS_OVER_CHIN = new Set(['ski_mask', 'skull_mask', 'gas_mask', 'chicken_head', 'jason_mask']);

let cachedPlayerGrainTex = null;
function getPlayerGrainTexture() {
  if (cachedPlayerGrainTex || typeof document === 'undefined') return cachedPlayerGrainTex;
  const s = 64;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#e8e8e8';
  ctx.fillRect(0, 0, s, s);
  let seed = 7331;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  // Trama de tecido / armadura granulenta retrô
  for (let y = 0; y < s; y += 2) {
    ctx.fillStyle = y % 4 === 0 ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(0, y, s, 1);
  }
  const img = ctx.getImageData(0, 0, s, s);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (rand() - 0.5) * 34;
    d[i] = Math.max(0, Math.min(255, d[i] + n));
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n));
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n));
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedPlayerGrainTex = tex;
  return tex;
}

function flatMat(color, textured = true) {
  const map = textured ? getPlayerGrainTexture() : null;
  return new THREE.MeshLambertMaterial({ color, map, flatShading: true });
}

function createNameTagSprite(text) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 48;
  const ctx = c.getContext('2d');
  ctx.fillStyle = 'rgba(15, 18, 22, 0.72)';
  ctx.fillRect(12, 6, 232, 36);
  ctx.strokeStyle = 'rgba(245, 158, 11, 0.85)';
  ctx.lineWidth = 2;
  ctx.strokeRect(12, 6, 232, 36);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 22px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(text || 'Jogador').slice(0, 16), 128, 25);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthTest: true,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.5, 0.28, 1);
  sprite.position.set(0, 2.15, 0);
  sprite.renderOrder = 5;
  return sprite;
}

let sharedSpotMarkerMat = null;
function createSpotMarkerSprite() {
  if (typeof document === 'undefined') return null;
  if (!sharedSpotMarkerMat) {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d');

    // Losango superior de alto contraste (visível em céu, neve, areia e sombras)
    ctx.beginPath();
    ctx.moveTo(32, 8);
    ctx.lineTo(48, 24);
    ctx.lineTo(32, 40);
    ctx.lineTo(16, 24);
    ctx.closePath();
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(10, 12, 16, 0.92)';
    ctx.lineWidth = 7;
    ctx.stroke();

    const grad = ctx.createLinearGradient(32, 8, 32, 40);
    grad.addColorStop(0, '#ff4d4f');
    grad.addColorStop(1, '#f97316');
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // Ponto central luminoso
    ctx.beginPath();
    ctx.arc(32, 24, 3.6, 0, Math.PI * 2);
    ctx.fillStyle = '#fef08a';
    ctx.fill();

    // Seta apontando para baixo (direção da cabeça do jogador)
    ctx.beginPath();
    ctx.moveTo(23, 45);
    ctx.lineTo(32, 56);
    ctx.lineTo(41, 45);
    ctx.closePath();
    ctx.strokeStyle = 'rgba(10, 12, 16, 0.92)';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.fillStyle = '#ff4d4f';
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    sharedSpotMarkerMat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
  }
  const sprite = new THREE.Sprite(sharedSpotMarkerMat);
  sprite.scale.set(0.45, 0.45, 1);
  sprite.position.set(0, 2.55, 0);
  sprite.renderOrder = 6;
  sprite.visible = false;
  return sprite;
}

let sharedSniperGlintMat = null;
function createSniperGlintSprite() {
  if (!sharedSniperGlintMat) {
    if (typeof document !== 'undefined') {
      const c = document.createElement('canvas');
      c.width = 128;
      c.height = 128;
      const ctx = c.getContext('2d');
      const cx = 64, cy = 64;

      // Halo externo suave azul-claro/branco
      const halo = ctx.createRadialGradient(cx, cy, 2, cx, cy, 60);
      halo.addColorStop(0, 'rgba(255, 255, 255, 1)');
      halo.addColorStop(0.16, 'rgba(219, 244, 255, 0.92)');
      halo.addColorStop(0.42, 'rgba(125, 211, 252, 0.35)');
      halo.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = halo;
      ctx.fillRect(0, 0, 128, 128);

      // Raios de reflexo em cruz (lens flare característico de luneta)
      const drawRay = (w, h, alpha) => {
        const g = ctx.createRadialGradient(cx, cy, 1, cx, cy, Math.max(w, h) / 2);
        g.addColorStop(0, `rgba(255, 255, 255, ${alpha})`);
        g.addColorStop(0.45, `rgba(186, 230, 253, ${alpha * 0.55})`);
        g.addColorStop(1, 'rgba(186, 230, 253, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(cx - w / 2, cy - h / 2, w, h);
      };
      drawRay(124, 9, 0.95);
      drawRay(10, 96, 0.8);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(Math.PI / 4);
      ctx.translate(-cx, -cy);
      drawRay(68, 5, 0.5);
      drawRay(5, 68, 0.5);
      ctx.restore();

      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      sharedSniperGlintMat = new THREE.SpriteMaterial({
        map: tex,
        color: 0xffffff,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      });
    } else {
      sharedSniperGlintMat = new THREE.SpriteMaterial({
        color: 0xe0f2fe,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      });
    }
  }
  const sprite = new THREE.Sprite(sharedSniperGlintMat.clone());
  sprite.position.set(0, 0.085, -0.34);
  sprite.scale.set(0.9, 0.9, 1);
  sprite.renderOrder = 8;
  sprite.visible = false;
  return sprite;
}

const extrudedWeaponMat = new THREE.MeshLambertMaterial({
  vertexColors: true,
  flatShading: true,
});

const MELEE_IDS = new Set(['knife', 'katana', 'axe', 'sledgehammer', 'golden_sword', 'scythe', 'spear', 'machete', 'baseball_bat', 'crowbar', 'spring_staff', 'throwing_knives']);
const glueRingGeo = new THREE.RingGeometry(0.31, 0.48, 18);
const glueRingMat = new THREE.MeshBasicMaterial({ color: 0xb6ff36, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false });
const umbrellaCanopyGeo = new THREE.ConeGeometry(0.64, 0.27, 8, 1, true).toNonIndexed();
const umbrellaPanelColors = [new THREE.Color(0x2563eb), new THREE.Color(0x60a5fa)];
const umbrellaColors = [];
for (let i = 0; i < umbrellaCanopyGeo.attributes.position.count; i++) {
  const c = umbrellaPanelColors[Math.floor(i / 3) % 2];
  umbrellaColors.push(c.r, c.g, c.b);
}
umbrellaCanopyGeo.setAttribute('color', new THREE.Float32BufferAttribute(umbrellaColors, 3));
const umbrellaCanopyMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, flatShading: true });

function buildWeaponMesh(weaponId) {
  const group = new THREE.Group();
  const geo = createExtrudedWeaponGeometry(weaponId);
  const mesh = new THREE.Mesh(geo, extrudedWeaponMat);

  // Armas brancas ficam em pé (cabo embaixo, lâmina para cima), como no Minecraft!
  if (MELEE_IDS.has(weaponId) || weaponId === 'spring_umbrella') {
    mesh.rotation.x = Math.PI / 2 - 0.18;
    mesh.position.set(0, 0.22, -0.06);
  }

  group.add(mesh);
  if (weaponId === 'throwing_knives') {
    mesh.rotation.x = 1.08;
    mesh.position.set(0, 0.19, -0.16);
    group.userData.knife = mesh;
  }
  if (weaponId === 'crossbow') {
    // Arco horizontal 3D da besta (atira reto na horizontal)
    const bowMat = new THREE.MeshLambertMaterial({ color: 0x1e293b });
    const tipMat = new THREE.MeshLambertMaterial({ color: 0x475569 });
    const strMat = new THREE.MeshBasicMaterial({ color: 0xcbd5e1 });
    const mount = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.052, 0.06), bowMat);
    mount.position.set(0, 0.012, -0.21);
    const limbL = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.032, 0.042), bowMat);
    limbL.position.set(-0.125, 0.012, -0.185);
    limbL.rotation.y = 0.28;
    const limbR = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.032, 0.042), bowMat);
    limbR.position.set(0.125, 0.012, -0.185);
    limbR.rotation.y = -0.28;
    const tipL = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.038, 0.044), tipMat);
    tipL.position.set(-0.235, 0.012, -0.15);
    const tipR = tipL.clone();
    tipR.position.x = 0.235;
    const strL = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.008, 0.008), strMat);
    strL.position.set(-0.115, 0.012, -0.09);
    strL.rotation.y = -0.45;
    const strR = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.008, 0.008), strMat);
    strR.position.set(0.115, 0.012, -0.09);
    strR.rotation.y = 0.45;
    group.add(mount, limbL, limbR, tipL, tipR, strL, strR);
  }
  if (weaponId === 'spring_umbrella') {
    const canopy = new THREE.Mesh(umbrellaCanopyGeo, umbrellaCanopyMat);
    canopy.position.set(0, 0.65, -0.11);
    canopy.scale.set(0.08, 1, 0.08);
    canopy.visible = false;
    group.userData.canopy = canopy;
    group.add(canopy);
  }

  const flashGeo = new THREE.OctahedronGeometry(0.065, 0);
  const flashMat = new THREE.MeshBasicMaterial({ color: 0xffdd55 });
  const muzzleFlash = new THREE.Mesh(flashGeo, flashMat);
  muzzleFlash.visible = false;
  if (weaponId === 'bazooka' || weaponId === 'rpg' || weaponId === 'wind_launcher') {
    muzzleFlash.position.set(0, 0.04, -0.54);
    muzzleFlash.scale.set(1.9, 1.9, 2.2);
  } else if (weaponId === 'sniper' || weaponId === 'rifle') {
    muzzleFlash.position.set(0, 0.03, -0.52);
    muzzleFlash.scale.set(1.2, 1.2, 1.5);
  } else {
    muzzleFlash.position.set(0, 0.03, -0.42);
    muzzleFlash.scale.set(1.0, 1.0, 1.3);
  }
  group.add(muzzleFlash);
  group.userData.muzzleFlash = muzzleFlash;

  if (weaponId === 'sniper') {
    const glint = createSniperGlintSprite();
    group.add(glint);
    group.userData.sniperGlint = glint;
  }

  return group;
}

function disposeVisualTree(root) {
  if (!root) return;
  root.removeFromParent();
  const geometries = new Set();
  const materials = new Set();
  root.traverse((obj) => {
    const mat = obj.material;
    if (mat === extrudedWeaponMat || mat === umbrellaCanopyMat || mat === glueRingMat || mat === sharedSpotMarkerMat) return;
    if (obj.geometry && !obj.isSprite) geometries.add(obj.geometry);
    if (mat) materials.add(mat);
  });
  geometries.forEach((g) => g.dispose());
  materials.forEach((m) => { m.map?.dispose(); m.dispose(); });
}

// Altura do centro do corpo caído sobre o chão, e a folga que getGroundBelow soma ao chão.
const RAGDOLL_REST_HEIGHT = 0.18;
const GROUND_PROBE_LIFT = 0.05;

export class Player {
  constructor({
    id,
    name,
    isLocal = false,
    skinId = MATCH.DEFAULT_SKIN,
    appearance = null,
    weaponId = MATCH.DEFAULT_WEAPON,
    spawnIndex = 0,
  }) {
    this.id = id;
    this.name = name;
    this.isLocal = isLocal;
    this.skinId = SKINS[skinId] ? skinId : MATCH.DEFAULT_SKIN;
    this.appearance = this._normalizeAppearance(appearance, this.skinId);
    this.weaponId = weaponId;
    this.spawnIndex = spawnIndex;

    // Estado físico
    this.x = 0;
    this.y = 0;
    this.z = 0;
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.yaw = 0;
    this.pitch = 0;
    this.grounded = true;
    this.umbrellaOpen = false;
    this.crouching = false;
    this.currentEyeHeight = PLAYER.EYE_HEIGHT;

    // Estado de combate
    this.health = PLAYER.MAX_HEALTH;
    this.limitedWeaponShots = new Map();
    this.gluedUntil = 0;
    this.guard = null;
    this.oddSkillReady = new Map();
    this.oddStatus = {};
    this.gravityPull = null;
    this.guardUntil = 0;
    this.weaponMark = null;
    this.teamId = null;
    this.abilityReadyAt = new Map();
    this.glueRing = null;
    this.warpId = null;
    this.lastUtilityThrowAt = new Map();
    this.weaponSwitchReadyAt = 0;
    this.healthRegenTimer = 0;
    this.alive = true;
    this.respawnTimer = 0;
    this.spawnProtectionTimer = 0;
    this.hasMovedSinceSpawn = false;
    this.kills = 0;
    this.deaths = 0;
    this.damageDealt = 0;
    this.killStreak = 0;

    // Animação e feedback visual
    this.recoilOffset = 0;
    this.recoilPitch = 0;
    this.muzzleFlashTimer = 0;
    this.meleeSwingTimer = 0;
    this.meleeSwingDuration = 0.28;
    this.meleeSwingType = 'slash';
    this.meleeIsSkill = false;
    this.hitFlashTimer = 0;
    this.walkPhase = 0;
    this._prevX = 0;
    this._prevY = 0;
    this._prevZ = 0;
    this._squashY = 1.0;
    this._squashVel = 0;

    // Representação 3D
    this.meshGroup = null;
    this.hitMesh = null;
    this.headHitMesh = null;
    this.armHitMeshes = [];
    this.flashMaterials = [];
    this.remoteWeaponPivot = null;
    this.remoteWeaponMesh = null;
    this.leftLegPivot = null;
    this.rightLegPivot = null;
    this.leftArmPivot = null;
    this.headGroup = null;
    this.ragdoll = null;
    this.viewmodel = null;
    this.viewmodelWeapon = null;

    if (!this.isLocal) {
      this._createBodyMesh();
    }
  }

  _normalizeAppearance(app, skinId) {
    const fallbackOutfit = skinId === 'casual' ? 'comum_casual' : DEFAULT_APPEARANCE.outfit;
    const fallbackHead = skinId === 'casual' ? 'cap' : DEFAULT_APPEARANCE.headgear;
    return normalizeAppearance(app, { ...DEFAULT_APPEARANCE, outfit: fallbackOutfit, headgear: fallbackHead });
  }

  // A mão em primeira pessoa usa o tom também com a fantasia de frango.
  _handColor() {
    const { outfit, skinTone, colors } = this.appearance;
    const tone = COSMETICS.skinTones[skinTone].color;
    return COSMETICS.outfits[outfit].isChicken ? tone : pieceColor(colors, 'skin', tone);
  }

  _createBodyMesh() {
    const app = this.appearance || DEFAULT_APPEARANCE;
    const colors = app.colors;
    const outfit = paintOutfit(COSMETICS.outfits[app.outfit] || COSMETICS.outfits.comum_urbano, colors);
    this.meshGroup = new THREE.Group();
    this.flashMaterials = [];

    const skinHex = skinInUseHex(app);
    const skinMat = flatMat(skinHex);
    const hairMat = flatMat(pieceColor(colors, 'hair', outfit.hairColor ?? 0x2b2118));
    const torsoMat = flatMat(outfit.torsoColor);
    const shirtMat = flatMat(outfit.shirtColor);
    const sleeveMat = flatMat(outfit.sleeveColor);
    const eyeMat = flatMat(0x111827);

    // Guarda materiais que piscam ao receber dano
    this.flashMaterials.push(
      { mat: torsoMat, base: outfit.torsoColor },
      { mat: sleeveMat, base: outfit.sleeveColor }
    );
    // Na polo a faixa do peito é o próprio tecido; sem piscar, sobraria um retângulo branco.
    if (outfit.trimColor) this.flashMaterials.push({ mat: shirtMat, base: outfit.shirtColor });

    // Hitboxes separadas em cabeça, corpo e braços (para regra da Sniper: 1.7x cabeça, 2 tiros corpo, 20% braços)
    const hitboxMat = new THREE.MeshBasicMaterial({ visible: false });
    const bodyHitGeo = new THREE.CylinderGeometry(0.24, 0.24, 1.4, 10);
    const bodyHitbox = new THREE.Mesh(bodyHitGeo, hitboxMat);
    bodyHitbox.position.y = 0.7;
    bodyHitbox.userData.playerId = this.id;
    bodyHitbox.userData.isHead = false;
    bodyHitbox.userData.hitZone = 'body';
    this.hitMesh = bodyHitbox;

    const headHitGeo = new THREE.BoxGeometry(0.38, 0.4, 0.38);
    const headHitbox = new THREE.Mesh(headHitGeo, hitboxMat);
    headHitbox.position.y = 1.6;
    headHitbox.userData.playerId = this.id;
    headHitbox.userData.isHead = true;
    headHitbox.userData.hitZone = 'head';
    this.headHitMesh = headHitbox;

    const armHitGeo = new THREE.BoxGeometry(0.18, 0.56, 0.24);
    const leftArmHit = new THREE.Mesh(armHitGeo, hitboxMat);
    leftArmHit.position.set(-0.33, 1.08, 0);
    leftArmHit.userData.playerId = this.id;
    leftArmHit.userData.isHead = false;
    leftArmHit.userData.hitZone = 'arm';

    const rightArmHit = new THREE.Mesh(armHitGeo, hitboxMat);
    rightArmHit.position.set(0.33, 1.08, -0.08);
    rightArmHit.userData.playerId = this.id;
    rightArmHit.userData.isHead = false;
    rightArmHit.userData.hitZone = 'arm';

    this.armHitMeshes = [leftArmHit, rightArmHit];
    this.meshGroup.add(bodyHitbox, headHitbox, leftArmHit, rightArmHit);

    // ---- Pernas com pivô no quadril (y = 0.78) ----
    const legs = createLegPivots({ pantsId: app.pants, outfit, colors, skinMaterial: skinMat, createMaterial: flatMat });
    this.flashMaterials.push(...legs.flashMaterials);
    this.leftLegPivot = legs.left;
    this.rightLegPivot = legs.right;
    this.meshGroup.add(this.leftLegPivot, this.rightLegPivot);

    // ---- Tronco (jaqueta ou moletom) ----
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.62, 0.26), torsoMat);
    torso.position.y = 1.09;
    torso.castShadow = true;
    torso.receiveShadow = true;
    this.meshGroup.add(torso);

    // Faixa frontal de camiseta / detalhe do peito
    const chestDetail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.52, 0.03), shirtMat);
    chestDetail.position.set(0, 1.1, -0.13);
    // A camisa lisa é uma peça só: sem painel no peito.
    if (outfit.plainTee) addRoundCollar(this.meshGroup, torsoMat);
    else this.meshGroup.add(chestDetail);

    // Detalhes específicos da roupa escolhida
    if (outfit.tieColor) {
      const tie = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.36, 0.03), flatMat(outfit.tieColor));
      tie.position.set(0, 1.13, -0.162);
      this.meshGroup.add(tie);
    }
    if (outfit.badgeColor) {
      const badge = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.03), flatMat(outfit.badgeColor));
      badge.position.set(-0.13, 1.24, -0.14);
      this.meshGroup.add(badge);
    }
    if (outfit.beltColor) {
      const belt = new THREE.Mesh(new THREE.BoxGeometry(0.49, 0.075, 0.305), flatMat(outfit.beltColor));
      belt.position.set(0, 0.835, 0);
      this.meshGroup.add(belt);
    }
    if (outfit.camoAccent) {
      const camoMat = flatMat(outfit.camoAccent);
      const patch1 = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.14, 0.28), camoMat);
      patch1.position.set(-0.14, 1.2, 0);
      const patch2 = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.28), camoMat);
      patch2.position.set(0.13, 0.96, 0);
      this.meshGroup.add(patch1, patch2);
    }
    if (outfit.furCollar) {
      const collar = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.1, 0.32), flatMat(outfit.furCollar));
      collar.position.set(0, 1.455, 0.005);
      this.meshGroup.add(collar);
    }
    if (outfit.isChicken) {
      // Asinhas nas laterais e rabinho de penas
      const wingMat = flatMat(0xfde047);
      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.14), wingMat);
      tail.position.set(0, 0.9, 0.18);
      this.meshGroup.add(tail);
    }
    if (outfit.isJason) {
      const jacketMat = flatMat(outfit.torsoColor);
      const wearMat = flatMat(0x3f4a3c);
      const slashMat = flatMat(0x0f172a);
      // Costas e laterais largas + abas frontais abertas deixando a camisa marrom visível
      const jacketBack = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.53, 0.16), jacketMat);
      jacketBack.position.set(0, 1.145, 0.072);
      const jacketFrontL = new THREE.Mesh(new THREE.BoxGeometry(0.175, 0.53, 0.142), jacketMat);
      jacketFrontL.position.set(-0.1725, 1.145, -0.079);
      const jacketFrontR = new THREE.Mesh(new THREE.BoxGeometry(0.175, 0.53, 0.142), jacketMat);
      jacketFrontR.position.set(0.1725, 1.145, -0.079);
      // Ombros retos sem fechar a gola frontal
      const shoulderL = new THREE.Mesh(new THREE.BoxGeometry(0.185, 0.075, 0.314), jacketMat);
      shoulderL.position.set(-0.1925, 1.38, 0);
      const shoulderR = new THREE.Mesh(new THREE.BoxGeometry(0.185, 0.075, 0.314), jacketMat);
      shoulderR.position.set(0.1925, 1.38, 0);
      const shoulderBack = new THREE.Mesh(new THREE.BoxGeometry(0.184, 0.075, 0.132), jacketMat);
      shoulderBack.position.set(0, 1.382, 0.095);
      // Marcas de luta, cortes diagonais e desgaste no casaco e camisa
      const slash1 = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.022, 0.022), slashMat);
      slash1.position.set(0.165, 1.24, -0.155);
      slash1.rotation.z = -0.35;
      const slash2 = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.02, 0.022), slashMat);
      slash2.position.set(0.17, 1.17, -0.155);
      slash2.rotation.z = -0.32;
      const slash3 = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.022, 0.022), slashMat);
      slash3.position.set(-0.17, 1.03, -0.155);
      slash3.rotation.z = 0.28;
      const shirtSlash = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.02, 0.02), slashMat);
      shirtSlash.position.set(-0.01, 1.15, -0.149);
      shirtSlash.rotation.z = -0.4;
      const wearPatchL = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.12, 0.02), wearMat);
      wearPatchL.position.set(-0.175, 1.26, -0.152);
      const wearPatchBack = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.03, 0.022), slashMat);
      wearPatchBack.position.set(-0.06, 1.21, 0.156);
      wearPatchBack.rotation.z = 0.38;
      this.meshGroup.add(
        jacketBack, jacketFrontL, jacketFrontR,
        shoulderL, shoulderR, shoulderBack,
        slash1, slash2, slash3, shirtSlash, wearPatchL, wearPatchBack
      );
    }
    if (outfit.hazmatHood) {
      const hoodCollar = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.1, 0.3), flatMat(0xeab308));
      hoodCollar.position.set(0, 1.455, 0.028);
      const zipStrip = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.45, 0.025), flatMat(0x1e293b));
      zipStrip.position.set(0, 1.12, -0.162);
      this.meshGroup.add(hoodCollar, zipStrip);
    }
    if (outfit.isT800) {
      const chromeMat = flatMat(0x94a3b8);
      const darkMetal = flatMat(0x334155);
      const leatherLapel = flatMat(0x27272a);
      const lapelL = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.24, 0.024), leatherLapel);
      lapelL.position.set(-0.11, 1.24, -0.146);
      lapelL.rotation.z = 0.22;
      const lapelR = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.24, 0.024), leatherLapel);
      lapelR.position.set(0.11, 1.24, -0.146);
      lapelR.rotation.z = -0.22;
      const zipLine = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.44, 0.018), chromeMat);
      zipLine.position.set(0.03, 1.09, -0.161);
      zipLine.rotation.z = -0.08;
      // Dano de batalha expondo endoesqueleto metálico no peito
      const endoCore = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.035, 12), chromeMat);
      endoCore.rotation.x = Math.PI / 2;
      endoCore.position.set(0.11, 1.13, -0.145);
      const endoRib = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.024, 0.02), darkMetal);
      endoRib.position.set(0.11, 1.05, -0.145);
      this.meshGroup.add(lapelL, lapelR, zipLine, endoCore, endoRib);
    }

    // ---- Coletes / Casacos Extras ----
    const vestId = app.vest || 'none';
    if (PLATE_VESTS.has(vestId)) {
      const vestColor =
        vestId === 'police_vest' ? 0x1e3a8a :
        vestId === 'army_vest' ? 0x365314 :
        vestId === 'gold_vest' ? 0xeab308 : 0x18181b;
      const vestMat = flatMat(pieceColor(colors, 'vest', vestColor));
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.43, 0.31), vestMat);
      plate.position.set(0, 1.115, 0);
      const strapL = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.16, 0.28), vestMat);
      strapL.position.set(-0.15, 1.36, 0);
      const strapR = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.16, 0.28), vestMat);
      strapR.position.set(0.15, 1.36, 0);
      this.meshGroup.add(plate, strapL, strapR);

      if (vestId === 'police_vest') {
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.51, 0.06, 0.32), flatMat(0x38bdf8));
        stripe.position.set(0, 1.24, 0);
        this.meshGroup.add(stripe);
      } else if (vestId === 'army_vest') {
        const pouchMat = flatMat(0x273b10);
        for (const px of [-0.14, 0, 0.14]) {
          const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, 0.06), pouchMat);
          pouch.position.set(px, 0.98, -0.17);
          this.meshGroup.add(pouch);
        }
      }
    } else if (vestId === 'trench_coat') {
      const coatMat = flatMat(pieceColor(colors, 'vest', 0x292524));
      const lapelMat = flatMat(0x3f3834);
      const buckleMat = flatMat(0xa16207);
      // Painel traseiro longo (cobre costas até os joelhos)
      const coatBack = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.92, 0.06), coatMat);
      coatBack.position.set(0, 0.92, 0.165);
      // Laterais longas envolvendo o corpo
      const coatSideL = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.88, 0.28), coatMat);
      coatSideL.position.set(-0.248, 0.91, 0.015);
      const coatSideR = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.88, 0.28), coatMat);
      coatSideR.position.set(0.248, 0.91, 0.015);
      // Abas frontais abertas (deixam a camisa visível no meio)
      const coatFrontL = new THREE.Mesh(new THREE.BoxGeometry(0.155, 0.88, 0.05), coatMat);
      coatFrontL.position.set(-0.155, 0.90, -0.155);
      const coatFrontR = new THREE.Mesh(new THREE.BoxGeometry(0.155, 0.88, 0.05), coatMat);
      coatFrontR.position.set(0.155, 0.90, -0.155);
      // Lapelas em V no peito + gola baixa apenas atrás da nuca (sem "almofada")
      const lapelL = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.24, 0.03), lapelMat);
      lapelL.position.set(-0.125, 1.26, -0.185);
      lapelL.rotation.z = 0.16;
      const lapelR = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.24, 0.03), lapelMat);
      lapelR.position.set(0.125, 1.26, -0.185);
      lapelR.rotation.z = -0.16;
      const collarBack = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.075, 0.045), lapelMat);
      collarBack.position.set(0, 1.415, 0.165);
      // Cinto do sobretudo na cintura
      const coatBelt = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.055, 0.34), lapelMat);
      coatBelt.position.set(0, 0.94, 0.01);
      const coatBuckle = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.07, 0.03), buckleMat);
      coatBuckle.position.set(0, 0.94, -0.175);
      this.meshGroup.add(coatBack, coatSideL, coatSideR, coatFrontL, coatFrontR, lapelL, lapelR, collarBack, coatBelt, coatBuckle);
    } else if (vestId === 'backpack') {
      addBackpack(this.meshGroup, flatMat, pieceColor(colors, 'vest'));
    }

    // ---- Braço esquerdo (balança ao andar) ----
    const sleeveW = outfit.isJason ? 0.17 : 0.14;
    this.leftArmPivot = new THREE.Group();
    this.leftArmPivot.position.set(outfit.isJason ? -0.355 : -0.31, 1.33, 0);

    const leftSleeve = createArm([sleeveW, 0.46, outfit.isJason ? 0.185 : 0.16], sleeveMat, skinMat,
      { short: outfit.plainTee });
    leftSleeve.position.y = -0.22;

    const leftHand = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.11), skinMat);
    leftHand.position.y = -0.5;
    this.leftArmPivot.add(leftSleeve, leftHand);
    this.meshGroup.add(this.leftArmPivot);

    // ---- Braço direito + Arma em 3ª pessoa (acompanha pitch) ----
    this.remoteWeaponPivot = new THREE.Group();
    this.remoteWeaponPivot.position.set(outfit.isJason ? 0.355 : 0.3, 1.33, 0);

    const rightSleeve = createArm([sleeveW, 0.44, outfit.isJason ? 0.175 : 0.15], sleeveMat, skinMat,
      { short: outfit.plainTee });
    rightSleeve.rotation.x = Math.PI / 2 - 0.15;
    rightSleeve.position.set(0, -0.04, -0.2);

    const rightHand = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 0.11), skinMat);
    rightHand.position.set(0, -0.06, -0.44);

    this.remoteWeaponPivot.add(rightSleeve, rightHand);
    this.meshGroup.add(this.remoteWeaponPivot);
    if (outfit.trimColor) {
      const parts = { body: this.meshGroup, leftArm: this.leftArmPivot, rightArm: this.remoteWeaponPivot };
      // A placa do colete fica rente ao peito, e os botões sairiam por cima dela.
      addPoloDetails(parts, outfit.trimColor, flatMat,
        { buttons: !PLATE_VESTS.has(vestId), stripe: !outfit.plainPolo });
    }
    this._attachRemoteWeapon(this.weaponId);

    // ---- Cabeça low-poly + rosto simples + cabelo/boné ----
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 1.57, 0);

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.32, 0.3), skinMat);
    head.castShadow = true;
    headGroup.add(head);

    // Olhos simples estilo PS2
    const leftEye = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.035, 0.02), eyeMat);
    leftEye.position.set(-0.065, 0.02, -0.152);
    const rightEye = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.035, 0.02), eyeMat);
    rightEye.position.set(0.065, 0.02, -0.152);
    headGroup.add(leftEye, rightEye);

    // ---- Acessórios de Cabeça & Máscaras ----
    const headId = app.headgear || 'none';
    const headMat = (original) => flatMat(pieceColor(colors, 'headgear', original));
    this.hairRig = addHairstyle(headGroup, {
      hairstyle: app.hairstyle,
      headId,
      vestId: app.vest,
      highCollar: Boolean(outfit.furCollar || outfit.hazmatHood),
      hairMaterial: hairMat,
      createMaterial: flatMat,
    });

    if (headId === 'cap') {
      const capMat = headMat(0x1c1917);
      const capCrown = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.12, 0.33), capMat);
      capCrown.position.set(0, 0.17, 0);
      const capBrim = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.035, 0.18), capMat);
      capBrim.position.set(0, 0.12, -0.2);
      headGroup.add(capCrown, capBrim);
    } else if (headId === 'police_hat') {
      const hatMat = headMat(0x172554);
      const brimMat = flatMat(0x09090b);
      const crown = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.13, 0.35), hatMat);
      crown.position.set(0, 0.19, 0);
      const brim = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.035, 0.18), brimMat);
      brim.position.set(0, 0.13, -0.2);
      const badge = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.03), flatMat(0xfacc15));
      badge.position.set(0, 0.19, -0.18);
      headGroup.add(crown, brim, badge);
    } else if (headId === 'army_helmet') {
      const helmMat = headMat(0x3f5327);
      const dome = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.19, 0.36), helmMat);
      dome.position.set(0, 0.13, 0.01);
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.04, 0.33), flatMat(0x273517));
      strap.position.set(0, 0.05, 0);
      headGroup.add(dome, strap);
    } else if (headId === 'ski_mask' || headId === 'skull_mask') {
      const maskMat = headMat(0x111827);
      const hood = new THREE.Mesh(new THREE.BoxGeometry(0.336, 0.344, 0.336), maskMat);
      headGroup.add(hood);
      // Abertura dos olhos
      const eyeSlot = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.075, 0.02), skinMat);
      eyeSlot.position.set(0, 0.03, -0.166);
      headGroup.add(eyeSlot);
      if (headId === 'skull_mask') {
        const whiteMat = flatMat(0xf8fafc);
        const nose = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.025), whiteMat);
        nose.position.set(0, -0.04, -0.174);
        const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.07, 0.025), whiteMat);
        jaw.position.set(0, -0.11, -0.174);
        headGroup.add(nose, jaw);
      }
    } else if (headId === 'gas_mask') {
      const gmMat = headMat(0x1f2937);
      const shell = new THREE.Mesh(new THREE.BoxGeometry(0.336, 0.334, 0.336), gmMat);
      const visor = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.1, 0.04), flatMat(0x0ea5e9, false));
      visor.position.set(0, 0.04, -0.168);
      const snout = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.11, 0.12), flatMat(0x374151));
      snout.position.set(0, -0.08, -0.19);
      const filterL = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.08, 8), flatMat(0x4b5563));
      filterL.rotation.z = Math.PI / 2;
      filterL.position.set(-0.11, -0.09, -0.18);
      const filterR = filterL.clone();
      filterR.position.x = 0.11;
      headGroup.add(shell, visor, snout, filterL, filterR);
    } else if (headId === 'chicken_head') {
      const featherMat = headMat(0xfacc15);
      const crestMat = flatMat(0xdc2626);
      const beakMat = flatMat(0xf97316);
      const hood = new THREE.Mesh(new THREE.BoxGeometry(0.334, 0.344, 0.334), featherMat);
      const crest = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 0.24), crestMat);
      crest.position.set(0, 0.22, -0.02);
      const beak = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.16), beakMat);
      beak.position.set(0, -0.02, -0.235);
      const wattle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.06), crestMat);
      wattle.position.set(0, -0.09, -0.18);
      const cEyeL = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.045, 0.02), eyeMat);
      cEyeL.position.set(-0.08, 0.05, -0.172);
      const cEyeR = cEyeL.clone();
      cEyeR.position.x = 0.08;
      headGroup.add(hood, crest, beak, wattle, cEyeL, cEyeR);
    } else if (headId === 'top_hat') {
      const hatMat = headMat(0x09090b);
      const brim = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.04, 0.42), hatMat);
      brim.position.set(0, 0.16, 0);
      const cyl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.26, 0.28), hatMat);
      cyl.position.set(0, 0.3, 0);
      const ribbon = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.05, 0.29), flatMat(0xdc2626));
      ribbon.position.set(0, 0.2, 0);
      headGroup.add(brim, cyl, ribbon);
    } else if (headId === 'jason_mask') {
      const maskWhite = headMat(0xe7e5e4);
      const redMark = flatMat(0xdc2626);
      const darkHole = flatMat(0x09090b, false);
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.31, 0.33, 0.04), maskWhite);
      plate.position.set(0, 0, -0.168);
      const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.055, 0.025), darkHole);
      eyeL.position.set(-0.065, 0.03, -0.182);
      const eyeR = eyeL.clone();
      eyeR.position.x = 0.065;
      const topRed = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 0.025), redMark);
      topRed.position.set(0, 0.11, -0.182);
      const cheekRedL = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.03, 0.025), redMark);
      cheekRedL.position.set(-0.08, -0.05, -0.182);
      const cheekRedR = cheekRedL.clone();
      cheekRedR.position.x = 0.08;
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.338, 0.04, 0.352), darkHole);
      strap.position.set(0, 0.03, 0);
      headGroup.add(plate, eyeL, eyeR, topRed, cheekRedL, cheekRedR, strap);
    } else if (headId === 'heisenberg_hat') {
      const hatMat = headMat(0x111827);
      const brim = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.035, 0.42), hatMat);
      brim.position.set(0, 0.15, 0);
      const crown = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.13, 0.29), hatMat);
      crown.position.set(0, 0.22, 0);
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.03, 0.3), flatMat(0x292524));
      band.position.set(0, 0.175, 0);
      headGroup.add(brim, crown, band);
    } else if (headId === 't800_head') {
      const chromeMat = headMat(0x94a3b8);
      const darkSocket = flatMat(0x0f172a, false);
      const redGlowMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
      const chromeHalf = new THREE.Mesh(new THREE.BoxGeometry(0.165, 0.342, 0.326), chromeMat);
      chromeHalf.position.set(0.088, 0.004, -0.004);
      const eyeSocket = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.03, 12), darkSocket);
      eyeSocket.rotation.x = Math.PI / 2;
      eyeSocket.position.set(0.075, 0.025, -0.162);
      const redEye = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 8), redGlowMat);
      redEye.position.set(0.075, 0.025, -0.172);
      const metalTeeth = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.04, 0.025), chromeMat);
      metalTeeth.position.set(0.065, -0.095, -0.174);
      const cheekPiston = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.11, 8), chromeMat);
      cheekPiston.position.set(0.145, -0.05, -0.145);
      headGroup.add(chromeHalf, eyeSocket, redEye, metalTeeth, cheekPiston);
    } else if (headId === 'headphones') {
      addHeadphones(headGroup, flatMat, pieceColor(colors, 'headgear'));
    } else if (headId === 'bandana') {
      addBandana(headGroup, flatMat, pieceColor(colors, 'headgear'));
    } else if (headId === 'bear_beanie') {
      addBearBeanie(headGroup, flatMat, pieceColor(colors, 'headgear'));
    }

    // ---- Acessórios de Rosto: Barbas, Bigode, Tapa-Olho e Óculos Escuros ----
    const faceId = app.face || 'none';
    const fullFaceCovered = headId === 'gas_mask' || headId === 'chicken_head';
    if (!fullFaceCovered && faceId !== 'none') {
      const hasSunglasses = faceId === 'sunglasses' || faceId === 'beard_sunglasses' || faceId === 'goatee_glasses';
      const hasAviator = faceId === 'aviator';
      const hasEyepatch = faceId === 'eyepatch' || faceId === 'beard_eyepatch';
      const hasShortBeard = faceId === 'beard_short';
      const hasFullBeard = faceId === 'beard_full' || faceId === 'beard_sunglasses' || faceId === 'beard_eyepatch';
      const hasMustache = faceId === 'mustache';
      const hasGoatee = faceId === 'goatee_glasses';

      if (hasSunglasses || hasAviator) {
        const frameMat = flatMat(pieceColor(colors, 'face', hasAviator ? 0xeab308 : 0x09090b));
        const lensMat = flatMat(0x0f172a, false);
        const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.025, 0.02), frameMat);
        bridge.position.set(0, 0.046, -0.16);
        const lensL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.06, 0.024), lensMat);
        lensL.position.set(-0.07, 0.018, -0.17);
        const lensR = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.06, 0.024), lensMat);
        lensR.position.set(0.07, 0.018, -0.17);
        const armL = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, 0.16), frameMat);
        armL.position.set(-0.155, 0.035, -0.09);
        const armR = armL.clone();
        armR.position.x = 0.155;
        headGroup.add(bridge, lensL, lensR, armL, armR);
      }

      if (hasEyepatch) {
        // No combo, a cor é da barba; sozinho, o tapa-olho é a peça principal.
        const patchMat = flatMat(faceId === 'eyepatch' ? pieceColor(colors, 'face', 0x09090b) : 0x09090b);
        const patch = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.075, 0.03), patchMat);
        patch.position.set(-0.07, 0.025, -0.168);
        const strap = new THREE.Mesh(new THREE.BoxGeometry(0.328, 0.024, 0.328), patchMat);
        strap.position.set(0, 0.06, 0);
        strap.rotation.z = -0.1;
        headGroup.add(patch, strap);
      }

      // A máscara do Jason cobre a armação; só sobrariam pontas das hastes nas laterais.
      if (faceId === 'round_glasses' && headId !== 'jason_mask') addRoundGlasses(headGroup, flatMat, pieceColor(colors, 'face'));

      if (isStubble(faceId)) {
        addStubble(headGroup, faceId, skinHex, pieceColor(colors, 'face', null));
      }

      // A gola de pelo do casaco de inverno cobre o queixo.
      const chinCovered = MASKS_OVER_CHIN.has(headId) || Boolean(outfit.furCollar);
      if (faceId === 'cleft_chin' && !chinCovered) addCleftChin(headGroup, flatMat, skinHex);

      const beardMat = flatMat(pieceColor(colors, 'face', 0x2b1d12));
      if (hasMustache) {
        const stache = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.04, 0.035), beardMat);
        stache.position.set(0, -0.055, -0.162);
        headGroup.add(stache);
      }
      if (hasShortBeard) {
        const chin = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.09, 0.06), beardMat);
        chin.position.set(0, -0.11, -0.145);
        const stache = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.035, 0.035), beardMat);
        stache.position.set(0, -0.05, -0.16);
        headGroup.add(chin, stache);
      }
      if (hasFullBeard) {
        const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.14, 0.12), beardMat);
        jaw.position.set(0, -0.12, -0.12);
        const lowerBeard = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.12, 0.08), beardMat);
        lowerBeard.position.set(0, -0.19, -0.125);
        const stache = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.04, 0.04), beardMat);
        stache.position.set(0, -0.05, -0.165);
        headGroup.add(jaw, lowerBeard, stache);
      }
      if (hasGoatee) {
        const stache = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.032, 0.036), beardMat);
        stache.position.set(0, -0.05, -0.16);
        const chinGoatee = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.095, 0.045), beardMat);
        chinGoatee.position.set(0, -0.125, -0.152);
        const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.07, 0.024), beardMat);
        sideL.position.set(-0.055, -0.088, -0.15);
        const sideR = sideL.clone();
        sideR.position.x = 0.055;
        headGroup.add(stache, chinGoatee, sideL, sideR);
      }
    }

    this.headGroup = headGroup;
    this.meshGroup.add(headGroup);

    // Círculo / domo de proteção transparente (visível durante invulnerabilidade de spawn)
    const shieldGroup = new THREE.Group();
    const domeMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const dome = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 1.9, 14, 1, true), domeMat);
    dome.position.y = 0.95;

    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.6,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.68, 18), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.04;

    shieldGroup.add(dome, ring);
    shieldGroup.visible = false;
    this.shieldMesh = shieldGroup;
    this.meshGroup.add(shieldGroup);

    // Nome do jogador flutuando acima da cabeça (billboard)
    this.nameTag = createNameTagSprite(this.name);
    if (this.nameTag) {
      this.meshGroup.add(this.nameTag);
    }

    // Símbolo de identificação visual quando o jogador está em linha de visão
    this.spotMarker = createSpotMarkerSprite();
    if (this.spotMarker) {
      this.meshGroup.add(this.spotMarker);
    }
  }

  _attachRemoteWeapon(weaponId) {
    if (!this.remoteWeaponPivot) return;
    if (this.remoteWeaponMesh) {
      disposeVisualTree(this.remoteWeaponMesh);
    }
    const mesh = buildWeaponMesh(weaponId);
    mesh.position.set(0, -0.02, -0.52);
    mesh.scale.setScalar(0.95);
    this.remoteWeaponMesh = mesh;
    this.remoteWeaponPivot.add(mesh);
  }

  createViewmodel() {
    const group = new THREE.Group();
    group.position.set(0.26, -0.23, -0.46);
    // Reto em -Z para que a mira de todas as armas fique perfeitamente alinhada
    group.rotation.set(0, 0, 0);
    this.viewmodel = group;
    this.setWeaponModel(this.weaponId);
    return group;
  }

  setWeaponModel(weaponId) {
    if (weaponId !== 'spring_umbrella') this.umbrellaOpen = false;
    this.weaponId = weaponId;
    this.knifeThrowStarted = null;
    this.knifeThrowRelease = null;

    if (this.viewmodel) {
      if (this.viewmodelWeapon) {
        disposeVisualTree(this.viewmodelWeapon);
      }
      this.viewmodelWeapon = buildWeaponMesh(weaponId);
      const reloadVisual = createReloadVisual(weaponId, this._handColor());
      if (reloadVisual) {
        this.viewmodelWeapon.userData.reloadVisual = reloadVisual;
        this.viewmodelWeapon.add(reloadVisual);
      }
      if (weaponId === 'throwing_knives') {
        const grip = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.145, 0.27),
          flatMat(this._handColor()));
        grip.position.set(0, 0.01, -0.095);
        this.viewmodelWeapon.add(grip);
      }
      this.viewmodelAimHeight = aimHeightFor(this.viewmodelWeapon, weaponId);
      this.viewmodel.add(this.viewmodelWeapon);
    }

    if (this.remoteWeaponPivot) {
      this._attachRemoteWeapon(weaponId);
    }
  }

  spawnAt(spawnPoint) {
    this._chaosJumpHeld = this._chaosAirJumpUsed = false;
    this.knifeThrowStarted = this.knifeThrowRelease = null;
    this.umbrellaOpen = false;
    this.x = spawnPoint.x;
    this.y = spawnPoint.y;
    this.z = spawnPoint.z;
    this._prevX = this.x;
    this._prevZ = this.z;
    this.vx = 0;
    this.vy = 0;
    this.vz = 0;
    this.yaw = spawnPoint.yaw ?? 0;
    this.pitch = 0;
    this.grounded = true;
    this.health = PLAYER.MAX_HEALTH;
    this.limitedWeaponShots.clear();
    this.gluedUntil = 0;
    this.guard = null;
    this.oddSkillReady.clear();
    this.oddStatus = {};
    this.gravityPull = null;
    this.guardUntil = 0;
    this.weaponMark = null;
    this.setGlueVisual(false);
    this.healthRegenTimer = 0;
    this.alive = true;
    this.respawnTimer = 0;
    this.spawnProtectionTimer = PLAYER.RESPAWN_PROTECTION_TIME;
    this.hasMovedSinceSpawn = false;
    this.syncVisuals();
  }

  setAlive(alive) {
    this.alive = alive;
    if (!alive) this.umbrellaOpen = false;
    if (alive) {
      this.ragdoll = null;
      if (this.meshGroup) {
        this.meshGroup.visible = true;
        this.meshGroup.rotation.set(0, this.yaw, 0);
        this.meshGroup.scale.set(1, 1, 1);
      }
      for (const limb of [this.headGroup, this.leftArmPivot, this.remoteWeaponPivot, this.leftLegPivot, this.rightLegPivot]) {
        if (limb) limb.rotation.set(0, 0, 0);
      }
    } else if (this.meshGroup && !this.ragdoll) {
      this.meshGroup.visible = false;
    }
    if (this.viewmodel) {
      this.viewmodel.visible = alive;
    }
  }

  startRagdoll(dir = { x: 0, z: 1 }, power = 1.0, isIce = false) {
    if (!this.meshGroup) return;
    const len = Math.hypot(dir.x || 0, dir.z || 0) || 1;
    const nx = (dir.x || 0) / len;
    const nz = (dir.z || 1) / len;
    const kick = (4.6 + Math.random() * 2.8) * Math.min(2.2, Math.max(0.7, power));
    const fallBack = Math.random() > 0.35 ? 1 : -1;

    const makeLimb = (maxAng) => ({
      rx: (Math.random() - 0.5) * 0.6,
      rz: (Math.random() - 0.5) * 0.6,
      vx: (Math.random() - 0.5) * 18 * power,
      vz: (Math.random() - 0.5) * 18 * power,
      tx: (Math.random() - 0.5) * maxAng * 2,
      tz: (Math.random() - 0.5) * maxAng * 2,
    });

    this.ragdoll = {
      active: true,
      age: 0,
      x: this.x,
      y: this.y + 0.12,
      z: this.z,
      floorY: this._findRagdollFloor(),
      vx: nx * kick + (Math.random() - 0.5) * 2.6,
      vy: (3.2 + Math.random() * 2.4) * Math.min(1.9, power),
      vz: nz * kick + (Math.random() - 0.5) * 2.6,
      rx: 0,
      ry: this.yaw,
      rz: 0,
      vrx: fallBack * (6.5 + Math.random() * 5.5),
      vry: (Math.random() - 0.5) * 9.5,
      vrz: (Math.random() - 0.5) * 8.5,
      targetRx: fallBack * (Math.PI / 2 - 0.06),
      bounces: 0,
      isIce: Boolean(isIce),
      limbs: {
        head: makeLimb(0.95),
        leftArm: makeLimb(1.85),
        rightArm: makeLimb(1.85),
        leftLeg: makeLimb(1.45),
        rightLeg: makeLimb(1.45),
      },
    };

    this.meshGroup.visible = true;
    // O corpo caído não brilha, e a animação do cabelo para com ele.
    if (this.hairRig?.glint) this.hairRig.glint.visible = false;
    if (this.nameTag) this.nameTag.visible = false;
    if (this.spotMarker) this.spotMarker.visible = false;
    if (this.shieldMesh) this.shieldMesh.visible = false;
  }

  // Sem mundo ativo (prévia do menu), o corpo repousa na altura em que morreu.
  _findRagdollFloor() {
    const ground = findBodyGroundBelow(this);
    return (ground ? ground.y - GROUND_PROBE_LIFT : this.y) + RAGDOLL_REST_HEIGHT;
  }

  _stepRagdoll(dt) {
    const r = this.ragdoll;
    if (!r || !r.active || !this.meshGroup) return;
    r.age += dt;

    // Gravidade e movimento balístico
    r.vy -= 18.5 * dt;
    r.x += r.vx * dt;
    r.y += r.vy * dt;
    r.z += r.vz * dt;

    // Quique mole e arrasto no chão
    if (r.y <= r.floorY) {
      r.y = r.floorY;
      if (Math.abs(r.vy) > 1.2 && r.bounces < 3) {
        r.vy = -r.vy * 0.42;
        r.bounces += 1;
        // Choque no chão faz os membros chacoalharem igual gelatina!
        for (const l of Object.values(r.limbs)) {
          l.vx += (Math.random() - 0.5) * 14;
          l.vz += (Math.random() - 0.5) * 14;
        }
        r.vrx *= 0.65;
        r.vry += (Math.random() - 0.5) * 5;
        r.vrz *= 0.65;
      } else {
        r.vy = 0;
        const dragRate = r.isIce ? 0.42 : 6.5;
        const groundDrag = Math.max(0, 1 - dt * dragRate);
        r.vx *= groundDrag;
        r.vz *= groundDrag;
        r.vry *= groundDrag;
        r.vrz *= groundDrag;
        // Acomoda deitado torto no chão
        r.rx += (r.targetRx - r.rx) * Math.min(1, dt * 8);
        r.vrx *= 0.7;
      }
    } else {
      r.rx += r.vrx * dt;
    }

    r.ry += r.vry * dt;
    r.rz += r.vrz * dt;

    this.meshGroup.position.set(r.x, r.y, r.z);
    this.meshGroup.rotation.set(r.rx, r.ry, r.rz);
    this.meshGroup.scale.set(1, 1, 1);

    // Física mole/elástica dos membros (molas bem frouxas para efeito zuado)
    const stepLimb = (pivot, l, stiffness = 26, damping = 4.2) => {
      if (!pivot || !l) return;
      l.vx += (l.tx - l.rx) * stiffness * dt;
      l.vz += (l.tz - l.rz) * stiffness * dt;
      const damp = Math.max(0, 1 - damping * dt);
      l.vx *= damp;
      l.vz *= damp;
      l.rx += l.vx * dt;
      l.rz += l.vz * dt;
      pivot.rotation.set(l.rx, 0, l.rz);
    };

    stepLimb(this.headGroup, r.limbs.head, 22, 3.6);
    stepLimb(this.leftArmPivot, r.limbs.leftArm, 18, 3.2);
    stepLimb(this.remoteWeaponPivot, r.limbs.rightArm, 18, 3.2);
    stepLimb(this.leftLegPivot, r.limbs.leftLeg, 20, 3.4);
    stepLimb(this.rightLegPivot, r.limbs.rightLeg, 20, 3.4);
  }

  triggerHitFlash() {
    this.hitFlashTimer = 0.2;
  }

  setGlueVisual(active) {
    if (!this.meshGroup) return;
    if (active && !this.glueRing) {
      this.glueRing = new THREE.Mesh(glueRingGeo, glueRingMat);
      this.glueRing.rotation.x = -Math.PI / 2;
      this.glueRing.position.y = 0.08;
      this.meshGroup.add(this.glueRing);
    }
    if (this.glueRing) this.glueRing.visible = active;
  }

  triggerRecoil(amount) {
    this.recoilOffset = Math.min(0.14, this.recoilOffset + amount);
    this.recoilPitch = Math.min(0.28, this.recoilPitch + amount * 2.1);
    this.triggerMuzzleFlash();
  }

  triggerMeleeSwing(swingType = 'slash', isSkill = false) {
    this.meleeSwingType = swingType;
    this.meleeIsSkill = isSkill;
    this.meleeSwingDuration = swingType === 'heavy' ? 0.36 : isSkill ? 0.32 : 0.24;
    this.meleeSwingTimer = this.meleeSwingDuration;
  }

  triggerMuzzleFlash() {
    this.muzzleFlashTimer = 0.048;
    const flash = this.viewmodelWeapon?.userData?.muzzleFlash || this.remoteWeaponMesh?.userData?.muzzleFlash;
    if (flash) {
      flash.visible = true;
      flash.rotation.z = Math.random() * Math.PI * 2;
    }
  }

  playRemoteKnifeThrow() {
    this.remoteKnifeTime = 0.26;
  }

  updateVisuals(dt, isReloading = false, fpAnim = null, viewerPos = null) {
    if (this.remoteKnifeTime > 0) this.remoteKnifeTime = Math.max(0, this.remoteKnifeTime - dt);
    if (this.weaponId === 'spring_umbrella') {
      const target = this.alive && this.umbrellaOpen ? 1 : 0.08;
      for (const weapon of [this.viewmodelWeapon, this.remoteWeaponMesh]) {
        const canopy = weapon?.userData.canopy;
        if (!canopy) continue;
        const width = THREE.MathUtils.damp(canopy.scale.x, target, 19, dt);
        canopy.scale.x = canopy.scale.z = width;
        canopy.visible = this.alive && (this.umbrellaOpen || width > 0.1);
      }
    }
    if (this.ragdoll?.active) {
      this._stepRagdoll(dt);
      return;
    }
    if (this.muzzleFlashTimer > 0) {
      this.muzzleFlashTimer -= dt;
      if (this.muzzleFlashTimer <= 0) {
        const vmFlash = this.viewmodelWeapon?.userData?.muzzleFlash;
        const rmFlash = this.remoteWeaponMesh?.userData?.muzzleFlash;
        if (vmFlash) vmFlash.visible = false;
        if (rmFlash) rmFlash.visible = false;
      }
    }

    if (this.viewmodel) {
      const hiddenByScope = Boolean(fpAnim?.scoped);
      const isAiming = Boolean(fpAnim?.aiming) && !hiddenByScope;
      const isTransparentSight = Boolean(fpAnim?.transparentSight) && isAiming;
      this.viewmodel.visible = this.alive && !hiddenByScope;

      this.recoilOffset = Math.max(0, this.recoilOffset - dt * 0.42);
      this.recoilPitch = Math.max(0, this.recoilPitch - dt * 1.15);
      const reloadVisual = this.viewmodelWeapon?.userData.reloadVisual;
      const reload = reloadPose(reloadVisual?.userData.kind, isReloading ? fpAnim?.reloadProgress ?? 0 : 0);
      updateReloadVisual(reloadVisual, fpAnim?.reloadProgress ?? 0, isReloading);
      const reloadDrop = -0.08 * reload.envelope;
      const reloadTilt = reload.tiltX;
      const aimDamp = isAiming ? 0.3 : 1;
      const bobX = (fpAnim?.bobX || 0) * aimDamp;
      const bobY = (fpAnim?.bobY || 0) * aimDamp;
      const swayX = (fpAnim?.swayX || 0) * aimDamp;
      const swayY = (fpAnim?.swayY || 0) * aimDamp;

      // Armas pesadas com mira transparente (Minigun, Bazuca, RPG) não tampam o centro da tela
      const baseX = isTransparentSight ? 0.3 : isAiming ? 0.0 : 0.26;
      const baseY = isTransparentSight ? -0.32 : isAiming ? this.viewmodelAimHeight : -0.23;
      const baseZ = isTransparentSight ? -0.44 : isAiming ? AIM_DEPTH : -0.46;

      // Animação de golpe corpo a corpo (slash, thrust, heavy)
      let swingX = 0, swingY = 0, swingZ = 0, swingRotX = 0, swingRotY = 0, swingRotZ = 0;
      const knife = this.viewmodelWeapon?.userData.knife;
      if (knife) {
        const elapsed = fpAnim?.knifeThrowElapsed ?? Infinity;
        knife.visible = elapsed < 0.14 || elapsed > 0.37;
        if (elapsed < 0.14) {
          const draw = elapsed / 0.14;
          swingZ = 0.22 * draw;
          swingY = 0.12 * draw;
          swingRotX = 0.78 * draw;
        } else if (elapsed < 0.4) {
          const follow = (0.4 - elapsed) / 0.26;
          swingZ = -0.31 * follow;
          swingX = -0.09 * follow;
          swingRotX = -0.49 * follow;
        }
      }
      if (this.meleeSwingTimer > 0) {
        this.meleeSwingTimer = Math.max(0, this.meleeSwingTimer - dt);
        const progress = 1 - this.meleeSwingTimer / this.meleeSwingDuration;
        const arc = Math.sin(progress * Math.PI);
        const power = this.meleeIsSkill ? 1.35 : 1.0;

        if (this.meleeSwingType === 'throw') {
          const flick = Math.sin(Math.PI * Math.min(1, progress * 1.75));
          swingZ = -0.34 * flick;
          swingY = -0.3 * arc;
          swingRotX = -1.1 * flick;
          swingRotZ = 0.55 * arc;
        } else if (this.meleeSwingType === 'thrust') {
          swingZ = -0.32 * arc * power;
          swingX = -0.08 * arc;
          swingRotX = -0.18 * arc;
        } else if (this.meleeSwingType === 'chainsaw') {
          const vib = Math.sin(progress * Math.PI * 10) * 0.018;
          swingX = vib;
          swingY = -0.02 + Math.cos(progress * Math.PI * 8) * 0.014;
          swingZ = -0.14 * Math.sin(progress * Math.PI) * power;
          swingRotX = -0.08 * Math.sin(progress * Math.PI);
          swingRotZ = vib * 2.4;
        } else if (this.meleeSwingType === 'heavy') {
          // Ergue e esmaga para baixo
          const slam = progress < 0.35 ? -(progress / 0.35) * 0.6 : Math.sin(((progress - 0.35) / 0.65) * Math.PI);
          swingY = -0.16 * slam * power;
          swingZ = -0.22 * Math.max(0, slam) * power;
          swingRotX = -0.95 * slam * power;
          swingRotZ = 0.2 * arc;
        } else {
          // Corte diagonal (slash)
          swingX = -0.34 * arc * power;
          swingY = -0.08 * arc;
          swingZ = -0.18 * arc;
          swingRotY = 0.85 * arc * power;
          swingRotZ = 0.75 * arc * power;
          swingRotX = -0.35 * arc;
        }
      }

      this.viewmodel.position.x += (baseX + bobX + swayX + swingX - this.viewmodel.position.x) * Math.min(1, dt * 20);
      this.viewmodel.position.z += (baseZ + this.recoilOffset + swingZ - this.viewmodel.position.z) * Math.min(1, dt * 24);
      this.viewmodel.position.y += (baseY + bobY + swayY + reloadDrop + swingY - this.viewmodel.position.y) * Math.min(1, dt * 20);
      const targetRotX = reloadTilt + this.recoilPitch + swingRotX;
      this.viewmodel.rotation.x += (targetRotX - this.viewmodel.rotation.x) * Math.min(1, dt * 22);
      this.viewmodel.rotation.y += (swingRotY - this.viewmodel.rotation.y) * Math.min(1, dt * 22);
      this.viewmodel.rotation.z += (swingRotZ + reload.tiltZ - this.viewmodel.rotation.z) * Math.min(1, dt * 22);
    }

    if (this.hitFlashTimer > 0) {
      this.hitFlashTimer -= dt;
      const flash = this.hitFlashTimer > 0;
      // Flash vermelho-vivo bem claro de que o hit acertou o adversário!
      for (const item of this.flashMaterials) {
        item.mat.color.setHex(flash ? 0xff2a2a : item.base);
      }
      if (this.meshGroup) {
        this.meshGroup.rotation.z = flash ? Math.sin(this.hitFlashTimer * 60) * 0.14 : 0;
      }
    } else if (this.spawnProtectionTimer > 0) {
      if (this.meshGroup) this.meshGroup.rotation.z = 0;
      const pulse = Math.floor(performance.now() / 110) % 2 === 0;
      for (const item of this.flashMaterials) {
        item.mat.color.setHex(pulse ? 0x93c5fd : item.base);
      }
    } else if (this.flashMaterials.length > 0 && this.flashMaterials[0].mat.color.getHex() !== this.flashMaterials[0].base) {
      if (this.meshGroup) this.meshGroup.rotation.z = 0;
      for (const item of this.flashMaterials) {
        item.mat.color.setHex(item.base);
      }
    }

    // Animação suave de movimento (sem encolher/achatar o personagem!)
    if (this.meshGroup && dt > 0) {
      const moved = Math.hypot(this.x - this._prevX, this.z - this._prevZ);
      const speed = moved / dt;
      // O jogador remoto não recebe "grounded" pela rede: para ele vale "airborne".
      const offGround = this.isLocal || this.isDummy ? !this.grounded : Boolean(this.airborne);
      const climbSpeed = Math.abs(this.y - this._prevY) / dt;
      // Um salto de posição é teletransporte, e não corrida: o cabelo não balança por ele.
      const warped = Math.max(speed, climbSpeed) > HAIR_WARP_SPEED;
      this._hairMoving = !warped && (speed > 0.3 || offGround || climbSpeed > 0.3);
      this._prevX = this.x;
      this._prevY = this.y;
      this._prevZ = this.z;

      const targetCrouchScale = this.crouching ? 0.78 : 1.0;
      this._squashY = (this._squashY ?? 1.0) + (targetCrouchScale - (this._squashY ?? 1.0)) * Math.min(1, dt * 14);

      if (speed > 0.3) {
        this.walkPhase += dt * Math.min(16, speed * 2.15);
        const swing = Math.sin(this.walkPhase) * 0.65;
        const bounce = Math.abs(Math.sin(this.walkPhase)) * 0.04;
        if (this.leftLegPivot) this.leftLegPivot.rotation.x = swing;
        if (this.rightLegPivot) this.rightLegPivot.rotation.x = -swing;
        if (this.leftArmPivot) {
          this.leftArmPivot.rotation.x = -swing * 0.75;
          this.leftArmPivot.rotation.z = Math.sin(this.walkPhase * 0.5) * 0.08;
        }
        if (this.headGroup) {
          this.headGroup.rotation.z = Math.sin(this.walkPhase) * 0.05;
          this.headGroup.rotation.x = Math.cos(this.walkPhase * 2) * 0.03;
        }
        this._runBounce = bounce;
      } else {
        const damp = Math.min(1, dt * 10);
        if (this.leftLegPivot) this.leftLegPivot.rotation.x *= 1 - damp;
        if (this.rightLegPivot) this.rightLegPivot.rotation.x *= 1 - damp;
        if (this.leftArmPivot) {
          this.leftArmPivot.rotation.x *= 1 - damp;
          this.leftArmPivot.rotation.z *= 1 - damp;
        }
        if (this.headGroup) {
          this.headGroup.rotation.z *= 1 - damp;
          this.headGroup.rotation.x *= 1 - damp;
        }
        this._runBounce = (this._runBounce || 0) * (1 - damp);
      }
    }

    this.syncVisuals(viewerPos);
    this._updateHair(dt);
  }

  _updateHair(dt) {
    if (!this.hairRig) return;
    const canShine = this.alive && !this.chaosInvisible && !this.cloakInvisible;
    updateHairstyle(this.hairRig, dt, { moving: Boolean(this._hairMoving), canShine });
  }

  syncVisuals(viewerPos = null) {
    if (!this.meshGroup) return;
    const invisible = Boolean(this.chaosInvisible || this.cloakInvisible);
    if (invisible) this.meshGroup.visible = false;
    if (this.ragdoll?.active) return;
    this.meshGroup.visible = this.alive && !invisible;
    this.meshGroup.position.set(this.x, this.y + (this._runBounce || 0), this.z);
    this.meshGroup.rotation.y = this.yaw;
    const crouchY = this._squashY ?? (this.crouching ? 0.78 : 1.0);
    this.meshGroup.scale.set(1, crouchY, 1);
    const headSc = this.chaosHeadScale ?? 1;
    if (this.headGroup) this.headGroup.scale.setScalar(headSc);
    if (this.headHitMesh) this.headHitMesh.scale.setScalar(headSc);
    if (this.shieldMesh) {
      this.shieldMesh.visible = this.alive && this.spawnProtectionTimer > 0;
      if (this.shieldMesh.visible) {
        this.shieldMesh.rotation.y += 0.03;
      }
    }
    if (this.remoteWeaponPivot) {
      let swingPitch = 0;
      const remoteKnife = this.remoteWeaponMesh?.userData.knife;
      if (remoteKnife) {
        remoteKnife.visible = !(this.remoteKnifeTime > 0.06);
        if (this.remoteKnifeTime > 0) swingPitch = -0.9 * this.remoteKnifeTime / 0.26;
      }
      if (this.meleeSwingTimer > 0) {
        this.meleeSwingTimer = Math.max(0, this.meleeSwingTimer - 0.016);
        const progress = 1 - this.meleeSwingTimer / this.meleeSwingDuration;
        swingPitch = -Math.sin(progress * Math.PI) * 1.1;
      }
      this.remoteWeaponPivot.rotation.x = this.umbrellaOpen ? this.pitch * 0.15 : this.pitch + swingPitch;

      // Reflexo de luz da luneta da Sniper (intenso e visível apenas quando o sniper está mirando)
      const glint = this.remoteWeaponMesh?.userData.sniperGlint;
      if (glint) {
        if (!this.alive || this.chaosInvisible || this.weaponId !== 'sniper' || !this.isAiming) {
          glint.visible = false;
        } else {
          let dist = 18;
          if (viewerPos) {
            const dx = viewerPos.x - this.x;
            const dy = viewerPos.y - (this.y + 1.45);
            const dz = viewerPos.z - this.z;
            dist = Math.hypot(dx, dy, dz) || 1;
          }
          glint.visible = true;
          const pulse = 1 + Math.sin(performance.now() * 0.014) * 0.14;
          const baseScale = Math.min(4.8, Math.max(1.35, dist * 0.058));
          const s = baseScale * pulse;
          glint.scale.set(s, s, 1);
          glint.material.opacity = 1;
        }
      }
    }
  }

  getHitMeshes(out = []) {
    if (this.headHitMesh) out.push(this.headHitMesh);
    if (this.hitMesh) out.push(this.hitMesh);
    for (const arm of this.armHitMeshes) out.push(arm);
    return out;
  }

  getEyePosition() {
    return new THREE.Vector3(this.x, this.y + this.currentEyeHeight, this.z);
  }

  disposeDecoy() {
    this.disposeVisuals();
  }

  disposeVisuals() {
    disposeVisualTree(this.meshGroup);
    disposeVisualTree(this.viewmodel);
  }

  getStateSnapshot() {
    return {
      x: this.x,
      y: this.y,
      z: this.z,
      vx: this.vx,
      vy: this.vy,
      vz: this.vz,
      yaw: this.yaw,
      pitch: this.pitch,
      crouching: this.crouching,
      umbrellaOpen: this.umbrellaOpen,
      aiming: Boolean(this.isAiming),
    };
  }
}
