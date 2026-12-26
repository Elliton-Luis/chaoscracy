# Task 26: explicação do dano e da velocidade das armas

Quase todas as armas dão mais dano, os mísseis voam 10% mais devagar e os projéteis de efeito voam 50% mais rápido.

## O problema
O usuário achou a Carabina Relâmpago inútil, o Morteiro Pesado forte demais e as outras armas fracas.

## O que mudou (`src/config.js` e `src/odd_weapons.js`)
| Arma | Antes | Agora |
|---|---|---|
| Carabina Relâmpago | 190 tiros/min, um clique por tiro | 367 tiros/min, com o gatilho preso |
| Morteiro Pesado | raio 9 m, 145 de dano | raio 7 m, 125 de dano |
| AK-47 | 22 de dano, abertura 0,014 | 34 de dano, abertura 0,028 |
| M4A1 Silenciada | 20 de dano | 26 de dano |
| Escopeta e Shorty | 22 e 24 por projétil | 26 e 29, com o cone 30% mais fechado |
| Pistola Rajada | 20 por tiro | 26 por tiro |
| Guarda-Chuva | salto de 10,5 m/s, velocidade 1,06 | salto de 14 m/s, velocidade 1,25 |
| Bazuca e RPG-7 | 84 m/s | 75,6 m/s |

As outras armas com dano recebem 13%. A Pistola Morteiro e as granadas de mão não mudam.

```js
projectileSpeed: 43.2,    // 48 × 0,9
projectileGravity: 40.5,  // 50 × 0,81: o tiro do Morteiro Pesado faz o mesmo arco, mais devagar
```

## Escolhas
- Nos projéteis de efeito, a duração cai na proporção em que a velocidade sobe. Assim o alcance em linha reta não muda.
- O ferimento do Cortador de Pizza era um 6 fixo em `src/game.js`. Ele virou o campo `skill.bleedDamage`, com 7.

## Sobra algo solto?
- A explosão do Lançador de Recursão não recebe os 13%, porque ela usa os mesmos valores da granada de mão. Só o impacto direto sobe, de 30 para 34.
- A Carabina continua com 34 de dano, como o usuário escolheu.

## Abre brecha?
Não. O host continua a calcular o dano e a conferir a cadência.
