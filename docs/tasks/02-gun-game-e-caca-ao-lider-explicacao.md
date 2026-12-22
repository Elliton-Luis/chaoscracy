# Explicação da task 02: Gun Game, Caça ao Líder e votação de 15 s

A task cria dois objetivos de partida e reduz a votação de regras de 35 s para 15 s.

## Problema, antes e depois
| Antes | Agora |
|---|---|
| Só Mata-mata e CTF | Também Gun Game e Caça ao Líder |
| A sala FPS não tinha escolha de objetivo | A sala FPS aceita todos, menos o CTF |
| A votação parava o jogo por até 35 s | A votação para o jogo por até 15 s |

## Como funciona
### A regra fica separada do jogo
`src/gun_game.js` e `src/leader_hunt.js` só fazem contas. Eles não conhecem rede, tela nem Three.js.
```js
// Só valem a arma atual e a faca. Granada chega sem weaponId e cai aqui.
if (weaponId !== GUN_GAME_KNIFE && weaponId !== this.weaponFor(attackerId)) return false;
// O mesmo golpe não avança duas armas, mesmo que mate duas pessoas.
const repeatedStrike = strikeId !== undefined && this._lastAdvanceStrike.get(attackerId) === strikeId;
```
```js
// Lê quem é o líder antes de somar: matar o líder vale 3, mesmo que ele perca a liderança agora.
const points = victimId === this.leaderId ? LEADER_KILL_POINTS : KILL_POINTS;
```

### O host decide
`src/objective_controller.js` liga a regra ao jogo.
```js
if (!round || this.game._matchEnded || !round.recordKill(kill)) return; // nada mudou: não envia nada
this.publish();                                                          // manda o placar a todos
if (this.game.objectiveState.winnerId !== null) this.game._hostEndMatch(); // só depois encerra
```
O convidado só mostra o que recebe:
```js
// O host ignora esta mensagem, e o convidado ignora a de outro mapa.
if (game.isHost || !game.inMatch || !game.objectiveState || msg.mapId !== game.mapData.id) return;
```

### A arma certa
```js
// Vale para o host e para os convidados: fora do Gun Game, libera tudo.
return !this.limitsWeapons || weaponId === GUN_GAME_KNIFE || weaponId === this.currentWeapon(playerId);
```
`_allowsChaosWeapon`, em `src/game.js`, chama essa função. Assim, tiro, foguete, golpe e troca de arma passam pela mesma verificação.

## Escolhas de arquitetura
- **Uma mensagem para os dois modos** (`objective_state`), com o placar inteiro. Alternativa descartada: uma mensagem por eliminação, que se perde mais fácil para quem entra no meio.
- **Ajuste na regra aprovada:** todos levam a faca o tempo todo. Se a faca fosse só a última arma, a punição por corpo a corpo nunca aconteceria.
- **`game.objective` é criado no primeiro uso.** Testes antigos montam o jogo sem o construtor.
- `normalizeMatchObjective` e `rankMatchPlayers` foram para `src/match_objectives.js`. `src/flag_mode.js` as reexporta.

## Sobra algo solto?
Não. Sair da partida apaga a rodada, as regras excluídas e o marcador do líder.

## Abre brecha?
Não achei. O host recusa arma fora da vez e não aceita placar vindo de um convidado.

## O que as revisões acharam
1. O contrato deixava um golpe de faca avançar duas armas. Corrigido antes do código.
2. O marcador do líder continuava no menu depois da partida. Corrigido.
3. A correção do item 2 quebrou o teste antigo da revanche. As suítes acusaram, e a causa foi corrigida.
4. O pente podia voltar incompleto em uma troca rápida para a faca. Corrigido.

## Provado e não provado
- **Provado:** os testes das três suítes, o teste de mutação das regras e uma sessão com dois jogadores conectados, em duas abas. Nessa sessão os dois modos correram do lobby à tela final com o mesmo placar nas duas telas.
- **Não provado:** partida com três ou mais jogadores e conexão entre duas redes diferentes. As eliminações da sessão foram disparadas pelo script, não por mira real.
