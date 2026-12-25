# Count to Four · Documento de design

> *Simple systems. Deep combat. Meaningful loot. An unforgettable story.*

Este documento guarda a visão do jogo. Muda quando a visão muda, não quando o código muda.
O **como** está em [`docs/PLANO_TECNICO.md`](docs/PLANO_TECNICO.md); o **estado atual** está no [`README.md`](README.md).

## 1. O que é

RPG de ação isométrico 3D, single-player e offline, no browser. Junta:

- combate estratégico em tempo real;
- loot e progressão de ARPG;
- uma rede de progressão de habilidades e atributos;
- mapas abertos onde se procura o caminho e se encontra o que ninguém mandou procurar;
- uma campanha com princípio, meio e fim, uma cidade para reconstruir à volta dela, e razões para voltar depois do fim.

**Prioridade absoluta:** simplicidade, diversão, fluidez do combate e qualidade da experiência. Quando houver conflito entre ter mais funcionalidades e jogar melhor, ganha o jogar melhor.

Albion Online, Diablo, Final Fantasy X e Black Clover são referências conceptuais. Personagens, mapas, interfaces, sons e assets são originais.

## 2. História

Lucius é um mago do tempo e o único que se lembra de Evenfall, a cidade que desapareceu da própria história. Só consegue voltar três segundos atrás. O jogo é descobrir porquê.

A história inteira, com o fim, está em [`docs/HISTORIA.md`](docs/HISTORIA.md). **A magia temporal é a identidade do jogo**, na história e nas mecânicas: cada regra do combate quer dizer alguma coisa.

| Mecânica | O que quer dizer |
|---|---|
| O holograma três segundos atrás, com a mão aberta | Alguém que ele se esqueceu de levar |
| O fio que o liga ao holograma | O que ainda o prende àquela noite |
| O Rewind | O que ele fez vezes demais naquela noite |
| *Count to four*, que é o nome do jogo | O segundo que ele nunca deixou passar |
| Os quatro riscos do logótipo: três dados, e o quarto é a Fratura | O que ele conta, e onde pára |
| A mão fria | A parte dele que nunca largou |

### Cutscenes

A história conta-se em cenas curtas feitas com o próprio jogo, com poucas palavras e sempre saltáveis. O tom é o de um bom anime: um silêncio antes da frase que dói, um plano das mãos em vez de uma explicação, vento, neve e papéis. Nenhuma cena copia outra obra.

## 3. Direção artística

- Isométrico 3D com câmara ortográfica; fantasia medieval pintada à mão: volumes simples, sombra macia, pinceladas na pedra e no pano, contorno fino da cor da própria peça e nunca preto.
- **Uma cor forte por região**, limpa e reconhecível à primeira: o verde da floresta com copas de outono, o verde-água das terras altas, a costa de palmeiras e água turquesa, a estepe dourada de rocha vermelha, a neve de sombras azuis, o violeta da feira. Sol quente, sombras compridas, névoa violeta ao longe. Onde o chão é dourado, os avisos de perigo passam a carmim, para se lerem.
- **Personagens:** proporções de herói, rosto esculpido, roupa em camadas com debrum, cinto largo, ombreiras, punhos e botas pesadas. Os homens são largos; as mulheres são esguias, de cintura fina e pernas longas, sempre vestidas para o que fazem; as crianças são pequenas e de cabeça maior. O desenho é nosso: nenhuma personagem reproduz outra.
- **Lucius:** magro, cabelo dourado com uma madeixa branca, um olho azul e outro amarelo, capa violeta, gola de pelo e um mostrador partido às costas.
- **Linguagem de cor:** azul, violeta e dourado pertencem ao tempo e a Lucius. Vermelho-alaranjado pertence só ao perigo. Se está quente no chão, sai de lá.
- **Motivo visual:** o mostrador de relógio partido. Aparece nas costas de Lucius, no HUD, nos impactos e na Fratura.
- **O mundo:** campos abertos entre serras em degraus, vales, lagos e praias. As serras nunca tapam o que se pisa. Só paira no vazio o que o tempo arrancou: a rua do princípio e o Paradoxo.
- **A cidade antes:** noite azul, janelas acesas e um relógio em cada casa. Só se vê nas cutscenes, para fazer falta.
- **Interface:** folha de pergaminho em moldura de latão. No jogo, retrato com vida e mana no topo, as habilidades num friso ao fundo, e o mapa com uma placa a dizer onde se está. No caderno, cada peça é um quadrado com a cor da raridade, o tier e a quantidade. Grenze para títulos, Alegreya Sans para texto.
- **Som:** o tempo e Lucius soam a cristal, sinos e relógio; o perigo soa a ferro, madeira e ondas ásperas.

## 4. Controlos

| Entrada | Ação |
|---|---|
| Botão direito | Mover (clicar ou manter premido) |
| Botão esquerdo | Ataque básico |
| Espaço | Time Skip: a esquiva |
| Q · W · E · R | Habilidades |
| T | Dar a mão, e largá-la |
| I · C · K · O · N · B · J | Caderno: equipamento, rede, habilidades, oficina, mapa, cidade e diário |
| Tab, ou clicar no mapa pequeno | A zona inteira, com o que falta explorar a preto. O jogo espera |
| F | Mexer no que está à mão: arca, gruta, relógio, pessoa |
| F · G | Falar com os residentes |
| Esc | Pausa; numa cutscene, saltar |
| M | Som |

Num telemóvel: manípulo à esquerda, botões à direita, mira automática que se corrige a arrastar.

## 5. Combate

Recompensa posicionamento, timing e uso estratégico das habilidades, não só os atributos do equipamento.

Pilares:

1. **Tudo o que magoa avisa primeiro.** Os ataques fortes mostram a área e o tempo que falta.
2. **Atacar tem um preço.** Disparar abranda Lucius; quem dispara sem parar é apanhado.
3. **O cenário é uma arma.** Pilares travam projéteis e investidas; as placas no chão rebentam com quem lá estiver, amigo ou não.
4. **A mana paga a sobrevivência.** Acertar recupera mana; fugir gasta-a.

### Habilidades de Lucius

| Habilidade | Tecla | Efeito |
|---|---|---|
| Temporal Bolt | Botão esquerdo | Projétil de energia temporal |
| Time Skip | Espaço | A esquiva: um teletransporte curto, que passa por flechas, muros e vãos |
| Borrowed Time | Q | Marca todos os inimigos de uma área. Parte do dano que sofrem fica guardada no relógio por cima deles e cai de uma vez no fim do prazo. Quem ficar abaixo do limiar de vida morre aí |
| Stasis | W | Área que para tudo no tempo durante três segundos, guardiões incluídos. O prazo do Borrowed Time também para |
| Rewind | E | Repõe a posição e a vida de há três segundos; não repõe mana, itens nem cooldowns. Um fio liga Lucius ao holograma pelo caminho que ele fez, azul nele e dourado lá atrás, com uma marca por segundo |
| Time Collapse | R | Explosão temporal com dano em área |

Todas são configuráveis por dados, sem tocar na lógica principal.

O conjunto lê-se numa frase: Espaço foge, Q marca, W para, E volta atrás, R junta e rebenta. A combinação que o jogo ensina é Q, W, bater, e deixar o prazo acabar.

### A segunda árvore

Q, W e R são lugares, não habilidades. Doze habilidades de combate cabem neles, quatro por caminho, e cada uma tem duas variantes que lhe mudam a regra (nunca só os números). Aprendem-se com lições que os níveis e a história dão. Ao lado de cada uma há um **ensaio**: Lucius usa-a ali mesmo, contra bonecos, antes de se escolher. O Time Skip e o Rewind não se trocam: são quem ele é.

### Dificuldade

| | Dano em Lucius | Quantos atacam ao mesmo tempo | Ritmo dos ataques |
|---|---|---|---|
| Gentle | × 0,55 | menos um (nunca zero) | × 0,75 |
| Steady | × 1 | o da zona | × 1 |
| Merciless | × 2,2 | mais dois | × 2 |

Medido em 19 sítios (guardiões e algumas etapas) com jogadores simulados:

| | Principiante | Competente | Golpe mais forte |
|---|---|---|---|
| Gentle | nunca cai; no pior de cada quatro sítios fica com 48% da vida | nunca cai | 10% da vida |
| Steady | nunca cai, mas fica por um fio | nunca cai; costuma descer aos 83% | 17% da vida |
| Merciless | cai em 10 | cai em 1 | 42% da vida |

Muda-se nas definições, mesmo a meio de um combate, e quem cai três vezes seguidas no mesmo sítio pode baixá-la ali, com um toque. Na mais branda, cada queda torna a tentativa seguinte mais fácil. **O final não depende dela:** esconder o fim de uma história sobre um pai e uma filha atrás de reflexos castigava quem quer é saber como acaba. O final mais completo é de quem encontra os 21 pássaros de papel, em qualquer dificuldade: ganha-se a procurar, que é o que a história pede.

### A mão fria

A transformação de Lucius. Aceita-a no fim do capítulo V, logo depois de se lembrar do nome da filha.

- **Enche-se a combater:** acertar, levar pancada e esquivar no último instante. Cheia, dá-se com T.
- **Muda-lhe o corpo:** cabelo branco solto, olhos acesos sem íris, fendas na cara, uma garra de ponteiros no braço esquerdo, capa rasgada e o relógio das costas partido. A arma continua a ser a dele. O mundo perde a cor, menos o que pode magoar.
- **Durante doze segundos:** as habilidades ficam mais fortes e baratas, o dano que sofre baixa, e o holograma passa para a frente e chega primeiro aos inimigos.
- **O preço:** não há Rewind nem vida a voltar. Quem larga a tempo, por escolha, recupera logo o Rewind; quem fica até ao fim espera a recarga toda.
- **Contra o Pai** não serve: a mão é dele, e bater-lhe assim cura-o. É preciso largá-la.
- **Depois do Pai** a mão aquece: o mesmo poder, com outro corpo, de luz.

É uma escolha em cada combate, e a história diz a mesma coisa que a regra: agarrar com força funciona, até ser a única coisa que se faz.

### Inimigos

29 tipos, que entram por capítulos (há sempre caras novas em cada um), e 17 guardiões com fases próprias. Cada tipo tem corpo, golpes, voz e nota no diário, e faz uma coisa que os outros não fazem, para que juntá-los seja um problema novo.

Os mais velhos de cada grupo trazem **dons**, nove ao todo (escudo, pressa, regeneração, salto, invocação, aura, explosão…). Cada dom vê-se no corpo antes de se sentir, e da primeira vez Lucius diz para que serve.

### Masmorras

Uma por capítulo, do I ao VII, por baixo do sítio onde a história vai. São cavernas: rocha a toda a volta, escuro para lá dela, e a luz que Lucius leva ao peito. A história pede cinco andares; depois disso desce-se até onde se aguentar. Quem cai perde metade do que lá apanhou. Antes de descer podem juntar-se paradoxos: regras tortas que dificultam e pagam mais.

### Placas no chão

A partir do nível 6 há placas de latão nas clareiras onde se luta. Quem as pisa tem menos de um segundo para sair do círculo; quem lá ficar, seja quem for, leva com ele. Tiram um terço da vida a um inimigo comum e muito pouco a um guardião. Vêem-se sempre, passam-se por cima com o Time Skip e voltam a armar-se: são para usar, não para castigar.

## 6. Explorar

Noventa das cem paragens são mapas abertos. **Em terra firme são campos:** anda-se para qualquer lado, e o que se atravessa no caminho são lagos e penedos, não o vazio. As estradas são trilhos de terra que levam a quem lá vive. O mapa pequeno começa vazio e desenha-se por onde Lucius passa; o caminho para a etapa seguinte está por descobrir. Na folha grande vê-se a forma da zona toda: a claro o que se conhece, a preto o que falta, com a percentagem explorada e uma legenda. A Fratura, as grutas e os baús só lá aparecem depois de vistos.

**O mundo é um só, e o mostrador é o mapa dele.** Evenfall está no meio, com a muralha à vista. À volta dela fica *The Long Green*, um campo sem inimigos com um lago, e de lá sai uma estrada para cada uma das seis primeiras regiões, cada uma na sua hora. Os desvios têm um trilho no mapa de onde partem, e onde uma região acaba há um portão para a seguinte: vai-se de qualquer sítio a qualquer outro a andar. Quem já acabou um mapa atravessa-o sem ter de o limpar outra vez; só não se sai a meio de uma luta. Ao Paradoxo e à última noite só se chega por uma Fratura. O que se apanhou no campo torna a crescer quando se faz caminho.

Dentro de um capítulo passa-se de um mapa para o outro **a pé**, por um portão ou uma escada, e pode voltar-se atrás: o que ficou feito, feito está. As Fraturas ficam para os guardiões, para o fim dos capítulos e para os momentos em que a história se rasga. Sem inimigos por perto, a passada de Lucius alarga-se.

- **O que ajuda:** relógios de sol cuja sombra aponta para a Fratura; ampulhetas que se viram uma vez e dão uma bênção.
- **O que não se repete:** depois de o mapa ficar vazio, ninguém o atravessa outra vez a pé. O tempo dobra-se, e abre-se uma passagem para a saída já conhecida, ou para quem fez um pedido. Quem quiser passear passeia.
- **O que se encontra:** grutas com guardião e arca no fundo, ladrões que fogem com o saque, relógios amaldiçoados, caravanas atacadas, acampamentos a dormir, fendas que é preciso aguentar.
- **Como se sai de uma gruta:** não há saída no mapa. Quando já não sobra nenhum inimigo nem nenhuma arca, aparece em baixo *Tap Here to Leave the Dungeon* (ou *Click*), e sai-se de onde se estiver. Até lá, a lista diz o que falta e a seta aponta para lá. Quem quiser desistir sobe pela escada por onde entrou. O último andar de uma masmorra e de uma descida tem o mesmo botão.
- **Quem se encontra:** gente parada no tempo que pede uma coisa — vencer alguém, encontrar, proteger, seguir um rasto, dar corda a três molas. Metade das vezes a despedida é uma escolha, e quem for para Evenfall fica lá.
- **O que se vê:** cenas que alguém deixou a meio, nos recantos. Um tabuleiro de xadrez a uma jogada do fim, três pratos e um lambido, uma porta sem casa com os sapatos à entrada. Lucius diz uma frase, uma vez, e fica no diário.

Nada disto é preciso para seguir a história, e nada abranda quem não quer parar. Cada etapa tem a sua hora, o seu tempo e a sua luz.

**Recolher.** Quem para ao pé de um sítio de recolha pega na ferramenta certa e dá golpes que se veem; aos pés dele aparece o nome, o ofício e uma barra com um traço por golpe. Sair a meio perde só o golpe que ia no ar. Lutar, chamar Tock ou andar larga a ferramenta.

| Sítio | Ferramenta | Dá |
|---|---|---|
| Clockwork Vein, um relógio enterrado na pedra | Picareta | Metal |
| Stillglass, cristais | Picareta | Glass |
| Glasswood, uma árvore de folhas de vidro (tomba, e fica o cepo) | Machado | Glass |
| Threadbloom, uma planta que dá novelos | Foice | Thread |
| Woolback, uma ovelha | Tesoura | Thread |
| Brasshorn, um veado de hastes de latão, que voltam a nascer | Tesoura | Metal |

As matérias continuam a ser três: o que muda é o que se faz para as ter. Cada ofício aprende-se a fazer (Mining, Woodcutting, Reaping, Shearing, até ao nível 10): cada nível dá 7% de pressa e 6% de sorte de trazer o dobro.

**Os bichos não se matam.** Fogem de quem corre para eles, mais ainda de quem vai montado, e não ligam a quem está parado. As ovelhas cansam-se em dois segundos; os veados são mais rápidos do que Lucius: persegue-se com paciência, ou montado, ou para-se-lhes o tempo com Stasis. Tosquiados, perdem o medo. Depois do capítulo V, Lucius lembra-se dos nomes que Wren lhes dava. O campo volta a encher-se sempre que se acaba um sítio qualquer.

**Tock, o veado de relojoaria.** Conhece-se assim que Evenfall abre, e chama-se com um botão. Vem a galope de trás de Lucius em 0,9 s, a andar devagar entretanto, e leva-o a quase o dobro da velocidade (×1,95; a passada larga a pé dá ×1,32). É para ir longe, não para lutar: um golpe dado ou levado, a esquiva, uma habilidade ou o Rewind apeiam-no, e o gesto sai no mesmo instante. Só vem onde há céu: em Evenfall, no campo e nos mapas abertos; em grutas, masmorras, à frente de guardiões, a contrarrelógio e nas noites depois do fim vai-se a pé. Quem atravessa de um mapa para o outro montado, montado chega. Lucius não sabe porque é que o veado o conhece; depois do capítulo V lembra-se: *"She wanted a deer that wouldn’t run away from her. So I built one."*

## 7. Progressão

- Nível máximo 40; experiência por combate, recolha e zonas acabadas; pontos para a rede; subir de nível cura.
- **A Rede** tem 66 nós à volta de um mostrador, em três caminhos que se podem misturar. **Lucius é sempre um Chronomancer, e não há outra classe:** o que muda é por onde vai.
  - **Instant** — estilhaços, velocidade e o instante exato;
  - **Vigil** — aguentar, recuperar e voltar;
  - **Paradox** — habilidades, truques e tempo emprestado.
- Os nós grandes mudam regras; os pequenos dão atributos. Pode refazer-se.

## 8. Equipamento, fabrico e cidade

- Oito tiers, do estanho à luz de estrelas; cinco raridades: comum, incomum, raro, épico, lendário.
- Quatro armas com cadências diferentes. **A arma, o casaco, o capuz e as botas veem-se em Lucius.**
- Materiais recolhem-se pelo caminho, e servem para fabricar, melhorar e reconstruir. Nada obriga a repetir zonas: quem segue a história chega sempre com o nível certo.
- O saque cai no chão, com um feixe da cor da raridade e o nome por cima. Compara-se ali mesmo com o que se traz vestido, e o que não presta pode desfazer-se ao apanhar.
- **Conjuntos** (três) e **25 peças lendárias**, cada uma com o seu desenho e uma regra que pede outra maneira de jogar. As dos guardiões estão nos nove desvios, fora da história.
- Na oficina também se reescreve um atributo de uma peça. As peças **rachadas**, das noites fundas, são mais fortes e trazem um atributo a mais, com um defeito à vista: ou se vive com ele, ou se conserta e se perde o que dava.
- **Evenfall** volta casa a casa. Cada residente tem uma história em quatro episódios (promessas) e três obras; ambas dão vantagens que ficam.

## 9. Depois do fim

A história acaba. O que fica por fazer tem uma razão para existir: **de cada vez que Lucius voltou atrás, deixou uma noite a meio**, com alguém lá dentro. Foram onze mil, mais as que o jogador gastou — e o capítulo VII mostra essa conta, a giz, na parede.

| Sistema | O que é |
|---|---|
| **The Unwritten Hours** | Noites por acabar, com semente, seis géneros e vinte profundidades. Mais fundo há mais regras tortas, que se juntam, mais dons e melhor saque |
| **Years** | Depois do nível 40, a experiência dá anos, gastos em seis virtudes com rendimento a cair |
| **The Board** | Três papéis na praça. Um é sempre um boato: um guardião à solta num sítio da história |
| **The Calendar** | Uma noite igual para quem a abrir no mesmo dia, e outra para a semana. Os recordes ficam neste computador |
| **Tell It Again** | Tick pede a história outra vez, com guardas maiores, e muda uma coisa por capítulo. Guarda-se à parte |
| **The Journal** | O que se conheceu, encontrou e fez. Os feitos dão nomes e cores para a capa, e mais nada |

Nada se perde por faltar um dia: a página do dia dá as mesmas coisas que uma noite qualquer, mais um carimbo.

## 10. Interface

**O mapa do mundo** vê-se de cima, pintado: um continente com as cores de cada região, serras, matas, o que se reconhece ao longe em cada uma, as estradas já andadas a cheio e as outras a tracejado. O que falta conhecer está debaixo de névoa. Toca-se numa hora para aproximar a região, e num ponto da estrada para o escolher; um alfinete azul diz onde se está. As janelas da cidade acendem-se com as casas reconstruídas. As horas do fim ficam no mar.

Retrato com vida, mana, experiência e nível; medalhões das habilidades; um mapa no canto com o nome do sítio; um caderno com equipamento, rede, habilidades, oficina, mapa, cidade e diário, conversas, pausa, definições, guardar e continuar. Consistente, legível, e sem ocupar ecrã de que o combate precisa.

## 11. Fora do âmbito

Servidores, bases de dados externas, autenticação, funcionalidades online, profissões, mercados, e repetir zonas por obrigação.

Do que foi proposto a meio do caminho, ficou de fora de propósito: machados, arcos e escudos (Lucius luta com ponteiros), uma raridade acima da lendária, gemas e encaixes, consumíveis, criaturas invocadas, e guardar várias combinações de equipamento com nome. Cada um pedia mais ecrã do que dava de jogo.
