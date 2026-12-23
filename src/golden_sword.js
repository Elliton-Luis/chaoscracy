// Lasca de Ouro: desenho, dano em área por distância, regras do host e efeito do Estouro Dourado.
import { MSG } from './network/protocol.js';
import { hasLineOfSight } from './physics.js';
import { areAllies } from './teams.js';

const CHEST_HEIGHT = 0.85;
// Folga para o atraso da rede entre dois golpes comuns.
const SWING_TOLERANCE = 0.75;
const BURST_TOLERANCE_MS = 300;
const RING_SEGMENTS = 24;
const RING_LIFT = 0.15;
const RING_SECONDS = 0.45;
const SHARD_POINTS = 8;
const BRIGHT_GOLD = 0xffe08a;

// Lascas do gume: posição e profundidade de cada coluna, todas de tamanhos diferentes.
const NOTCHES = [[26, [1, 2]], [32, [1, 3, 3, 2]], [41, [1]], [46, [2, 5, 4]]];
const notchDepth = (x) => {
  const [start, depths] = NOTCHES.find(([first, list]) => x >= first && x < first + list.length) ?? [0, []];
  return depths[x - start] ?? 0;
};

// Arte 64×36, ponta para a direita: a mesma serve ao modelo 3D e ao ícone.
export function drawGoldenSword(paint) {
  paint(1, 15, 3, 7, '#1c1c20');
  paint(3, 16, 14, 5, '#141416');
  for (const x of [5, 9, 13]) paint(x, 16, 2, 5, '#222226');
  // Guarda: placa curta de seis lados.
  paint(17, 13, 1, 11, '#a8791a');
  paint(18, 10, 3, 17, '#c9961f');
  paint(21, 13, 1, 11, '#a8791a');
  paint(19, 16, 1, 5, '#141416');
  for (let x = 22; x <= 61; x++) {
    // Depois da coluna 51 o gume sobe: a ponta é cortada em diagonal.
    const bottom = Math.min(24, 24 - (x - 51)) - notchDepth(x);
    paint(x, 12, 1, bottom - 11, '#f2c14e');
    paint(x, bottom, 1, 1, '#fff3c4');
  }
  paint(22, 12, 40, 2, '#c9961f');
  paint(23, 17, 30, 1, '#ffe08a');
}

export function goldenBurstDamage(skill, distance) {
  if (distance > skill.radius) return 0;
  return Math.round(skill.damage - (skill.damage - skill.edgeDamage) * (distance / skill.radius));
}

export function findGoldenBurstVictims(skill, attacker, players, colliders) {
  const victims = [];
  for (const player of players.values()) {
    if (player === attacker || !player.alive || areAllies(attacker, player)) continue;
    const distance = Math.hypot(player.x - attacker.x, player.y - attacker.y, player.z - attacker.z);
    if (distance > skill.radius || !hasLineOfSight(attacker.x, attacker.y + CHEST_HEIGHT, attacker.z,
      player.x, player.y + CHEST_HEIGHT, player.z, colliders)) continue;
    victims.push({ player, distance });
  }
  return victims;
}

// A proteção de nascimento não conta como acerto.
export const countsAsHit = (player) => !(player.spawnProtectionTimer > 0);

export function findGoldenBurstHits(skill, attacker, players, colliders) {
  return findGoldenBurstVictims(skill, attacker, players, colliders).map(({ player }) => ({
    victimId: player.id, isBackstab: false, isHead: false, point: { x: player.x, y: player.y + 1.1, z: player.z },
  }));
}

export const isGoldenBurstReady = (game, attacker, cfg) =>
  (attacker.oddSkillReady.get(cfg.id) ?? 0) - BURST_TOLERANCE_MS <= game._gameTimeMs;

// A espera que vale é a do host: quem usou o poder recebe a conta dele.
export function reportGoldenCooldown(game, attacker, cfg) {
  const cooldownMs = Math.max(0, (attacker.oddSkillReady.get(cfg.id) ?? 0) - game._gameTimeMs);
  const event = { type: MSG.WEAPON_EFFECT, kind: 'skill_cooldown', playerId: attacker.id, weaponId: cfg.id, cooldownMs };
  if (attacker === game.localPlayer) game._applyWeaponEffect(event);
  else game.net.sendEvent(attacker.id, event);
}

// Só o host, antes de repassar o golpe do convidado aos outros.
export function admitGoldenStrike(game, attacker, cfg, isSkill) {
  const startled = attacker.oddStatus.startle > game._gameTimeMs;
  if (!isSkill) return !startled && acceptGoldenSwing(game, attacker, cfg);
  if (!startled && isGoldenBurstReady(game, attacker, cfg)) return true;
  reportGoldenCooldown(game, attacker, cfg);
  return false;
}

// Só o host: acha os alvos e calcula o dano, sem usar nada que o convidado mandou.
export function resolveGoldenBurst(game, attacker, cfg, strikeId) {
  if (!isGoldenBurstReady(game, attacker, cfg)) return;
  const victims = findGoldenBurstVictims(cfg.skill, attacker, game.players, game.world.getColliders());
  const landed = victims.some(({ player }) => countsAsHit(player));
  const seconds = landed ? cfg.skill.cooldown : cfg.skill.missCooldown;
  attacker.oddSkillReady.set(cfg.id, game._gameTimeMs + seconds * 1000);
  reportGoldenCooldown(game, attacker, cfg);
  for (const { player, distance } of victims) {
    const damage = goldenBurstDamage(cfg.skill, distance);
    game._hostProcessHit(attacker.id, player.id, damage, false, false, cfg.id, null, strikeId);
  }
}

function acceptGoldenSwing(game, attacker, cfg) {
  const key = `${cfg.id}:swing`;
  if ((attacker.oddSkillReady.get(key) ?? 0) > game._gameTimeMs) return false;
  attacker.oddSkillReady.set(key, game._gameTimeMs + (60_000 / cfg.rpm) * SWING_TOLERANCE);
  return true;
}

export function spawnGoldenBurst(world, center, skill) {
  const y = center.y + RING_LIFT;
  const at = (turn, radius) => ({
    x: center.x + Math.cos(turn * Math.PI * 2) * radius, y, z: center.z + Math.sin(turn * Math.PI * 2) * radius,
  });
  for (let i = 0; i < RING_SEGMENTS; i++) {
    const from = i / RING_SEGMENTS;
    world.addTracer(at(from, skill.radius), at(from + 1 / RING_SEGMENTS, skill.radius), skill.color, RING_SECONDS, 60);
  }
  for (let i = 0; i < SHARD_POINTS; i++) {
    world.addImpactSparks(at(i / SHARD_POINTS, skill.radius * 0.7), { x: 0, y: 1, z: 0 }, skill.color, 6);
  }
  world.addImpactSparks({ x: center.x, y, z: center.z }, { x: 0, y: 1, z: 0 }, BRIGHT_GOLD, 18);
}
