# LUCIUS — Echoes of Time

RPG de ação isométrico 3D para o browser, single-player e offline. Three.js, TypeScript e Vite.

![Lucius na Rua dos Relojoeiros, com as áreas dos golpes de dois guardas marcadas no chão](docs/prototipo.jpg)

![Prólogo: Lucius aguenta a Fratura enquanto a cidade se apaga à sua volta](docs/prologo.jpg)

- **Visão do jogo:** [`GAME_DESIGN.md`](GAME_DESIGN.md)
- **Arquitetura, decisões e fases:** [`docs/PLANO_TECNICO.md`](docs/PLANO_TECNICO.md)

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
| Espaço | Botão de esquiva | Esquivar; gasta mana. No último instante, abranda o mundo |
| E | Botão de Rewind | Voltar ao lugar e à vida de há três segundos |
| Esc | Botão de pausa | Pausa; numa cutscene, saltar |
| M | — | Ligar e desligar o som |

Objetivo: derrotar os guardas e os arqueiros da Rua dos Relojoeiros e atravessar a Fratura. O prólogo dura 46 segundos e pode saltar-se; uma partida dura cerca de um minuto.

## Comandos

| Comando | O que faz |
|---|---|
| `npm run dev` | Servidor de desenvolvimento |
| `npm run build` | Verifica os tipos e gera `dist/` |
| `npm run preview` | Serve a build |
| `npm test` | Testes unitários (Node, sem browser) |
| `npm run balance` | Seis perfis de jogador simulado jogam a zona e sai uma tabela de equilíbrio |
| `npm run test:e2e` | Joga a build num Chromium verdadeiro, do título à vitória. `menus`, `cenas` ou `partidas` corre só um grupo. Precisa do Playwright (ver `tests/e2e/play.ts`) |

## Afinar o jogo

Os números estão em `src/data/` e não obrigam a mexer em código:

| Ficheiro | Conteúdo |
|---|---|
| `player.json` | Vida, mana, velocidade, esquiva, recuperação |
| `abilities.json` | Temporal Bolt: dano, cadência, alcance, abrandamento |
| `enemies.json` | Atributos e ataques dos inimigos |
| `zones/*.json` | Chão, obstáculos, inimigos e cenário da zona |
| `cutscenes/*.json` | Guiões das cutscenes: planos de câmara, legendas, luz, sons e o que Lucius faz |
| `audio.json` | Mistura dos sons e acordes da música |
| `view.json` | Câmara, imagem do título, níveis de qualidade, tremor e paragens de impacto |

Depois de mudar números de combate, corre `npm run balance`.

## Progresso

- [x] **Fase 1 — Protótipo jogável:** cenário, câmara isométrica, Lucius, movimento, colisões, ataque básico, esquiva, um inimigo com dois ataques, vida e mana, interface básica
- [x] **Pedidos depois da Fase 1:** Lucius, inimigos e cenário novos; esquiva perfeita; Rewind com eco; som e música; arqueiro; controlos táteis; menus, HUD e definições; cutscenes de abertura, da Fratura a abrir e da travessia
- [ ] Fase 2 — Combate: Q, W e R, terceiro inimigo, primeiro boss
- [ ] Fase 3 — Progressão: experiência, loot, inventário, rede temporal
- [ ] Fase 4 — Mundo e narrativa
- [ ] Fase 5 — Polimento

Ainda **não** existem: habilidades Q, W e R, experiência, loot, inventário, diálogos com escolhas nem guardar a campanha. Ficam guardados as definições e o melhor tempo.

## Créditos

Modelos, cenário, efeitos visuais e gravuras da interface são originais e gerados em código. A música é composta para o jogo e tocada com gravações reais da [VSCO 2: Community Edition](https://versilian-studios.com/vsco-community/), de Versilian Studios/Sam Gossner e Ivy Audio/Simon Dalzell (CC0), e do FluidR3, de Frank Wen (MIT). Os efeitos juntam o [SFX Kit by Wyzowl](https://github.com/wyzowl/sfx-kit) (CC0), a VSCO 2 e sons feitos em código. Detalhes em [docs/AUDIO.md](docs/AUDIO.md). Fontes: Grenze, Grenze Gotisch e Alegreya Sans, sob a SIL Open Font License 1.1 (licenças em `src/ui/fonts/`).

O jogo que estava antes neste repositório, *Sinos do Ossuário*, continua no ramo `claude/focused-gates-5oizrg`.
