// Vazio sob os percursos; as três largadas (z = 20,5) ficam em chão firme.
// Os dois recortes até z = 16 apanham quem salta para trás das primeiras lajes.
export const PRACTICE_VOID = [
  { minX: -50, maxX: 50, minZ: 22, maxZ: 50 },
  { minX: -6.5, maxX: 0.5, minZ: 16, maxZ: 22 },
  { minX: 22.6, maxX: 26.5, minZ: 16, maxZ: 22 },
];

// Cada laje é [x, topo, z, lado]. Cada percurso ocupa a sua faixa de x.
// Passeio em S: lajes largas, sobe e desce, trave longa e deque com arco.
const HARBOR_PADS = [
  [-16, 0.24, 20.5, 2.8], [-16, 0.45, 26, 2.6], [-19, 0.65, 31, 2.6], [-23.5, 0.85, 32, 3.2],
  [-28.5, 1.05, 31.5, 2.4], [-33, 0.85, 33, 2.4], [-34, 0.65, 38, 3.4], [-26, 0.65, 38, 2.2],
  [-21.5, 0.9, 37, 2.2], [-17, 1.15, 39, 2.6], [-15.5, 0.9, 43.5, 3.4], [-19.5, 0.7, 46.5, 2.2],
  [-24, 0.95, 47, 2.6], [-28.5, 1.25, 46, 2.6], [-33, 1.75, 46.5, 4.5],
];

// Torre: zigue-zague até a base e uma volta em espiral em torno do pilar, até o topo dele.
const TOWER_PADS = [
  [-8, 0.24, 20.5, 2.8], [-6, 0.6, 25, 2.4], [-2, 0.9, 28.5, 1.8], [-5.5, 1.2, 33, 2.4],
  [-4.5, 1.35, 37.5, 2], [-1, 1.5, 41.5, 1.8], [0.6, 1.95, 46, 2.4], [4.8, 2.4, 48.2, 1.8],
  [9.5, 2.85, 47.6, 2.4], [12.6, 3.3, 43.9, 1.8], [12.6, 3.75, 39.1, 2.4], [9.5, 4.2, 35.4, 1.8],
  [4.8, 4.65, 34.6, 2.4], [0.6, 5.1, 37, 1.8], [1.2, 5.55, 41.5, 2], [6, 6, 41.5, 4],
];

// Desfiladeiro: lajes estreitas, pilares no caminho, trave fina, salto longo e mirante.
const CANYON_PADS = [
  [21, 0.24, 20.5, 2.8], [21, 0.7, 25.8, 1.6], [24.5, 1.2, 29.5, 1.6], [21.5, 1.7, 33.5, 1.4],
  [24, 2.2, 38, 2.2], [22, 2.2, 43.5, 2], [26.5, 2.6, 46, 1.4], [34.5, 2.6, 46, 2],
  [38.5, 2.1, 43, 1.6], [42.5, 1.6, 39.5, 1.6], [45.5, 1.6, 42, 3.6], [45.5, 1.6, 34.8, 2.2],
  [41, 2.2, 33, 1.8], [36.5, 2.9, 33.8, 1.6], [33, 3.6, 37.2, 1.6], [34, 4.3, 42, 1.8],
  [37, 5, 38.5, 5],
];

const CHECKPOINTS = [0, 4, 8, 12];

// Os ids parkour_east e parkour_west continuam para não perder medalhas.
export const PRACTICE_COURSES = [
  { id: 'parkour_east', name: 'Percurso Fácil', color: 0x22d3ee, checkpoints: CHECKPOINTS, pads: HARBOR_PADS },
  { id: 'parkour_west', name: 'Percurso Médio', color: 0xfbbf24, checkpoints: CHECKPOINTS, pads: TOWER_PADS },
  { id: 'parkour_hard', name: 'Percurso Difícil', color: 0xc084fc, checkpoints: CHECKPOINTS, pads: CANYON_PADS },
];

export const PRACTICE_ACHIEVEMENTS = {
  parkour_east: { title: 'Percurso Fácil', text: 'Concluiu o percurso fácil sem a Minigun na mão.', hint: 'Parkour fácil · sem Minigun na chegada', art: 'parkour', color: '#67e8f9' },
  parkour_west: { title: 'Percurso Médio', text: 'Concluiu o percurso médio sem a Minigun na mão.', hint: 'Parkour médio · sem Minigun na chegada', art: 'parkour', color: '#fbbf24' },
  parkour_hard: { title: 'Percurso Difícil', text: 'Concluiu o percurso difícil sem a Minigun na mão.', hint: 'Parkour difícil · sem Minigun na chegada', art: 'parkour', color: '#c084fc' },
  long_shot: { title: 'De Outra Cidade', text: 'Acertou um alvo a pelo menos 35 metros.', hint: 'Acerte um alvo a 35 m', art: 'shot', color: '#fca5a5' },
  moving_shot: { title: 'Mira no Movimento', text: 'Acertou um bot em movimento a pelo menos 20 metros.', hint: 'Acerte um bot móvel a 20 m', art: 'shot', color: '#a7f3d0' },
  prism_shot: { title: 'Geometria Aplicada', text: 'Acertou um alvo com a Prisma depois de dois ricochetes ou mais.', hint: 'Prisma · acerte após 2 ricochetes', art: 'prism', color: '#c4b5fd' },
};

const PROFILE_KEY = 'arena97_practice_achievements_v1';

export function practiceCourseObstacles() {
  return PRACTICE_COURSES.flatMap(({ pads, color }) => pads.map(([x, top, z, size], i) => {
    const h = i === 0 ? top : 0.4;
    return { x, y: top - h / 2, z, w: size, d: size, h, mat: 'concrete', paint: color };
  }));
}

export class PracticeChallenges {
  constructor(storage) {
    this.storage = storage;
    this.unlocked = new Set();
    try {
      const ids = JSON.parse(storage?.getItem(PROFILE_KEY) ?? '[]');
      if (Array.isArray(ids)) for (const id of ids) if (Object.hasOwn(PRACTICE_ACHIEVEMENTS, id)) this.unlocked.add(id);
    } catch { /* Continua com o progresso da sessão se o storage estiver indisponível. */ }
    this.resetCourse();
  }

  resetCourse() {
    this.course = null;
    this.checkpoints = 0;
    this.savedPad = -1;
    this.blocked = false;
  }

  retryFromCheckpoint() {
    if (!this.course || this.savedPad < 0) return null;
    const { pads } = this.course;
    const [x, y, z] = pads[this.savedPad];
    const [nx, , nz] = pads[this.savedPad + 1];
    this.checkpoints = this.savedPad + 1;
    this.blocked = false;
    return { x, y, z, yaw: Math.atan2(x - nx, z - nz) };
  }

  unlock(id) {
    if (this.unlocked.has(id)) return null;
    this.unlocked.add(id);
    try { this.storage?.setItem(PROFILE_KEY, JSON.stringify([...this.unlocked])); } catch { /* Storage opcional. */ }
    return id;
  }

  step(player, weaponId) {
    if (!player.alive) { this.resetCourse(); return null; }
    if (!player.grounded) return null;
    const onPad = ([x, y, z, size]) => Math.abs(player.y - y) < 0.2 &&
      Math.abs(player.x - x) <= size / 2 + 0.1 && Math.abs(player.z - z) <= size / 2 + 0.1;
    const start = PRACTICE_COURSES.find(({ pads }) => onPad(pads[0]));
    if (start) {
      this.course = start;
      this.checkpoints = 1;
      this.savedPad = 0;
      this.blocked = false;
      return null;
    }
    if (player.y < 0.16) this.resetCourse();
    if (!this.course || !onPad(this.course.pads[this.checkpoints])) return null;
    const finish = this.checkpoints === this.course.pads.length - 1;
    if (!finish) {
      if (this.course.checkpoints.includes(this.checkpoints)) this.savedPad = this.checkpoints;
      this.checkpoints++;
      return null;
    }
    if (weaponId === 'minigun') { this.blocked = true; return null; }
    const id = this.unlock(this.course.id);
    this.resetCourse();
    return id;
  }

  get courseHint() {
    if (this.blocked) return 'Troque da Minigun para outra arma na bandeira.';
    if (!this.course) return 'Parkour: pórtico azul da praça. Ciano fácil, dourado médio, roxo difícil.';
    return `${this.course.name} · ${this.checkpoints}/${this.course.pads.length} · checkpoint ${this.savedPad + 1}`;
  }

  recordShot({ distance, movingBot, weaponId, bounces }) {
    const earned = [];
    if (distance >= 35) earned.push(this.unlock('long_shot'));
    if (movingBot && distance >= 20) earned.push(this.unlock('moving_shot'));
    if (weaponId === 'prism_pistol' && bounces >= 2) earned.push(this.unlock('prism_shot'));
    return earned.filter(Boolean);
  }
}
