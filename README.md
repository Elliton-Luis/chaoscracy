# Caoscracia — FPS Multiplayer P2P Retrô

Base reutilizável de FPS multiplayer 3D executada diretamente no navegador, com estética low-poly retrô inspirada em PS1 e Quake, foco em alto desempenho e arquitetura desacoplada.

## Executar localmente

```bash
npm install
npm run dev
```

Build de produção:

```bash
npm run build
```

## Controles

- **WASD**: Movimentação
- **Mouse**: Mirar (Pointer Lock)
- **Clique Esquerdo**: Disparar
- **Espaço**: Pular
- **Shift**: Correr
- **R**: Recarregar
- **G**: Granada de fragmentação
- **C**: Molotov
- **M**: Alterar o arsenal (uma alteração a cada 30 segundos)
- **1–3 / roda do mouse**: Alternar entre as armas equipadas (no Gun Game: as teclas e a roda mantêm a arma atual)
- **T**: Chamar votação de regras · **1–4**: Votar durante a pausa
- **Tab**: Placar
- **M**: Ligar/desligar música
- **F3**: Painel de diagnóstico (FPS, Draw Calls, Triângulos, Latência)
- **Esc**: Liberar cursor / Pausa / Configurações

A vida começa a se regenerar após 4 segundos sem tomar dano. O Lançador de Vento é uma arma primária: mire nos próprios pés para se impulsionar sem tomar dano. A Molotov quebra no impacto e deixa fogo no chão por 5 segundos.

O arsenal primário tem também a M4 Carabina, a P90, o Fuzil de Precisão DMR, a Metralhadora LMG, a Escopeta Automática e a Espingarda de Dois Canos, que dá 2 tiros seguidos por clique.

## Regras de caos

Escolha **FPS**, **Democracia** ou **Caos** antes de criar uma sala. Salas **Democracia** votam nas regras. Salas **Caos** recebem regras aleatórias anunciadas no HUD, com intervalo em segundos configurado no menu pelo host (60 s por padrão). Salas **FPS** seguem direto no combate após a escolha do mapa. O código da sala tem 5 caracteres, como `K7PM4`. O campo de entrada aceita letras minúsculas, espaços e traços. O host define o modo da sala, e o convidado recebe o modo dele.

Em **Democracia** e **Caos**, o host pode escolher **Mata-mata** ou **CTF — Rei da Torre**. No CTF, pegue a bandeira no topo da torre e ganhe um ponto por segundo de posse. O portador é revelado periodicamente; na morte, a bandeira cai. Se ficar dez segundos sem dono, ela volta ao topo. Pontos de bandeira decidem a partida, e eliminações são o primeiro desempate.

As três salas, inclusive **FPS**, têm também o **Gun Game**, a **Caça ao Líder** e a **Zona Móvel**.

- **Gun Game:** cada eliminação com a arma atual avança uma das 15 armas: Minigun, Bazuca, Railgun, Sniper, AK-47, M4A1, Escopeta, Besta, Lança-Chamas, Metralhadora, Lança-Granadas, Desert Eagle, Uzi, Pistola 9mm e Faca. A faca é só a última arma: ninguém a usa antes. Nenhuma eliminação faz uma pessoa voltar uma arma. Vence quem elimina com a faca, a última arma. Se o tempo acabar antes, vence quem concluiu mais armas. O arsenal, as utilitárias e as regras que impõem, sorteiam ou banem armas ficam desligados.
- **Caça ao Líder:** uma eliminação vale 1 ponto, e eliminar o líder vale 3. O líder é quem tem sozinho a maior pontuação. Todos os outros veem um marcador dourado sobre ele, mesmo através das paredes.
- **Zona Móvel:** quem está sozinho na zona ganha 1 ponto por segundo. Com dois ou mais jogadores, ninguém pontua. Eliminações não dão ponto. A zona tem 3,5 m de raio e muda a cada 45 s. O próximo lugar aparece 10 s antes. Vence quem tem mais pontos no fim do tempo.

O **Mapa de Teste** é um estande livre com quatro raias de tiro, alvos fixos de 10 a 40 m e quatro bots que patrulham e pulam. Os três percursos de parkour (fácil, médio e difícil) têm curvas e saltos sobre o vazio. Cada laje em que você pousa, na ordem, fica salva: se cair, você volta à última. Use **T** para configurar regras e ligar ou desligar a munição infinita sem recarga; use **M** para trocar de arma.

- **Arsenal (`M`):** experimente as categorias Secundária e Corpo a Corpo. A Placa PARE vira escudo com o botão direito, o Estilingue atira em arco e pistolas de utilidade podem criar fumaça, curar ou empurrar.
- **Furacão na Arena (Democracia):** o vento puxa jogadores, levanta quem chega perto do centro e desvia granadas, facas arremessadas e outros projéteis. O furacão acaba quando a próxima regra entra, inclusive no modo acumulativo.
- **Companhia:** sorteia um monstro por ativação — Caçador Imortal, Guardião de Cristal ou Fantasma. Com Acúmulo ativo, os três podem aparecer juntos. Eles ignoram jogadores protegidos pelo respawn. O Caçador persegue por terra; o Guardião marca no chão onde suas torres de cristal vão surgir e pulsar dano.

No início do round (e a cada troca de mapa), a partida congela para uma votação de até 15 segundos. A votação se repete 3 minutos depois do resultado ou quando alguém chama pelo **T**. São quatro opções e um voto por pessoa. A mais votada vence, empate é decidido por sorteio e, sem votos, nada muda.

Entre as regras: chão de gelo, paredes grudentas, Pisca-Pisca, Apagão de Lanterna, munição infinita e só faca. Em geral, a vencedora substitui a anterior. Se **Acumular todas as regras de agora em diante** vencer, as regras já ativas ficam e as próximas vencedoras se somam a elas até o fim do round. As regras que impõem uma arma se substituem entre si.

Regras para agitar a sala:

- **Batatinha Frita 1, 2, 3:** na luz vermelha, quem se mexe perde vida.
- **Dança das Cadeiras:** a cada 20 s, os jogadores trocam de lugar.
- **Previsão: Meteoro:** caem meteoros. Saia do círculo ou fique embaixo de um teto.
- **Sinuca de Bala:** a bala quica até 3 vezes nas paredes. Arma com vários projéteis por tiro quica 1 vez.
- **Ônibus Sem Freio:** quem para por 2 s perde vida até voltar a correr.
- **Praga do Defunto:** quem elimina um rival leva uma praga sorteada.
- **Batata Quente:** encoste em outro jogador para passar a bomba antes da explosão.
- **Amor à Primeira Vista:** você é puxado para o jogador mais próximo que consegue ver.
- **Galinha Voadora:** aperte pulo no ar para bater asas.
- **Pisca-Pisca:** todos aparecem e somem a cada 1 s. Quem atira, golpeia ou sofre dano aparece por 1,5 s.
- **Apagão de Lanterna:** o mapa fica em noite. Cada um tem uma lanterna. Agache para apagar a sua.

**Derrubar uma Regra** e **Banir uma Arma** abrem uma segunda votação dentro dos mesmos 15 segundos. O banimento dura até a troca de mapa. **Carregador Sem Fundo** vale para todas as armas e libera granadas de fragmentação, flashes, bombas de recursão e Molotovs, com apenas um intervalo curto entre arremessos.

**Buraco de Bolso** arrasta jogadores para o impacto por 3,4 segundos, **Cuspidor de Cola** marca os alvos em verde e reduz a velocidade por 2,5 segundos e **Atalho de Bolso** teleporta o atirador para uma superfície livre perto do impacto. As três são primárias e não causam dano direto.

A **Carabina Relâmpago** encadeia o tiro em até dois alvos próximos. A **Pistola Carimbo** marca o alvo por 4 segundos para um acerto com outra arma. Com o botão direito, a **Espada-Guarda** reduz o dano recebido e o **Bastão de Mola** joga um alvo para cima. As **Facas Arremessáveis** giram no ar e atingem apenas por contato.

As arenas foram ampliadas com cobertura nas bordas. **Fundição Celeste** e **Cidadela Suspensa** têm torres de 24 metros, rampas, bases flutuantes e percursos de parkour; a Cidadela também tem uma ponte entre as torres.

## Times

Em **Mata-mata**, **CTF** e **Zona Móvel**, o host pode escolher o passo **Times** no menu. **Gun Game** e **Caça ao Líder** são individuais.

- **Tamanho:** 2 x 2, 3 x 3 ou 4 x 4. A sala aceita até o dobro do tamanho e começa com qualquer número de jogadores.
- **Distribuição:** quem entra vai para o time com menos jogadores. No empate, vai para o time com menos pontos e, depois, para o primeiro. Se a diferença chega a 2, o último que entrou no time maior muda de time (na partida, quando renasce).
- **Pontos:** são do time e ficam nele se o jogador sai ou muda. No Mata-mata, cada rival eliminado dá 1 ponto. No CTF, cada segundo de posse dá 1 ponto. Na Zona Móvel, o time que está sozinho na zona ganha 1 ponto por segundo. Aliados não se ferem.
- **Desempate:** com pontos iguais, vence o time que tinha menos jogadores quando faltava 1 minuto. Sem essa diferença, ou com um time vazio, é empate.
- **Cores:** o host escolhe entre 8 cores, e o outro time recebe a cor oposta (Vermelho e Ciano, Âmbar e Azul, Lima e Roxo, Verde e Rosa). Aliados têm um losango visível através das paredes; rivais têm um triângulo invertido, escondido por elas.

## Decisões Técnicas

- **Estética retrô via assets, não pós-processamento:** Texturas industriais 128×128 geradas proceduralmente em `src/textures.js` com `NearestFilter` na ampliação e mipmaps para distância, materiais `MeshLambertMaterial` compartilhados e ausência de sombras dinâmicas ou filtros pesados.
- **Primeira pessoa 2.5D + Terceira pessoa 3D:** A arma em 1ª pessoa usa sprite 2.5D pixelado em perspectiva 3/4 com *walk bob*, *camera sway*, recuo, recarga e flash de disparo; em 3ª pessoa, o oponente exibe modelo 3D low-poly com espessura real acompanhando `yaw` e `pitch`.
- **Object Pooling com `InstancedMesh`:** Traçadores animados, faíscas de impacto e marcas de tiro nas paredes (que desaparecem em 10 s) usam pools fixos em 1 draw call por categoria, com `matrixAutoUpdate = false` em toda a arena estática.
- **Arquitetura desacoplada:** `src/network/` e `src/physics.js` não dependem de Three.js; `src/weapon.js` não conhece rede; `src/world.js` é dirigido por dados de `src/config.js`; `src/game.js` coordena o conjunto.
- **Multiplayer P2P (WebRTC / PeerJS):** Dois DataChannels por par (`state` sem retransmissão a 30 Hz e `events` confiável). Simulação fixa em 60 Hz, movimentação imediata no cliente, interpolação dos jogadores remotos e host autoritativo para dano, cadência, munição, proteção de respawn (2 s, encerrada ao disparar), mortes e placar.
- **Áudio CC0 ultraleve:** 5 efeitos sonoros reais otimizados (< 90 KB no total) pré-decodificados na Web Audio API + música de fundo CC0 sob demanda (`preload="none"`).

## Limitações Conhecidas

- **NAT / Firewall entre redes distintas:** Conexões P2P diretas sobre UDP podem falhar em redes corporativas ou NAT simétrico. Nesses casos, configure um servidor TURN em `NETWORK.ICE_SERVERS` no arquivo `src/config.js`.
- **Sinalização:** O projeto utiliza o servidor de sinalização padrão do PeerJS para troca inicial de SDP/ICE; para uso em produção contínua, recomenda-se hospedar uma instância própria do PeerServer.
- **Testes automatizados:** A validação automatizada cobre física, colisões, armas, proteção de respawn, pools de efeitos e protocolo; testes entre duas redes distintas dependem de ambiente externo com navegadores reais.
