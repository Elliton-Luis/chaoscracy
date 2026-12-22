# Task 06: times, regra e rede

## Objetivo e porquê
Permitir partidas de 2x2 a 4x4 em Mata-mata, CTF e Zona Móvel. A sala começa com qualquer número de jogadores e distribui quem entra. Decisões do usuário em `00-plano-e-decisoes.md`, seção "Times e menu em abas". A tela fica para a task 07: nesta task, nenhum botão liga os times.

## Decisões da task
- O time é um número: `0` (o primeiro, com a cor do host) ou `1` (o oposto). `null` é sem time.
- Os pontos pertencem ao time. Quem sai ou muda de time deixa os pontos dele no time em que os fez.
- O bloqueio de fogo amigo cobre dano e efeito de arma com dano. Arma ou granada com dano 0 age em aliados como hoje (vento, cola, fumaça, flash, cura, Pé de Chumbo e Controle de Atalho). A Granada Gravitacional puxa o aliado, mas não dá dano.
- Só o host decide time, pontos e resultado.

## Reaproveitar
- `ObjectiveController` como modelo de ligação com o jogo, incluindo a criação no primeiro uso (`game.objective`), porque testes antigos montam `Game` sem o construtor.
- `FlagRound`, `ZoneRound`, `normalizeMatchObjective` e `shouldDetonateNear`.

## Onde cada peça vai
- `src/teams.js` (novo): cores, configuração, distribuição, pontos e resultado. Sem rede, tela nem Three.js.
- `src/team_controller.js` (novo): liga a regra ao jogo e à rede. Acesso por `game.teams`.
- `src/network/protocol.js`: `MSG.TEAM_STATE = 'team_state'` e `MSG.ROOM_FULL = 'room_full'`.
- `src/game.js`, `src/flag_mode.js`, `src/zone_round.js`, `src/zone_objective.js`, `src/proximity_fuse.js`, `src/player.js`: só as ligações.

## Interface fixa
```js
// src/teams.js
TEAM_COLORS // 8 itens { id, label, hue, hex }, em ordem de matiz, com passo de 45:
// red Vermelho 0, amber Âmbar 45, lime Lima 90, green Verde 135, cyan Ciano 180, blue Azul 225, purple Roxo 270, pink Rosa 315
DEFAULT_TEAM_COLOR = 'blue'; TEAM_SIZES = [2, 3, 4]; TEAM_OBJECTIVES = ['deathmatch', 'ctf', 'zone'];
oppositeTeamColor(colorId)               // 'blue' => 'amber'
normalizeTeamSettings(objective, raw)    // => { size, colorId } ou null
areAllies(playerA, playerB)              // dois jogadores diferentes com o mesmo teamId não nulo
new TeamMatch({ size, colorId })
  .isFull                 // true com 2 x size jogadores
  .join(id)               // => 0, 1 ou null se a sala está cheia; id repetido devolve o time atual
  .leave(id)
  .teamOf(id)             // => 0, 1 ou null
  .counts()               // => [n0, n1]
  .balance(id)            // id opcional => id de quem mudou de time, ou null
  .addPoints(playerId, points)  // soma no time do jogador => true se somou
  .lockCounts()           // guarda counts() uma vez; as próximas chamadas não mudam nada
  .restart()              // zera pontos e contagem guardada; mantém os jogadores
  .result()               // => { winnerTeam, points, lockedCounts, decidedBy }
  .snapshot()             // => { size, colorId, members: [[id, team], ...], points, lockedCounts }
```
- `hex` é um número. `members` segue a ordem de entrada. `lockedCounts` é `null` até `lockCounts`.
- `decidedBy` é `'points'`, `'fewer_players'` ou `'draw'`.
- `new FlagRound(home, { onPoints })` e `new ZoneRound(spots, random, { teamOf, onPoints })`. As opções podem faltar. `onPoints(playerId, points)` roda uma vez por passo que pontua, com o total de pontos do passo.
- `ZoneRound.snapshot()` ganha `holderTeam`: `0`, `1` ou `null`.
- `game._createRoom({ ..., teams })`, com `teams` igual a `{ size, colorId }` ou `null`. `game.teamState` guarda o último `snapshot()`, no host e no convidado, ou `null` sem times. `player.teamId` guarda o time.
- `LOBBY_STATE`, `LOBBY_TO_VOTE`, `MATCH_START`, `MAP_CHANGE` e `WELCOME` levam `teams: snapshot ou null`. `TEAM_STATE` leva `{ state }`. `MATCH_END` leva `teamResult`, igual a `result()` ou `null`.

## Comportamentos
### Configuração
1. `normalizeTeamSettings` devolve `null` se o objetivo não aceita times ou se `size` não é 2, 3 ou 4. Uma cor desconhecida vira `blue`. A sala FPS com `ctf` já virou `deathmatch` antes dessa chamada.
2. Os pares opostos são vermelho e ciano, âmbar e azul, lima e roxo, verde e rosa, nos dois sentidos.

### Distribuição
3. O host entra primeiro, no time 0. Quem entra vai para o time com menos jogadores. Com o mesmo número, vai para o time com menos pontos. Com pontos iguais, vai para o time 0.
4. A partida começa com 1 jogador ou mais. Um time vazio não impede nada.
5. Com `2 x size` jogadores na sala, o host responde `ROOM_FULL` a um novo `HELLO`, no lobby ou na partida, e não adiciona o jogador. O convidado chama `_leaveMatch()` e depois `ui.setMenuBusy(false, 'Sala cheia.', true)`. O host ignora voto de quem não está na sala, e a saída de um recusado não gera `PLAYER_LEFT`. Um `HELLO` repetido de um membro não recebe `ROOM_FULL`.
6. Na sala de espera, na votação de mapa e no começo de cada partida, uma diferença de 2 ou mais passa na hora para o time menor o último que entrou no time maior. Isso se repete até a diferença ser menor que 2.
7. Durante a partida, a mudança só acontece quando o último que entrou no time maior renasce, com a diferença ainda em 2 ou mais. `balance(id)` só muda esse jogador; sem `id`, vale o comportamento 6.
8. Quem muda de time vai para o fim da ordem de entrada. "Jogar Novamente" mantém os times: o host chama `restart()` e aplica o comportamento 6 antes de abrir a votação de mapa. `MAP_CHANGE` também é começo de partida: o host faz o mesmo antes de enviar. Toda mensagem leva o estado posterior ao equilíbrio.

### Pontos
9. Mata-mata: eliminar um rival dá 1 ponto ao time. Queda, suicídio e morte por monstro não dão ponto.
10. CTF: cada segundo de posse dá 1 ponto ao time do portador.
11. Zona Móvel: um time domina se só ele tem jogadores na zona. Ele ganha 1 ponto por segundo, com um ou com quatro jogadores. Cada aliado dentro da zona no passo em que o segundo se completa ganha 1 no placar individual.
12. A zona fica disputada só com os dois times dentro. A fração de segundo continua se um aliado sai e outro fica. Ela zera se o time perde o domínio, se há disputa ou se a zona muda. Sair da sala equivale a sair da zona. `holderId` é o aliado que está há mais tempo na zona, e `null` sem domínio. Esse tempo conta desde a entrada, com ou sem disputa, e recomeça se a zona muda; no empate, vale a ordem de `players`. `onPoints` recebe o `holderId` e os pontos do time, e não um valor por aliado.
13. Sem times, `FlagRound` e `ZoneRound` funcionam como antes e `holderTeam` é `null`.

### Fim
14. Quando o tempo restante chega a 60 s ou menos, o host chama `lockCounts` uma vez. Uma partida de 1 minuto guarda a contagem no primeiro passo do relógio, depois da votação de regras. Com `_matchEnded` verdadeiro, o host não chama `addPoints` nem `lockCounts`.
15. Vence quem tem mais pontos (`points`). Com pontos iguais, vence quem tinha menos jogadores em `lockedCounts` (`fewer_players`). Com contagens iguais, sem contagem guardada, ou se o time menor estava vazio, é empate (`draw`, `winnerTeam` nulo).
16. O placar individual continua na mensagem de fim, e cada jogador dela ganha `teamId`.

### Combate
17. Um aliado não recebe dano de tiro, golpe, explosão, fogo, corrente elétrica ou regra de caos causado por um aliado. Também não recebe marca, cegueira, levitação ou outro efeito que depende do acerto. A proteção de nascimento dele não quebra. Nada conta no placar. O acerto em aliado não cura (Modo Vampiro e Foice) e não gasta a defesa da frigideira. A corrente elétrica ignora aliados ao escolher o próximo alvo.
18. O dano em si mesmo continua, com foguete, granada e "Boleto de Sangue".
19. O morteiro não explode por aproximação de um aliado. O contato direto ainda explode, e fere os rivais perto.
20. O corpo do aliado age como o de um rival: para tiro comum e projétil, e o tiro perfurante o atravessa com a mesma redução.

### Rede
21. O host publica `TEAM_STATE` quando alguém entra, sai, muda de time, quando os pontos mudam ou quando a contagem é guardada. Fora da partida, `LOBBY_STATE` e `LOBBY_TO_VOTE` levam isso.
22. O convidado aplica `teamId` aos jogadores, seja qual for a ordem entre `TEAM_STATE`, `WELCOME` e `PLAYER_JOINED`.
23. `TEAM_STATE` também chega durante a votação de regras. Fora da partida, o convidado o ignora.
24. Sair da sala apaga o time. O Mapa de Teste e as salas sem times têm `teamState` nulo e `teamId` nulo.

## Nunca
- Nunca um convidado muda time, pontos ou contagem: o host ignora `TEAM_STATE`, `ROOM_FULL` e qualquer campo de time no `HELLO`.
- Nunca um time passa de `size` jogadores.
- Nunca um ponto some do time porque um jogador saiu ou mudou.
- Nunca Gun Game ou Caça ao Líder têm times.
- Nunca uma partida sem times muda de comportamento ou de placar.

## Corridas em par
| Par | Resultado |
|---|---|
| Dois `HELLO` com uma vaga | O primeiro entra; o segundo recebe `ROOM_FULL` |
| Alguém sai no último minuto | `lockedCounts` não muda |
| O último do time maior renasce e um rival entra antes | A diferença é refeita na hora do renascimento; menor que 2, ninguém muda |
| O portador da bandeira sai | Os pontos ficam no time; a bandeira segue a regra de hoje |
| Projétil em voo quando o atirador muda de time | Vale o time do atirador na hora do dano |
| O mapa muda com pontos e contagem guardados | Os dois zeram; a partida nova começa do zero |
| Projétil em voo quando o atirador sai | Como hoje: sem atirador, sem dano |

## Não mexer
`index.html`, `style.css`, `src/ui.js`, os mapas e a física. Testes novos ficam em `tests/teams.test.js` e `tests/team_match.test.js`.

## Cuidados
- `src/game.js` e `src/world.js` já passam do limite de linhas: só acrescente ligações curtas.
- Alguns efeitos de acerto, como a marca da Pistola Carimbo, rodam fora de `_hostProcessHit`. Confira cada um.
- `_hostRematchToMapVote` refaz a lista do lobby: a ordem de entrada dos times não pode depender dela.
