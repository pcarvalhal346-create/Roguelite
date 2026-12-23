# LUCIUS — Echoes of Time

RPG de ação isométrico 3D para o browser, single-player e offline. Three.js, TypeScript e Vite.

![Lucius a sair do caminho de uma investida, com quatro Guardas Esquecidos à frente da Fratura](docs/prototipo.jpg)

- **Visão do jogo:** [`GAME_DESIGN.md`](GAME_DESIGN.md)
- **Arquitetura, decisões e fases:** [`docs/PLANO_TECNICO.md`](docs/PLANO_TECNICO.md)

## Jogar

Precisa de Node.js 22.18 ou mais recente, rato e teclado.

```bash
npm install
npm run dev        # abre o endereço indicado, normalmente http://localhost:5173
```

| Entrada | Ação |
|---|---|
| Botão direito | Mover (clicar ou manter premido) |
| Botão esquerdo | Atacar (manter premido repete) |
| Espaço | Esquivar na direção do cursor; gasta mana |
| Esc | Pausa |

Objetivo: derrotar os sete Guardas Esquecidos e atravessar a Fratura. Uma partida dura cerca de um minuto.

## Comandos

| Comando | O que faz |
|---|---|
| `npm run dev` | Servidor de desenvolvimento |
| `npm run build` | Verifica os tipos e gera `dist/` |
| `npm run preview` | Serve a build |
| `npm test` | Testes unitários (Node, sem browser) |
| `npm run balance` | Seis perfis de jogador simulado jogam a zona e sai uma tabela de equilíbrio |
| `npm run test:e2e` | Joga a build num Chromium verdadeiro, do título à vitória. Precisa do Playwright (ver `tests/e2e/play.ts`) |

## Afinar o jogo

Os números estão em `src/data/` e não obrigam a mexer em código:

| Ficheiro | Conteúdo |
|---|---|
| `player.json` | Vida, mana, velocidade, esquiva, recuperação |
| `abilities.json` | Temporal Bolt: dano, cadência, alcance, abrandamento |
| `enemies.json` | Atributos e ataques dos inimigos |
| `zone-fracture.json` | Chão, obstáculos, inimigos e cenário da zona |
| `view.json` | Câmara, sombras, tremor e paragens de impacto |

Depois de mudar números de combate, corre `npm run balance`.

## Progresso

- [x] **Fase 1 — Protótipo jogável:** cenário, câmara isométrica, Lucius, movimento, colisões, ataque básico, esquiva, um inimigo com dois ataques, vida e mana, interface básica
- [ ] Fase 2 — Combate: Q/W/E/R, efeitos, áudio, três inimigos, primeiro boss
- [ ] Fase 3 — Progressão: experiência, loot, inventário, rede temporal
- [ ] Fase 4 — Mundo e narrativa
- [ ] Fase 5 — Polimento

Ainda **não** existem: som, habilidades Q/W/E/R, experiência, loot, inventário, diálogos, definições nem guardar o jogo.

## Créditos

Modelos, cenário e efeitos são originais e gerados em código. Fontes: Marcellus e Alegreya Sans, sob a SIL Open Font License 1.1 (licenças em `src/ui/fonts/`).

O jogo que estava antes neste repositório, *Sinos do Ossuário*, continua no ramo `claude/focused-gates-5oizrg`.
