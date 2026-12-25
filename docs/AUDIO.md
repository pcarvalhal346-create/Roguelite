# Áudio

As músicas são compostas para este jogo e tocadas por gravações reais de uma orquestra; os efeitos juntam gravações livres com sons feitos em código. `src/audio/bank` guarda o resultado; `tools/audio` guarda a receita, e volta a fazê-lo do zero.

| Origem | Para quê | Licença |
|---|---|---|
| Composição própria (`tools/audio/score.py`) | Música, remates, sinos | do projeto |
| Síntese própria (`tools/audio/foley.py`, `tools/audio/lucius.py`, `src/audio/effects.ts`) | Vozes, bichos, metal, folhas, magia | do projeto |
| [FluidR3 GM](https://packages.ubuntu.com/noble/fluid-soundfont-gm), de Frank Wen | O que a orquestra não tem: coro, celesta, caixa de música, acordeão, ocarina | MIT (texto em `docs/licencas/FluidR3.txt`) |
| [VSCO 2: Community Edition](https://github.com/sgossner/VSCO-2-CE), de Versilian Studios/Sam Gossner e Ivy Audio/Simon Dalzell ([página](https://versilian-studios.com/vsco-community/)) | A orquestra: cordas, metais, madeiras, harpa, piano, timbales. Bigornas, gongos, pratos, vidro e tambores das habilidades e dos combates | CC0 1.0 |
| [SFX Kit by Wyzowl](https://github.com/wyzowl/sfx-kit), pelo pacote npm `@fastmotion/sfx` 0.7.0 | Lufadas, impactos, tecido, madeira, relógio, brilhos | CC0 1.0 |
| [Oculus Audio Pack 01](https://github.com/facebookincubator/Meta-open-sound/tree/main/corpora/oculus-audio-pack), de Oculus VR, LLC | O relógio, as lâminas, os vidros a partir, os feitiços e a árvore de sinos dos golpes e habilidades de Lucius | **CC BY 4.0**: pede o nome, a ligação e que se diga que foi mudado (texto em `docs/licencas/OculusAudioPack.txt`) |
| [Amostras do Sonic Pi](https://packages.ubuntu.com/noble/sonic-pi-samples), do Freesound: EcoDTR, kaligari, ani_music, AlaskaRobotics, il112, TasmanianPower e hello_flowers | Fita a rebobinar, agulha a saltar no disco, copos que cantam, um sino | CC0 1.0 (ficheiro a ficheiro, no `copyright` do pacote) |

Não há vozes gravadas de pessoas: os esforços de Lucius, dos guardas e do sineiro são uma garganta simulada.
OpenGameArt, Kenney e itch.io ficaram de fora: os sites não aceitam descargas automáticas. Um pacote descarregado à mão pode entrar em `foley.py` como mais uma camada.

Todas estas licenças deixam vender o jogo. A do Oculus Audio Pack põe duas condições: a frase de crédito tem de ir em cada cópia (está em Settings › Credits e na página das licenças) e não se pode impedir ninguém, com proteção anticópia, de usar *aqueles* sons como a licença deixa. Se um dia o jogo sair com proteção dessas, troca-se essa camada: está toda em `oculus(…)`, em `lucius.py`.

## Os sons de Lucius

`tools/audio/lucius.py`. Lucius é relojoeiro, e tudo o que faz soa a isso: um **tique** de um relógio a sério em cada gesto, **lâminas** afinadas pela música (ré menor), **vidro** para o tempo, e **ao contrário** o que se desfaz.

| Arma | Os golpes, por ordem |
|---|---|
| Hour Hand | tique · taque · bate a hora, com sino |
| Twin Hands | tique · taque · dois tiques a raspar · corte cruzado e três agulhas |
| Pendulum | vai, pesado · volta e bate |
| Astrolabe | leque que sobe · leque que desce · a roda inteira |

| Habilidade | O que se ouve |
|---|---|
| Borrowed Time | as doze horas à volta da cabeça, e o sino assina; cada golpe é uma moeda no vidro, uma nota acima da anterior; no fim caem os golpes todos |
| Stasis | o relógio perde a força até parar, e fica vidro a cantar; quando acaba, recomeça a andar |
| Time Collapse | os tiques apertam-se e o ar vira-se para dentro; a versão lenta tem uma gravação própria, a imediata só o rebentamento |
| Twelve Hands | doze lâminas a sair à roda, e a voltar; *Around the Clock* fica a rodar |
| Long Second | um tique só, esticado; depois uma linha de luz |
| Quicken | o relógio desata a correr, com o coração; os golpes ficam um pouco mais agudos enquanto dura |
| Quiet Room | fecha-se uma porta, e lá fora deixa de haver barulho |
| Not Yet | um tique, e o seguinte fica por cair; a resposta é ferro contra ferro |
| Unhurt | vidro partido a colar-se |
| Another Me | o mesmo gesto duas vezes, a segunda do outro lado e mais baça |
| Tangle | cordas a esticar de uns para os outros, e o nó prende |
| Autumn | vento, folhas secas, um relógio de sala muito velho |
| Rewind | fita a andar para trás; chega com os sinos |
| Time Skip | a agulha salta o risco, e o tique já é do outro lado |

A lista das gravações por golpe está em `blows`, em `audio.json`; `playerCast` diz em que passo da sequência vai. `tests/unit/sounds.test.ts` garante que nenhum golpe nem habilidade partilha a gravação com outro. São em estéreo, a 96 kbps, e cada tomada nunca toca duas vezes seguidas.

## Três ideias na música

- **O eco de três segundos.** A 80 batidas por minuto um compasso dura três segundos. No tema de Lucius, a celesta repete o que o piano disse um compasso antes, como o holograma do Rewind.
- **Tique, taque.** Em combate a rua anda a 120: o relógio partido acerta o passo.
- **Falta sempre a última.** O Guardião está em 11/8. O décimo segundo tempo só soa quando ele cai (`descanso`).

## A orquestra

`tools/audio/orchestra.py` lê as partituras de `score.py` e toca-as nota a nota com as gravações da VSCO 2: escolhe o naipe, a força e uma de várias arcadas, confirma a oitava pelo som, e junta uma sala de concerto. Cada parte fica com o volume que tinha no FluidSynth, por isso a mistura escrita na partitura não muda. Notas curtas saltam no arco (`spiccato`), as compridas têm vibrato.

As gravações (5 GB) não estão no repositório. Sem elas, `score.py` e `foley.py` continuam a funcionar com o FluidR3:

    git clone --depth 1 https://github.com/sgossner/VSCO-2-CE
    VSCO=VSCO-2-CE python3 tools/audio/score.py [peça…]
    VSCO=VSCO-2-CE python3 tools/audio/foley.py package/sounds [som…]
    VSCO=VSCO-2-CE SONICPI=<amostras> OCULUS=<ogg> python3 tools/audio/lucius.py package/sounds [som…]

Em `foley.py`, a tabela `REAL` diz que gravação entra em cada som, com que volume, atraso e velocidade.

## Como toca

`Bank` abre os ficheiros, `Mixer` mistura, `Music` escolhe a peça pelo momento (`calm`, `fight`, `second`, `after`, `hush`), `Sound` liga tudo aos eventos do jogo.
Debaixo de terra (`below`) o vento quase se cala, o tique-taque desaparece, a sala fica maior e ouvem-se pingos (`gota`) e pedrinhas a cair (`seixo`).
Cada efeito em `src/data/audio.json` diz a gravação (`clip`), o volume dela (`gain`) e quanta síntese fica por baixo (`synth`). Sem as gravações, o jogo soa só com a síntese.

`npm run test:e2e sons -- --som` mede todos: volume, distorção, e se os avisos passam por cima da música.
