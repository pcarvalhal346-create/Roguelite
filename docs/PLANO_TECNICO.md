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
| `src/campaign` | Paragens, masmorras, Evenfall, promessas, noites, quadro, calendário e contar outra vez | não |
| `src/worldgen` | Desenho de zonas com semente: caminhos, mapas abertos, mobília, cenas e placas | não |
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
| Um só corpo para o elenco inteiro (`src/assets/costume.ts`) | `dress()` recebe corpo, roupa e cores e devolve ossos e peças; `folk.ts` junta-lhe cabeça e mãos, `cast.ts` é só a lista. Melhorar o corpo melhora setenta personagens |
| Torso e rosto esculpidos por fatias (`src/assets/sculpt.ts`) | Meia dúzia de secções com largura, frente e costas dão um corpo contínuo sem modelos importados |
| Golpes de Lucius descritos pela lâmina (`src/assets/swing.ts`) | Diz-se por onde passa a arma; as mãos vão atrás dela por cinemática inversa de dois ossos, e a lâmina nunca escapa da mão |
| Vértices iguais juntam-se no fim (`indexed` em `geometry.ts`) | As peças fazem-se com três vértices por triângulo, que é mais simples. Juntá-los corta-os a um quarto e poupa 50 MB, sem mudar a imagem |
| Na qualidade baixa as sombras refazem-se imagem sim, imagem não | Um sexto do trabalho da placa, e não se vê |
| Sombra e pincelada no material, não em texturas | `toonMaterial` e `inTheAir` pintam a partir de um só mosaico de ruído: nada para descarregar, e muda de cor com o ambiente |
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
| Quem está na praça são corpos do elenco, parados numa pose e fundidos numa malha só (`bystander`, em `src/assets/crowd.ts`), um por fotograma | Os bonecos antigos não tinham cara, e viam-se de perto. Assim a festa tem a gente que se vai conhecer depois, sem esqueletos para animar |
| As silhuetas azuis de quem está atrás de uma parede vivem numa camada que só a câmara do jogo vê (`BEHIND`, em `materials.ts`) | Numa cena apareciam pintadas por cima das caixas |
| Baús, ampulhetas e relógios de sol escondem-se numa cena que não seja `live` (`#laid`, em `game-view.ts`) | Calhavam à frente da câmara |
| A capa desconta a mudança de duração entre fotogramas (`src/assets/cape.ts`) | Um fotograma demorado contava como velocidade, e a capa saltava |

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
| O jogo chama-se *Count to Four*; por dentro, as chaves da gravação continuam a dizer `lucius` | É a frase da Maren, e é o fim da história. Mudar as chaves apagava o que já está guardado |
| O Rewind não devolve mana | Senão pagava-se a si próprio |
| Nos menus a música continua e o mundo cala-se (`#stages`, em `src/audio/mixer.ts`) | Pedido: o silêncio total parecia uma avaria. O Web Audio só adormece com o som desligado ou a página escondida |
| Escolher e carregar, nos menus, soa a dedo no papel e a carta pousada, sem nota nenhuma | O tom sintetizado de antes soava a aparelho. O que se ouve cem vezes não pode ter altura |
| Andar não faz barulho | Tinha passos de pedra, erva e ferro, e ao fim de uns minutos irritavam: o que se ouve a toda a hora tapa o que avisa |
| Num telemóvel ao alto o equipamento mostra ou Lucius, ou a peça | A peça abre-se no lugar dele, com o botão grande, e a mala fica sempre em baixo, inteira. Com as três coisas ao mesmo tempo a mala tinha 45 píxeis |
| Uma peça melhor veste-se no próprio aviso de saque, com um toque (`plainlyBetter`, em `src/hero/hero.ts`) | Abrir o caderno a cada peça partia o ritmo. Só se propõe o que é melhor sem discussão: nada rachado, nada que tire um lendário nem um degrau de um conjunto |
| Num telemóvel nenhum botão pode tapar outro, e o grupo `dedos` dos testes de browser mede-o em seis feitios de ecrã | Dentro de outra página o ecrã deitado tem 330 píxeis de altura: a placa do mapa caía em cima de uma habilidade, a mão ficava debaixo da pausa, e o que se apanhava tapava o manípulo |
| Nos shaders, `pow` leva sempre `max(0.0, …)` | Na borda de uma placa o `vUv` passa um nada de 1; num iPhone a potência de um negativo dava um píxel estragado, e o brilho espalhava-o num retângulo branco |
| Um fio liga Lucius ao holograma pelo caminho que ele fez (`src/rendering/vfx/thread.ts`) | Vê-se por onde se volta, e os traços de segundo em segundo ensinam os três segundos sem uma palavra |
| O terreno sabe que peças há à volta de cada ponto (`Nearby`, em `src/world/collision.ts`) | Um mapa tem centenas de peças e cada inimigo pergunta por elas dezenas de vezes por passo. Com respostas iguais às de antes, a simulação custa metade |
| As peças fixas e as flores desenham-se por quarteirões de 16 m | Uma malha só para o mapa inteiro desenhava-se toda em cada imagem. Num mapa aberto passou-se de 1,06 milhões de triângulos por imagem para 345 mil |
| Os programas da placa gráfica ficam de um mapa para o outro (`#keepPrograms`) | São os mesmos quarenta, e compilá-los de novo era um quarto do tempo de entrar num mapa |
| O arqueiro foi o segundo inimigo | Acaba com o conforto de lutar sempre à distância |
| Com o último guarda desaparecem as flechas em voo | Ninguém morre depois de ganhar |
| Os avisos dos inimigos levam som sintetizado por cima da gravação | Cada aviso dura exatamente o que o ataque dura, e sem gravações o jogo continua a ouvir-se |
| Cada golpe e cada habilidade de Lucius tem a sua gravação, feita de relógio, lâmina e vidro (`tools/audio/lucius.py`) | Reconhece-se de olhos fechados o que se usou, e em que passo da sequência se vai |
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
| À terceira queda seguida no mesmo sítio, o ecrã de derrota propõe repetir na dificuldade abaixo (`#mercy`, em `src/game.ts`) | A dica de que se pode mudar vinha uma vez em muitas, no meio das outras. Nunca muda sozinha: quem quer insistir insiste |
| O ecrã de derrota diz o que faltou nessa tentativa, se foi não usar habilidades ou Rewind (`#teach`), e nunca o mesmo duas vezes seguidas | Medido: um principiante que usa habilidades passa a campanha em *Gentle* sem cair, e o mesmo sem elas leva quatro vezes mais tempo em cada guardião |
| Em *Gentle*, cada queda seguida no mesmo sítio corta um quarto ao dano da tentativa seguinte, até 30% (`trialAfter`) | Quem escolhe o modo brando quer ver o fim da história. Um principiante simulado, que nem usa habilidades, caía sete vezes seguidas nos últimos guardiões. Está escrito nas definições: não é ajuda às escondidas |
| A dificuldade são três números, em `difficulty.json` | Não mexe na vida dos inimigos nem no saque: um combate mais difícil não é um combate mais comprido |
| O fim de um combate vê-se devagar, no `FixedLoop` | Abranda o relógio do jogo inteiro; a simulação dá os mesmos passos, só mais espaçados |
| As masmorras usam o mesmo gerador, com `below: true` | Só muda o que se vê e se ouve: as regras e o equilíbrio já estavam medidos |
| Paredes altas ao fundo e cortadas rente do lado da câmara | Vê-se que é uma caverna, e nunca se perde um inimigo atrás de uma pedra |
| As lanternas ficam pintadas no mapa do chão; só a de Lucius é uma luz a sério | Podem ser quantas forem precisas sem pesar num telemóvel |

## Decisões dos mapas abertos

| Decisão | Porquê |
|---|---|
| O mesmo gerador faz os caminhos a direito e os mapas abertos (`layOut` e `sprawl`) | As etapas de corrida e de passeio precisam de uma estrada; as outras, de escolhas |
| Uma gruta não tem saída: quando não sobra ninguém nem nenhuma arca (`finished`, em `world.ts`), aparece um botão para sair, onde quer que se esteja | Pedido: voltar atrás à procura de uma porta não é jogar. Durante 1,2 s depois de abrir uma arca o botão não responde, para ninguém sair sem querer |
| Ao pé do portão por onde se entrou não há nada para apanhar (`UNTOUCHED`) | Quem ia buscar um veio encostado ao portão mudava de mapa sem querer, e o caminho automático ficava a saltar entre os dois |
| Um desenho que não cabe deita-se fora e tenta-se outro, até 160 vezes, sempre pela mesma ordem | A mesma semente dá sempre o mesmo mapa, e nunca há um mapa partido |
| Mapas ligados por portões e escadas (`src/worldgen/passage.ts`, `linkOf` em `atlas.ts`) | Uma Fratura por paragem cansava. O estado de cada mapa atravessado fica guardado, para se poder voltar |
| Quando só falta andar por um mapa já vazio, o tempo dobra-se: abre-se uma passagem para quem fez um pedido, ou para a saída que já se conhece (`src/world/folds.ts`) | Medido: as maiores esperas de quase todos os mapas eram estas caminhadas, de 20 a 50 s. Abaixo de 38 m não se abre, quem quiser continua a ir a pé, e pela mesma passagem volta-se atrás buscar o que ficou |
| O mundo é um grafo de mapas, e não um mapa só (`sidesOf`, `priorOf`, `across` e `arrival`, em `atlas.ts`) | Um mundo aberto sem ecrãs de carregar pedia um motor que um telemóvel não aguenta. Assim cada mapa continua leve, e anda-se de qualquer sítio para qualquer outro. Um teste confirma que toda a estrada tem duas pontas |
| Os portões do lado procuram lugar depois de o mapa estar feito (`aside`, em `passage.ts`) | Juntar uma estrada não muda nada do que já lá estava |
| O campo à volta de Evenfall é desenhado à mão (`src/campaign/green.ts`) e a cidade vista de fora é uma maqueta (`src/assets/citadel.ts`) | É o primeiro sítio onde se percebe que o mundo é aberto. Tem de se reconhecer, e pesa menos do que um mapa com luta |
| O mapa do mundo pinta-se ponto a ponto numa tela, uma vez por capítulo (`src/ui/folio/world-map.ts`); onde fica cada sítio está em `src/campaign/world.ts` | Sem imagens para carregar, com as cores dos próprios ambientes, e fica certo se a campanha mudar |
| O nevoeiro guarda pontos por onde se passou, e não uma imagem (`src/world/chart.ts`) | Cabe na gravação e desenha-se em qualquer tamanho |
| O mapa grande mostra a forma da zona toda, a preto onde não se foi, e para o jogo enquanto está aberto (`src/ui/chart.ts`) | Pedido: saber onde se está e o que falta. Vê-se que há caminho, mas não o que lá está: a Fratura, as grutas e os baús continuam por descobrir |
| O botão do mapa fica por cima da camada dos dedos (`z-index` em `chart.css`), e o teste de telemóvel toca-lhe | Esteve por baixo, e no telemóvel o mapa não abria. Quem estiver em `.hud` e for para tocar precisa do mesmo |
| A gravação de um mapa a meio traz uma marca do desenho (`stampOf`) | Se o mapa mudou entretanto, recomeça-se a etapa em vez de acordar dentro de uma parede |
| A terra à volta do que se pisa é um relevo à parte (`src/rendering/relief.ts`), feito a partir do mapa | Cada ponto só sobe até onde a câmara ainda vê por cima dele: há serras a sério e nenhuma tapa nada, sem ninguém as colocar à mão |
| Em terra firme um mapa aberto é um campo (`isField`, em `recipe.ts`, e `FIELD`, em `sprawl.ts`): as clareiras tocam-se | Medido em quatro mapas: a lutar 70% do tempo em vez de 63%, sem nada a acontecer 6% em vez de 13%, com as mesmas mortes. Pesa menos a desenhar do que as ilhas |
| Numa cena filmada, o que está entre a câmara e quem é filmado deixa de se desenhar (`cleared`, em `relief.ts`) | As cenas foram escritas antes de haver serras, e nenhuma teve de mudar |
| As cenas e as placas juntam-se no fim, com sorte própria (`src/worldgen/adorn.ts`) | Acrescentar uma não muda o resto de nenhum mapa já desenhado |
| Uma placa magoa inimigos em percentagem da vida deles | Serve do nível 6 ao 60 sem mais números |
| Cada guardião procura caminho numa grelha da largura dele (`#vast`, em `src/world/world.ts`) | Usava a dos inimigos comuns: metia-se entre um caldeirão e a beira e lá ficava. Oito em dezassete prendiam-se, e uma luta de dois minutos durava doze |
| Os nomes do que está no chão afastam-se com uma folga (`src/ui/stacking.ts`) | Sem ela, várias peças junto à borda do ecrã podiam empurrar-se para sempre e parar o jogo |
| Tock vive em `Player.mount`, e não é uma entidade do mundo | Ninguém lhe bate nem ele bate em ninguém: chega saber se está a ser chamado ou montado. O que se vê (vir a galope, saltar, desfazer-se) é só da `MountView` |
| Montado não se guarda passado para o Rewind | A essa velocidade o holograma ficava a trinta metros, e voltar era um teletransporte. O passado recomeça ao descer |
| Um bicho é um sítio de recolha que anda (`GatherNode.grazer`, em `src/world/harvest.ts`) | A barra, a ferramenta, o ganho e a gravação são os mesmos; só o sítio se mexe |
| A ferramenta é uma malha à parte, na mão, e só existe depois do primeiro golpe (`src/assets/tools.ts`) | A arma vive na malha do corpo. Encolhe-se o osso dela, e a ferramenta toma-lhe a direção |
| Metade do vidro a céu aberto é árvore, decidido pela posição (`sourceAt`) | Sem gastar sorte do gerador: nenhum mapa já desenhado mudou |
| Um esqueleto só para bichos de quatro patas (`assets/beast.ts`) | Medidas de pernas, pescoço e cauda, e o mesmo trote e galope. Cada bicho traz as suas peças |

## Decisões do pós-campanha

| Decisão | Porquê |
|---|---|
| Quando a história acaba, grava-se logo em Evenfall (`#settle`, em `game.ts`), antes do ecrã final | Quem fechava o jogo no ecrã da vitória voltava à última luta |
| O pó do tempo cobre os materiais que faltam, a 40 por tier (`billFor`, em `hero.ts`) | Numa campanha inteira sobravam mais de 160 mil, sem servirem para nada |
| Uma noite é uma receita feita da semente, da profundidade e das escolhas (`hourFrom`) | Guarda-se em meia dúzia de números e joga-se igual em qualquer lado |
| As regras tortas usam o mesmo `Rules` das masmorras; quatro pares não se podem juntar | Não há um segundo sistema, nem combinações impossíveis |
| O calendário sorteia a partir da data do computador | Sem servidor não há como impedir batota, e não há com quem competir: os recordes são só de quem joga |
| Contar outra vez usa outra gravação, com as mesmas pessoas e o mesmo Lucius | Ninguém perde a cidade que levou a história inteira a levantar |
| O diário só lê (`src/memoir.ts`, `src/honors.ts`) | Os feitos medem-se do que já está na gravação; nada precisa de se lembrar de os contar |
| As gravações têm versão e passos de migração (`STEPS` em `src/progress.ts`) | Uma gravação antiga abre sempre; antes de a mudar guarda-se uma cópia |
| Se o browser não deixar guardar, a gravação vale só para essa visita, e o título diz isso (`src/core/storage.ts`) | Dentro de outra página, ou numa janela privada, também se pode jogar |
| A gravação leva-se num ficheiro (`copyOfSaves` e `loadCopy`, em `src/progress.ts`) e volta pelo mesmo caminho que uma gravação antiga | São vinte horas, e um browser pode apagar o que guarda sem perguntar. Um ficheiro estragado não mexe em nada |
| Quem mostra o jogo dentro de outra página pode dar-lhe `handOver(nome, conteúdo)` para guardar ficheiros (`src/ui/files.ts`) | Numa moldura fechada o browser recusa descarregar sem dizer nada, e o jogo dizia que a cópia estava feita |

### O que foi pedido e onde está

O pedido *Ecos do Abismo* dava nomes de sistemas. Aproveitou-se o que servia ao jogo, com nomes dele:

| Pedido | No jogo | Módulo |
|---|---|---|
| Transição e fim da campanha | A manhã a seguir, e a conversa que abre as noites | `campaign/hours.ts`, `data/hours.json` |
| Masmorras de Eco, profundidade, modificadores, modos | The Unwritten Hours | `campaign/hours.ts` |
| Mestria | Years | `hero/years.ts`, `data/years.json` |
| Saque e forja do pós-jogo | Peças rachadas; reescrever um atributo | `hero/items.ts`, `hero/hero.ts` |
| Guardiões do mundo e boatos | Os que andam à solta | `campaign/notes.ts` |
| Contratos | The Board | `campaign/notes.ts` |
| Novo Jogo+ | Tell It Again | `campaign/telling.ts` |
| Desafios do dia e da semana | The Calendar | `campaign/calendar.ts` |
| Coleções, bestiário, feitos, títulos | The Journal | `memoir.ts`, `honors.ts`, `ui/folio/journal.ts` |
| Configuração central e proteção contra azar | Tudo em `src/data/`; à quarta noite seguida sem uma lendária, há uma (`prize.sure`) | `data/hours.json` |
| Persistência com versão | `VERSION` e `STEPS` | `progress.ts` |

Ficaram de fora consumíveis, criaturas invocadas, gemas e combinações de equipamento guardadas.

## Como se testa

1. **Unitários** (`npm test`): regras de combate, IA, colisões, controlos, poses dos modelos e um teste com entradas ao acaso.
2. **Equilíbrio** (`npm run balance`): perfis de jogador com tempo de reação, erro de pontaria e distrações. Procura-se que jogar melhor sofra menos dano e que nenhuma tática passiva seja fiável.
3. **Partida completa** (`npm run test:e2e`): a build final jogada no Chromium com eventos de rato, teclado e toque, sem erros na consola. Cada parte corre sozinha pelo nome; `depois` parte de uma gravação já acabada e passa pelo calendário, pelo diário e por contar outra vez.

4. **Cansaço** (`npm run fatigue`): quanto do tempo é luta, caminho repetido ou nada, e qual é a maior espera de cada paragem. `--so=iv-1,v-8` mede só essas.

Problemas que estes testes apanharam e que agora têm teste próprio: guardas presos contra a borda do vazio; cliques de movimento lidos da posição errada do cursor; espadas a atravessar o chão; os nomes do saque a empurrarem-se para sempre junto à borda do ecrã.

## Limitações conhecidas

- **Nunca foi jogado por pessoas do princípio ao fim.** As durações e o equilíbrio vêm de jogadores simulados.
- **O desempenho só foi medido com desenho por software**, sem placa gráfica, e nunca num telemóvel a sério. A qualidade baixa sozinha quando os fotogramas demoram.
- **O som foi verificado por medição** (níveis, cortes, vozes ao mesmo tempo) e não de ouvido.
- Nas noites mais fundas (20) um jogador simulado competente cai cerca de metade das vezes, e *Hold the Square* continua a ser o género mais fácil. O ponto certo só se acerta com gente a jogar.
- A gravação vive no browser. Limpar os dados do site apaga-a; só há cópia se quem joga a fizer, em *Settings → Save File*.

## Fases originais

O plano de cinco fases foi ultrapassado por pedidos feitos pelo caminho. O que existe está no [`README.md`](../README.md).

| Fase | Conteúdo | Estado |
|---|---|---|
| 1 — Protótipo jogável | Projeto, cenário, câmara, Lucius, movimento, colisões, ataque básico, um inimigo, vida e mana, interface básica | feita |
| 2 — Combate | Habilidades Q/W/E/R, cooldowns, IA, efeitos, áudio, três inimigos, primeiro boss | feita |
| 3 — Progressão | Experiência, níveis, loot, inventário, equipamento, rede | feita |
| 4 — Mundo e narrativa | Aldeia, zonas, NPCs, diálogos, missões, capítulos, crafting | feita |
| 5 — Polimento | Modelos definitivos, otimização, equilíbrio, guardar e carregar | em curso |
| Depois do pedido | Mapas abertos, segunda árvore, saque no chão, pós-campanha, diário | feita |
