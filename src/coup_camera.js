// Câmera de quem espera a próxima rodada do Golpe de Estado.
import { PLAYER } from './config.js';
import { hasLineOfSight } from './physics.js';

const FOLLOW_DISTANCES = [3.6, 2.4, 1.4, 0.4];
const FOLLOW_HEIGHT = 2.3;
const HEAD_HEIGHT = 1.6;

function follow(game, camera, ally) {
  const colliders = game.world.getColliders();
  const spot = (back) => [ally.x + Math.sin(ally.yaw) * back, ally.y + FOLLOW_HEIGHT, ally.z + Math.cos(ally.yaw) * back];
  const back = FOLLOW_DISTANCES.find(
    (value) => hasLineOfSight(ally.x, ally.y + HEAD_HEIGHT, ally.z, ...spot(value), colliders)) ?? 0;
  camera.position.set(...spot(back));
  camera.rotation.set(-0.22, ally.yaw, 0);
  game.audio?.setListener?.(camera.position, ally.yaw);
}

function stayAtDeath({ localPlayer }, camera) {
  camera.position.set(localPlayer.x, localPlayer.y + PLAYER.EYE_HEIGHT, localPlayer.z);
  camera.rotation.set(Math.min(0, localPlayer.pitch ?? 0), localPlayer.yaw ?? 0, 0);
}

// Terceira pessoa atrás do aliado vivo; sem aliado, o Interferidor instalado; sem ele, o lugar da morte.
export function placeSpectatorCamera(game, camera) {
  const team = game.localPlayer?.teamId;
  const ally = game.teamState?.members
    .filter(([id, memberTeam]) => memberTeam === team && id !== game.localPlayer.id)
    .map(([id]) => game.players.get(id))
    .find((player) => player?.alive);
  if (ally) {
    follow(game, camera, ally);
    return;
  }
  const armed = game.coupState?.armedAt;
  if (!armed) {
    stayAtDeath(game, camera);
    return;
  }
  camera.position.set(armed.x, armed.y + 4, armed.z + 4);
  camera.rotation.set(-Math.PI / 4, 0, 0);
}
