# Áudio

As músicas são compostas para este jogo e tocadas por gravações reais de uma orquestra; os efeitos juntam gravações livres com sons feitos em código. `src/audio/bank` guarda o resultado; `tools/audio` guarda a receita, e volta a fazê-lo do zero.

| Origem | Para quê | Licença |
|---|---|---|
| Composição própria (`tools/audio/score.py`) | Música, remates, sinos | do projeto |
| Síntese própria (`tools/audio/foley.py`, `src/audio/effects.ts`) | Vozes, bichos, metal, folhas, magia | do projeto |
| [FluidR3 GM](https://packages.ubuntu.com/noble/fluid-soundfont-gm), de Frank Wen | O que a orquestra não tem: coro, celesta, caixa de música, acordeão, ocarina | MIT (texto em `docs/licencas/FluidR3.txt`) |
| [VSCO 2: Community Edition](https://github.com/sgossner/VSCO-2-CE), de Versilian Studios/Sam Gossner e Ivy Audio/Simon Dalzell ([página](https://versilian-studios.com/vsco-community/)) | A orquestra: cordas, metais, madeiras, harpa, piano, timbales. Bigornas, gongos, pratos, vidro e tambores das habilidades e dos combates | CC0 1.0 |
| [SFX Kit by Wyzowl](https://github.com/wyzowl/sfx-kit), pelo pacote npm `@fastmotion/sfx` 0.7.0 | Lufadas, impactos, tecido, madeira, relógio, brilhos | CC0 1.0 |

Não há vozes gravadas de pessoas: os esforços de Lucius, dos guardas e do sineiro são uma garganta simulada.
OpenGameArt, Kenney e itch.io ficaram de fora: os sites não aceitam descargas automáticas. Um pacote descarregado à mão pode entrar em `foley.py` como mais uma camada.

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

Em `foley.py`, a tabela `REAL` diz que gravação entra em cada som, com que volume, atraso e velocidade.

## Como toca

`Bank` abre os ficheiros, `Mixer` mistura, `Music` escolhe a peça pelo momento (`calm`, `fight`, `second`, `after`, `hush`), `Sound` liga tudo aos eventos do jogo.
Debaixo de terra (`below`) o vento quase se cala, o tique-taque desaparece, a sala fica maior e ouvem-se pingos (`gota`) e pedrinhas a cair (`seixo`).
Cada efeito em `src/data/audio.json` diz a gravação (`clip`), o volume dela (`gain`) e quanta síntese fica por baixo (`synth`). Sem as gravações, o jogo soa só com a síntese.

`npm run test:e2e sons -- --som` mede todos: volume, distorção, e se os avisos passam por cima da música.
