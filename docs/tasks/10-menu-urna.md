# Task 10: menu em forma de urna eletrônica

## Objetivo e porquê
Pedido do usuário: "coloque um blur no fundo do menu e faça um remake das texturas e interface do menu, cores, nome, texturas, mantenha só o formato de etapas". O jogo é sobre votar, e o menu passa a ser uma urna eletrônica em pixel art: corpo de plástico, tela de cristal líquido e teclas coloridas.

## Decisões da task (propostas pelo Claude, o usuário aprova pela imagem)
- O nome do jogo continua Chaoscracy. O que muda é o desenho do letreiro.
- A urna é genérica. Nunca use brasão, sigla, texto ou marca da Justiça Eleitoral, número de partido ou nome de candidato.
- O menu não usa mais azul-escuro com âmbar, gradiente, brilho em volta das bordas nem emoji.
- Fase 1, esta task: só `#menu-screen`. As janelas (armas, personagem, regras, sala, configurações) vêm depois da aprovação do usuário. As cores e as texturas ficam em variáveis CSS, prontas para elas.

## Direção visual
| Parte | Como é |
|---|---|
| Fundo | A arena 3D continua visível, com desfoque de 8 px e um véu escuro leve |
| Corpo | Plástico cinza-claro quente (perto de `#c4c1b5`), com granulação em pixel, chanfro claro em cima e escuro embaixo, parafusos nos cantos e sombra dura |
| Tela | Cristal líquido verde-acinzentado claro (perto de `#cdd8c4`), tinta quase preta esverdeada (perto de `#18211b`), moldura preta afundada e linhas de varredura muito leves |
| Teclas | Blocos altos com face, lateral mais escura e texto em maiúsculas. Descem ao clicar |
| Cores das teclas | Verde: avançar e criar sala. Laranja: voltar. Branca: ações secundárias. Preta: entrar por código |
| Escolha | Cada opção tem um quadrado de voto. A marcada fica com a cor invertida (fundo de tinta, texto de tela) e um X no quadrado |
| Letra | Uma fonte de pixel com acentos do português nos títulos, abas e teclas. O texto pequeno usa a fonte do sistema |
| Letreiro | `public/logo.svg` novo, em pixel: "CHAOS" em letras tortas de carimbo vermelho, "CRACY" reto em preto, para ler sobre o plástico claro. `public/icon.svg` acompanha: uma urna eletrônica pequena |

## Composição (1280 × 720)
- Em cima, no plástico: letreiro à esquerda; à direita, nome do jogador e entrada por código.
- No meio, à esquerda e maior: a tela, com as quatro etapas no topo dela e o conteúdo da etapa embaixo.
- No meio, à direita: a coluna de teclas. Em ordem: Próximo ou Criar Sala (o mesmo lugar, a maior), Voltar, e depois Mapa de Teste, Todas as Regras e Configurações.
- Em 420 px, tudo se empilha: letreiro, campos, tela, teclas.

## Comportamentos
1. O formato de etapas continua: Sala, Modo, Times, Personagem, com número, nome, resumo e etapa concluída. Cliques, setas, foco e "Próximo"/"Voltar" funcionam como hoje.
2. "Criar Sala" só aparece na última etapa, no lugar de "Próximo". Na primeira etapa, a tecla "Voltar" some sem mover as outras.
3. Todos os `id`, `name`, `value` e `data-*` do menu continuam iguais. `#menu-status` continua visível para erro e carregamento, com cor de erro legível.
4. O menu cabe em 1280 × 720 sem rolagem, com a mesma altura nas quatro etapas. Em 420 px só há rolagem vertical.
5. Todo texto tem contraste de 4,5 para 1 ou mais. O foco do teclado é visível em abas, opções, campos e teclas.
6. Com `prefers-reduced-motion`, nada se move.
7. As teclas têm ícone em pixel (SVG), sem emoji.

## Onde cada peça vai
- `menu.css` (novo): todo o visual do menu, com as variáveis `--urna-*`. Regras antigas do menu que ficarem sem uso saem de `style.css`. As que outra tela usa ficam.
- `src/menu_textures.js` (novo): desenha as texturas pequenas (plástico, tela) em canvas com semente fixa, como `src/textures.js`, e as entrega em variáveis CSS. Elas são desenhadas uma vez.
- `public/fonts/`: o arquivo da fonte (licença aberta) e o texto da licença. Nenhum pedido a servidor externo.
- `index.html`, `src/ui.js`: só o necessário.

## Nunca
- Nunca muda uma regra, um campo enviado à rede ou o perfil salvo.
- Nunca muda o visual da partida, das janelas ou da sala de espera nesta fase.
- Nunca há tecla ou texto que não faz nada.

## Fase 2: as outras telas (aprovada pelo usuário em 2026-12-22: "pode fazer as telas como urnas")
O visual da urna vale também para: votação de regra, votação de mapa, sala de espera, armas iniciais, personagem, catálogo de regras, configurações, fim de partida, pausa e hub de armas. O HUD da partida não muda.

1. Cada opção de votação mostra a tecla numerada, o ícone, o nome e o texto. O voto dado mostra "SEU VOTO". O tempo fica no visor.
2. O fim de partida é uma tira de papel impressa. O texto cita a tecla que existe: "Votar Mapa", e não "Jogar Novamente".
3. Na tela do personagem, as teclas de girar não cobrem o boneco.
4. Verde confirma, laranja volta, branco é secundário e vermelho só sai da sala.
5. Todos os `id`, `name`, `value`, `data-*`, atalhos de teclado e textos de estado continuam iguais. Votos ocultos continuam ocultos.
6. Listas longas rolam dentro da tela. Tudo cabe em 1280 × 720. Em 420 px só há rolagem vertical.
7. Nunca texto do jogador entra como HTML.
