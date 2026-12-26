# Task 38: votação da próxima partida

## Objetivo e porquê
Pedido do usuário, 2026-12-25: "adicione uma opção de jogar novamente ou de só trocar o modo, por mata mata, gun game, outrocar fps por caos ou tanto faz, seria por votação tbm".

## Decisões
- A votação fica na tela "Fim de partida", ao lado do placar. Ela tem três linhas, e cada pessoa vota em cada linha:
  1. **Mapa:** Mesmo mapa, Outro mapa, Tanto faz.
  2. **Modo:** Mata-mata, CTF, Gun Game, Caça ao Líder, Zona Móvel, Golpe de Estado, Tanto faz.
  3. **Regras:** FPS, Democracia, Caos, Tanto faz.
- Um botão grande, **Jogar novamente**, marca de uma vez o mesmo mapa, o mesmo modo e as mesmas regras.
- Quem não vota numa linha conta como "Tanto faz".
- O botão "Votar Mapa", que hoje só o host vê, sai. O host ganha **Começar agora**, que encerra a votação.
- Os times, o tempo da partida, o código da sala e o visual das pessoas continuam os mesmos.

## Interface fixa
```js
// src/next_match_vote.js, sem DOM nem rede
NEXT_MATCH_SECONDS = 25
class NextMatchVote { constructor({ objective, roomMode, random }); cast(playerId, { map, objective, roomMode }); remove(playerId); counts(); result() }
// valores: map 'same' | 'other' | 'any'; objective: chave de MATCH_OBJECTIVES ou 'any'; roomMode: 'normal' | 'democracy' | 'chaos' ou 'any'
// result() => { map: 'same' | 'other', objective, roomMode }
```
Mensagens: `MSG.NEXT_MATCH_CAST` (cliente para host, com a escolha) e `MSG.NEXT_MATCH_STATE` (host para todos: contagens, tempo restante, quantos votaram).

## Comportamentos
1. Em cada linha vence a opção com mais votos, sem contar "Tanto faz". No empate, o host sorteia entre as empatadas. Se todos marcam "Tanto faz", vale o que a partida anterior usava.
2. A votação dura 25 s. Se todos votaram nas três linhas, ela acaba em 3 s. A pessoa pode trocar o voto até o fim.
3. Mapa "Mesmo": a próxima partida começa direto, no mesmo mapa, com o modo e as regras vencedores.
4. Mapa "Outro": abre a votação de mapa que já existe, com o modo e as regras vencedores já aplicados, e o mapa anterior fora do sorteio.
5. CTF não existe em FPS. Se os dois vencem, vale Mata-mata, e a tela avisa isso antes do fim da votação. `normalizeMatchObjective` continua a ser a única regra.
6. A tela mostra a contagem de cada opção, a minha escolha, o tempo e quantos votaram. Na Democracia a votação de mapa é secreta; aqui as contagens aparecem para todos, sem nomes.
7. Todos começam a partida nova com placar, vidas, times e objetivo zerados, e as regras sorteadas da partida anterior somem.
8. Com regras "Democracia" ou "Caos", a votação ou o sorteio de regras começa como numa partida nova. Com "FPS", nenhuma regra vale.
9. Quem sai deixa de contar. Quem entra durante a votação vê a tela e pode votar.
10. O host que está sozinho também vota, e "Jogar novamente" começa em 3 s.
11. O menu e a sala refletem o modo novo nas partidas seguintes da mesma sala. O modo salvo no perfil da pessoa não muda.
12. Funciona no teclado e em tela de 360 px de largura, no claro e no escuro.

13. Hoje o convidado descobre o modo da sala pela letra do código (`D-ABC234`). Quando o modo muda, a letra fica velha. Por isso `WELCOME`, `LOBBY_STATE`, `LOBBY_TO_VOTE`, `MATCH_START` e `MAP_CHANGE` levam `roomMode`, e o convidado usa esse valor antes de aplicar o objetivo. Sem o campo, vale a letra.

14. Quando o modo novo usa times, toda pessoa presente recebe um time. Se os times guardados não têm lugar para todos, o tamanho do time sobe (2, 3 ou 4) até caber, e os times antigos ficam juntos.
15. Os times comportam no máximo 8 pessoas. Com mais de 8 presentes numa sala sem times, o Golpe de Estado não vale: se ele vence, vale Mata-mata, e a tela avisa antes do fim da votação, como no CTF em FPS. Com mais de 8 presentes e times guardados, a partida de um modo que não exige times começa sem times.
16. Os times que o Golpe de Estado criou numa sala livre somem quando o modo sai do Golpe. A sala volta a ser individual, sem limite de lugares por time.
17. Quem estava na partida e sai é sempre removido no host, com time ou sem time. Só quem a sala recusou não gera remoção.
18. Se o host sai na tela de fim, a votação do convidado fecha, o contador para e a tela diz "O host saiu". "Sair da sala" continua a funcionar.

## Nunca
- Nunca o convidado decide sozinho o resultado: o host valida o voto, ignora valor desconhecido e ignora voto fora da votação.
- Nunca duas votações abertas ao mesmo tempo, nem duas partidas começam pelo mesmo resultado.
- Nunca o mapa de teste mostra a votação.

## Corridas a conferir
- Voto que chega depois do fim. Host que clica em "Começar agora" no último segundo. Pessoa que sai com o voto decisivo. Pessoa que entra entre o resultado e o começo da partida.

## Onde
`src/next_match_vote.js` (regra), `src/next_match_controller.js` (rede e tempo), `src/next_match_view.js` (tela), `index.html`, `urna_windows.css`. Em `src/game.js` e `src/ui.js`, só as ligações.

## Testes
`tests/next_match_vote.test.js` e `tests/next_match_match.test.js`.
