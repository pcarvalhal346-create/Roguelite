import adro from '../data/cutscenes/adro.json' with { type: 'json' };
import bosque from '../data/cutscenes/bosque.json' with { type: 'json' };
import fim from '../data/cutscenes/fim.json' with { type: 'json' };
import ii from '../data/cutscenes/ii.json' with { type: 'json' };
import iii from '../data/cutscenes/iii.json' with { type: 'json' };
import iv from '../data/cutscenes/iv.json' with { type: 'json' };
import v from '../data/cutscenes/v.json' with { type: 'json' };
import vi from '../data/cutscenes/vi.json' with { type: 'json' };
import vii from '../data/cutscenes/vii.json' with { type: 'json' };
import viii from '../data/cutscenes/viii.json' with { type: 'json' };
import descidas from '../data/cutscenes/descidas.json' with { type: 'json' };
import doze from '../data/cutscenes/doze.json' with { type: 'json' };
import emprestado from '../data/cutscenes/emprestado.json' with { type: 'json' };
import fimDoDia from '../data/cutscenes/fim-do-dia.json' with { type: 'json' };
import fratura from '../data/cutscenes/fratura.json' with { type: 'json' };
import meiaNoite from '../data/cutscenes/meia-noite.json' with { type: 'json' };
import pausa from '../data/cutscenes/pausa.json' with { type: 'json' };
import prologo from '../data/cutscenes/prologo.json' with { type: 'json' };
import silencio from '../data/cutscenes/silencio.json' with { type: 'json' };
import travessia from '../data/cutscenes/travessia.json' with { type: 'json' };
import type { Script } from './script.ts';

/** As cutscenes da campanha, pela ordem em que se veem. As zonas chamam-nas pelo nome. */
export const STORY = {
  prologo, fratura, travessia,
  bosque, emprestado, pausa, doze,
  adro, 'meia-noite': meiaNoite, silencio, 'fim-do-dia': fimDoDia,
  ...descidas, ...ii, ...iii, ...iv, ...v, ...vi, ...vii, ...viii, ...fim,
} as unknown as Readonly<Record<string, Script>>;
