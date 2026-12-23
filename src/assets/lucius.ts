import {
  BoxGeometry, type Bone, type BufferGeometry, CylinderGeometry, IcosahedronGeometry, type SkinnedMesh, SphereGeometry, TorusGeometry, Vector3,
} from 'three';
import { angleDelta, clamp, damp, lerp, smoothstep } from '../core/math.ts';
import { Cape } from './cape.ts';
import { CharacterBlueprint, CharacterModel } from './character-model.ts';
import { ellipse, faceDecal, lathe, part, type PartOptions, taperedTube, type Triple } from './geometry.ts';
import { type CharacterPose, type CharacterRig, HitFlash, plantFeet, reach } from './rig.ts';

const SCALE = 1.12;
const LEGS = { drop: 0.02, thigh: 0.42, shin: 0.42, sole: 0.07 };

const SKIN = 0xffd9bd;
const HAIR = 0xf7c948;
const HAIR_LIGHT = 0xffdd77;
/** A madeixa que a Fratura lhe deixou branca. */
const HAIR_MARKED = 0xf4f2ff;
const COAT = 0x35419c;
const COAT_DARK = 0x272f78;
const SHIRT = 0xf6f1ff;
const TROUSERS = 0xe6def2;
const BOOT = 0x3a2f66;
const TRIM = 0xf3bf55;
const FUR = 0xfbf7ff;

const HEAD: { centre: Triple; radii: Triple } = { centre: [0, 0.2, 0.005], radii: [0.166, 0.2, 0.178] };

/**
 * Lucius: mago do tempo, loiro e sereno, manto real com gola de pelo e um mostrador partido
 * a pairar atrás da cabeça como uma auréola. Um olho azul, outro dourado.
 */
const blueprint = new CharacterBlueprint()
  .bone('hips', null, 0, 0.92, 0)
  .bone('spine', 'hips', 0, 0.06, 0)
  .bone('chest', 'spine', 0, 0.2, 0)
  .bone('head', 'chest', 0, 0.31, 0.01)
  .bone('dial', 'chest', 0, 0.42, -0.3)
  .bone('skirt', 'hips', 0, 0.05, 0)
  .bone('armL', 'chest', 0.2, 0.2, 0)
  .bone('browL', 'head', 0.07, HEAD.centre[1] + 0.06, HEAD.centre[2] + 0.16)
  .bone('browR', 'head', -0.07, HEAD.centre[1] + 0.06, HEAD.centre[2] + 0.16)
  .bone('lids', 'head', 0, HEAD.centre[1] + 0.024, HEAD.centre[2])
  .bone('smile', 'head', 0, HEAD.centre[1] - 0.104, HEAD.centre[2] + 0.15)
  .bone('grave', 'head', 0, HEAD.centre[1] - 0.106, HEAD.centre[2] + 0.15)
  .bone('foreL', 'armL', 0, -0.26, 0)
  .bone('armR', 'chest', -0.2, 0.2, 0)
  .bone('foreR', 'armR', 0, -0.26, 0)
  .bone('legL', 'hips', 0.095, -0.02, 0)
  .bone('shinL', 'legL', 0, -0.42, 0)
  .bone('footL', 'shinL', 0, -0.42, 0)
  .bone('legR', 'hips', -0.095, -0.02, 0)
  .bone('shinR', 'legR', 0, -0.42, 0)
  .bone('footR', 'shinR', 0, -0.42, 0);

// Tronco: colete justo com botões, camisa branca no peito e cinto.
blueprint.add('spine', [
  part(lathe([[0.15, -0.12], [0.142, -0.04], [0.124, 0.06], [0.13, 0.16], [0.158, 0.28], [0.165, 0.36], [0.14, 0.43], [0.062, 0.47], [0.052, 0.53]], 20), COAT, { scale: [1, 1, 0.78] }),
  part(lathe([[0.146, -0.02], [0.15, 0.0], [0.146, 0.05], [0.138, 0.06]], 20), TRIM, { scale: [1.02, 1, 0.82], metal: 0.7 }),
  part(new BoxGeometry(0.075, 0.07, 0.03), TRIM, { at: [0, 0.022, 0.122], metal: 1 }),
  part(new SphereGeometry(0.1, 12, 10), SHIRT, { at: [0, 0.35, 0.055], scale: [0.72, 1.25, 0.72] }),
  part(taperedTube([[-0.1, 0.42, 0.06], [-0.06, 0.28, 0.128], [0, 0.1, 0.112]], () => 0.011, { sides: 5 }), TRIM, { metal: 0.6 }),
  part(taperedTube([[0.1, 0.42, 0.06], [0.06, 0.28, 0.128], [0, 0.1, 0.112]], () => 0.011, { sides: 5 }), TRIM, { metal: 0.6 }),
  ...[0.09, 0.15, 0.21].map((y) => part(new SphereGeometry(0.013, 8, 6), TRIM, { at: [0.035, y, 0.112], metal: 1 })),
]);

// Casaca aberta à frente, até ao joelho.
blueprint.add('skirt', [
  part(lathe([[0.27, -0.56], [0.262, -0.5], [0.222, -0.26], [0.15, 0.02]], 22, 0.62, Math.PI * 2 - 1.24), COAT_DARK, { scale: [1, 1, 0.92] }),
  part(lathe([[0.276, -0.575], [0.278, -0.55], [0.268, -0.505]], 22, 0.62, Math.PI * 2 - 1.24), TRIM, { scale: [1, 1, 0.92], metal: 0.4 }),
]);

// Gola de pelo: muitas bolas pequenas em duas camadas, com fecho e joia.
const fluff: ReturnType<typeof part>[] = [];
for (let i = 0; i < 46; i++) {
  const upper = i % 2 === 0;
  const angle = (i / 46) * Math.PI * 2;
  const front = Math.max(0, Math.cos(angle));
  const wobble = Math.sin(i * 12.9898) * 0.5 + 0.5;
  const reachOut = (upper ? 0.145 : 0.2) + wobble * 0.02;
  fluff.push(
    part(new IcosahedronGeometry(0.052 + wobble * 0.016, 1), FUR, {
      at: [Math.sin(angle) * reachOut * 1.12, (upper ? 0.245 : 0.19) - front * 0.05 + wobble * 0.012, Math.cos(angle) * reachOut * 0.86],
      scale: [1, 0.85, 1],
    }),
  );
}
blueprint.add('chest', [
  ...fluff,
  part(new CylinderGeometry(0.045, 0.045, 0.03, 12), TRIM, { at: [0, 0.135, 0.212], rotate: [Math.PI / 2 - 0.15, 0, 0], metal: 1 }),
  part(new IcosahedronGeometry(0.027, 1), 0x8fd4ff, { at: [0, 0.135, 0.232], glow: 0.8 }),
  part(taperedTube([[-0.14, 0.17, 0.18], [-0.08, 0.13, 0.208], [0, 0.135, 0.22]], () => 0.009, { sides: 5 }), TRIM, { metal: 1 }),
  part(taperedTube([[0.14, 0.17, 0.18], [0.08, 0.13, 0.208], [0, 0.135, 0.22]], () => 0.009, { sides: 5 }), TRIM, { metal: 1 }),
]);

// Cabeça e rosto. Os traços são formas coladas ao crânio, nítidas a qualquer distância.
const feature = (geometry: BufferGeometry, color: number, options: PartOptions = {}) => part(geometry, color, { face: true, ...options });
const eye = (side: 1 | -1, iris: number, irisDark: number) => {
  const x = 0.069 * side;
  const y = -0.022;
  return [
    feature(faceDecal(ellipse(x, y, 0.036, 0.04), HEAD, 0.003), 0xffffff),
    feature(faceDecal(ellipse(x - 0.003 * side, y - 0.002, 0.024, 0.036), HEAD, 0.005), irisDark),
    feature(faceDecal(ellipse(x - 0.003 * side, y - 0.011, 0.019, 0.022), HEAD, 0.007), iris, { glow: 0.35 }),
    feature(faceDecal(ellipse(x - 0.003 * side, y - 0.002, 0.009, 0.015), HEAD, 0.009), 0x1b1533),
    feature(faceDecal(ellipse(x + 0.007, y + 0.015, 0.0075, 0.009, 10), HEAD, 0.011), 0xffffff, { glow: 0.3 }),
    // A sobrancelha está à parte, para se poder mexer.
    feature(faceDecal([[x - 0.044 * side, y + 0.026], [x - 0.012 * side, y + 0.047], [x + 0.036 * side, y + 0.036], [x + 0.052 * side, y + 0.014], [x + 0.036 * side, y + 0.027], [x - 0.012 * side, y + 0.036]], HEAD, 0.01), 0x4a2e2c),
  ];
};
/** Traço colado ao crânio, mas preso a um osso só dele. */
const onBone = (bone: string, outline: readonly (readonly [number, number])[], lift: number, color: number) => {
  const [at, head] = [blueprint.restPosition(bone), blueprint.restPosition('head')];
  const centre: Triple = [HEAD.centre[0] - at.x + head.x, HEAD.centre[1] - at.y + head.y, HEAD.centre[2] - at.z + head.z];
  blueprint.add(bone, [feature(faceDecal(outline, { centre, radii: HEAD.radii }, lift), color)]);
};
for (const side of [1, -1]) {
  const [x, y] = [0.069 * side, -0.022];
  onBone(side > 0 ? 'browL' : 'browR', [[x - 0.04 * side, y + 0.076], [x + 0.012 * side, y + 0.094], [x + 0.052 * side, y + 0.074], [x + 0.012 * side, y + 0.083]], 0.008, 0xc08a2e);
  onBone('lids', ellipse(x, y, 0.043, 0.046), 0.019, SKIN);
  onBone('lids', [[x - 0.04, y - 0.02], [x, y - 0.034], [x + 0.04, y - 0.02], [x, y - 0.046]], 0.021, 0x4a2e2c);
}
onBone('smile', [[-0.034, -0.1], [-0.002, -0.109], [0.04, -0.092], [0.002, -0.119]], 0.006, 0x9c4a42);
onBone('grave', [[-0.03, -0.109], [0.002, -0.101], [0.032, -0.108], [0.002, -0.109]], 0.006, 0x9c4a42);
blueprint.add('head', [
  part(new CylinderGeometry(0.052, 0.058, 0.13, 12), SKIN, { at: [0, 0.0, -0.005] }),
  part(new SphereGeometry(1, 26, 20), SKIN, { face: true, at: HEAD.centre, scale: HEAD.radii }),
  part(new SphereGeometry(0.09, 14, 10), SKIN, { face: true, at: [0, 0.075, 0.062], scale: [1, 0.8, 1] }),
  part(new SphereGeometry(0.034, 10, 8), SKIN, { at: [0.166, 0.17, -0.01], scale: [0.5, 1.15, 0.85] }),
  part(new SphereGeometry(0.034, 10, 8), SKIN, { at: [-0.166, 0.17, -0.01], scale: [0.5, 1.15, 0.85] }),
  feature(faceDecal([[-0.004, -0.062], [0.013, -0.06], [0.004, -0.042]], HEAD, 0.004), 0xd99a7c),
  part(new SphereGeometry(0.014, 8, 6), TRIM, { at: [0.176, 0.12, -0.005], metal: 1, glow: 0.3 }),
  ...eye(1, 0x67b8ff, 0x2a4fb0),
  ...eye(-1, 0xffc857, 0xa8661c),
]);

// Cabelo: calota e madeixas penteadas para trás, com uma franja caída para o lado.
const lock = (points: Triple[], width: number, color: number) =>
  part(taperedTube(points, (t) => width * (0.55 + 0.75 * Math.sin(Math.min(1, t * 1.5 + 0.18) * Math.PI * 0.62)) * (1 - t ** 2.6), { segments: 10, sides: 8, squash: 0.62 }), color);
const hair: ReturnType<typeof part>[] = [
  part(new SphereGeometry(1, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.62), HAIR, { at: [0, 0.225, -0.02], scale: [0.18, 0.2, 0.19], rotate: [-0.38, 0, 0] }),
];
// Madeixas em cúpula: cada uma segue o crânio da testa à nuca e solta a ponta.
const COMB = [
  { z: 0.125, x: 0.105, y: 0.115 },
  { z: 0.04, x: 0.17, y: 0.2 },
  { z: -0.09, x: 0.188, y: 0.2 },
  { z: -0.185, x: 0.17, y: 0.125 },
  { z: -0.255, x: 0.2, y: 0.05 },
];
for (let i = 0; i < 11; i++) {
  const across = ((i - 5) / 5) * 1.3 + 0.08;
  const wave = Math.sin(i * 2.4);
  const points = COMB.map(({ z, x, y }, k): Triple => {
    const loose = k === 4 ? 1 : 0;
    return [
      Math.sin(across + (k === 1 ? 0.12 : 0)) * x + wave * 0.022 * loose,
      0.235 + Math.cos(across) * y + (k === 1 ? 0.02 * Math.cos(i * 1.7) : 0) + wave * 0.035 * loose,
      z - 0.03 * loose * Math.cos(i),
    ];
  });
  hair.push(lock(points, 0.054, i % 3 === 1 ? HAIR_LIGHT : HAIR));
}
for (const side of [1, -1] as const) {
  hair.push(
    lock([[0.15 * side, 0.3, 0.06], [0.198 * side, 0.2, 0.0], [0.2 * side, 0.1, -0.06], [0.235 * side, 0.0, -0.13]], 0.05, HAIR),
    lock([[0.14 * side, 0.25, -0.08], [0.19 * side, 0.13, -0.13], [0.15 * side, 0.0, -0.19], [0.2 * side, -0.09, -0.27]], 0.058, HAIR_LIGHT),
    lock([[0.06 * side, 0.22, -0.15], [0.09 * side, 0.08, -0.2], [0.05 * side, -0.04, -0.22], [0.1 * side, -0.13, -0.3]], 0.06, HAIR),
    lock([[0.128 * side, 0.34, 0.12], [0.172 * side, 0.27, 0.135], [0.176 * side, 0.17, 0.118], [0.158 * side, 0.09, 0.125]], 0.032, HAIR_LIGHT),
  );
}
hair.push(
  lock([[0.03, 0.385, 0.09], [-0.045, 0.385, 0.16], [-0.11, 0.31, 0.175], [-0.135, 0.23, 0.15]], 0.04, HAIR_MARKED),
  lock([[0.05, 0.39, 0.09], [0.02, 0.385, 0.17], [-0.025, 0.325, 0.2], [-0.05, 0.275, 0.195]], 0.03, HAIR),
  lock([[0.06, 0.385, 0.08], [0.1, 0.385, 0.145], [0.13, 0.31, 0.16], [0.15, 0.235, 0.135]], 0.036, HAIR_LIGHT),
);
blueprint.add('head', hair);

for (const side of ['L', 'R'] as const) {
  const elbow = { bone: `fore${side}`, weight: (_x: number, y: number) => clamp((-y - 0.2) / 0.12, 0, 1) };
  blueprint.add(`arm${side}`, [part(taperedTube([[0, 0.03, 0], [0, -0.13, 0], [0, -0.26, 0], [0, -0.4, 0], [0, -0.45, 0]], (t) => 0.068 - 0.018 * t, { segments: 12, sides: 10 }), COAT)], elbow);
  blueprint.add(`fore${side}`, [
    part(lathe([[0.052, -0.21], [0.075, -0.2], [0.078, -0.13], [0.058, -0.1]], 14), SHIRT),
    part(lathe([[0.066, -0.13], [0.07, -0.115], [0.062, -0.09]], 14), TRIM, { metal: 0.8 }),
    part(new SphereGeometry(0.047, 12, 10), SKIN, { at: [0, -0.255, 0.004], scale: [0.72, 1.15, 1] }),
    part(taperedTube([[0, -0.27, 0.03], [0, -0.31, 0.035], [0, -0.335, 0.025]], (t) => 0.018 * (1 - t * 0.5), { segments: 4, sides: 6 }), SKIN),
  ]);
  const knee = { bone: `shin${side}`, weight: (_x: number, y: number) => clamp((-y - 0.36) / 0.12, 0, 1) };
  blueprint.add(`leg${side}`, [part(taperedTube([[0, 0.05, 0], [0, -0.2, 0.008], [0, -0.42, 0.004], [0, -0.56, 0]], (t) => 0.094 - 0.034 * t, { segments: 12, sides: 11 }), TROUSERS)], knee);
  blueprint.add(`shin${side}`, [
    part(lathe([[0.052, -0.44], [0.058, -0.34], [0.074, -0.18], [0.082, -0.03], [0.09, 0.01]], 14), BOOT),
    part(lathe([[0.084, -0.045], [0.097, -0.015], [0.095, 0.022], [0.082, 0.026]], 14), TRIM, { metal: 0.8 }),
  ]);
  blueprint.add(`foot${side}`, [
    part(new SphereGeometry(0.06, 12, 9), BOOT, { at: [0, -0.025, 0.045], scale: [0.92, 0.62, 1.75] }),
    part(new BoxGeometry(0.075, 0.03, 0.18), 0x241c45, { at: [0, -0.055, 0.04] }),
  ]);
}

// Mostrador partido: aro incompleto, marcas das horas e dois ponteiros parados.
const dialParts = [
  part(new TorusGeometry(0.4, 0.013, 6, 44, Math.PI * 1.6), TRIM, { rotate: [0, 0, 0.35], glow: 0.62 }),
  part(new TorusGeometry(0.33, 0.007, 5, 36, Math.PI * 1.45), TRIM, { rotate: [0, 0, 0.75], glow: 0.55 }),
];
for (let i = 0; i < 12; i++) {
  if (i === 10 || i === 11) continue;
  const a = 0.36 + (i / 12) * Math.PI * 2;
  const long = i % 3 === 0;
  dialParts.push(
    part(new BoxGeometry(0.018, long ? 0.12 : 0.055, 0.014), TRIM, { at: [Math.cos(a) * 0.365, Math.sin(a) * 0.365, 0], rotate: [0, 0, a - Math.PI / 2], glow: long ? 0.8 : 0.5 }),
  );
}
blueprint.add('dial', dialParts);

const BLINK_EVERY = 3.7;

export class LuciusRig implements CharacterRig {
  readonly root;
  readonly body: SkinnedMesh;
  readonly #model = new CharacterModel(blueprint, { outline: 0.011, silhouette: 0x8fb8ff });
  readonly #flash = new HitFlash(this.#model.material);
  readonly #cape: Cape;
  readonly #b: Record<string, Bone>;
  #stride = 0;

  get gait(): number {
    return this.#stride;
  }

  /** 0 = passeio, 1 = corrida. */
  #run = 0;
  #lastSpeed = 0;
  #lastYaw = 0;
  /** Quanto está a travar (positivo) ou a arrancar (negativo), e quanto está a virar. */
  #brake = 0;
  #bank = 0;
  #time = 0;
  #castLeft = 0;
  #castArm: 'L' | 'R' = 'R';
  #castBoth = false;
  #dialSpin = 0;
  #mood = 0;

  constructor() {
    this.root = this.#model.root;
    this.body = this.#model.mesh;
    this.root.scale.setScalar(SCALE);
    this.#b = Object.fromEntries(blueprint.boneNames.map((n) => [n, this.#model.bone(n)]));
    this.#cape = new Cape({
      anchor: this.#b.chest!,
      offset: new Vector3(0, 0.2, -0.015),
      radius: { x: 0.2, z: 0.15 },
      arc: 3.9,
      length: 1.16,
      flare: 1.05,
      colors: { outer: 0x5a3fd0, lining: 0xa8c4ff, hem: 0xf3bf55 },
    });
  }

  get loose(): Cape['root'] {
    return this.#cape.root;
  }

  /** `both`: magia maior, com os dois braços e mais demorada. */
  cast(both = false): void {
    this.#castLeft = both ? 1.7 : 1;
    this.#castBoth = both;
    this.#castArm = this.#castArm === 'L' ? 'R' : 'L';
    this.#dialSpin += 7;
  }

  flash(color: number): void {
    this.#flash.start(color);
  }

  dispose(): void {
    this.#model.dispose();
    this.#cape.dispose();
  }

  update(pose: CharacterPose, dt: number): void {
    this.#time += dt;
    this.#flash.update(dt);
    this.#castLeft = Math.max(0, this.#castLeft - dt * 3.2);
    this.#dialSpin *= 1 - damp(3, dt);
    const { hips, spine, chest, head, dial, skirt } = this.#b as Record<'hips' | 'spine' | 'chest' | 'head' | 'dial' | 'skirt', Bone>;
    dial.rotation.z += (0.22 + this.#dialSpin) * dt;
    // Com o poder solto, o mostrador das costas abre-se e corre.
    const power = pose.action === 'raise' ? 1 : pose.action === 'brace' ? 0.6 : 0;
    this.#dialSpin += power * dt * 9;
    dial.scale.setScalar(dial.scale.x + (1 + 0.85 * power - dial.scale.x) * damp(2.6, dt));
    dial.position.y = 0.42 + Math.sin(this.#time * 1.3) * 0.018;

    if (pose.action === 'dead') this.#animateDeath(dt);
    else if (pose.action === 'dodge') this.#animateDodge(dt);
    else if (pose.action === 'raise') this.#animateRaise(dt);
    else if (pose.action === 'brace') this.#animateBrace(dt);
    else if (pose.action === 'land') this.#animateLanding(dt);
    else this.#animateMove(pose, dt);
    const moving = pose.action === 'move' ? pose.speed : 0;
    const height = plantFeet((name) => this.#b[name]!, LEGS, 1 - 0.45 * this.#run) + this.#float(moving);
    hips.position.y += (height - hips.position.y) * damp(pose.action === 'dead' ? 9 : 34, dt);

    const breathe = Math.sin(this.#time * 1.9);
    if (pose.action === 'move') {
      reach(spine, 0.02 * breathe + 0.06 * this.#run - 0.05 * (1 - this.#run), spine.rotation.y, -hips.rotation.z * 0.9, 14, dt);
      // Queixo erguido: a câmara vê-o de cima e a cara tem de aparecer. A cabeça não acompanha a ginga.
      const lean = hips.rotation.x + spine.rotation.x + chest.rotation.x;
      head.rotation.x = 0.03 * breathe - 0.18 - 0.75 * Math.max(0, lean);
      head.rotation.y = -(chest.rotation.y + hips.rotation.y) * 0.8 + Math.sin(this.#time * 0.6) * 0.08 * (1 - pose.speed);
      head.rotation.z = -(hips.rotation.z + spine.rotation.z + chest.rotation.z) * 0.7;
    }
    this.#express(pose.mood ?? 0, dt);
    skirt.rotation.x = 0.06 + (0.12 + 0.24 * this.#run) * pose.speed * pose.forward + 0.05 * Math.sin(this.#stride * 2) * pose.speed;
    hips.updateMatrixWorld();
    this.#cape.update(dt, SCALE);
    const { emissive, emissiveIntensity } = this.#model.material;
    this.#cape.flash(emissive, emissiveIntensity);
  }

  /** Pestaneja, e o rosto fecha-se quando a cena é grave. */
  #express(mood: number, dt: number): void {
    const { browL, browR, lids, smile, grave } = this.#b as Record<'browL' | 'browR' | 'lids' | 'smile' | 'grave', Bone>;
    this.#mood += (mood - this.#mood) * damp(7, dt);
    const sinceBlink = this.#time % BLINK_EVERY;
    const shut = Math.max(0, 1 - Math.abs(sinceBlink - 0.09) / 0.09);
    lids.scale.y = Math.max(0.001, shut);
    for (const [brow, side] of [[browL, 1], [browR, -1]] as const) {
      brow.rotation.z = 0.3 * side * this.#mood;
    }
    smile.scale.setScalar(this.#mood < 0.5 ? 1 : 0.001);
    grave.scale.setScalar(this.#mood < 0.5 ? 0.001 : 1);
  }

  #limbs(rate: number, dt: number, arm: [Triple, number][], leg: [Triple, number][]): void {
    (['L', 'R'] as const).forEach((side, i) => {
      reach(this.#b[`arm${side}`]!, ...arm[i]![0], rate, dt);
      reach(this.#b[`fore${side}`]!, arm[i]![1], 0, 0, rate, dt);
      reach(this.#b[`leg${side}`]!, ...leg[i]![0], rate, dt);
      reach(this.#b[`shin${side}`]!, leg[i]![1], 0, 0, rate, dt);
    });
  }

  /** A corrida tem um instante no ar a cada passada; o passeio quase não sobe. */
  #float(speed: number): number {
    const air = Math.abs(Math.cos(this.#stride + 0.35)) ** 1.4;
    return (air * (0.03 + 0.1 * this.#run) - 0.012) * speed;
  }

  /**
   * Dois andares próprios. A passear vai direito e sereno, com uma mão atrás das costas. A correr
   * solta-se: tronco para a frente, ombros a gingar e braços baixos, a ficarem para trás.
   */
  #animateMove({ speed, forward }: CharacterPose, dt: number): void {
    const { hips, chest } = this.#b as Record<'hips' | 'chest', Bone>;
    this.#feelMotion(speed, dt);
    const run = this.#run;
    // O passo avança como um ponteiro: demora-se no ar e assenta de repente.
    const tick = 1 + 0.32 * run * Math.sin(this.#stride * 2 + 0.6);
    this.#stride += dt * 11.6 * speed ** 0.6 * tick * (forward < -0.2 ? -1 : 1);
    const breathe = Math.sin(this.#time * 1.9);
    const idle = Math.max(0, 1 - speed * 4);
    const walk = 1 - run;
    // A passear, a passada é larga mesmo devagar: abranda-se a cadência, não o gesto.
    const pace = lerp(Math.min(1, speed * 2.5), speed, run);
    const wave = [Math.sin(this.#stride), Math.sin(this.#stride + Math.PI)] as const;
    const lift = [Math.cos(this.#stride), Math.cos(this.#stride + Math.PI)] as const;
    /** Os ombros chegam um pouco depois das ancas: é isso que dá a ginga. */
    const late = Math.sin(this.#stride - 0.55);

    reach(
      hips,
      (0.3 * run * speed - 0.03 * walk) * forward - 0.42 * this.#brake,
      wave[0] * (0.1 + 0.12 * run) * speed,
      (0.035 * walk + 0.085 * run) * lift[0] * speed + 0.03 * idle - this.#bank,
      18, dt,
    );

    const cast = this.#castLeft ** 1.4;
    const casting = this.#castArm === 'L' ? 0 : 1;
    const arm = ([0, 1] as const).map((i): [Triple, number] => {
      const side = i === 0 ? 1 : -1;
      if (this.#castLeft > 0.05 && this.#castBoth) return [[-1.75 * Math.min(1, cast * 2.2), side * -0.12, side * 0.42], -0.12];
      if (this.#castLeft > 0.05 && i === casting) return [[-1.62 * Math.min(1, cast * 2.2), 0, side * 0.06], -0.06];
      if (this.#castLeft > 0.05) return [[0.5 * cast - 0.1, 0, side * 0.35], -0.9 * cast - 0.2];
      const swing = Math.sin(this.#stride + (i ? 0 : Math.PI) - 0.45) * pace;
      const sway = 0.015 * breathe;
      // A mão esquerda descansa atrás das costas; a direita acompanha o passo sem pressa.
      const calm: [Triple, number] = i === 0
        ? [[0.62, -0.5, 0.2 + sway], -1.15]
        : [[swing * 0.42 - 0.03, 0, -0.13 - sway], -0.24 - 0.12 * Math.abs(swing)];
      const loose: [Triple, number] = [[0.52 + swing * 0.62, 0, side * (0.36 + 0.07 * wave[i])], -0.42 - 0.3 * Math.max(0, -swing)];
      return [
        [lerp(calm[0][0], loose[0][0], run), lerp(calm[0][1], loose[0][1], run), lerp(calm[0][2], loose[0][2], run)],
        lerp(calm[1], loose[1], run),
      ];
    });
    const leg = ([0, 1] as const).map((i): [Triple, number] => {
      const side = i === 0 ? 1 : -1;
      const reachOut = 0.52 * walk + 0.98 * run;
      const kick = Math.max(0, lift[i]);
      return [
        [
          -wave[i] * reachOut * pace - 0.2 * run * speed * forward + (i ? 0.05 : -0.1) * idle - 0.5 * Math.max(0, this.#brake) * (i ? 0.3 : 1),
          side * 0.16 * idle,
          side * 0.05 + 0.6 * this.#bank,
        ],
        (0.1 + 0.12 * run + kick * (0.62 * walk + 1.6 * run)) * pace + (i ? 0.05 : 0.14) * idle + 0.4 * Math.max(0, this.#brake),
      ];
    });
    this.#limbs(this.#castLeft > 0.05 ? 42 : 30, dt, arm, leg);
    reach(
      chest,
      -0.05 * walk,
      (this.#castBoth ? 0 : casting ? 0.5 : -0.5) * cast - late * (0.13 + 0.25 * run) * speed + 0.12 * idle,
      -late * 0.1 * run * speed,
      30, dt,
    );
  }

  /** O corpo sente o que faz: inclina-se nas curvas, atira-se ao arrancar e trava com os calcanhares. */
  #feelMotion(speed: number, dt: number): void {
    const yaw = this.root.rotation.y;
    const turning = angleDelta(this.#lastYaw, yaw) / Math.max(dt, 1e-3);
    const rushing = (speed - this.#lastSpeed) / Math.max(dt, 1e-3);
    this.#lastYaw = yaw;
    this.#lastSpeed = speed;
    this.#run += (smoothstep((speed - 0.42) / 0.36) - this.#run) * damp(9, dt);
    this.#brake += (clamp(-rushing * 0.11, -0.45, 0.6) - this.#brake) * damp(11, dt);
    this.#bank += (clamp(turning * 0.045, -0.24, 0.24) * speed - this.#bank) * damp(9, dt);
  }

  /** Um passo rasante, inclinado para a frente, com os braços para trás. */
  #animateDodge(dt: number): void {
    const { hips, chest, spine, head } = this.#b as Record<'hips' | 'chest' | 'spine' | 'head', Bone>;
    reach(hips, 0.62, 0, 0, 45, dt);
    reach(spine, 0.22, 0, 0, 45, dt);
    reach(chest, 0, 0.25, 0, 45, dt);
    reach(head, -0.55, 0, 0, 45, dt);
    this.#limbs(45, dt, [[[0.55, 0, 0.5], -0.35], [[0.75, 0, -0.45], -0.4]], [[[-1.25, 0, 0.05], 1.15], [[0.45, 0, -0.05], 0.55]]);
  }

  /** Peito aberto, um braço ao céu e o outro a segurar o chão: Lucius a pegar no tempo. */
  #animateRaise(dt: number): void {
    const { hips, chest, spine, head } = this.#b as Record<'hips' | 'chest' | 'spine' | 'head', Bone>;
    const strain = Math.sin(this.#time * 17) * 0.015;
    reach(hips, -0.05, 0, 0, 6, dt);
    reach(spine, -0.12, 0, 0, 6, dt);
    reach(chest, -0.1 + strain, 0.3, 0, 6, dt);
    reach(head, -0.34, -0.12, 0, 6, dt);
    this.#limbs(6, dt, [[[0.12, 0, 0.62], -0.35], [[-2.75 + strain, 0, -0.2], -0.12]], [[[-0.16, 0.2, 0.12], 0.12], [[0.24, -0.2, -0.12], 0.14]]);
  }

  /** Pés fincados e mãos à frente, contra uma força que o empurra. */
  #animateBrace(dt: number): void {
    const { hips, chest, spine, head } = this.#b as Record<'hips' | 'chest' | 'spine' | 'head', Bone>;
    const strain = Math.sin(this.#time * 19) * 0.02;
    reach(hips, 0.16, 0, 0, 7, dt);
    reach(spine, 0.14 + strain, 0, 0, 7, dt);
    reach(chest, 0.05, 0.22, 0, 7, dt);
    reach(head, 0.02, -0.16, 0, 7, dt);
    this.#limbs(7, dt, [[[-1.5 + strain, 0, 0.42], -0.28], [[-1.3 - strain, 0, -0.5], -0.5]], [[[-0.62, 0.1, 0.12], 0.62], [[0.5, -0.1, -0.12], 0.3]]);
  }

  /** Joelho e mão no chão, a travar a chegada. */
  #animateLanding(dt: number): void {
    const { hips, chest, spine, head } = this.#b as Record<'hips' | 'chest' | 'spine' | 'head', Bone>;
    reach(hips, 0.4, 0, 0, 22, dt);
    reach(spine, 0.42, 0, 0, 22, dt);
    reach(chest, 0.2, 0.3, 0, 22, dt);
    reach(head, -0.35, 0, 0, 12, dt);
    this.#limbs(22, dt, [[[0.75, 0, 0.75], -0.25], [[-1.05, 0, -0.12], -0.1]], [[[-1.75, 0.1, 0.12], 1.9], [[-0.35, 0, -0.1], 1.95]]);
  }

  #animateDeath(dt: number): void {
    const { hips, chest, spine, head } = this.#b as Record<'hips' | 'chest' | 'spine' | 'head', Bone>;
    reach(hips, 0.28, 0, 0.06, 5, dt);
    reach(spine, 0.4, 0, 0, 5, dt);
    reach(chest, 0.25, 0, 0, 5, dt);
    reach(head, 0.5, 0.15, 0, 5, dt);
    this.#limbs(5, dt, [[[-0.5, 0, 0.2], -0.35], [[-0.35, 0, -0.25], -0.5]], [[[-0.5, 0.1, 0.1], 1.75], [[-0.35, 0, -0.1], 1.8]]);
  }
}
