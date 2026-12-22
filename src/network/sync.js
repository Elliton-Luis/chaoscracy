// Interpolação de estados remotos e agendamento de envio a 30 Hz.
// Completamente independente de Three.js.

import { NETWORK } from '../config.js';

export class StateInterpolator {
  constructor(delayMs = NETWORK.INTERPOLATION_DELAY_MS, maxBuffer = NETWORK.MAX_SNAPSHOT_BUFFER) {
    this.delayMs = delayMs;
    this.maxBuffer = maxBuffer;
    this.buffers = new Map();
  }

  pushSnapshot(playerId, snapshot, nowMs = performance.now()) {
    let buf = this.buffers.get(playerId);
    if (!buf) {
      buf = [];
      this.buffers.set(playerId, buf);
    }

    buf.push({
      t: nowMs,
      x: snapshot.x,
      y: snapshot.y,
      z: snapshot.z,
      vx: snapshot.vx ?? 0,
      vy: snapshot.vy ?? 0,
      vz: snapshot.vz ?? 0,
      yaw: snapshot.yaw,
      pitch: snapshot.pitch,
      crouching: Boolean(snapshot.crouching),
      umbrellaOpen: Boolean(snapshot.umbrellaOpen),
      aiming: Boolean(snapshot.aiming),
    });

    if (buf.length > this.maxBuffer) {
      buf.splice(0, buf.length - this.maxBuffer);
    }
  }

  clearPlayer(playerId) {
    this.buffers.delete(playerId);
  }

  clearAll() {
    this.buffers.clear();
  }

  sample(playerId, nowMs = performance.now()) {
    const buf = this.buffers.get(playerId);
    if (!buf || buf.length === 0) return null;

    if (buf.length === 1) {
      return buf[0];
    }

    const renderTime = nowMs - this.delayMs;

    // Se renderTime ainda é anterior ao snapshot mais antigo
    if (renderTime <= buf[0].t) {
      return buf[0];
    }

    // Se renderTime está à frente do snapshot mais recente, extrapola levemente (até 100ms)
    const latest = buf[buf.length - 1];
    if (renderTime >= latest.t) {
      const extrapSec = Math.min(0.1, (renderTime - latest.t) / 1000);
      return {
        x: latest.x + latest.vx * extrapSec,
        y: latest.y + latest.vy * extrapSec,
        z: latest.z + latest.vz * extrapSec,
        vy: latest.vy,
        yaw: latest.yaw,
        pitch: latest.pitch,
        crouching: latest.crouching,
        umbrellaOpen: latest.umbrellaOpen,
        aiming: latest.aiming,
      };
    }

    // Encontra o par [a, b] que envolve renderTime
    for (let i = buf.length - 2; i >= 0; i--) {
      const a = buf[i];
      const b = buf[i + 1];
      if (renderTime >= a.t && renderTime <= b.t) {
        const span = Math.max(1, b.t - a.t);
        const alpha = (renderTime - a.t) / span;
        return {
          x: lerp(a.x, b.x, alpha),
          y: lerp(a.y, b.y, alpha),
          z: lerp(a.z, b.z, alpha),
          vx: b.vx,
          vy: b.vy || a.vy,
          vz: b.vz,
          yaw: lerpAngle(a.yaw, b.yaw, alpha),
          pitch: lerp(a.pitch, b.pitch, alpha),
          crouching: b.crouching,
          umbrellaOpen: (renderTime < b.t ? a : b).umbrellaOpen,
          aiming: b.aiming,
        };
      }
    }

    return latest;
  }
}

export class SyncScheduler {
  constructor(rateHz = NETWORK.SYNC_RATE_HZ) {
    this.interval = 1 / rateHz;
    this.accumulator = 0;
  }

  shouldSend(dt) {
    this.accumulator += dt;
    if (this.accumulator >= this.interval) {
      this.accumulator %= this.interval;
      return true;
    }
    return false;
  }

  reset() {
    this.accumulator = 0;
  }
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function lerpAngle(a, b, t) {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}
