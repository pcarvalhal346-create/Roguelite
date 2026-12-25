# Count to Four

RPG de ação isométrico 3D para o browser, single-player e offline. Three.js, TypeScript e Vite.

![Lucius a lutar com o holograma três segundos atrás, ligado a ele por um fio de tempo](docs/jogo.jpg)

![Prólogo: Lucius aguenta a Fratura enquanto a cidade se apaga à sua volta](docs/prologo.jpg)

- **Visão do jogo:** [`GAME_DESIGN.md`](GAME_DESIGN.md)
- **História, com o fim:** [`docs/HISTORIA.md`](docs/HISTORIA.md)
- **Arquitetura, decisões e fases:** [`docs/PLANO_TECNICO.md`](docs/PLANO_TECNICO.md)

![A mão fria: o outro Lucius estende a mão, na neve](docs/mao-fria.jpg)

![A Dry Dock, uma das sete masmorras](docs/masmorra.jpg)

## O que tem

- **Campanha** em oito capítulos e um prólogo, com 100 paragens de história, sete masmorras e oito guardiões.
- **Mapas abertos** em 90 dessas paragens: nevoeiro no mapa, ramos e voltas, o caminho por descobrir. O mundo é um só: da porta de Evenfall sai-se para um campo com uma estrada para cada região, as regiões tocam-se, e os desvios têm trilho; as Fraturas ficam para os guardiões e para os momentos fortes. Pelo meio há grutas, relógios de sol que apontam o caminho, ampulhetas com bênçãos, acontecimentos (ladrões, relógios amaldiçoados, caravanas, acampamentos, fendas), pedidos de quem ficou parado no tempo, quinze cenas que alguém deixou a meio, e placas no chão que rebentam com quem lá estiver.
- **Mapa do mundo** visto de cima, pintado pelo próprio jogo, com névoa por cima do que falta conhecer. Aproxima-se uma região e escolhe-se para onde ir.
- **Masmorras** debaixo de terra, em andares: paredes de rocha, escuridão, lanternas e cristais, eco e pingos de água. Cada uma tem as suas cores e o que lá nasce, e continua a descer depois do que a história pede.
- **Desvios:** nove sítios fora da história, cada um com um guardião e uma peça lendária.
- **Lucius:** ataque em cadência, Time Skip (que é a esquiva), Borrowed Time, Stasis, Time Collapse, e um Rewind com um holograma que o segue três segundos atrás. Uma segunda árvore dá doze habilidades de combate para os três lugares, cada uma com variantes e um ensaio ao lado antes de escolher.
- **Saque no chão**, com feixe e nome por raridade: cinco raridades, três conjuntos e 25 peças lendárias com desenho e regra próprios. Os inimigos mais velhos trazem um de nove dons.
- **29 inimigos e 17 guardiões**, com caras novas em cada capítulo e golpes próprios.
- **Três dificuldades**, que se trocam a qualquer momento nas definições. Só mudam os inimigos: a história e o final são os mesmos.
- **A mão fria:** a partir do fim do capítulo V, uma transformação que muda o corpo, as habilidades e as cores do mundo, e que tem um preço.
- **Progressão:** 40 níveis, uma rede de 66 nós com três caminhos para o mesmo Chronomancer, quatro armas, oito tiers, cinco raridades, recolha com ferramentas (minério, árvores, fio, tosquia), quatro ofícios que se aprendem a fazer, e fabrico.
- **Evenfall:** uma cidade que volta casa a casa, com 32 promessas aos residentes, 24 obras para a reconstruir, e gente encontrada pelo caminho que se pode mandar para lá.
- **Depois do fim:** as *Unwritten Hours* (seis géneros de noite, vinte profundidades, regras que se juntam), os *Years* (mestria depois do nível 40), o quadro de pedidos da praça, guardiões à solta, o calendário com a página do dia e a da semana, e *Tell It Again*, a história outra vez, mais difícil, numa gravação à parte.
- **Diário** com inimigos, guardiões, lendárias, coisas encontradas e 33 feitos, que dão nomes e cores para a capa. Nenhum torna Lucius mais forte.
- **Gravação** no browser, a cada sala, e num ficheiro que se leva para outro aparelho (*Settings → Save File*).
- **O jogo fala inglês americano.** O código e a documentação estão em português.

## Jogar

Precisa de Node.js 22.18 ou mais recente. Joga-se com rato e teclado ou num telemóvel, de pé ou deitado.

```bash
npm install
npm run dev        # abre o endereço indicado, normalmente http://localhost:5173
```

| Computador | Telemóvel | Ação |
|---|---|---|
| Botão direito | Polegar à esquerda e arrastar | Mover |
| Botão esquerdo | Botão de ataque (arrastar para mirar) | Atacar; manter premido repete |
| Espaço | Botão do Time Skip | Saltar no tempo para fugir; gasta mana. No último instante, abranda o mundo |
| E | Botão de Rewind | Voltar ao lugar e à vida de há três segundos |
| Q · W · R | Um botão por habilidade | Borrowed Time, Stasis e Time Collapse, à medida que se recordam |
| T | Botão da mão | Dar a mão, e largá-la (do capítulo VI em diante) |
| I · C · K · O · N · B · J | Botão da bolsa | Caderno: equipamento, rede, habilidades, oficina, mapa, cidade e diário |
| F | Botão ao pé da coisa | Abrir, descer, falar, dar corda: o que estiver à mão |
| H | Botão com o veado | Ao ar livre e fora de combate: chama Tock, monta, ou desce |
| Tab, ou clicar no mapa pequeno | Tocar no mapa pequeno | A zona inteira: onde se está, o que já se viu, e a preto o que falta explorar. O jogo espera |
| G | Botão *Equip* no aviso de saque | Vestir logo uma peça melhor, sem abrir o caderno |
| F · G | Botões na conversa | Em Evenfall: ver o que oferecem, ouvir o que pedem |
| Esc | Botão de pausa | Pausa; numa cutscene, saltar |
| M | — | Ligar e desligar o som |

O jogo guarda sozinho, neste browser.

## Quanto dura

Medido com jogadores simulados, que nunca hesitam, nunca se perdem nos menus e não leem nada (`npm run journey`):

| | Tempo dos simulados |
|---|---|
| As 100 paragens da história, a explorar o que veem | 8,6 h (competente) a 11,8 h (principiante) |
| Os 9 desvios e as 32 promessas (`--a-volta`) | 2,5 h |
| Cutscenes | 18 min |
| Ler o que as pessoas dizem | cerca de 1 h 40 min |

Uma pessoa demora mais do que isto a escolher o caminho, a comparar peças e a passar pela cidade entre etapas. Com metade a mais no jogo, e as passagens pela cidade, a conta dá **perto de 20 horas para quem faz tudo até ao fim, e umas 15 para quem só segue a história**. É uma estimativa: ainda ninguém o jogou inteiro com um cronómetro na mão.

O que há depois do fim não tem duração: uma noite leva de 2 a 7 minutos, e há sempre outra.

## Comandos

| Comando | O que faz |
|---|---|
| `npm run dev` | Servidor de desenvolvimento |
| `npm run build` | Verifica os tipos e gera `dist/` |
| `npm run preview` | Serve a build |
| `npm test` | Testes unitários (Node, sem browser) |
| `npm run balance` | Seis perfis de jogador simulado jogam a zona e sai uma tabela de equilíbrio |
| `npm run journey -- competente 1 --amostra=6` | Um perfil joga a campanha e sai o tempo, as mortes e os níveis por capítulo. `--a-volta` joga só os desvios e as promessas |
| `node tests/balance/hours.ts competente fundo=1,10` | As noites, por profundidade e género |
| `node tests/balance/arts.ts` | As doze habilidades, umas contra as outras |
| `node tests/balance/builds.ts minutos=5 fundo=20` | O Lucius mais partido do jogo: inventa centenas de nível 40 e cruza os melhores |
| `npm run test:e2e` | Joga a build num Chromium verdadeiro. `menus`, `habilidades`, `equipamento`, `noites`, `depois`, `cenas`, `quieto`, `passagem`, `dedos`, `sons`, `partida-<sítio>` ou `toque-<sítio>` corre só esse grupo. Precisa do Playwright (ver `tests/e2e/play.ts`) |

## Afinar o jogo

Os números e os textos estão em `src/data/` e não obrigam a mexer em código:

| Ficheiro | Conteúdo |
|---|---|
| `player.json` · `abilities.json` | Lucius, a mão fria e as habilidades |
| `difficulty.json` | Quanto dói, quantos atacam e a que ritmo, em cada dificuldade |
| `enemies.json` | Atributos e ataques dos 25 inimigos e 17 guardiões |
| `campaign.json` · `zones/*.json` | Capítulos, paragens, desvios e as zonas feitas à mão |
| `hero.json` · `weave.json` · `items.json` | Níveis, rede e equipamento |
| `evenfall.json` · `promises.json` | Cidade, residentes, obras e promessas |
| `arts.json` · `rehearsals.json` | As doze habilidades, as variantes e o ensaio de cada uma |
| `gifts.json` · `relics.json` | Dons dos inimigos; relíquias e o que as lendárias mudam |
| `errands.json` · `favors.json` · `happenings.json` · `hollows.json` · `roadside.json` | O que há nos mapas: pedidos, acontecimentos, grutas, cenas e placas |
| `hours.json` · `years.json` · `notes.json` · `calendar.json` · `telling.json` | Depois do fim: noites, mestria, quadro, calendário e contar outra vez |
| `journal.json` | Bestiário, feitos, nomes e cores da capa |
| `scenes.json` · `cutscenes/*.json` | Que cena toca onde, e os guiões |
| `whispers.json` · `cold.json` | O que Lucius pensa alto, e o que a voz fria lhe diz |
| `audio.json` · `view.json` | Mistura e música; câmara, qualidade e impacto |

Depois de mudar números de combate, corre `npm run balance` e `npm run journey`.

## Créditos

Um jogo de **KarVa**.

Modelos, cenário, efeitos visuais e gravuras da interface são originais e gerados em código. A música é composta para o jogo e tocada com gravações reais da [VSCO 2: Community Edition](https://versilian-studios.com/vsco-community/), de Versilian Studios/Sam Gossner e Ivy Audio/Simon Dalzell (CC0), e do FluidR3, de Frank Wen (MIT). Os efeitos juntam o [SFX Kit by Wyzowl](https://github.com/wyzowl/sfx-kit) (CC0), a VSCO 2, amostras do Freesound que vêm com o Sonic Pi (CC0), o [Oculus Audio Pack 01](https://developers.meta.com/vr/downloads/package/oculus-audio-pack-1/), de Oculus VR, LLC ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/); cortado, afinado e misturado), e sons feitos em código. Detalhes em [docs/AUDIO.md](docs/AUDIO.md). Fontes: Grenze, Grenze Gotisch e Alegreya Sans, sob a SIL Open Font License 1.1 (licenças em `src/ui/fonts/`). Os nomes e os textos das licenças vão dentro do jogo, em Settings › Credits (`src/ui/credits.ts`).

O jogo que estava antes neste repositório, *Sinos do Ossuário*, continua no ramo `claude/focused-gates-5oizrg`.
