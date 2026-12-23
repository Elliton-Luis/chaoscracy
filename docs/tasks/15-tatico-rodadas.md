# Task 15: modo tático "Golpe de Estado", entrega 1: rodadas e objetivo

Pedido do usuário (2026-12-23): um modo tático por rodadas, com times, dinheiro e mapa fechado. Ele aprovou o plano em quatro entregas. O modo é original do Chaoscracy: nomes, mapa, armas, textos e tela são próprios.

## Entregas
1. **Esta:** rodadas, lados, objetivo e vitória, num mapa atual.
2. Dinheiro e compra. 3. Mapa fechado próprio. 4. Menu e HUD próprios.

## Termos
- **Sabotadores:** o lado que ataca. **Mesários:** o lado que defende.
- **Interferidor:** a caixa que os Sabotadores instalam. **Seção A e Seção B:** os dois locais.

## Decisões
- O objetivo se chama `coup`, com o rótulo "Golpe de Estado". Ele exige times de 2x2 a 4x4. Sem escolha de tamanho, vale 2.
- O modo desliga as votações de regra, em qualquer tipo de sala.
- Só o host decide fase, instalação, desligamento e resultado.
- A duração escolhida para a partida não vale. A partida acaba por rodadas.

## Comportamentos
### Rodada
1. As fases são `prep` (10 s), `live` (105 s), `armed` (40 s) e `over` (5 s).
2. Em `prep`, todos nascem no lado do seu time, com vida e munição cheias. Eles olham e trocam de arma, mas não andam, não atiram e não lançam granada.
3. Quem morre em `live` ou `armed` não renasce até a próxima rodada e assiste a um aliado vivo.
4. Quem entra na sala com a rodada em `live` ou `armed` espera a próxima. Em `prep`, entra na hora.
5. A troca de arma só vale em `prep`.

### Objetivo
6. No começo da rodada, o host sorteia um Sabotador vivo para levar o Interferidor. Se ele morre ou sai, o Interferidor cai no chão, e um Sabotador vivo o pega ao chegar a 1,5 m.
7. O portador instala dentro de uma Seção (raio de 4 m), parado, com a tecla de uso segurada por 3 s. Soltar, andar, atirar ou morrer zera o progresso.
8. A instalação completa muda a fase para `armed` e fixa a posição do Interferidor.
9. Um Mesário vivo desliga a até 1,5 m, parado, com a tecla segurada por 6 s. As mesmas ações zeram o progresso. Só um Mesário desliga por vez: o primeiro que começou.

### Fim da rodada
10. Os Sabotadores vencem se todos os Mesários morrem ou se os 40 s acabam em `armed`. No fim do tempo, o Interferidor só faz efeito visual e som, sem dano.
11. Os Mesários vencem se desligam, se o tempo de `live` acaba, ou se todos os Sabotadores morrem em `live`. Em `armed`, matar todos os Sabotadores não basta.
12. No mesmo passo, a ordem é: desligamento, fim do tempo, eliminação dos Mesários, eliminação dos Sabotadores.
13. Um time vazio não termina a rodada por eliminação. O tempo continua valendo.

### Partida
14. O time 0 começa como Sabotador. Os lados trocam uma vez, depois da rodada 6.
15. Vence o time que chega a 7 rodadas. Com 6 a 6, a partida é empate. `teams.points` guarda as rodadas vencidas.
16. O equilíbrio de times só acontece entre as rodadas.
17. "Jogar Novamente" zera rodadas e lados.

### Lugares
18. As Seções são dois pontos de `findZoneSpots` do mapa, os mais distantes entre si. Todas as máquinas calculam os mesmos pontos.
19. Cada lado nasce no grupo de `spawns` do seu extremo do mapa, sem dividir ponto dentro do time enquanto houver ponto livre.

### Tela
20. O HUD mostra a fase, o tempo, o placar de rodadas, o lado do jogador e quantos vivos há em cada time. Só os Sabotadores veem o portador.
21. Uma barra mostra o progresso de instalar e desligar, com o texto da ação.
22. As Seções aparecem no chão com a letra A ou B.
23. No menu, "Golpe de Estado" aparece entre os objetivos e obriga a etapa Times.

## Rede
- `MSG.COUP_STATE` leva o estado do host nas mudanças e uma vez por segundo. `MSG.COUP_USE` leva do convidado só `{ holding }`: o host confere posição, vida, lado, movimento e fase.
- `WELCOME` leva o estado atual.

## Nunca
- Nunca um convidado muda fase, tempo, progresso ou placar.
- Nunca um morto age, bloqueia tiro ou conta como vivo.
- Nunca os outros objetivos mudam de comportamento.
- Nunca uma rodada termina duas vezes ou soma mais de 1 ponto.

## Corridas em par
| Par | Resultado |
|---|---|
| Instalação completa e fim de `live` no mesmo passo | vale a instalação |
| Desligamento completo e fim de `armed` | vale o desligamento |
| Portador morre no passo em que completa | vale a morte: o Interferidor cai |
| Dois Mesários desligam juntos | vale o primeiro que começou |
| Saída do último vivo de um lado | conta como eliminação |

## Onde cada peça vai
- `src/coup_round.js` (novo): a regra, sem rede, tela nem Three.js. Relógio e sorteio entram por parâmetro.
- `src/coup_controller.js` (novo): liga a regra ao jogo e à rede, no modelo de `ObjectiveController`.
- `src/coup_view.js` (novo): HUD, barra e marcas das Seções.
- `src/teams.js`, `src/match_objectives.js`, `src/network/protocol.js`, `src/game.js`, `src/ui.js`: só as ligações.

## Reaproveitar
`TeamController`, `TeamMatch`, `findZoneSpots`, `zone_marker.js` e o envio de `ObjectiveController`.

## Correções da revisão do contrato
Estas regras valem mais que o texto acima quando houver diferença.

### Lugares
- **Extremos (19):** são os dois `spawns` mais distantes entre si. No empate, vale o primeiro par da lista. O de menor índice é dos Sabotadores. O host gera uma posição por jogador a até 6 m do extremo, livre de parede, buraco e rampa, com 1,8 m entre aliados, lado a lado na perpendicular da direção em que olham. A distância menor, de 1,2 m, só vale se faltar lugar livre. Se faltar lugar, a posição se repete.
- **Seções (18):** são o par de pontos de `findZoneSpots` com pelo menos 30 m entre si e a menor soma, nas duas Seções, da diferença entre a distância ao nascimento de cada lado. No empate, vale o primeiro par. A é o ponto de menor índice. Se nenhum par tem 30 m, vale o par mais distante.
- **Raio (7):** é 3,5 m (`ZONE_RADIUS`). `coup_view.js` cria as duas marcas.

### Armas
- **Troca (5):** o arsenal e as utilitárias só mudam em `prep`, sem espera entre trocas. O host recusa a mudança de arsenal nas outras fases, também a de um morto. A escolha das utilitárias é local, e só a própria máquina bloqueia a troca: o protocolo de hoje não informa essa escolha ao host. Trocar entre as três armas equipadas vale em todas as fases.

### Morte, entrada e câmera
- **Morte (3):** sai com `respawnTime: 0`. Só o começo da rodada renasce jogadores. A tela mostra "Você volta na próxima rodada".
- **Entrada (4):** em `live`, `armed` ou `over`, a pessoa entra com `alive: false` em todas as máquinas, no `WELCOME` e no `PLAYER_JOINED`.
- **Tela de quem assiste:** depois de 1,5 s, a cena fica sem desfoque e sem véu, e a caixa vira uma linha no rodapé.
- **Câmera:** fica em terceira pessoa atrás do aliado vivo de menor índice em `teams.members`. Se ele morre ou sai, passa ao próximo. Sem aliado vivo, mostra o Interferidor instalado; sem ele, fica no lugar da morte.

### Relógio e votações
- `_matchRemainingSec` não desconta, `lockCounts` não roda, e o relógio da partida some. Um 6 a 6 dá `decidedBy: 'draw'`, também com times de tamanhos diferentes.
- O host não chama `_hostStartRuleVote`, `_hostRequestRuleVote` nem `stepAutomatic`. `WELCOME.ruleVote` é `null`. A tecla T não age, e o aviso de votação some. Quem entra no meio de uma sala Democracia envia e recebe posições.
- A votação de mapa continua. A troca de mapa zera rodadas, lados, placar e Interferidor, e começa a rodada 1.

### Começo da rodada
- O host começa a rodada no primeiro passo depois de enviar `MATCH_START` ou `MAP_CHANGE`. Ele envia um `RESPAWN` para cada jogador, também para os vivos.
- O host chama `balance()` uma vez, antes dos nascimentos.
- Todas as máquinas removem projéteis, fogo, fumaça e explosões agendadas, e zeram munição e esperas.
- O host recusa dano e morte em `prep` e `over`. A proteção de nascimento acaba no começo de `live`.
- Em `prep` e `over`, o host recusa `SHOT`, `ROCKET_SPAWN`, `GRENADE_THROW`, `MELEE_ATTACK` e `WEAPON_EFFECT`. Em `prep`, cada máquina também ignora andar e pular.

### Objetivo
- **Tecla (7, 9):** `KeyE`, com o mouse preso ao jogo. Parado é velocidade horizontal de até 0,35 m/s, no chão. A distância é horizontal, com diferença de altura de até 1,5 m. Atirar inclui golpe, habilidade e utilitária. O host zera `holding` na troca de fase, na morte e na saída.
- **Queda (6):** o host solta o Interferidor antes de remover o jogador. Ele cai no chão abaixo do portador. Se o portador caiu no vazio, volta ao nascimento dos Sabotadores. Se dois o alcançam juntos, vale o mais perto.

### Resultado
- **Ordem (12):** uma vez por passo: (1) mortes e saídas zeram o progresso; (2) instalação ou desligamento completo; (3) fim do tempo; (4) eliminação dos Mesários; (5) eliminação dos Sabotadores. Um Mesário que morre no passo em que completa não desliga.
- **Eliminação (13):** o host guarda os participantes no começo de `live`. Um lado é eliminado se tinha participante e não tem mais nenhum vivo, por morte ou saída. Um lado sem participante não conta. Quem espera não é participante.
- **Ponto (15):** `TeamMatch` ganha `addTeamPoint(team)`, que soma 1 também a um time sem membros.
- **Fim:** a partida acaba no fim de `over` da última rodada, com o motivo "Golpe de Estado concluído!". "Votar Mapa" zera rodadas e lados. O HUD e as marcas somem no fim, na volta à sala e na saída.

### Rede e menu
- O host envia `COUP_STATE` a cada jogador. Para um Mesário, `carrierId` e a posição do Interferidor caído vão `null`, também no `WELCOME`.
- O estado leva `remainingMs` e `progressMs`, e cada máquina conta a partir da chegada, como `ZoneObjective.stamp`.
- O host ignora `COUP_STATE` recebido. Em `coup`, ele também ignora `RESPAWN` recebido.
- `normalizeTeamSettings('coup', raw)` devolve tamanho 2 se o tamanho falta ou é inválido, também com `raw` nulo. Com `coup`, a opção "Todos contra todos" fica desativada, e o resumo mostra 2 x 2. A escolha salva da pessoa não muda.
- `coup` vale nos três tipos de sala, com `scoreLabel` vazio.

## Interface fixa
```js
// src/coup_round.js
COUP_TIMES // { prep: 10_000, live: 105_000, armed: 40_000, over: 5_000, plant: 3_000, disarm: 6_000 }
COUP_WINS = 7; COUP_SWAP_AFTER = 6;
pickCoupPlaces(spawns, spots)   // => { attack, defense, sites: [A, B] }
new CoupRound({ sites, attackSpawn, teamOf, onRoundWon, random })
  .startRound(players, now)     // entra em prep e sorteia o portador
  .setHolding(id, holding)  .playerFired(id)  .playerDied(id, position)  .removePlayer(id, position)
  .step(players, now)           // => true se o estado mudou
  .sideOf(team)                 // => 'saboteur' | 'clerk'
  .isFinished                   // true depois do over da última rodada
  .snapshot(now, viewerSide)    // { phase, round, attackTeam, remainingMs, sites, carrierId, dropped, armedAt, action, lastResult }
```
- `players` é um `Map` de `{ id, alive, x, y, z, speed, onGround }`. `onRoundWon(team)` roda uma vez por rodada.
- `action` é `{ kind: 'plant' | 'disarm', playerId, progressMs }` ou `null`. `lastResult` é `{ team, reason }`, com `reason` igual a `'disarmed'`, `'triggered'`, `'timeout'` ou `'eliminated'`.

## Testes
- `tests/coup_round.test.js`: a regra pura, com relógio e sorteio falsos, incluindo cada par da tabela.
- `tests/coup_match.test.js`: a ligação com o jogo e a rede, no modelo de `tests/team_match.test.js`.
- O orquestrador vê a tela no navegador, com host e convidado.
