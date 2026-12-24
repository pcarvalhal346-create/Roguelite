/** Um rótulo no ecrã: o centro, e metade da largura. */
export interface Spot {
  x: number;
  y: number;
  half: number;
}
/** Folga para os arredondamentos: sem ela, dois rótulos à distância certa podiam parecer sempre sobrepostos. */
const SLACK = 0.5;

/** Sobe um rótulo até não tapar nenhum dos que já lá estão, e junta-o a eles. `line`: a altura de cada um. */
export function stack(taken: Spot[], spot: Spot, line: number): Spot {
  const over = (other: Spot) => Math.abs(other.y - spot.y) < line - SLACK && Math.abs(other.x - spot.x) < other.half + spot.half;
  // Cada volta sobe pelo menos a folga, e nunca se volta a bater no mesmo: não passa de uma volta por rótulo.
  for (let clash = taken.find(over); clash; clash = taken.find(over)) spot.y = clash.y - line;
  taken.push(spot);
  return spot;
}
