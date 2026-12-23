import adro from '../data/cutscenes/adro.json' with { type: 'json' };
import bosque from '../data/cutscenes/bosque.json' with { type: 'json' };
import doze from '../data/cutscenes/doze.json' with { type: 'json' };
import fimDoDia from '../data/cutscenes/fim-do-dia.json' with { type: 'json' };
import fratura from '../data/cutscenes/fratura.json' with { type: 'json' };
import meiaNoite from '../data/cutscenes/meia-noite.json' with { type: 'json' };
import pausa from '../data/cutscenes/pausa.json' with { type: 'json' };
import prologo from '../data/cutscenes/prologo.json' with { type: 'json' };
import salto from '../data/cutscenes/salto.json' with { type: 'json' };
import silencio from '../data/cutscenes/silencio.json' with { type: 'json' };
import travessia from '../data/cutscenes/travessia.json' with { type: 'json' };
import type { Script } from './script.ts';

/** As cutscenes da campanha, pela ordem em que se veem. As zonas chamam-nas pelo nome. */
export const STORY = {
  prologo, fratura, travessia,
  bosque, salto, pausa, doze,
  adro, 'meia-noite': meiaNoite, silencio, 'fim-do-dia': fimDoDia,
} as unknown as Readonly<Record<string, Script>>;
