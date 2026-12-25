import {
  AdditiveBlending, BoxGeometry, type BufferGeometry, CircleGeometry, Color, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, OctahedronGeometry, PlaneGeometry, ShaderMaterial, type Sprite, TorusGeometry,
} from 'three';
import { arcOutline, bevelBox, bevelPrism, lathe, part, taperedTube, type Triple } from '../assets/geometry.ts';
import { PALETTE } from '../assets/palette.ts';
import { boulder } from '../assets/props.ts';
import { campfirePieces } from '../assets/roadside.ts';
import { platePieces } from '../assets/still-lifes.ts';
import { Rift } from './rift.ts';
import type { BoonConfig, BoonKind, ObstacleConfig } from '../config/index.ts';
import { angleOf, clamp, damp, distance, sub, type Vec2 } from '../core/math.ts';
import { createRandom } from '../core/random.ts';
import { glowSprite, glowTexture } from './glow.ts';
import { solid } from './tokens.ts';

const TURN = Math.PI * 2;
const BRASS = { metal: 0.9, top: PALETTE.goldBright } as const;

type Waste = { dispose(): void }[];

/** Luz que não escreve na profundidade, para o que não é matéria. */
const light = (color: number, opacity: number) => new MeshBasicMaterial({ color, transparent: true, opacity, blending: AdditiveBlending, depthWrite: false, side: DoubleSide });

export abstract class Landmark {
  readonly root = new Group();
  protected readonly waste: Waste = [];

  constructor(at: Vec2, yaw = 0) {
    this.root.position.set(at.x, 0, at.z);
    this.root.rotation.y = yaw;
  }

  protected build(pieces: BufferGeometry[], width?: number): Group {
    const { group, waste } = solid(pieces, width);
    this.waste.push(...waste);
    return group;
  }

  protected glow(color: number, size: number, opacity: number, y: number, z = 0): Sprite {
    const sprite = glowSprite(color, size, opacity);
    sprite.position.set(0, y, z);
    this.waste.push(sprite.material);
    return sprite;
  }

  dispose(): void {
    this.root.removeFromParent();
    for (const thing of this.waste) thing.dispose();
  }
}

/** A boca de uma gruta: um arco velho encostado à rocha, com escuro lá dentro e uma lanterna à porta. */
export class CaveMouth extends Landmark {
  readonly #lamp: Sprite;
  readonly #breath: Sprite;
  #lit = 1;
  /** Quanto mais forte é a luz que sai lá de dentro. */
  readonly #day: number;

  /** `up`: em vez de escuro, vê-se a luz de lá de fora. */
  constructor({ a, facing = 0, radius: r }: ObstacleConfig, tones: { rock: number; rockTop: number }, up = false) {
    super(a, (facing * Math.PI) / 180);
    this.#day = up ? 3.4 : 1;
    const random = createRandom(Math.round(a.x * 97 + a.z * 31) >>> 0);
    const stone = { top: tones.rockTop };
    // O monte de onde ela sai: baixo à frente, alto atrás, para se ver o vão do alto.
    const mound = [
      [-1.75, 0.55, 0.15, 1.05], [1.8, 0.5, 0.1, 1.0], [-1.65, 1.5, -0.55, 0.95], [1.7, 1.45, -0.6, 0.95],
      [-0.85, 2.75, -0.85, 1.0], [0.8, 2.8, -0.9, 1.0], [0, 3.05, -1.1, 0.9], [-1.5, 0.8, -1.4, 1.35], [1.5, 0.85, -1.5, 1.35], [0, 1.6, -1.9, 1.7],
      [-2.35, 0.15, 0.55, 0.42], [2.45, 0.12, 0.4, 0.5], [2, 0.1, 1.15, 0.28],
    ].map(([x, y, z, size]) => boulder(size! * (r / 1.9), random, { at: [x!, y!, z!], rotate: [random() * 0.5, random() * 6, random() * 0.5], ...stone }, tones.rock));
    const stones = 9;
    const arch = Array.from({ length: stones }, (_, i) => {
      const [from, to] = [(i / stones) * Math.PI + 0.02, ((i + 1) / stones) * Math.PI - 0.02];
      return part(bevelPrism(arcOutline(1.02, i === 4 ? 1.62 : 1.45, from, to, 2), 0.5, 0.05), PALETTE.stone[i % 3]!, { at: [0, 1.35, 0.1 + (i === 4 ? 0.08 : 0)], top: PALETTE.stone[2] });
    });
    const jambs = [-1, 1].flatMap((side) => [0, 1, 2].map((row) =>
      part(bevelBox(0.46, 0.44, 0.54, 0.05), PALETTE.stone[(row + (side > 0 ? 1 : 0)) % 3]!, { at: [side * 1.24, 0.22 + row * 0.45, 0.34], rotate: [0, side * 0.05 * row, 0], top: PALETTE.stone[2] })));
    const steps = [0, 1, 2].map((i) => part(bevelBox(1.9 - i * 0.12, 0.1, 0.34, 0.03), [PALETTE.stoneDark, 0x5d5480, 0x3a3462][i]!, { at: [0, 0.1 + i * (up ? 0.17 : -0.02), 0.95 - i * 0.36] }));
    // A pedra de fecho traz um mostrador sem ponteiros.
    const seal = [
      part(bevelPrism(arcOutline(0.16, 0.21, 0, TURN * 0.999, 20), 0.03, 0.005), PALETTE.time, { at: [0, 2.68, 0.7], glow: 1 }),
      ...[0, 1, 2, 3].map((i) => part(new BoxGeometry(0.03, 0.07, 0.03), PALETTE.timeBright, { at: [Math.cos((i * TURN) / 4) * 0.1, 2.68 + Math.sin((i * TURN) / 4) * 0.1, 0.71], rotate: [0, 0, (i * TURN) / 4 + TURN / 4], glow: 1 })),
    ];
    const crystals = ([[-1.95, 0.35, 0.95, 0.24, 0.5], [-2.2, 0.22, 0.7, 0.16, 0.9], [2.2, 0.3, 0.85, 0.2, -0.6], [1.35, 2.35, 0.25, 0.16, -0.4]] as const).map(([x, y, z, size, lean]) =>
      part(new OctahedronGeometry(size).scale(0.6, 2.1, 0.6), PALETTE.violet, { at: [x, y, z], rotate: [0.1, x, lean], top: PALETTE.timeBright, glow: 0.45, flat: true }));
    const post = [
      part(taperedTube([[-1.72, 0, 1.15], [-1.74, 1, 1.15], [-1.7, 1.78, 1.15], [-1.38, 2, 1.2]], () => 0.05, { segments: 8, sides: 6 }), PALETTE.timber, { top: PALETTE.barkLight }),
      part(new CylinderGeometry(0.11, 0.09, 0.26, 6), 0xbfe6ff, { at: [-1.36, 1.7, 1.2], glow: 1 }),
      part(new CylinderGeometry(0.03, 0.15, 0.1, 6), PALETTE.iron, { at: [-1.36, 1.88, 1.2], metal: 0.6 }),
    ];
    // Escuro a sério: não apanha luz, e tapa o monte.
    const dark = new Mesh(new PlaneGeometry(2.1, 2.5), new MeshBasicMaterial({ color: up ? 0x9cc4f2 : 0x070411 }));
    dark.position.set(0, 1.1, 0.12);
    dark.rotation.x = -0.12;
    const floor = new Mesh(new PlaneGeometry(1.95, 0.8).rotateX(-Math.PI / 2), new MeshBasicMaterial({ color: 0x070411, transparent: true, opacity: 0.55, depthWrite: false }));
    floor.position.set(0, 0.17, 0.42);
    this.#lamp = this.glow(PALETTE.time, 2.6, 0.55, 1.7, 1.2);
    this.#lamp.position.x = -1.36;
    this.#breath = up ? this.glow(PALETTE.timeBright, 5.2, 0.2, 1.1, 0.7) : this.glow(PALETTE.violet, 2.4, 0.2, 0.8, 0.4);
    this.waste.push(dark.geometry, dark.material, floor.geometry, floor.material);
    this.root.add(this.build([...mound, ...arch, ...jambs, ...steps, ...seal, ...crystals, ...post], 0.03), dark, floor, this.#breath, this.#lamp);
  }

  /** `done`: já não há nada lá em baixo. */
  update(time: number, dt: number, done: boolean): void {
    this.#lit += ((done ? 0 : 1) - this.#lit) * damp(2, dt);
    this.#lamp.material.opacity = this.#lit * (0.5 + 0.07 * Math.sin(time * 6.1) + 0.05 * Math.sin(time * 9.7));
    this.#breath.material.opacity = this.#lit * this.#day * (0.17 + (this.#day > 1 ? 0.03 : 0.1) * Math.sin(time * 1.1));
  }
}

/** Relógio de sol. Num mundo com o Sol parado, a sombra dele ainda sabe para onde ir. */
export class Sundial extends Landmark {
  readonly #ring: Sprite;
  readonly #beam: Mesh<PlaneGeometry, ShaderMaterial>;
  #cast = 0;

  constructor({ a, radius: r, height: h }: ObstacleConfig, exit: Vec2) {
    super(a);
    const toExit = angleOf(sub(exit, a));
    const top = h + 0.06;
    const base = this.build([
      part(lathe([[0, -0.05], [r * 1.25, -0.05], [r * 1.25, 0.12], [r * 1.05, 0.2], [r * 0.62, 0.3], [r * 0.52, h * 0.6], [r * 0.7, h * 0.84], [r * 1.02, h * 0.9], [r * 1.02, h], [0, h]], 16), PALETTE.stone[1], { top: PALETTE.stone[2] }),
      part(new CylinderGeometry(r * 0.94, r * 0.94, 0.05, 28), PALETTE.brass, { ...BRASS, at: [0, h + 0.02, 0] }),
      ...Array.from({ length: 12 }, (_, i) => part(new BoxGeometry(r * (i % 3 ? 0.1 : 0.2), 0.03, r * 0.05), i % 3 ? PALETTE.iron : PALETTE.timeBright, { at: [Math.cos((i / 12) * TURN) * r * 0.76, top, Math.sin((i / 12) * TURN) * r * 0.76], rotate: [0, (-i / 12) * TURN, 0], glow: i % 3 ? 0 : 0.8 })),
      part(new TorusGeometry(r * 0.93, 0.035, 6, 32), PALETTE.goldBright, { at: [0, top, 0], rotate: [Math.PI / 2, 0, 0], metal: 1 }),
    ], 0.024);
    // O ponteiro está virado para onde a sombra há de cair.
    const pointer = this.build([
      part(bevelPrism([[-r * 0.5, 0], [r * 0.62, 0], [-r * 0.5, r * 0.95]], 0.07, 0.015), PALETTE.goldBright, { ...BRASS, at: [0, top, 0.035], glow: 0.15 }),
    ], 0.02);
    pointer.rotation.y = toExit - Math.PI / 2;
    this.#ring = this.glow(PALETTE.gold, 2.6, 0.3, h + 0.35);
    const material = new ShaderMaterial({
      uniforms: { uCast: { value: 0 }, uTime: { value: 0 }, uColor: { value: new Color(PALETTE.gold) }, uCore: { value: new Color(PALETTE.goldBright) } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: /* glsl */ `
        varying vec2 vUv; uniform float uCast; uniform float uTime; uniform vec3 uColor; uniform vec3 uCore;
        void main() {
          // Uma cunha que se afina, com traços a correr para longe.
          float side = abs(vUv.x - 0.5) * 2.0;
          float wide = mix(0.75, 0.16, vUv.y);
          float edge = smoothstep(wide, wide * 0.55, side);
          float shown = smoothstep(uCast, uCast - 0.12, vUv.y) * step(0.001, uCast);
          float ticks = smoothstep(0.35, 0.75, sin(vUv.y * 60.0 - uTime * 5.0) * 0.5 + 0.5);
          float alpha = edge * shown * (0.32 + 0.5 * ticks) * (1.0 - vUv.y * 0.75);
          gl_FragColor = vec4(mix(uColor, uCore, ticks), alpha);
          #include <colorspace_fragment>
        }`,
      transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide,
    });
    const reach = clamp(distance(a, exit) - 4, 5, 13);
    this.#beam = new Mesh(new PlaneGeometry(1.5, reach).rotateX(-Math.PI / 2).rotateY(Math.PI).translate(0, 0, reach / 2 + r), material);
    this.#beam.rotation.y = toExit;
    this.#beam.position.y = 0.14;
    this.#beam.renderOrder = 2;
    this.waste.push(this.#beam.geometry, material);
    this.root.add(base, pointer, this.#ring, this.#beam);
  }

  update(time: number, dt: number, read: boolean): void {
    this.#cast += ((read ? 1.12 : 0) - this.#cast) * damp(1.6, dt);
    this.#beam.visible = this.#cast > 0.01;
    this.#beam.material.uniforms.uCast!.value = this.#cast;
    this.#beam.material.uniforms.uTime!.value = time;
    this.#ring.material.opacity = 0.22 + 0.1 * Math.sin(time * 1.9) + this.#cast * 0.25;
  }
}

/** Que luz tem a areia de cada ampulheta. */
export const BOON_LIGHT: Record<BoonKind, number> = { swift: PALETTE.time, keen: PALETTE.gold, shell: PALETTE.violet, well: 0x8affd8 };

/** Uma ampulheta do tamanho de uma pessoa. Vira-se uma vez, e corre. */
export class Hourglass extends Landmark {
  readonly #body: Group;
  readonly #glow: Sprite;
  readonly #sand: Mesh[];
  #turn = 0;

  constructor({ at, kind }: BoonConfig, { radius: r, height: h }: Pick<ObstacleConfig, 'radius' | 'height'>) {
    super(at, Math.PI / 4);
    const color = BOON_LIGHT[kind];
    const half = h / 2;
    const plate = (y: number) => [
      part(new CylinderGeometry(r * 0.92, r, 0.12, 8), PALETTE.timber, { at: [0, y, 0], top: PALETTE.barkLight }),
      part(new TorusGeometry(r * 0.9, 0.04, 6, 24), PALETTE.brass, { ...BRASS, at: [0, y, 0], rotate: [Math.PI / 2, 0, 0] }),
    ];
    const posts = [0, 1, 2].map((i) => {
      const [x, z] = [Math.cos((i / 3) * TURN) * r * 0.78, Math.sin((i / 3) * TURN) * r * 0.78];
      return part(taperedTube([[x, -half + 0.05, z], [x * 1.05, -half * 0.5, z * 1.05], [x * 0.9, 0, z * 0.9], [x * 1.05, half * 0.5, z * 1.05], [x, half - 0.05, z]] as Triple[], () => 0.045, { segments: 10, sides: 6 }), PALETTE.brass, BRASS);
    });
    const bulb = (up: 1 | -1) => part(lathe(([[0.05, 0.02], [0.16, 0.16], [0.4, 0.38], [0.5, 0.62], [0.42, 0.84], [0.2, 0.9]] as const).map(([x, y]) => [x * r * 1.3, up * y * half] as const), 18), 0xcfe6ff, { glow: 0.12 });
    this.#body = new Group();
    this.#body.position.y = half + 0.3;
    this.#body.add(this.build([...plate(half - 0.05), ...plate(-half + 0.05), ...posts], 0.024));
    // Vidro por fora, areia com luz por dentro.
    const glass = this.build([bulb(1), bulb(-1)], 0.012);
    glass.traverse((node) => {
      if (node instanceof Mesh && node.material !== undefined && !Array.isArray(node.material)) Object.assign(node.material, { transparent: true, opacity: 0.3, depthWrite: false });
    });
    this.#sand = ([1, -1] as const).map((up) => {
      const pile = new Mesh(lathe(([[0, 0.06], [0.14, 0.17], [0.36, 0.38], [0.45, 0.6], [0, 0.66]] as const).map(([x, y]) => [x * r * 1.2, up * y * half] as const), 16), new MeshBasicMaterial({ color, side: DoubleSide }));
      this.waste.push(pile.geometry, pile.material);
      return pile;
    });
    this.#body.add(...this.#sand, glass);
    const foot = this.build([part(lathe([[0, -0.05], [r * 1.3, -0.05], [r * 1.24, 0.16], [r * 0.9, 0.26], [0, 0.26]], 10), PALETTE.stoneDark, { top: PALETTE.stone[1] })], 0.024);
    this.#glow = this.glow(color, 3.2, 0.4, half + 0.3);
    this.root.add(foot, this.#body, this.#glow);
  }

  /** `turned`: já se virou; `left`: quanto lhe falta, de 1 a 0, enquanto corre. */
  update(time: number, dt: number, turned: boolean, left: number): void {
    this.#turn = clamp(this.#turn + (turned ? dt * 1.5 : 0), 0, 1);
    const t = this.#turn;
    this.#body.rotation.z = Math.PI * (t * t * (3 - 2 * t) + Math.sin(t * Math.PI) * 0.06);
    // Antes de se virar, toda a areia está em baixo.
    const above = turned ? left : 0;
    this.#sand[1]!.scale.setScalar(Math.max(0.001, turned ? above ** 0.5 : 1));
    this.#sand[0]!.scale.setScalar(Math.max(0.001, turned ? (1 - above) ** 0.5 : 0.001));
    this.#glow.material.opacity = turned ? 0.1 + 0.3 * above : 0.32 + 0.12 * Math.sin(time * 2.3 + this.root.position.x);
  }
}

/** A corda por onde se desceu: sobe-se outra vez por aqui. */
export class Rope extends Landmark {
  constructor(at: Vec2) {
    super(at, Math.PI / 4);
    const rungs = Array.from({ length: 13 }, (_, i) => part(new CylinderGeometry(0.035, 0.035, 0.72, 6), PALETTE.barkLight, { at: [0, 0.35 + i * 0.52, 0], rotate: [0, 0, Math.PI / 2 + Math.sin(i * 1.7) * 0.05] }));
    const ropes = [-1, 1].map((side) => part(taperedTube([[side * 0.33, 0, 0.05], [side * 0.36, 2.2, 0], [side * 0.32, 4.5, 0.06], [side * 0.34, 7, 0]], () => 0.03, { segments: 16, sides: 5 }), 0xd9c49a));
    const ladder = this.build([...rungs, ...ropes], 0.016);
    // Um pouco para trás, para não ficar em cima de quem chega.
    ladder.position.z = -0.9;
    this.root.add(ladder);
  }
}

/** Uma placa no chão: brilha devagar enquanto espera, e fica em baixo e apagada até se voltar a armar. */
export class Plate extends Landmark {
  readonly #face: Group;
  readonly #ember: Sprite;
  #up = 1;

  constructor(at: Vec2) {
    super(at, Math.PI / 4);
    this.#face = this.build(platePieces(), 0.02);
    this.#ember = this.glow(PALETTE.danger, 2.5, 0.2, 0.25);
    this.root.add(this.#face, this.#ember);
  }

  update(time: number, dt: number, armed: boolean): void {
    this.#up += ((armed ? 1 : 0) - this.#up) * damp(armed ? 3 : 30, dt);
    this.#face.position.y = (this.#up - 1) * 0.055;
    this.#ember.material.opacity = this.#up * (0.2 + 0.09 * Math.sin(time * 2.6 + this.root.position.x));
  }
}

/** Por cima de quem tem alguma coisa a pedir: um ponteiro dourado que ainda não sabe para onde apontar. */
export class Plea extends Landmark {
  readonly #hand: Group;
  readonly #glow: Sprite;
  readonly #pool: Mesh<PlaneGeometry, MeshBasicMaterial>;
  #on = 0;

  constructor(at: Vec2, height: number) {
    super(at, Math.PI / 4);
    this.#hand = this.build([
      part(bevelPrism([[0, -0.36], [0.13, 0.06], [0, 0.26], [-0.13, 0.06]], 0.09, 0.02), PALETTE.goldBright, { metal: 0.5, glow: 0.6 }),
      part(bevelPrism(arcOutline(0.24, 0.29, 0.5, TURN - 0.5 + 0.35, 26), 0.05, 0.01), PALETTE.gold, { metal: 0.6, glow: 0.45, at: [0, -0.02, 0.02], rotate: [0, 0, -Math.PI / 2] }),
    ], 0.018);
    this.#hand.position.y = height + 0.75;
    this.#glow = this.glow(PALETTE.gold, 2, 0.5, height + 0.75);
    this.#pool = new Mesh(new PlaneGeometry(4.6, 4.6).rotateX(-Math.PI / 2), light(PALETTE.gold, 0.2));
    this.#pool.material.map = glowTexture();
    this.#pool.position.y = 0.11;
    this.waste.push(this.#pool.geometry, this.#pool.material);
    this.root.add(this.#hand, this.#glow, this.#pool);
  }

  /** `new`: quer pedir; `asked`: está à espera; `ready`: já se pode voltar; `kept`: está em paz. */
  update(time: number, dt: number, state: 'new' | 'asked' | 'ready' | 'kept'): void {
    this.#on += ((state === 'new' || state === 'ready' ? 1 : 0) - this.#on) * damp(4, dt);
    this.root.visible = this.#on > 0.01;
    this.#hand.scale.setScalar(Math.max(0.001, this.#on));
    this.#hand.rotation.y = Math.sin(time * 1.4) * 0.5;
    this.#hand.position.y += (Math.sin(time * 2.2) * 0.16) * dt;
    this.#glow.material.opacity = this.#on * (0.4 + 0.14 * Math.sin(time * 2.6));
    this.#pool.material.opacity = this.#on * 0.24;
  }
}

/** Um relógio de pé com o mostrador partido. Quem lhe der corda acorda o que ele deve. */
export class CursedClock extends Landmark {
  readonly #hands: Group[];
  readonly #glow: Sprite;
  readonly #pool: Mesh<PlaneGeometry, MeshBasicMaterial>;
  #awake = 0;
  #turned = 0;

  constructor({ a, facing = 45 }: ObstacleConfig) {
    super(a, (facing * Math.PI) / 180);
    const wood = { top: 0x7a5a78 } as const;
    const face = 2.12;
    const thorns = Array.from({ length: 7 }, (_, i) => {
      const angle = (i / 7) * TURN + 0.3;
      const [x, z] = [Math.cos(angle), Math.sin(angle)];
      return part(taperedTube([[x * 1.15, -0.1, z * 0.95], [x * 0.75, 0.35 + (i % 3) * 0.2, z * 0.62], [x * 0.5, 0.75 + (i % 2) * 0.5, z * 0.42], [x * 0.56, 1.2 + (i % 3) * 0.3, z * 0.38]] as Triple[], (t) => 0.09 * (1 - t * 0.85), { segments: 9, sides: 5 }), 0x2a1c38, { top: 0x5a4068 });
    });
    const body = this.build([
      part(bevelBox(1.35, 0.26, 0.95, 0.06), PALETTE.stoneDark, { at: [0, 0.1, 0], top: PALETTE.stone[1] }),
      part(bevelBox(0.98, 0.42, 0.66, 0.06), 0x3a2742, { at: [0, 0.42, 0], ...wood }),
      part(bevelBox(0.72, 1.1, 0.5, 0.05), 0x3a2742, { at: [0, 1.1, 0], ...wood }),
      part(bevelBox(0.5, 0.86, 0.06, 0.03), 0x120a1c, { at: [0, 1.1, 0.24] }),
      part(bevelBox(1.02, 0.9, 0.6, 0.08), 0x46304e, { at: [0, face, 0], ...wood }),
      part(bevelPrism([[-0.62, 0], [0.62, 0], [0.2, 0.38], [0, 0.5], [-0.2, 0.38]], 0.62, 0.04), 0x46304e, { at: [0, face + 0.42, -0.31], ...wood }),
      part(new CylinderGeometry(0.37, 0.37, 0.05, 26), 0xe6d8c2, { at: [0, face, 0.31], rotate: [Math.PI / 2, 0, 0] }),
      part(new TorusGeometry(0.38, 0.045, 7, 28), PALETTE.brass, { ...BRASS, at: [0, face, 0.32] }),
      ...Array.from({ length: 12 }, (_, i) => part(new BoxGeometry(i % 3 ? 0.05 : 0.1, 0.022, 0.02), 0x2a1530, { at: [Math.cos((i / 12) * TURN) * 0.29, face + Math.sin((i / 12) * TURN) * 0.29, 0.34], rotate: [0, 0, (i / 12) * TURN] })),
      // O vidro estalou de um lado ao outro.
      part(taperedTube([[-0.34, face + 0.12, 0.35], [-0.1, face + 0.02, 0.35], [0.02, face - 0.14, 0.35], [0.3, face - 0.2, 0.35]], () => 0.009, { segments: 6, sides: 4 }), 0x2a1530),
      // O pêndulo e os pesos.
      part(new CylinderGeometry(0.012, 0.012, 0.6, 5), PALETTE.brass, { ...BRASS, at: [0.05, 1.2, 0.29], rotate: [0, 0, 0.16] }),
      part(new CylinderGeometry(0.12, 0.12, 0.04, 18), PALETTE.goldBright, { ...BRASS, at: [0.1, 0.9, 0.29], rotate: [Math.PI / 2, 0, 0] }),
      // A chave de dar corda, espetada de lado, à espera de uma mão.
      part(new CylinderGeometry(0.03, 0.03, 0.26, 7), PALETTE.brass, { ...BRASS, at: [0.62, face - 0.12, 0.05], rotate: [0, 0, Math.PI / 2] }),
      ...[-1, 1].map((side) => part(new TorusGeometry(0.085, 0.026, 6, 14), PALETTE.goldBright, { at: [0.77, face - 0.12 + side * 0.09, 0.05], metal: 1 })),
      ...thorns,
    ], 0.024);
    this.#hands = [0.3, 0.2].map((length, i) => {
      const hand = new Group();
      hand.add(this.build([part(bevelPrism([[-0.025, -0.05], [0.025, -0.05], [0.012, length], [-0.012, length]], 0.02, 0.004), 0xff7a4c, { glow: 0.9 })], 0.008));
      hand.position.set(0, face, 0.36 + i * 0.02);
      return hand;
    });
    this.#glow = this.glow(0xff7a4c, 2.4, 0.2, face, 0.5);
    this.#pool = new Mesh(new PlaneGeometry(7, 7).rotateX(-Math.PI / 2), light(0xff6a3c, 0));
    this.#pool.material.map = glowTexture();
    this.#pool.position.y = 0.11;
    this.waste.push(this.#pool.geometry, this.#pool.material);
    this.root.add(body, ...this.#hands, this.#glow, this.#pool);
  }

  /** `idle`: à espera de corda; `awake`: a cobrar; `quiet`: já se pagou tudo. */
  update(time: number, dt: number, state: 'idle' | 'awake' | 'quiet'): void {
    this.#awake += ((state === 'awake' ? 1 : 0) - this.#awake) * damp(3, dt);
    this.#turned += dt * (state === 'quiet' ? 0 : 0.12 + 7 * this.#awake);
    // Anda para trás, e aos solavancos enquanto ninguém lhe mexe.
    const beat = state === 'idle' ? Math.floor(time * 1.2) * 0.12 : this.#turned;
    this.#hands[0]!.rotation.z = beat * 3;
    this.#hands[1]!.rotation.z = 2 + beat * 0.7;
    const calm = state === 'quiet' ? 0 : 0.2 + 0.09 * Math.sin(time * 2.4);
    this.#glow.material.opacity = calm + this.#awake * (0.4 + 0.12 * Math.sin(time * 11));
    this.#pool.material.opacity = calm * 0.4 + this.#awake * 0.28;
  }
}

const FLAMES = 5;

/** Uma fogueira pequena: o único sítio quente num raio de muitos passos. */
export class Campfire extends Landmark {
  readonly #flames: Mesh[];
  readonly #glow: Sprite;
  readonly #pool: Mesh<PlaneGeometry, MeshBasicMaterial>;

  constructor({ a, radius }: ObstacleConfig) {
    super(a, Math.PI / 4);
    this.root.add(this.build(campfirePieces(radius * 0.8, createRandom(Math.round(a.x * 53 + a.z * 17) >>> 0)), 0.02));
    const drop = lathe([[0, 0], [0.15, 0.1], [0.17, 0.24], [0.09, 0.5], [0, 0.82]], 7);
    const paints = [0xffb347, 0xffd98a, 0xff8a3c].map((color) => light(color, 0.55));
    this.waste.push(drop, ...paints);
    this.#flames = Array.from({ length: FLAMES }, (_, i) => {
      const flame = new Mesh(drop, paints[i % paints.length]!);
      const angle = (i / (FLAMES - 1)) * TURN;
      flame.position.set(i ? Math.cos(angle) * 0.13 : 0, 0.12, i ? Math.sin(angle) * 0.13 : 0);
      return flame;
    });
    this.#glow = this.glow(0xffb060, 3.4, 0.4, 0.6);
    this.#pool = new Mesh(new PlaneGeometry(9, 9).rotateX(-Math.PI / 2), light(0xffa050, 0.24));
    this.#pool.material.map = glowTexture();
    this.#pool.position.y = 0.11;
    this.waste.push(this.#pool.geometry, this.#pool.material);
    this.root.add(...this.#flames, this.#glow, this.#pool);
  }

  update(time: number): void {
    const breath = 0.08 * Math.sin(time * 7.3) + 0.06 * Math.sin(time * 12.1);
    this.#flames.forEach((flame, i) => {
      flame.scale.set(1 + 0.12 * Math.sin(time * 9 + i * 2), (i ? 0.72 : 1.05) + 0.22 * Math.sin(time * (8 + i) + i * 1.7), 1);
      flame.rotation.z = 0.12 * Math.sin(time * 5 + i * 2.3);
    });
    this.#glow.material.opacity = 0.38 + breath;
    this.#pool.material.opacity = 0.24 + breath * 0.6;
  }
}

/** O tempo dobrado entre dois sítios: um aro de relógio em pé, com o outro lado a girar lá dentro. */
export class FoldView extends Landmark {
  readonly #hoop: Group;
  readonly #glass: ShaderMaterial;
  readonly #glow: Sprite;
  #there = 0;

  constructor(at: Vec2) {
    super(at, Math.PI / 4);
    this.#hoop = this.build([
      part(new TorusGeometry(1.02, 0.075, 8, 48), PALETTE.gold, BRASS),
      ...Array.from({ length: 12 }, (_, i) => part(new BoxGeometry(0.07, i % 3 ? 0.14 : 0.26, 0.09), PALETTE.goldBright, { metal: 0.9, at: [Math.sin((i / 12) * TURN) * 1.12, Math.cos((i / 12) * TURN) * 1.12, 0], rotate: [0, 0, (-i / 12) * TURN] })),
    ], 0.02);
    this.#glass = new ShaderMaterial({
      transparent: true, depthWrite: false, side: DoubleSide,
      uniforms: { uTime: { value: 0 }, uOpen: { value: 0 }, uDeep: { value: new Color(0x1b1650) }, uTone: { value: new Color(PALETTE.time) }, uGold: { value: new Color(PALETTE.goldBright) } },
      vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
        uniform float uTime, uOpen; uniform vec3 uDeep, uTone, uGold; varying vec2 vP;
        void main() {
          float r = clamp(length(vP), 0.0, 1.0);
          float turn = atan(vP.y, vP.x);
          float arms = 0.5 + 0.5 * sin(turn * 3.0 + r * 9.0 - uTime * 2.2);
          float rim = smoothstep(0.55, 1.0, r);
          vec3 light = uDeep + uTone * (0.22 + 0.75 * arms * arms * r + 0.9 * rim * rim) + uGold * 0.5 * smoothstep(0.34, 0.0, r);
          gl_FragColor = vec4(light, uOpen * 0.94);
        }`,
    });
    const glass = new Mesh(new CircleGeometry(0.98, 40), this.#glass);
    this.#hoop.add(glass);
    // Inclinado para trás, para de cima se ver uma porta e não uma poça.
    this.#hoop.rotation.x = -0.62;
    this.#glow = this.glow(PALETTE.time, 4.2, 0, 1.25);
    this.waste.push(glass.geometry, this.#glass);
    this.root.add(this.#hoop, this.#glow);
  }

  /** Enquanto `open`, está lá. Devolve se já se fechou de todo. */
  update(time: number, dt: number, open: boolean): boolean {
    this.#there += ((open ? 1 : 0) - this.#there) * damp(open ? 4 : 7, dt);
    const { uTime, uOpen } = this.#glass.uniforms;
    uTime!.value = time;
    uOpen!.value = this.#there;
    this.#hoop.position.y = 1.4 + 0.06 * Math.sin(time * 1.7);
    this.#hoop.rotation.z = (1 - this.#there) * 2.4;
    this.#hoop.scale.setScalar(Math.max(0.001, this.#there));
    this.#glow.material.opacity = 0.34 * this.#there;
    return !open && this.#there < 0.02;
  }
}

/** Uma fenda pequena que ainda não se decidiu a fechar. */
export class LeakView extends Landmark {
  readonly #rift: Rift;
  readonly #ring: Mesh;
  readonly #edge: MeshBasicMaterial;
  #open = 0;
  #there = 1;

  constructor(at: Vec2, leash: number) {
    super(at);
    this.#rift = new Rift({ x: 0, z: 0 }, createRandom(Math.round(at.x * 71 + at.z * 13) >>> 0), 0.62);
    // Até onde se pode ir sem a largar.
    this.#edge = light(PALETTE.violet, 0);
    this.#ring = new Mesh(new TorusGeometry(leash, 0.06, 4, 96).rotateX(Math.PI / 2), this.#edge);
    this.#ring.position.y = 0.16;
    this.waste.push(this.#rift, this.#ring.geometry, this.#edge);
    this.root.add(this.#rift.root, this.#ring);
  }

  /** `idle`: por agarrar; `open`: segura por Lucius; `shut`: acabou. */
  update(time: number, dt: number, state: 'idle' | 'open' | 'shut'): void {
    this.#open += ((state === 'open' ? 1 : 0) - this.#open) * damp(3, dt);
    this.#there += ((state === 'shut' ? 0 : 1) - this.#there) * damp(3.5, dt);
    this.#rift.update(time, 0.15 + this.#open * 0.85, this.#there);
    this.#edge.opacity = this.#open * (0.42 + 0.12 * Math.sin(time * 4));
    this.#ring.visible = this.#open > 0.01;
  }
}
