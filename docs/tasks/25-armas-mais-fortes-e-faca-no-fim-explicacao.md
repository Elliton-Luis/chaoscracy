# Task 25: explicação das armas mais fortes e da faca no fim

A Carabina Relâmpago, o Lança-Chamas e a Besta ficam mais fortes. No Gun Game, a faca é só a última arma.

## As armas (`src/config.js`)
| Arma | Antes | Agora |
|---|---|---|
| Carabina Relâmpago | 22 de dano, 110 tiros por minuto, pente de 8, recarga de 1,95 s, saltos de 14 e 8 | 34 de dano, 190 tiros por minuto, pente de 12, recarga de 1,5 s, saltos de 22 e 14 |
| Lança-Chamas | 7 de dano | 11 de dano |
| Besta | 45 no corpo, 105 na cabeça, recarga de 1,35 s | 65 no corpo, 130 na cabeça, recarga de 0,85 s |

O tiro da Carabina e da Besta já acertava na hora. Por isso a velocidade nova vem da cadência e da recarga.

## A faca (`src/gun_game.js` e `src/objective_controller.js`)
- **Antes:** todos tinham a faca o tempo todo, e a vítima dela voltava uma arma.
- **Agora:** a faca é a 15ª arma, e ninguém volta uma arma.

```js
return !this.limitsWeapons || weaponId === this.currentWeapon(playerId);
```
No Gun Game, o host aceita só a arma atual. Nos outros modos, a linha aceita qualquer arma.

```js
if (weaponId !== this.weaponFor(attackerId)) return false;
```
Só a eliminação com a arma atual conta. A arma muda a cada avanço, e por isso um disparo que elimina duas pessoas avança uma arma só.

## O que saiu
O código da volta de arma e o número do golpe (`strikeId`), que só serviam à regra antiga.

## Sobra algo solto? Abre brecha?
Não há brecha nova: o host continua a conferir a arma, a cadência e a recarga.
Um risco não foi medido: com a internet instável, o host pode recusar uma flecha da Besta, porque a folga da recarga caiu para 92 ms.
