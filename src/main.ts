import Phaser from 'phaser';
import { GAME_H, computeGameWidth } from './config';
import { Settings } from './core/settings';
import { Save } from './core/save';
import { Platform } from './core/platform';
import { Run } from './systems/run';
import { Input } from './core/input';
import { BootScene } from './scenes/BootScene';
import { PreloadScene } from './scenes/PreloadScene';
import { MenuScene } from './scenes/MenuScene';
import { GameScene } from './scenes/GameScene';
import { HudScene } from './scenes/HudScene';
import { LevelUpScene } from './scenes/LevelUpScene';
import { PauseScene } from './scenes/PauseScene';
import { ShopScene } from './scenes/ShopScene';
import { EventScene } from './scenes/EventScene';
import { ForgeScene } from './scenes/ForgeScene';
import { LibraryScene } from './scenes/LibraryScene';
import { OptionsScene } from './scenes/OptionsScene';
import { CreditsScene } from './scenes/CreditsScene';
import { ResultsScene } from './scenes/ResultsScene';

Settings.load();
Save.loadMeta();

const game = new Phaser.Game({
  type: Phaser.WEBGL,
  parent: 'game',
  width: computeGameWidth(),
  height: GAME_H,
  backgroundColor: '#07060a',
  pixelArt: true,
  roundPixels: true,
  antialias: false,
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  fps: { target: Settings.data.fps, limit: Settings.data.fps === 30 ? 30 : 0 },
  input: { activePointers: 4 },
  render: { powerPreference: 'high-performance', antialias: false, pixelArt: true },
  audio: { disableWebAudio: false },
  scene: [BootScene, PreloadScene, MenuScene, GameScene, HudScene, LevelUpScene, PauseScene, ShopScene, EventScene, ForgeScene, LibraryScene, OptionsScene, CreditsScene, ResultsScene],
});

void Platform.init(() => {
  const g = game.scene.getScene('Game') as GameScene | null;
  if (g && g.sys.isActive()) g.pause();
});

// usado pelos testes automatizados
(window as unknown as { __game: Phaser.Game }).__game = game;

// ganchos para o teste headless (tests/smoke.mjs)
(window as unknown as { __ossuario: object }).__ossuario = { Run, Save, Input, Settings };
