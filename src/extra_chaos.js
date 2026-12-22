import { hasLineOfSight } from './physics.js';

const BLINK_HALF_PERIOD_MS = 1000;
const LOVE_RANGE = 14;
const LOVE_STOP_DISTANCE = 1.5;
const LOVE_PULL_SPEED = 3;
const LOVE_EYE_HEIGHT = 1.4;

const rule = (icon, accent, tag, name, description, effects) => ({ icon, accent, tag, name, description, effects });

export const EXTRA_CHAOS_RULES = {
  key_carousel: rule('🎠', '#fb7185', 'CAOS', 'Carrossel do WASD', 'Seu teclado gira 90° a cada 5s: frente, direita, trás, esquerda.', { rotateControls: true }),
  reverse_gear: rule('⏪', '#fde047', 'FÍSICA', 'Ré de Foguete', 'Andar de costas ou na diagonal para trás dá 2,2× de velocidade.', { reverseBoost: 2.2 }),
  double_jump: rule('👟', '#a3e635', 'FÍSICA', 'Chute no Ar', 'Solte e aperte pulo no ar para dar mais um salto antes de pousar.', { doubleJump: true }),
  dive: rule('🪨', '#94a3b8', 'FÍSICA', 'Modo Bigorna', 'Agachar no ar faz você despencar com 3,5× de gravidade.', { diveGravity: 3.5 }),
  cannonball_jump: rule('🏃', '#fb923c', 'FÍSICA', 'Salto de Canhão', 'Pular correndo dispara você na direção do movimento com o dobro da velocidade de corrida.', { sprintJumpLaunch: true }),

  personal_space: rule('🫂', '#f472b6', 'COMBATE', 'Abraço Mortal', 'A menos de 4m do rival, seus golpes e tiros causam 70% a mais de dano.', { closeDamage: 1.7 }),
  blood_debt: rule('🧾', '#fb7185', 'PERIGO', 'Boleto de Sangue', '25% do dano que você realmente causar a rivais volta para você.', { bloodDebt: true }),
  last_stand: rule('🫀', '#f43f5e', 'COMBATE', 'Raiva de Quase Morrer', 'Com 25 de vida ou menos, seus ataques contra rivais causam 2× de dano.', { lastStandDamage: 2 }),
  health_jackpot: rule('💰', '#fde047', 'COMBATE', 'Prêmio de Caçada', 'Eliminar um rival recupera toda a sua vida na hora.', { fullHealOnKill: true }),
  second_chance: rule('🃏', '#86efac', 'COMBATE', 'Não Era Minha Hora', 'Uma vez por vida, dano que zeraria sua barra deixa você com 1 HP.', { secondChance: true }),

  loudmouth: rule('📍', '#f9a8d4', 'ARMAS', 'Seu Tiro Te Dedura', 'Ao disparar ou arremessar uma granada, você fica marcado por 3s até através de paredes.', { traceShooter: true }),

  red_light: rule('🚦', '#f87171', 'PERIGO', 'Batatinha Frita 1, 2, 3', 'Luz vermelha? Parado! Quem se mexe perde vida.', { redLight: true }),
  musical_chairs: rule('🪑', '#fbbf24', 'CAOS', 'Dança das Cadeiras', 'A cada 20s, todo mundo troca de lugar com alguém.', { musicalChairs: true }),
  meteor_rain: rule('☄️', '#fb923c', 'PERIGO', 'Previsão: Meteoro', 'Caem meteoros do céu. Saia do círculo ou fique embaixo de um teto!', { meteorRain: true }),
  pinball: rule('🎱', '#34d399', 'ARMAS', 'Sinuca de Bala', 'Toda bala quica até 3 vezes nas paredes. Mire no canto!', { ricochet: 3 }),
  no_brakes: rule('🚌', '#facc15', 'PERIGO', 'Ônibus Sem Freio', 'Parou por 2s? Perde vida até voltar a correr.', { noBrakes: true }),
  dead_curse: rule('🪦', '#a78bfa', 'CAOS', 'Praga do Defunto', 'Quem mata leva uma praga sorteada do morto.', { deadCurse: true }),
  hot_potato: rule('🥔', '#d97706', 'PERIGO', 'Batata Quente', 'Alguém está com a bomba! Encoste em outro para passar antes que ela exploda.', { hotPotato: true }),
  love_magnet: rule('💘', '#f472b6', 'CAOS', 'Amor à Primeira Vista', 'Você é puxado para o jogador mais próximo que consegue ver.', { loveMagnet: true }),
  flappy_chicken: rule('🐔', '#fde68a', 'FÍSICA', 'Galinha Voadora', 'Aperte pulo no ar para bater asas, quantas vezes quiser.', { flapWings: true }),
};

export function isBlinkHidden(playerId, gameTimeMs, shownUntilMs = 0) {
  if (gameTimeMs < shownUntilMs) return false;
  let phase = 0;
  for (const char of String(playerId)) phase = (phase * 31 + char.charCodeAt(0)) % (BLINK_HALF_PERIOD_MS * 2);
  return Math.floor((gameTimeMs + phase) / BLINK_HALF_PERIOD_MS) % 2 === 1;
}

export function getRicochetLimit(weaponCfg, effects) {
  const own = weaponCfg.ricochetBounces ?? 0;
  const isInstantBullet = !(weaponCfg.melee || weaponCfg.isFlamethrower || weaponCfg.explosive || weaponCfg.isThrowingKnife ||
    weaponCfg.windImpulse || weaponCfg.utilityImpact || weaponCfg.isGrenadeLauncher || weaponCfg.isCloak);
  if (!effects.ricochet || !isInstantBullet) return own;
  return Math.max(own, (weaponCfg.pellets ?? 1) > 1 ? 1 : effects.ricochet);
}

// bouncePoints vem da rede: o que não é lista sai do tiro.
export function trimBouncePoints(pellet, limit) {
  if (pellet?.bouncePoints === undefined) return pellet;
  const { bouncePoints, ...rest } = pellet;
  return Array.isArray(bouncePoints) ? { ...rest, bouncePoints: bouncePoints.slice(0, limit) } : rest;
}

export function getLovePull(self, players, colliders) {
  const pull = { pullX: 0, pullZ: 0 };
  if (!self.alive || self.spawnProtectionTimer > 0) return pull;
  let target = null;
  let best = LOVE_RANGE;
  for (const other of players) {
    if (other.id === self.id || !other.alive || other.spawnProtectionTimer > 0 || other.cloakInvisible) continue;
    const distance = Math.hypot(other.x - self.x, other.y - self.y, other.z - self.z);
    if (distance > best || !hasLineOfSight(self.x, self.y + LOVE_EYE_HEIGHT, self.z,
      other.x, other.y + LOVE_EYE_HEIGHT, other.z, colliders)) continue;
    target = other;
    best = distance;
  }
  if (!target || best <= LOVE_STOP_DISTANCE) return pull;
  const dx = target.x - self.x;
  const dz = target.z - self.z;
  const flat = Math.hypot(dx, dz);
  if (flat < 1e-6) return pull;
  return { pullX: (dx / flat) * LOVE_PULL_SPEED, pullZ: (dz / flat) * LOVE_PULL_SPEED };
}

export function adjustChaosMovement(input, effects, gameTimeMs) {
  if (effects.rotateControls) {
    const turn = Math.floor(gameTimeMs / 5000) % 4;
    const { moveX: x, moveZ: z } = input;
    if (turn === 1) { input.moveX = z; input.moveZ = -x; }
    else if (turn === 2) { input.moveX = -x; input.moveZ = -z; }
    else if (turn === 3) { input.moveX = -z; input.moveZ = x; }
  }
  if (effects.reverseBoost && input.moveZ < 0) input.speedMult *= effects.reverseBoost;
}

export function modifyChaosDamage(damage, effects, attacker, victim) {
  if (attacker && attacker !== victim) {
    if (effects.closeDamage && Math.hypot(attacker.x - victim.x, attacker.y - victim.y, attacker.z - victim.z) < 4) damage *= effects.closeDamage;
    if (effects.lastStandDamage && attacker.health <= 25) damage *= effects.lastStandDamage;
  }
  return damage * (effects.damage ?? 1);
}
