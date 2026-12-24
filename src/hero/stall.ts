import type { ZoneConfig } from '../config/index.ts';
import { createRandom } from '../core/random.ts';
import data from '../data/happenings.json' with { type: 'json' };
import { type Hero, pay, stow, tierAt } from './hero.ts';
import { type Item, makeItem } from './items.ts';

const { prices, sealed } = data.caravan;

/** O que está à venda. Uma caixa fechada custa menos do que vale, mas não se sabe o que lá está. */
export interface Ware {
  item: Item;
  price: number;
  sealed: boolean;
}

/** A banca de Nell neste sítio: sempre a mesma, para não valer a pena sair e voltar a entrar. */
export function waresOf({ seed, level = 1 }: Pick<ZoneConfig, 'seed' | 'level'>): Ware[] {
  const random = createRandom((seed ^ 0x5ec0) >>> 0);
  const tier = tierAt(level);
  const show = (rarity: number): Ware => {
    const roll = random();
    const best = Math.min(4, rarity + (roll < 0.06 ? 2 : roll < 0.28 ? 1 : 0));
    return { item: makeItem({ id: -1, tier, rarity: best, ...(rarity === 2 ? {} : { slot: (['hood', 'coat', 'boots'] as const)[Math.floor(random() * 3)]! }) }, random), price: prices[best]! * tier, sealed: false };
  };
  const box = random();
  return [show(2), show(2), show(1), { item: makeItem({ id: -1, tier, rarity: box < 0.05 ? 4 : box < 0.3 ? 3 : 2 }, random), price: sealed * tier, sealed: true }];
}

/** Paga e leva. Devolve a peça, já com o nome dela na mala. */
export function buy(hero: Hero, { item, price }: Ware): Item | null {
  if (!pay(hero, { dust: price })) return null;
  const mine = { ...item, id: hero.nextId++ };
  stow(hero, mine);
  return mine;
}
