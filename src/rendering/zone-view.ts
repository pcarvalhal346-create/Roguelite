import {
  AdditiveBlending, type BufferGeometry, CatmullRomCurve3, Color, Euler, Group, InstancedMesh, MathUtils, Matrix4, Mesh, MeshBasicMaterial,
  type Material, PlaneGeometry, Quaternion, Vector3,
} from 'three';
import { merge, withOutlineNormals } from '../assets/geometry.ts';
import { outlineMaterial, toonMaterial, windUniforms } from '../assets/materials.ts';
import { LANTERN_FLAME, lanternGeometry } from '../assets/cavern.ts';
import '../assets/places.ts';
import '../assets/roadside.ts';
import '../assets/still-lifes.ts';
import { townHouse } from '../assets/town.ts';
import { workPieces } from '../assets/works.ts';
import { citadel } from '../assets/citadel.ts';
import { floorDialGeometry, type Ground, LAMP_LIGHT, lampGeometry, mushroomGeometry, OBSTACLE_MODELS, RUIN_MODELS, slabGeometry } from '../assets/props.ts';
import type { ZoneConfig } from '../config/index.ts';
import { angleOf, distance, lerpVec, sub, type Vec2, vec } from '../core/math.ts';
import { createRandom } from '../core/random.ts';
import { distanceToUnion } from '../world/collision.ts';
import { beyond, torn } from '../worldgen/passage.ts';
import { Cavern } from './cavern.ts';
import { glowSprite, glowTexture } from './glow.ts';
import { type Contact, Land } from './land.ts';
import { applyLook, lookOf, type LookSettings } from './looks.ts';
import { createMist, inTheAir } from './mist.ts';
import { type Exit, Gateway, Stairway } from './gateway.ts';
import { createLeaves, createMotes, createRain, Monument } from './monument.ts';
import { contactsOf, plantGroves, Vegetation } from './vegetation.ts';

const OUTLINE = 0.03;
/** Lado de um quarteirão de peças fixas, em metros. */
const BLOCK = 16;
/** Fiadas de lajes por metro de rua, e lajes por fiada. */
const ROW = 0.86;
/** Segundos que uma obra demora a sair do chão. */
const RISE = 0.95;
const LANES = 4;
/** Contra o preto, muitas poeiras pareciam estrelas. */
const MOTES_BELOW = 34;
const SLAB_KINDS = 3;
/** O que se desenha à parte, por se mexer ou por mudar; ver `landmarks.ts` e, para as casas, `#addHomes`. */
const APART = new Set(['home', 'mouth', 'sundial', 'hourglass', 'cursed', 'fire', 'spring']);
/** Até onde chegam os anéis de laje de um adro, para lá do mostrador. */
const COURT_EDGE = 5.6;

const NOWHERE: ReadonlySet<string> = new Set();

/** O mapa com as estradas que saem dele: só se veem, não se pisam. */
function withRoads(zone: ZoneConfig): ZoneConfig {
  const { way, back, sides = [] } = zone;
  const strips = beyond(zone);
  if (!strips.length) return zone;
  const [, ...on] = zone.road;
  const out = way?.reach ? strips[0] : undefined;
  const from = back?.reach ? strips[way?.reach ? 1 : 0] : undefined;
  const aside = strips.slice(strips.length - sides.length);
  return {
    ...zone, ground: [...zone.ground, ...strips],
    road: [...(from ? [from.b, back!.at, ...on] : zone.road), ...(out ? [way!.at, out.b] : [])],
    paths: [...(zone.paths ?? []), ...sides.map(({ at }, i) => [at, aside[i]!.b])],
  };
}

/** Todo o cenário de uma zona, construído a partir dos dados. Peças paradas juntam-se em poucas malhas. */
export class ZoneView {
  readonly root = new Group();
  /** O que resta hoje. Esconde-se quando uma cutscene mostra a cidade de antes. */
  readonly present = new Group();
  readonly look: LookSettings;
  readonly #zone: ZoneConfig;
  readonly #random: () => number;
  readonly #mist: ReturnType<typeof createMist>;
  readonly #motes: ReturnType<typeof createMotes>;
  readonly #leaves: ReturnType<typeof createLeaves> | null;
  readonly #rain: ReturnType<typeof createRain> | null;
  readonly #land: Land;
  readonly #vegetation: Vegetation;
  readonly #monument: Exit;
  /** O portão por onde se chegou. */
  readonly #back: Gateway | null;
  /** Os portões do lado, e para que sítio dá cada um. */
  readonly #sides: readonly { place: string; gate: Gateway }[];
  /** Só debaixo de terra. */
  readonly #cavern: Cavern | null;
  /** Pedra e madeira pousadas no chão, e a dos destroços que flutuam. */
  /** As casas de Evenfall, e a obra que se está a levantar. */
  #homes: Mesh[] | null = null;
  #rising: { who: string; age: number; pieces: Mesh[] } | null = null;
  readonly #grounded = inTheAir(toonMaterial(), { painted: true, grounded: true });
  readonly #floating = inTheAir(toonMaterial(), { painted: true });

  constructor(config: ZoneConfig) {
    const zone = (this.#zone = withRoads(config));
    const look = (this.look = lookOf(zone.look, zone.below, zone.air));
    applyLook(look);
    this.#mist = createMist(!look.cave);
    this.#random = createRandom(zone.seed);
    this.#motes = createMotes(look.motes, look.cave ? MOTES_BELOW : undefined);
    this.#leaves = look.leaves ? createLeaves(look.leaves) : null;
    this.#rain = look.rain ? createRain() : null;
    const { groves, lamps } = zone.scenery;
    const growths = plantGroves(zone, look, this.#random);
    const contacts: Contact[] = [
      ...contactsOf(growths),
      ...lamps.map((p) => ({ ...p, radius: 0.3 })),
      ...zone.obstacles.flatMap(({ a, b, radius }) => (b ? [0, 0.25, 0.5, 0.75, 1].map((t) => ({ ...lerpVec(a, b, t), radius })) : [{ ...a, radius: radius * 1.1 }])),
    ];
    this.#land = new Land(zone, groves.map((g) => ({ a: vec(g.x, g.z), b: vec(g.x, g.z), radius: g.radius })), contacts, look, lamps);
    this.#land.uniforms.uLantern.value.set(look.lampLight);
    this.#vegetation = new Vegetation(zone, look, this.#land, growths, this.#random);
    const { rock, rockLight } = look.colors;
    const bank = this.#land.relief ? 0.3 : 1;
    this.#monument = torn(zone) ? new Monument(zone, this.#floating, this.#random)
      : !zone.way ? { root: new Group(), open: 0, update() {}, reset() {} }
      : zone.way.kind === 'road' ? new Gateway(zone.way, zone.look, this.#random, 0, bank)
      : new Stairway(zone.way, { rock: look.cave?.tones.rock ?? rock, rockTop: look.cave?.tones.rockTop ?? rockLight });
    this.#back = zone.back ? new Gateway(zone.back, zone.look, this.#random, 1, bank) : null;
    if (this.#back) this.present.add(this.#back.root);
    this.#sides = (zone.sides ?? []).map((side) => ({ place: side.place, gate: new Gateway(side, side.look, this.#random, 0, bank) }));
    for (const { gate } of this.#sides) this.present.add(gate.root);
    this.present.add(this.#land.mesh, this.#vegetation.root, this.#monument.root);
    if (this.#land.relief) this.present.add(this.#land.relief.root);
    this.root.add(this.#mist.root, this.present, this.#motes.mesh);
    if (this.#leaves) this.present.add(this.#leaves.mesh);
    if (this.#rain) this.present.add(this.#rain.mesh);
    this.#cavern = look.cave ? new Cavern(look.cave, zone.playerStart, zone.road, this.#random) : null;
    if (this.#cavern) this.present.add(this.#cavern.root);
    this.#addFloor();
    this.#addObstacles();
    this.#addHomes();
    this.#addLamps();
    this.#addRuins();
    this.#addTown();
  }

  /** O céu só faz falta quando a câmara desce. */
  set sky(visible: boolean) {
    this.#mist.sky.visible = visible;
    if (this.#cavern) this.#cavern.ceiling = visible;
  }

  /** Quanta relva se desenha, de 0 a 1. */
  set density(value: number) {
    this.#vegetation.density = value;
  }

  /** `backOpen`: pode-se voltar atrás. `roads`: para onde já dão os portões do lado. */
  update(time: number, dt: number, focus: Vec2, exitOpen: boolean, backOpen = true, roads: ReadonlySet<string> = NOWHERE): void {
    windUniforms.uWindTime.value = time;
    this.#mist.update(focus.x, focus.z);
    this.#motes.update(time, focus.x, focus.z);
    this.#cavern?.update(time, focus);
    this.#leaves?.update(dt, focus.x, focus.z, this.#monument.open);
    this.#rain?.update(dt, focus.x, focus.z, this.#monument.open);
    this.#monument.update(time, dt, exitOpen);
    this.#back?.update(time, dt, backOpen);
    for (const { place, gate } of this.#sides) gate.update(time, dt, roads.has(place));
    this.#grow(dt);
    this.#land.uniforms.uFracture.value.z = this.#monument.open;
  }

  reset(): void {
    this.#monument.reset();
  }

  /** Quem muda de zona deita esta fora: na placa gráfica nada se apaga sozinho. */
  dispose(): void {
    this.root.removeFromParent();
    this.#monument.dispose?.();
    this.#land.dispose();
    this.root.traverse((node) => {
      if (node instanceof InstancedMesh) node.dispose();
      if (!(node instanceof Mesh)) return;
      (node.geometry as BufferGeometry).dispose();
      (node.material as Material).dispose();
    });
  }

  /** Uma malha com contorno por cada quarteirão de peças que nunca se mexem: as que estão longe do ecrã não se desenham. */
  #addSolid(pieces: BufferGeometry[], floating = false): Mesh[] {
    const blocks = new Map<string, BufferGeometry[]>();
    const middle = new Vector3();
    for (const piece of pieces) {
      piece.computeBoundingBox();
      piece.boundingBox!.getCenter(middle);
      const key = `${Math.floor(middle.x / BLOCK)},${Math.floor(middle.z / BLOCK)}`;
      const block = blocks.get(key);
      if (block) block.push(piece);
      else blocks.set(key, [piece]);
    }
    const outline = inTheAir(outlineMaterial(OUTLINE));
    const meshes = [...blocks.values()].flatMap((block) => {
      const geometry = withOutlineNormals(merge(block));
      const mesh = new Mesh(geometry, floating ? this.#floating : this.#grounded);
      mesh.castShadow = mesh.receiveShadow = true;
      return [mesh, new Mesh(geometry, outline)];
    });
    this.present.add(...meshes);
    return meshes;
  }

  /** O que se pisa: uma rua, um trilho ou um adro, e o mostrador no meio. */
  #addFloor(): void {
    const { road, paths = [], exit, scenery, ground, wide } = this.#zone;
    // No campo as estradas são de terra batida: só ficou uma ou outra laje.
    const field = this.#land.relief && wide;
    const { floor, slabs: stones, slabShade } = this.look;
    const random = this.#random;
    const kinds = Array.from({ length: SLAB_KINDS }, () => ({ matrices: [] as Matrix4[], tints: [] as Color[] }));
    const place = (at: Vector3, yaw: number, tilt: number, width: number, length: number, tint: Color) => {
      const kind = kinds[Math.floor(random() * SLAB_KINDS)]!;
      const turn = new Quaternion().setFromEuler(new Euler((random() - 0.5) * tilt, yaw, (random() - 0.5) * tilt, 'YXZ'));
      kind.matrices.push(new Matrix4().compose(at, turn, new Vector3(width, 1, length)));
      kind.tints.push(tint);
    };
    const tone = (): Color => new Color(stones[Math.floor(random() * 3)]!).lerp(new Color(slabShade), 0.12 + random() * 0.34);
    const free = (p: Vec2) => distanceToUnion(p, ground) <= -0.35 && distance(p, scenery.dial) >= scenery.dial.radius + 0.45;

    // Lajes da rua, mais soltas nas margens; num trilho, e nos caminhos por onde já ninguém passa, ficaram só algumas.
    for (const [way, lost] of [[road, field ? 0.8 : floor === 'trail' ? 0.55 : 0.06] as const, ...paths.map((path) => [path, field ? 0.9 : floor === 'trail' ? 0.72 : 0.36] as const)]) {
      const curve = new CatmullRomCurve3(way.map((p) => new Vector3(p.x, 0, p.z)), false, 'centripetal');
      const rows = Math.floor(curve.getLength() / ROW);
      for (let row = 0; row < rows; row++) {
        const t = (row + 0.5) / rows;
        const [c, ahead] = [curve.getPointAt(t), curve.getTangentAt(t)];
        const yaw = Math.atan2(ahead.x, ahead.z);
        let across = -LANES / 2 + (row % 2 ? 0.28 : -0.1);
        for (let lane = 0; lane < LANES; lane++) {
          const width = 0.8 + random() * 0.32;
          const middle = across + width / 2;
          across += width + 0.05;
          const margin = Math.abs(middle) / (LANES / 2);
          const p = vec(c.x + Math.cos(yaw) * middle, c.z - Math.sin(yaw) * middle);
          if (random() < lost + 0.42 * margin ** 3) continue;
          if (!free(p) || (floor === 'court' && distance(p, scenery.dial) < COURT_EDGE + scenery.dial.radius)) continue;
          const sunk = random() * 0.03 * (1 + margin);
          place(new Vector3(p.x, 0.012 - sunk, p.z), yaw + (random() - 0.5) * 0.05, 0.02 + 0.03 * margin, width, ROW - 0.05, tone());
        }
      }
    }
    // Adro: fiadas em círculo à volta do mostrador, a desfazerem-se para fora.
    for (let r = scenery.dial.radius + 0.55; floor === 'court' && r < scenery.dial.radius + COURT_EDGE; r += ROW) {
      const count = Math.round((r * Math.PI * 2) / 1.12);
      const out = (r - scenery.dial.radius) / COURT_EDGE;
      const start = random() * 6;
      for (let i = 0; i < count; i++) {
        const a = start + (i / count) * Math.PI * 2;
        const p = vec(scenery.dial.x + Math.cos(a) * r, scenery.dial.z + Math.sin(a) * r);
        if (random() < 0.05 + 0.5 * out ** 3 || !free(p)) continue;
        place(new Vector3(p.x, 0.012 - random() * 0.03 * (1 + out), p.z), Math.PI / 2 - a, 0.02 + 0.03 * out, (r * Math.PI * 2) / count - 0.05, ROW - 0.05, tone());
      }
    }
    // Para lá da saída continuam, a pairar, em direção ao relógio.
    for (let k = 0; k < (this.look.cave || !torn(this.#zone) ? 0 : 16); k++) {
      const t = 0.3 + (k / 16) * 0.9;
      const p = lerpVec(exit, scenery.clock, t);
      const side = (random() - 0.5) * 2.6;
      place(new Vector3(p.x + side, 0.1 + t * 1.5 + random() * 0.6, p.z - side), random() * 3, 0.3 + t * 0.6, 0.7 + random() * 0.5, 0.7 + random() * 0.4, tone());
    }
    for (const { matrices, tints } of kinds) {
      const slabs = new InstancedMesh(slabGeometry(random), inTheAir(toonMaterial({ rimStrength: 0.15 }), { painted: true, worn: true }), matrices.length);
      matrices.forEach((m, i) => {
        slabs.setMatrixAt(i, m);
        slabs.setColorAt(i, tints[i]!);
      });
      slabs.receiveShadow = true;
      slabs.computeBoundingSphere();
      this.present.add(slabs);
    }

    const dial = new Mesh(floorDialGeometry(scenery.dial.radius, random), inTheAir(toonMaterial({ rimStrength: 0.15 }), { painted: true }));
    dial.position.set(scenery.dial.x, 0, scenery.dial.z);
    dial.rotation.y = Math.PI / 4;
    dial.receiveShadow = true;
    this.present.add(dial);
  }

  /** Em Evenfall, as casas que já voltaram. */
  #addHomes(): void {
    const { haven } = this.#zone;
    if (!haven?.homes.length) return;
    this.#homes = this.#addSolid(haven.homes.flatMap(({ at, facing, seed, who, stage }) =>
      [townHouse(createRandom(seed), stage === 0), ...(stage ? Array.from({ length: stage }, (_, i) => i + 1) : [0]).filter((n) => !(this.#rising?.who === who && n === stage)).map((n) => workPieces(who, n))]
        .map((piece) => piece.rotateY(MathUtils.degToRad(facing)).translate(at.x, 0, at.z))));
  }

  /** Mais um degrau na casa de alguém, a levantar-se diante de quem vê. Devolve onde fica. */
  raise(who: string): Vec2 | null {
    const { haven } = this.#zone;
    const home = haven?.homes.find((one) => one.who === who);
    if (!home || !this.#homes) return null;
    this.#settle();
    home.stage++;
    this.#rising = { who, age: 0, pieces: [] };
    for (const mesh of this.#homes) this.#drop(mesh);
    this.#addHomes();
    const pieces = this.#addSolid([workPieces(who, home.stage)]);
    for (const mesh of pieces) {
      mesh.position.set(home.at.x, 0, home.at.z);
      mesh.rotation.y = MathUtils.degToRad(home.facing);
    }
    this.#rising.pieces = pieces;
    this.#grow(0);
    return home.at;
  }

  /** O que se levantou por último passa a fazer parte da casa. */
  #settle(): void {
    if (!this.#rising) return;
    for (const mesh of this.#rising.pieces) this.#drop(mesh);
    this.#rising = null;
  }

  #drop(mesh: Mesh): void {
    mesh.removeFromParent();
    mesh.geometry.dispose();
    if (mesh.material !== this.#grounded) (mesh.material as Material).dispose();
  }

  /** Cresce do chão, passa um pouco da altura, e assenta. */
  #grow(dt: number): void {
    const rising = this.#rising;
    if (!rising) return;
    rising.age += dt;
    const t = Math.min(1, rising.age / RISE);
    const tall = 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2;
    for (const mesh of rising.pieces) mesh.scale.set(0.8 + 0.2 * t, Math.max(0.001, tall), 0.8 + 0.2 * t);
  }

  #addObstacles(): void {
    const things = this.#zone.obstacles.filter(({ model }) => !APART.has(model));
    if (!things.length) return;
    this.#addSolid(
      things.map((o) => {
        const model = OBSTACLE_MODELS[o.model];
        if (!model) throw new Error(`Obstáculo sem modelo: "${o.model}"`);
        const b = o.b ?? o.a;
        // Uma carroça mostra sempre o lado que tem os relógios.
        const along = -Math.atan2(b.z - o.a.z, b.x - o.a.x);
        const yaw = o.b ? (o.facing !== undefined && Math.cos(along - Math.PI / 4) < 0 ? along + Math.PI : along) : o.facing !== undefined ? MathUtils.degToRad(o.facing) : this.#random() * 6;
        return model(o, this.#random).rotateY(yaw).translate((o.a.x + b.x) / 2, 0, (o.a.z + b.z) / 2);
      }),
    );
  }

  #addLamps(): void {
    const { lamps } = this.#zone.scenery;
    if (!lamps.length) return;
    const { lamp, lampLight, cave } = this.look;
    const hung = cave && lamp === 'lamp';
    const [geometry, height] = hung ? [lanternGeometry(this.#random), LANTERN_FLAME.y] : lamp === 'lamp' ? [lampGeometry(), LAMP_LIGHT] : [mushroomGeometry(this.#random), 0.9];
    const turns = lamps.map(() => this.#random() * 6);
    this.#addSolid(lamps.map(({ x, z }, i) => geometry.clone().rotateY(turns[i]!).translate(x, 0, z)));
    const poolGeometry = new PlaneGeometry(7, 7).rotateX(-Math.PI / 2);
    const poolMaterial = new MeshBasicMaterial({
      map: glowTexture(),
      color: lampLight,
      transparent: true,
      opacity: 0.2,
      blending: AdditiveBlending,
      depthWrite: false,
    });
    for (const [i, { x, z }] of lamps.entries()) {
      const glow = glowSprite(lampLight, cave ? 3.4 : 3, cave ? 0.38 : 0.34);
      const off = hung ? LANTERN_FLAME.x : 0;
      glow.position.set(x + Math.cos(turns[i]!) * off, height, z - Math.sin(turns[i]!) * off);
      const pool = new Mesh(poolGeometry, poolMaterial);
      pool.position.set(x, 0.1, z);
      this.present.add(glow, pool);
    }
  }

  /** Evenfall ao longe, no meio do campo. */
  #addTown(): void {
    const { town } = this.#zone.scenery;
    if (!town) return;
    const facing = angleOf(sub(this.#zone.exit, town));
    this.#addSolid(citadel(town.radius, town.homes, createRandom(759)).map((piece) => piece.rotateY(facing).translate(town.x, 0, town.z)));
  }

  #addRuins(): void {
    if (!this.#zone.scenery.ruins.length) return;
    const { colors, roofs } = this.look;
    const { relief } = this.#land;
    const ground: Ground = { turf: colors.grassDeep, turfTop: colors.grassMid, rock: colors.rockDark, rockTop: colors.rockLight, roof: roofs[0], roofTop: roofs[1] };
    this.#addSolid(
      this.#zone.scenery.ruins.filter((r) => !relief || relief.roomAt(r) > 2.4).map((r) => {
        const model = RUIN_MODELS[r.model];
        if (!model) throw new Error(`Ruína sem modelo: "${r.model}"`);
        // No vazio flutuam tortas; em terra firme estão pousadas, um pouco enterradas.
        const tilt = MathUtils.degToRad(r.tilt) * (relief ? 0.2 : 0.6);
        const turn = new Quaternion().setFromEuler(new Euler(tilt, MathUtils.degToRad(r.yaw), tilt * 0.6));
        return model(this.#random, ground).applyMatrix4(new Matrix4().compose(new Vector3(r.x, relief ? relief.heightAt(r) - 0.1 : r.y, r.z), turn, new Vector3(r.scale, r.scale, r.scale)));
      }),
      true,
    );
  }
}
