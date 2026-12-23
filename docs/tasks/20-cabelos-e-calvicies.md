# Task 20: aba de cabelos, com calvícies

Pedido do usuário (2026-12-23): "adicionar diversos tipos de calvice, vai ser engraçado" e "com apenas alguns fios" espalhados "na cabeça só na parte de cima".

## Decisões
- O cabelo vira uma escolha própria, separada da roupa: `appearance.hairstyle`, em `COSMETICS.hairstyles`.
- Os desenhos são próprios. O pedido de "2 fios" vira um fio só, em dois estilos, `strand_wavy` e `strand_braid` (pedido do usuário: "imagina 1 fio com varios tipos de cabelo"). Cada estilo tem sempre um fio, nunca dois.

## Comportamentos
1. A janela ganha a aba "Cabelo", depois de "Calças". A fileira "Cabelo" da task 18 sai da aba "Cabeça" e vai para ela.
2. O catálogo:

| id | Nome | Desenho |
|---|---|---|
| `default` | Cabelo Comum | o cabelo de hoje |
| `friar` | Frade | coroa de cabelo em volta da cabeça toda, com o alto redondo careca |
| `sides_only` | Só dos Lados | dois tufos cheios acima das orelhas, que saem para fora, e nuca e alto carecas |
| `top_only` | Só o Tampo | um bloco de cabelo no alto, com lados e nuca raspados |
| `strand_wavy` | Fio Ondulado | um fio em pé, com três ondas largas |
| `strand_braid` | Fio Trançado | uma trança fina até a nuca, com um elástico colorido na ponta |
| `comb_over` | Tiozinho | cabelo cheio e baixo dos lados e na nuca, com costeletas e têmporas grisalhas; da risca, acima de uma orelha, saem quatro mechas chatas de comprimentos diferentes, coladas na careca e penteadas para o outro lado; a última é curta e escapa sobre a testa |
| `sparse_top` | Poucos Fios | careca, com sete fios curtos só no alto, espalhados sem ordem, cada um com altura e inclinação próprias; lados e nuca carecas |
| `shiny_bald` | Careca Brilhante | sem cabelo, com um brilho branco em forma de estrela que pisca de vez em quando |
| `afro` | Afro | volume grande e redondo em volta da cabeça, com o rosto livre |
| `long_straight` | Longo Liso | cabelo liso até o meio das costas, com risca no meio |
| `long_wavy` | Longo Ondulado | cabelo até os ombros, com ondas largas nas pontas |
| `curly` | Cacheado | cachos cheios no alto e dos lados, até a altura do queixo |
| `dreads` | Dreads | dreads grossos de comprimentos diferentes, soltos até os ombros |
| `box_braids` | Tranças | várias tranças finas até as costas |
| `cornrows` | Trança Nagô | fileiras rentes à cabeça, da testa até a nuca |
| `ponytail` | Rabo de Cavalo | cabelo preso atrás, com a ponta solta |
| `bun` | Coque | cabelo preso em um coque no alto |
| `mohawk` | Moicano | crista contínua da testa até a nuca, com 12 a 16 cm no ponto mais alto, e lados raspados |
| `quiff` | Topete | frente alta jogada para trás, com os lados curtos |
| `bob` | Chanel | corte reto na altura do queixo, com franja |
| `buzz` | Raspado | cabelo bem baixo, rente à cabeça |
| `mullet` | Mullet | curto na frente e comprido na nuca |

3. O padrão é `default`. Um personagem salvo fica igual, e um valor inválido vale `default`.
4. A parte careca usa a cor da pele em uso, tom ou paleta. O cabelo usa a cor escolhida, ou a original da roupa.
5. As peças de cabeça que já escondem o cabelo de hoje escondem também estes estilos. Com fone, bandana e gorro, nada atravessa a peça.
6. O brilho da careca aparece por 0,4 s a cada 6 s, só como desenho, sem iluminar o cenário. Ele não aparece com o jogador invisível, morto ou com peça na cabeça.
7. Cada estilo tem ícone próprio, com o cabelo visível no modo claro e no escuro, fica salvo e chega aos outros jogadores.
8. O avatar da lista de jogadores mostra careca ou cabelo conforme o estilo.

9. Os dois estilos `strand_*` usam a mesma careca. O fio balança de leve ao andar e ao pular, e fica parado com a pessoa parada.
10. Pedido de 2026-12-23: "tire os cabelos fios, deixe só 2, vc vai criar novos cabelos, afro, longo, cacheado, dreads, todos os estilos". A aba tem 23 estilos. A ordem é: comum, cabelos cheios, calvícies, um fio.
11. O cabelo comprido balança de leve ao andar, não entra no tronco, nos coletes nem na mochila, e não cobre os olhos.
12. Com boné, quepe, cartola, gorro, capacete e fone, o volume do alto some ou baixa, e o comprimento de trás continua. As peças que fecham a cabeça toda escondem o cabelo inteiro. Os dois estilos `strand_*` somem inteiros com essas peças, também a trança.
13. Em primeira pessoa, o cabelo não aparece na tela.

## Nunca
- Nunca um estilo `strand_*` mostra mais de um fio.
- Nunca as mechas do `comb_over` ficam em pé ou em arco solto: elas ficam coladas na cabeça. As têmporas ficam grisalhas em qualquer cor de cabelo.
- Nunca os fios do `sparse_top` formam arcos, cruzam a cabeça ou ficam em fila: são fios curtos, com a ponta livre, de 4 a 7 cm de altura. Cada um tem 1,2 cm de espessura, para aparecer a 10 m de distância.
- Nunca um cabelo copia o de um personagem conhecido.
- Nunca um estilo muda as malhas de acerto.
- Nunca o visual muda para quem usa `default`.

## Onde cada peça vai
`src/hairstyles.js` (novo). Ligações em `src/config.js`, `src/appearance.js`, `src/player.js`, `src/textures.js`, `src/ui.js` e `index.html`.

## Testes
`tests/hairstyles.test.js`, um teste por comportamento. O orquestrador vê os estilos no navegador, de frente, de lado e de costas.
