# Explicação da task 07: times na tela

A task liga os times ao menu e mostra times, pontos e resultado. A regra veio na task 06.

## Problema, antes e depois

| Antes | Agora |
|---|---|
| O menu não tinha times | A aba "Times" fica entre "Modo" e "Personagem", com tamanho e 8 cores |
| A sala de espera era uma lista única | A lista separa os dois times |
| O placar e o fim só mostravam jogadores | Os dois mostram os times, os pontos e o vencedor |
| Aliado e rival eram iguais | Aliado tem losango; rival tem triângulo invertido |

## Como funciona
Todo estado novo de times passa por `apply()`, que avisa a tela no mesmo momento:
```js
this.game._syncTeamViews?.(); // marcadores, placar e selo se atualizam
```
Os marcadores são reaproveitados. Nenhum objeto nasce por quadro:
```js
if (!ally && (player.chaosInvisible || player.cloakInvisible)) continue; // rival invisível não tem marcador
```
O texto usa um tom mais claro quando a cor pura não se lê no fundo escuro:
```js
while (contrastOnBackground(channels) < MIN_TEXT_CONTRAST) { /* clareia 10% */ }
```

## Escolhas de arquitetura
- **`src/team_view.js`** tem só textos e agrupamento. **`src/team_screens.js`** desenha no HTML. **`src/team_markers.js`** desenha no mapa.
- **O marcador do aliado atravessa paredes.** O do rival usa o mesmo cálculo da placa de nome, e não entrega a posição dele.
- **O nome do time sempre aparece em texto,** para quem não distingue as cores. A exceção é o registro de eliminações, que usa só a cor.

## Sobra algo solto?
Não.

## Abre brecha?
Não. A tela só mostra o que o host decidiu. Nomes de jogadores entram como texto, e não como HTML.

## O que a revisão achou
O placar do topo continuava na votação de mapa depois de "Jogar Novamente". O aviso de troca de time durava no máximo 2 s. Um recurso gráfico podia ficar na memória. O marcador do rival ignorava a névoa. Tudo foi corrigido e tem teste.

A conferência no navegador achou mais dois pontos: o triângulo cobria o nome do rival, e o losango antigo aparecia em aliado e rival.

## Provado e não provado
- **Provado:** a suíte inteira, e uma partida 2 x 2 com dois jogadores conectados no Edge, da sala à votação seguinte. O menu cabe em 1280 × 720 e em 420 px.
- **Não provado:** uma sala com 8 pessoas, redes diferentes, Firefox, Safari e toque em celular.
