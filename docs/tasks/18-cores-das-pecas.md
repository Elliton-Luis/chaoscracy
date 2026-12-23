# Task 18: polo lisa, polo bordô e 20 cores por peça

Pedidos do usuário (2026-12-23): "permitir que a pessoa escolha a cor de todas as peças, a gente dá 20 cores e ela escolhe, incluindo tom de pele"; "a polo tem que ter uma lisa e uma bordô"; "eu quero sempre um tom claro e um tom escuro, branco, vermelho, verde, azul, amarelo, laranja, roxo, rosa preto e cinza".

## Decisões
- As peças continuam roupas comuns, com desenho próprio. Não há conjunto pronto de personagem.
- A cor só muda a aparência.
- A cor muda a parte principal da peça. Os detalhes (listra, flores, gravata, solas, insígnias, lentes) ficam com a cor original.

## Polos
1. `outfits.polo_lisa`: "Polo Lisa", "Polo de uma cor só, com gola e botões". Branca, com gola e punhos na mesma cor, um pouco mais escuros, e sem listra.
2. `outfits.polo_bordo`: "Polo Bordô", "Polo bordô com gola e listra creme". Corpo `0x7f1d3a`; gola, punhos e listra `0xeadfc8`.
3. `polo_branca` continua igual. As três usam a mesma função de desenho.

## Paleta
4. `PIECE_COLORS` tem 20 cores, nesta ordem, claro antes de escuro:

| Cor | Claro | Escuro |
|---|---|---|
| Branco | `white_light` `#f8fafc` | `white_dark` `#d6d3c8` |
| Vermelho | `red_light` `#ef5350` | `red_dark` `#8e1b1b` |
| Verde | `green_light` `#66bb6a` | `green_dark` `#1f5a2c` |
| Azul | `blue_light` `#64a8f0` | `blue_dark` `#1e3a78` |
| Amarelo | `yellow_light` `#ffe066` | `yellow_dark` `#b8860b` |
| Laranja | `orange_light` `#ffa552` | `orange_dark` `#b4500f` |
| Roxo | `purple_light` `#b07ce8` | `purple_dark` `#4f2683` |
| Rosa | `pink_light` `#f8a5c8` | `pink_dark` `#b02a68` |
| Preto | `black_light` `#3a3a40` | `black_dark` `#1c1c21` |
| Cinza | `gray_light` `#b4b8be` | `gray_dark` `#5f646c` |

O nome mostrado é "Vermelho claro", "Vermelho escuro", e assim por diante.

## Escolha
5. `appearance.colors` tem as chaves `outfit`, `pants`, `shoes`, `headgear`, `face`, `vest`, `hair` e `skin`. Cada valor é um id da paleta ou `original`.
6. O padrão é `original` em tudo. Um personagem salvo antes desta task fica com o mesmo visual.
7. Cada aba mostra, acima da lista, uma fileira com "Cor original" e as 20 cores. A fileira muda a cor da peça da aba. O nome da cor aparece no `title` e no `aria-label`, e a escolhida tem `aria-pressed="true"`.
8. A aba "Calças" tem duas fileiras: "Calça" e "Calçado". Elas valem também com a opção "Da Roupa".
9. A aba "Cabeça" tem duas fileiras: "Peça" e "Cabelo". A aba "Rosto" tem uma fileira, que muda a barba, o bigode e a armação dos óculos.
10. A aba "Pele" mantém os 10 tons de hoje e ganha a fileira das 20 cores. Uma cor escolhida vale mais que o tom.
11. A fileira de uma peça "Sem..." fica desativada.
12. Trocar de peça mantém a cor escolhida. A prévia 3D e o ícone da peça escolhida mudam na hora.
13. A cor da roupa muda o tronco e as mangas. Na polo lisa, a gola e os punhos seguem a cor, um pouco mais escuros.
14. A cor da pele vale no rosto, nas mãos e nas pernas dos shorts. Com a roupa de frango, a pele continua amarela.
15. Ao receber dano, a peça pisca e volta à cor escolhida. O corpo de quem morre usa as mesmas cores.

## Rede e perfil
16. As cores ficam salvas e chegam aos outros jogadores pelo caminho atual da aparência.
17. Todo campo da aparência, antigo ou novo, só aceita um texto que seja chave própria do catálogo. Outro valor vale o padrão, sem erro. Isso corrige o `TypeError` de `outfit`, `headgear`, `vest`, `face` e `skinTone` com objeto malformado.

## Nunca
- Nunca uma cor muda as malhas de acerto.
- Nunca a cor da roupa muda a marca, a placa ou a cor do time.
- Nunca o visual muda para quem usa `original`.

## Onde cada peça vai
- `src/piece_colors.js` (novo): `PIECE_COLORS`, `COLOR_SLOTS`, `normalizePieceColors(raw)` e `pieceColor(colors, slot, original)`.
- `src/appearance.js` (novo): a normalização única da aparência, usada por `src/player.js` e `src/ui.js`.
- `src/color_row.js` (novo): a fileira de cores.
- `src/config.js`, `src/cosmetic_accessories.js`, `src/leg_wear.js`, `src/player.js`, `src/textures.js`, `src/ui.js`, `index.html`, `urna_windows.css`: as ligações.

## Cuidados
- `createCosmeticIconDataURL` guarda ícones por chave: a cor entra na chave.
- A janela cabe em 1280 × 720 com a fileira e pelo menos duas linhas de peças. Em 420 × 800, a fileira quebra em linhas. O modo claro e o escuro mostram a borda de todas as cores.

## Testes
`tests/piece_colors.test.js`, um teste por comportamento. O orquestrador vê a tela e as cores no navegador.
