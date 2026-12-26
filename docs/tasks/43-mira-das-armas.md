# Task 43: mirar sem a arma tampar o alvo

## Objetivo e porquê
Pedido do usuário, 2026-12-26: "a mira do rifle de precisão não permite ver nada, ela fica na frente do x".

Causa no código: ao mirar, `src/player.js` centraliza o modelo da arma em `x = 0` e `y = -0,145`. O Fuzil de Precisão DMR tem uma luneta alta no modelo, e ela cobre o centro da tela. A Sniper não tem o problema, porque `hasScope` esconde o modelo e mostra a tela de luneta.

## Comportamentos
1. Ao mirar com a DMR, o jogo mostra a tela de luneta da Sniper e esconde o modelo. O zoom continua o da DMR (`adsFov: 40`), e a sensibilidade ao mirar continua a de hoje.
2. Recarregar, trocar de arma, morrer, pausar ou soltar a mira tira a luneta da tela.
3. Com cada arma primária e secundária de tiro, ao mirar parado, o modelo não cobre o centro: ficam livres o ponto central e um raio de 3% da altura da tela em volta dele, em 16:9.
4. Se outra arma além da DMR cobre o centro, o modelo dela desce ao mirar o bastante para liberar a área. Ele continua visível, com o topo da mira logo abaixo do centro.
5. Dano, cadência, espalhamento, recuo e zoom de todas as armas não mudam. A Sniper não muda.

## Nunca
- Nunca a luneta fica na tela sem a pessoa mirar.
- Nunca o ajuste muda a arma que os outros jogadores veem.
- Nunca uma lista de ids de armas espalhada em `src/game.js`: o ajuste é dado da arma ou sai da altura do modelo.

## Onde
`src/base_weapons.js` (DMR), `src/player.js` (posição ao mirar), `src/game.js` (só se a sensibilidade depender de `hasScope`).

## Testes
`tests/aim_view.test.js` (novo).
