import * as THREE from 'three';

// Cada arma recarregável escolhe seu suprimento e o gesto correspondente.
export const RELOAD_PROFILES = {
  smg: ['magazine', 0x475569], ak47: ['curved_magazine', 0x704329],
  m4a1: ['magazine', 0x38434a], sniper: ['rifle_magazine', 0x465448],
  shotgun: ['shell', 0xb91c1c], shorty: ['shell', 0xb45309],
  revolver: ['cylinder', 0x64748b], deagle: ['magazine', 0x94a3b8],
  pistol9mm: ['magazine', 0x334155], uzi: ['magazine', 0x27272a], tec9: ['magazine', 0x52525b],
  bazooka: ['rocket', 0x76824c], rpg: ['rocket', 0x63844c],
  wind_launcher: ['tank', 0x67e8f9], gravity_launcher: ['orb', 0xa855f7],
  glue_launcher: ['bottle', 0x84cc16], blink_launcher: ['orb', 0xfbbf24],
  arc_carbine: ['battery', 0x22d3ee], mark_pistol: ['bottle', 0xf472b6],
  minigun: ['belt', 0xd6a842], flamethrower: ['tank', 0xef6c25],
  grenade_launcher: ['grenade', 0x798849], recursion_launcher: ['grenade', 0x9333ea], heavy_mortar: ['rocket', 0xf97316], crossbow: ['bolt', 0x9a673b],
  railgun: ['battery', 0x38bdf8], throwing_knives: ['knife', 0xcbd5e1],
  slingshot: ['marble', 0x67e8f9], espresso_pistol: ['coffee', 0xf8fafc],
  magnet_pistol: ['magnet', 0xef4444], remote_pistol: ['battery', 0x86efac],
  prism_pistol: ['prism', 0x67e8f9], overdrive_pistol: ['tank', 0xf97316],
  burst_pistol: ['magazine', 0xfacc15], flare_pistol: ['shell', 0xf97316],
  plasma_pistol: ['battery', 0x38bdf8], mortar_pistol: ['grenade', 0xef4444],
  flash_pistol: ['battery', 0xfef08a], levitate_pistol: ['battery', 0xc084fc],
  chainsaw: ['battery', 0xfacc15],
  p90: ['magazine', 0x92713d], dmr: ['rifle_magazine', 0x27272a],
  lmg: ['belt', 0xd6a842], auto_shotgun: ['magazine', 0x52525b],
  double_barrel: ['shell', 0xb91c1c], m4: ['magazine', 0x52525b],
};

const clamp = (v) => Math.max(0, Math.min(1, v));
const smooth = (v) => { const t = clamp(v); return t * t * (3 - 2 * t); };

// A peça entra, é encaixada e desaparece antes da arma voltar à posição.
export function reloadPose(kind, progress) {
  const p = clamp(progress);
  const envelope = smooth(p / 0.16) * (1 - smooth((p - 0.83) / 0.17));
  const insert = smooth((p - 0.38) / 0.36);
  const heavy = ['rocket', 'tank', 'belt'].includes(kind);
  const topLoad = ['shell', 'grenade', 'bolt', 'marble', 'coffee', 'confetti'].includes(kind);
  const pulse = ['shell', 'grenade', 'knife'].includes(kind) ? Math.sin(clamp((p - 0.2) / 0.58) * Math.PI * 3) * 0.025 : 0;
  return {
    envelope, insert, visible: p > 0.12 && p < 0.84,
    x: (topLoad ? -0.18 : -0.14) * (1 - insert),
    y: (topLoad ? 0.14 : -0.22) * (1 - insert) + pulse,
    z: (kind === 'rocket' || kind === 'bolt' ? -0.28 : 0.05) * (1 - insert),
    tiltX: (heavy ? -0.32 : topLoad ? 0.22 : -0.18) * envelope,
    tiltZ: (kind === 'cylinder' ? -0.7 : topLoad ? 0.32 : -0.38) * envelope,
  };
}

export function createReloadVisual(weaponId, skinColor) {
  const profile = RELOAD_PROFILES[weaponId];
  if (!profile) return null;
  const [kind, color] = profile;
  const group = new THREE.Group();
  group.visible = false;
  const material = (c) => new THREE.MeshLambertMaterial({ color: c, flatShading: true });
  const add = (geometry, c, x, y, z, parent = group) => {
    const mesh = new THREE.Mesh(geometry, material(c));
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };
  const box = (w, h, d, c, x = 0, y = 0, z = 0, parent = group) => add(new THREE.BoxGeometry(w, h, d), c, x, y, z, parent);
  const cylinder = (r, h, c, x = 0, y = 0, z = 0, parent = group) => add(new THREE.CylinderGeometry(r, r, h, 8), c, x, y, z, parent);
  const item = new THREE.Group();
  group.add(item);
  const hand = box(0.13, 0.12, 0.13, skinColor, -0.085, -0.09, 0.04);
  box(0.12, 0.24, 0.12, 0x374151, -0.1, -0.23, 0.07);
  if (kind.includes('magazine')) {
    box(0.08, kind === 'rifle_magazine' ? 0.18 : 0.25, 0.13, color, 0, 0, 0, item);
    if (kind === 'curved_magazine') box(0.08, 0.11, 0.12, color, 0, -0.14, 0.035, item).rotation.x = -0.3;
  } else if (kind === 'coffee') {
    cylinder(0.075, 0.12, color, 0, 0, 0, item);
    cylinder(0.06, 0.012, 0x60351c, 0, 0.061, 0, item);
    const handle = add(new THREE.TorusGeometry(0.045, 0.012, 6, 12), color, 0.075, 0.005, 0, item);
    handle.rotation.y = Math.PI / 2;
  } else if (kind === 'confetti') {
    cylinder(0.065, 0.23, color, 0, 0, 0, item);
    cylinder(0.07, 0.025, 0xfde68a, 0, 0.12, 0, item);
    for (let i = 0; i < 6; i++) box(0.026, 0.032, 0.01, [0xfde047, 0x22d3ee, 0xa3e635][i % 3], (i % 2 ? 1 : -1) * 0.035, -0.07 + Math.floor(i / 2) * 0.065, 0.061, item);
  } else if (kind === 'prism' || kind === 'battery') {
    box(0.13, 0.23, 0.1, 0x334155, 0, 0, 0, item);
    box(0.1, 0.17, 0.105, color, 0, 0, 0, item);
    for (let i = 0; i < 4; i++) box(0.035, 0.035, 0.02, 0xfef08a, i % 2 ? 0.02 : -0.02, 0.065 - i * 0.04, 0.06, item);
    box(0.055, 0.025, 0.06, 0xf8fafc, 0, 0.13, 0, item);
  } else if (kind === 'rocket' || kind === 'bolt') {
    const shaft = cylinder(kind === 'rocket' ? 0.045 : 0.012, kind === 'rocket' ? 0.3 : 0.34, color, 0, 0, 0, item);
    shaft.rotation.x = Math.PI / 2;
    const tip = add(new THREE.ConeGeometry(kind === 'rocket' ? 0.055 : 0.03, 0.09, 6), 0xd1d5db, 0, 0, -0.19, item);
    tip.rotation.x = -Math.PI / 2;
  } else if (kind === 'orb' || kind === 'marble' || kind === 'disco') {
    add(new THREE.IcosahedronGeometry(kind === 'marble' ? 0.045 : 0.075, 1), color, 0, 0, 0, item);
    if (kind === 'disco') for (let i = 0; i < 3; i++) box(0.028, 0.028, 0.015, [0xfde047, 0x22d3ee, 0xf9a8d4][i], (i - 1) * 0.04, 0, 0.07, item);
  } else if (kind === 'knife') {
    box(0.035, 0.05, 0.12, 0x45362d, 0, 0, 0.06, item);
    box(0.025, 0.08, 0.2, color, 0, 0, -0.09, item);
  } else if (kind === 'belt') {
    for (let i = 0; i < 5; i++) cylinder(0.021, 0.11, color, (i - 2) * 0.045, Math.abs(i - 2) * -0.012, 0, item);
    box(0.23, 0.025, 0.05, 0x44403c, 0, -0.02, 0, item);
  } else if (kind === 'magnet') {
    box(0.12, 0.16, 0.08, color, 0, 0, 0, item);
    box(0.055, 0.09, 0.09, 0xe2e8f0, 0, 0.045, 0, item);
  } else {
    const r = kind === 'shell' ? 0.025 : kind === 'cylinder' ? 0.07 : 0.06;
    const h = kind === 'shell' ? 0.14 : kind === 'cylinder' ? 0.11 : 0.19;
    cylinder(r, h, color, 0, 0, 0, item);
    cylinder(r * 0.9, 0.02, kind === 'shell' ? 0xfbbf24 : 0xcbd5e1, 0, h / 2, 0, item);
  }
  group.userData.kind = kind;
  group.userData.item = item;
  group.userData.hand = hand;
  return group;
}

export function updateReloadVisual(group, progress, active) {
  if (!group) return;
  const pose = reloadPose(group.userData.kind, active ? progress : 0);
  group.visible = active && pose.visible;
  group.position.set(-0.05 + pose.x, -0.05 + pose.y, -0.16 + pose.z);
  group.rotation.set(0, 0, pose.tiltZ * 0.4);
}
