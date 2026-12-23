# Task 17: gorro de ursinho

Pedido do usuário (2026-12-23): só o gorro claro com orelhas, como uma peça comum de criança.

## Decisão
O desenho é próprio: um gorro de tricô de inverno. Ele não é um capuz fechado, não cobre o pescoço e não tem recorte oval no rosto.

## Comportamentos
1. `headgears.bear_beanie`: "Gorro de Ursinho", "Tricô creme com orelhas e cordões".
2. O gorro cobre só o alto da cabeça, até a testa. O rosto inteiro, a nuca e o pescoço ficam à mostra.
3. O corpo é creme `0xeadfc8`, com uma barra dobrada caramelo `0xb9783f` e duas linhas de tricô em volta.
4. As duas orelhas são redondas e largas, caramelo, com o centro rosa `0xe3a3a0`. Elas ficam nos lados do alto, e não no topo.
5. Duas abas creme descem até a orelha da pessoa, cada uma com um cordão caramelo e um pompom na ponta.
6. O cabelo aparece abaixo da barra, na nuca e nos lados.
7. A peça aparece na aba "Cabeça", com ícone próprio, fica salva e chega aos outros jogadores.
8. O gorro combina com todas as peças de rosto, sem cobrir óculos, barba ou tapa-olho.

## Nunca
- Nunca a peça muda as malhas de acerto ou as peças que já existem.

## Onde cada peça vai
`src/config.js`, `src/cosmetic_accessories.js`, `src/player.js`, `src/textures.js` e a cor do avatar em `src/ui.js`, como a bandana da task 14.

## Testes
`tests/new_cosmetics.test.js`, no modelo da bandana. O orquestrador vê a peça no navegador.
