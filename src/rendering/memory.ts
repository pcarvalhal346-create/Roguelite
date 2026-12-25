import { Color, type DirectionalLight, type HemisphereLight, type Object3D } from 'three';
import type { World } from '../world/world.ts';
import { LOOP } from '../world/last-seconds.ts';
import { City } from './city.ts';
import { Extra } from './extras.ts';

/** Na cidade de antes era noite, e a luz vinha das janelas. */
export const NIGHT = { sun: new Color(0x8c9cff), sunStrength: 1.15, sky: 1.05 };

/** A noite da festa, quando já não é uma cena: anda-se por ela. */
export class Memory {
  readonly #city: City;
  readonly #wren: Extra;
  readonly #world: World;
  #time = 0;

  constructor(parent: Object3D, world: World, onTick: () => void) {
    const { at, facing } = world.last!.config;
    this.#world = world;
    this.#city = new City(world.zone);
    this.#city.onTick = onTick;
    this.#wren = new Extra(parent, { model: 'wren', keys: [{ at: 0, x: at.x, z: at.z, facing }, { at: 1, x: at.x, z: at.z, facing }] });
    parent.add(this.#city.root);
  }

  set visible(visible: boolean) {
    this.#city.root.visible = visible;
    if (!visible) this.#wren.rig.root.visible = false;
  }

  light(sun: DirectionalLight, sky: HemisphereLight): void {
    sun.color.copy(NIGHT.sun);
    sun.intensity = NIGHT.sunStrength;
    sky.intensity = NIGHT.sky;
  }

  update(dt: number): void {
    const { holding, loop } = this.#world.last!;
    this.#time += dt;
    this.#city.gather();
    // O tempo só anda para lá do terceiro segundo a quem lhe deu a mão.
    this.#city.update(this.#time, dt, { clock: 1, tear: holding ? 0 : 0.25 * (loop / LOOP) ** 3, erase: 0, fall: 0, stranger: 0 });
    this.#wren.config.keys[1]!.act = this.#wren.config.keys[0]!.act = holding ? 'hold' : 'stand';
    this.#wren.update(this.#time, dt);
  }

  dispose(): void {
    this.#city.dispose();
    this.#wren.dispose();
  }
}
