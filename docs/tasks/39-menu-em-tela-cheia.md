# Task 39: menu com 100% da altura da tela

## Objetivo e porquê
Pedido do usuário, 2026-12-25: "aumente o menu, le tá muito bpequeno, tudo imprensado faça ele ocupar 100% do height da tela". Hoje o painel tem 640 px fixos e só cresce 1,33 vez a partir de 1600×900.

## Comportamentos
1. Com 1001 px de largura ou mais, o painel do menu ocupa 100% da altura da janela (`100dvh`), com a borda e a sombra dentro da tela. A diferença é de até 4 px. Não há rolagem na página.
2. A largura acompanha: 100% da janela até a proporção de 16:9. Em tela mais larga, o painel fica centrado, com o fundo dos lados.
3. O conteúdo cresce junto com a altura: textos, botões, ícones, logo e espaços. Em 1366×641, o texto menor tem 13 px ou mais. Em 1920×953, tem 17 px ou mais.
4. O espaço que sobra vai para os cartões e os espaços entre eles, nas quatro etapas (Sala, Modo, Times, Personagem). Nada fica cortado, sobreposto ou encostado: há 12 px ou mais entre blocos vizinhos.
5. Se o conteúdo de uma etapa não cabe na altura, só a tela verde rola. Os botões da direita ficam sempre visíveis.
6. Abaixo de 1001 px de largura, o painel ocupa no mínimo 100% da altura e 100% da largura, e a página rola quando precisa, como hoje.
7. Vale no claro, no escuro e com o convite por link.
8. A arte de pixel continua nítida: o logo e os ícones usam `image-rendering: pixelated` ou `crispEdges`.
9. As outras janelas (sala, votação, configurações) não mudam de tamanho.

## Tamanhos a conferir
1280×600, 1366×641, 1536×730, 1920×953, 2560×1300, 3440×1300, 768×1024 e 390×760.

## Nunca
- Nunca um botão ou campo fica fora da tela sem rolagem.
- Nunca o foco do teclado some.

## Onde
`menu.css` e, se preciso, `menu_dark.css`. `index.html` só se o CSS não bastar.

## Testes
`tests/menu_theme.test.js` ou o teste de menu que já confere o CSS.
