# Task 18: explicação das 20 cores e das polos novas

A pessoa escolhe a cor de cada peça, do cabelo e da pele. O jogo ganha também a polo lisa e a polo bordô.

## O problema
- **Antes:** cada peça tinha uma cor fixa, e a pele tinha só os 10 tons.
- **Agora:** há 10 cores, cada uma em tom claro e escuro. O padrão é `original`, que mantém o visual de antes.

## Como funciona
### 1. A paleta (`src/piece_colors.js`)
```js
export const COLOR_SLOTS = ['outfit', 'pants', 'shoes', 'headgear', 'face', 'vest', 'hair', 'skin'];

export function isCatalogKey(catalog, value) {
  return typeof value === 'string' && Object.hasOwn(catalog, value);
}
```
`COLOR_SLOTS` lista as oito partes que aceitam cor. `isCatalogKey` aceita só um texto que existe no catálogo. Uma lista, um número ou `'toString'` não passam.

### 2. A entrada dos dados (`src/appearance.js`)
```js
const pick = (catalog, field) => (
  isCatalogKey(catalog, source[field]) ? source[field] : fallbacks[field]
);
```
`normalizeAppearance` trata o perfil salvo e as mensagens da rede. Um valor desconhecido vira o valor padrão. Um perfil antigo, sem `colors`, recebe `original` em tudo.

### 3. A pintura da roupa (`src/piece_colors.js`)
```js
torsoColor: body,
sleeveColor: body,
shirtColor: outfit.trimColor ? body : outfit.shirtColor,
trimColor: outfit.plainPolo ? shadePlainTrim(body) : outfit.trimColor,
```
A cor pinta o tronco e as mangas. O peito só muda nas polos, porque nelas ele é o próprio tecido. No terno, a camisa continua branca. A gola da polo lisa usa a cor do corpo, 15% mais escura.

### 4. As fileiras de cores (`src/color_row.js`)
`renderColorRows` desenha as fileiras da aba aberta. A fileira fica desativada se a pessoa escolheu "Sem...". `restoreFocus` devolve o foco do teclado à cor escolhida.

## Escolhas
- **Detalhes não mudam:** gravata, flores e listras ficam com a cor original.
- **A cor de pele vale mais que o tom.** Com "Cor original", o tom volta.
- **Folga de 6 mm:** partes da polo ficavam no mesmo plano, e a imagem podia tremer. Elas ficaram separadas.

## Sobra algo solto? Abre brecha?
- **Fechado agora:** um campo malformado da aparência não causa mais erro em quem recebe a mensagem.
- **Problema antigo que continua:** `skinId`, a pintura da arma, ainda não tem essa conferência em `src/player.js`.
- **Áreas de acerto e cores dos times:** não mudam.

## Revisão e provas
- A revisão achou a perda do foco no teclado, um detalhe errado em um ícone e três pontos sem teste. O código está corrigido, e os testes entraram.
- O orquestrador viu seis combinações no navegador, no modo claro, no escuro e no celular.
- **Sem prova:** as cores numa partida em rede com outras pessoas.
