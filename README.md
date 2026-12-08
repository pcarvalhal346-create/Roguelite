# Sinos do Ossuário

Roguelite de sobrevivência em pixel art sombrio, **para celular em paisagem**.
Feito com Phaser 4 (WebGL), TypeScript e Vite, e empacotado para Android com Capacitor 9.
A especificação completa está em [`DIRETRIZES_DO_PROJETO.md`](DIRETRIZES_DO_PROJETO.md) e os créditos e licenças em [`CREDITS.md`](CREDITS.md).

- Nada de canvas nem de gráficos desenhados por código: tudo é sprite, spritesheet, tileset, flipbook ou textura (verificado por `npm run lint:rules`).
- As salas são desenhadas à mão (`src/data/rooms.ts`). O sorteio fica restrito à ordem das salas, às ofertas e às ondas.

## Requisitos

| Para | Precisa de |
|---|---|
| Jogar/desenvolver na web | Node.js 22+ |
| Gerar o APK (Capacitor 9) | Node.js **24+**, JDK 21, Android SDK (Android Studio) |
| Regenerar os assets | Python 3.10+ com Pillow e NumPy, e `ffmpeg` |
| Teste headless | Playwright com Chromium |

## Rodar

```bash
npm install
npm run dev          # http://localhost:5173 (use o modo dispositivo do navegador em paisagem)
```

Controles: no toque, joystick à esquerda e dash/ultimate/poção/interagir à direita.
No teclado: WASD ou setas, Espaço (dash), Q (ultimate), E (poção), F (interagir) e Esc (pausa).

## Verificações

```bash
npm run typecheck    # TypeScript estrito
npm run lint:rules   # regras OBRIGATÓRIAS: sem Graphics/canvas/TODO, assets e i18n completos
npm run build        # gera dist/
npm test             # Playwright headless: menu → hub → 3 andares → chefes → resultados, zero erros
```

## Assets

Os arquivos finais já estão versionados em `public/assets/`. Para regenerá-los a partir dos pacotes originais:

```bash
npm run assets       # baixa os pacotes do OpenGameArt (cache em assets/vendor/_cache) e reconstrói tudo
```

Para trocar a arte, coloque PNGs em `assets/source/dcss/<mesmo caminho do DCSS>`: eles substituem o original no próximo `npm run assets`.

## Exportar o APK (Android)

O projeto Android já está gerado em `android/`.

```bash
npm run android                      # build web + npx cap sync android
cd android
./gradlew assembleDebug              # APK de teste: android/app/build/outputs/apk/debug/app-debug.apk
```

Para instalar no aparelho: `adb install -r app/build/outputs/apk/debug/app-debug.apk`.
Também dá para abrir pelo Android Studio com `npx cap open android` e usar *Run*.

### APK/AAB de release (loja)

1. Crie uma chave: `keytool -genkey -v -keystore ossuario.jks -keyalg RSA -keysize 2048 -validity 10000 -alias ossuario`.
2. Gere o pacote: `./gradlew bundleRelease` (AAB, para a Play Store) ou `./gradlew assembleRelease` (APK).
3. Assine o pacote pelo Android Studio (*Build → Generate Signed Bundle/APK*) ou configure `signingConfigs` em `android/app/build.gradle`.

O app abre travado em paisagem (`sensorLandscape`), em tela cheia, com a barra de status oculta, e pausa sozinho ao ser minimizado.
