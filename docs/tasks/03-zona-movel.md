# Task 03: Zona Móvel

## Objetivo e porquê
Criar um objetivo em que os jogadores disputam uma área que muda de lugar. O pedido do usuário foi "adicione tudo isso", e a análise sugeriu a Zona Móvel. Ela obriga os jogadores a circular e usa os cantos vazios dos mapas.

## Decisões da task
- O identificador é `zone`, com o rótulo "Zona Móvel" e a coluna "Pontos". Ele vale nas três salas.
- Quem está sozinho na zona ganha 1 ponto por segundo. Com dois ou mais, ninguém pontua. Eliminação não dá ponto.
- A zona tem 3,5 m de raio e muda a cada 45 s. O próximo lugar aparece 10 s antes.
- O host sorteia os lugares e envia a posição. Alternativa descartada: uma lista fixa por mapa, que pede manutenção a cada mapa novo.

## Reaproveitar
- O caminho pronto de `src/objective_controller.js`, `objective_state`, `WELCOME`, HUD, placar e tela final.
- `buildCollidersFromMap` de `src/physics.js` e o padrão de `src/leader_marker.js`.

## Onde cada peça vai
- `src/zone_round.js`: as constantes, `findZoneSpots` e `ZoneRound`. Sem Three.js.
- `src/zone_marker.js`: o visual da zona.
- `src/match_objectives.js`, `src/objective_controller.js`, `src/world.js`, `src/game.js`, `index.html`, `README.md`: as ligações.

## Interface fixa
```js
ZONE_RADIUS = 3.5; ZONE_MOVE_MS = 45_000; ZONE_WARNING_MS = 10_000; ZONE_FIRST_MS = 5_000;
findZoneSpots(mapData) // => [{ x, y: 0, z }]
new ZoneRound(spots, random = Math.random)
  .addPlayer(id) .removePlayer(id) .score(id) // como LeaderHuntRound
  .recordKill()        // => false
  .step(players, now)  // Map de jogadores e ms do jogo => true se o estado mudou
  .snapshot(now)       // => { objective: 'zone', scores, leaderId: null, winnerId: null,
                       //      zone, next, holderId, contested, movesInMs }
```
`zone` e `next` são `{ x, y, z }` ou `null`. `movesInMs` é o tempo até a próxima mudança, no instante do `snapshot`. O estado inicial de cada máquina tem `zone`, `next` e `holderId` nulos, `contested` falso e `movesInMs` igual a `ZONE_FIRST_MS`.

## Comportamentos
### Lugares
1. `findZoneSpots` devolve só pontos no chão, com o círculo de 3,5 m livre de obstáculo com colisão, rampa, buraco e árvore. O círculo fica inteiro dentro do mapa.
2. Todo ponto fica a 8 m ou mais de cada nascimento. Um jogador chega a pé até ele a partir de todos os nascimentos.
3. Cada mapa de partida tem 8 pontos ou mais. A busca leva menos de 200 ms por mapa e roda só no host, uma vez por partida.

### Rodada
4. A primeira zona aparece 5 s depois do primeiro `step`. Antes disso, `zone` é `null` e ninguém pontua.
5. A zona muda 45 s depois de aparecer. O lugar novo fica a 20 m ou mais do atual; se não houver ponto assim, vale o mais distante.
6. Nos últimos 10 s, `next` mostra o lugar novo. A zona muda exatamente para ele. Fora desse aviso, `next` é `null`.
7. Está na zona o jogador vivo, que não é boneco, a até 3,5 m do centro na horizontal, com `y` entre -0,5 e 3 acima do chão da zona.
8. Um jogador sozinho é o `holderId`. Ele ganha 1 ponto a cada segundo completo e seguido. Sair, morrer, ser disputado ou a mudança da zona zera a fração de segundo.
9. Com dois ou mais na zona, `contested` é `true`, `holderId` é `null` e ninguém pontua.
10. `step` devolve `true` quando muda placar, `holderId`, `contested`, `zone` ou `next`; senão, devolve `false`. Um salto de tempo de vários segundos dá todos os pontos devidos. O host publica só quando o resultado é `true`, e também quando alguém entra ou sai.

### Tela
11. A zona mostra um anel no chão e uma coluna translúcida, e um losango visível através das paredes. Cores: branco vazia, verde com você, vermelho com outro jogador, amarelo disputada. O lugar seguinte mostra só uma coluna branca mais fraca.
12. O visual some sem zona, ao sair da partida e na votação de mapa da revanche. São no máximo 4 draw calls a mais, e nenhum objeto do Three.js nasce por quadro.
13. O HUD usa o selo atual. Os textos são `📍 Zona em 5 s`, `📍 Zona livre · 32 m · muda em 40 s · 7 pts`, `📍 Você domina · muda em 40 s · 7 pts`, `📍 Ana domina · 32 m · muda em 40 s · 7 pts` e `📍 Zona disputada · 32 m · muda em 40 s · 7 pts`. Os pontos são os do jogador local. O tempo desce na tela sem mensagem nova e para durante a votação de regras.
14. O menu, o lobby, o placar e a tela final mostram "Zona Móvel" e a coluna "Pontos". `rankMatchPlayers` ordena por `objectiveScore`. O tempo da partida decide o fim; o vencedor aparece como `Ana (42 pontos · 5 kills)`.

## Nunca
- Nunca um cliente muda o placar ou o lugar da zona.
- Nunca a zona aparece em lugar fechado, sobre buraco ou no estande de teste.
- Nunca mudar o comportamento de `deathmatch`, `ctf`, `gungame` e `leader_hunt`.

## Corridas em par
| Par | Resultado |
|---|---|
| A zona muda e o segundo se completa no mesmo `step` | O ponto conta; depois a zona muda |
| Quem domina sai da sala | A zona fica livre; os pontos dele saem |
| Quem domina morre no mesmo passo em que outro entra | O outro começa um segundo novo |
| Alguém entra no meio da partida | Recebe zona, aviso e placar em `WELCOME` |
| A votação de regras abre com alguém na zona | O tempo do jogo para; a contagem segue depois |

## Não mexer
Os arquivos de teste que já existem, a física, os mapas, `FlagRound`, `GunGameRound` e `LeaderHuntRound`.

## Cuidados
- `_gameTimeMs` de cada máquina começa em um valor diferente. O cliente usa `movesInMs` com o próprio relógio, a partir de quando recebe a mensagem.
- `publish` e `WELCOME` precisam de um `movesInMs` atual. O `WELCOME` não pode levar o número antigo da última publicação.
- Atualize o texto do HUD no máximo uma vez por segundo ou quando ele muda.
