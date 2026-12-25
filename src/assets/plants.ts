import { BufferAttribute, BufferGeometry, Color, CylinderGeometry, IcosahedronGeometry, Vector3 } from 'three';
import { bevelBox, indexed, merge, part, taperedTube, withOutlineNormals, type Triple } from './geometry.ts';
import { PALETTE } from './palette.ts';

type Random = () => number;

/** `solid` leva contorno; `leaves` são as folhas soltas que lhe quebram a silhueta. */
export interface Plant {
  solid: BufferGeometry;
  full: BufferGeometry;
}

interface Foliage {
  low: number;
  high: number;
  light: number;
}

export const FOLIAGE = {
  green: { low: 0x24544c, high: 0x64914a, light: 0xc2c860 },
  teal: { low: 0x1e4a5c, high: 0x42837a, light: 0x98c694 },
  gold: { low: 0x74563a, high: 0xce9a3e, light: 0xffdc80 },
  violet: { low: 0x3e3468, high: 0x7c66a4, light: 0xc8aed8 },
  /** Árvores velhas da floresta, a meio de um outono que não acaba. */
  elder: { low: 0x5a3438, high: 0xb8662c, light: 0xf4b254 },
  amber: { low: 0x6a4a34, high: 0xc48a38, light: 0xf8d676 },
  dusk: { low: 0x1c3c4c, high: 0x3c706c, light: 0x9cbc90 },
  /** Já sem cor nenhuma: só luz. */
  silver: { low: 0x465070, high: 0x92a0b4, light: 0xe6ead8 },
  /** Neve pousada em cima de folhas que não caíram. */
  frost: { low: 0x5a7fa8, high: 0xc3d9ea, light: 0xffffff },
  rose: { low: 0x5c4058, high: 0xac7a84, light: 0xf4ccbc },
  /** Fuligem de fundição. */
  rust: { low: 0x3f2f48, high: 0x8a5348, light: 0xd89a68 },
  /** Papel recortado, de feira. */
  paper: { low: 0x6a4a8a, high: 0xe0b060, light: 0xfff0c0 },
  sea: { low: 0x1a4a62, high: 0x3f96a0, light: 0xa6e6d6 },
  /** Pinheiros: os das serras, e os que têm neve em cima. */
  pine: { low: 0x1e4650, high: 0x3f7a58, light: 0x9cbc66 },
  snowpine: { low: 0x2c4c78, high: 0x6c92b4, light: 0xffffff },
  /** Palmeiras da costa, e acácias da estepe. */
  palm: { low: 0x2c6440, high: 0x6aa648, light: 0xd6e070 },
  acacia: { low: 0x5c5230, high: 0x9a9a42, light: 0xe4d070 },
  /** Cerejeiras que nunca largaram a flor. */
  cherry: { low: 0x80406c, high: 0xe084ac, light: 0xffd8e4 },
} satisfies Record<string, Foliage>;

/** Triângulos soltos com normal e cor próprias. Fazer cada folha com `part` seria lento. */
class LeafBuilder {
  readonly #position: number[] = [];
  readonly #normal: number[] = [];
  readonly #color: number[] = [];
  readonly #glow: number[] = [];

  triangle(a: Vector3, b: Vector3, c: Vector3, normal: Vector3, base: Color, tip: Color = base, glow = 0): void {
    for (const [p, color] of [[a, base], [b, base], [c, tip]] as const) {
      this.#position.push(p.x, p.y, p.z);
      this.#normal.push(normal.x, normal.y, normal.z);
      this.#color.push(color.r, color.g, color.b);
      this.#glow.push(glow, 0, 1);
    }
  }

  build(): BufferGeometry {
    const geometry = new BufferGeometry();
    const set = (name: string, data: number[], size: number) =>
      geometry.setAttribute(name, new BufferAttribute(new Float32Array(data), size));
    set('position', this.#position, 3);
    set('normal', this.#normal, 3);
    set('color', this.#color, 3);
    set('aFx', this.#glow, 3);
    return geometry;
  }
}

type Puff = readonly [x: number, y: number, z: number, radius: number];

/** Copa em tufos: bolas irregulares com luz de conjunto, e folhas largas por cima, como pinceladas. */
function canopy(puffs: readonly Puff[], { low, high, light }: Foliage, leafCount: number, leafSize: number, random: Random): Plant {
  const centre = new Vector3();
  for (const [x, y, z] of puffs) centre.add(new Vector3(x, y, z).divideScalar(puffs.length));
  const bottom = Math.min(...puffs.map(([, y, , r]) => y - r * 0.8));
  const top = Math.max(...puffs.map(([, y, , r]) => y + r * 0.8));
  centre.y -= (top - bottom) * 0.12;
  const colors = [new Color(low), new Color(high), new Color(light)] as const;
  /** Escuro por baixo, vivo ao meio, claro no topo. */
  const shade = (y: number, lift = 0): Color => {
    const t = Math.min(1, Math.max(0, (y - bottom) / (top - bottom) + lift));
    return t < 0.62 ? colors[0].clone().lerp(colors[1], t / 0.62) : colors[1].clone().lerp(colors[2], ((t - 0.62) / 0.38) * 0.55);
  };
  /** Mistura da normal do tufo com a da copa inteira: a luz desenha a copa, não cada bola. */
  const soften = (p: Vector3, own: Vector3) => own.clone().lerp(p.clone().sub(centre).normalize(), 0.42).normalize();

  const solids = puffs.map(([x, y, z, r]) => {
    const ball = part(new IcosahedronGeometry(r, 1), high, { at: [x, y, z], scale: 1 });
    const position = ball.getAttribute('position');
    const normal = ball.getAttribute('normal');
    const color = ball.getAttribute('color');
    const [p, own, middle] = [new Vector3(), new Vector3(), new Vector3(x, y, z)];
    for (let i = 0; i < position.count; i++) {
      p.fromBufferAttribute(position, i).sub(middle);
      own.copy(p).normalize();
      const bump = 1 + 0.09 * Math.sin(own.x * 7 + x * 9 + r * 20) + 0.08 * Math.sin(own.z * 8 + own.y * 6 + z * 7);
      p.multiplyScalar(bump);
      p.y *= 0.84;
      p.add(middle);
      position.setXYZ(i, p.x, p.y, p.z);
      const n = soften(p, own);
      normal.setXYZ(i, n.x, n.y, n.z);
      shade(p.y).toArray(color.array, i * 3);
    }
    return ball;
  });

  const leaves = new LeafBuilder();
  const [dir, side, along] = [new Vector3(), new Vector3(), new Vector3()];
  /** Cada tufo de folhas apanha a sua luz: uns quase no escuro, outros acesos. */
  for (let made = 0, tries = 0; made < leafCount && tries < leafCount * 6; tries++) {
    const [x, y, z, r] = puffs[Math.floor(random() * puffs.length)]!;
    dir.set(random() - 0.5, random() * 0.9 - 0.32, random() - 0.5).normalize();
    const at = new Vector3(dir.x * r, dir.y * r * 0.84, dir.z * r).multiplyScalar(1.02).add(new Vector3(x, y, z));
    if (puffs.some(([px, py, pz, pr]) => Math.hypot(at.x - px, (at.y - py) / 0.84, at.z - pz) < pr * 0.97)) continue;
    made++;
    const normal = soften(at, dir);
    const color = shade(at.y, random() * 0.42 - 0.14);
    const dark = color.clone().multiplyScalar(0.74);
    side.set(random() - 0.5, random() - 0.5, random() - 0.5).cross(dir).normalize();
    along.crossVectors(dir, side);
    // Três folhas abertas em leque, um pouco levantadas da copa.
    const spin = random() * 6;
    for (let k = 0; k < 3; k++) {
      const a = spin + (k - 1) * 0.95;
      const size = leafSize * (0.8 + random() * 0.5);
      const out = side.clone().multiplyScalar(Math.cos(a)).addScaledVector(along, Math.sin(a)).addScaledVector(dir, 0.32).normalize();
      const wide = new Vector3().crossVectors(out, dir).normalize().multiplyScalar(size * 0.3);
      const middle = at.clone().addScaledVector(out, size * 0.45);
      const tip = at.clone().addScaledVector(out, size);
      leaves.triangle(at, middle.clone().add(wide), tip, normal, dark, color);
      leaves.triangle(at, middle.clone().sub(wide), tip, normal, dark, color);
    }
  }
  const solid = merge(solids);
  return { solid, full: merge([solid, leaves.build()]) };
}

function trunk(height: number, lean: number, branches: readonly Triple[], random: Random, thick = 1): BufferGeometry {
  const bend = (t: number): Triple => [lean * t * t, height * t, Math.sin(t * 3) * 0.09];
  const pieces = [
    part(taperedTube([bend(0), bend(0.35), bend(0.7), bend(1)], (t) => thick * (0.17 * (1 - t * 0.55) + 0.12 * (1 - t) ** 6), { segments: 6, sides: 7 }), PALETTE.bark, { top: PALETTE.barkLight }),
  ];
  const fork = bend(0.62);
  for (const [x, y, z] of branches) {
    pieces.push(
      part(taperedTube([fork, [fork[0] + (x - fork[0]) * 0.55, fork[1] + (y - fork[1]) * 0.3, z * 0.55], [x, y, z]], (t) => thick * (0.095 - 0.05 * t), { segments: 4, sides: 5 }), PALETTE.bark, { top: PALETTE.barkLight }),
    );
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + random();
    const d = (0.36 + random() * 0.12) * thick;
    pieces.push(part(taperedTube([[0, 0.24, 0], [Math.cos(a) * d * 0.5, 0.09, Math.sin(a) * d * 0.5], [Math.cos(a) * d, -0.05, Math.sin(a) * d]], (t) => thick * (0.1 - 0.07 * t), { segments: 3, sides: 5 }), PALETTE.bark));
  }
  return merge(pieces);
}

export type TreeKind = keyof typeof FOLIAGE;

/** Árvore antiga: tronco de muitos anos e uma copa em andares, larga como um telhado. */
function elderPlant(kind: TreeKind, random: Random): Plant {
  const height = 2.5;
  const lean = 0.3;
  const puffs: Puff[] = [
    [lean, height + 0.75, 0, 1.05], [lean + 1.25, height + 0.2, 0.2, 0.82], [lean - 1.2, height + 0.05, 0.35, 0.86], [lean + 0.25, height + 0.12, -1.2, 0.84],
    [lean + 0.1, height, 1.15, 0.8], [lean - 0.65, height + 1.25, -0.35, 0.72], [lean + 0.7, height + 1.3, 0.1, 0.62], [lean - 1.75, height - 0.45, -0.3, 0.5],
  ];
  const branches = [...puffs.slice(1, 5), puffs[7]!].map(([x, y, z]): Triple => [x * 0.82, y - 0.15, z * 0.82]);
  const crown = canopy(puffs, FOLIAGE[kind], 210, 0.34, random);
  const wood = trunk(height, lean, branches, random, 2);
  return { solid: withOutlineNormals(merge([wood, crown.solid])), full: indexed(merge([wood, crown.full])) };
}

/** Pinheiro: saias de ramos umas por cima das outras, recortadas em estrela. */
function pinePlant(kind: TreeKind, random: Random): Plant {
  const { low, high, light } = FOLIAGE[kind];
  const [dark, mid, tip] = [new Color(low), new Color(high), new Color(light)];
  const leaves = new LeafBuilder();
  const tiers = 5;
  const points = 9;
  for (let t = 0; t < tiers; t++) {
    const up = t / (tiers - 1);
    const [base, tall, wide] = [0.62 + t * 0.62, 1.12 - 0.2 * up, 1.24 - 0.92 * up ** 0.9];
    const turn = random() * 6;
    const lean = [(random() - 0.5) * 0.08, (random() - 0.5) * 0.08] as const;
    const apex = new Vector3(lean[0], base + tall, lean[1]);
    const ring = Array.from({ length: points * 2 }, (_, i) => {
      const a = turn + (i / (points * 2)) * Math.PI * 2;
      const out = wide * (i % 2 ? 0.72 : 1) * (0.92 + random() * 0.16);
      return new Vector3(Math.cos(a) * out, base - (i % 2 ? -0.1 : 0.12) - random() * 0.05, Math.sin(a) * out);
    });
    const under = new Vector3(0, base + 0.16, 0);
    ring.forEach((p, i) => {
      const next = ring[(i + 1) % ring.length]!;
      const middle = p.clone().add(next).multiplyScalar(0.5);
      const normal = middle.clone().setY(0).normalize().setY(0.72).normalize();
      // Cada ramo tem um lado aceso e outro na sombra.
      const [edge, crest] = [mid.clone().lerp(tip, i % 2 ? 0.16 : 0.5), mid.clone().lerp(tip, 0.1 + 0.3 * up)];
      leaves.triangle(p, next, apex, normal, edge, crest.lerp(dark, 0.12));
      leaves.triangle(next, p, under, new Vector3(normal.x, -0.5, normal.z).normalize(), dark, dark);
    });
  }
  const crown = leaves.build();
  const wood = part(taperedTube([[0, -0.1, 0], [0.02, 0.5, 0.01], [0, 1.2, 0]], (t) => 0.17 - 0.07 * t, { segments: 3, sides: 6 }), PALETTE.bark, { top: PALETTE.barkLight });
  return { solid: withOutlineNormals(merge([wood, crown])), full: indexed(merge([wood, crown])) };
}

/** Palmeira: um tronco curvo aos anéis, e folhas compridas que caem. */
function palmPlant(kind: TreeKind, random: Random): Plant {
  const { low, high, light } = FOLIAGE[kind];
  const [dark, mid, tip] = [new Color(low), new Color(high), new Color(light)];
  const top: Triple = [0.7, 3.1, 0.1];
  const wood = [
    part(taperedTube([[0, -0.1, 0], [0.12, 1, 0.02], [0.36, 2.1, 0.06], top], (t) => 0.2 - 0.09 * t, { segments: 9, sides: 7 }), 0x8a6a4c, { top: 0xb8926a }),
    ...[0, 1, 2].map((i) => part(new IcosahedronGeometry(0.13, 0), 0x6a4630, { at: [top[0] + Math.cos(i * 2.1) * 0.16, top[1] - 0.14, top[2] + Math.sin(i * 2.1) * 0.16] })),
  ];
  const leaves = new LeafBuilder();
  const fronds = 9;
  for (let f = 0; f < fronds; f++) {
    const a = (f / fronds) * Math.PI * 2 + random() * 0.4;
    const [reach, drop] = [1.35 + random() * 0.4, 0.75 + random() * 0.5];
    const [ox, oz] = [Math.cos(a), Math.sin(a)];
    const spine = (t: number) => new Vector3(top[0] + ox * reach * t, top[1] + 0.55 * Math.sin(t * 2.2) - drop * t * t, top[2] + oz * reach * t);
    const side = new Vector3(-oz, 0, ox);
    const joints = 6;
    for (let k = 0; k < joints; k++) {
      const [from, to] = [spine(k / joints), spine((k + 1) / joints)];
      const wide = 0.4 * Math.sin(((k + 0.7) / joints) * Math.PI * 0.92) + 0.04;
      const shade = mid.clone().lerp(tip, (k / joints) * 0.6);
      for (const s of [-1, 1]) {
        // Cada metade da folha cai para o seu lado, rasgada nas pontas.
        const out = to.clone().addScaledVector(side, s * wide).setY(to.y - wide * 0.55);
        leaves.triangle(from, to, out, new Vector3(side.x * s * 0.5, 0.85, side.z * s * 0.5).normalize(), s > 0 ? shade : shade.clone().lerp(dark, 0.42), shade);
      }
    }
  }
  const crown = leaves.build();
  return { solid: withOutlineNormals(merge(wood)), full: indexed(merge([...wood, crown])) };
}

/** Acácia: tronco que se abre cedo, e a copa espalmada em pratos. */
function acaciaPlant(kind: TreeKind, random: Random): Plant {
  const puffs: Puff[] = [[0.2, 2.35, 0, 0.72], [1.15, 2.05, 0.25, 0.62], [-0.85, 2.15, 0.3, 0.64], [0.35, 2.15, -0.95, 0.58], [0.1, 1.98, 0.95, 0.56], [1.75, 1.86, 0.1, 0.38], [-1.45, 1.95, -0.1, 0.4]];
  const crown = canopy(puffs, FOLIAGE[kind], 130, 0.27, random);
  // Achata-se tudo à volta do meio da copa: o que era bola passa a prato.
  for (const geometry of new Set([crown.solid, crown.full])) geometry.translate(0, -2.1, 0).scale(1, 0.5, 1).translate(0, 2.25, 0);
  const branches = puffs.slice(1, 5).map(([x, y, z]): Triple => [x * 0.85, y - 0.06, z * 0.85]);
  const wood = trunk(1.9, 0.2, branches, random, 0.95);
  return { solid: withOutlineNormals(merge([wood, crown.solid])), full: indexed(merge([wood, crown.full])) };
}

/** Copa larga em guarda-sol, ou alta em chama. */
export function treePlant(kind: TreeKind, random: Random): Plant {
  if (kind === 'elder') return elderPlant(kind, random);
  if (kind === 'pine' || kind === 'snowpine') return pinePlant(kind, random);
  if (kind === 'palm') return palmPlant(kind, random);
  if (kind === 'acacia') return acaciaPlant(kind, random);
  const tall = kind === 'teal' || kind === 'gold' || kind === 'dusk' || kind === 'silver';
  const height = tall ? 1.9 : 1.75;
  const lean = tall ? 0.16 : -0.22;
  const puffs: Puff[] = tall
    ? [[lean, height + 0.15, 0, 0.86], [lean + 0.5, height - 0.3, 0.25, 0.62], [lean - 0.55, height - 0.22, 0.1, 0.64], [lean + 0.05, height - 0.3, -0.5, 0.6], [lean - 0.05, height + 0.95, 0.02, 0.62], [lean + 0.03, height + 1.5, 0, 0.36]]
    : [[lean, height + 0.5, 0, 0.9], [lean + 0.82, height + 0.12, 0.15, 0.68], [lean - 0.78, height + 0.05, 0.3, 0.66], [lean + 0.2, height + 0.05, -0.78, 0.66], [lean + 0.12, height - 0.02, 0.76, 0.6], [lean - 0.4, height + 0.86, -0.25, 0.56]];
  const branches = puffs.slice(1, 4).map(([x, y, z]): Triple => [x * 0.8, y - 0.1, z * 0.8]);
  const crown = canopy(puffs, FOLIAGE[kind], 150, 0.31, random);
  const wood = trunk(height, lean, branches, random);
  return { solid: withOutlineNormals(merge([wood, crown.solid])), full: indexed(merge([wood, crown.full])) };
}

export function bushPlant(kind: TreeKind, random: Random): Plant {
  const { solid, full } = canopy([[0, 0.28, 0, 0.42], [0.42, 0.2, 0.1, 0.32], [-0.38, 0.22, 0.12, 0.34], [0.06, 0.2, -0.32, 0.3]], FOLIAGE[kind], 52, 0.22, random);
  return { solid: withOutlineNormals(solid), full: indexed(full) };
}

/** Tufo de relva. A cor vem do chão: aqui só se guarda a altura de cada vértice, de 0 a 1. */
export function grassTuft(random: Random, blades = 6): BufferGeometry {
  const leaves = new LeafBuilder();
  const up = new Vector3(0, 1, 0);
  const [base, tip] = [new Color(0, 0, 0), new Color(1, 1, 1)];
  const middle = new Color(0.55, 0.55, 0.55);
  for (let i = 0; i < blades; i++) {
    const a = (i / blades) * Math.PI * 2 + random();
    const root = new Vector3(Math.cos(a), 0, Math.sin(a)).multiplyScalar(0.05 + random() * 0.09);
    const height = 0.2 + random() * 0.15;
    const wide = new Vector3(-Math.sin(a + 0.6), 0, Math.cos(a + 0.6)).multiplyScalar(0.034);
    const knee = root.clone().add(new Vector3(Math.cos(a) * 0.05, height * 0.6, Math.sin(a) * 0.05));
    const end = root.clone().add(new Vector3(Math.cos(a) * 0.15, height, Math.sin(a) * 0.15));
    leaves.triangle(root.clone().add(wide), root.clone().sub(wide), knee, up, base, middle);
    leaves.triangle(knee.clone().addScaledVector(wide, 0.7), knee.clone().addScaledVector(wide, -0.7), end, up, middle, tip);
  }
  return leaves.build();
}

/** Mato rasteiro de folha larga: rosetas baixas, cada folha dobrada ao meio. Cinzento: a cor é de cada cópia. */
export function coverPlant(random: Random): BufferGeometry {
  const leaves = new LeafBuilder();
  const [dark, mid, tip] = [new Color(0.42, 0.44, 0.5), new Color(0.82, 0.84, 0.8), new Color(1.12, 1.12, 0.98)];
  for (let r = 0; r < 4; r++) {
    const turn = (r / 4) * Math.PI * 2 + random() * 0.9;
    const heart = new Vector3(Math.cos(turn) * 0.36 * (r ? 1 : 0.2), 0.03, Math.sin(turn) * 0.36 * (r ? 1 : 0.2));
    const [count, spin] = [6, random() * 6];
    for (let i = 0; i < count; i++) {
      const a = spin + (i / count) * Math.PI * 2 + (random() - 0.5) * 0.4;
      const [reach, lift] = [0.3 + random() * 0.12, 0.17 + random() * 0.12];
      const [out, side] = [new Vector3(Math.cos(a), 0, Math.sin(a)), new Vector3(-Math.sin(a), 0, Math.cos(a))];
      const belly = heart.clone().addScaledVector(out, reach * 0.55).setY(lift);
      const point = heart.clone().addScaledVector(out, reach).setY(lift * 0.62);
      for (const s of [-1, 1]) {
        const wing = belly.clone().addScaledVector(side, s * 0.1).setY(lift + 0.035);
        const normal = new Vector3(out.x * 0.3 - side.x * s * 0.35, 1, out.z * 0.3 - side.z * s * 0.35).normalize();
        const shade = s > 0 ? tip : mid;
        leaves.triangle(heart, belly, wing, normal, dark, shade);
        leaves.triangle(belly, point, wing, normal, mid, shade);
      }
    }
  }
  return leaves.build();
}

/** Flores do tempo: pétalas com luz própria, viradas para cima, que é de onde a câmara as vê. */
export function flowerCluster(color: number, heart: number, random: Random): BufferGeometry {
  const leaves = new LeafBuilder();
  const up = new Vector3(0, 1, 0);
  const [petal, edge, stem] = [new Color(color), new Color(color).lerp(new Color(0xffffff), 0.45), new Color(PALETTE.grassDeep)];
  const parts: BufferGeometry[] = [];
  for (let f = 0; f < 3; f++) {
    const turn = (f / 3) * Math.PI * 2 + random();
    const at = new Vector3(Math.cos(turn) * 0.13 * (0.5 + random()), 0.2 + random() * 0.16, Math.sin(turn) * 0.13);
    const size = 0.085 + random() * 0.03;
    const root = new Vector3(at.x * 0.4, 0, at.z * 0.4);
    leaves.triangle(root.clone().setX(root.x + 0.014), root.clone().setX(root.x - 0.014), at, up, stem);
    for (let k = 0; k < 5; k++) {
      const a = turn + (k / 5) * Math.PI * 2;
      const point = (angle: number, d: number, y: number) => new Vector3(at.x + Math.cos(angle) * d, at.y + y, at.z + Math.sin(angle) * d);
      const [left, right] = [point(a - 0.45, size * 0.72, 0.018), point(a + 0.45, size * 0.72, 0.018)];
      leaves.triangle(at, left, right, up, petal, petal, 0.55);
      leaves.triangle(left, right, point(a, size * 1.15, 0.03), up, petal, edge, 0.55);
    }
    parts.push(part(new CylinderGeometry(size * 0.26, size * 0.26, 0.012, 5), heart, { at: [at.x, at.y + 0.014, at.z], glow: 0.8 }));
  }
  return merge([leaves.build(), ...parts]);
}

/** Pedras caídas, meio enterradas: a cor vem de cada cópia. */
export function rockCluster(random: Random): BufferGeometry {
  const stones: readonly (readonly [number, number, number])[] = [[0, 0, 0.42], [0.4, 0.14, 0.26], [-0.32, 0.26, 0.2], [0.12, 0.44, 0.13]];
  return withOutlineNormals(merge(stones.map(([x, z, size]) =>
    part(bevelBox(size * (1.1 + random() * 0.4), size * (0.8 + random() * 0.3), size * (0.9 + random() * 0.4), size * 0.24, size * 0.13, random), 0xb4b0b8, { at: [x, size * 0.24, z], rotate: [random() * 0.5 - 0.25, random() * 6, random() * 0.5 - 0.25], top: 0xffffff }))));
}
