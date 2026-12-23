# LUCIUS — Echoes of Time · Documento de design

> *Simple systems. Deep combat. Meaningful loot. An unforgettable story.*

Este documento guarda a visão do jogo. Muda quando a visão muda, não quando o código muda.
O **como** está em [`docs/PLANO_TECNICO.md`](docs/PLANO_TECNICO.md); o **estado atual** está no [`README.md`](README.md).

## 1. O que é

RPG de ação isométrico 3D, single-player e offline, no browser. Junta:

- combate estratégico em tempo real;
- loot e progressão de ARPG;
- uma rede de progressão de habilidades e atributos;
- uma campanha linear de fantasia épica, de uma a duas horas.

**Prioridade absoluta:** simplicidade, diversão, fluidez do combate e qualidade da experiência. Quando houver conflito entre ter mais funcionalidades e jogar melhor, ganha o jogar melhor.

Albion Online, Diablo, Final Fantasy X e Black Clover são referências conceptuais. Personagens, mapas, interfaces, sons e assets são originais.

## 2. História

Lucius é um jovem mago com a capacidade rara de manipular o tempo, num mundo onde a magia determina o destino das pessoas. Testemunha a **Fratura**: a sua cidade desaparece da própria história e todos a esquecem, exceto ele.

Durante a jornada descobre que uma força misteriosa manipula o passado para controlar o futuro. Ao usar a sua magia recupera memórias perdidas e aproxima-se de uma verdade perturbadora sobre a sua ligação à Fratura.

Temas: mistério, rivalidades, evolução pessoal, sacrifício, reviravoltas, batalhas épicas. **A magia temporal é a identidade do jogo**, na história e nas mecânicas.

| Parte | Conteúdo |
|---|---|
| Prólogo — A Fratura | Lucius, os controlos e o desaparecimento da cidade |
| Capítulo I — Ecos Perdidos | Floresta afetada por anomalias temporais |
| Capítulo II — O Santuário Quebrado | Uma antiga ordem de magos e os segredos da magia temporal |
| Capítulo III — O Paradoxo | A força responsável pela Fratura e a revelação sobre o passado de Lucius |

### Cutscenes

A história conta-se em cenas curtas feitas com o próprio jogo, com poucas palavras e sempre saltáveis.

| Momento | O que acontece | Estado |
|---|---|---|
| `prologo` | A Rua dos Relojoeiros à noite, o relógio que não toca, a Fratura a apagar a cidade. Lucius aguenta-a com o seu poder e é o único que se lembra. Pega no tempo e chega ao início da rua | feita |
| `fratura` | O último guarda cai e a passagem abre-se | feita |
| `travessia` | Do outro lado a cidade está inteira, por um instante. Alguém diz-lhe que não devia lembrar-se | feita |
| Capítulo I | Chegada à floresta; o primeiro eco de uma memória | com o capítulo |
| Capítulo II | O santuário e a ordem de magos; o boss | com o capítulo |
| Capítulo III | O Paradoxo e a verdade sobre Lucius; o final | com o capítulo |

**O desconhecido.** Não tem rosto: no lugar dele há dois ponteiros. Traz nas costas o pedaço de mostrador que falta ao de Lucius. O jogo mostra-o e nunca o explica antes do Capítulo III.

## 3. Direção artística

- Isométrico 3D com câmara ortográfica; low-poly estilizado; fantasia medieval; silhuetas reconhecíveis.
- **Linguagem de cor:** azul, violeta e dourado pertencem ao tempo e a Lucius. Vermelho-alaranjado pertence só ao perigo. Se está quente no chão, sai de lá.
- **Motivo visual:** o mostrador de relógio partido. Aparece nas costas de Lucius, no HUD, nos impactos e na Fratura.
- **O mundo:** o que resta da cidade são ilhas de chão suspensas numa névoa, com destroços parados a meio da queda.
- **A cidade antes:** noite azul, janelas acesas e um relógio em cada casa. Só se vê nas cutscenes, para fazer falta.
- **Interface:** gravura de relojoeiro em latão, esmalte e tinta. Os menus rodam num mostrador; vida e mana são dois ponteiros no mesmo eixo. Grenze para títulos, Alegreya Sans para texto.
- **Som:** o tempo e Lucius soam a cristal, sinos e relógio; o perigo soa a ferro, madeira e ondas ásperas.

## 4. Controlos

| Entrada | Ação |
|---|---|
| Botão direito | Mover (clicar ou manter premido) |
| Botão esquerdo | Ataque básico |
| Espaço | Esquiva |
| Q · W · E · R | Habilidades |
| I | Inventário |
| C | Progressão do personagem |
| Esc | Pausa; numa cutscene, saltar |
| M | Som |

Num telemóvel: manípulo à esquerda, botões à direita, mira automática que se corrige a arrastar.

## 5. Combate

Recompensa posicionamento, timing e uso estratégico das habilidades, não só os atributos do equipamento.

Pilares:

1. **Tudo o que magoa avisa primeiro.** Os ataques fortes mostram a área e o tempo que falta.
2. **Atacar tem um preço.** Disparar abranda Lucius; quem dispara sem parar é apanhado.
3. **O cenário é uma arma.** Pilares travam projéteis e investidas.
4. **A mana paga a sobrevivência.** Acertar recupera mana; fugir gasta-a.

### Habilidades de Lucius

| Habilidade | Tecla | Efeito |
|---|---|---|
| Temporal Bolt | Botão esquerdo | Projétil de energia temporal |
| Time Shift | Q | Teletransporte curto |
| Stasis | W | Área que imobiliza inimigos; os bosses resistem |
| Rewind | E | Repõe a posição e a vida de há três segundos; não repõe mana, itens nem cooldowns |
| Time Collapse | R | Explosão temporal com dano em área |

Todas são configuráveis por dados, sem tocar na lógica principal.

### Inimigos

Cinco arquétipos: Guerreiro, Arqueiro, Mago, Guardião pesado e Criatura temporal, cada um com padrões de ataque próprios.
Estados: Idle, Patrol, Chase, Attack, Stunned, Dead.

## 6. Progressão

- Nível máximo inicial 20; experiência por combate e missões; um ponto por nível; curva configurável.
- Atributos: vida máxima, mana máxima, poder mágico, defesa, velocidade de movimento, probabilidade de crítico, redução de cooldown. Sem atributos redundantes nem fórmulas complicadas.
- **Rede temporal** de cerca de 30 nós ligados, a partir do centro:
  - **Chronomancer** — dano mágico e velocidade;
  - **Keeper** — defesa e recuperação;
  - **Paradox Weaver** — controlo e modificadores de habilidades.
- Os nós dão atributos, passivas ou alteram habilidades. A rede é expansível.

## 7. Loot e crafting

- Raridades: comum (cinzento), incomum (verde), raro (azul), épico (roxo), lendário (dourado).
- Tiers 1, 2 e 3, independentes da raridade.
- Espaços: arma, capacete, armadura, botas, amuleto, anel.
- Os lendários mudam habilidades ou incentivam outro estilo de combate.
- Pouco loot, mas que importa. Inventário, comparação, tooltips, equipar e desequipar.
- Crafting simples: desmantelar, obter materiais, melhorar, fabricar alguns itens. Sem profissões, economia complexa, recolha obrigatória ou grind.

## 8. Interface

Vida e mana, experiência e nível, barra de habilidades com cooldowns, inventário, rede de progressão, tooltips, diálogos, pausa, definições, guardar e continuar. Consistente, legível, e sem ocupar ecrã de que o combate precisa.

## 9. Fora do âmbito

Servidores, bases de dados externas, autenticação, funcionalidades online, profissões, economia, recolha de recursos obrigatória.
