# Áudio

Tudo o que se ouve é feito para este jogo. `src/audio/bank` guarda o resultado; `tools/audio` guarda a receita, e volta a fazê-lo do zero.

| Origem | Para quê | Licença |
|---|---|---|
| Composição própria (`tools/audio/score.py`) | Música, remates, sinos | do projeto |
| Síntese própria (`tools/audio/foley.py`, `src/audio/effects.ts`) | Vozes, bichos, metal, folhas, magia | do projeto |
| [FluidR3 GM](https://packages.ubuntu.com/noble/fluid-soundfont-gm), de Frank Wen | Instrumentos gravados que tocam a música | MIT (texto em `docs/licencas/FluidR3.txt`) |
| [SFX Kit by Wyzowl](https://github.com/wyzowl/sfx-kit), pelo pacote npm `@fastmotion/sfx` 0.7.0 | Lufadas, impactos, tecido, madeira, relógio, brilhos | CC0 1.0 |

Não há vozes gravadas de pessoas: os esforços de Lucius, dos guardas e do sineiro são uma garganta simulada.
OpenGameArt, Kenney e itch.io ficaram de fora: os sites não aceitam descargas automáticas.

## Três ideias na música

- **O eco de três segundos.** A 80 batidas por minuto um compasso dura três segundos. No tema de Lucius, a celesta repete o que o piano disse um compasso antes, como o holograma do Rewind.
- **Tique, taque.** Em combate a rua anda a 120: o relógio partido acerta o passo.
- **Falta sempre a última.** O Guardião está em 11/8. O décimo segundo tempo só soa quando ele cai (`descanso`).

## Como toca

`Bank` abre os ficheiros, `Mixer` mistura, `Music` escolhe a peça pelo momento (`calm`, `fight`, `second`, `after`, `hush`), `Sound` liga tudo aos eventos do jogo.
Cada efeito em `src/data/audio.json` diz a gravação (`clip`), o volume dela (`gain`) e quanta síntese fica por baixo (`synth`). Sem as gravações, o jogo soa só com a síntese.

`npm run test:e2e sons -- --som` mede todos: volume, distorção, e se os avisos passam por cima da música.
