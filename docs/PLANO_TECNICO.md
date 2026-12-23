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
| `src/world` | Colisões, caminhos, `World` (junta tudo num passo) | não |
| `src/entities` | Estado e comportamento de Lucius, inimigos e projéteis | não |
| `src/combat` | Dano e formas de ataque | não |
| `src/ai` | Máquina de estados dos inimigos | não |
| `src/controls` | Rato e teclado → `PlayerIntent` | não; recebe da câmara a projeção do cursor |
| `src/assets` | Modelos provisórios feitos em código | sim |
| `src/rendering` | Cena, câmara, vistas, efeitos | sim |
| `src/ui` | HUD, ecrãs e texto flutuante em HTML/CSS | não |

`src/game.ts` junta as peças e decide o modo (título, a jogar, pausa, fim).

As pastas de habilidades, inventário, loot, progressão, missões, áudio e persistência aparecem na fase que as usa. Não há pastas vazias à espera.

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
| A vida volta fora de combate | Ainda não há cura; o Rewind chega na Fase 2 |
| Sem som | O áudio está na Fase 2 |

## Como se testa

1. **Unitários** (`npm test`): regras de combate, IA, colisões, controlos, poses dos modelos e um teste com entradas ao acaso.
2. **Equilíbrio** (`npm run balance`): perfis de jogador com tempo de reação, erro de pontaria e distrações. Procura-se que jogar melhor sofra menos dano e que nenhuma tática passiva seja fiável.
3. **Partida completa** (`npm run test:e2e`): a build final jogada no Chromium com eventos de rato e teclado, sem erros na consola.

Problemas que estes testes apanharam e que agora têm teste próprio: guardas presos contra a borda do vazio; cliques de movimento lidos da posição errada do cursor; espadas a atravessar o chão.

## Fases

| Fase | Conteúdo | Estado |
|---|---|---|
| 1 — Protótipo jogável | Projeto, cenário, câmara, Lucius, movimento, colisões, ataque básico, um inimigo, vida e mana, interface básica | feita, à espera de aprovação |
| 2 — Combate | Habilidades Q/W/E/R, cooldowns, IA, efeitos, áudio, três inimigos, primeiro boss | por aprovar |
| 3 — Progressão | Experiência, níveis, loot, inventário, equipamento, rede | — |
| 4 — Mundo e narrativa | Aldeia, zonas, NPCs, diálogos, missões, capítulos, crafting | — |
| 5 — Polimento | Modelos definitivos, otimização, equilíbrio, guardar e carregar | — |

Cada fase acaba com uma build jogável e só avança com aprovação.
