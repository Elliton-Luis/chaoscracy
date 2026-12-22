# Task 08: efeitos de armas que não chegavam pela rede

## Objetivo e porquê
O usuário relatou: "as armas de invisibilidade e de cegueira não estão funcionando". Em `_onEventMessage`, de `src/game.js`, há dois blocos `case MSG.WEAPON_EFFECT`. O `switch` só executa o primeiro, e o segundo nunca roda.

## Reaproveitar
`_applyWeaponEffect` (tipos `arc`, `mark` e `spring`), `_applyOddWeaponEffect` (todos os outros tipos) e `_emitOddWeaponEffect`.

## Onde cada peça vai
Só `src/game.js`. Fica um único `case MSG.WEAPON_EFFECT`. O corpo dele fica em um método próprio, `_handleWeaponEffect(peerId, msg)`.

## Comportamentos
1. No convidado, `arc`, `mark` e `spring` vão para `_applyWeaponEffect`. Os outros tipos vão para `_applyOddWeaponEffect`. Cada mensagem é aplicada uma vez.
2. No host, só o tipo `cloak` vale. Ele exige que quem enviou esteja vivo, com a Camuflagem Óptica na mão e fora da recarga de 30 s. O host usa o id de quem enviou, e nunca o `targetId` da mensagem, e a duração da configuração.
3. O convidado atingido pela Pistola Clarão fica cego: `_flashBlind` vale 1 e `ui.setFlashBlind(1)` é chamado. Os outros jogadores não ficam cegos.
4. O convidado que usa a Camuflagem fica invisível para o host e para os outros convidados por 10 s. O host que a usa fica invisível para os convidados. A invisibilidade acaba na troca de arma.
5. Os efeitos `levitate`, `overdrive`, `float`, `mustard`, `parry`, `rhythm`, `reveal`, `sonic` (campo `removed`), `slice`, `peel`, `slip` e `startle` também chegam ao convidado.

## Nunca
- Nunca um convidado aplica efeito em outro jogador pela rede: o host ignora qualquer tipo diferente de `cloak`.
- Nunca um tipo de mensagem tem dois `case` no `switch` de `_onEventMessage`.

## Corridas em par
| Par | Resultado |
|---|---|
| O convidado ativa a Camuflagem e recebe a confirmação do host | Continua invisível, e a recarga não recomeça |
| O efeito chega depois da morte do alvo | Nada acontece |

## Não mexer
A duração, o dano e a recarga das armas. Os testes ficam em `tests/weapon_effects_network.test.js`.
