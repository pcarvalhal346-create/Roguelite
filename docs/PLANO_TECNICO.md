# Plano técnico

## Ponto de partida

O repositório tinha outro jogo (*Sinos do Ossuário*, Phaser + Android). Foi removido deste ramo e continua completo no ramo `claude/focused-gates-5oizrg`. Nada foi reaproveitado: motor, perspetiva e controlos são diferentes.

## Arquitetura

A simulação não conhece o Three.js nem o DOM. Recebe intenções, avança em passos fixos de 1/60 s e emite eventos. A renderização e a interface leem o estado e ouvem os eventos.

```
 rato/teclado ─► controls ─► PlayerIntent ─► World.step(1/60) ─► eventos ─► rendering, ui
                                                   │
                                                   └─ estado (posições, vida, telegrafias) ─► rendering interpola
```

| Pasta | Responsabilidade | Importa Three.js? |
|---|---|---|
| `src/core` | Loop de passo fixo, eventos, matemática, aleatoriedade com semente | não |
| `src/config` | Tipos e carregamento dos JSON de `src/data` | não |
| `src/world` | Zona, colisões, `World` (junta tudo num passo) | não |
| `src/entities` | Estado e comportamento de Lucius, inimigos e projéteis | não |
| `src/combat` | Dano e formas de ataque | não |
| `src/ai` | Máquina de estados dos inimigos | não |
| `src/controls` | Rato e teclado → `PlayerIntent` | só para projetar o cursor |
| `src/assets` | Modelos provisórios feitos em código | sim |
| `src/rendering` | Cena, câmara, vistas, efeitos | sim |
| `src/ui` | HUD, ecrãs e texto flutuante em HTML/CSS | não |

As pastas de habilidades, inventário, loot, progressão, missões, áudio e persistência aparecem na fase que as usa. Não há pastas vazias à espera.

## Decisões

| Decisão | Porquê |
|---|---|
| Simulação separada, passo fixo | O combate é igual a 30 ou a 144 fps, e testa-se em Node, sem browser |
| Colisões com cápsulas em 2D (XZ) | Uma só primitiva serve para pilares, muros e limites da zona. Não é preciso motor de física |
| Testes com o `node:test` do Node | O Node ≥ 22.18 executa TypeScript diretamente. Zero dependências de teste |
| `erasableSyntaxOnly` no TypeScript | É o que permite correr o mesmo código no Node sem compilar |
| Modelos provisórios em código atrás de `CharacterRig` | Trocar por GLB é escrever outro `CharacterRig`; a lógica não muda |
| Fontes dentro do projeto | O jogo tem de funcionar offline |
| Única dependência de execução: `three` | Pedido do projeto |

## Fases

| Fase | Conteúdo | Estado |
|---|---|---|
| 1 — Protótipo jogável | Projeto, cenário, câmara, Lucius, movimento, colisões, ataque básico, um inimigo, vida e mana, interface básica | em curso |
| 2 — Combate | Habilidades Q/W/E/R, cooldowns, IA, efeitos, áudio, três inimigos, primeiro boss | por aprovar |
| 3 — Progressão | Experiência, níveis, loot, inventário, equipamento, rede | — |
| 4 — Mundo e narrativa | Aldeia, zonas, NPCs, diálogos, missões, capítulos, crafting | — |
| 5 — Polimento | Modelos definitivos, otimização, equilíbrio, guardar e carregar | — |

Cada fase acaba com uma build jogável e só avança com aprovação.
