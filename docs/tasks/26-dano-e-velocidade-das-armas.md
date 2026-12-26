# Task 26: dano maior, míssil mais lento e projétil de efeito mais rápido

## Objetivo e porquê
Pedido do usuário, 2026-12-25: "reduza a area de explosão e a proporção de dano do morteiro, o morteiro pequeno tá otimo, pode manter"; "aumente o dano da AK e de todas as armas em 13%, a m4a1 silenciada tem que dar mais dano que a normal, aumente o dano da doze em 20% mas reduza a sua area de acerto em 30%, de ambas as dozes, aumente do dano da pistola de rajada, aumente o salto e a velocidade do guarda chuva, reduza um pouco a velocidade dos misseis, em 10%"; "aumente a velocidade dos projeteis secundarios, arma de teleporte, gravidade, fogo, todas essas".

## Decisões da task
- Raio (`arc_carbine`): o usuário escolheu "Atirar mais rápido": 70% menos tempo entre tiros que na versão antiga (110 tiros/min), com o dano em 34. A arma passa a ser automática, porque ninguém clica 6 vezes por segundo.
- Morteiro Pesado: o usuário escolheu raio 7 m e dano 125. Estes valores já são finais: os 13% não entram.
- A Pistola Morteiro não muda em nada ("pode manter").
- Os 13% valem para armas de fogo e armas brancas, com as habilidades delas. Granadas de mão não são armas e não mudam. O arredondamento é para o inteiro mais próximo.
- As duas dozes recebem 20% no lugar dos 13%. A "área de acerto" é a abertura do cone (`spread` e `adsSpread`).
- A M4A1 Silenciada passa a 26. Depois, o usuário pediu: "adicione uma m4 sem silenciador que dá mais dano e é muito precisa, a ak deve dar muito dano mas espalhar um pouco mais que as outras metralhadoras". Este pedido vale no lugar de "a m4a1 silenciada tem que dar mais dano que a normal". A M4 nova está na task 28.
- A AK-47 passa a 34 (3 tiros no corpo de perto) no lugar dos 13%. Ela abre mais que todas as armas automáticas de bala, menos a Minigun, que é arma pesada. As escopetas não entram na comparação.
- A Pistola Rajada sobe 30%, de 20 para 26.
- Os mísseis são Bazuca, RPG-7 e Morteiro Pesado. No Morteiro Pesado, a gravidade, o quique e a duração mudam junto, para o arco e o alcance ficarem iguais.
- "Projéteis secundários" são os projéteis de efeito: vento, gravidade, cola, teleporte, café, ímã, controle, turbo e sinalizador. A velocidade sobe 50%, e a duração cai na mesma proporção, para o alcance em linha reta não mudar. A gravidade não muda. O Estilingue e as Facas Arremessáveis não mudam. O Lança-Chamas já acerta na hora.

## Valores próprios (`src/config.js` e `src/odd_weapons.js`)
| Arma | Campo | Antes | Agora |
|---|---|---|---|
| `arc_carbine` | `rpm` | 190 | 367 |
| `arc_carbine` | `automatic` | false | true |
| `heavy_mortar` | `splashRadius` | 9 | 7 |
| `heavy_mortar` | `damage` | 145 | 125 |
| `heavy_mortar` | `projectileSpeed` / `projectileGravity` | 48 / 50 | 43.2 / 40.5 |
| `heavy_mortar` | `minFloorBounceVy` / `projectileLifetime` | 14.4 / 6 | 12.96 / 6.67 |
| `bazooka`, `rpg` | `projectileSpeed` | 84 | 75.6 |
| `shotgun` | `damage` | 22 | 26 |
| `shotgun` | `spread` / `adsSpread` | 0.113 / 0.078 | 0.079 / 0.055 |
| `shorty` | `damage` | 24 | 29 |
| `shorty` | `spread` / `adsSpread` | 0.135 / 0.095 | 0.0945 / 0.0665 |
| `m4a1` | `damage` | 20 | 26 |
| `ak47` | `damage` | 22 | 34 |
| `ak47` | `spread` / `adsSpread` | 0.014 / 0.0035 | 0.028 / 0.011 |
| `burst_pistol` | `damage` | 20 | 26 |
| `spring_umbrella` | `skill.liftSpeed` | 10.5 | 14 |
| `spring_umbrella` | `moveSpeedMult` | 1.06 | 1.25 |
| `wind_launcher` | `projectileSpeed` / `projectileLifetime` | 28 / 3,5 (padrão) | 42 / 2.33 |
| `gravity_launcher` | `projectileSpeed` / `projectileLifetime` | 30 / 1.8 | 45 / 1.2 |
| `glue_launcher` | `projectileSpeed` / `projectileLifetime` | 32 / 1.7 | 48 / 1.13 |
| `blink_launcher` | `projectileSpeed` / `projectileLifetime` | 30 / 2 | 45 / 1.33 |
| `espresso_pistol` | `projectileSpeed` / `projectileLifetime` | 28 / 0.9 | 42 / 0.6 |
| `magnet_pistol` | `projectileSpeed` / `projectileLifetime` | 25 / 1 | 37.5 / 0.67 |
| `remote_pistol` | `projectileSpeed` / `projectileLifetime` | 25 / 1.65 | 37.5 / 1.1 |
| `overdrive_pistol` | `projectileSpeed` / `projectileLifetime` | 29 / 1.3 | 43.5 / 0.87 |
| `flare_pistol` | `projectileSpeed` / `projectileLifetime` | 36 / 1.8 | 54 / 1.2 |

## Valores dos 13%
| Arma | Campo | Antes | Agora |
|---|---|---|---|
| `smg` | `damage` | 10 | 11 |
| `sniper` | `damage` | 36 | 41 |
| `sniper` | `armDamage` | 15 | 17 |
| `sniper` | `headshotDamage` | 105 | 119 |
| `sniper` | `headshotFarDamage` | 60 | 68 |
| `sniper` | `penetrationHeadDamage` | 30 | 34 |
| `sniper` | `penetrationBodyDamage` | 8 | 9 |
| `sniper` | `penetrationArmDamage` | 5 | 6 |
| `bazooka` | `damage` | 120 | 136 |
| `rpg` | `damage` | 130 | 147 |
| `mark_pistol` | `damage` | 25 | 28 |
| `mark_pistol` | `mark.bonusDamage` | 15 | 17 |
| `minigun` | `damage` | 9 | 10 |
| `revolver` | `damage` | 52 | 59 |
| `deagle` | `damage` | 48 | 54 |
| `pistol9mm` | `damage` | 25 | 28 |
| `uzi` | `damage` | 12 | 14 |
| `chainsaw` | `damage` | 20 | 23 |
| `chainsaw` | `skill.damage` | 65 | 73 |
| `knife` | `damage` | 30 | 34 |
| `knife` | `backstabDamage` | 100 | 113 |
| `knife` | `skill.damage` | 45 | 51 |
| `knife` | `skill.backstabDamage` | 100 | 113 |
| `katana` | `damage` | 42 | 47 |
| `katana` | `skill.damage` | 68 | 77 |
| `axe` | `damage` | 55 | 62 |
| `axe` | `skill.damage` | 82 | 93 |
| `axe` | `skill.executeDamage` | 115 | 130 |
| `sledgehammer` | `damage` | 62 | 70 |
| `sledgehammer` | `skill.damage` | 72 | 81 |
| `golden_sword` | `damage` | 40 | 45 |
| `golden_sword` | `skill.damage` | 70 | 79 |
| `golden_sword` | `skill.edgeDamage` | 35 | 40 |
| `scythe` | `damage` | 45 | 51 |
| `scythe` | `skill.damage` | 60 | 68 |
| `spear` | `damage` | 48 | 54 |
| `spear` | `skill.damage` | 80 | 90 |
| `spear` | `skill.headshotDamage` | 110 | 124 |
| `machete` | `damage` | 58 | 66 |
| `machete` | `skill.damage` | 76 | 86 |
| `baseball_bat` | `damage` | 54 | 61 |
| `baseball_bat` | `skill.damage` | 70 | 79 |
| `crowbar` | `damage` | 50 | 57 |
| `crowbar` | `skill.damage` | 72 | 81 |
| `crowbar` | `skill.executeDamage` | 110 | 124 |
| `brass_knuckles` | `damage` | 40 | 45 |
| `brass_knuckles` | `skill.damage` | 66 | 75 |
| `spring_staff` | `damage` | 32 | 36 |
| `spring_staff` | `skill.damage` | 22 | 25 |
| `flamethrower` | `damage` | 11 | 12 |
| `grenade_launcher` | `directImpactDamage` | 35 | 40 |
| `grenade_launcher` | `damage` | 100 | 113 |
| `recursion_launcher` | `directImpactDamage` | 30 | 34 |
| `recursion_launcher` | `damage` | 120 | 136 |
| `crossbow` | `damage` | 65 | 73 |
| `crossbow` | `headshotDamage` | 130 | 147 |
| `railgun` | `damage` | 50 | 57 |
| `railgun` | `headshotDamage` | 100 | 113 |
| `throwing_knives` | `damage` | 34 | 38 |
| `slingshot` | `damage` | 60 | 68 |
| `prism_pistol` | `damage` | 32 | 36 |
| `flare_pistol` | `damage` | 46 | 52 |
| `plasma_pistol` | `damage` | 36 | 41 |
| `plasma_pistol` | `penetrationBodyDamage` | 20 | 23 |
| `plasma_pistol` | `penetrationHeadDamage` | 32 | 36 |
| `plasma_pistol` | `chain.damage` | [18] | [20] |
| `flash_pistol` | `damage` | 14 | 16 |
| `levitate_pistol` | `damage` | 12 | 14 |
| `stop_sign` | `damage` | 34 | 38 |
| `spring_umbrella` | `damage` | 25 | 28 |
| `cast_iron_pan` | `damage` | 44 | 50 |
| `plunger` | `damage` | 27 | 31 |
| `pizza_cutter` | `damage` | 22 | 25 |
| `pizza_cutter` | `skill.damage` | 18 | 20 |
| `pizza_cutter` | `skill.bleedDamage` (novo; era o 6 fixo em `src/game.js`) | 6 | 7 |
| `broken_keytar` | `damage` | 37 | 42 |
| `GRENADES.mgl` | `damage` | 100 | 113 |
| `GRENADES.mgl` | `maxSplashDamage` | 82 | 93 |

## Comportamentos
1. Cada campo das duas tabelas tem o valor "Agora".
2. Todo `summary` que cita um número mudado mostra o número novo. O texto é o de hoje, com o número trocado. O `summary` do Revólver diz 59 no corpo e 103 na cabeça; o da Desert Eagle diz 54 e 95. Os comentários que citam números antigos também mudam.
3. A Carabina atira sem parar com o gatilho preso, a 367 tiros por minuto. O host aceita essa cadência dos convidados.
4. O Morteiro Pesado, sem perda por distância de viagem, dá 85 de dano a 3 m e 112 a 1 m. A 7,1 m ele não dá dano. `proximityRadius` continua 4,5.
5. O Morteiro Pesado cai no mesmo ponto de hoje, com diferença de até 5%, e quica na mesma altura, com diferença de até 10%.
6. A AK-47 dá mais dano por tiro que `smg`, `uzi`, `m4a1` e `minigun`, no corpo e na cabeça. Ela abre mais que `smg`, `uzi` e `m4a1`, com e sem mira.
7. A habilidade do Guarda-Chuva leva a pessoa mais alto que hoje: subida inicial de 14 m/s.
8. Um projétil de efeito continua acertando jogador e parede, sem atravessar.

## Nunca
- Nunca muda um campo da Pistola Morteiro.
- Nunca muda granada de mão. `GRENADES.mgl` é a munição do Lança-Granadas e muda; `GRENADES.recursion` não muda.
- Nunca muda uma arma com dano 0 para um dano maior que 0.
- Nunca mudam multiplicadores (`headshotMultiplier`, `guardDamageMult`, `bounceDamageBonus`, `middleBounceDamageMult`), pente, recarga, alcance ou cadência fora da tabela.

## Onde
`src/config.js`, `src/odd_weapons.js` e as linhas do `README.md` que citam um valor mudado. Testes em `tests/weapon_balance.test.js`.

## Testes antigos
Testes antigos fixam valores que esta task muda (`arena`, `golden_sword`, `missile_speed`, `proximity_fuse`, `match_objectives`, `weapon_balance`). O subagente de testes troca o valor pelo novo, sem perder o que o teste prova.
