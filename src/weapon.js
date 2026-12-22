// Lógica de arma e disparo hitscan com THREE.Raycaster.
// Otimizada para zero alocação extra de vetores por pellet e espalhamento em cone circular real.
// Não conhece a camada de rede.

import * as THREE from 'three';

const raycaster = new THREE.Raycaster();
const _dir = new THREE.Vector3();
const _right = new THREE.Vector3();
const _up = new THREE.Vector3();
const _worldUp = new THREE.Vector3(0, 1, 0);
const _altUp = new THREE.Vector3(1, 0, 0);
const _normalMatrix = new THREE.Matrix3();
const _worldNormal = new THREE.Vector3();
const _assistPos = new THREE.Vector3();
const _assistBest = new THREE.Vector3();

export class Weapon {
  constructor(weaponConfig) {
    this.ammoByWeapon = new Map();
    this.remainingByWeapon = new Map();
    this.infiniteAmmo = false;
    this.setWeapon(weaponConfig, true);
  }

  setWeapon(weaponConfig, resetAmmo = false) {
    if (resetAmmo) {
      this.ammoByWeapon.clear();
      this.remainingByWeapon.clear();
    }
    if (this.config && !resetAmmo) {
      this.ammoByWeapon.set(this.config.id, this.ammo);
    }

    this.config = weaponConfig;
    if (resetAmmo || !this.ammoByWeapon.has(weaponConfig.id)) {
      this.ammo = Math.min(weaponConfig.magSize, this.remainingAmmo);
      this.ammoByWeapon.set(weaponConfig.id, this.ammo);
    } else {
      this.ammo = this.ammoByWeapon.get(weaponConfig.id);
    }

    this.fireCooldown = 0.15;
    this.reloading = false;
    this.reloadTimer = 0;
    this._wasTriggerHeld = false;
  }

  get fireInterval() {
    return 60 / this.config.rpm;
  }

  get reloadDuration() {
    return this.config.reloadTime;
  }

  reset() {
    this.ammoByWeapon.clear();
    this.remainingByWeapon.clear();
    this.ammo = Math.min(this.config.magSize, this.remainingAmmo);
    this.ammoByWeapon.set(this.config.id, this.ammo);
    this.fireCooldown = 0;
    this.reloading = false;
    this.reloadTimer = 0;
    this._wasTriggerHeld = false;
  }

  update(dt) {
    if (this.fireCooldown > 0) {
      this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    }

    if (this.reloading) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) {
        this.reloading = false;
        this.reloadTimer = 0;
        this.ammo = Math.min(this.config.magSize, this.remainingAmmo);
        this.ammoByWeapon.set(this.config.id, this.ammo);
        return { reloadFinished: true };
      }
    }

    return { reloadFinished: false };
  }

  startReload() {
    if ((this.config.melee && !this.config.usesBattery) || this.config.isCloak || this.hasInfiniteAmmo || this.remainingAmmo <= this.ammo) return false;
    if (this.reloading || this.ammo >= this.config.magSize) {
      return false;
    }
    this.reloading = true;
    this.reloadTimer = this.reloadDuration;
    return true;
  }

  setInfiniteAmmo(active) {
    this.infiniteAmmo = active;
    if (this.hasInfiniteAmmo) {
      this.reloading = false;
      this.reloadTimer = 0;
    }
  }

  get hudAmmo() {
    return this.hasInfiniteAmmo ? '∞' : this.ammo;
  }

  get hasInfiniteAmmo() {
    return this.infiniteAmmo;
  }

  get remainingAmmo() {
    return this.remainingByWeapon.get(this.config.id) ?? this.config.totalAmmo ?? Infinity;
  }

  get hudReserve() {
    return this.hasInfiniteAmmo || this.config.totalAmmo == null ? '∞' : this.remainingAmmo - this.ammo;
  }

  tryFire(triggerHeld) {
    const justPressed = triggerHeld && !this._wasTriggerHeld;
    this._wasTriggerHeld = triggerHeld;

    if (!triggerHeld) return { fired: false };
    if (!this.config.automatic && !justPressed) return { fired: false };
    if (this.reloading || this.fireCooldown > 0) return { fired: false };

    if ((this.config.melee && !this.config.usesBattery) || this.config.isCloak || this.hasInfiniteAmmo) {
      this.fireCooldown = this.fireInterval;
      return { fired: true, autoReload: false };
    }

    if (this.ammo <= 0) {
      const startedReload = this.startReload();
      return { fired: false, empty: true, startedReload };
    }

    this.ammo -= 1;
    if (this.config.totalAmmo != null) {
      this.remainingByWeapon.set(this.config.id, this.remainingAmmo - 1);
    }
    this.ammoByWeapon.set(this.config.id, this.ammo);
    this.fireCooldown = this.fireInterval;

    return {
      fired: true,
      autoReload: this.ammo === 0 ? this.startReload() : false,
    };
  }

  // Retorna lista de impactos hitscan (com normal da parede, headshot e interceptação de mísseis no ar)
  performHitscan(origin, baseDirection, worldMeshes, playerMeshes, isAiming = false, rocketMeshes = [], reflectedRange = null,
    bouncesLeft = this.config.ricochetBounces ?? 0) {
    const pelletCount = reflectedRange === null ? (this.config.pellets ?? 1) : 1;
    const maxRange = reflectedRange ?? this.config.maxRange;
    const baseSpread = reflectedRange !== null ? 0 : isAiming && this.config.adsSpread !== undefined
      ? this.config.adsSpread
      : (this.config.spread ?? 0);
    const results = [];

    // Base ortonormal perpendicular à mira para espalhamento circular real (cone)
    const refUp = Math.abs(baseDirection.y) > 0.98 ? _altUp : _worldUp;
    _right.crossVectors(baseDirection, refUp).normalize();
    _up.crossVectors(_right, baseDirection).normalize();

    for (let i = 0; i < pelletCount; i++) {
      _dir.copy(baseDirection).normalize();

      if (baseSpread > 0) {
        // Para escopeta (múltiplos pellets), distribui em anel + centro para cobrir bem a área
        let angle;
        let radius;
        if (pelletCount > 1) {
          angle = (i / pelletCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
          radius = i === 0 ? Math.random() * baseSpread * 0.35 : baseSpread * (0.45 + Math.random() * 0.55);
        } else {
          angle = Math.random() * Math.PI * 2;
          radius = Math.sqrt(Math.random()) * baseSpread;
        }
        _dir.addScaledVector(_right, Math.cos(angle) * radius);
        _dir.addScaledVector(_up, Math.sin(angle) * radius);
        _dir.normalize();
      }

      raycaster.set(origin, _dir);
      raycaster.near = 0.05;
      raycaster.far = maxRange;

      const worldCandidates = typeof worldMeshes?.queryRay === 'function'
        ? worldMeshes.queryRay(origin, _dir, maxRange)
        : worldMeshes;
      const worldHits = raycaster.intersectObjects(worldCandidates, false);
      const closestWorldHit = worldHits.length > 0 ? worldHits[0] : null;
      const closestWorldDist = closestWorldHit ? closestWorldHit.distance : maxRange;

      const playerHits = playerMeshes.length > 0 ? raycaster.intersectObjects(playerMeshes, false) : [];
      const closestPlayerHit = playerHits.length > 0 ? playerHits[0] : null;
      const closestPlayerDist = closestPlayerHit ? closestPlayerHit.distance : Infinity;

      const rocketHits = rocketMeshes.length > 0 ? raycaster.intersectObjects(rocketMeshes, false) : [];
      const closestRocketHit = rocketHits.length > 0 ? rocketHits[0] : null;
      const closestRocketDist = closestRocketHit ? closestRocketHit.distance : Infinity;

      if (closestRocketHit && closestRocketDist < closestWorldDist && closestRocketDist < closestPlayerDist) {
        results.push({
          hitPoint: {
            x: closestRocketHit.point.x,
            y: closestRocketHit.point.y,
            z: closestRocketHit.point.z,
          },
          hitNormal: null,
          hitPlayerId: null,
          hitRocketId: closestRocketHit.object.userData.rocketId ?? null,
          isHead: false,
          hitZone: null,
          distance: closestRocketDist,
        });
      } else if (this.config.penetration && playerHits.length > 0 && closestPlayerDist < closestWorldDist) {
        // Sniper vara jogadores em linha até atingir a parede atrás!
        const piercedPlayers = [];
        const seen = new Set();
        for (const h of playerHits) {
          if (h.distance >= closestWorldDist) break;
          const pid = h.object.userData.playerId;
          if (!pid || seen.has(pid)) continue;
          seen.add(pid);
          piercedPlayers.push({
            playerId: pid,
            isHead: Boolean(h.object.userData.isHead),
            hitZone: h.object.userData.hitZone || (h.object.userData.isHead ? 'head' : 'body'),
            distance: h.distance,
            point: { x: h.point.x, y: h.point.y, z: h.point.z },
          });
          if (piercedPlayers.length >= 2) break;
        }

        let hitNormal = null;
        let endPoint;
        if (closestWorldHit) {
          endPoint = { x: closestWorldHit.point.x, y: closestWorldHit.point.y, z: closestWorldHit.point.z };
          if (closestWorldHit.face) {
            _normalMatrix.getNormalMatrix(closestWorldHit.object.matrixWorld);
            _worldNormal.copy(closestWorldHit.face.normal).applyMatrix3(_normalMatrix).normalize();
            hitNormal = { x: _worldNormal.x, y: _worldNormal.y, z: _worldNormal.z };
          }
        } else {
          endPoint = {
            x: origin.x + _dir.x * this.config.maxRange,
            y: origin.y + _dir.y * this.config.maxRange,
            z: origin.z + _dir.z * this.config.maxRange,
          };
        }

        const first = piercedPlayers[0];
        results.push({
          hitPoint: endPoint,
          hitNormal,
          hitPlayerId: first.playerId,
          hitRocketId: null,
          isHead: first.isHead,
          hitZone: first.hitZone,
          distance: first.distance,
          piercedPlayers,
        });
      } else if (closestPlayerHit && closestPlayerDist < closestWorldDist) {
        results.push({
          hitPoint: {
            x: closestPlayerHit.point.x,
            y: closestPlayerHit.point.y,
            z: closestPlayerHit.point.z,
          },
          hitNormal: null,
          hitPlayerId: closestPlayerHit.object.userData.playerId ?? null,
          hitRocketId: null,
          isHead: Boolean(closestPlayerHit.object.userData.isHead),
          hitZone: closestPlayerHit.object.userData.hitZone || (closestPlayerHit.object.userData.isHead ? 'head' : 'body'),
          distance: closestPlayerDist,
        });
      } else if (closestWorldHit) {
        let hitNormal = null;
        if (closestWorldHit.face) {
          _normalMatrix.getNormalMatrix(closestWorldHit.object.matrixWorld);
          _worldNormal.copy(closestWorldHit.face.normal).applyMatrix3(_normalMatrix).normalize();
          hitNormal = { x: _worldNormal.x, y: _worldNormal.y, z: _worldNormal.z };
        }
        if (bouncesLeft > 0 && hitNormal && maxRange - closestWorldDist > 0.12) {
          const direction = _dir.clone().reflect(_worldNormal);
          const bouncePoint = closestWorldHit.point;
          const nextOrigin = bouncePoint.clone().addScaledVector(direction, 0.06);
          const assist = this.config.ricochetAimAssist ?? 0;
          if (assist > 0 && playerMeshes.length > 0) {
            let bestDot = 0.92;
            let found = false;
            for (const pm of playerMeshes) {
              if (pm.userData?.isHead) continue;
              pm.getWorldPosition(_assistPos);
              _assistPos.sub(nextOrigin);
              const d = _assistPos.length();
              if (d < 0.2 || d > maxRange - closestWorldDist) continue;
              _assistPos.divideScalar(d);
              const dot = direction.dot(_assistPos);
              if (dot > bestDot) {
                bestDot = dot;
                _assistBest.copy(_assistPos);
                found = true;
              }
            }
            if (found) {
              direction.lerp(_assistBest, assist).normalize();
            }
          }
          const [next] = this.performHitscan(nextOrigin, direction, worldMeshes, playerMeshes, isAiming, rocketMeshes,
            maxRange - closestWorldDist - 0.06, bouncesLeft - 1);
          const travelled = closestWorldDist + 0.06;
          results.push({ ...next, bouncePoints: [bouncePoint, ...(next.bouncePoints ?? [])], distance: next.distance + travelled,
            ...(next.piercedPlayers ? { piercedPlayers: next.piercedPlayers.map((p) => ({ ...p, distance: p.distance + travelled })) } : {}) });
          continue;
        }
        results.push({
          hitPoint: {
            x: closestWorldHit.point.x,
            y: closestWorldHit.point.y,
            z: closestWorldHit.point.z,
          },
          hitNormal,
          hitPlayerId: null,
          hitRocketId: null,
          isHead: false,
          hitZone: null,
          distance: closestWorldDist,
        });
      } else {
        results.push({
          hitPoint: {
            x: origin.x + _dir.x * maxRange,
            y: origin.y + _dir.y * maxRange,
            z: origin.z + _dir.z * maxRange,
          },
          hitNormal: null,
          hitPlayerId: null,
          hitRocketId: null,
          isHead: false,
          hitZone: null,
          distance: maxRange,
        });
      }
    }

    return results;
  }
}
