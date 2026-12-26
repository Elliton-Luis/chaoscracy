# Task 29: o jogo passa a se chamar Caoscracia

## Objetivo e porquê
Pedido do usuário, 2026-12-25: "o que vc acha de mudar o nome do jogo para caoscracia" e depois "mude tudo para caoscracia". O nome em português combina com a urna e com os textos do jogo.

## Decisões da task
- O nome se escreve `Caoscracia`.
- Os contratos e as explicações antigos em `docs/tasks/` são histórico e ficam com o nome antigo.
- As chaves do `localStorage` (`arena97_...`) e o prefixo das salas (`fps-p2p-`) não têm o nome do jogo e não mudam. Assim ninguém perde o perfil salvo.
- O endereço do repositório no GitHub não muda nesta task.

## Comportamentos
1. O título da página é `Caoscracia — FPS Multiplayer P2P`, e o título do `README.md` é `# Caoscracia — FPS Multiplayer P2P Retrô`.
2. `public/logo.svg` e `public/logo-dark.svg` mostram "CAOS" em vermelho, com as letras tortas de carimbo, e "CRACIA" reto, em preto no claro e em `#e6e3d8` no escuro. As letras que já existem mantêm o desenho, os pixels e a sombra `#e3e0d4`. O "I" novo segue o traço de 3 pixels e a altura do "R" e do "A" retos.
3. O `aria-label` dos dois logos e o `alt` das duas imagens dizem `Caoscracia`.
4. O logo escuro só troca `#1d1d19` por `#e6e3d8`. A ordem das cores continua `#e3e0d4`, `#b3201a`, `#1d1d19`.
5. O espaço entre as letras fica igual ao de hoje, sem buraco no lugar do "H". O `viewBox` se ajusta ao desenho, e `width` e `height` no `index.html` são 4 vezes o `viewBox`.
6. `docs/estilo_grafico.md` usa o nome novo.

## Nunca
- Nunca sobra "Chaoscracy" em `index.html`, `README.md`, `docs/estilo_grafico.md`, `src/` ou `public/`.
- Nunca mudam as cores, o tamanho na tela ou a posição do logo no menu.

## Testes
`tests/menu_theme.test.js`: o teste do `alt` passa ao nome novo, mais um teste do item 1, do item 3 e do primeiro "Nunca".
