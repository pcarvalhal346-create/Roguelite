import './ui/style.css';
import { gameConfig } from './config/index.ts';
import { Game } from './game.ts';

const host = document.querySelector<HTMLElement>('#game')!;

try {
  const game = new Game(host, gameConfig);
  game.start();
  // Janela para os testes automáticos: `?debug` expõe o jogo, sem mudar o comportamento.
  if (new URLSearchParams(location.search).has('debug')) Object.assign(window, { lucius: game });
} catch (error) {
  console.error(error);
  host.textContent = 'Não foi possível iniciar o jogo. É preciso um browser com WebGL 2 ativo.';
}
