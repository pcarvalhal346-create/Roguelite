# SINOS DO OSSUÁRIO — Diretrizes completas para a IA construir o jogo

> **Para que serve este arquivo:** é a especificação única do projeto. A IA que for criar o jogo deve ler este documento **inteiro** antes de escrever qualquer arquivo e segui-lo à risca. Tudo que está marcado como **OBRIGATÓRIO** não é negociável. Quando algo não estiver especificado, a IA decide seguindo o espírito da seção 1 (Identidade) e da seção 3 (Regras de ouro).
>
> O prompt pronto para colar está no **final do arquivo (seção 20)**.

---

## 0. Resumo em uma frase

Roguelite de ação top‑down em **pixel art sombria**, para **celular (paisagem)**, feito em **Phaser 4 (WebGL) + TypeScript**, empacotado com **Capacitor**, com hordas de inimigos, ataques automáticos, salas com objetivos, chefes com padrões de projéteis, invocações, muitos efeitos visuais feitos com **sprites e animações de verdade** (não formas desenhadas por código) e uma mecânica própria: **a Badalada**.

---

## 1. Identidade do jogo (o que torna o jogo NÃO genérico)

### 1.1 Premissa
Um mosteiro afundou na terra e foi tomado pela **Ordem da Chama Muda**, um culto que queima os mortos para que eles não possam ser lembrados. Você é um dos últimos **Guardiões do Sino**. Cada vez que o seu sino toca, os mortos lembram quem eram — e lutam ao seu lado ou se desfazem em cinza.

### 1.2 Mecânica‑assinatura: **A Badalada** (OBRIGATÓRIO)
- A cada **6 segundos** (modificável por upgrades) acontece uma **Badalada**: um pulso global com som de sino grave, onda de choque visual (sprite animado de anel), leve screen‑shake e um flash de luz quente.
- A Badalada por si só causa dano pequeno em área ao redor do jogador e empurra inimigos.
- **Muitas habilidades e relíquias interagem com a Badalada** ("ao badalar: …"). Exemplos: invocar 1 esqueleto, disparar correntes, curar 2 HP, recarregar o dash, dobrar o dano da próxima habilidade.
- Um anel de UI em volta do retrato do jogador mostra o tempo até a próxima Badalada.
- Isso dá ritmo ao combate: o jogador aprende a se posicionar para "badalar" dentro da horda.

### 1.3 Tom e direção de arte
- **Fantasia sombria gótica**, mas legível: chão de pedra escuro e frio (azul‑acinzentado) contra **fogo laranja/vermelho** dos cultistas e **ciano espectral** das habilidades do jogador e dos mortos aliados.
- Paleta guia (use como referência de cor, não como limite rígido):
  - Ambiente: `#14131a` `#232130` `#36334a` `#5a5672` (pedra/sombra)
  - Fogo inimigo: `#3d0d0d` `#8c1c13` `#d9480f` `#ffb347` `#ffe9a8`
  - Espectral aliado: `#0b3c49` `#1fa5a5` `#6ef3e6` `#e6fffb`
  - Ouro/UI: `#5c3d0e` `#b07f2a` `#e8c15a` `#fff1b8`
  - XP: roxo `#7a2bd9` / `#c48bff`
- Iluminação dinâmica com um **mapa de luz** (sprites de luz em gradiente somados sobre uma cor ambiente escura e multiplicados sobre o mundo) para tochas, braseiros, projéteis e Badalada. O jogo deve parecer **iluminado por fogo**, como nas referências.
- Vinheta escura nas bordas da tela.

### 1.4 Nome, textos e originalidade (OBRIGATÓRIO)
- Nome do jogo: **Sinos do Ossuário** (inglês: *Bells of the Ossuary*).
- As imagens de referência servem só para **gênero, sensação e qualidade**. **É proibido** copiar nomes, personagens, layout exato de HUD, artes, ícones, músicas ou fases de jogos existentes. Tudo deve ser original ou vir de pacotes de assets com licença livre (seção 6).

---

## 2. O que extrair das imagens de referência

| Referência | O que aproveitar | O que NÃO fazer |
|---|---|---|
| **Imagem 1** (horda de cultistas com tochas, esqueletos invocados, lanças espectrais ciano) | Horda densa; aliados invocados com barra de vida; projéteis espectrais com rastro; números de dano empilhando; cronômetro no topo; ouro no canto; barra de XP fina na base; "Level X" com 4 slots de habilidade ativa + 4 passivas; poção com cargas; retrato com moldura ornamentada; chão de lajotas com estátuas/sarcófagos; luz de tocha | Copiar a moldura, os ícones ou o personagem |
| **Imagem 2** (sala de pedra com pilares, chefe com padrão radial de projéteis amarelos) | Salas desenhadas à mão com pilares que bloqueiam projéteis; chefe com **padrões de bullet‑hell** legíveis (projéteis grandes, brilhantes, com rastro); barra de vida do chefe na base; fundo de vazio/abismo fora da sala; velas como decoração luminosa | Estilo cartunesco claro demais — aqui manter mais escuro |
| **Imagem 3** (sala com túmulos, objetivo "abrir túmulos", avisos laterais, elites com área vermelha) | **Objetivos por sala** com contador no topo; **avisos de evento** à direita; **telegráfos vermelhos** no chão antes de ataques; elites maiores; orbes roxos de XP e moedas no chão; ícones de cooldown na lateral esquerda; armas caindo no chão; "Sala X / Andar Y" no canto | Poluição visual excessiva — no celular a tela é menor; limitar números e partículas |

**Síntese:** survivor‑like (auto‑ataque + hordas + level‑up com escolhas) **estruturado em salas e andares** (como um dungeon crawler) com **chefes de padrões de projéteis**.

---

## 3. Regras de ouro (OBRIGATÓRIO)

1. **Engine: Phaser 4 (4.2+) com renderer WebGL forçado (`type: Phaser.WEBGL`), TypeScript estrito, Vite.** Empacotado para Android/iOS com **Capacitor**.
   - *Por que Phaser 4 e não three.js:* o jogo é 2D em pixel art. Phaser 4 já traz spritesheets/atlas, animações, tilemaps, BitmapText, NineSlice, filtros (Glow, Vignette…), luzes 2D, tweens, áudio e multitouch. Em three.js tudo isso teria de ser construído à mão, com mais risco e pior desempenho de batching 2D.
2. **"Nada de canvas" significa:** nada de API Canvas 2D (`getContext('2d')`), nada de renderer `Phaser.CANVAS`, nada de `Phaser.GameObjects.Graphics`, `Rectangle`, `Arc`, `Polygon`, `Line` ou `generateTexture()` para desenhar personagens, inimigos, projéteis, itens, cenário, UI ou efeitos. Todo elemento visível é **imagem**: sprite/spritesheet/atlas/tileset/flipbook/NineSlice/BitmapText.
   - Exceções permitidas: overlay de debug desligado no build; `RenderTexture`/`DynamicTexture` usado só para **compor** sprites existentes (ex.: mapa de luz); filtros/shaders de pós‑processamento.
   - Phaser 4 mudou APIs do Phaser 3: **não usar** `preFX/postFX`, pipelines antigos nem `setTintFill`. Usar `filters.internal/external`, `setTintMode(Phaser.TintModes.FILL)`, `setLighting`. Conferir sempre em `node_modules/phaser/types/phaser.d.ts`.
3. **Pouca coisa procedural.** Salas são **mapas desenhados à mão** (grades de tiles escritas à mão no código de dados ou JSON do Tiled), com props, luzes, sinos, túmulos e spawns posicionados manualmente. O procedural se limita a:
   - escolher a **ordem** das salas pré‑feitas de cada andar;
   - sortear ofertas de upgrade/loja/relíquias;
   - escolher ondas a partir de **tabelas de spawn definidas em dados**;
   - pequenas variações (variante de tile de chão, rotação de partícula, pitch de som).
4. **Mobile‑first.** Paisagem, controles de toque, 60 FPS em celular intermediário, textos legíveis em tela de 6".
5. **Data‑driven.** Habilidades, inimigos, relíquias, ondas e salas são definidos em módulos de dados tipados (`src/data/*.ts`) — nunca números mágicos espalhados em lógica.
6. **Juice em tudo.** Todo golpe tem: flash branco no alvo, número de dano, sprite de impacto, som, knockback. Golpes fortes têm hit‑stop e screen‑shake.
7. **Nada de placeholder no entregável final.** Nunca um quadrado colorido.
8. **Créditos e licenças**: todo asset externo listado em `CREDITS.md` com autor, link e licença.
9. **Build sem erros**: `npm run typecheck`, `npm run build` e o teste headless (`npm test`, Playwright) sem erros no console.

---

## 4. Stack técnica

| Item | Escolha |
|---|---|
| Engine | Phaser 4.2+ (`type: Phaser.WEBGL`, `pixelArt: true`, `roundPixels: true`) |
| Linguagem | TypeScript `strict` |
| Bundler | Vite |
| Mobile | Capacitor (Android + iOS), plugins `@capacitor/app`, `@capacitor/haptics`, `@capacitor/status-bar`, `@capacitor/screen-orientation` |
| Resolução lógica | **altura 540**, largura **960–1280** conforme o aspecto da tela (escala inteira 2× em telas 1080p); `Scale.FIT` + `CENTER_BOTH`; tiles de **32 px** |
| Física | Própria e leve: colisão círculo × grade de tiles + **grade espacial** para inimigos (sem Arcade bodies em massa) |
| Luz | **Mapa de luz**: `RenderTexture` preenchido com a cor ambiente + sprites de luz (gradiente PNG) em `ADD`, exibido em `MULTIPLY` sobre o mundo |
| Áudio | Web Audio do Phaser; arquivos `.ogg` + `.mp3`; buses lógicos Música/SFX/UI |
| Fontes | **BitmapFont** (PNG + XML) geradas a partir de fontes OFL |
| Testes | Playwright (Chromium headless) |

---

## 5. Estrutura de pastas (OBRIGATÓRIO)

```
index.html  package.json  tsconfig.json  vite.config.ts  capacitor.config.ts
CREDITS.md  README.md
tools/                 # pipeline de arte/áudio (Python): gera public/assets/*
  art/                 # pixel art autoral (grades de pixels), tiles, VFX, UI
  audio/               # síntese de SFX e trilhas
  fonts/               # rasterização das fontes OFL em BitmapFont
assets/source/         # (opcional) pacotes fornecidos pelo usuário — têm prioridade
public/assets/
  sprites/ tiles/ vfx/ ui/ fonts/ audio/
src/
  main.ts  config.ts
  core/        (Events, Pool, Save, Settings, AudioBus, I18n, Platform, Rng)
  data/        (classes, skills, passives, evolutions, relics, enemies, bosses, waves, rooms, floors, events, meta)
  scenes/      (Boot, Preload, Menu, Hub, Run, Hud, Modal, Results)
  entities/    (Player, Enemy, Boss, Ally, Projectile, Pickup, Prop)
  systems/     (Collision/Grid, EnemyManager, WaveDirector, RoomDirector, SkillSystem, Badalada, Loot, Juice, LightMap, DamageNumbers, Status)
  ui/          (VirtualJoystick, TouchButton, Panel, Card, Bars)
  i18n/        (pt-BR.ts, en.ts)
tests/         (smoke e2e)
android/  ios/ (gerados pelo Capacitor)
```

---

## 6. Assets: sprites, tilesets, efeitos, UI, áudio (OBRIGATÓRIO)

### 6.1 Estratégia
1. **Se a pasta `assets/source/` existir** com pacotes fornecidos pelo usuário (comprados ou baixados), **usar esses pacotes como prioridade** e mapear cada sprite para as entidades do jogo.
2. Senão, **baixar pacotes de licença livre** (preferência CC0; CC‑BY aceitável com crédito) para `assets/vendor/<nome-do-pacote>/` mantendo o arquivo de licença.
3. Se o ambiente não tiver internet, a IA deve: (a) criar toda a estrutura com chaves de asset centralizadas (fácil trocar por pacotes depois); (b) gerar `assets/ASSETS_NECESSARIOS.md` com a lista exata de arquivos e links; (c) produzir **pixel art manual** (PNG desenhado pixel a pixel em spritesheet, com animação de vários quadros) apenas para o que faltar — com contorno escuro, sombreamento em 3 tons e respeitando a paleta. Nunca formas geométricas lisas.

### 6.2 Fontes de assets sugeridas (verificar a licença no momento do download)
- **0x72 — 16x16 DungeonTileset II** (CC0): tiles de masmorra, heróis, monstros, armas, baús, poções. Base principal do cenário e de vários inimigos.
- **Kenney** (CC0) — *Tiny Dungeon*, *Particle Pack*, *Impact Sounds*, *RPG Audio*, *Interface Sounds*, *UI Pack (Pixel)*: partículas, sons e UI.
- **Pixel‑boy & AAA — Ninja Adventure** (CC0): grande quantidade de efeitos (FX), monstros, chefes, sons e músicas — usar principalmente **FX e sons**, recolorindo para a paleta escura.
- **OpenGameArt.org** filtrado por CC0/CC‑BY: efeitos de magia, explosões, fogo, músicas sombrias/ambient de masmorra.
- **itch.io** (tags `pixel art`, `dark fantasy`, `vfx`, `free`, licença comercial permitida).
- Fontes de texto: Google Fonts (OFL) — ver 6.5.

> Assets de pacotes diferentes devem ser **unificados**: mesma escala de pixel (base 32 px por tile; personagens 32×32 em quadros de 40×40; brutamontes 72×72; chefes 80×80), recoloração para a paleta (no pipeline de build) e a mesma iluminação (mapa de luz).

### 6.2.1 Pacotes efetivamente usados nesta implementação
- **Dungeon Crawl Stone Soup 32x32** (CC0) é a base única de arte: cenário, heróis (paperdoll), inimigos, chefes, props, ícones de habilidades e relíquias. Como esses sprites são estáticos, o pipeline (`tools/art/`) gera os quadros de animação a partir da arte original (respiração, passada, inclinação, flash de dano, dissolução em cinza, surgimento do chão, contorno de elite).
- **Misc Dark Fantasy Scenery** (Ettingrinder, CC0) para props de cenário; **Explosion Set 1** (Master484, CC0) para explosões e impactos.
- Áudio: pacotes CC0 do OpenGameArt (Kenney via OGA, rubberduck, jaggedstone, StarNinjas, pwl, umplix, Paul Wortmann, haeldb, yd, ogrebane, nene, The Oracle, OwlishMedia). Lista completa em `CREDITS.md`.
- 0x72 (itch.io) e kenney.nl não aceitaram download automatizado neste ambiente; os sons do Kenney entraram pelas cópias CC0 do OpenGameArt.

### 6.3 Lista mínima de sprites e animações

**Jogador (3 classes)** — cada uma com: `idle` (4 quadros), `run` (6), `dash` (3), `hurt` (2), `death` (6), `cast` (4). Sombra elíptica como sprite.

**Aliados**: Esqueleto espadachim, Esqueleto lanceiro, Espírito ciano (voa) — `spawn` (subindo da terra, 6 quadros), `idle`, `walk`, `attack`, `death` (vira cinza ciano).

**Inimigos (10 tipos)** — cada um com `walk`, `attack` (quando aplicável), `hurt`, `death`:
| ID | Nome | Comportamento |
|---|---|---|
| E1 | Acólito da Chama | Persegue em linha reta, segura duas tochas (fonte de luz) |
| E2 | Fiel Encapuzado | Lento, muito HP, empurra os outros |
| E3 | Morcego de Brasa | Rápido, movimento senoidal |
| E4 | Incensadora | Para à distância e joga bola de fogo com telegrafo |
| E5 | Carniçal Afogado | Rasteja, dá investida curta |
| E6 | Rato da Cripta | Enxame, morre com 1 hit |
| E7 | Penitente Flagelante | Gira um mangual (área de dano em volta) |
| E8 | Sacerdote Abrasador | Cria zona de fogo no chão (círculo vermelho telegrafado 1 s antes) |
| E9 | Gárgula | Imóvel até o jogador chegar perto, depois salta |
| E10 | Brutamontes de Cinza | Grande (32×32+), golpe em área com telegrafo, "mini‑elite" |

**Chefes (3)** — sprite grande com animações de cada ataque e de fase 2:
1. **A Abadessa Queimada** (Andar 1) — padrões radiais de projéteis de fogo, invoca acólitos, fase 2 com anel de chamas.
2. **O Campanário Vivo** (Andar 2) — um sino gigante que salta (ondas de choque telegrafadas), espirais de projéteis, "contra‑badalada" que inverte a Badalada do jogador.
3. **O Arauto da Chama Muda** (Andar 3) — teleporta, padrões cruzados, lasers telegrafados, sala escurece (só a luz do jogador e projéteis iluminam).

**Projéteis** (todos animados com rastro): lança espectral, foice girando, corrente, nota de sino (anel), bola de fogo inimiga, brasa, lágrima de cera, laser (sprite esticado com início/meio/fim).

**Pickups**: orbe de XP (3 tamanhos/cores), moeda de ouro (girando), coração/frasco, baú (fechado/abrindo/aberto), relíquia brilhando, ímã.

**Props de cenário**: tocha de parede e de chão (animadas), braseiro, velas, sarcófago (fechado/aberto), estátua, colunas/pilares, barris e caixas destrutíveis (com quebra animada), sino de bronze (objetivo), portões de sala (fechado/abrindo), teia, ossadas, tapetes, poças d'água.

### 6.4 Efeitos visuais (VFX) — TODOS com sprites/flipbooks
Cada efeito é um **flipbook** (spritesheet animada) tocado por sprites do pool, opcionalmente com um sprite de luz que some com fade.

Lista obrigatória:
- Impacto genérico (faíscas brancas), impacto espectral (ciano), impacto de fogo
- Explosão pequena / grande
- Anel de onda de choque (Badalada) — com shader de distorção opcional
- Fumaça/poeira ao correr e ao fazer dash (rastro de "afterimages" do sprite do jogador)
- Morte de inimigo: dissolve em cinza (shader de dissolve com textura de ruído) + partículas de brasa
- Spawn de aliado: mãos esqueléticas saindo do chão + poeira
- Spawn de inimigo: círculo de runas vermelho (sprite) 0,6 s antes do inimigo aparecer
- Telegrafo de ataque: área vermelha translúcida que se preenche (sprite + shader de preenchimento radial)
- Level up: coluna de luz dourada + partículas
- Cura: partículas verdes subindo
- Status: queimando (chamas pequenas no alvo), lento (gelo), amaldiçoado (crânio roxo)
- Coleta de XP/ouro: brilho rápido
- Abrir baú: raios de luz + moedas pulando
- Transição de sala: fade com sino ecoando

Técnicas permitidas: flash branco via `setTintMode(FILL)`, dissolve e contorno de elite **pré‑renderizados em flipbook**, palette swap no pipeline de arte, vinheta como imagem PNG, filtros do Phaser 4 (Glow etc.) com moderação.

### 6.5 UI e fontes
- Molduras **9‑slice** com ornamentos góticos (pixel art), botões com estado normal/pressionado/desabilitado.
- Ícones de habilidade 16×16 ou 24×24 com moldura de raridade (Comum cinza, Raro azul, Épico roxo, Lendário dourado).
- Fontes (OFL, Google Fonts): **Jacquarda Bastarda 9** (títulos e números de dano — pixel gótico), **Pixelify Sans** ou **Silkscreen** (textos de UI). Configurar sem antialiasing.

### 6.6 Áudio
- **Música** (loop): menu, hub, andar 1/2/3 (ambiente + combate), chefe, vitória, derrota. Crossfade entre faixas.
- **SFX** (com variação aleatória de pitch ±8%): passos, dash, cada ataque de habilidade, impacto (carne/osso/metal), morte de inimigo, Badalada (sino grave com reverb), coleta de XP (tom subindo conforme combo), moeda, level up, abrir baú, porta, UI (hover/clique/confirmar/cancelar), aviso de chefe, telegrafo.
- Limitar sons simultâneos por tipo (ex.: no máximo 4 impactos ao mesmo tempo) para não saturar.

---

## 7. Loop de jogo

```
Boot → Menu → Hub (Campanário) → Run:
  Andar 1: 5 salas + sala de loja/evento + Chefe
  Andar 2: 5 salas + loja/evento + Chefe
  Andar 3: 5 salas + loja/evento + Chefe final
→ Vitória ou Morte → Tela de resultados → Hub (gasta Cinzas em melhorias permanentes)
```

- Duração de uma run completa: **18–25 min** (adequado para celular). Cada sala: 60–120 s.
- **Salvar no meio da run** automaticamente ao entrar em cada sala (o celular pode fechar o app).
- Ao sair do app (`visibilitychange` / evento `pause` do Capacitor) → pausa automática.

### 7.1 Salas e objetivos (feitas à mão)
Mínimo de **6 salas por andar** desenhadas à mão (o jogo sorteia 5) + 1 sala de chefe + 1 loja + 1 evento por andar. Cada sala tem: tilemap, colisões, pilares, decoração, luzes posicionadas, pontos de spawn marcados, portas de entrada/saída.

Tipos de objetivo (mostrados no topo, como "TOQUE OS SINOS 2/5"):
- **Sobreviver** X segundos
- **Exterminar** N inimigos
- **Tocar os Sinos**: ficar perto de sinos por 3 s cada enquanto a horda ataca
- **Abrir os Túmulos**: interagir com sarcófagos (podem soltar loot ou inimigos)
- **Apagar os Braseiros**: destruir braseiros que dão buff aos inimigos
- **Escoltar a Alma**: um espírito anda devagar até a saída

Avisos de evento aparecem à direita (ex.: "UMA INCENSADORA ESTÁ LANÇANDO FOGO POR 10 SEGUNDOS", "ALGO SE ESCONDE NAS SOMBRAS…").

Ao concluir: portas abrem com animação, aparece **recompensa da sala** (escolhida antes de entrar, mostrada como ícone na porta: ouro, relíquia, cura, upgrade raro).

### 7.2 Diretor de ondas
- Ondas definidas em `src/data/waves.ts`: lista de entradas `{inimigo, quantidade, intervalo, início, fim, padrão_de_spawn}`.
- Padrões de spawn: anel em volta do jogador (fora da tela), a partir das portas, em pontos marcados no mapa, "emboscada" (círculos de runas perto do jogador).
- Dificuldade escala por andar e por tempo na sala.
- **Elites** (chance por onda): maiores (escala 1.4), contorno colorido, barra de vida, 1–2 afixos: *Flamejante* (rastro de fogo), *Blindado* (−50% dano frontal), *Veloz*, *Vampírico*, *Invocador*, *Explosivo* (explode ao morrer com telegrafo). Elite sempre dropa baú ou relíquia.

---

## 8. Jogador, classes e controles

### 8.1 Atributos base
HP 100, Velocidade 70 px/s, Armadura 0, Regeneração 0, Crítico 5% (×1.5), Alcance de coleta 24 px, Dash 2 cargas (recarga 3 s, 0,18 s de invulnerabilidade), Poção 2 cargas (cura 40%).

### 8.2 Classes (3, cada uma com arma inicial e passiva própria)
| Classe | Arma inicial | Passiva | Desbloqueio |
|---|---|---|---|
| **Sineira** | *Nota de Bronze*: anéis sonoros que atravessam inimigos | Badalada causa +100% de dano e +30% de raio | Inicial |
| **Coveiro** | *Pá Fúnebre*: golpe em arco à frente | Cada Badalada levanta 1 esqueleto (máx. 6) | Vencer o Andar 1 |
| **Penitente** | *Corrente Expiatória*: corrente em linha que prende | Ganha +2% de dano por inimigo próximo (máx. 30%) | Vencer o Andar 2 |

### 8.3 Controles mobile (OBRIGATÓRIO)
- **Joystick virtual flutuante** na metade esquerda: aparece onde o dedo toca, zona morta 10%, raio 48 dp, com sprites de base e alavanca.
- **Ataque automático** (auto‑aim no inimigo mais próximo / maior ameaça). Sem botão de atirar.
- Metade direita: **Dash** (botão grande, 72 dp), **Poção** (com contador de cargas), **Ultimate** (habilidade de classe, carrega matando inimigos, brilha quando pronta). Botões com feedback visual de pressionado e de cooldown (preenchimento radial).
- Botão de pausa no topo.
- **Vibração** (haptics) curta em: dano recebido, Badalada, level up, morte de chefe (desligável).
- Opções: canhoto (inverter lados), tamanho/opacidade dos botões, sensibilidade, joystick fixo/flutuante.
- Suporte a **gamepad Bluetooth** e teclado (para testar no PC).
- Áreas seguras (`env(safe-area-inset-*)`) respeitadas — nada sob notch/câmera.
- Alvos de toque nunca menores que **48 dp**.

---

## 9. Progressão dentro da run

### 9.1 XP e level up
- Inimigos dropam orbes de XP; ao subir de nível o jogo pausa e mostra **3 cartas** (com a opção de **Re‑rolar** 1×/andar e **Banir**).
- Curva: `xp_para_proximo = 5 + nivel * 4 + nivel^1.6`.
- Slots: **4 habilidades ativas** + **4 passivas** (barra de slots na base da tela, como na referência).
- Cada habilidade vai até **nível 5**. Habilidade nv 5 + passiva específica = **Evolução** (carta dourada).

### 9.2 Habilidades ativas (mínimo 12)
| Habilidade | Descrição | Base |
|---|---|---|
| Lança Espectral | Dispara lança ciano no inimigo mais próximo | 12 dano, 1,2 s |
| Foice Orbital | Foices giram ao redor | 8 dano/hit, 2 foices |
| Nota de Bronze | Anel sonoro que atravessa | 10 dano, 1,5 s |
| Pá Fúnebre | Golpe em arco | 18 dano, 1,4 s |
| Corrente Expiatória | Corrente reta que prende 0,5 s | 14 dano, 2 s |
| Círculo de Espinhos | Espinhos de osso brotam em área (como na ref. 1) | 6 dano/tick, 4 s |
| Chama Fria | Chão de fogo ciano que deixa lento | 4 dano/tick |
| Legião | Invoca esqueletos guerreiros | 2 esqueletos, 15 s |
| Lágrima de Cera | Gotas caem em pontos aleatórios com telegrafo | 25 dano em área |
| Relâmpago Sacro | Encadeia em 3 alvos | 15 dano |
| Crânios Uivantes | Crânios teleguiados | 9 dano, 3 crânios |
| Incensário | Nuvem que causa dano e confunde | 5 dano/tick |

### 9.3 Passivas (mínimo 10)
Força (+10% dano), Pressa (−8% recarga), Alcance (+15% área), Quantidade (+1 projétil), Duração, Velocidade de movimento, Vida máxima, Armadura, Ímã, Sorte, **Badalo Pesado** (Badalada −0,5 s), **Eco** (Badalada repete 50% do dano).

### 9.4 Evoluções (mínimo 6)
Ex.: *Lança Espectral* + *Quantidade* → **Chuva de Lanças**; *Legião* + *Badalo Pesado* → **Exército do Sino**; *Foice Orbital* + *Alcance* → **Ceifa Eterna**; *Nota de Bronze* + *Eco* → **Coral dos Mortos**; *Círculo de Espinhos* + *Duração* → **Jardim de Ossos**; *Relâmpago Sacro* + *Pressa* → **Ira Celeste**.

### 9.5 Relíquias (mínimo 20)
Efeitos únicos que mudam o jeito de jogar (ex.: "Ao badalar, todos os inimigos queimando explodem", "Dash deixa um rastro de chama fria", "Esqueletos herdam 30% do seu crítico", "Poção cura também os aliados"). Ícones com raridade. Mostradas na pausa.

### 9.6 Ouro, loja e eventos
- Ouro dropa de inimigos/baús. Loja (Mercador Sem Rosto) entre salas: poção, relíquia, re‑rolagem, cura, upgrade de habilidade.
- Eventos (escolha com texto curto e consequência): altar de sangue (troca HP por relíquia), sino rachado (amaldiçoado vs. bênção), túmulo selado (lutar contra elite por baú lendário).

---

## 10. Meta‑progressão (Hub: o Campanário)
- Moeda permanente: **Cinzas** (ganha ao final de cada run, proporcional ao progresso).
- Hub é uma sala pequena explorável com NPCs (pixel art animada): **Fundidora** (árvore de melhorias permanentes: vida, dano, dash extra, poção extra, re‑rolagens), **Bibliotecário** (bestiário e lista de relíquias descobertas), **Seletor de classe** (estátuas das classes).
- **Níveis de Penitência** (dificuldade extra 1–10) desbloqueados após vencer, cada um com um modificador.
- Conquistas internas.

---

## 11. Game feel / "Juice" (OBRIGATÓRIO)
- **Hit flash** branco 0,08 s (shader).
- **Hit‑stop** de 40–70 ms em críticos, mortes de elite e golpes de chefe (escala de tempo própria da cena de jogo).
- **Screen shake** com trauma (decai), intensidade configurável/desligável nas opções.
- **Knockback** com atrito.
- **Números de dano**: fonte gótica, branco normal, amarelo crítico (maior + pop), vermelho dano recebido, verde cura. Sobem, espalham levemente e somem. **Agrupar** danos rápidos no mesmo alvo para não poluir. Máximo 40 na tela (pool).
- **Squash & stretch** no jogador ao dar dash e ao ser atingido.
- **Afterimages** no dash.
- **Morte de inimigos**: dissolve + brasas + som; inimigos grandes deixam corpo/cinza no chão por alguns segundos (decal).
- **Câmera**: segue com leve antecipação na direção do movimento; zoom‑out suave quando há chefe.
- **Barra de vida do chefe** grande na base com nome gótico e marcação de fase.
- **Vinheta vermelha** quando HP < 25% + batida de coração.
- **Slow‑motion** de 0,5 s ao matar o chefe.

---

## 12. Arquitetura de código

### 12.1 Serviços globais (`src/core`)
- `Events` — barramento tipado (`enemyKilled`, `playerDamaged`, `badalada`, `levelUp`, `roomCleared`, ...).
- `Game`/`RunState` — estado da run (classe, nível, ouro, relíquias, sala/andar, seed).
- `Pool` — pooling de inimigos, projéteis, VFX, números de dano, pickups.
- `AudioBus` — SFX com limite de vozes e variação de pitch; música com crossfade.
- `Save` — `localStorage` (WebView do Capacitor) com chave `.bak` e versão de schema.
- `Settings` — volume, vibração, shake, idioma, layout de controles, qualidade, cap de FPS.
- `I18n` — dicionários pt‑BR (padrão) e en.

### 12.2 Entidades e componentes
Entidades são classes leves com um `Sprite` do Phaser (e sombra), dados vindos de `src/data`. Lógica compartilhada (vida, knockback, flash, status) em funções/componentes reutilizáveis — composição, não herança profunda.

### 12.3 Dados
`ClassDef`, `SkillDef`, `PassiveDef`, `EvolutionDef`, `RelicDef`, `EnemyDef`, `BossDef`, `WaveDef`, `RoomDef`, `FloorDef`, `EventDef`, `MetaUpgradeDef` — com ícone, chaves de tradução e números de balanceamento.

### 12.4 Colisão
Grade de tiles sólidos da sala (paredes, pilares). Jogador, inimigos e projéteis colidem com ela; pilares bloqueiam projéteis. Dano entre entidades via grade espacial (consultas por raio).

### 12.5 IA
Máquina de estados por inimigo (`Spawn → Chase → Windup → Attack → Recover → Die`). Chefes com fases e padrões de projéteis em dados (`count`, `spread`, `speed`, `spin`, `delay`, `repeat`).

### 12.6 Performance (OBRIGATÓRIO para mobile)
- Até **300 inimigos** simultâneos a 60 FPS em celular intermediário.
- Sem Arcade bodies por inimigo: movimento manual + separação por grade espacial.
- Projéteis, VFX, números de dano e pickups **sempre** do pool.
- Texturas agrupadas (poucos arquivos grandes), sem trocas de filtro por sprite em massa; contorno de elite pré‑renderizado.
- Opção de qualidade (Baixa/Média/Alta): luzes, partículas, números de dano, shake.
- Cap de FPS configurável (30/60).

---

## 13. HUD (layout para celular, paisagem)
```
┌───────────────────────────────────────────────────────────────┐
│[Retrato+anel Badalada] HP ████░  Mana/Ult ██░   ⏱ 04:32   💰 215 ⏸│
│ Sala 3 · Andar 1          TOQUE OS SINOS 2/5                     │
│                                              [aviso de evento]   │
│ [ícones de                                                       │
│  cooldown]                                                       │
│                                                                  │
│  (joystick flutuante)                 [Poção 2/2] [ULT]  [DASH]  │
│      [■][■][■][■]  Nv 12  [□][□][□][□]                           │
│▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓ barra de XP ░░░░░░░░░░░░░░░░░░░░░░░░░░│
└───────────────────────────────────────────────────────────────┘
```
- HUD numa cena Phaser paralela (`Hud`), escalável (opção de tamanho de UI).
- Telas: Menu principal, Seleção de classe, Hub, Level up (3 cartas grandes, tocáveis), Pausa (habilidades/relíquias/estatísticas), Loja, Evento, Resultados (tempo, abates, dano por habilidade), Opções, Créditos.
- Transições animadas entre telas (fade/slide), nunca cortes secos.

---

## 14. Localização
- Todo texto via chave (`t("skill.lance.name")`), dicionários em `src/i18n/`.
- **pt_BR** (padrão) e **en** completos.

---

## 15. Save e robustez
- Salvar meta ao fim de cada run e ao comprar melhorias.
- Salvar run ao entrar em cada sala; botão "Continuar" no menu se existir run salva.
- Tratar arquivo corrompido (backup `.bak`).

---

## 16. Exportação
- `capacitor.config.ts` + projeto `android/` gerado (`npx cap add android`), orientação paisagem, tela cheia imersiva, ícone e splash em pixel art com o sino.
- README com os passos para gerar o APK/AAB (`npm run build && npx cap sync android && cd android && ./gradlew assembleDebug`).
- Também roda no navegador do celular (PWA em tela cheia) para testes rápidos.

---

## 17. Ordem de execução para a IA (siga nesta ordem)
1. Ler este documento inteiro.
2. Criar o projeto (Vite + TS + Phaser 4 + Capacitor), configurações (seção 4) e pastas (seção 5).
3. Obter/organizar assets (seção 6), gerar `CREDITS.md`.
4. Jogador + joystick + dash + câmera + uma sala de teste com tiles, luzes e props.
5. Combate, pool, números de dano, juice (seção 11).
6. Inimigos E1–E10 com dados e IA; diretor de ondas; elites.
7. Habilidades, XP, level up com cartas, passivas, evoluções; a **Badalada**.
8. Salas feitas à mão dos 3 andares, objetivos, portas, recompensas.
9. Chefes com padrões de projéteis e fases.
10. Relíquias, loja, eventos, ouro.
11. HUD, menus, pausa, resultados, opções, localização.
12. Hub e meta‑progressão; save/load.
13. Áudio (música + SFX) ligado a todos os eventos.
14. Passada de performance (seção 12.6) e de legibilidade mobile.
15. Exportação Android, README, verificação final (seção 18).

---

## 18. Definição de pronto (checklist final)
- [ ] `npm run typecheck` e `npm run build` sem erros.
- [ ] Teste headless (Playwright) abre o jogo, inicia uma run e roda sem erros no console.
- [ ] Nenhum `Graphics`/`Rectangle`/`Arc`/`generateTexture`/`getContext('2d')`/`Phaser.CANVAS` no código do jogo.
- [ ] 3 classes jogáveis, 10 inimigos, 3 chefes, 12+ habilidades, 10+ passivas, 6+ evoluções, 20+ relíquias.
- [ ] 3 andares com ≥ 6 salas feitas à mão cada + loja + evento + chefe.
- [ ] A Badalada funciona e tem sinergias visíveis.
- [ ] Jogador, inimigos e aliados animados (não sprites estáticos).
- [ ] Todos os ataques com VFX de sprite, som, flash, número de dano.
- [ ] Iluminação dinâmica e vinheta funcionando.
- [ ] Controles de toque completos, áreas seguras, opção canhoto.
- [ ] 60 FPS com 300 inimigos no perfil Média.
- [ ] Save de meta e de run; pausa ao minimizar.
- [ ] pt‑BR e en completos.
- [ ] `CREDITS.md` com todos os assets e licenças.
- [ ] Projeto Android do Capacitor gerado; README explicando o build.
- [ ] Uma run completa pode ser jogada do menu até a vitória.

---

## 19. Coisas que a IA NÃO deve fazer
- Entregar "protótipo" com quadrados/círculos coloridos.
- Gerar salas inteiras proceduralmente (cavernas aleatórias, BSP, ruído).
- Usar um único tipo de inimigo recolorido para "fingir" variedade.
- Encher a tela de texto/números a ponto de esconder o jogador (no celular, legibilidade vem primeiro).
- Usar botões pequenos ou textos abaixo de 8 px na resolução base.
- Copiar arte, nomes ou interface de jogos comerciais existentes.
- Deixar `TODO`, funções vazias ou sistemas citados aqui sem implementação.

---

## 20. PROMPT ÚNICO (copie e cole na IA)

```
Você vai construir, do zero e por completo, o jogo "Sinos do Ossuário" descrito no
arquivo DIRETRIZES_DO_PROJETO.md deste repositório.

1. Leia o DIRETRIZES_DO_PROJETO.md inteiro antes de criar qualquer arquivo.
2. Siga TODAS as regras marcadas como OBRIGATÓRIO, em especial:
   - Phaser 4 (WebGL) + TypeScript + Vite + Capacitor, foco em celular (paisagem);
   - nada de Canvas 2D e nada de gráficos desenhados por código: tudo é sprite,
     spritesheet animado, tileset, flipbook de VFX, NineSlice ou BitmapText;
   - salas feitas à mão (procedural só para ordem das salas, ofertas e ondas);
   - assets de pacotes com licença livre (ou os fornecidos em assets/source/),
     unificados na paleta e listados em CREDITS.md.
3. Execute as etapas da seção 17 na ordem, sem pular nenhuma e sem deixar placeholders
   ou TODOs.
4. Ao terminar, percorra o checklist da seção 18 item por item, corrija o que faltar,
   rode o teste headless para garantir zero erros, e só então me entregue um
   resumo do que foi feito, como rodar e como exportar o APK.
```
