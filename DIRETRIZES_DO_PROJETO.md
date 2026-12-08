# SINOS DO OSSUÁRIO — Diretrizes completas para a IA construir o jogo

> **Para que serve este arquivo:** é a especificação única do projeto. A IA que for criar o jogo deve ler este documento **inteiro** antes de escrever qualquer arquivo e segui-lo à risca. Tudo que está marcado como **OBRIGATÓRIO** não é negociável. Quando algo não estiver especificado, a IA decide seguindo o espírito da seção 1 (Identidade) e da seção 3 (Regras de ouro).
>
> O prompt pronto para colar está no **final do arquivo (seção 20)**.

---

## 0. Resumo em uma frase

Roguelite de ação top‑down em **pixel art sombria**, para **celular (paisagem)**, feito em **Godot 4**, com hordas de inimigos, ataques automáticos, salas com objetivos, chefes com padrões de projéteis, invocações, muitos efeitos visuais feitos com **sprites e animações de verdade** (não formas desenhadas por código) e uma mecânica própria: **a Badalada**.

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
- Iluminação dinâmica com `PointLight2D` (tochas, braseiros, projéteis, Badalada) sobre um `CanvasModulate` escuro. O jogo deve parecer **iluminado por fogo**, como nas referências.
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

1. **Engine: Godot 4.3+ (estável mais recente), GDScript tipado.** Projeto nativo, exportável para Android e iOS.
2. **NÃO é um jogo web/HTML5 em `<canvas>`.** Nada de JavaScript, Phaser, PixiJS, p5.js, Canvas API.
3. **NÃO desenhar o jogo com código.** Proibido usar `_draw()`, `draw_circle`, `draw_rect`, `Polygon2D`, `ColorRect` ou `Line2D` para representar personagens, inimigos, projéteis, itens, cenário ou efeitos. Todo elemento visível do jogo é **sprite/spritesheet/tileset/textura**.
   - Exceções permitidas: debug (desligado no build), máscaras/shaders de pós‑processamento, barras de UI feitas com `TextureProgressBar` usando texturas.
4. **Pouca coisa procedural.** Salas são **cenas desenhadas à mão** em `TileMapLayer` com decoração posicionada manualmente. O procedural se limita a:
   - escolher a **ordem** das salas pré‑feitas de cada andar;
   - sortear ofertas de upgrade/loja/relíquias;
   - escolher ondas a partir de **tabelas de spawn definidas em dados**;
   - pequenas variações (rotação de partícula, pitch de som, desvio de cor ±5%).
5. **Mobile‑first.** Paisagem, controles de toque, 60 FPS em celular intermediário, textos legíveis em tela de 6".
6. **Data‑driven.** Habilidades, inimigos, relíquias, ondas e salas são definidos em `Resource` (`.tres`) — nunca números mágicos espalhados em scripts.
7. **Juice em tudo.** Todo golpe tem: flash branco no alvo, número de dano, partícula/sprite de impacto, som, knockback. Golpes fortes têm hit‑stop e screen‑shake.
8. **Nada de placeholder no entregável final.** Se faltar um asset, a IA deve usar um asset adequado de outro pacote livre, nunca um quadrado colorido.
9. **Créditos e licenças**: todo asset externo deve estar listado em `CREDITS.md` com autor, link e licença.
10. **O projeto deve abrir no Godot e rodar sem erros** (`godot --headless --quit` e uma cena de teste sem erros no console).

---

## 4. Stack técnica

| Item | Escolha |
|---|---|
| Engine | Godot 4.3+ |
| Linguagem | GDScript com tipagem estática (`var hp: int`, `func f() -> void`) |
| Renderer | **Compatibility** (OpenGL ES 3 / WebGL2-level) — máxima compatibilidade com Android/iOS |
| Resolução base | **640×360**, `stretch/mode = "viewport"`, `stretch/aspect = "expand"` (celulares 19.5:9 ganham largura extra) |
| Filtro de textura | `Nearest` global, `snap_2d_transforms_to_pixel = true` |
| Física | Godot Physics 2D; camadas nomeadas (ver 12.4) |
| Orientação | `sensor_landscape` |
| Áudio | Buses: `Master`, `Music`, `SFX`, `UI` |
| Fontes | Bitmap/pixel (seção 6.5) |
| Controle de versão | Git, `.gitignore` padrão do Godot 4 (ignorar apenas `.godot/` e builds; manter os arquivos `.import`) |

---

## 5. Estrutura de pastas (OBRIGATÓRIO)

```
project.godot
CREDITS.md
README.md
export_presets.cfg
assets/
  vendor/            # pacotes originais baixados, intocados (com LICENSE de cada um)
  sprites/
    player/          # spritesheets por classe
    enemies/
    bosses/
    allies/
    projectiles/
    pickups/
    props/           # tochas, sarcófagos, estátuas, barris, velas, sinos
  tilesets/
  vfx/               # flipbooks de explosão, impacto, fumaça, fogo, anéis, raios
  ui/                # molduras 9-slice, ícones de habilidade, botões, barras
  fonts/
  audio/
    music/
    sfx/
  shaders/
data/
  skills/  enemies/  bosses/  relics/  upgrades/  classes/  waves/  floors/
scenes/
  main/        (Boot, MainMenu, Hub, Run, GameOver, Victory)
  player/  enemies/  bosses/  allies/  projectiles/  pickups/  props/
  rooms/
    floor1/ floor2/ floor3/   # salas feitas à mão
  vfx/
  ui/          (HUD, LevelUpPanel, PauseMenu, Shop, Settings, VirtualJoystick)
scripts/
  autoload/    (Game, Events, Audio, Save, Pool, Settings, Loc)
  components/  (Health, Hurtbox, Hitbox, Knockback, Flash, StatusEffects)
  systems/     (SkillSystem, WaveDirector, RoomDirector, LootSystem, Badalada)
  ai/          (estados de inimigos e chefes)
localization/
  pt_BR.csv  en.csv
tests/
```

---

## 6. Assets: sprites, tilesets, efeitos, UI, áudio (OBRIGATÓRIO)

### 6.1 Estratégia
1. **Se a pasta `assets/source/` existir** com pacotes fornecidos pelo usuário (comprados ou baixados), **usar esses pacotes como prioridade** e mapear cada sprite para as entidades do jogo.
2. Senão, **baixar pacotes de licença livre** (preferência CC0; CC‑BY aceitável com crédito) para `assets/vendor/<nome-do-pacote>/` mantendo o arquivo de licença.
3. Se o ambiente não tiver internet, a IA deve: (a) criar toda a estrutura e o `AssetDB` apontando para os caminhos esperados; (b) gerar `assets/ASSETS_NECESSARIOS.md` com a lista exata de arquivos e links; (c) produzir **pixel art manual** (PNG desenhado pixel a pixel em spritesheet, com animação de vários quadros) apenas para o que faltar — com contorno escuro, sombreamento em 3 tons e respeitando a paleta. Nunca formas geométricas lisas.

### 6.2 Fontes de assets sugeridas (verificar a licença no momento do download)
- **0x72 — 16x16 DungeonTileset II** (CC0): tiles de masmorra, heróis, monstros, armas, baús, poções. Base principal do cenário e de vários inimigos.
- **Kenney** (CC0) — *Tiny Dungeon*, *Particle Pack*, *Impact Sounds*, *RPG Audio*, *Interface Sounds*, *UI Pack (Pixel)*: partículas, sons e UI.
- **Pixel‑boy & AAA — Ninja Adventure** (CC0): grande quantidade de efeitos (FX), monstros, chefes, sons e músicas — usar principalmente **FX e sons**, recolorindo para a paleta escura.
- **OpenGameArt.org** filtrado por CC0/CC‑BY: efeitos de magia, explosões, fogo, músicas sombrias/ambient de masmorra.
- **itch.io** (tags `pixel art`, `dark fantasy`, `vfx`, `free`, licença comercial permitida).
- Fontes de texto: Google Fonts (OFL) — ver 6.5.

> Assets de pacotes diferentes devem ser **unificados**: mesma escala de pixel (base 16 px por tile; personagens 16×16 a 32×32; chefes 48×48 a 96×96), recoloração para a paleta (shader de palette swap ou edição) e a mesma iluminação (Light2D + CanvasModulate).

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
Cada efeito é uma cena `vfx/*.tscn` com `AnimatedSprite2D` (flipbook) + opcional `CPUParticles2D` **usando textura de sprite** + opcional `PointLight2D` com fade.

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

Shaders permitidos (em `assets/shaders/`): flash branco ao ser atingido, dissolve, outline de elite (contorno colorido pulsante), palette swap, vinheta, preenchimento de telegrafo, distorção da onda.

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
- Ao sair do app (`NOTIFICATION_APPLICATION_PAUSED`/foco perdido) → pausa automática.

### 7.1 Salas e objetivos (feitas à mão)
Mínimo de **6 salas por andar** desenhadas à mão (o jogo sorteia 5) + 1 sala de chefe + 1 loja + 1 evento por andar. Cada sala tem: tilemap, colisões, pilares, decoração, luzes posicionadas, pontos de spawn (`Marker2D`), portas de entrada/saída.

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
- Ondas definidas em `data/waves/*.tres`: lista de entradas `{inimigo, quantidade, intervalo, início, fim, padrão_de_spawn}`.
- Padrões de spawn: anel em volta do jogador (fora da tela), a partir das portas, em pontos `Marker2D`, "emboscada" (círculos de runas perto do jogador).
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
- Áreas seguras (`DisplayServer.get_display_safe_area()`) respeitadas — nada sob notch/câmera.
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
- **Hit‑stop** de 40–70 ms em críticos, mortes de elite e golpes de chefe (via `Engine.time_scale` controlado ou pausa local).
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

### 12.1 Autoloads
- `Events` — barramento de sinais global (`enemy_killed`, `player_damaged`, `badalada`, `level_up`, `room_cleared`, ...).
- `Game` — estado da run (classe, nível, ouro, relíquias, sala/andar atual, seed).
- `Pool` — object pooling genérico para inimigos, projéteis, VFX, números de dano, pickups.
- `Audio` — tocar SFX com limite de vozes e variação de pitch; música com crossfade.
- `Save` — `user://save.json` (meta) e `user://run.json` (run em andamento), versão de schema.
- `Settings` — volume, vibração, shake, idioma, layout de controles.
- `Loc` — wrapper de `TranslationServer` (pt_BR padrão, en).

### 12.2 Componentes (composição, não herança profunda)
`HealthComponent`, `HurtboxComponent`, `HitboxComponent`, `KnockbackComponent`, `FlashComponent`, `StatusEffectComponent`, `LootDropComponent`, `LightFlickerComponent`.

### 12.3 Dados (`Resource`)
`SkillData`, `UpgradeData`, `EnemyData`, `BossData`, `RelicData`, `ClassData`, `WaveData`, `RoomData`, `FloorData`. Cada um com ícone, nome/descrição por chave de tradução e números de balanceamento.

### 12.4 Camadas de colisão
1 `world`, 2 `player`, 3 `player_hurtbox`, 4 `enemy`, 5 `enemy_hurtbox`, 6 `player_projectile`, 7 `enemy_projectile`, 8 `pickup`, 9 `ally`.

### 12.5 IA
Máquina de estados simples por inimigo (`Spawn → Chase → Windup → Attack → Recover → Die`). Chefes com fases e lista de padrões em dados (`BulletPattern` resource: quantidade, ângulo, velocidade, rotação, delay, repetições).

### 12.6 Performance (OBRIGATÓRIO para mobile)
- Até **300 inimigos** simultâneos a 60 FPS em celular intermediário (ex.: Snapdragon 7xx / Helio G9x).
- Inimigos **não** usam `CharacterBody2D`: movimento manual + separação via **grade espacial** (spatial hash) no `EnemyManager`; colisão de dano via `Area2D` com máscaras restritas.
- Projéteis e VFX **sempre** do pool; nunca `queue_free` em massa durante o combate.
- Máximo de ~16 `PointLight2D` ativas; luzes de inimigos comuns só nas tochas (E1) e com distância de corte.
- Atlas de texturas; evitar trocas de material; desativar processamento fora da tela (`VisibleOnScreenEnabler2D`).
- Opção de qualidade (Baixa/Média/Alta) controlando luzes, partículas, números de dano e shake.
- Cap de FPS configurável (30/60) para economizar bateria.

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
- HUD numa `CanvasLayer` separada, escalável (opção de tamanho de UI).
- Telas: Menu principal, Seleção de classe, Hub, Level up (3 cartas grandes, tocáveis), Pausa (habilidades/relíquias/estatísticas), Loja, Evento, Resultados (tempo, abates, dano por habilidade), Opções, Créditos.
- Transições animadas entre telas (fade/slide), nunca cortes secos.

---

## 14. Localização
- Todo texto via chave (`tr("SKILL_SPECTRAL_LANCE_NAME")`), CSVs em `localization/`.
- **pt_BR** (padrão) e **en** completos.

---

## 15. Save e robustez
- Salvar meta ao fim de cada run e ao comprar melhorias.
- Salvar run ao entrar em cada sala; botão "Continuar" no menu se existir run salva.
- Tratar arquivo corrompido (backup `.bak`).

---

## 16. Exportação
- `export_presets.cfg` com **Android** (arm64‑v8a, min SDK 24, `sensor_landscape`, ícone adaptativo, imersivo/tela cheia) e **iOS**.
- Ícone do app e splash em pixel art com o sino.
- README com passos para gerar o APK/AAB.

---

## 17. Ordem de execução para a IA (siga nesta ordem)
1. Ler este documento inteiro.
2. Criar o projeto Godot, configurações (seção 4), pastas (seção 5), autoloads e camadas.
3. Obter/organizar assets (seção 6), gerar `CREDITS.md` e `AssetDB`.
4. Jogador + joystick + dash + câmera + uma sala de teste com tileset, luzes e props.
5. Componentes de combate, pool, números de dano, juice (seção 11).
6. Inimigos E1–E10 com `EnemyData` e IA; diretor de ondas; elites.
7. Sistema de habilidades, XP, level up com cartas, passivas, evoluções; a **Badalada**.
8. Salas feitas à mão dos 3 andares, objetivos, portas, recompensas, RoomDirector.
9. Chefes com padrões de projéteis e fases.
10. Relíquias, loja, eventos, ouro.
11. HUD completo, menus, pausa, resultados, opções, localização.
12. Hub e meta‑progressão; save/load.
13. Áudio (música + SFX) ligado a todos os eventos.
14. Passada de performance (seção 12.6) e de legibilidade mobile.
15. Exportação, README, verificação final (seção 18).

---

## 18. Definição de pronto (checklist final)
- [ ] Abre no Godot 4.3+ sem erros nem avisos de script.
- [ ] Nenhum elemento de jogo desenhado com `_draw`/`ColorRect`/`Polygon2D` (buscar no código e confirmar).
- [ ] Nenhum código HTML/JS/canvas no projeto.
- [ ] 3 classes jogáveis, 10 inimigos, 3 chefes, 12+ habilidades, 10+ passivas, 6+ evoluções, 20+ relíquias.
- [ ] 3 andares com ≥ 6 salas feitas à mão cada + loja + evento + chefe.
- [ ] A Badalada funciona e tem sinergias visíveis.
- [ ] Todos os inimigos/jogador/aliados com animações (não sprites estáticos).
- [ ] Todos os ataques com VFX de sprite, som, flash, número de dano.
- [ ] Iluminação dinâmica e vinheta funcionando.
- [ ] Controles de toque completos, áreas seguras, opção canhoto.
- [ ] 60 FPS com 300 inimigos no perfil Média.
- [ ] Save de meta e de run funcionando; pausa ao minimizar.
- [ ] pt_BR e en completos.
- [ ] `CREDITS.md` com todos os assets e licenças.
- [ ] Preset de exportação Android configurado; README explicando build.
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
   - Godot 4.3+ com GDScript tipado, renderer Compatibility, foco em celular (paisagem);
   - nada de HTML/canvas e nada de gráficos desenhados por código: tudo é sprite,
     spritesheet animado, tileset, flipbook de VFX ou textura;
   - salas feitas à mão (procedural só para ordem das salas, ofertas e ondas);
   - assets de pacotes com licença livre (ou os fornecidos em assets/source/),
     unificados na paleta e listados em CREDITS.md.
3. Execute as etapas da seção 17 na ordem, sem pular nenhuma e sem deixar placeholders
   ou TODOs.
4. Ao terminar, percorra o checklist da seção 18 item por item, corrija o que faltar,
   rode o projeto em modo headless para garantir zero erros, e só então me entregue um
   resumo do que foi feito, como rodar e como exportar o APK.
```
