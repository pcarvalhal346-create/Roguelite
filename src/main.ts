import './ui/style.css';
import './ui/hud.css';
import './ui/touch.css';
import './ui/menus.css';
import './ui/cinema.css';
import { gameConfig } from './config/index.ts';
import { Game } from './game.ts';
import type { QualityChoice } from './rendering/quality.ts';

const host = document.querySelector<HTMLElement>('#game')!;

try {
  const query = new URLSearchParams(location.search);
  // `?quality=low` fixa a qualidade nesta visita, para experimentar ou medir.
  const game = new Game(host, gameConfig, { quality: (query.get('quality') ?? undefined) as QualityChoice });
  game.start();
  // Janela para os testes automáticos: `?debug` expõe o jogo, sem mudar o comportamento.
  if (query.has('debug')) Object.assign(window, { lucius: game });
} catch (error) {
  console.error(error);
  host.textContent = 'Não foi possível iniciar o jogo. É preciso um browser com WebGL 2 ativo.';
}
