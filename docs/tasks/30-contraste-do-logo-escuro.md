# Task 30: contraste do logo no modo escuro

## Objetivo e porquê
Pedido do usuário, 2026-12-25: "o nome caos no menu tá praticamente ilegivel, deixe algum contraste, a letra mais escuro e a "sombra" clara ela toda branca tá estranha demais". No modo escuro, a letra (`#e6e3d8`) e a sombra (`#e3e0d4`) tinham quase a mesma cor.

Segundo pedido do usuário, no mesmo dia: "o cracia preto ficou ilegivel também, coloque ele num tom meio verde, parecido com o fundo só que mais escuro". O preto `#0b0c0a` durou um commit, e o verde `#1f3a1e` entra no lugar.

## Comportamentos
1. Em `public/logo-dark.svg`, "CRACIA" passa de `#e6e3d8` para `#1f3a1e`, e "CAOS" passa de `#b3201a` para `#d8342a`. A sombra continua `#e3e0d4`.
2. O desenho não muda: o logo escuro é o claro com `#1d1d19` trocado por `#1f3a1e` e `#b3201a` trocado por `#d8342a`.
3. A letra e a sombra têm contraste de 3 para 1 ou mais, nas duas palavras.

Esta task substitui o comportamento 4 da task 29 e o comportamento 10 da task 13 no que falam das cores do logo escuro.

## Nunca
- Nunca muda `public/logo.svg`.

## Testes
`tests/menu_theme.test.js`: o teste "o logo escuro só troca o preto pelo claro" muda para a regra nova, mais um teste do contraste.
