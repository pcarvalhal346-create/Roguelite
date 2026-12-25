/** Corre dentro da página: transforma as decisões de um jogador simulado em eventos de rato, teclado ou dedos. */
import type { PlayerIntent } from '../../src/entities/player.ts';
import type { Vec2 } from '../../src/core/math.ts';
import { createRandom } from '../../src/core/random.ts';
import type { Game } from '../../src/game.ts';
import { createBot, patient, SKILLS } from '../balance/bots.ts';
import { atLevel } from '../balance/heroes.ts';

/** Quem lá chega pelo seu pé já traz roupa, arma e pontos gastos. */
export const seasoned = (level: number, seed: number) => atLevel(level, 'chronomancer', createRandom(seed), 'scholar');

type Hands = (intent: PlayerIntent) => void;

export function drive(game: Game, name: string, seed: number): Promise<void> {
  const skill = SKILLS[name]!;
  let bot = patient(createBot(skill, createRandom(seed)));
  let { world: known } = game;
  const act = skill.touch ? fingers(game) : mouseAndKeys(game);
  let last = 0;
  return new Promise((resolve) => {
    const think = () => {
      const { world } = game;
      if (world !== known) {
        known = world;
        last = 0;
        bot = patient(createBot(skill, createRandom(seed)));
      }
      if (game.mode !== 'playing') {
        act({ moveTo: null, steering: false, heading: null, attack: false, dodge: false, dodgeDir: null, rewind: false, grasp: false, open: false, ride: false, skill: null, aim: world.player.pos });
        // As cenas passam depressa: aqui interessa o jogo.
        if (game.mode === 'story') game.view.cutscene?.update(0.2);
        if (game.mode === 'ended') return resolve();
        requestAnimationFrame(think);
        return;
      }
      const intent = bot(world, world.stats.time - last);
      last = world.stats.time;
      act(intent);
      requestAnimationFrame(think);
    };
    think();
  });
}

const AIM_HEIGHT = 1.05;
const RIGHT = 2;

function mouseAndKeys(game: Game): Hands {
  const canvas = document.querySelector('canvas')!;
  let cursor = { x: 0, y: 0 };
  const mouse = (type: string, button = 0) => {
    canvas.dispatchEvent(new MouseEvent(type, { clientX: cursor.x, clientY: cursor.y, button, bubbles: true }));
  };
  const key = (code: string) => window.dispatchEvent(new KeyboardEvent('keydown', { code }));
  /** Um só cursor para andar e mirar, preso à janela, como o de uma pessoa. */
  const point = (pos: Vec2, height: number) => {
    const { x, y } = game.view.camera.worldToScreen(pos, height);
    const [cx, cy] = [innerWidth / 2, innerHeight / 2];
    const fit = Math.min(1, (cx - 8) / Math.abs(x - cx || 1), (cy - 8) / Math.abs(y - cy || 1));
    cursor = { x: cx + (x - cx) * fit, y: cy + (y - cy) * fit };
    mouse('mousemove');
  };
  return (intent) => {
    if (intent.moveTo && !intent.dodge) {
      point(intent.moveTo, 0);
      mouse('mousedown', RIGHT);
      mouse('mouseup', RIGHT);
    }
    if (intent.attack || intent.dodge) point(intent.aim, AIM_HEIGHT);
    if (intent.skill) {
      point(intent.skill.at, 0);
      key(['KeyQ', 'KeyW', 'KeyR'][game.world.player.slots.indexOf(intent.skill.id)]!);
    }
    mouse(intent.attack ? 'mousedown' : 'mouseup');
    if (intent.dodge) key('Space');
    if (intent.rewind) key('KeyE');
    if (intent.grasp) key('KeyT');
    if (intent.open) key('KeyF');
  };
}

/** Dois polegares: o esquerdo no manípulo, o direito a saltar entre botões. */
function fingers(game: Game): Hands {
  const [STICK, THUMB] = [11, 12];
  const down = new Set<number>();
  const send = (type: string, id: number, target: EventTarget, x: number, y: number) =>
    target.dispatchEvent(
      new PointerEvent(type, { pointerId: id, pointerType: 'touch', isPrimary: down.size === 0, clientX: x, clientY: y, bubbles: true }),
    );
  const button = (role: string) => document.querySelector(`[data-touch=${role}]`)!;
  const press = (id: number, role: string, at?: { x: number; y: number }) => {
    const box = button(role).getBoundingClientRect();
    send('pointerdown', id, button(role), at?.x ?? box.x + box.width / 2, at?.y ?? box.y + box.height / 2);
    down.add(id);
  };
  const lift = (id: number) => {
    if (down.delete(id)) send('pointerup', id, window, 0, 0);
  };
  const base = { x: innerWidth * 0.2, y: innerHeight * 0.7 };
  return (intent) => {
    if (intent.heading) {
      const { pos } = game.world.player;
      const from = game.view.camera.worldToScreen(pos, 0);
      const to = game.view.camera.worldToScreen({ x: pos.x + intent.heading.x, z: pos.z + intent.heading.z }, 0);
      const length = Math.hypot(to.x - from.x, to.y - from.y) || 1;
      // Volta a pousar o dedo: assim a base não vai fugindo pelo ecrã fora.
      lift(STICK);
      press(STICK, 'stick', base);
      send('pointermove', STICK, window, base.x + ((to.x - from.x) / length) * 50, base.y + ((to.y - from.y) / length) * 50);
    } else lift(STICK);
    if (intent.open) {
      const { x, y, width, height } = document.querySelector('.prompt button')!.getBoundingClientRect();
      lift(THUMB);
      send('pointerdown', THUMB, document.querySelector('.prompt button')!, x + width / 2, y + height / 2);
    } else if (intent.dodge || intent.rewind || intent.grasp || intent.skill) {
      lift(THUMB);
      press(THUMB, intent.dodge ? 'dodge' : intent.rewind ? 'rewind' : intent.grasp ? 'grasp' : ['first', 'second', 'third'][game.world.player.slots.indexOf(intent.skill!.id)]!);
      lift(THUMB);
    } else if (intent.attack && !down.has(THUMB)) press(THUMB, 'attack');
    else if (!intent.attack) lift(THUMB);
  };
}
