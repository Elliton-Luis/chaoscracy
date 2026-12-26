# Task 27: explicação do acerto de raspão da Besta

A Besta acerta o corpo do rival quando o tiro passa a até 0,5 m dele.

## O problema
O tiro da Besta é uma linha fina e tem 1 flecha por recarga. Quem errava por pouco perdia o tiro.

## Como fica (`src/near_miss.js`, chamado em `src/game.js`)
```js
if (!nearMissRadius || pellet.hitPlayerId || pellet.hitRocketId || pellet.bouncePoints?.length) return pellet;
```
Só a Besta tem `nearMissRadius`. Um tiro que já acertou, ou que quicou na parede, não muda.

```js
if (player.id === shooter.id || !player.alive || areAllies(shooter, player)) continue;
```
O próprio atirador, os mortos e os aliados não contam.

```js
if (closest.along <= 0 || closest.distanceToBody > nearMissRadius) continue; // atrás da origem, ou longe demais
```
Depois, `hasLineOfSight` recusa o rival atrás de parede. Se dois rivais estão ao alcance, vale o que o tiro alcança primeiro.

## Escolhas
- A regra fica num arquivo próprio, sem Three.js. `src/weapon.js` não conhece times, e por isso a regra não cabe lá.
- O raspão conta como corpo, nunca como cabeça.

## Abre brecha?
Não abre uma nova. O convidado já dizia ao host quem ele acertou, em todas as armas de tiro.
