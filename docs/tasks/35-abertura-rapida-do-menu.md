# Task 35: o menu abre rápido e sem fundo preto

## Objetivo e porquê
Pedido do usuário, 2026-12-25: "pode reduzir bem a qualidade do mapa do menu, para ele carregar o mais rápido possivel atualmente ele muitas vezes fica com o fundo preto por 3-4 s".

## O que a medição mostrou (Edge sem janela, placa de vídeo simulada, PC ocupado)
O primeiro quadro saiu em 10,8 s. Os maiores gastos de JavaScript: mapa 3D do menu (montar cerca de 0,8 s, primeiro desenho cerca de 1,7 s), lista de regras fechada (1,5 s) e murinhos da task 31 (1,2 s de CPU em `config.js`). O menu desfoca o fundo, então o detalhe do mapa não aparece.

## Decisões
- O fundo do menu vira uma imagem pequena do Complexo Industrial, no CSS. O navegador a mostra antes do JavaScript.
- O jogo não monta nem desenha mapa 3D fora da partida. O mapa é montado quando a partida ou o mapa de teste começa.
- Custo aceito: a primeira partida monta o mapa e os shaders na entrada, trabalho que hoje o menu adianta.

## Comportamentos
1. A imagem do fundo tem até 30 KB, aparece por CSS sem JavaScript e cobre a tela em qualquer proporção. A cor de fundo por trás dela é próxima da cor média da imagem, nunca preta.
2. O aspecto continua o de hoje: mesmo desfoque e mesmos tons no claro e no escuro. Um movimento lento por `transform` é permitido, e `prefers-reduced-motion` o desliga.
3. O construtor de `Game` não cria `World`. No menu e na sala de espera, `renderer.render` da cena da partida não é chamado.
4. Ao começar a partida (host, convidado, revanche, mapa de teste), o mapa certo é montado e o canvas aparece. Ao voltar ao menu, o `World` é liberado e a imagem volta.
5. Entrar na partida no Complexo Industrial, o mapa padrão, monta o mapa: a comparação de `id` em `_loadMap` não o pula.
6. A lista de regras é montada quando a pessoa a abre, e abre igual a hoje. O modo de teste de regras continua a funcionar.
7. `coupSites` dos mapas que não definem os seus vem de uma tabela fixa, com os mesmos pontos que o cálculo dá hoje. `config.js` não chama `findZoneSpots` ao carregar.
8. Carregar `config.js` custa no máximo 25% a mais de CPU que na versão publicada (cerca de 0,4 s neste PC).
9. O convite por link, a personalização com o boneco 3D e as configurações continuam a funcionar sem `World`.

## Nunca
- Nunca um erro por `this.world` nulo no menu, na sala, no meio de uma desconexão ou ao mudar as configurações.
- Nunca o canvas da partida anterior fica visível atrás do menu.
- Nunca os murinhos mudam de lugar por causa da tabela.

## Onde
`index.html`/`style.css` ou `menu.css` (fundo), `public/menu-bg.*` (imagem), `src/game.js`, `src/ui.js`, `src/coup_cover.js` e `src/coup_site_table.js` (novo). O ciclo de imports de `config.js` com `zone_spots.js` deixa de existir: desfaça os contornos feitos só por causa dele.

## Testes
`tests/menu_startup.test.js`, mais os testes antigos que supõem um `World` no menu.
