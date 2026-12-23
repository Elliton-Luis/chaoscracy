# Task 22: roupas neutras e cor dos detalhes

Pedido do usuário (2026-12-23): "da polo tire a barra marrom, deixe as roupas o mais neutras possiveis, o player quem escolher cor e tudo mais" e "o gorro do ursinho de uma cor só tbm" e "adicione uma camisa lisa normal".

## Decisões
- "Barra marrom" é o cinto das polos.
- **Peças comuns:** `comum_urbano`, `comum_casual`, `polo_branca`, `polo_lisa`, `polo_bordo` e as sete peças da aba "Calças". Fardas, terno e fantasias não mudam, porque o detalhe define a peça.

## Comportamentos
1. As três polos não têm cinto. O corpo da polo cobre o lugar dele, sem vão entre o tronco e a calça.
2. A calça original das três polos passa a ser cinza neutro, `0x4b5563`.
3. Há duas vagas novas de cor: `outfitTrim` ("Detalhes", na aba "Roupas") e `pantsTrim` ("Detalhes", na aba "Calças"). Cada uma aceita as 20 cores e `original`.
4. `outfitTrim` pinta: a listra, a gola e os punhos das polos; o painel do peito da jaqueta e do moletom.
5. `pantsTrim` pinta o `detailColor` da peça: bolsos, rasgos, listras, barra e flores.
6. Com a peça colorida e o detalhe em `original`, o detalhe das calças e a gola da `polo_lisa` usam a cor da peça, em tom mais escuro (fator 0,7 nas calças e 0,85 na gola). A listra das outras polos e o painel do peito mantêm a cor original.
7. A fileira "Detalhes" fica desativada nas peças sem detalhe que ela possa pintar: fardas, terno, fantasias e "Da Roupa".
8. A prévia e o ícone mostram a cor do detalhe. A escolha fica salva e chega aos outros jogadores. Um perfil antigo, sem as vagas novas, vale `original`.
9. O gorro de ursinho (`bear_beanie`) tem uma cor só: tricô, barra, abas, orelhas e pompom usam a cor da vaga `headgear`. O padrão é o creme de hoje. O relevo continua visível só pela forma e pela luz, e o desenho não muda.
10. A aba "Roupas" ganha `camisa_lisa`: "Camisa Lisa", "Camiseta de uma cor só, de manga curta". Ela tem gola redonda rente ao pescoço e uma cor só, cinza claro `0xd4d4d8` por padrão. Não tem botão, listra, bolso, estampa nem cinto. A manga cobre a metade de cima do braço, e o resto do braço mostra a pele em uso. A cor da vaga `outfit` pinta a peça toda, e a fileira "Detalhes" fica desativada nela. A calça original é o cinza neutro `0x4b5563`.

## Nunca
- Nunca fardas, terno e fantasias mudam de visual.
- Nunca um valor inválido da rede chega ao desenho: a normalização de `src/appearance.js` cobre as vagas novas.
- Nunca muda a malha de acerto.

## Onde cada peça vai
`src/piece_colors.js`, `src/color_row.js`, `src/leg_wear.js`, `src/config.js`, e as ligações em `src/player.js`, `src/textures.js` e `src/ui.js`.

## Testes
`tests/neutral_wear.test.js` (novo), um teste por comportamento. Os testes das tasks 14, 16 e 18 que fixam o cinto, a calça verde, as oito vagas ou o detalhe original mudam só nesses pontos.
