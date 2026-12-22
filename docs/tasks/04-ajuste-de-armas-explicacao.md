# Explicação da task 04: ajuste de armas

A task deixa mais fortes a RPG, as duas dozes, a bolinha de gude e os dois morteiros.

## Problema, antes e depois
| Arma | Antes | Agora |
|---|---|---|
| RPG-7 | foguete a 28 m/s | foguete a 42 m/s |
| Escopeta | 8 × 18 de dano | 8 × 22 de dano |
| Shorty | 8 × 20 de dano | 8 × 24 de dano |
| Estilingue de Gude | 46 de dano base | 60 de dano base |
| Morteiro Pesado | explode ao bater | explode também ao passar a até 4,5 m do rival |
| Pistola Morteiro | explode ao bater | explode também ao passar a até 2,2 m do rival |

O dano da bolinha ainda muda com a distância e com os quiques, como antes.

## Como funciona
`src/proximity_fuse.js` decide quando o morteiro explode:
```js
// Longe demais: esquece o rival.
if (Math.hypot(toX, toY, toZ) > rocket.proximityRadius) {
  rocket.approachedPlayerIds.delete(player.id);
// Ainda chega mais perto: lembra o rival e continua o voo.
} else if (rocket.dx * toX + rocket.dy * toY + rocket.dz * toZ > 0) {
  rocket.approachedPlayerIds.add(player.id);
// Começou a se afastar de um rival lembrado, sem parede no meio: explode.
} else if (rocket.approachedPlayerIds.has(player.id) && hasLineOfSight(...)) {
  return true;
}
```
`stepRockets`, em `src/world.js`, faz a chamada depois do contato direto:
```js
// null: ninguém foi tocado, então o dano sai pela distância até a explosão.
toDetonate.push({ rocket: r, point: { x: r.x, y: r.y, z: r.z }, directHitPlayerId: null });
continue; // não deixa o mesmo projétil explodir outra vez neste passo
```
A conta de dano não mudou. O Morteiro Pesado dá 133 a 1 m e 109 a 3 m.

## Escolhas de arquitetura
- **O morteiro explode no ponto mais próximo.** Alternativa descartada: explodir na borda do raio. O dano seria sempre o da borda, e chegar perto não daria mais dano.
- **A regra fica em um arquivo próprio, sem Three.js.** `src/world.js` só chama a regra.
- **"Velocidade do tiro" é a velocidade do foguete.** A cadência da RPG não mudou.

## Sobra algo solto?
Não. A lista de rivais lembrados some junto com o projétil.

## Abre brecha?
Não. Só o host decide o dano. A regra ignora quem atirou, jogador morto e jogador com proteção de nascimento.

## O que a revisão achou
A revisão aprovou, com duas sugestões aceitas como estão:
1. O convidado calcula a própria explosão antes da confirmação do host, como já fazia no contato. Com um raio maior, ele pode ver mais vezes uma explosão fora do lugar. O dano não muda.
2. Um rival lembrado que morre e renasce dentro do raio do mesmo projétil continua lembrado. O caso é muito raro.

A mutação achou um caso sem teste: a explosão dupla quando a vida do projétil acaba no mesmo passo. O teste foi acrescentado.

## Provado e não provado
- **Provado:** os testes da task, a suíte inteira, o build e o teste de mutação das regras.
- **Não provado:** o equilíbrio das armas e a sensação dos valores em uma partida real.
