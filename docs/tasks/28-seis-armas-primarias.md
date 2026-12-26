# Task 28: seis armas primárias novas

## Objetivo e porquê
Pedido do usuário, 2026-12-25: "vamos adicionar mais armas base"; "vamos add mais armas primarias, uma espingarda que dá 2 tiros direto em 1s". O usuário escolheu também P90, DMR, LMG e escopeta automática. Depois pediu: "adicione uma m4 sem silenciador que dá mais dano e é muito precisa".

## Decisões da task
- Os 13% da task 26 já estão nos valores: P90 11 → 12, DMR 42 → 47, LMG 17 → 19, escopeta automática 11 → 12.
- "2 tiros direto em 1s": um clique dispara os dois canos em sequência, com 0,2 s entre eles, e o próximo clique vale 1 s depois do primeiro. Usa a rajada que já existe (`burstCount`).
- A M4 dá mais dano por tiro que a M4A1 Silenciada (29 contra 26) e menos que a AK-47 (34). Ela é a arma automática mais precisa do jogo. O nome é `M4 Carabina`, e o tiro faz barulho.
- O Gun Game continua com as mesmas 15 armas.

## Valores
| Campo | `p90` | `dmr` | `lmg` | `auto_shotgun` | `double_barrel` | `m4` |
|---|---|---|---|---|---|---|
| `slot` | 54 | 55 | 56 | 57 | 58 | 59 |
| `name` | P90 | Fuzil de Precisão DMR | Metralhadora LMG | Escopeta Automática | Espingarda de Dois Canos | M4 Carabina |
| `shortName` | P90 | DMR | LMG | DOZE AUTO | DOIS CANOS | M4 |
| `rpm` | 750 | 150 | 520 | 170 | 60 | 460 |
| `damage` | 12 | 47 | 19 | 12 | 14 | 29 |
| `pellets` | 1 | 1 | 1 | 8 | 8 | 1 |
| `headshotMultiplier` | 1.5 | 1.8 | 1.5 | 1.25 | 1.25 | 1.6 |
| `magSize` | 50 | 10 | 100 | 10 | 6 | 30 |
| `reloadTime` | 2.1 | 2.2 | 4 | 2.6 | 2.3 | 1.9 |
| `maxRange` | 80 | 140 | 120 | 34 | 38 | 125 |
| `automatic` | true | false | true | true | false | true |
| `spread` / `adsSpread` | 0.018 / 0.008 | 0.02 / 0.001 | 0.026 / 0.01 | 0.095 / 0.07 | 0.085 / 0.06 | 0.005 / 0.001 |
| `adsFov` | 60 | 40 | 56 | 60 | 60 | 52 |
| `moveSpeedMult` | 1.03 | 0.93 | 0.82 | 0.9 | 0.95 | 0.95 |
| `burstCount` / `burstDelay` | não tem | não tem | não tem | não tem | 2 / 0.2 | não tem |
| `soundProfile` | smg | rifle | ak47 | shotgun | shotgun | rifle |
| recarga em `RELOAD_PROFILES` | magazine | rifle_magazine | belt | magazine | shell | magazine |

`summary`: `750 RPM · 12 dano · 50` / `Semiautomática · 47 corpo · 85 HS · 10` / `520 RPM · 19 dano · 100 · Pesada` / `Automática · 8x12 dano · 10` / `2 tiros seguidos por clique · 8x14 cada · 6` / `460 RPM · 29 dano · Muito precisa · 30`. Recuo, câmera e traço ficam a critério de quem implementa, na faixa das armas parecidas.

## Onde cada peça vai
- `src/base_weapons.js` (novo): os valores, na lista `BASE_WEAPONS`, como `ODD_WEAPONS` em `src/odd_weapons.js`. `src/config.js` só junta a lista em `WEAPONS`, em `WEAPON_LIST` (depois das primárias atuais) e em `WEAPON_CATEGORIES.primary`.
- `src/base_weapon_art.js` (novo): uma silhueta 64×36 por arma, no formato de `src/odd_weapon_art.js`. `src/textures.js` só liga.
- `src/reload_visual.js`: o perfil de recarga.
- `README.md`: uma frase com as seis armas.

## Comportamentos
1. As seis armas têm os valores da tabela e aparecem no arsenal, na categoria primária, com ícone próprio.
2. Cada arma tem silhueta própria: nenhuma cai no desenho padrão, e nenhuma é igual a outra.
3. Host e convidado podem equipar, atirar e causar dano com cada uma. O host confere cadência e pente.
4. Um clique com a `double_barrel` gasta 2 munições e dá 2 tiros. Com 6 no pente, saem 3 cliques. O host aceita os dois tiros do convidado.
5. A `m4`, a `p90`, a `lmg` e a `auto_shotgun` atiram com o gatilho preso. A `dmr` e a `double_barrel` pedem um clique por disparo.
6. Todas têm recarga visível.
7. A `m4` dá mais dano que a `m4a1` e abre menos que toda outra arma automática de bala, com e sem mira. A silhueta dela não tem silenciador.
8. A `ak47` abre mais que `p90`, `lmg` e `m4`, com e sem mira.

## Nunca
- Nunca a ordem ou a lista do Gun Game muda.
- Nunca muda uma arma que já existe.
- Nunca um `id` novo repete um `id` atual.

## Testes
`tests/base_weapons.test.js` (novo).
