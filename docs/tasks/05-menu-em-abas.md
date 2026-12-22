# Task 05: menu inicial em abas

## Objetivo e porquê
Dividir o menu inicial em passos para criar uma sala. O usuário pediu "abas na parte de cima como se fossem passos para criar uma sala", porque o menu "vai ficar com coisa demais". Esta task usa só os modos de hoje. A aba "Times" entra na task 07.

## Decisões da task
- Passos: `room` (1 Sala), `objective` (2 Modo) e `character` (3 Personagem).
- O nome do jogador e a entrada por código ficam acima das abas, sempre visíveis.
- O objetivo deixa de ser um `<select>` e vira cartões, como os de modo da sala.
- O menu lembra o modo da sala e o objetivo.

## Reaproveitar
- As classes `mode-card`, `mode-options`, `map-picker-row`, `join-row`, `duration-bar`, `btn` e `menu-bottom-bar` de `style.css`.
- `_saveProfile` e `_loadProfile` de `src/ui.js`. Todos os `id` atuais continuam, menos `match-objective`.

## Onde cada peça vai
- `src/menu_steps.js` (novo): a classe `MenuSteps`, só com a troca de passos.
- `index.html`, `style.css`: a estrutura e o visual. `src/ui.js`: só as ligações.

## Interface fixa
```js
new MenuSteps({ tabs, panels, backButton, nextButton }) // listas de elementos e dois botões
  .show(stepId) // mostra o passo; um id desconhecido não muda nada
  .current      // id do passo atual
```
- Cada aba tem `data-menu-step="<id>"`. Cada painel tem `data-menu-panel="<id>"`. A ordem é a das abas no HTML; `MenuSteps` não conhece os nomes dos passos.
- `#menu-steps` contém as abas. `#btn-menu-back` e `#btn-menu-next` são os botões.
- Os objetivos são `<input type="radio" name="match-objective" value="...">` dentro de `<label class="mode-card">`, no contêiner `#match-objective-options`. A ordem é `deathmatch`, `ctf`, `gungame`, `leader_hunt`, `zone`.
- `ui.getMatchObjective()` devolve o valor marcado. O perfil salvo ganha `roomMode` e `matchObjective`.
- Cada aba tem um `<small data-step-summary="<id>">` com a escolha atual.

## Comportamentos
1. Ao abrir a página, o passo é `room`. Só o painel do passo atual aparece; os outros têm a classe `hidden`.
2. Um clique em uma aba vai direto a ela. "Próximo" e "Voltar" andam um passo.
3. No primeiro passo, "Voltar" fica escondido. No último, "Próximo" fica escondido e `#btn-create` aparece. `#btn-create` só aparece no último passo, porque fica no painel dele.
4. A aba atual tem a classe `active` e `aria-selected="true"`. As anteriores têm a classe `done`. As outras têm `aria-selected="false"`.
5. Com o foco em uma aba, as setas esquerda e direita mudam de passo e levam o foco junto. Nas pontas, nada acontece.
6. Sair de uma sala volta ao menu no passo em que o jogador estava.
7. O resumo das abas mostra o rótulo do modo da sala, o rótulo do objetivo e o nome da arma principal. Ele muda junto com a escolha.
8. Cada cartão de objetivo mostra o nome e uma frase curta:
   - Mata-mata: "Quem elimina mais vence"
   - CTF — Rei da Torre: "Segure a bandeira da torre"
   - Gun Game: "Cada eliminação troca a arma"
   - Caça ao Líder: "O líder vale 3 pontos"
   - Zona Móvel: "Domine a zona que muda de lugar"
9. Na sala FPS, o cartão do CTF fica escondido e desativado. Se o CTF estava marcado, o Mata-mata é marcado.
10. O campo de intervalo entre regras aparece só na sala Caos, no passo `room`.
11. O modo da sala e o objetivo voltam marcados ao reabrir a página. Valor salvo ausente ou desconhecido vira `democracy` e `deathmatch`. FPS com CTF salvo vira Mata-mata.
12. Criar sala envia os mesmos campos de hoje. Entrar por código, com o botão ou com Enter, funciona em qualquer passo.
13. `#menu-status` aparece em todos os passos.
14. O menu cabe sem rolagem em 1280 × 720. Em 420 px de largura, as abas continuam em uma linha, os campos ficam em uma coluna e nada sai da tela para os lados.

## Nunca
- Nunca quem recebe um código precisa passar pelos passos.
- Nunca muda o que a rede envia, o lobby ou o Mapa de Teste.

## Corridas em par
| Par | Resultado |
|---|---|
| Criar sala em andamento e clique em uma aba | A aba muda; `#btn-create` continua desativado até a resposta |

## Não mexer
`src/game.js` e a rede. Os testes antigos que leem o `<select id="match-objective">` mudam para os cartões, sem perder nenhuma verificação: `tests/match_objectives.test.js` e `tests/zone_round.test.js`. Só o subagente de testes altera esses arquivos. Testes novos ficam em `tests/menu_steps.test.js`.

## Cuidados
- O texto fica em português e segue o visual atual: âmbar para o que está ativo.
- Uma nova aba no HTML precisa funcionar sem mudar `src/menu_steps.js`.
