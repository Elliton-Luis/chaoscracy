# Task 27: a Besta acerta quando passa bem perto

## Objetivo e porquê
Pedido do usuário, 2026-12-25: "o crossbow tá bem ruim, ele nunca acerta, aumente a area de acerto, se ele estiver proximo o suficiente ele vai acertar, se passar bem perto".

## Decisões da task
- O tiro da Besta acerta na hora, em linha reta. Se a linha passa a até 0,5 m do corpo de um rival, o tiro acerta o corpo dele.
- Acerto de raspão nunca conta como cabeça. A cabeça continua exigindo a mira certa.

## Onde cada peça vai
- `src/config.js`: `nearMissRadius: 0.5` só em `crossbow`. O `summary` diz também "acerta de raspão".
- `src/near_miss.js` (novo): a regra, sem Three.js.
- `src/game.js`: `_performLocalShot` chama a regra depois de `performHitscan` e antes do traço, das faíscas e da mensagem `SHOT`.

## Reaproveitar
`hasLineOfSight` de `src/physics.js`, `areAllies` de `src/teams.js`, `World.getColliders()` e `PLAYER.RADIUS`.

## Interface fixa
```js
// src/near_miss.js
applyNearMiss(pellet, { origin, shooter, players, colliders, nearMissRadius }) // => o mesmo pellet, ou um pellet novo com o acerto
```
- `pellet` é um resultado de `performHitscan`. O tiro vai de `origin` até `pellet.hitPoint`.
- `players` é um `Map` de jogadores. O corpo é a linha vertical de `y + 0,3` a `y + 1,5`, com raio `PLAYER.RADIUS` (0,3 m).
- A distância é a menor entre o segmento do tiro e essa linha vertical, menos 0,3.

## Comportamentos
1. Se o tiro não acertou jogador e passa a `nearMissRadius` ou menos do corpo de um rival, o pellet novo tem: `hitPlayerId` do rival, `isHead` false, `hitZone` `'body'`, `hitNormal` null, `hitRocketId` null, `hitPoint` no ponto do corpo mais próximo do tiro e `distance` da origem até esse ponto.
2. A 0,49 m o tiro acerta. A 0,51 m o tiro erra e o pellet volta igual.
3. Se o pellet já tem `hitPlayerId` ou `hitRocketId`, ele volta igual. Um tiro na cabeça continua na cabeça.
4. Com dois rivais ao alcance, vale o mais próximo da origem ao longo do tiro.
5. O tiro para na parede: um rival atrás do ponto onde o tiro parou só conta se o fim do tiro também está a `nearMissRadius` do corpo e se há linha de visão.
6. Sem linha de visão livre entre a origem e o centro do corpo, não há acerto.
7. Não contam: quem atirou, aliado, jogador morto e rival atrás da origem. Boneco de treino conta.
8. O host aplica o dano pela mesma conta do acerto no corpo. O convidado que atira envia o pellet já com o acerto.
9. Sem `nearMissRadius`, ou com 0, o pellet volta igual.
10. Se o tiro quicou (`pellet.bouncePoints` com 1 ponto ou mais, na regra "Sinuca de Bala"), o pellet volta igual: a reta da origem até o fim não é o caminho real.

## Nunca
- Nunca outra arma ganha acerto de raspão.
- Nunca o tiro acerta através de parede.
- Nunca a função altera o pellet recebido.

## Testes
`tests/near_miss.test.js` (novo).
