# Task 23: queixo fendido

Pedido do usuário (2026-12-23): "adicione nos rostos um queixo fendido".

## Comportamentos
1. `faces.cleft_chin`: "Queixo Fendido", "Covinha no meio do queixo", na aba "Rosto".
2. O desenho é um queixo um pouco saliente, na cor da pele em uso, com um sulco vertical curto no meio. O sulco usa a pele com 70% do brilho.
3. A pele em uso vem de `skinInUseHex`: tom, cor da paleta ou o amarelo da roupa de frango.
4. A fileira de cores da aba "Rosto" fica desativada nesta peça, porque ela é pele.
5. As máscaras que escondem a barba escondem também o queixo. Nada atravessa a balaclava, a máscara caveira, a gola ou os coletes.
6. A peça tem ícone próprio, com a pele em uso. A escolha fica salva e chega aos outros jogadores.

## Nunca
- Nunca muda a malha de acerto nem as outras peças de rosto.

## Onde cada peça vai
A malha em `src/cosmetic_accessories.js`. Ligações em `src/config.js`, `src/player.js`, `src/textures.js` e `src/color_row.js`.

## Testes
`tests/cleft_chin.test.js` (novo), um teste por comportamento.
