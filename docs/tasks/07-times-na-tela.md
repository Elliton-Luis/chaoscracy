# Task 07: times na tela

## Objetivo e porquê
Ligar os times no menu e mostrar times, pontos e resultado. A regra e a rede são da task 06. Decisões do usuário em `00-plano-e-decisoes.md`, seção "Times e menu em abas".

## Decisões da task
- O passo novo é `teams` ("Times"), entre `objective` e `character`.
- A cor nunca é o único sinal: o nome do time aparece em texto, e o marcador do aliado tem forma diferente da do rival.
- O marcador do rival não entrega quem está atrás da parede nem invisível.

## Reaproveitar
- `MenuSteps`, que aceita aba nova sem mudança, e as classes `mode-card`, `mode-options` e `menu-step`.
- `TEAM_COLORS`, `oppositeTeamColor`, `normalizeTeamSettings`, `game.teamState` e `player.teamId` da task 06.
- `src/leader_marker.js` como modelo de marcador e a altura dele sobre o jogador.

## Onde cada peça vai
- `src/team_view.js` (novo): só textos e agrupamento, sem DOM nem Three.js.
- `src/team_markers.js` (novo): os marcadores sobre os jogadores.
- `index.html`, `style.css`, `src/ui.js`, `src/world.js`, `src/game.js`, `src/zone_marker.js`, `src/match_objectives.js`, `README.md`: as ligações.

## Interface fixa
```js
// src/team_view.js — team é 0 ou 1; teamState é game.teamState
teamColor(teamState, team)              // => item de TEAM_COLORS (o time 1 recebe a cor oposta)
teamName(teamState, team)               // => 'Azul'
describeTeamResult(teamState, result)   // => texto do comportamento 11
groupByTeam(players, teamState, localId) // => [{ team, name, color, points, players }, ...]
// o time do jogador local vem primeiro; sem ele, o time 0
```
- Menu: rádios `name="team-size"` com `value` `0`, `2`, `3` e `4`, em `#team-size-options`. Rádios `name="team-color"` com o `id` da cor, em `#team-color-options`. `#team-color-field` contém as cores e `#team-color-preview` mostra o par.
- `ui.getTeamSettings()` devolve `{ size, colorId }` ou `null`. O perfil salvo ganha `teamSize` e `teamColor`.
- Partida: `#hud-team-score`, com dois elementos `[data-team-score="0"]` e `[data-team-score="1"]`.
- `ui.updateTeams(teamState, localId)` atualiza o placar do topo. `world.updateTeamMarkers(players, localPlayer, teamState)` atualiza os marcadores.

## Comportamentos
### Menu
1. A ordem das abas é Sala, Modo, Times, Personagem, com os números de 1 a 4.
2. Os cartões são "Todos contra todos", "2 x 2", "3 x 3" e "4 x 4". Sem escolha salva, vale "Todos contra todos". Cada cartão de time tem o texto "Até N jogadores", com N igual a 4, 6 ou 8.
3. As 8 cores aparecem na ordem do círculo cromático, com nome acessível. O campo some com "Todos contra todos". A cor padrão é Azul. O texto do par é `Azul x Âmbar`.
4. Com Gun Game ou Caça ao Líder, os cartões de time ficam desativados, o texto `Este modo é individual.` aparece e `getTeamSettings()` devolve `null`. A escolha volta quando o objetivo volta a aceitar times.
5. O resumo da aba mostra `Individual` ou, por exemplo, `3 x 3 · Azul`.
6. "Criar Sala" envia `teams: ui.getTeamSettings()`. Valor salvo desconhecido vira o padrão.

### Sala de espera
7. Com times, a lista mostra dois grupos com o nome, a cor e `n/size`. O título da sala ganha ` · 3 x 3`. Um grupo vazio mostra `Aguardando jogadores`.

### Partida
8. `#hud-team-score` mostra nome e pontos dos dois times, por exemplo `Azul 12` e `8 Âmbar`. O time local tem destaque. Sem times, o elemento fica escondido.
9. Cada aliado vivo tem um losango na cor do time, visível através das paredes. Cada rival vivo tem um triângulo invertido na cor do time dele, acima da placa de nome. Ele só aparece quando o rival está à vista (`player.inSight`, o mesmo cálculo da placa). Rival invisível não tem marcador. O losango antigo (`spotMarker`) some em partida de times. O jogador local e o Mapa de Teste não têm marcador.
10. O placar (Tab) agrupa os jogadores por time, com uma linha de título por time com nome e pontos. Dentro do time, a ordem é a de hoje.
11. A tela final mostra o resultado do time e os jogadores agrupados, com o vencedor primeiro. Os textos são:
    - `🏆 Time Azul venceu por 12 a 8`
    - `🏆 Time Azul venceu no desempate (8 a 8): tinha menos jogadores`
    - `🤝 Empate! (8 a 8)`
12. Na Zona Móvel com times, a zona usa a cor do time que domina, branco se está livre e amarelo se há disputa. O amarelo pisca, para não se confundir com o time Âmbar. O selo diz `Seu time domina`, `Time Âmbar domina`, `Zona livre` ou `Zona disputada`, e os pontos são os do time local.
13. No CTF com times, os pontos do selo são os do time local.
14. O jogador que muda de time lê `Você mudou para o time Âmbar` em `#hud-net-status`.
15. O marcador, o placar e o selo mudam no mesmo quadro em que `teamState` ou `teamId` muda.
16. O registro de eliminações mostra cada nome na cor do time.
17. As cores de texto têm contraste de 4,5 para 1 ou mais sobre o fundo `#0f1724`. Se o `hex` não chega a isso, use um tom mais claro só no texto.
18. O menu continua sem rolagem em 1280 × 720. Em 420 px, as quatro abas ficam em uma linha e nada sai para os lados.
19. O `README.md` explica os times: tamanho, distribuição, pontos, desempate e cores.

## Nunca
- Nunca a tela decide time, ponto ou resultado.
- Nunca o marcador de um rival aparece através da parede ou sobre um jogador invisível.
- Nunca uma partida sem times muda na tela.
- Nunca um objeto do Three.js nasce por quadro. São no máximo 7 draw calls a mais.

## Corridas em par
| Par | Resultado |
|---|---|
| O time do jogador muda com o placar aberto | O placar se refaz na hora |
| Um jogador sai com marcador visível | O marcador some no mesmo quadro |
| Sair da partida ou "Jogar Novamente" | Marcadores e placar do topo somem |

## Não mexer
`src/teams.js`, `src/team_controller.js` e a regra de dano. A exceção é a linha que chama `_syncTeamViews` no fim de `apply()`. Testes novos ficam em `tests/team_view.test.js`.

## Cuidados
- `src/ui.js`, `src/game.js` e `src/world.js` já passam do limite: só acrescente ligações curtas.
- Nome de jogador vai com `textContent`, nunca com `innerHTML`.
