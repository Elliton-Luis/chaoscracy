# Task 13: explicação do modo escuro

O menu e as janelas ganham uma "urna preta", e a pessoa escolhe entre Automático, Claro e Escuro.

## O problema
- **Antes:** o menu era sempre claro, com áreas grandes em bege e verde-claro.
- **Agora:** Configurações tem o campo "Tema do menu". O padrão é Automático, que segue o tema do sistema.
- **A partida não muda:** o mapa, o HUD e as cores dos times ficam iguais.

## Como funciona

### 1. A regra do tema (`src/menu_theme.js`)
```js
export function resolveMenuTheme(choice, prefersDark) {
  const theme = normalizeMenuTheme(choice);          // valor desconhecido vira 'auto'
  if (theme !== DEFAULT_MENU_THEME) return theme;    // 'light' e 'dark' valem sempre
  return prefersDark ? 'dark' : 'light';             // 'auto' copia o sistema
}
```
A classe `MenuTheme` grava o resultado em `<html data-menu-theme>`. Ela registra um só ouvinte do sistema, então o menu muda com o jogo aberto.

### 2. O tema antes da primeira pintura (`index.html`)
```js
try {
  choice = JSON.parse(localStorage.getItem('arena97_settings_v1'))?.menuTheme;  // escolha salva
} catch { /* sem armazenamento ou JSON inválido: vale o automático */ }
const dark = choice === 'dark' || (choice !== 'light' && systemDark);           // a mesma regra do item 1
```
Sem esse script, quem usa o escuro veria a urna clara por um instante. Ele repete a regra do item 1, porque roda antes dos módulos. Os testes conferem as duas cópias.

### 3. As cores (`menu_dark.css`)
```css
:root[data-menu-theme="dark"] {
  --urna-ink: #b9dcae;      /* a tinta escura vira verde-clara */
  --urna-screen: #121a14;   /* a tela clara vira quase preta */
  --urna-plastic: #3a3c38;  /* o bege vira grafite */
```
O menu já usava variáveis de cor. O arquivo novo troca os valores, e as peças mudam juntas. As cores que eram fixas em `menu.css` e `urna_windows.css` viraram variáveis com o mesmo valor claro.

### 4. A gravação
`emitSettings` (`src/ui.js`) envia `menuTheme` com as outras configurações. `_applySettings` (`src/game.js`) salva e aplica.

## Escolhas
- **Arquivo separado para o escuro:** tudo o que é escuro fica num lugar só. A alternativa era misturar as regras nos dois arquivos atuais.
- **Dois logos:** o logo tem letras pretas, que somem no grafite. `logo-dark.svg` troca só o preto. O CSS mostra um por vez.
- **Papel do fim de partida:** continua papel, um pouco mais escuro.
- **Configurações:** em janelas de até 1000 px de largura, a lista rola dentro da tela, e "Voltar" fica sempre visível. Isso vale também no modo claro.

## Sobra algo solto? Abre brecha?
- **Solto:** nada. O tema usa a chave de configurações que já existia.
- **Brecha:** nenhuma. O valor salvo só é comparado com três palavras e nunca entra como HTML.

## Revisão e provas
- **Testes:** `tests/menu_theme.test.js` tem 100 testes. Todos os 15 arquivos de teste passam, sem falhas.
- **Revisão:** três mudanças erradas passavam pelos testes: o contraste da arma banida, o texto do convite e uma cor fixa dentro de `@media`. Três testes novos pegam esses casos.
- **Navegador:** o Automático segue o sistema com o jogo aberto, e a escolha continua depois de recarregar. Nenhum texto das janelas medidas tem contraste menor que 4,5:1.
- **Sem prova:** celular real, Firefox e Safari.
