# Task 16: aba de calças e shorts

Pedido do usuário (2026-12-23): "adicione uma aba de calças e shorts eu quero minha calça azul com sapatos pretos".

## Decisões
- As peças são roupas comuns, de criação própria. Não há conjunto pronto, rosto nem cabelo de personagem.
- As peças só mudam a aparência: nunca vida, velocidade, área de acerto ou dano.
- Cada peça traz o próprio calçado.

## Comportamentos
1. A janela de personagem e a de convite ganham a aba "Calças", depois de "Roupas". As abas cabem em 1280 × 720, 960 × 540 e 420 × 800.
2. O catálogo é `COSMETICS.pants`, e a escolha fica em `appearance.pants`:

| id | Nome | Visual | Calçado |
|---|---|---|---|
| `none` | Da Roupa | calça e calçado da roupa, como hoje | da roupa |
| `jeans_azul` | Calça Azul | jeans azul `0x4a78b0`, com costura lateral e bolsos | sapato preto `0x18181b` |
| `jeans_rasgado` | Jeans Rasgado | azul-escuro `0x26364f`, com rasgos no joelho | bota marrom `0x5b3a21` |
| `cargo_grafite` | Cargo Grafite | grafite `0x3f4247`, com bolsos laterais | bota preta `0x18181b` |
| `xadrez` | Calça Xadrez | vermelho-escuro `0x7a2430`, com listras cruzadas | tênis branco `0xe7e5e4` |
| `short_esportivo` | Short Esportivo | verde `0x1f7a5c`, com listra lateral | tênis branco |
| `bermuda_jeans` | Bermuda Jeans | azul `0x54749c`, com barra dobrada | tênis preto |
| `bermuda_florida` | Bermuda Florida | laranja `0xd9772b`, com flores claras | chinelo `0x292524` |

3. O short e as bermudas mostram a perna abaixo do joelho na cor do tom de pele escolhido. Com a roupa de frango, a perna segue o amarelo da fantasia, como as mãos e o rosto.
4. O padrão é `none`. Um perfil salvo sem `pants`, ou com valor desconhecido, vale como `none` e não perde as outras escolhas.
5. A escolha fica salva e chega aos outros jogadores. Uma mensagem de rede com valor desconhecido, ou que não seja texto, vale como `none`.
6. Cada peça tem ícone próprio e aparece na prévia 3D na hora.
7. A peça anda com a perna, inclusive agachado, e pisca ao receber dano como as calças de hoje.
8. O corpo de quem morre usa a mesma calça.

## Nunca
- Nunca uma peça muda as malhas de acerto.
- Nunca o visual muda para quem usa `none`.

## Onde cada peça vai
`src/config.js` (`COSMETICS`, `DEFAULT_APPEARANCE`), `src/player.js`, `src/textures.js`, `src/ui.js` e `index.html`. O desenho das pernas vai para `src/leg_wear.js` (novo).

## Testes
`tests/leg_wear.test.js`, um teste por comportamento. O orquestrador vê as abas e as peças no navegador.
