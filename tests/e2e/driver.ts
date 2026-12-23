/** Corre dentro da página: transforma as decisões de um jogador simulado em eventos de rato e teclado. */
import type { Vec2 } from '../../src/core/math.ts';
import { createRandom } from '../../src/core/random.ts';
import type { Game } from '../../src/game.ts';
import { createBot, SKILLS } from '../balance/bots.ts';

const AIM_HEIGHT = 1.05;
const RIGHT = 2;

export function drive(game: Game, skill: string, seed: number): Promise<void> {
  const bot = createBot(SKILLS[skill]!, createRandom(seed));
  const canvas = document.querySelector('canvas')!;
  let last = 0;

  const mouse = (type: string, button = 0) => {
    canvas.dispatchEvent(new MouseEvent(type, { clientX: cursor.x, clientY: cursor.y, button, bubbles: true }));
  };
  let cursor = { x: 0, y: 0 };
  /** Um só cursor para andar e mirar, preso à janela, como o de uma pessoa. */
  const point = (pos: Vec2, height: number) => {
    const { x, y } = game.view.camera.worldToScreen(pos, height);
    const [cx, cy] = [innerWidth / 2, innerHeight / 2];
    const fit = Math.min(1, (cx - 8) / Math.abs(x - cx || 1), (cy - 8) / Math.abs(y - cy || 1));
    cursor = { x: cx + (x - cx) * fit, y: cy + (y - cy) * fit };
    mouse('mousemove');
  };

  return new Promise((resolve) => {
    const think = () => {
      const { world } = game;
      if (world.phase !== 'playing') {
        mouse('mouseup');
        return resolve();
      }
      const intent = bot(world, world.stats.time - last);
      last = world.stats.time;
      if (intent.moveTo && !intent.dodge) {
        point(intent.moveTo, 0);
        mouse('mousedown', RIGHT);
        mouse('mouseup', RIGHT);
      }
      if (intent.attack || intent.dodge) point(intent.aim, AIM_HEIGHT);
      mouse(intent.attack ? 'mousedown' : 'mouseup');
      if (intent.dodge) window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }));
      requestAnimationFrame(think);
    };
    think();
  });
}
