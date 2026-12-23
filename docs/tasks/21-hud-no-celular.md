# Task 21: HUD em tela estreita

Pedido do usuário (2026-12-23): "pode corrigir a tela de celular".

## Problema
Em 420 × 800, a barra de vida, as utilitárias (granada e flash) e o bloco de munição ficam umas sobre as outras, no rodapé da partida.

## Comportamentos
1. Até 700 px de largura, a vida, as utilitárias, a munição e a habilidade da arma não se tocam: há pelo menos 6 px entre os blocos.
2. As utilitárias ficam em uma linha acima. A vida fica à esquerda e a munição à direita, na linha de baixo.
3. Nada sai da tela em 360 × 640, 420 × 800 e 640 × 360 (celular deitado).
4. Nada cobre a mira, o placar, o HUD do Golpe de Estado nem a caixa de morte. A caixa de morte fica acima do rodapé.
5. A lista de eliminações não cobre a mira.
6. Acima de 700 px de largura e de 420 px de altura, nada muda.

## Nunca
- Nunca a correção muda textos, cores ou regras do jogo.

## Onde cada peça vai
Só CSS: `style.css` e, para o modo tático, `coup_hud.css`.

## Prova
O orquestrador mede os retângulos dos blocos no navegador, nos três tamanhos, com e sem o modo tático, e compara 1280 × 720 com a versão anterior.
