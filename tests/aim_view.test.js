// Task 43: mirar sem a arma tampar o alvo. Game real, câmera real e o modelo de 1ª pessoa desenhado.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as THREE from 'three';
import { WEAPONS, WEAPON_CATEGORIES } from '../src/config.js';
import { createExtrudedWeaponGeometry } from '../src/textures.js';
import { match, player, run } from './fake_party_game.js';

const CENTER_RADIUS = 0.03; // fração da altura da tela
const GUNS = [...WEAPON_CATEGORIES.primary, ...WEAPON_CATEGORIES.secondary].filter((id) => !WEAPONS[id].melee);
const SCOPED = ['sniper', 'dmr'];
// Armas que cobriam o centro antes da task e que descem ao mirar.
const LOWERED = ['gravity_launcher', 'glue_launcher', 'p90', 'lmg', 'auto_shotgun', 'throwing_knives',
  'remote_pistol', 'overdrive_pistol'];
const TOP_LIMIT = -0.15; // "logo abaixo do centro": no máximo 15% da altura da tela
// damage pellets rpm spread adsSpread recoilKick cameraKick adsFov scopeFov, como antes da task.
const STATS_BEFORE = {
  smg: '11 1 460 0.008 0.002 0.022 0.009 58 -',
  shotgun: '26 8 58 0.079 0.055 0.085 0.045 60 -',
  sniper: '41 1 30 0.065 0 0.09 0.048 26 26',
  ak47: '34 1 390 0.028 0.011 0.04 0.018 52 -',
  m4a1: '26 1 520 0.009 0.0025 0.042 0.012 58 -',
  bazooka: '136 1 24 0.004 0 0.16 0.095 58 -',
  rpg: '147 1 22 0.003 0 0.18 0.11 56 -',
  wind_launcher: '0 1 35 0 0 0.08 0.035 58 -',
  gravity_launcher: '0 1 24 0 0 0.08 0.03 60 -',
  glue_launcher: '0 1 78 0 0 0.06 0.022 63 -',
  blink_launcher: '0 1 30 0 0 0.07 0.025 62 -',
  arc_carbine: '34 1 367 0.013 0.003 0.054 0.016 62 -',
  minigun: '10 1 1100 0.032 0.015 0.014 0.005 60 -',
  flamethrower: '12 1 560 0.055 0.04 0.015 0.005 68 -',
  grenade_launcher: '113 1 56 0.006 0.002 0.14 0.05 60 -',
  recursion_launcher: '136 1 32 0.006 0.002 0.15 0.055 60 -',
  heavy_mortar: '125 1 28 0.004 0 0.17 0.09 56 -',
  crossbow: '73 1 70 0.005 0.0005 0.06 0.018 50 -',
  railgun: '57 1 33 0.003 0 0.14 0.048 48 -',
  p90: '12 1 750 0.018 0.008 0.018 0.007 60 -',
  dmr: '47 1 150 0.02 0.001 0.065 0.03 40 -',
  lmg: '19 1 520 0.026 0.01 0.036 0.016 56 -',
  auto_shotgun: '12 8 170 0.095 0.07 0.055 0.028 60 -',
  double_barrel: '14 8 60 0.085 0.06 0.075 0.038 60 -',
  m4: '29 1 460 0.005 0.001 0.038 0.015 52 -',
  shorty: '29 8 80 0.0945 0.0665 0.08 0.042 62 -',
  revolver: '59 1 115 0.007 0.001 0.06 0.032 56 -',
  deagle: '54 1 100 0.008 0.0015 0.065 0.035 56 -',
  pistol9mm: '28 1 260 0.009 0.0025 0.025 0.011 60 -',
  uzi: '14 1 680 0.022 0.009 0.018 0.008 60 -',
  throwing_knives: '38 1 145 0.008 0.003 0.045 0.01 68 -',
  mark_pistol: '28 1 120 0.017 0.007 0.06 0.014 66 -',
  chainsaw: '23 - 420 - - 0.025 0.008 - -',
  knife: '34 - 105 - - 0.04 0.012 - -',
  katana: '47 - 80 - - 0.055 0.018 - -',
  axe: '62 - 54 - - 0.085 0.032 - -',
  sledgehammer: '70 - 46 - - 0.11 0.045 - -',
  golden_sword: '45 - 70 - - 0.07 0.028 - -',
  scythe: '51 - 52 - - 0.065 0.022 - -',
  spear: '54 - 64 - - 0.06 0.02 - -',
  machete: '66 - 62 - - 0.07 0.025 - -',
  baseball_bat: '61 - 58 - - 0.085 0.03 - -',
  crowbar: '57 - 68 - - 0.075 0.026 - -',
  brass_knuckles: '45 - 88 - - 0.05 0.018 - -',
  slingshot: '68 1 95 0.018 0.005 0.035 0.012 65 -',
  espresso_pistol: '0 1 150 0.018 0.005 0.035 0.012 65 -',
  magnet_pistol: '0 1 48 0.018 0.005 0.035 0.012 65 -',
  remote_pistol: '0 1 32 0.018 0.005 0.035 0.012 65 -',
  prism_pistol: '36 1 82 0.024 0 0.035 0.012 46 -',
  overdrive_pistol: '0 1 18 0.018 0.005 0.035 0.012 65 -',
  burst_pistol: '26 1 92 0.014 0.004 0.035 0.012 65 -',
  flare_pistol: '52 1 55 0.018 0.005 0.035 0.012 65 -',
  plasma_pistol: '41 1 86 0.01 0.002 0.035 0.012 65 -',
  mortar_pistol: '96 1 62 0.018 0.005 0.08 0.036 65 -',
  flash_pistol: '16 1 48 0.01 0.002 0.035 0.012 65 -',
  cloak_device: '0 1 60 0.018 0.005 0.035 0.012 65 -',
  levitate_pistol: '14 1 46 0.01 0.002 0.035 0.012 65 -',
  stop_sign: '38 - 50 - - - - - -',
  spring_umbrella: '28 - 68 - - - - - -',
  cast_iron_pan: '50 - 45 - - - - - -',
  plunger: '31 - 78 - - - - - -',
  pizza_cutter: '25 - 92 - - - - - -',
  broken_keytar: '42 - 58 - - - - - -',
  spring_staff: '36 - 72 - - - 0.024 - -',
};

// O modelo nasce dos pixels do desenho; a geometria fica em cache, então basta desenhar uma vez.
function paintableCanvas() {
  let pixels = null;
  const canvas = { width: 0, height: 0 };
  const buffer = () => (pixels ??= new Uint8ClampedArray(canvas.width * canvas.height * 4));
  const context = {
    fillStyle: '#000000',
    fillRect(x, y, w, h) {
      const rgb = [1, 3, 5].map((i) => parseInt(context.fillStyle.slice(i, i + 2), 16));
      for (let row = Math.max(0, y); row < Math.min(canvas.height, y + h); row++) {
        for (let col = Math.max(0, x); col < Math.min(canvas.width, x + w); col++) {
          buffer().set([...rgb, 255], (row * canvas.width + col) * 4);
        }
      }
    },
    getImageData: () => ({ data: buffer() }),
  };
  canvas.getContext = () => context;
  return canvas;
}
globalThis.document = { createElement: paintableCanvas };
for (const id of GUNS) createExtrudedWeaponGeometry(id);
delete globalThis.document;

async function start(t) {
  const host = await match(t, { ids: ['a', 'b'] });
  const { game } = host;
  // O duble compartilhado desliga a mira, o zoom e o modelo; aqui valem os reais.
  delete game._updateLook;
  delete game._updateScopeFov;
  delete game._updateFirstPersonWeaponSprite;
  const look = { dx: 0, dy: 0 };
  game.input.consumeLookDelta = () => { const delta = { ...look }; look.dx = 0; return delta; };
  game._setupBindings();
  game.camera.aspect = 16 / 9;
  const local = player(host, 'a');
  const hold = (id) => { game._switchLocalWeapon(id); run(host, 500); };
  const toggleAim = () => { game.input.onScopeToggle(); run(host, 1000); };
  const scopeOnScreen = () => host.ui.findLast(([call]) => call === 'setScoped')?.[1] ?? false;
  const turn = () => { const yaw = local.yaw; look.dx = 100; run(host, 50); return yaw - local.yaw; };
  return { host, game, local, hold, toggleAim, scopeOnScreen, turn };
}

// Triângulos visíveis do modelo na tela, em frações da altura, com (0, 0) no centro.
function screenTriangles({ game, local }) {
  game.camera.updateMatrixWorld(true);
  const toCamera = game.camera.matrixWorld.clone().invert();
  const scale = 0.5 / Math.tan(THREE.MathUtils.degToRad(game.camera.fov) / 2);
  const triangles = [];
  local.viewmodel.traverseVisible((mesh) => {
    if (!mesh.isMesh) return;
    const matrix = toCamera.clone().multiply(mesh.matrixWorld);
    const { position } = mesh.geometry.attributes;
    const { index } = mesh.geometry;
    const count = index ? index.count : position.count;
    for (let i = 0; i < count; i += 3) {
      const corners = [0, 1, 2].map((k) => new THREE.Vector3()
        .fromBufferAttribute(position, index ? index.getX(i + k) : i + k).applyMatrix4(matrix));
      if (corners.every((v) => v.z < -game.camera.near)) {
        triangles.push(corners.map((v) => new THREE.Vector2(v.x, v.y).multiplyScalar(scale / -v.z)));
      }
    }
  });
  return triangles;
}

function distanceFromCenter([a, b, c]) {
  const sides = [[a, b], [b, c], [c, a]];
  const turns = sides.map(([p, q]) => Math.sign(p.x * q.y - p.y * q.x));
  if (turns.every((s) => s > 0) || turns.every((s) => s < 0)) return 0;
  return Math.min(...sides.map(([p, q]) => {
    const edge = q.clone().sub(p);
    const along = THREE.MathUtils.clamp(-p.dot(edge) / (edge.lengthSq() || 1), 0, 1);
    return edge.multiplyScalar(along).add(p).length();
  }));
}

test('T-43 comp. 1: mirar com a DMR mostra a luneta, esconde o modelo e mantém o zoom 40', async (t) => {
  const s = await start(t);
  for (const [id, fov] of [['dmr', 40], ['sniper', 26]]) {
    await t.test(id, () => {
      s.hold(id);
      s.toggleAim();
      assert.equal(s.scopeOnScreen(), true);
      assert.equal(s.local.viewmodel.visible, false);
      assert.equal(s.game.camera.fov, fov);
      s.toggleAim();
    });
  }
});

test('T-43 comp. 1: a sensibilidade ao mirar com a DMR continua 0,62 vezes o ajuste do jogador', async (t) => {
  const s = await start(t);
  s.game.settings.adsSensitivity = 1.5;
  s.hold('dmr');
  const hip = s.turn();
  s.toggleAim();

  const aimed = s.turn();

  assert.ok(Math.abs(aimed / hip - 0.62 * 1.5) < 1e-9, `razão ${aimed / hip}`);
});

test('T-43 comp. 2: recarregar, trocar, morrer, pausar e soltar tiram a luneta da DMR', async (t) => {
  const exits = {
    recarregar: (s) => { s.game.weapon.ammo = 3; s.game.input.onReloadPressed(); },
    trocar: (s) => s.game._switchLocalWeapon('ak47'),
    morrer: (s) => s.game._applyDeathEvent({ victimId: 'a', attackerId: 'b' }),
    pausar: (s) => s.game.input.onLockChange(false),
    soltar: (s) => s.game.input.onScopeToggle(),
  };
  for (const [name, leave] of Object.entries(exits)) {
    await t.test(name, async (t2) => {
      const s = await start(t2);
      s.hold('dmr');
      s.toggleAim();
      assert.equal(s.scopeOnScreen(), true);

      leave(s);
      run(s.host, 200);

      assert.equal(s.scopeOnScreen(), false);
    });
  }
});

test('T-43 nunca: sem mirar, a luneta não aparece e o modelo da DMR fica visível', async (t) => {
  const s = await start(t);
  s.hold('dmr');

  run(s.host, 1000);

  assert.equal(s.host.ui.some(([call, on]) => call === 'setScoped' && on), false);
  assert.equal(s.local.viewmodel.visible, true);
});

test('T-43 comp. 3 e 4: mirando parado, o centro fica livre e o modelo sem luneta continua na tela', async (t) => {
  const s = await start(t);
  for (const id of GUNS) {
    await t.test(id, () => {
      s.hold(id);
      s.game._setAiming(true);
      run(s.host, 1000);

      const triangles = screenTriangles(s);
      const nearest = Math.min(...triangles.map(distanceFromCenter));

      assert.ok(nearest >= CENTER_RADIUS, `modelo a ${nearest.toFixed(4)} do centro`);
      if (!SCOPED.includes(id)) {
        assert.equal(s.local.viewmodel.visible, true);
        assert.ok(triangles.flat().some((p) => Math.abs(p.x) < 8 / 9 && Math.abs(p.y) < 0.5), 'modelo fora da tela');
      }
      if (LOWERED.includes(id)) {
        const top = Math.max(...triangles.flat().filter((p) => Math.abs(p.x) < 0.1).map((p) => p.y));
        assert.ok(top >= TOP_LIMIT, `topo da mira baixo demais: ${top.toFixed(4)}`);
      }
      s.game._setAiming(false);
    });
  }
});

test('T-43 nunca: mirar não muda a arma que os outros jogadores veem', async (t) => {
  const s = await start(t);
  const other = player(s.host, 'b');
  const seen = () => {
    other.updateVisuals(0.5);
    other.meshGroup.updateMatrixWorld(true);
    return [other.remoteWeaponMesh.visible, ...other.remoteWeaponMesh.matrixWorld.elements];
  };
  for (const id of GUNS) {
    await t.test(id, () => {
      other.setWeaponModel(id);
      other.isAiming = false;
      seen();
      const before = seen();

      other.isAiming = true;

      assert.deepEqual(seen(), before);
    });
  }
});

test('T-43 nunca: src/game.js não cita a DMR pelo id', () => {
  const source = readFileSync(new URL('../src/game.js', import.meta.url), 'utf8');

  assert.doesNotMatch(source, /['"`]dmr['"`]/);
});

test('T-43 comp. 5: dano, cadência, espalhamento, recuo e zoom de todas as armas não mudam', async (t) => {
  const fields = ['damage', 'pellets', 'rpm', 'spread', 'adsSpread', 'recoilKick', 'cameraKick', 'adsFov', 'scopeFov'];
  for (const [id, stats] of Object.entries(STATS_BEFORE)) {
    await t.test(id, () => assert.equal(fields.map((f) => WEAPONS[id][f] ?? '-').join(' '), stats));
  }
});

test('T-43: mirar com a Camuflagem Óptica não lança erro e atualiza o texto da arma', async (t) => {
  const s = await start(t);
  s.hold('cloak_device');
  s.host.ui.length = 0;

  assert.doesNotThrow(() => s.game.input.onScopeToggle());

  const label = s.host.ui.find(([call]) => call === 'updateWeapon')?.[1];
  assert.match(String(label), /^(PRONTO|INVIS \d+s|\d+s)$/);
});
