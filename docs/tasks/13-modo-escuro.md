# Task 13: modo escuro do menu e das janelas

Pedido do usuário (2026-12-23): "seria bom add um modo dark nos menus". Ele aprovou a proposta: urna preta, três opções em Configurações e "Automático" como padrão.

## Comportamentos
1. Configurações tem o campo "Tema do menu", na segunda coluna, acima das caixas de marcar, com três opções: "Automático" (`auto`), "Claro" (`light`) e "Escuro" (`dark`).
2. O padrão é `auto`. Um valor salvo ausente ou desconhecido vale como `auto`.
3. `light` e `dark` valem sempre. `auto` segue `prefers-color-scheme: dark` do sistema. Sem `matchMedia`, `auto` resulta em claro.
4. A troca vale na hora, sem recarregar. O jogo salva a escolha em `settings.menuTheme`, na chave atual (`arena97_settings_v1`).
5. Em `auto`, se o sistema mudar de tema com o jogo aberto, o menu muda também. Em `light` e `dark`, a mudança do sistema não faz nada.
6. O tema resolvido fica em `<html data-menu-theme="light|dark">`. O CSS escuro depende só desse atributo.
7. O tema certo já vale na primeira pintura: um script curto no `<head>` resolve o tema antes do módulo do jogo. Se o `localStorage` falhar ou tiver JSON inválido, o script usa `auto` e não gera erro.
8. O modo escuro cobre o menu, a personagem, o convite, as Configurações, a pausa, a votação de mapa e de regra, a sala de espera e o fim de partida.
9. As outras mudanças de configuração (volume, sensibilidade, gráfico) não mudam o tema salvo. O tema não muda as outras.
10. O logo aparece legível no escuro: as letras pretas viram claras, e o vermelho fica igual. Só um logo aparece por vez, e o leitor de tela lê "Chaoscracy" uma vez só.

## Nunca
- Nunca o visual do modo claro muda: cada cor clara tem o mesmo valor de antes.
- Nunca o tema muda o mapa, o HUD da partida, as cores dos times ou o destaque das regras.
- Nunca um texto do modo escuro tem contraste menor que 4,5:1 com o fundo dele.

## Paleta escura
| Variável | Valor |
|---|---|
| `--urna-ink` | `#b9dcae` |
| `--urna-ink-muted` | `#86a37f` |
| `--urna-screen` | `#121a14` |
| `--urna-screen-dim` | `#1e2a20` |
| `--urna-plastic` | `#3a3c38` |
| `--urna-plastic-light` | `#5a5d56` |
| `--urna-plastic-shade` | `#262824` |
| `--urna-plastic-side` | `#1b1c19` |
| `--urna-outline` | `#0b0c0a` |
| `--urna-bezel` | `#161714` |
| `--urna-error` | `#b32d23` |

- `--urna-vote-mark` recebe a mesma figura com a cor da tela escura.
- Texto sobre o plástico (títulos, notas, `.brand-tagline`): claro, `#e6e3d8`. Hoje ele usa `--urna-outline`, `--urna-ink` ou `#34332c`. Crie uma variável para o texto sobre plástico, sem mudar o valor claro.
- Tecla branca, `.rule-key-badge` e alças dos controles: frente `#565850`, luz `#777a70`, lado `#2b2c28`, texto `#f2efe4`. Com o ponteiro em cima, a frente é `#63665d`: a luz deixaria o texto com contraste de 3,8:1.
- Teclas verde, laranja e vermelha: iguais. A tecla preta fica distinta do plástico pelo contorno e pela luz.
- Papel do fim de partida: continua papel, em `#cfcabb`, com o texto escuro de hoje.
- Visores que já são pretos: iguais.

## Onde cada peça vai
- `src/menu_theme.js` (novo): `MENU_THEMES`, `normalizeMenuTheme(value)`, `resolveMenuTheme(choice, prefersDark)` e `class MenuTheme({ root, matchMedia })` com `apply(choice)`. A classe registra um só ouvinte do sistema.
- `menu_dark.css` (novo, ligado depois de `urna_windows.css`): só regras sob `:root[data-menu-theme="dark"]`.
- `menu.css` e `urna_windows.css`: as cores fixas que o escuro precisa trocar viram variáveis com o mesmo valor claro.
- `index.html`: `<select id="set-menu-theme">`, script do `<head>` e segundo logo.
- `public/logo-dark.svg` (novo): cópia de `logo.svg` com `#1d1d19` trocado por `#e6e3d8`. O cinza-claro e o vermelho ficam iguais.
- `src/ui.js`: `emitSettings` e `applySettingsToInputs`. `src/game.js`: `_loadSettings` e `_applySettings`.

## Cuidados
- `emitSettings` envia todos os campos: `menuTheme` entra nele, com o campo ausente virando `auto`.
- `color-scheme` escuro entra só nas peças do menu, para as listas e as barras do navegador.
- A janela de Configurações cabe em 960 × 540 sem esconder "Voltar" nem "Tema do menu". A lista pode rolar dentro da tela.
- `applyMenuTextures` só clareia ou escurece: não muda.

## Testes
`tests/menu_theme.test.js`, no modelo de `tests/invite_entry.test.js`, com `tests/fake_menu_dom.js`. Cobre os comportamentos 1 a 7, 9 e 10. O script do `<head>` é extraído do `index.html` e executado com objetos falsos. O contraste é calculado sobre as variáveis lidas do CSS. O valor claro das variáveis é comparado com valores escritos no teste. O orquestrador vê o comportamento 8 no navegador.
