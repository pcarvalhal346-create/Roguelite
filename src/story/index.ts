import fratura from '../data/cutscenes/fratura.json' with { type: 'json' };
import prologo from '../data/cutscenes/prologo.json' with { type: 'json' };
import travessia from '../data/cutscenes/travessia.json' with { type: 'json' };
import type { Script } from './script.ts';

/** As cutscenes da campanha, pela ordem em que se veem. */
export const STORY = { prologo, fratura, travessia } as unknown as Record<StoryName, Script>;
export type StoryName = 'prologo' | 'fratura' | 'travessia';
