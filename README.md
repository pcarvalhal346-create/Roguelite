# LUCIUS — Echoes of Time

RPG de ação isométrico 3D para o browser, single-player e offline. Three.js, TypeScript e Vite.

![Lucius na Rua dos Relojoeiros, com as áreas dos golpes de dois guardas marcadas no chão](docs/prototipo.jpg)

![Prólogo: Lucius aguenta a Fratura enquanto a cidade se apaga à sua volta](docs/prologo.jpg)

- **Visão do jogo:** [`GAME_DESIGN.md`](GAME_DESIGN.md)
- **História, com o fim:** [`docs/HISTORIA.md`](docs/HISTORIA.md)
- **Arquitetura, decisões e fases:** [`docs/PLANO_TECNICO.md`](docs/PLANO_TECNICO.md)

![A mão fria: o outro Lucius estende a mão, na neve](docs/mao-fria.jpg)

![A Dry Dock, uma das sete masmorras](docs/masmorra.jpg)

## O que tem

- **Campanha** em oito capítulos e um prólogo, com 100 paragens de história, sete masmorras e oito guardiões.
- **Masmorras** debaixo de terra, em andares: paredes de rocha, escuridão, lanternas e cristais, eco e pingos de água. Cada uma tem as suas cores e o que lá nasce, e continua a descer depois do que a história pede.
- **Desvios:** nove sítios fora da história, cada um com um guardião e uma peça lendária.
- **Lucius:** ataque em cadência, Time Skip (que é a esquiva), Borrowed Time, Stasis, Time Collapse, e um Rewind com um holograma que o segue três segundos atrás.
- **Três dificuldades**, que se trocam a qualquer momento nas definições. Só mudam os inimigos: a história e o final são os mesmos.
- **A mão fria:** a partir do fim do capítulo V, uma transformação que muda o corpo, as habilidades e as cores do mundo, e que tem um preço.
- **Progressão:** 40 níveis, uma rede de 66 nós com três classes, quatro armas, oito tiers, cinco raridades, recolha e fabrico.
- **Evenfall:** uma cidade que volta casa a casa, com 32 promessas aos residentes e 24 obras para a reconstruir.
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
| I · C · O · N · B | Botão da bolsa | Caderno: equipamento, rede, oficina, mapa e cidade |
| F | Botão ao pé da arca | Abrir a arca que está à mão |
| F · G | Botões na conversa | Em Evenfall: ver o que oferecem, ouvir o que pedem |
| Esc | Botão de pausa | Pausa; numa cutscene, saltar |
| M | — | Ligar e desligar o som |

O jogo guarda sozinho, neste browser.

## Quanto dura

Medido com jogadores simulados que jogam a campanha do princípio ao fim (`npm run journey`): um jogador competente demora **cerca de 9 horas de combate e caminho** só na estrada da história. As cutscenes, as conversas, os menus, as promessas, os desvios, as obras e as masmorras mais fundas somam-se a isso. São estimativas de simulação; ainda ninguém o jogou inteiro com um cronómetro na mão.

## Comandos

| Comando | O que faz |
|---|---|
| `npm run dev` | Servidor de desenvolvimento |
| `npm run build` | Verifica os tipos e gera `dist/` |
| `npm run preview` | Serve a build |
| `npm test` | Testes unitários (Node, sem browser) |
| `npm run balance` | Seis perfis de jogador simulado jogam a zona e sai uma tabela de equilíbrio |
| `npm run journey -- competente 1 --amostra=6` | Um perfil joga a campanha e sai o tempo, as mortes e os níveis por capítulo |
| `npm run test:e2e` | Joga a build num Chromium verdadeiro. `menus`, `cenas`, `quieto`, `sons`, `partida` ou `toque` corre só esse grupo. Precisa do Playwright (ver `tests/e2e/play.ts`) |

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
| `scenes.json` · `cutscenes/*.json` | Que cena toca onde, e os guiões |
| `whispers.json` · `cold.json` | O que Lucius pensa alto, e o que a voz fria lhe diz |
| `audio.json` · `view.json` | Mistura e música; câmara, qualidade e impacto |

Depois de mudar números de combate, corre `npm run balance` e `npm run journey`.

## Créditos

Modelos, cenário, efeitos visuais e gravuras da interface são originais e gerados em código. A música é composta para o jogo e tocada com gravações reais da [VSCO 2: Community Edition](https://versilian-studios.com/vsco-community/), de Versilian Studios/Sam Gossner e Ivy Audio/Simon Dalzell (CC0), e do FluidR3, de Frank Wen (MIT). Os efeitos juntam o [SFX Kit by Wyzowl](https://github.com/wyzowl/sfx-kit) (CC0), a VSCO 2 e sons feitos em código. Detalhes em [docs/AUDIO.md](docs/AUDIO.md). Fontes: Grenze, Grenze Gotisch e Alegreya Sans, sob a SIL Open Font License 1.1 (licenças em `src/ui/fonts/`). Os nomes e os textos das licenças vão dentro do jogo, em Settings › Credits (`src/ui/credits.ts`).

O jogo que estava antes neste repositório, *Sinos do Ossuário*, continua no ramo `claude/focused-gates-5oizrg`.
