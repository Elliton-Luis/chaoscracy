# Task 25: três armas mais fortes e a faca só no fim do Gun Game

## Objetivo e porquê
Pedido do usuário, 2026-12-23: "Melhore a arma de raio, ela tá muito fraca, faça ela ser mais rapida e dar mais dano, aumente o dano do lança chamas, tire a faca ela só deve ser o ultimo item ou aparecer só a cada 3 armas, aumente o dano do crossbow e a sua velocidade".

## Decisões da task
- A "arma de raio" é a Carabina Relâmpago (`arc_carbine`). A Railgun e a Pistola de Plasma não mudam.
- O tiro da Carabina e da Besta acerta na hora. "Mais rápida" vale para a cadência, a recarga e o risco do tiro na tela.
- O usuário deu duas opções para a faca. Vale a primeira: ela é só a última arma do Gun Game. Alternativa descartada: a faca a cada 3 armas, porque aumenta a partida de 15 para 19 armas.
- Sem a faca antes do fim, a regra "a vítima da faca volta uma arma" perde o sentido e sai do jogo.
- Esta task substitui os comportamentos 7, 8 e 10 da task 02 no que fala da faca.

## Valores (`src/config.js`)
| Arma | Campo | Antes | Agora |
|---|---|---|---|
| `arc_carbine` | `damage` | 22 | 34 |
| `arc_carbine` | `chain.damage` | [14, 8] | [22, 14] |
| `arc_carbine` | `rpm` | 110 | 190 |
| `arc_carbine` | `magSize` | 8 | 12 |
| `arc_carbine` | `reloadTime` | 1.95 | 1.5 |
| `arc_carbine` | `tracerSpeed` | 165 | 260 |
| `flamethrower` | `damage` | 7 | 11 |
| `crossbow` | `damage` | 45 | 65 |
| `crossbow` | `headshotDamage` | 105 | 130 |
| `crossbow` | `rpm` | 42 | 70 |
| `crossbow` | `reloadTime` | 1.35 | 0.85 |

Atualize o `summary` da Carabina, do Lança-Chamas e da Besta, e os comentários que citam os números antigos. O `summary` da Carabina diz o dano: 34.

## Comportamentos
1. A Carabina elimina com 3 tiros no corpo, a qualquer distância. O raio salta para até 2 inimigos, com 22 e 14 de dano, e continua sem atingir aliados.
2. A Besta elimina com 2 tiros no corpo de perto, e com 1 na cabeça a qualquer distância.
3. O host usa os mesmos valores para aceitar a cadência dos convidados.
4. No Gun Game, a ordem continua com 15 armas, e a faca é só a última.
5. Antes da última arma, o host recusa troca, golpe e arremesso com a faca. Uma eliminação com a faca antes da última arma não muda o placar.
6. Quem tem 14 armas concluídas recebe a faca na mão. A eliminação com ela leva a 15 e vence. A vítima não perde arma.
7. Nenhuma eliminação faz uma pessoa voltar uma arma.
8. As teclas 1, 2 e 3 e a roda do mouse mantêm a arma atual. Elas não enviam pedido de troca se a arma já está na mão.
9. Uma eliminação com a arma atual avança uma arma só, também quando um disparo elimina duas pessoas.
10. O `README.md` descreve a regra nova, nas linhas de teclas e do Gun Game.

## Nunca
- Nunca muda a faca nos outros modos, no treino, no arsenal ou na regra "Só na Faca".
- Nunca muda outra arma.
- Nunca sobra código da faca extra ou da volta de arma em `src/gun_game.js` e `src/objective_controller.js`.
