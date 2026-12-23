/** Ícones do jogo, desenhados à mão numa grelha de 48. Herdam a cor do texto. */
const ICONS = {
  /** Um estilhaço de tempo em voo. */
  attack: '<path d="M39 9 34 25 15 33 23 14Z" fill="currentColor"/><path d="M39 9 15 33" stroke="#17152f" stroke-width="1.6"/><path d="m9 29 5-5M19 39l5-2M8 40l6-6"/>',
  /** Lucius e o rasto que deixa. */
  dodge: '<path d="m27 11 12 13-12 13"/><path d="m17 14 9 10-9 10" opacity=".65"/><path d="m8 17 6 7-6 7" opacity=".35"/>',
  /** Um mostrador partido, com o tempo a andar para trás. */
  rewind: '<path d="M12.5 15A15 15 0 1 1 9.3 27"/><path d="M12 6.5V16h9.5"/><path d="M24 15.5V24l-6 4"/>',
  move: '<circle cx="24" cy="24" r="16"/><circle cx="28" cy="20" r="6" fill="currentColor"/>',
  pause: '<path d="M18 14v20M30 14v20" stroke-width="5"/>',
  turn: '<rect x="8" y="19" width="32" height="18" rx="3"/><path d="M13 12a16 16 0 0 1 22 0m0-6v6h-6"/>',
} as const;

export type IconName = keyof typeof ICONS;

export function icon(name: IconName): SVGSVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 48 48');
  svg.setAttribute('class', 'icon');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = ICONS[name];
  return svg;
}
