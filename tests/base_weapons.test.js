// Task 28: P90, DMR, LMG, Escopeta Automática, Espingarda de Dois Canos e M4 Carabina.
import assert from 'node:assert/strict';
import test from 'node:test';
import { WEAPONS, WEAPON_CATEGORIES, WEAPON_LIST } from '../src/config.js';
import { GUN_GAME_WEAPONS } from '../src/gun_game.js';
import { MSG } from '../src/network/protocol.js';
import { createReloadVisual, updateReloadVisual } from '../src/reload_visual.js';
import { createWeaponIconDataURL } from '../src/textures.js';
import { mountMenu } from './fake_menu_dom.js';
import { connect, deliver, idleInput, match, place, player, sentOf } from './fake_party_game.js';

const IDS = ['p90', 'dmr', 'lmg', 'auto_shotgun', 'double_barrel', 'm4'];
const FIELDS = ['slot', 'name', 'shortName', 'rpm', 'damage', 'pellets', 'headshotMultiplier', 'magSize', 'reloadTime',
  'maxRange', 'automatic', 'spread', 'adsSpread', 'adsFov', 'moveSpeedMult', 'burstCount', 'burstDelay', 'soundProfile',
  'summary'];
const TABLE = {
  p90: [54, 'P90', 'P90', 750, 12, 1, 1.5, 50, 2.1, 80, true, 0.018, 0.008, 60, 1.03, undefined, undefined, 'smg',
    '750 RPM · 12 dano · 50'],
  dmr: [55, 'Fuzil de Precisão DMR', 'DMR', 150, 47, 1, 1.8, 10, 2.2, 140, false, 0.02, 0.001, 40, 0.93, undefined,
    undefined, 'rifle', 'Semiautomática · 47 corpo · 85 HS · 10'],
  lmg: [56, 'Metralhadora LMG', 'LMG', 520, 19, 1, 1.5, 100, 4, 120, true, 0.026, 0.01, 56, 0.82, undefined, undefined,
    'ak47', '520 RPM · 19 dano · 100 · Pesada'],
  auto_shotgun: [57, 'Escopeta Automática', 'DOZE AUTO', 170, 12, 8, 1.25, 10, 2.6, 34, true, 0.095, 0.07, 60, 0.9,
    undefined, undefined, 'shotgun', 'Automática · 8x12 dano · 10'],
  double_barrel: [58, 'Espingarda de Dois Canos', 'DOIS CANOS', 60, 14, 8, 1.25, 2, 2.3, 38, false, 0.085, 0.06, 60,
    0.95, 2, 0.2, 'shotgun', '2 tiros seguidos por clique · 8x14 cada · 2'],
  m4: [59, 'M4 Carabina', 'M4', 460, 29, 1, 1.6, 30, 1.9, 125, true, 0.005, 0.001, 52, 0.95, undefined, undefined,
    'rifle', '460 RPM · 29 dano · Muito precisa · 30'],
};
const RELOAD_KINDS = {
  p90: 'magazine', dmr: 'rifle_magazine', lmg: 'belt', auto_shotgun: 'magazine', double_barrel: 'shell',
  m4: 'magazine',
};

// ---- Silhueta e ícone (antes do menu: o ícone fica em cache) ----

// Canvas falso: o "PNG" é a silhueta, um caractere por pixel pintado ou vazio.
function silhouetteCanvas() {
  const canvas = { width: 0, height: 0 };
  let mask = null;
  const pixels = () => (mask ??= Array(canvas.width * canvas.height).fill('.'));
  const context = {
    fillRect(x, y, w, h) {
      for (let row = Math.max(0, y); row < Math.min(canvas.height, y + h); row++) {
        for (let col = Math.max(0, x); col < Math.min(canvas.width, x + w); col++) pixels()[row * canvas.width + col] = '#';
      }
    },
  };
  canvas.getContext = () => context;
  canvas.toDataURL = () => pixels().join('');
  return canvas;
}

function silhouettes(t, ids) {
  const previous = globalThis.document;
  globalThis.document = { createElement: () => silhouetteCanvas() };
  t.after(() => { globalThis.document = previous; });
  return Object.fromEntries(ids.map((id) => [id, createWeaponIconDataURL(id)]));
}

test('T-28 comp. 2: cada arma tem silhueta 64x36 própria, fora do desenho padrão e diferente de todas', (t) => {
  const others = WEAPON_LIST.map((weapon) => weapon.id);
  const art = silhouettes(t, [...new Set([...others, ...IDS, 'arma_sem_desenho'])]);
  for (const id of IDS) {
    assert.equal(art[id].length, 64 * 36, id);
    assert.ok(art[id].includes('#'), `${id} sem desenho`);
    assert.notEqual(art[id], art.arma_sem_desenho, `${id} no desenho padrão`);
    const twins = Object.keys(art).filter((other) => other !== id && art[other] === art[id]);
    assert.deepEqual(twins, [], id);
  }
});

// ---- Valores e arsenal ----

for (const id of IDS) {
  test(`T-28 comp. 1: ${id} tem os valores da tabela`, () => {
    assert.ok(WEAPONS[id], 'arma existe');
    assert.equal(WEAPONS[id].id, id);
    assert.deepEqual(Object.fromEntries(FIELDS.map((key) => [key, WEAPONS[id][key]])),
      Object.fromEntries(FIELDS.map((key, i) => [key, TABLE[id][i]])));
  });
}

test('T-28 comp. 1: as seis são primárias e entram na lista depois das primárias atuais', () => {
  const list = WEAPON_LIST.map((weapon) => weapon.id);
  for (const id of IDS) {
    assert.equal(WEAPON_CATEGORIES.primary.filter((other) => other === id).length, 1, id);
    assert.ok(WEAPON_CATEGORIES.primary.indexOf(id) > WEAPON_CATEGORIES.primary.indexOf('railgun'), id);
    assert.ok(list.indexOf(id) > list.indexOf('railgun') && list.indexOf(id) < list.indexOf('shorty'), id);
    assert.deepEqual([WEAPON_CATEGORIES.secondary.includes(id), WEAPON_CATEGORIES.melee.includes(id)], [false, false], id);
  }
});

test('T-28 comp. 1: cada arma é escolhida no arsenal do menu, na categoria primária', (t) => {
  const menu = mountMenu(t);
  for (const id of IDS) {
    menu.$('#btn-open-weapon-select').click();
    menu.$('[data-start-cat="primary"]').click();
    menu.$(`[data-start-weapon="${id}"]`).click();
    menu.$('#btn-create').click();
    assert.equal(menu.ui.selectedLoadout.primary, id);
  }
});

test('T-28 Nunca: nenhum id nem slot se repete no arsenal', () => {
  const ids = WEAPON_LIST.map((weapon) => weapon.id);
  assert.deepEqual(ids.filter((id, i) => ids.indexOf(id) !== i), []);
  for (const id of IDS) {
    assert.deepEqual(WEAPON_LIST.filter((weapon) => weapon.slot === TABLE[id][0]).map((weapon) => weapon.id), [id]);
  }
});

test('T-28 Nunca: o Gun Game continua com as mesmas 15 armas, na mesma ordem', () => {
  assert.deepEqual([...GUN_GAME_WEAPONS], [
    'minigun', 'bazooka', 'railgun', 'sniper', 'ak47', 'm4a1', 'shotgun', 'crossbow',
    'flamethrower', 'smg', 'grenade_launcher', 'deagle', 'uzi', 'pistol9mm', 'knife',
  ]);
});

// ---- Precisão e dano ----

const SPREADS = ['spread', 'adsSpread'];

test('T-28 comp. 7: a M4 dá mais dano por tiro que a M4A1 Silenciada', () => {
  assert.ok(WEAPONS.m4.damage > WEAPONS.m4a1.damage);
});

test('T-28 comp. 7: a M4 abre menos que toda outra arma automática de bala, com e sem mira', () => {
  const rivals = WEAPON_LIST.filter((weapon) => weapon.id !== 'm4' && weapon.automatic && !weapon.melee &&
    !weapon.explosive && !weapon.isFlamethrower && !weapon.isGrenadeLauncher);
  assert.ok(['ak47', 'm4a1', 'smg'].every((id) => rivals.includes(WEAPONS[id])));
  for (const key of SPREADS) {
    assert.deepEqual(rivals.filter((weapon) => !(WEAPONS.m4[key] < weapon[key])).map((weapon) => weapon.id), [], key);
  }
});

test('T-28 comp. 8: a AK-47 abre mais que a P90, a LMG e a M4, com e sem mira', () => {
  for (const id of ['p90', 'lmg', 'm4']) {
    for (const key of SPREADS) assert.ok(WEAPONS.ak47[key] > WEAPONS[id][key], `${id} ${key}`);
  }
});

// ---- Recarga ----

for (const id of IDS) {
  test(`T-28 comp. 6: ${id} mostra a peça de recarga no meio da recarga e a esconde fora dela`, () => {
    const visual = createReloadVisual(id, 0xffccaa);
    assert.equal(visual?.userData.kind, RELOAD_KINDS[id]);
    updateReloadVisual(visual, 0.5, true);
    assert.equal(visual.visible, true);
    updateReloadVisual(visual, 0.5, false);
    assert.equal(visual.visible, false);
  });
}

// ---- Partida: host "a" e convidado "b" ----

const FRAME = 1 / 64;

// Leva ao host o que o convidado mandou desde a última vez, e devolve a resposta.
function relay(host, guest) {
  for (const { msg } of guest.outbox.splice(0)) host.game._onEventMessage(guest.id, msg);
  deliver(host, guest);
}

// Quadros só de quem atira; o relógio do outro anda junto.
function hold(t, host, shooter, fire, seconds) {
  const other = shooter === host ? t.guest : host;
  shooter.game.input.getMoveInput = () => ({ ...idleInput(), fire });
  for (let i = 0; i < Math.round(seconds / FRAME); i++) {
    other.game._gameTimeMs += FRAME * 1000;
    shooter.game._fixedUpdate(FRAME);
    if (shooter !== host) relay(host, shooter);
  }
}

function click(t, host, shooter, seconds) {
  hold(t, host, shooter, true, FRAME);
  hold(t, host, shooter, false, seconds - FRAME);
}

// Equipa pela troca do arsenal. O alvo fica 3 m à frente, abaixo do olho: acerto no corpo.
async function armed(t, weaponId, shooterId) {
  t.mock.method(Math, 'random', () => 0.5);
  const host = await match(t, { ids: ['a', 'c'] });
  const guest = await connect(t, host, 'b');
  t.guest = guest;
  const shooter = shooterId === 'a' ? host : guest;
  shooter.game._requestWeaponSwitch('primary', weaponId);
  relay(host, guest);
  place(host, 'c', 30, 30);
  const targetId = shooterId === 'a' ? 'b' : 'a';
  for (const peer of [host, guest]) {
    place(peer, shooterId, 0, 0);
    place(peer, targetId, 0, -3, 0.5);
  }
  const target = player(shooter, targetId).meshGroup;
  target.position.set(0, 0.5, -3);
  target.updateMatrixWorld(true);
  hold(t, host, shooter, false, 0.3);
  host.outbox.length = 0;
  const shots = () => sentOf(host, MSG.SHOT).filter((msg) => msg.shooterId === shooterId);
  return { host, guest, shooter, shots, targetId };
}

for (const id of IDS) {
  for (const [role, shooterId] of [['host', 'a'], ['convidado', 'b']]) {
    test(`T-28 comp. 3: o ${role} equipa ${id}, atira e causa dano`, async (t) => {
      const { host, shooter, shots, targetId } = await armed(t, id, shooterId);
      assert.deepEqual([shooter.game.weapon.config.id, player(host, shooterId).weaponId], [id, id]);
      click(t, host, shooter, 0.1);
      assert.equal(shots().length, 1);
      assert.equal(shots()[0].pellets.length, TABLE[id][5]);
      assert.ok(player(host, targetId).health < 100, 'sem dano');
    });
  }
}

for (const [role, shooterId] of [['host', 'a'], ['convidado', 'b']]) {
  test(`T-28 comp. 4: um clique do ${role} dá 2 tiros com 0,2 s entre eles e esvazia o pente`, async (t) => {
    const { host, shooter, shots } = await armed(t, 'double_barrel', shooterId);
    click(t, host, shooter, 0.18);
    assert.deepEqual([shots().length, shooter.game.weapon.ammo], [1, 1]);
    hold(t, host, shooter, false, 0.05);
    assert.deepEqual([shots().length, shooter.game.weapon.ammo], [2, 0]);
  });

  test(`T-28 comp. 4: outro clique do ${role} não atira até a recarga`, async (t) => {
    const { host, shooter, shots } = await armed(t, 'double_barrel', shooterId);
    click(t, host, shooter, 1.05);
    assert.deepEqual([shots().length, shooter.game.weapon.ammo, shooter.game.weapon.reloading], [2, 0, true]);
    click(t, host, shooter, 0.9);
    click(t, host, shooter, 0.3);
    assert.equal(shots().length, 2);
  });

  test(`T-28 comp. 4: depois de recarregar, o ${role} atira 2 de novo`, async (t) => {
    const { host, shooter, shots } = await armed(t, 'double_barrel', shooterId);
    click(t, host, shooter, 1.05);
    hold(t, host, shooter, false, 1.6);
    assert.deepEqual([shooter.game.weapon.ammo, shooter.game.weapon.reloading], [2, false]);
    click(t, host, shooter, 0.3);
    assert.equal(shots().length, 4);
  });
}

for (const id of ['m4', 'p90', 'lmg', 'auto_shotgun']) {
  test(`T-28 comp. 5: ${id} atira sem parar com o gatilho preso`, async (t) => {
    const { host, shooter, shots } = await armed(t, id, 'b');
    hold(t, host, shooter, true, 1.5);
    assert.ok(shots().length >= 4, `${shots().length} tiros`);
  });
}

// [arma, tiros por clique, espera até o próximo clique: a Dois Canos precisa recarregar].
for (const [id, perClick, wait] of [['dmr', 1, 0.1], ['double_barrel', 2, 2.5]]) {
  test(`T-28 comp. 5: ${id} pede um clique por disparo`, async (t) => {
    const { host, shooter, shots } = await armed(t, id, 'b');
    hold(t, host, shooter, true, 1.5);
    assert.equal(shots().length, perClick);
    hold(t, host, shooter, false, wait);
    click(t, host, shooter, 0.4);
    assert.equal(shots().length, perClick * 2);
  });
}

// ---- O host confere cadência e pente ----

// O convidado b manda o tiro pronto; o host aceita quando o repassa.
async function gunner(t, weaponId) {
  const host = await match(t);
  player(host, 'b').setWeaponModel(weaponId);
  return (afterMs) => {
    host.game._gameTimeMs += afterMs;
    const before = sentOf(host, MSG.SHOT).length;
    host.game._handleIncomingShot('b', { type: MSG.SHOT, weaponId, origin: { x: 0, y: 1, z: 0 }, pellets: [] });
    return sentOf(host, MSG.SHOT).length > before;
  };
}

// [arma, intervalo mínimo que o host aceita em ms]: 75% de 60/rpm.
for (const [id, minimum] of [['p90', 60], ['dmr', 300], ['lmg', 87], ['auto_shotgun', 265], ['m4', 98]]) {
  test(`T-28 comp. 3: o host recusa ${id} antes de ${minimum} ms e aceita depois`, async (t) => {
    const fire = await gunner(t, id);
    assert.equal(fire(0), true);
    assert.equal(fire(minimum - 2), false);
    assert.equal(fire(3), true);
  });
}

// [arma, intervalo da cadência em ms, pente, recarga aceita pelo host em ms]: 90% de reloadTime.
for (const [id, interval, magSize, reload] of [['p90', 80, 50, 1890], ['dmr', 400, 10, 1980], ['lmg', 116, 100, 3600],
  ['auto_shotgun', 353, 10, 2340], ['m4', 131, 30, 1710]]) {
  test(`T-28 comp. 3: o host aceita ${magSize} tiros de ${id} e só o seguinte depois da recarga`, async (t) => {
    const fire = await gunner(t, id);
    assert.deepEqual(Array.from({ length: magSize }, () => fire(interval)), Array(magSize).fill(true));
    assert.equal(fire(interval), false, 'pente vazio');
    assert.equal(fire(reload), true, 'depois da recarga');
  });
}

test('T-28 comp. 4: o host aceita o par da double_barrel e recusa o 3º tiro sem recarga', async (t) => {
  const fire = await gunner(t, 'double_barrel');
  assert.deepEqual([0, 200].map(fire), [true, true]);
  assert.equal(fire(800), false, 'pente vazio');
  assert.equal(fire(1270), true, '2070 ms depois do 2º');
});
