# Task 14: polo branca e peças novas de personagem

Pedido do usuário (2026-12-23): "vamos add algumas features para os personagens poderem usar, adicione uma blusa polo branca".

## Decisões
- As peças são genéricas e de criação própria. Nenhuma copia personagem, marca, logotipo ou uniforme real.
- As peças só mudam a aparência: nunca vida, velocidade, área de acerto ou dano.

## Comportamentos
1. `outfits.polo_branca`: "Polo Branca", "Polo com gola e listra bordô". Corpo e mangas `0xf1f5f9`, gola e punhos bordô `0x7f1d3a`, uma listra bordô horizontal no peito, dois botões, calça de sarja verde-escura `0x31473a`, tênis `0x292524`, cinto `0x4a3222`.
2. `headgears.headphones`: "Fone de Ouvido", com arco sobre a cabeça e duas conchas laranja.
3. `headgears.bandana`: "Bandana", faixa turquesa na testa com nó atrás.
4. `vests.backpack`: "Mochila", nas costas, com duas alças na frente. A descrição termina em "Puramente estético", como as outras.
5. `faces.round_glasses`: "Óculos Redondos", armação fina e lentes claras.
6. Cada peça aparece na aba certa da janela de personagem, com ícone próprio, e na prévia 3D.
7. A escolha fica salva e chega aos outros jogadores pelo caminho atual da aparência.
8. O cabelo continua visível com o fone, a bandana e os óculos.
9. Ao receber dano, a polo pisca como as outras roupas.

## Nunca
- Nunca uma peça muda as malhas de acerto (`hitMesh`, `headHitMesh`, `armHitMeshes`).
- Nunca uma peça que já existe muda de id, nome ou visual.

## Onde cada peça vai
`src/config.js` (`COSMETICS`), `src/player.js` (malhas) e `src/textures.js` (`createCosmeticIconDataURL`). Se a tela da sala ou o avatar listar peças por id, inclua as novas.

## Testes
`tests/new_cosmetics.test.js`: catálogo, normalização da aparência, malhas de cada peça, malhas de acerto iguais e ícone próprio. O orquestrador vê as peças no navegador.
