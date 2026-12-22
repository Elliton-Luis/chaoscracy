# Task 02: Gun Game, Caça ao Líder e votação de 15 s

## Objetivo e porquê
Criar dois objetivos de partida e encurtar a votação de regras. Pedido do usuário: "vamos adicionar esses modos novos, caça ao lider gun game". Regras aprovadas em `00-plano-e-decisoes.md`.

## Decisões da task
- Os identificadores são `gungame` e `leader_hunt`. Eles somam-se a `deathmatch` e `ctf`.
- Os dois modos valem em salas Democracia, Caos e FPS. O `ctf` continua fora da sala FPS.
- **Ajuste na regra aprovada do Gun Game:** todos levam a faca o tempo todo. Sem isso, só quem está na última arma teria faca e venceria com ela, e "morrer para corpo a corpo volta uma arma" nunca aconteceria.
- Ordem das 15 armas: `minigun`, `bazooka`, `railgun`, `sniper`, `ak47`, `m4a1`, `shotgun`, `crossbow`, `flamethrower`, `smg`, `grenade_launcher`, `deagle`, `uzi`, `pistol9mm`, `knife`.
- O host decide tudo. O cliente só mostra o estado recebido.

## Reaproveitar
- `FlagRound` e `_publishFlag` como modelo de regra pura e de publicação.
- `_applyWeaponSwitch`, `_switchLocalWeapon`, `_allowsChaosWeapon` e `_hostValidateAmmoAndCadence` em `src/game.js`.
- `ui.setChaosWeaponRestriction` para esconder as utilitárias.
- O padrão de `World.updateConfettiMarkers` para o marcador que atravessa paredes.

## Onde cada peça vai
- `src/match_objectives.js`: `MATCH_OBJECTIVES` (id → `{ label, scoreLabel }`), `normalizeMatchObjective` e `rankMatchPlayers`. `src/flag_mode.js` continua a exportar as duas funções, por reexportação.
- `src/gun_game.js`: `GUN_GAME_WEAPONS` e a classe `GunGameRound`.
- `src/leader_hunt.js`: a classe `LeaderHuntRound`.
- `src/leader_marker.js`: o marcador dourado do líder.
- `src/objective_controller.js`: a classe `ObjectiveController`, que liga o jogo à rodada do modo.
- `src/network/protocol.js`: `MSG.OBJECTIVE_STATE = 'objective_state'`.
- `src/game.js`, `src/ui.js`, `src/world.js` e `index.html`: só as ligações.

## Interface fixa
```js
new GunGameRound() / new LeaderHuntRound()
  .addPlayer(id)            // entra com 0; repetir não altera nada
  .removePlayer(id)
  .recordKill({ attackerId, victimId, weaponId, strikeId }) // => true se o estado mudou
  .score(id)                // Gun Game: armas concluídas, 0 a 15. Caça: pontos. Desconhecido: 0
  .snapshot()               // => { objective, scores: [[id, n]], leaderId, winnerId }
                            // scores: todos os jogadores, inclusive os de 0, na ordem de entrada
                            // leaderId é null no Gun Game; winnerId é null na Caça ao Líder
GunGameRound.prototype.weaponFor(id) // arma atual; desconhecido: a primeira
LeaderHuntRound.prototype.leaderId   // id ou null
GUN_GAME_EXCLUDED_RULES              // ids fora da votação, exportado por src/gun_game.js
RuleVoteRound.prototype.excludedRules // Set, vazio por padrão; reset() não o limpa
```
`weaponId` de `recordKill` é o `weaponId` original passado a `_hostProcessHit`, antes do reserva `attacker.weaponId`. Granada, fogo, lava e boleto chegam como `null` ou com id de utilitária. `strikeId` é um número novo por golpe corpo a corpo, criado pelo host; nos outros casos é `undefined`.

`Game` expõe `objectiveRound` (só no host, senão `null`) e `objectiveState` (o último `snapshot`, ou `null` fora dos dois modos). A mensagem é `{ type: 'objective_state', mapId, state }`. `WELCOME` ganha o campo `objectiveState`.

## Comportamentos
### Regras comuns
1. `normalizeMatchObjective(roomMode, objective)` devolve `gungame` e `leader_hunt` nas três salas, `ctf` só fora de `normal` e `deathmatch` para o resto, inclusive `undefined`.
2. `recordKill` com `attackerId` nulo, igual a `victimId`, ou com qualquer dos dois fora da rodada devolve `false` e não muda nada. Isso cobre queda, lava, monstro e suicídio.
3. `rankMatchPlayers(entries, objective)` ordena os dois modos por `objectiveScore` (maior primeiro) e desempata por kills, dano e menos mortes. `deathmatch` e `ctf` não mudam.
4. Ao começar a partida ou trocar de mapa, cada máquina cria o próprio estado inicial, sem mensagem, como o CTF faz: `scores` vazio e ids nulos. Id ausente de `scores` vale 0. O host publica o estado quando `recordKill` devolve `true`, quando alguém entra e quando alguém sai. Quem entra no meio recebe o estado em `WELCOME` e começa com 0. `OBJECTIVE_STATE` entra em `EVENTS_DURING_RULE_VOTE`, para não se perder durante a votação.
5. Trocar de mapa ou começar outra partida zera a rodada. Sair da partida deixa `objectiveRound` e `objectiveState` em `null`. O cliente ignora `objective_state` de outro `mapId`.

### Gun Game
6. A eliminação com a arma atual conclui a arma: o placar sobe 1.
7. A eliminação com a faca antes da última arma sobe 1 para quem mata e desce 1 para a vítima, sem passar de 0. O placar por faca vai no máximo a 14: ela leva à última arma, mas não a conclui no mesmo golpe. Um golpe (`strikeId`) avança no máximo uma arma, mesmo que elimine várias pessoas; cada vítima dele desce 1.
8. Quem está com 14 armas concluídas e elimina com a faca vai a 15 e vence: `winnerId` recebe o id, e o host encerra a partida na hora. A ordem das mensagens é `DEATH`, `OBJECTIVE_STATE` e `MATCH_END`. Com o Gun Game vencido, o host ignora qualquer dano, inclusive o das outras vítimas do mesmo golpe. A vítima também desce 1. Depois disso, `recordKill` devolve `false`.
9. A eliminação com qualquer outra arma ou com utilitária não muda o placar. Exemplo: um foguete lançado antes da troca de arma.
10. O jogador só pode usar a arma atual e a faca. Ele nasce, renasce e avança com a arma atual na mão, com o pente cheio. O host recusa tiro, golpe e troca com qualquer outra arma, e as utilitárias ficam bloqueadas. O arsenal (`M`) não abre. As teclas 1 e 2 pegam a arma atual e a 3 pega a faca, sem espera de troca. A roda do mouse alterna entre as duas. O corpo a corpo escolhido no menu não vale neste modo.
11. No Gun Game ficam fora da votação, da segunda etapa de "Escolher Qualquer Regra", do "???" e do sorteio da sala Caos: todas as regras com `forcedWeapon`, `random_weapon_kill` e `ban_weapon`. Nos outros modos nada muda. A tela de consulta de regras da pausa continua a listar todas.

### Caça ao Líder
12. Eliminação comum vale 1 ponto. Eliminar quem é o líder no momento da morte vale 3.
13. O líder é quem tem sozinho a maior pontuação, acima de 0. Empate no topo ou todos com 0: `leaderId` é `null`. O líder é recalculado depois de cada eliminação e de cada saída.
14. Todos veem um marcador dourado sobre o líder vivo, através de paredes, mesmo com a regra de jogadores invisíveis ou a camuflagem. O próprio líder não vê o marcador. Ele lê no HUD "Você é o líder". Líder morto não tem marcador até renascer. O marcador some ao sair da partida e na votação de mapa da revanche.

### Interface
15. O menu mostra os quatro objetivos, com os nomes "Mata-mata", "CTF — Rei da Torre", "Gun Game" e "Caça ao Líder". Na sala FPS, o CTF não aparece; se ele estava escolhido, a escolha volta para "Mata-mata".
16. O HUD usa o selo que o CTF já usa. Gun Game: `🔫 Arma 4/15 · Sniper`, em que o número é a posição da arma atual (`score + 1`, no máximo 15). Caça ao Líder: `👑 Líder: Ana (7) · Você: 4 pts`, `👑 Você é o líder · 7 pts` ou `👑 Sem líder · Você: 4 pts`.
17. O placar e a tela final mostram a coluna do modo: "Armas" ou "Pontos". O lobby e o código da sala mostram o nome do modo. O vencedor aparece como `Ana (15 armas · 17 kills)` ou `Ana (7 pontos · 5 kills)`. Só há empate se `objectiveScore`, kills, dano e mortes forem iguais.
18. A tela final do Gun Game vencido diz "Gun Game concluído!" no lugar de "Tempo esgotado!". Se o tempo acaba antes, vence quem tem mais armas concluídas, e o texto continua "Tempo esgotado!". `MATCH_END` leva `winnerId`, que é `null` quando o tempo acaba e em todos os outros modos.

### Votação
19. `RULE_VOTE_DURATION_MS` vale 15.000. A votação com segunda etapa continua dividida ao meio, com 7,5 s para a primeira. O texto inicial do relógio em `index.html` também mostra 15 s.

## Nunca
- Nunca um cliente muda placar, arma ou líder: o host ignora `objective_state` recebido.
- Nunca duas armas avançam com um só disparo ou golpe. No disparo, a segunda vítima já não é da arma atual; no golpe, vale o `strikeId`.
- Nunca o placar do Gun Game sai do intervalo de 0 a 15.
- Nunca mudar o comportamento de `deathmatch`, `ctf` ou do estande de teste.
- Nunca criar objeto do Three.js por quadro no marcador.

## Corridas em par
| Par | Resultado |
|---|---|
| Disparo com a arma antiga chega depois do avanço | O host recusa o disparo |
| Foguete da arma antiga mata depois do avanço | A kill conta no total de kills, mas não avança |
| Dois jogadores se matam no mesmo instante | O host processa na ordem de chegada; cada kill vale pela regra |
| O líder morre e perde a liderança na mesma eliminação | Vale 3: conta quem era o líder antes da eliminação |
| O líder sai da sala | Os pontos dele saem; o líder é recalculado |
| Vitória e fim do tempo no mesmo quadro | A partida encerra uma vez só |
| Avanço de arma com troca para a faca pendente | Fica na mão a faca, que o jogador pediu; a arma nova está na tecla 1 |
| Um golpe de faca elimina duas pessoas | Quem golpeou avança 1; cada vítima desce 1 |

## Não mexer
`tests/arena.test.js`, a física, os valores das armas, `FlagRound` e as mensagens que já existem, salvo os campos novos citados.

## Cuidados
- `_hostProcessHit` troca `weaponId` nulo por `attacker.weaponId`. Granada contaria como a arma atual: guarde o id original.
- `_hostAmmo` guarda o pente por arma. Limpe o do jogador quando ele avança ou desce.
- `victim.deaths` só sobe em `_applyDeathEvent`: encerre a partida depois dele, senão o ranking perde a última morte.
- O tiro em área pode eliminar o próprio atirador: é suicídio, comportamento 2.
- O avanço de quem está morto vale; a arma nova aparece quando ele renasce.
- Atualize `README.md` com os modos novos e a votação de 15 s.
