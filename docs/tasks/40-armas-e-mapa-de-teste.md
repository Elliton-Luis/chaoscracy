# Task 40: railgun, Dois Canos e mapa de teste

## Objetivo e porquê
Pedidos do usuário, 2026-12-25: "reduza em 80% a velocidade de carga do railgun"; "a 2 de doids canos deve ter 2 tiros"; "Melhore o lobby, uma parte só de tiro melhor o parkou, amude tudo, faça um mapa de teste melhor". O usuário confirmou os números abaixo e deu um prazo de 5 minutos.

## Armas
1. Railgun: `reloadTime` 2,5 → 0,5 s. O resto não muda.
2. Dois Canos: `magSize` 6 → 2. Um clique continua a dar 2 tiros, e depois ela recarrega. O `summary` mostra 2 no fim, no lugar de 6.

## Mapa de teste (`shooting_range`)
3. O nascimento fica numa praça central, com duas saídas marcadas: tiro de um lado, parkour do outro.
4. **Área de tiro:** raias separadas por muretas, com alvos a 10, 20, 30 e 40 m, e uma parede para marcas de tiro e explosões. Os bonecos de treino ficam nela, no chão firme.
5. **Parkour:** longe da linha de tiro. Três percursos, fácil, médio e difícil, com 12 a 20 saltos cada, todos possíveis com a física do jogo. Quem cai volta ao começo ou ao ponto salvo, com a regra que já existe.
6. O resto do mapa de teste continua a funcionar: regras de teste, bonecos, checkpoints, medalhas e troca de arma.

## Nunca
- Nunca um salto impossível. Prove com `stepPlayerPhysics`.
- Nunca uma medalha antiga da pessoa se perde.

## Onde
Armas: `src/config.js` e `src/base_weapons.js`. Mapa: `src/practice_challenges.js`, `src/practice_range.js` (novo) e só o bloco `shooting_range` de `src/config.js`.
