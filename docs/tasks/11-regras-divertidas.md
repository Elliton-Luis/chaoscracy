# Task 11: regras mais divertidas

## Objetivo e porquê
Pedido do usuário: "verifique as regras, veja as ruins e sem graças e tire, crie novas se necessário, seja criativo e crie regras divertidas".

Critério: uma regra boa muda o que todos fazem, todos a percebem sem ler o texto, e ela cria uma história na sala. Uma regra ruim só tira algo do jogador, só mexe em um número ou repete outra.

## Regras que saem (13)
| Id | Nome | Motivo |
|---|---|---|
| `no_regen` | Plano de Saúde Cancelado | Quase não se nota. O Modo Vampiro já faz isso e dá algo em troca |
| `slow_reload` | Recarga em Câmera Lenta | Só faz esperar |
| `confiscated` | Confisco no Vestiário | Só tira as utilitárias |
| `broken_sights` | Quebraram a Luneta | Só tira a mira |
| `loose_barrel` | Cano de Gelatina | O jogador erra sem culpa |
| `pan_helmet` | Capacete de Panela | Ninguém nota |
| `fragile_crouch` | Joelho de Vidro | Basta não agachar |
| `anchor_crouch` | Freio de Mão | Ninguém nota |
| `no_air_steering` | Tijolo Voador | Só tira controle |
| `top_floor_vip` | VIP do Andar de Cima | Número escondido. O Chão é Lava já manda subir |
| `trampoline` | Pernas de Mola | Versão fraca de Lua, Pipoca e Chute no Ar |
| `pistols_only` | Só na Pistola | Versão sem graça de Só na Faca |
| `inverted_mouse` | Seu Mouse Te Odeia | Dá enjoo e impede de mirar. O teclado do avesso já faz a piada |

Saem do código: `reloadMult`, `wildSpread`, `setChaosHandling`, `noAds`, `confiscate`, `panHelmet`, `crouchVulnerability`, `highGroundDamage`, `anchorCrouch`, `noAirSteering` e `invertLook`. Ficam `disableRegen` (Vampiro), `jump` (Pipoca) e `forcedWeapon`. Não altere `src/ui.js`: o segundo parâmetro de `setChaosWeaponRestriction` fica sem uso até a task do menu acabar.

## Regras novas (9)
| Id | Ícone, nome | Texto |
|---|---|---|
| `red_light` | 🚦 Batatinha Frita 1, 2, 3 | Luz vermelha? Parado! Quem se mexe perde vida. |
| `musical_chairs` | 🪑 Dança das Cadeiras | A cada 20s, todo mundo troca de lugar com alguém. |
| `meteor_rain` | ☄️ Previsão: Meteoro | Caem meteoros do céu. Saia do círculo ou fique embaixo de um teto! |
| `pinball` | 🎱 Sinuca de Bala | Toda bala quica até 3 vezes nas paredes. Mire no canto! |
| `no_brakes` | 🚌 Ônibus Sem Freio | Parou por 2s? Perde vida até voltar a correr. |
| `dead_curse` | 🪦 Praga do Defunto | Quem mata leva uma praga sorteada do morto. |
| `hot_potato` | 🥔 Batata Quente | Alguém está com a bomba! Encoste em outro para passar antes que ela exploda. |
| `love_magnet` | 💘 Amor à Primeira Vista | Você é puxado para o jogador mais próximo que consegue ver. |
| `flappy_chicken` | 🐔 Galinha Voadora | Aperte pulo no ar para bater asas, quantas vezes quiser. |

Ficam 43 regras com efeito.

## Onde cada peça vai
- `src/party_rules.js` (novo): a regra pura dos eventos de grupo (sinal, cadeiras, meteoro, parado, batata), com o tempo e o sorteio recebidos de fora. Sem rede, sem Three.js.
- `src/party_controller.js` (novo): liga a regra ao `Game` e à rede, no modelo de `src/team_controller.js`. Só o host decide.
- `src/party_view.js` (novo): o aviso na tela, o anel do meteoro e o marcador da batata. Ele cria os próprios elementos; não altere `index.html`, porque outra task o edita agora.
- `src/extra_chaos.js`: os textos e os efeitos das novas, e a remoção das antigas (as da base ficam em `src/rule_vote.js`).
- `src/physics.js` (asas), `src/weapon.js` e `src/game.js` (quique), `style.css` (só regras novas, no fim do arquivo), `README.md`.

## Comportamentos
### Gerais
1. Os eventos usam o relógio do jogo (`_gameTimeMs`): param na votação de regra e no fim da partida. O evento só começa ou some quando o efeito entra ou sai: reaplicar as mesmas regras não muda nada. Tudo some quando a regra sai, na troca de mapa, em "Jogar Novamente" e ao sair.
2. O host manda `PARTY_STATE` a cada mudança e a cada 1 s, com os tempos em milissegundos restantes. Quem entra no meio se acerta em até 1 s. O host ignora essa mensagem de um convidado, e ela vale durante a votação.
3. O host chama `_hostProcessHit(id, id, dano, false, true, null, <nome do evento>)`. Antes, ele testa `spawnProtectionTimer <= 0`: o evento não fere nem quebra o escudo de quem tem proteção. Vidro dobra o dano. Segunda Chance e Presente de Despedida valem. Vampiro, Boleto, Prêmio de Caçada, Roleta e Praga não disparam. Nenhum evento dá ponto em nenhum modo. Os nomes são `Batatinha Frita`, `Meteoro`, `Ônibus Sem Freio` e `Batata Quente`.
4. As regras funcionam acumuladas e no Mapa de Teste, com os bots como jogadores.

### Batatinha Frita
5. Verde por 6 a 10 s (sorteado), amarelo por 1 s, vermelho por 2,5 s. A tela mostra `🟢 Corre!`, `🟡 1, 2, 3...` e `🔴 PARADO!`.
6. Nos primeiros 0,6 s do vermelho nada acontece. O ponto de partida é o lugar do jogador no fim dessa tolerância. Quem se afasta mais de 0,5 m dele, na horizontal, perde 15 de vida. O ponto passa a ser o lugar novo, e outra perda só vem 0,5 s depois. Cair, girar e atirar não contam. No vermelho, o gelo e o escorregão (`slip`) freiam como o chão normal, e Amor e Furacão não empurram. Depois de um tiro com recuo, dano ou empurrão recebido, nascimento ou teletransporte (Dança, Troca-Troca, arma de troca, blink), o jogador tem mais 0,6 s de tolerância e um ponto de partida novo.

### Dança das Cadeiras
7. A cada 20 s. Nos últimos 3 s a tela conta `🪑 Troca em 3`. Cada jogador vivo vai para o lugar de outro vivo, e ninguém fica no próprio lugar. Com menos de 2 vivos, nada acontece.
8. A troca usa o caminho do teletransporte que já existe (`warpId`), para um pacote de posição antigo não trazer o jogador de volta. A troca vai em uma mensagem própria, `PARTY_WARP`, enviada uma vez, com `id` único e a lista `{ playerId, from, landing }`. O host lê todas as posições antes de mover alguém. Quem está com `y < 0` não participa. Se o portador da bandeira troca de lugar, a bandeira volta à base.

### Meteoro
9. A cada 2,5 s, o host sorteia um vivo e um ponto a até 5 m dele. Um anel no chão avisa por 1,5 s, e o meteoro cai. O ponto fica na superfície mais alta: um telhado protege quem está embaixo.
10. Raio de 4 m, com 70 de dano no centro e 20 na borda, em linha reta até o centro do corpo (`y + 0,9`). O dano exige linha de visão entre 0,3 m acima do impacto e esse centro. A rampa protege como uma laje (mudou na task 44). O ponto fica dentro da arena e fora dos buracos do piso.

### Sinuca
11. Bala instantânea quica até 3 vezes. Arma com mais de um projétil por tiro quica 1 vez, para o custo não explodir. A arma que já quica mais mantém o número dela. Uma função única dá o limite da arma com a regra; o tiro, o traçado e o host a usam. O host corta `bouncePoints` nesse limite antes de desenhar e reenviar, e não anula o dano. O alcance total da arma não cresce. Balas Explosivas explodem só no ponto final. Lança-chamas, corpo a corpo e projéteis não mudam. A bala não fere quem atirou.

### Ônibus
12. Vale a soma do caminho horizontal nos últimos 2 s. Com menos de 1,5 m, o vivo perde 8 de vida a cada 0,5 s, até a soma voltar a 1,5 m. A janela recomeça vazia, com 2 s de folga, ao nascer, depois de um teletransporte e quando a luz da Batatinha volta ao verde. No amarelo e no vermelho, o Ônibus para. Alvo fixo, sem `practiceBot`, não sofre o Ônibus.

### Praga
13. Quem elimina um rival recebe um efeito que já existe, sorteado entre `float`, `mustard`, `slip` e `startle`, com a duração de hoje. A tela dele mostra `🪦 Praga de <nome>!`. O host envia o efeito por `_emitOddWeaponEffect`, com o campo novo `curseFrom` (id do morto). Só a tela do alvo mostra o aviso, por 2 s. Quem já morreu não recebe praga. Aliado, a própria morte e monstro não geram praga.

### Batata
14. Com 2 vivos ou mais, o host dá a batata a um vivo sorteado. Ela dura 15 s. O portador corre 20% mais. Todos veem a batata sobre ele, com o tempo, inclusive através das paredes. O portador lê `🥔 PASSE A BATATA! 12`.
15. O portador passa a batata ao vivo que chega a 1,8 m ou menos, aliado ou rival. O tempo não recomeça. Quem passou não pode recebê-la de volta por 1,5 s.
16. No zero, o host tira a batata do portador e chama `_hostKillPlayer(portador, portador, { weaponName: 'Batata Quente' })`. A morte ignora a Segunda Chance e não solta o Presente de Despedida. Quem está a até 4 m, em linha reta e com linha de visão, perde 60 pelo caminho do comportamento 3. Uma batata nova sai 3 s depois, para um candidato que não seja o último portador, se houver.
17. Candidato é um vivo, sem proteção, diferente do morto. Se o portador morre antes do zero ou sai da sala, a batata vai para quem o matou, se ele é candidato. Senão, vai para um candidato sorteado. O tempo continua, com 5 s no mínimo. Sem candidato, ela some, e uma nova sai 3 s depois de haver 2 candidatos. Se o portador fica sozinho, a batata some sem explodir. Se há mais de um a até 1,8 m, vale o mais próximo.

### Amor
18. O puxão soma 3 m/s à velocidade-alvo da física, na horizontal, na direção do vivo mais próximo a até 14 m, com linha de visão. O valor é o mesmo no chão, no ar e no gelo. A 1,5 m ou menos, ele para. Quem tem proteção de nascimento não é puxado e não atrai. Quem usa a Camuflagem Óptica não atrai; o Pisca-Pisca não conta. O aliado também atrai. Cada um calcula o próprio puxão; o host calcula o dos bots.

### Galinha
19. Cada novo aperto de pulo no ar põe `vy` em 70% do pulo, se `vy` é menor. Segurar o botão não repete. Fora dos limites da arena ou acima de `y = 24`, as asas não batem. Com Chute no Ar, valem só as asas. A mostarda bloqueia as asas.

### Regras refeitas a pedido do usuário
O usuário relatou: "tem algumas tipo o tudo escuro e todo mundo invisivel que todo mundo reclama, ao invés de invisivel coloque que a gnte fica piscando ou então algo que mostra o player e no blackout uma luz ou algo assim". Os ids `invisible` e `blackout` continuam.

20. **`invisible` vira 👻 Pisca-Pisca:** "Todo mundo pisca: aparece, some, aparece. Atirar ou levar dano te mostra na hora." Cada jogador alterna 1 s visível e 1 s invisível, com fase própria pelo id, para nem todos sumirem juntos. Quem atira, golpeia ou sofre dano aparece por 1,5 s. Enquanto some, deixa pegadas de poeira a cada 0,4 s se corre. A placa de nome, a sombra e o marcador de rival seguem o corpo, pelo mesmo `chaosInvisible` de hoje, que cada máquina recalcula por quadro com o próprio `_gameTimeMs`. A fase pode diferir entre telas. Morto nunca pisca, e o corpo caído sempre aparece, também o local. Os marcadores do líder, da batata e do Seu Tiro Te Dedura continuam visíveis. O aliado continua com o losango. O tiro acerta também quem está invisível, como hoje.
21. **`blackout` vira 🔦 Apagão de Lanterna:** "Acabou a luz! Cada um tem uma lanterna. Agachar apaga a sua." O mapa fica em noite azulada: as formas próximas (até cerca de 12 m) se veem sem lanterna, e a névoa fecha perto de 45 m.
22. A lanterna do jogador local é um único foco de luz preso à câmera, com alcance de 40 m. A lanterna dos outros é um brilho ao lado do corpo, como na mão, e um facho curto que some quando aponta para a câmera. Os dois se veem de longe pela linha de visão e nunca através de paredes. Agachar apaga a lanterna, para quem usa e para quem olha. Invisível ou morto não tem brilho.
23. A lanterna local é um `SpotLight` sem sombra, que entra na cena com a regra e sai com ela. O jogo chama `renderer.compile` ao ligar a regra: uma travada única ao ligar é aceita, e nenhuma por quadro. O brilho dos outros usa `fog: false` e `depthTest: true`, e não cria uma luz por jogador. Com o Apagão, valem a névoa e as luzes dele, e a redução do chefe não se soma.

## Nunca
- Nunca um convidado decide um evento, uma troca ou um dano.
- Nunca uma regra removida aparece na votação, no catálogo, no `???`, no modo Caos ou no Mapa de Teste. Uma sala com versão antiga não pode derrubar o jogo: id desconhecido é ignorado.
- Nunca uma regra deixa a tela preta ou um jogador invisível por mais de 1 s seguido. A Camuflagem Óptica não muda.
- Nunca uma partida sem estas regras muda, na física, no tiro ou na rede.

## Modos de jogo
No Gun Game, saem as regras que já saem hoje. As 9 novas ficam em todos os modos.

## Interface fixa
```js
// Efeitos em getChaosEffects: redLight, musicalChairs, meteorRain, noBrakes, deadCurse, hotPotato,
// loveMagnet, flapWings (todos true) e ricochet: 3. `invisible` e `blackout` continuam.

// src/party_rules.js: puro. now em ms do jogo; random() em [0, 1).
new PartyRules({ random })
party.sync(effects, now)                 // liga e desliga eventos; repetir não reinicia
party.step(now, players)                 // => eventos, na ordem. players: [{ id, x, y, z, alive, protected, fixed }]
party.forgive(playerId, now)             // tolerância da Batatinha e janela nova do Ônibus
party.playerDied(id, killerId, now, players)  // => eventos (herança da batata)
party.playerLeft(id, now, players)            // => eventos
party.snapshot(now)  // => { light: { phase: 'green'|'yellow'|'red', remainingMs } | null, chairsInMs: number | null,
                     //      potato: { holderId, remainingMs } | null }
party.reset()
// Eventos: { type: 'damage', playerId, amount, cause } | { type: 'warp', moves: [{ playerId, toPlayerId }] }
//        | { type: 'meteor', id, x, z, delayMs } | { type: 'meteor_impact', id, x, z }
//        | { type: 'potato_explode', holderId } | { type: 'state' }

// src/party_controller.js: game.party, criado no primeiro uso, como game.teams
game.party.state                          // último snapshot; no convidado, o recebido
MSG.PARTY_STATE { state }   MSG.PARTY_WARP { id, moves: [{ playerId, from, landing }] }
MSG.PARTY_METEOR { id, x, y, z, delayMs }

// src/physics.js, stepPlayerPhysics(state, input, colliders, dt, cfg, ramps, surfaceOpts)
// cfg.flapWings: true liga as asas; a borda vem de surfaceOpts.arenaHalfSize
// input.pullX, input.pullZ: puxão do Amor em m/s, já em coordenadas do mapa (0 ou ausente = sem puxão)

// src/extra_chaos.js
isBlinkHidden(playerId, gameTimeMs, shownUntilMs)  // => true enquanto o jogador some
getRicochetLimit(weaponCfg, effects)               // => quiques permitidos
```

## Testes
`tests/party_rules.test.js` (regra pura e `Game` com rede falsa) e `tests/fun_rules.test.js` (asas e puxão em `stepPlayerPhysics`, quique em `performHitscan`, `isBlinkHidden`, `World.updateAtmosphere`, praga, remoção das 13). A lista `EXCLUDED` de `tests/match_objectives.test.js` muda. Os testes antigos das regras removidas saem, e a contagem muda.
