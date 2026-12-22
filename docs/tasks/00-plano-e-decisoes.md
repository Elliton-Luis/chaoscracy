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
