/**
 * Gravura de relojoeiro em SVG: latão, esmalte e linhas de torno. É a matéria de que é feita
 * toda a interface, por isso está num só sítio.
 */
const NS = 'http://www.w3.org/2000/svg';
const TURN = Math.PI * 2;

const n = (value: number): string => String(Math.round(value * 100) / 100);
/** Ponto à distância `r` do centro. `turn` vai de 0 a 1, no sentido dos ponteiros, a partir do meio-dia. */
const polar = (r: number, turn: number): string => `${n(Math.sin(turn * TURN) * r)} ${n(-Math.cos(turn * TURN) * r)}`;

export function engrave(viewBox: string, className: string, inner: string): SVGSVGElement {
  const node = document.createElementNS(NS, 'svg');
  node.setAttribute('viewBox', viewBox);
  node.setAttribute('class', className);
  node.setAttribute('aria-hidden', 'true');
  node.innerHTML = inner;
  return node;
}

/** Traços à volta de um mostrador, de `from` a `to`. `skip` deixa espaço para os traços maiores. */
export function ticks(count: number, from: number, to: number, skip = 0): string {
  let path = '';
  for (let i = 0; i < count; i++) {
    if (skip && i % skip === 0) continue;
    path += `M${polar(from, i / count)}L${polar(to, i / count)}`;
  }
  return path;
}

/** Guilloché: ondas fechadas que se cruzam, como as que um torno de rosetas grava no metal. */
export function rosette(radius: number, depth: number, petals: number, strands: number): string {
  const points = petals * 8;
  let path = '';
  for (let s = 0; s < strands; s++) {
    for (let i = 0; i < points; i++) {
      const turn = i / points;
      path += `${i ? 'L' : 'M'}${polar(radius + depth * Math.cos(turn * petals * TURN + (s / strands) * TURN), turn)}`;
    }
    path += 'Z';
  }
  return path;
}

const NUMERALS = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];

/** Metais e esmaltes partilhados por todos os desenhos da página. */
export function materials(): SVGSVGElement {
  const stops = (...list: [number, string][]) => list.map(([at, color]) => `<stop offset="${at}" stop-color="${color}"/>`).join('');
  const down = 'x1="0" y1="0" x2="0" y2="1"';
  return engrave(
    '0 0 1 1',
    'materials',
    `<defs>
      <linearGradient id="brass" x1="0" y1="0" x2="1" y2="1">${stops([0, '#fff1c9'], [0.22, '#e2ae58'], [0.48, '#8a5c2b'], [0.7, '#f3cd80'], [1, '#6a4622'])}</linearGradient>
      <linearGradient id="brass-down" ${down}>${stops([0, '#fff1c9'], [0.4, '#dda651'], [1, '#7b5127'])}</linearGradient>
      <linearGradient id="life" ${down}>${stops([0, '#ffa9ae'], [0.35, '#f0627a'], [1, '#9c2a50'])}</linearGradient>
      <linearGradient id="mana" ${down}>${stops([0, '#c6ecff'], [0.35, '#62b4f6'], [1, '#2a57ad'])}</linearGradient>
      <linearGradient id="steel" ${down}>${stops([0, '#fffdf4'], [0.5, '#e6dcc4'], [1, '#a0916f'])}</linearGradient>
      <radialGradient id="enamel" cx="0.42" cy="0.32" r="0.8">${stops([0, '#393270'], [0.5, '#1b1738'], [1, '#0b0919'])}</radialGradient>
      <pattern id="weave" width="5" height="5" patternUnits="userSpaceOnUse"><path d="M-1 6 6 -1M-1 1 1 -1M4 6 6 4" stroke="#fff" stroke-width="0.7" opacity="0.2"/></pattern>
    </defs>`,
  );
}

/** Mostrador grande dos menus. O lado direito é o que se vê; o resto fica fora do ecrã. */
export function wheelFace(): SVGSVGElement {
  const numerals = NUMERALS.map((text, i) => `<text transform="rotate(${i * 30}) translate(0 -77.5)">${text}</text>`).join('');
  return engrave(
    '-100 -100 200 200',
    'wheel-face',
    `<circle r="99" fill="#0b0919"/>
    <circle r="97.4" fill="url(#enamel)" fill-opacity="0.94"/>
    <circle r="98.2" fill="none" stroke="url(#brass)" stroke-width="1.5"/>
    <circle r="95.6" class="fine"/>
    <path d="${ticks(60, 90.5, 94.4, 5)}" class="fine"/>
    <path d="${ticks(12, 88.6, 94.4)}" stroke="url(#brass)" stroke-width="1.5"/>
    <circle r="87.4" class="fine"/><circle r="86.4" class="fine"/>
    <g class="numerals">${numerals}</g>
    <circle r="68.6" class="fine"/><circle r="67.4" class="fine"/>
    <path d="${rosette(54, 11, 30, 5)}" class="turned"/>
    <path d="${rosette(33, 8, 20, 5)}" class="turned"/>
    <circle r="41.6" class="fine"/><circle r="23" class="fine"/>`,
  );
}

/** Ponteiro com lua, deitado a apontar para a direita. O comprimento é 100. */
const HAND = `
  M-26 0a5 5 0 1 1 1.2 3.2L-2 1.5h54.6a7.4 7.4 0 0 0 14.4 .4l19.6 .3c4-3.6 7.6-2.2 13.4-2.2-5.8 0-9.4 1.4-13.4-2.2l-19.6 .3a7.4 7.4 0 0 0-14.4 .4H-2l-22.8-1.7A5 5 0 0 0-26 0Z
  M64.8 0a5 5 0 1 0-8.4 2.6A5.6 5.6 0 0 1 64.8 0Z`;

export function wheelHand(): SVGSVGElement {
  return engrave(
    '-32 -12 134 24',
    'wheel-hand',
    `<path d="${HAND}" fill="#07060f" opacity="0.55" transform="translate(0.8 2)" fill-rule="evenodd"/>
    <path d="${HAND}" fill="url(#steel)" fill-rule="evenodd"/>
    <circle r="6" fill="url(#brass)"/><circle r="6" fill="none" stroke="#2a1b0e" stroke-width="0.5"/>
    <circle r="3.4" fill="#1b1738" stroke="#ffe9b0" stroke-width="0.5"/>`,
  );
}

/** Aro com índices que envolve os ecrãs de fim. */
export function crown(): SVGSVGElement {
  return engrave(
    '-100 -100 200 200',
    'crown',
    `<circle r="98" fill="none" stroke="url(#brass)" stroke-width="0.7"/>
    <circle r="95.4" class="fine"/>
    <path d="${ticks(60, 90, 94, 5)}" class="fine"/>
    <path d="${ticks(12, 87, 94)}" stroke="url(#brass)" stroke-width="1.1"/>
    <path d="${rosette(78, 5.5, 48, 4)}" class="turned"/>
    <circle r="70.5" class="fine"/>
    <g class="crown-hand"><path d="M-0.8 -70 0 -97 0.8 -70 0 -66Z" fill="url(#steel)"/><circle cy="-66" r="2.2" fill="url(#brass)"/></g>`,
  );
}

/** Medalhão de uma habilidade: aro serrilhado, anel de recarga e esmalte. */
export function medallion(): SVGSVGElement {
  return engrave(
    '-50 -50 100 100',
    'medallion',
    `<circle r="49" fill="#0b0919" fill-opacity="0.72"/>
    <circle r="44.5" fill="none" stroke="url(#brass)" stroke-width="5"/>
    <path d="${ticks(72, 42.6, 46.4)}" stroke="#2a1b0e" stroke-width="1" opacity="0.65"/>
    <circle r="41.4" fill="#0b0919"/>
    <circle r="38" class="groove"/>
    <circle r="38" class="charge" pathLength="1" transform="rotate(-90)"/>
    <circle r="34.4" fill="url(#enamel)"/>
    <path d="${rosette(25, 9, 18, 4)}" class="turned"/>
    <circle r="34.4" class="glow"/>
    <path d="M-29 -14.5A32.4 32.4 0 0 1 18 -27C2 -24-17 -17-29 -14.5Z" fill="#fff" opacity="0.08"/>`,
  );
}

/** Base do manípulo tátil. */
export function stickBase(): SVGSVGElement {
  return engrave(
    '-50 -50 100 100',
    'stick-base',
    `<circle r="49" fill="#0b0919" fill-opacity="0.42"/><circle r="48" fill="none" stroke="url(#brass)" stroke-width="1.4"/>
    <path d="${ticks(60, 42, 45, 5)}" class="fine"/><path d="${ticks(12, 40.5, 45)}" stroke="url(#brass)" stroke-width="1.3"/>
    <path d="M0-37l3.4 5h-6.8ZM0 37l3.4-5h-6.8ZM-37 0l5-3.4v6.8ZM37 0l-5-3.4v6.8Z" fill="#ffe9b0" opacity="0.55"/>`,
  );
}

const BODY = 'M0 3.6 226 7.4Q231 11 226 14.6L0 18.4Z';

/** Barra em forma de ponteiro, a apontar para a direita: corpo, lua e agulha. */
export function gauge(kind: 'life' | 'mana'): SVGSVGElement {
  return engrave(
    '0 0 284 22',
    'gauge',
    `<clipPath id="gauge-${kind}"><path d="${BODY}"/></clipPath>
    <path d="M-2 0 228 4.6Q236 11 228 17.4L-2 22Z" fill="#0b0919" fill-opacity="0.86"/>
    <g clip-path="url(#gauge-${kind})">
      <rect class="lag" width="230" height="22"/>
      <rect class="past" width="230" height="22"/>
      <rect class="fill" width="230" height="22" fill="url(#${kind})"/>
      <rect class="fill" width="230" height="22" fill="url(#weave)"/>
      <path d="M57.5 0v22M115 0v22M172.5 0v22" stroke="#0b0919" stroke-width="1.2" opacity="0.5"/>
    </g>
    <path d="M-2 1.4 227.4 5.8Q234 11 227.4 16.2L-2 20.6" fill="none" stroke="url(#brass-down)" stroke-width="1.1"/>
    <path d="M232 11a7 7 0 1 1 14 0 7 7 0 0 1-14 0Zm2.6.9a4.4 4.4 0 1 0 6-5 5.2 5.2 0 0 1-6 5Z" fill="url(#brass)" fill-rule="evenodd"/>
    <path d="M246 10.2Q254 6.4 262 9.9L283 11 262 12.1Q254 15.6 246 11.8Z" fill="url(#brass-down)"/>
    <path class="mark" d="M-4 -2h8L.7 4.4V17.6L4 24h-8l3.3-6.4V4.4Z"/>`,
  );
}

/** Fio de latão com um losango, para separar o que é título do que é texto. */
export function rule(): SVGSVGElement {
  return engrave('0 0 240 8', 'rule', '<path d="M0 4 104 3.4v1.2ZM240 4 136 3.4v1.2ZM120 0l5 4-5 4-5-4Z" fill="url(#brass)"/><path d="M109 4l2-1.6L113 4l-2 1.6ZM127 4l2-1.6L131 4l-2 1.6Z" fill="url(#brass)"/>');
}

/** Três riscos feitos à mão: nenhum é igual ao outro. */
const TALLY = ['M492 104 506 98 499 236 489 243Z', 'M531 92 546 88 535 239 525 244Z', 'M572 97 586 90 573 232 562 240Z'];

/**
 * O nome do jogo, e a contagem ao lado: três riscos dados, e o quarto, que é a Fratura.
 * Atrás das letras ficam os contornos de onde estiveram há instantes.
 */
export function logo(): SVGSVGElement {
  const words = (extra: string) => `<g ${extra}><text class="small" x="22" y="92">Count to</text><text x="54" y="238">Four</text></g>`;
  const strokes = (extra: string) => `<g ${extra}>${TALLY.map((d) => `<path d="${d}"/>`).join('')}</g>`;
  const echoes = [36, 24, 12].map((shift, i) => `<g transform="translate(${-shift} ${shift * 0.16})" opacity="${0.22 + i * 0.2}">${words(`class="echo" stroke="${i === 1 ? '#6fc3ff' : '#9a78ff'}"`)}</g>`).join('');
  return engrave(
    '0 8 680 250',
    'logo',
    `<linearGradient id="logo-fill" gradientUnits="userSpaceOnUse" x1="0" y1="20" x2="0" y2="240"><stop offset="0.05" stop-color="#fffaf0"/><stop offset="0.62" stop-color="#f3e4c1"/><stop offset="0.98" stop-color="#d8a45a"/></linearGradient>
    ${echoes}
    ${words('class="cast"')}${strokes('class="cast"')}
    ${words('fill="url(#logo-fill)"')}${strokes('class="tally"')}
    <path d="M658 48 626 122 651 152 617 196 637 218 598 272 617 221 600 198 637 154 610 123Z" class="crack"/>`,
  );
}
