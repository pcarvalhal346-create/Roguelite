# Plano técnico

## Ponto de partida

O repositório tinha outro jogo (*Sinos do Ossuário*, Phaser + Android). Foi removido deste ramo e continua completo no ramo `claude/focused-gates-5oizrg`. Nada foi reaproveitado: motor, perspetiva e controlos são diferentes.

## Arquitetura

A simulação não conhece o Three.js nem o DOM. Recebe intenções, avança em passos fixos de 1/60 s e emite eventos. A renderização e a interface leem o estado e ouvem os eventos.

```
 rato/teclas/toque ─► controls ─► PlayerIntent ─► World.step(1/60) ─► eventos ─► rendering, ui
                                                   │
                                                   └─ estado (posições, vida, telegrafias) ─► rendering interpola
```

| Pasta | Responsabilidade | Importa Three.js? |
|---|---|---|
| `src/core` | Loop de passo fixo, eventos, matemática, aleatoriedade com semente | não |
| `src/config` | Tipos e carregamento dos JSON de `src/data` | não |
| `src/world` | Colisões, caminhos, `World` (junta tudo num passo) | não |
| `src/entities` | Estado e comportamento de Lucius, inimigos e projéteis | não |
| `src/combat` | Dano e formas de ataque | não |
| `src/ai` | Máquina de estados dos inimigos | não |
| `src/controls` | Rato, teclado e toque → `PlayerIntent` | não; recebe da câmara a projeção do cursor |
| `src/story` | Lê os guiões das cutscenes num instante: planos, legendas, atores | não |
| `src/assets` | Personagens, cenário, plantas e cidade feitos em código | sim |
| `src/rendering` | Cena, câmara, vistas, efeitos, pós-processamento, realização das cutscenes | sim |
| `src/hero` | Níveis, rede, equipamento, fabrico, obras: contas sem ecrã | não |
| `src/campaign` | Paragens, zonas geradas com semente, masmorras, Evenfall e promessas | não |
| `src/audio` | Gravações, síntese, música por camadas e mistura | não |
| `src/ui` | HUD, menus, legendas e texto flutuante em HTML, SVG e CSS | não |

`src/game.ts` junta as peças e decide o modo (título, história, a jogar, pausa, fim).



## Decisões

| Decisão | Porquê |
|---|---|
| Simulação separada, passo fixo | O combate é igual a 30 ou a 144 fps, e testa-se em Node, sem browser |
| Colisões com cápsulas em 2D (XZ) | Uma só primitiva serve para pilares, muros e limites da zona. Não é preciso motor de física |
| Caminhos por campo de distâncias numa grelha | Um só cálculo serve todos os inimigos. Também leva Lucius a contornar pilares |
| Testes com o `node:test` do Node | O Node ≥ 22.18 executa TypeScript diretamente. Zero dependências de teste |
| `erasableSyntaxOnly` no TypeScript | É o que permite correr o mesmo código no Node sem compilar |
| Modelos provisórios em código atrás de `CharacterRig` | Trocar por GLB é escrever outro `CharacterRig`; a lógica não muda |
| Fontes dentro do projeto | O jogo tem de funcionar offline |
| Única dependência de execução: `three` | Pedido do projeto |

## Cutscenes

Uma cutscene é um ficheiro em `src/data/cutscenes/`. `src/story/script.ts` diz, para um instante, onde está a câmara, que legenda se lê e o que Lucius faz; `src/rendering/cutscene.ts` põe isso em cena com o cenário e as personagens do próprio jogo. Não há vídeo.

| No guião | Para quê |
|---|---|
| `camera` | Planos. Cada chave herda da anterior; `cut` corta, `game` chega à câmara do jogo sem salto |
| `lucius` | Onde está, para onde olha e o que faz (`stand`, `brace`, `raise`, `land`, `hidden`) |
| `tracks` | Valores ao longo do tempo: cidade inteira ou desfeita, relógio, fenda, clarões e escuro |
| `cues` | Momentos: sons, silêncio da música, tremor, partida e chegada pelo tempo |
| `lines` | Legendas, e quem fala |
| `live` | O jogo continua por baixo (só na Fratura a abrir) |

Para acrescentar uma: escrever o ficheiro, juntá-lo a `src/story/index.ts` e chamar `#tell` em `game.ts` no momento certo. `tests/unit/story.test.ts` verifica todos os guiões: ordem dos tempos, sons que existem, legendas com tempo para se lerem.

| Decisão | Porquê |
|---|---|
| Feitas com o motor do jogo | Passam para o jogo sem corte, pesam 8 kB em vez de dezenas de MB, e servem para telemóveis em pé |
| Cada uma conta-se uma vez por história | «Tentar de novo» vai direto ao combate. «Começar», no título, volta a contar tudo |
| Saltam-se com um toque no botão, Esc, Espaço ou Enter | Tocar noutro sítio só mostra onde se salta, e as teclas de combate não contam no primeiro instante |
| O tempo a ver não conta para o recorde | Ninguém deve saltar a história para melhorar o tempo |
| Em ecrãs estreitos a lente abre e a câmara não recua | Recuar metia-a dentro das casas |
| A cidade constrói-se ao entrar na cena e deita-se fora no fim | O combate não paga por ela |

## Decisões de design da Fase 1

| Decisão | Porquê |
|---|---|
| A esquiva entrou já nesta fase | O plano não a atribui a nenhuma. Sem ela, um ataque com aviso só se resolve a andar e não dá para avaliar o combate |
| A esquiva vai na direção do cursor | O rato já escolhe a direção de tudo o resto |
| Esquivar gasta mana, acertar devolve mana | Dá uso à mana antes de haver habilidades, e obriga a alternar entre atacar e fugir |
| Disparar abranda Lucius para 38% durante um instante | Sem isto, recuar a disparar vencia tudo sem risco |
| O guarda tem uma investida além da espada | Contra um herói à distância, um inimigo só corpo a corpo não é ameaça |
| Investir contra algo sólido atordoa o guarda | Transforma os pilares numa ferramenta |
| No máximo dois atacantes em simultâneo (`maxAttackers`) | Evita dano impossível de evitar |
| A vida volta fora de combate | Ainda não há cura |

## Decisões depois da Fase 1

| Decisão | Porquê |
|---|---|
| Esquivar no último instante abranda o mundo meio segundo e devolve mana | Premeia arriscar em vez de fugir cedo |
| O Rewind entrou antes das outras habilidades, com um eco visível | É a habilidade que melhor conta quem Lucius é, e o eco torna-a previsível |
| O Rewind não devolve mana | Senão pagava-se a si próprio |
| O arqueiro foi o segundo inimigo | Acaba com o conforto de lutar sempre à distância |
| Com o último guarda desaparecem as flechas em voo | Ninguém morre depois de ganhar |
| Todo o som é sintetizado | Zero ficheiros para carregar, e cada aviso dura exatamente o que o ataque dura |
| Num telemóvel a mira é automática, e arrastar o botão mira à mão | Um polegar não acerta como um rato |
| Menus num mostrador de relógio, em latão, esmalte e tinta | A interface pertence ao mundo do jogo |
| A qualidade baixa sozinha e nunca sobe | Um telemóvel fraco joga fluido, sem saltos de nitidez |

## Decisões da campanha

| Decisão | Porquê |
|---|---|
| Zonas feitas à mão no princípio e geradas com semente depois | A mesma paragem é sempre o mesmo sítio, e 100 paragens cabem em poucos kB |
| O nível dos sítios acompanha a história | Quem segue a estrada nunca precisa de repetir uma zona para passar |
| Música e efeitos com gravações CC0, e síntese por baixo | A orquestra soa a orquestra, e os avisos continuam a durar o que o ataque dura |
| A mão fria é uma classe sem ecrã (`src/combat/cold-hand.ts`) | Enche, dura, bate e acaba dentro da simulação, e testa-se em Node |
| O outro corpo tem os mesmos ossos que Lucius (`src/assets/unbound.ts`) | Faz todos os gestos, ataques e cenas sem uma animação nova |
| A cor sai no pós-processamento, menos onde é perigo | A transformação muda o mundo inteiro sem esconder um único aviso |
| Cada frase da voz fria só se ouve uma vez por sessão | Repetida, deixava de meter medo |
| A esquiva e o Time Shift passaram a ser uma só, o Time Skip | Pareciam iguais e faziam quase o mesmo. Uma fuga chega, e abriu lugar para outra habilidade |
| Só o Borrowed Time guarda dano; a Stasis só para | Duas habilidades a guardar dano confundiam-se. Assim uma prepara a outra |
| O prazo do Borrowed Time não anda dentro da Stasis | É o que faz da combinação uma escolha, e não duas teclas ao calhas |
| Um guardião só é executado na segunda metade, e com muito menos vida | Ninguém deve perder a mudança de relógio nem o fim da luta |
| As arcas são sólidas e abrem-se com uma tecla | Pedido do jogador; e abrir passa a ser um gesto, não um acaso |
| Cantos fechados da grelha de caminhos tapam-se | Uma planta ou uma arca sólida deixava casas isoladas onde nenhum caminho chegava, e o clique para lá não andava |
| Com o manípulo, quem fica encravado contorna o obstáculo, se houver chão logo do outro lado | Um polegar não tem a precisão de um rato para sair de entre uma árvore e uma arca. Contra uma parede ou a borda, Lucius fica onde está |
| A dificuldade são três números, em `difficulty.json` | Não mexe na vida dos inimigos nem no saque: um combate mais difícil não é um combate mais comprido |
| O fim de um combate vê-se devagar, no `FixedLoop` | Abranda o relógio do jogo inteiro; a simulação dá os mesmos passos, só mais espaçados |
| As masmorras usam o mesmo gerador, com `below: true` | Só muda o que se vê e se ouve: as regras e o equilíbrio já estavam medidos |
| Paredes altas ao fundo e cortadas rente do lado da câmara | Vê-se que é uma caverna, e nunca se perde um inimigo atrás de uma pedra |
| As lanternas ficam pintadas no mapa do chão; só a de Lucius é uma luz a sério | Podem ser quantas forem precisas sem pesar num telemóvel |

## Como se testa

1. **Unitários** (`npm test`): regras de combate, IA, colisões, controlos, poses dos modelos e um teste com entradas ao acaso.
2. **Equilíbrio** (`npm run balance`): perfis de jogador com tempo de reação, erro de pontaria e distrações. Procura-se que jogar melhor sofra menos dano e que nenhuma tática passiva seja fiável.
3. **Partida completa** (`npm run test:e2e`): a build final jogada no Chromium com eventos de rato e teclado, sem erros na consola.

Problemas que estes testes apanharam e que agora têm teste próprio: guardas presos contra a borda do vazio; cliques de movimento lidos da posição errada do cursor; espadas a atravessar o chão.

## Fases originais

O plano de cinco fases foi ultrapassado por pedidos feitos pelo caminho. O que existe está no [`README.md`](../README.md).

| Fase | Conteúdo | Estado |
|---|---|---|
| 1 — Protótipo jogável | Projeto, cenário, câmara, Lucius, movimento, colisões, ataque básico, um inimigo, vida e mana, interface básica | feita |
| 2 — Combate | Habilidades Q/W/E/R, cooldowns, IA, efeitos, áudio, três inimigos, primeiro boss | feita |
| 3 — Progressão | Experiência, níveis, loot, inventário, equipamento, rede | feita |
| 4 — Mundo e narrativa | Aldeia, zonas, NPCs, diálogos, missões, capítulos, crafting | feita |
| 5 — Polimento | Modelos definitivos, otimização, equilíbrio, guardar e carregar | em curso |
