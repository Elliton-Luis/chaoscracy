# Task 09: mísseis duas vezes mais rápidos

## Objetivo e porquê
Pedido do usuário: "faça o missel ser 2x mais rapido independente da arma, incluindo os morteiros". São as quatro armas de míssil: Bazuca, RPG-7, Morteiro Pesado e Pistola Morteiro. As outras armas de projétil não mudam. Depois, o usuário pediu: "deixe da bazua igual o da rpg". Por isso a Bazuca vai a 84, e não a 48.

## Valores
| Arma | Campo | Antes | Agora |
|---|---|---|---|
| `bazooka` | `projectileSpeed` | 24 | 84 |
| `rpg` | `projectileSpeed` | 42 | 84 |
| `heavy_mortar` | `projectileSpeed` / `projectileGravity` / `minFloorBounceVy` / `projectileLifetime` | 24 / 12.5 / 7.2 / 12 | 48 / 50 / 14.4 / 6 |
| `mortar_pistol` | `projectileSpeed` / `projectileGravity` / `projectileLifetime` | 26 / 13.5 / 3.2 | 52 / 54 / 1.6 |

Nos morteiros, a gravidade fica 4 vezes maior. Assim o projétil faz o mesmo arco, com o mesmo alcance, na metade do tempo. Só com a velocidade em dobro, o alcance ficaria 4 vezes maior e sairia do mapa.

## Decisão: passos menores em `World.stepRockets`
O jogo confere acertos uma vez por passo de 1/60 s. O contato direto exige o projétil a 0,55 m ou menos do jogador. A 84 m/s, o passo tem 1,4 m, e o foguete atravessa o jogador. Por isso, cada projétil divide o passo em partes iguais de no máximo 0,75 m. O limite de 0,75 m mantém em uma parte só as armas que não mudam.

O corpo do laço atual vai para um método que avança um projétil por uma parte e devolve a detonação ou `null`. O laço para na primeira detonação. O acerto só é conferido depois da parede e do movimento, como antes. Conferir antes de mover acertaria quem está atrás de uma parede fina ou ao lado da boca da arma.

## Comportamentos
1. As quatro armas têm os valores da tabela. Nenhuma outra arma muda.
2. Um foguete do RPG ou da Bazuca, a 84 m/s, com a linha de tiro no centro de um jogador, acerta em cheio, com o jogador de 0,2 m a 1,6 m da saída do tiro e também longe (testes em passos de 0,1 m).
3. Os morteiros caem no mesmo ponto de antes, com diferença de até 5%, na metade do tempo.
4. O Morteiro Pesado quica na mesma altura de antes, com diferença de até 10%.
5. A explosão por aproximação dos morteiros continua igual. O dano a 3 m e a 1 m não muda.
6. Um projétil detona uma vez só, mesmo quando o passo tem várias partes.
7. `r.age` avança `dt` por passo, e não `dt` por parte.
8. Um projétil até 45 m/s anda em uma parte só, com o resultado de hoje.

## Nunca
- Nunca um projétil atravessa jogador, chefe, caçador ou parede por causa da velocidade.
- Nunca muda dano, raio, cadência, munição ou recarga.

## Onde
`src/config.js`, `src/odd_weapons.js` e `src/world.js`. Testes novos em `tests/missile_speed.test.js`. Os testes antigos que fixam 24, 42 ou a gravidade antiga mudam para os valores novos, sem perder o que provam.
