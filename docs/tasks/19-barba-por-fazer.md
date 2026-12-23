# Task 19: barba por fazer e cavanhaque por fazer

Pedido do usuário (2026-12-23): barba por fazer no formato da barba comum, e outra só no cavanhaque, com o tom da pele mais escuro e meio cinza.

## Decisão
A peça é uma sombra contínua, que só escurece a pele, como uma barba raspada há um dia. Correção do usuário: "bem baixinhos só escurecendo a pele". Os pontos espalhados da primeira versão saem.

## Comportamentos
1. `faces.stubble_full`: "Barba por Fazer", "Sombra no queixo, no bigode e nas laterais". Segue a linha do maxilar, das costeletas ao queixo, no contorno da Barba Curta.
2. `faces.stubble_goatee`: "Cavanhaque por Fazer", "Sombra só no bigode e no queixo". As laterais do rosto ficam limpas.
3. A cor vem da pele em uso, tom ou cor da paleta: `stubbleColor(skinHex)` mistura 65% da pele com 35% do cinza `#4a4a4e`. A luminância do resultado é no máximo 78% da luminância da pele. Se passar, a função escurece o resultado até 78%. Se a pele tem luminância menor ou igual à do cinza, a função usa a pele com 55% do brilho.
4. A sombra é contínua, sem pontos soltos e sem buracos. A opacidade é 100% da cor do item 3 no miolo e cai em 3 degraus até sumir nas bordas (75%, 50%, 25%), em pixel art. Ela segue o maxilar, o bigode e as costeletas (ou o bigode e o queixo), sem formar um bloco oval em volta da boca. Vale igual para todas as peles.
5. A sombra fica rente à pele, sem volume visível de lado, e não treme com a pele.
6. As duas peças ficam na aba "Rosto", com ícone próprio, que usa a pele em uso.
7. A fileira de cores da aba "Rosto" muda a cor da sombra. Com `original`, vale a cor do item 3.
8. As máscaras que escondem o rosto escondem a sombra, como fazem com a barba de hoje.
9. A escolha fica salva e chega aos outros jogadores.

## Nunca
- Nunca o ícone usa uma pele diferente da pele do boneco: com a roupa de frango, os dois usam o amarelo.
- Nunca a peça muda as malhas de acerto ou as barbas que já existem.

## Onde cada peça vai
`src/stubble.js` (novo): `stubbleColor`, a textura e a malha. Ligações em `src/config.js`, `src/player.js`, `src/textures.js` e `src/ui.js` (a pele em uso chega ao ícone).

## Testes
`tests/stubble.test.js`, um teste por comportamento. O orquestrador vê a sombra no navegador, com pele clara, média e escura.
