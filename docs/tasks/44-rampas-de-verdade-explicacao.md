# Task 44: explicação do código

## O que mudou no jogo
- Toda rampa, em todos os mapas, virou uma prancha inclinada com fundo. Antes ela era uma cunha sem a face de baixo.
- O tiro de baixo bate na rampa. Quem está em cima fica coberto.
- A rampa tem vigas nos lados, travessa na junção de cima, apoios até o chão e escoras.
- O vão embaixo é passagem de verdade.

## 1. A prancha: `src/ramp_geometry.js` e `src/ramp_faces.js`
- `createRampGeometry` monta as faces de cima, de baixo, dos lados e da ponta alta. A face de cima fica onde estava.
- O fundo fica 0,3 m abaixo da face de cima e nunca passa de `yLow`. Por isso a ponta baixa termina rente ao piso.

## 2. O acabamento: `src/ramp_trim.js` e `src/ramp_supports.js`
- `RAMP_FINISHES` guarda as medidas e o tom de cada material: madeira, metal, tijolo, concreto e gelo.
- `addBeam` faz a viga do lado. Ela começa sem altura na ponta baixa e cresce na subida.
- `addTie` faz a travessa na ponta alta. Rampa com mais de 6 m ganha outra no meio.
- `findSupportBase` acha o piso embaixo do apoio. O apoio não nasce com menos de 1,5 m, com mais de 9 m, dentro de um bloco ou sobre outra rampa.
- `findEndGap` mede a folga entre a ponta alta e o piso de destino. `addLandingLip` fecha folgas de até 0,6 m, só no desenho.
- Os apoios e as escoras param tiro, mas não barram o jogador.

## 3. Passar embaixo: `src/physics.js` e `src/ramp_solid.js`
```js
const ceiling = getRampCeilingOver(ramp, state.x, state.z, radius);
if (ceiling === null || playerTop <= ceiling + 0.01) continue;
```
- `getRampCeilingOver` devolve a altura do ponto mais baixo da prancha sobre o corpo.
- Se a cabeça cabe ali, a colisão não faz nada, e o jogador anda no vão.

```js
retreatFromRampCeiling(state, ramp, radius, height)
```
- Quem anda por baixo até a ponta baixa volta no sentido da subida, só o necessário para a cabeça caber. Ele não sobe na rampa nem sai do outro lado.
- Na parte vertical, quem pula embaixo para no fundo inclinado. A face de cima não puxa mais quem está no vão.

## 4. Linha de visão: `src/physics.js`
```js
Object.defineProperty(colliders, 'ramps', { value: mapData.ramps ?? [] });
```
- A lista de blocos leva as rampas numa propriedade escondida. Quem percorre a lista continua a ver só blocos.
- `hasLineOfSight` lê essa propriedade e chama `doesSegmentCrossRamp`. Essa função descarta primeiro a rampa que está longe da linha.
- Fogo, cola, puxão, golpe, Companhia e Caçador Imortal param na rampa.
- O dano da explosão de foguete e de granada já atravessava lajes. Ele atravessa a rampa também. Isso não mudou.

## 5. Granada: `src/world.js`
`findRampCeiling` faz a granada bater no fundo da rampa e voltar. Antes ela atravessava.

## 6. Correções da revisão
- A travessa da ponta alta termina 0,005 m depois da prancha. No mesmo plano, as duas faces piscavam.
- `TOUCHING_GAP` é 0,02 m. Com 0,1 m, frestas de 8 a 10 cm ficavam abertas.
- `findBlinkLanding` (`src/world.js`) usa `isStuckUnderRamp` e recusa o pouso onde a cabeça não cabe embaixo da rampa. Antes, a física empurrava a pessoa alguns metros.

## 7. Testes
- `tests/ramp_geometry.test.js`: desenho, tiro, projéteis, linha de visão e limites de peso, em todos os mapas.
- `tests/ramp_passage.test.js`: passagem embaixo, pulo, volta, Caçador e subida, nas quatro direções.
- `tests/party_rules.test.js`: a rampa agora protege do meteoro, como um telhado. `docs/tasks/11-regras-divertidas.md` diz o mesmo.
- `tests/map_sightlines.js`: funções de ajuda para andar pelo mapa e simular o Caçador.
- `tests/arena.test.js`: o teste da lateral sólida usa agora um ponto onde o corpo não cabe.

## 8. O que fica para depois
Quatro rampas não encostam em nada na ponta alta: `arena_01` #9, `pyramid_oasis` #8 e #9 e `cargo_dock` #4. O número é a posição na lista `ramps` do mapa. A folga passa de 0,6 m, então a correção é no mapa.
