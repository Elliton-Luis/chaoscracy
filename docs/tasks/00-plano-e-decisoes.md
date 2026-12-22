# Plano e decisões: mapa vivo, visual e modos novos

Decisões do usuário em 2026-12-22.

| Decisão | Escolha | Alternativa descartada |
|---|---|---|
| Escopo | Tudo o que a análise sugeriu, **exceto** a lista "Movimento": bandeiras, poeira, neve, vapor, tochas e pássaros | tudo |
| Ordem | 1 visual, 2 modos, 3 mapa interativo, 4 regras no mapa, 5 eventos dos mapas, 6 bots | modos primeiro |
| Estilo | Colorido e exagerado, com textura pixelada | PS1 sujo e sombrio |
| Gun Game | 15 armas, faca no fim; morrer para corpo a corpo volta uma arma | 10 armas; sem punição |
| Caça ao Líder | líder visível para todos; eliminar o líder vale 3 pontos, os outros valem 1; empate não marca ninguém | sem alternativa |
| Contratos | `docs/tasks/`, no Git | fora do Git |
| Entrega | Commit e push direto na `main`, sem PR. O usuário disse: "ele é meu e unicamente meu, pode fazer direto na main somente esse projeto" | um PR por feature |

O usuário pediu: "lembre a ideia é ser leve, é um jogo de navegador, pode usar sprites livres da internet se combinarem com o visual do jogo".

## Limites de peso (todas as features)
- No máximo 200 draw calls e 20.000 triângulos por cena de mapa, sem jogadores.
- Sem sombra dinâmica e sem pós-processamento.
- Imagens e sons novos: só CC0, no máximo 1 MB no total, com a fonte registrada em `docs/creditos.md`.

## Regras já aprovadas para as próximas features
- Gun Game: a eliminação com a arma atual ou com a faca avança uma arma. Todos levam a faca o tempo todo; sem isso, a punição por corpo a corpo nunca aconteceria. Quem elimina com a faca vence. As regras que forçam arma ficam fora da votação.
- O tempo da partida continua valendo nos modos novos. No fim dele, vence quem estiver na frente.
- A votação de regras passa a durar 15 s.

## Times e menu em abas (decisões do usuário em 2026-12-22)
O usuário pediu: "crie um modo de times, mesmo sendo por exemplo 5x5 pode começar com 2 players ou 1 player, ele só vai distribuindo [...] é bom refazer o menu inicial, vai ficar com coisa demais, seria bom se fossem abas na parte de cima como se fossem passos para criar uma sala".

| Decisão | Escolha | Porquê | Alternativa descartada |
|---|---|---|---|
| Alcance | Times é uma opção de Mata-mata, CTF e Zona Móvel | "só para esses 3 mesmo" | modo novo separado; times no Gun Game e na Caça ao Líder |
| Tamanho | O host escolhe de 2x2 a 4x4, como máximo. A partida começa com 1 jogador | "acho que 4x4 já é o limite do p2p" | 5x5 |
| Distribuição | Quem entra vai para o time com menos gente; no empate, para o time com menos pontos. Com diferença de 2 ou mais, o último que entrou no time maior muda ao renascer | "ele só vai distribuindo" | escolher o time; deixar 3x1 |
| Empate de pontos no fim | Vence o time que tinha menos jogadores 1 minuto antes do fim | "para o time não só sair 1 faltando pouco tempo" | contar os jogadores no último segundo |
| Time vazio no empate | Dá empate: um time sem jogadores não vence | proposto pelo Claude, confirmar | o time vazio vencer |
| Fogo amigo | Não existe, nem com explosão. O dano em si mesmo continua | "só é engraçada na primeira partida" | ligado; opção do host |
| Cores | 8 cores no círculo cromático. O host escolhe a do primeiro time, e o outro recebe a oposta | "o time oposto pega a cor oposta no círculo cromático, simplifique as cores para 8" | azul e vermelho fixos |
| Menu | Abas em passos, com o código da sala sempre visível | "o menu está exatamente como eu pensei" | menu de duas colunas |
| Entrega | Um commit por task; push só no fim | "faça o push só ao fim" | push por task |

O círculo tem um passo de 45 graus. Os pares são vermelho e ciano, âmbar e azul, lima e roxo, verde e rosa.
