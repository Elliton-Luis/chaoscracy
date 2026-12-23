# Task 21: explicação do HUD em tela estreita

A vida, as utilitárias e a munição não ficam mais umas sobre as outras no celular.

- **Antes:** os três blocos dividiam a mesma linha do rodapé, com posições feitas para tela larga.
- **Agora:** até 700 px de largura, as utilitárias ficam em uma linha acima. A vida fica à esquerda e a munição à direita.
- **Onde:** só regras novas em `@media`, no fim de `style.css`. Nenhuma linha antiga mudou.
- **Modo tático:** a parte dele fica em `coup_hud.css` e vai no commit da task 15.

## Provas
O orquestrador mediu os blocos no navegador, em 360 × 640, 420 × 800 e 640 × 360. A menor folga no rodapé é de 34 px, e nada sai da tela. Em 1280 × 720, os blocos do rodapé e a mira têm a mesma posição de antes.

## Limites
- Na tela de morte, a caixa ainda cobre a mira. A pessoa não pode atirar nesse momento.
- Em 360 × 640, essa caixa cobre também parte do nome da sala.
- Sem prova: um celular real, a barra do chefe e o painel de desafios do treino.
