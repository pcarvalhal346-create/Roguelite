# LUCIUS — Echoes of Time · Documento de design

> *Simple systems. Deep combat. Meaningful loot. An unforgettable story.*

Este documento guarda a visão do jogo. Muda quando a visão muda, não quando o código muda.
O **como** está em [`docs/PLANO_TECNICO.md`](docs/PLANO_TECNICO.md); o **estado atual** está no [`README.md`](README.md).

## 1. O que é

RPG de ação isométrico 3D, single-player e offline, no browser. Junta:

- combate estratégico em tempo real;
- loot e progressão de ARPG;
- uma rede de progressão de habilidades e atributos;
- uma campanha com princípio, meio e fim, e uma cidade para reconstruir à volta dela.

**Prioridade absoluta:** simplicidade, diversão, fluidez do combate e qualidade da experiência. Quando houver conflito entre ter mais funcionalidades e jogar melhor, ganha o jogar melhor.

Albion Online, Diablo, Final Fantasy X e Black Clover são referências conceptuais. Personagens, mapas, interfaces, sons e assets são originais.

## 2. História

Lucius é um mago do tempo e o único que se lembra de Evenfall, a cidade que desapareceu da própria história. Só consegue voltar três segundos atrás. O jogo é descobrir porquê.

A história inteira, com o fim, está em [`docs/HISTORIA.md`](docs/HISTORIA.md). **A magia temporal é a identidade do jogo**, na história e nas mecânicas: cada regra do combate quer dizer alguma coisa.

| Mecânica | O que quer dizer |
|---|---|
| O holograma três segundos atrás, com a mão aberta | Alguém que ele se esqueceu de levar |
| O Rewind | O que ele fez vezes demais naquela noite |
| *Count to four* | O segundo que ele nunca deixou passar |
| A mão fria | A parte dele que nunca largou |

### Cutscenes

A história conta-se em cenas curtas feitas com o próprio jogo, com poucas palavras e sempre saltáveis. O tom é o de um bom anime: um silêncio antes da frase que dói, um plano das mãos em vez de uma explicação, vento, neve e papéis. Nenhuma cena copia outra obra.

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
| Espaço | Time Skip: a esquiva |
| Q · W · E · R | Habilidades |
| T | Dar a mão, e largá-la |
| I · C · O · N · B | Caderno: equipamento, rede, oficina, mapa e cidade |
| F | Abrir a arca que está à mão |
| F · G | Falar com os residentes |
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
| Time Skip | Espaço | A esquiva: um teletransporte curto, que passa por flechas, muros e vãos |
| Borrowed Time | Q | Marca todos os inimigos de uma área. Parte do dano que sofrem fica guardada no relógio por cima deles e cai de uma vez no fim do prazo. Quem ficar abaixo do limiar de vida morre aí |
| Stasis | W | Área que para tudo no tempo durante três segundos, guardiões incluídos. O prazo do Borrowed Time também para |
| Rewind | E | Repõe a posição e a vida de há três segundos; não repõe mana, itens nem cooldowns |
| Time Collapse | R | Explosão temporal com dano em área |

Todas são configuráveis por dados, sem tocar na lógica principal.

O conjunto lê-se numa frase: Espaço foge, Q marca, W para, E volta atrás, R junta e rebenta. A combinação que o jogo ensina é Q, W, bater, e deixar o prazo acabar.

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

Muda-se nas definições, mesmo a meio de um combate. **O final não depende dela:** esconder o fim de uma história sobre um pai e uma filha atrás de reflexos castigava quem quer é saber como acaba. O final mais completo é de quem encontra os 21 pássaros de papel, em qualquer dificuldade: ganha-se a procurar, que é o que a história pede.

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

25 tipos, que entram por capítulos, e 17 guardiões com fases próprias. Cada tipo faz uma coisa que os outros não fazem, para que juntá-los seja um problema novo. 

### Masmorras

Uma por capítulo, do I ao VII, por baixo do sítio onde a história vai. São cavernas: rocha a toda a volta, escuro para lá dela, e a luz que Lucius leva ao peito. A história pede cinco andares; depois disso desce-se até onde se aguentar. Quem cai perde metade do que lá apanhou. Antes de descer podem juntar-se paradoxos: regras tortas que dificultam e pagam mais.

## 6. Progressão

- Nível máximo 40; experiência por combate, recolha e zonas acabadas; pontos para a rede; subir de nível cura.
- **A Rede** tem 66 nós à volta de um mostrador, em três classes que se podem misturar:
  - **Chronomancer** — estilhaços, velocidade e o instante exato;
  - **Keeper** — aguentar, recuperar e voltar;
  - **Paradox Weaver** — habilidades, truques e tempo emprestado.
- Os nós grandes mudam regras; os pequenos dão atributos. Pode refazer-se.

## 7. Equipamento, fabrico e cidade

- Oito tiers, do estanho à luz de estrelas; cinco raridades: comum, incomum, raro, épico, lendário.
- Quatro armas com cadências diferentes. **A arma, o casaco, o capuz e as botas veem-se em Lucius.**
- Materiais recolhem-se pelo caminho, e servem para fabricar, melhorar e reconstruir. Nada obriga a repetir zonas: quem segue a história chega sempre com o nível certo.
- As peças lendárias com nome próprio estão nos nove desvios, fora da história.
- **Evenfall** volta casa a casa. Cada residente tem uma história em quatro episódios (promessas) e três obras; ambas dão vantagens que ficam.

## 8. Interface

Vida e mana, experiência e nível, medalhões das habilidades, um caderno com equipamento, rede, oficina, mapa e cidade, conversas, pausa, definições, guardar e continuar. Consistente, legível, e sem ocupar ecrã de que o combate precisa.

## 9. Fora do âmbito

Servidores, bases de dados externas, autenticação, funcionalidades online, profissões, mercados, e repetir zonas por obrigação.
