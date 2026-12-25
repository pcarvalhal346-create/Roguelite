import { type BufferGeometry, CircleGeometry, Color, Group, InstancedMesh, type Material, Matrix4, Mesh, PointLight, Quaternion, type Sprite, Vector3 } from 'three';
import { part, withOutlineNormals } from '../assets/geometry.ts';
import { outlineMaterial, toonMaterial, type ToonMaterial } from '../assets/materials.ts';
import { PALETTE } from '../assets/palette.ts';
import { clockFaceGeometry, clockHandGeometry, floorDialGeometry, LAMP_LIGHT, lampGeometry, slabGeometry } from '../assets/props.ts';
import { type Bystander, bystander } from '../assets/crowd.ts';
import { clockTower, townHouse } from '../assets/town.ts';
import type { ZoneConfig } from '../config/index.ts';
import { add, angleOf, clamp, distance, lerp, lerpAngle, normalize, scale, sub, type Vec2, vec } from '../core/math.ts';
import { createRandom } from '../core/random.ts';
import { glowSprite } from './glow.ts';
import { inTheAir } from './mist.ts';
import { Rift } from './rift.ts';

const HOUSE_KINDS = 6;
/** Altura do relógio na torre, antes de cair. */
const CLOCK_HEIGHT = 9.2;
/** O ponteiro grande salta a cada meio segundo. */
const TICK = 0.5;
const LAMP_GLOW = 0.5;
const WARMTH = 8;

/** `[r, f]` em metros a partir do centro da praça: para a direita e em direção à torre. */
const PEOPLE: readonly (readonly [r: number, f: number, who: Bystander])[] = [
  [-2.3, -4.6, 'ticketgirl'], [-2.9, -4.1, 'coatgirl'], [2.5, -3.2, 'magician'], [3.3, -3.7, 'assistant'], [-5.6, 0.6, 'nightkeeper'], [5.9, 1.4, 'teacher'],
  [-3.4, 4.2, 'cups'], [-4.1, 4.7, 'postman'], [4.9, 5.7, 'quarter'], [2.9, 3.1, 'coatboy'], [6.4, -6.6, 'watchman'], [-6.6, -7.2, 'carousel'],
];
/** Tamanho da figura sem cara, ao lado do guardião que será. */
export const STRANGER_SIZE = 0.87;

interface Piece {
  group: Group;
  material: ToonMaterial;
  line: Mesh;
  /** Segundos depois de o apagamento começar. */
  start: number;
  /** Dissolução com que já não resta nada. */
  full: number;
  height: number;
  tilt: number;
  base: Vector3;
  yaw: number;
  person: boolean;
  glow?: Sprite;
}

export interface CityState {
  /** 1 = relógio a andar, 0 = parado. */
  clock: number;
  tear: number;
  /** Segundos de apagamento. Ao contrário, a cidade refaz-se. */
  erase: number;
  fall: number;
  stranger: number;
}

/** A Rua dos Relojoeiros antes da Fratura. Constrói-se para uma cutscene e deita-se fora no fim. */
export class City {
  readonly root = new Group();
  onTick: () => void = () => {};
  readonly #pieces: Piece[] = [];
  readonly #face = new Group();
  readonly #hour: Mesh;
  readonly #minute: Mesh;
  readonly #rift: Rift;
  readonly #stranger: Piece;
  readonly #faceHome: Vector3;
  readonly #riftAt: Vec2;
  readonly #place: (r: number, f: number) => Vec2;
  readonly #waste: { dispose(): void }[] = [];
  /** Quem ainda não chegou à rua. */
  readonly #coming: (() => void)[];
  readonly #warmth = new PointLight(0xffc98a, WARMTH, 7.5, 1.4);
  #ticks = 0;
  #clockTime = 0;

  constructor(zone: ZoneConfig) {
    const random = createRandom(zone.seed + 7);
    const { dial, clock } = zone.scenery;
    const forward = normalize(sub(clock, dial));
    const right = vec(-forward.z, forward.x);
    this.#place = (r, f) => add(dial, add(scale(right, r), scale(forward, f)));
    this.#riftAt = this.#place(0, 8.6);
    const back = angleOf(scale(forward, -1));

    this.#pave(dial, back, random);

    const kinds = Array.from({ length: HOUSE_KINDS }, () => withOutlineNormals(townHouse(random)));
    this.#waste.push(...kinds);
    let kind = 0;
    const house = (r: number, f: number, towards: Vec2, tall: number) => {
      const group = this.#raise(kinds[kind++ % HOUSE_KINDS]!, this.#place(r, f), angleOf(towards) + (random() - 0.5) * 0.12, { height: 9, full: 2.5, random });
      group.scale.set(1, tall, 1);
    };
    for (const side of [-1, 1]) {
      const inward = scale(right, -side);
      for (let i = 0; i < 6; i++) house(side * (10.4 + (random() - 0.5) * 0.7), -12 + i * 4.3, inward, 0.94 + random() * 0.16);
      for (let i = 0; i < 6; i++) house(side * (15.6 + random()), -13.6 + i * 4.6, inward, 1.3 + random() * 0.2);
      for (let i = 0; i < 4; i++) house(side * (6.6 + i * 4.4), 21 + i * 0.6, scale(forward, -1), 1.05 + random() * 0.35);
      for (let i = 0; i < 3; i++) house(side * (2.2 + i * 4.5), -27, forward, 1 + random() * 0.3);
    }

    const tower = withOutlineNormals(clockTower(CLOCK_HEIGHT, clock.radius, random));
    this.#waste.push(tower);
    this.#raise(tower, this.#place(0, 14.2), back, { height: 24, full: 5.2, random, start: 4.2, tilt: 0.03 });

    this.#coming = PEOPLE.map(([r, f, who]) => {
      const yaw = random() * 6;
      return () => {
        const geometry = bystander(who);
        this.#waste.push(geometry);
        this.#raise(geometry, this.#place(r, f), yaw, { height: 2, full: 1.45, random, person: true });
      };
    });

    const dark = bystander('stranger');
    this.#waste.push(dark);
    this.#raise(dark, this.#place(0, 5.4), back, { height: 3.8, full: 1.75, random, person: true });
    this.#stranger = this.#pieces.pop()!;
    this.#stranger.group.scale.setScalar(STRANGER_SIZE);

    this.#hang(clock.radius, random);
    const front = this.#place(0, 13.7);
    this.#faceHome = new Vector3(front.x, CLOCK_HEIGHT, front.z);
    this.#face.rotation.y = back;
    [this.#hour, this.#minute] = this.#hands(clock.radius);

    this.#light(random);
    this.#rift = new Rift(this.#riftAt, random, 1.75);
    this.root.add(this.#face, this.#rift.root);
  }

  /** Chega uma pessoa por imagem: as doze de uma vez paravam a cena por um instante. */
  gather(): void {
    this.#coming.pop()?.();
  }

  update(time: number, dt: number, state: CityState): void {
    this.#runClock(dt, state.clock);
    this.#rift.update(time, state.tear, state.tear);
    this.#warmth.intensity = WARMTH * (1 - 0.75 * state.fall);
    const drop = state.fall ** 2;
    this.#face.position.set(this.#faceHome.x, lerp(CLOCK_HEIGHT, 1.6, drop), this.#faceHome.z);
    this.#face.rotation.z = 0.13 * drop;
    for (const piece of this.#pieces) this.#show(piece, clamp((state.erase - piece.start) / 2.3, 0, 1), state.tear, time);
    this.#stranger.group.visible = state.stranger > 0.001;
    this.#show(this.#stranger, 1 - state.stranger, 0, time);
    this.#stranger.group.position.copy(this.#stranger.base);
  }

  dispose(): void {
    this.root.removeFromParent();
    this.#rift.dispose();
    for (const thing of this.#waste) thing.dispose();
    for (const { material, line } of [...this.#pieces, this.#stranger]) {
      material.dispose();
      (line.material as Material).dispose();
    }
  }

  /** Põe uma peça de pé, com material próprio para se poder desfazer sozinha. */
  #raise(
    geometry: BufferGeometry,
    at: Vec2,
    yaw: number,
    { height, full, random, start, tilt = 0.34, person = false }: { height: number; full: number; random: () => number; start?: number; tilt?: number; person?: boolean },
  ): Group {
    const material = inTheAir(toonMaterial(), { painted: true, grounded: true });
    const group = new Group();
    const mesh = new Mesh(geometry, material);
    mesh.castShadow = mesh.receiveShadow = true;
    const line = new Mesh(geometry, inTheAir(outlineMaterial(person ? 0.0085 : 0.035)));
    group.add(mesh, line);
    group.position.set(at.x, 0, at.z);
    group.rotation.y = yaw;
    this.root.add(group);
    this.#pieces.push({
      group, material, line, height, full, yaw, person,
      tilt: (random() - 0.5) * tilt,
      base: group.position.clone(),
      start: start ?? distance(at, this.#riftAt) * 0.17 + random() * 0.9,
    });
    return group;
  }

  #show(piece: Piece, gone: number, tear: number, time: number): void {
    const { group, material, line, base, tilt, yaw, full, person, glow } = piece;
    material.toon.uDissolve.value = gone * full;
    line.visible = gone < 0.02;
    if (glow) glow.material.opacity = LAMP_GLOW * (1 - gone) ** 3;
    group.visible = gone < 1;
    // Sobe devagar, como se perdesse o peso antes de perder a forma.
    group.position.y = base.y + gone ** 2 * (person ? 1.4 : 3.2);
    group.rotation.z = tilt * gone;
    if (person) {
      const toRift = angleOf(sub(this.#riftAt, base));
      group.rotation.y = lerpAngle(yaw + Math.sin(time * 0.5 + yaw) * 0.12, toRift, clamp(tear * 1.4, 0, 1));
      group.rotation.x = Math.sin(time * 1.4 + yaw * 3) * 0.018 - 0.1 * tear;
    }
  }

  #runClock(dt: number, pace: number): void {
    this.#clockTime += dt * Math.round(pace);
    const ticks = Math.floor(this.#clockTime / TICK);
    if (ticks !== this.#ticks) {
      this.#ticks = ticks;
      this.onTick();
    }
    // Cada salto é brusco e fica a vibrar um instante.
    const since = this.#clockTime - ticks * TICK;
    const quiver = Math.exp(-since * 16) * Math.sin(since * 90) * 0.012;
    this.#minute.rotation.z = Math.max(0.06, 0.56 - ticks * 0.026) + quiver;
    this.#hour.rotation.z = -Math.PI * (4 / 3) + 0.05 - ticks * 0.0022;
  }

  /** Um só material para o que nunca se desfaz à vista. */
  #solid(geometry: BufferGeometry, options: { painted?: boolean; grounded?: boolean } = {}): Mesh {
    const material = inTheAir(toonMaterial({ rimStrength: 0.2 }), options);
    this.#waste.push(geometry, material);
    const mesh = new Mesh(geometry, material);
    mesh.receiveShadow = true;
    return mesh;
  }

  #hang(radius: number, random: () => number): void {
    const plate = this.#solid(part(new CircleGeometry(radius * 0.86, 40), 0xffdf9e, { glow: 0.62, top: 0xfff3cf }));
    plate.position.z = -0.12;
    const face = this.#solid(withOutlineNormals(clockFaceGeometry(radius, random, true)));
    const line = outlineMaterial(0.045);
    this.#waste.push(line);
    this.#face.add(plate, face, new Mesh(face.geometry, line));
    const halo = glowSprite(PALETTE.gold, radius * 4.6, 0.32);
    halo.position.z = 0.8;
    this.#waste.push(halo.material);
    this.#face.add(halo);
  }

  #hands(radius: number): [Mesh, Mesh] {
    return [[0.5, 0.055, 0.42], [0.76, 0.042, 0.62]].map(([length, width, depth]) => {
      const geometry = clockHandGeometry(radius * length!, radius * width!);
      const material = toonMaterial();
      material.color.set(0x3a2b52);
      this.#waste.push(geometry, material);
      const hand = new Mesh(geometry, material);
      hand.position.z = depth!;
      this.#face.add(hand);
      return hand;
    }) as unknown as [Mesh, Mesh];
  }

  #pave(dial: ZoneConfig['scenery']['dial'], yaw: number, random: () => number): void {
    const ground = this.#solid(part(new CircleGeometry(48, 48).rotateX(-Math.PI / 2), 0x6f648c));
    ground.position.set(dial.x, 0.004, dial.z);
    // Sem falhas: `0.5` é o acaso em que nenhuma pedra falta.
    const inlay = this.#solid(floorDialGeometry(dial.radius, () => 0.5), { painted: true });
    inlay.position.set(dial.x, 0.02, dial.z);
    inlay.rotation.y = yaw;

    const matrices: Matrix4[] = [];
    const [turn, up] = [new Quaternion(), new Vector3(0, 1, 0)];
    for (let row = -16; row <= 13; row++) {
      for (let lane = -8; lane <= 8; lane++) {
        const at = this.#place(lane * 1.06 + (row % 2 ? 0.5 : 0), row * 0.94);
        if (distance(at, dial) < dial.radius + 0.5) continue;
        turn.setFromAxisAngle(up, yaw + (random() - 0.5) * 0.03);
        matrices.push(new Matrix4().compose(new Vector3(at.x, 0.0 - random() * 0.02, at.z), turn, new Vector3(1.01, 1, 0.89)));
      }
    }
    const geometry = slabGeometry(random);
    const material = inTheAir(toonMaterial({ rimStrength: 0.15 }), { painted: true });
    const slabs = new InstancedMesh(geometry, material, matrices.length);
    this.#waste.push(geometry, material, slabs);
    matrices.forEach((m, i) => {
      slabs.setMatrixAt(i, m);
      slabs.setColorAt(i, new Color(PALETTE.stone[i % 3]!).lerp(new Color(PALETTE.stoneDark), 0.3 + random() * 0.45));
    });
    slabs.receiveShadow = true;
    this.root.add(ground, inlay, slabs);
  }

  #light(random: () => number): void {
    // O clarão do relógio na cara de quem está ao fundo da praça.
    const front = this.#place(0.9, -3.6);
    this.#warmth.position.set(front.x, 3, front.z);
    this.#waste.push(this.#warmth);
    this.root.add(this.#warmth);
    const lamp = withOutlineNormals(lampGeometry());
    this.#waste.push(lamp);
    for (const side of [-1, 1]) {
      for (const f of [-9, -2.6, 3.8, 10]) {
        const at = this.#place(side * 6.9, f);
        this.#raise(lamp, at, random() * 6, { height: 3, full: 1.7, random });
        const glow = glowSprite(PALETTE.gold, 4.6, LAMP_GLOW);
        glow.position.y = LAMP_LIGHT;
        this.#waste.push(glow.material);
        const piece = this.#pieces.at(-1)!;
        piece.group.add(glow);
        piece.glow = glow;
      }
    }
  }
}
