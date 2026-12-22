# Task 04: ajuste de armas

## Objetivo e porquê
Deixar quatro armas mais fortes. Pedido do usuário: "aumente a velocidade do tiro de uma RPG e faça os morteiros (grande e o pequeno) explodirem ao chegarem perto do player, não só ao baterem mesmo, quanto mais perto, mais dano, aumente o dano das bolinhas de gude, aumente o dano das 12".

## Decisões da task
- "Velocidade do tiro" é a velocidade do foguete no ar, não a cadência. A Bazuca não muda.
- "As 12" são a Escopeta (`shotgun`) e a Shorty (`shorty`).
- O morteiro não explode ao entrar no raio. Ele explode quando para de se aproximar do jogador. Alternativa descartada: explodir na borda do raio, porque a distância seria sempre a mesma e chegar mais perto não daria mais dano.

## Valores
| Arma | Campo | Antes | Agora |
|---|---|---|---|
| `rpg` | `projectileSpeed` | 28 | 42 |
| `shotgun` | `damage` / `summary` | 18 / `8x18 dano · 6` | 22 / `8x22 dano · 6` |
| `shorty` | `damage` / `summary` | 20 / `2 tiros · 8x20 perto · Curta` | 24 / `2 tiros · 8x24 perto · Curta` |
| `slingshot` | `damage` | 46 | 60 |
| `heavy_mortar` | `proximityRadius` (novo) | não existe | 4.5 |
| `mortar_pistol` | `proximityRadius` (novo) | não existe | 2.2 |

O `summary` dos dois morteiros diz também que eles explodem perto do rival. Corrija o comentário `8 x 18 = 144` da Escopeta.

## Reaproveitar
- `World.stepRockets` em `src/world.js`, que já decide a detonação no host e no convidado.
- `hasLineOfSight` de `src/physics.js` e `World.getColliders()`.
- `Game._hostDetonateRocket`, que já reduz o dano com a distância: `max(0,25, 1 - distância / raio da explosão × 0,75)`. **Não mude essa conta.**

## Onde cada peça vai
- `src/config.js` e `src/odd_weapons.js`: os valores.
- `src/proximity_fuse.js`: a regra da aproximação, sem Three.js. `src/world.js` só chama a regra.

## Interface fixa
```js
// src/proximity_fuse.js
shouldDetonateNear(rocket, players, colliders) // => true se o projétil deve explodir agora
```
- `rocket` tem `x, y, z`, a direção unitária `dx, dy, dz`, `shooterId` e `proximityRadius` (0 em arma sem o campo). A função pode guardar no projétil os jogadores de que ele já se aproximou.
- `players` é um `Map` de jogadores. A distância vai do projétil até o centro do jogador, em `(x, y + 0,9, z)`.
- `spawnRocket` copia `proximityRadius` da configuração da arma.

## Comportamentos
1. O projétil "se aproxima" de um jogador quando o produto escalar entre a direção dele e o vetor até o centro do jogador é maior que 0.
2. Se o projétil se aproxima de um jogador, a `proximityRadius` ou menos do centro dele, a função lembra esse jogador e devolve `false`.
3. Se o projétil não se aproxima mais de um jogador lembrado, e ainda está a `proximityRadius` ou menos dele, com linha de visão livre, a função devolve `true`.
4. Um jogador que o projétil nunca se aproximou não causa explosão. Exemplo: um rival atrás de quem atirou.
5. Um lembrado que sai do raio é esquecido. Para voltar a valer, o projétil precisa se aproximar dele outra vez.
6. Não contam: quem atirou, jogador morto e jogador com `spawnProtectionTimer` maior que 0. Boneco de treino conta.
7. `stepRockets` chama `onDetonate(projétil, { x, y, z } do projétil, null)` quando a função devolve `true`. A checagem vem depois do contato direto com jogador: no mesmo passo, o contato vale e passa o id dele.
8. Um projétil explode uma vez só por passo, mesmo com dois rivais perto.
9. Dano no host, sem perda por distância de viagem: o Morteiro Pesado dá 109 a 3 m (145 × 0,75) e 133 a 1 m. A passagem mais próxima dá mais dano que a mais distante.
10. O quique continua igual. O Morteiro Pesado ainda quica no chão sem limite, e a Pistola Morteiro ainda dá dano menor no quique do meio.

## Nunca
- Nunca um projétil sem `proximityRadius` explode por aproximação.
- Nunca a explosão por aproximação passa por parede: sem linha de visão, não há detonação.
- Nunca o morteiro explode por aproximação de quem atirou.
- Nunca muda Bazuca, granadas ou outra arma.

## Corridas em par
| Par | Resultado |
|---|---|
| O morteiro toca o rival e passa perto de outro no mesmo passo | Vale o contato: uma explosão, com o id do tocado |
| O morteiro bate na parede no mesmo passo | Vale a parede: uma explosão, com id `null` |
| O rival lembrado morre antes da passagem | Não há explosão por ele |

## Não mexer
Os testes que já existem, a conta de dano de `_hostDetonateRocket`, a física e a rede. Testes novos ficam em `tests/proximity_fuse.test.js`.

## Cuidados
- `stepRockets` roda em cada quadro. Não crie objeto por quadro em projétil sem `proximityRadius`.
- `src/world.js` já passa do limite de 200 linhas. Só acrescente a ligação.
