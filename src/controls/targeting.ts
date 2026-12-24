import {
  add, cross, distance, dot, fromAngle, angleOf, length, lerpVec, normalize, scale, sub, type Vec2,
} from '../core/math.ts';
import type { SkillId } from '../config/index.ts';
import type { Enemy } from '../entities/enemy.ts';
import type { World } from '../world/world.ts';

/** Um inimigo atrás do movimento conta como se estivesse até o dobro disto mais longe, em metros. */
const TURN_COST = 1.5;
/** Vantagem do alvo atual: só se troca por outro claramente melhor. */
const KEEP_TARGET = 2;
/** Ao mirar à mão, quanto se pode falhar a borda do inimigo e ainda assim a mira colar. */
const AIM_ASSIST = 0.6;

/** Um projétil chega de um ponto ao outro sem bater em nada? O vazio não conta: voa-se por cima. */
export function clearShot({ terrain, player }: World, from: Vec2, to: Vec2): boolean {
  const steps = Math.ceil(distance(from, to) / 0.3);
  for (let i = 1; i < steps; i++) {
    if (terrain.hitObstacle(lerpVec(from, to, i / steps), player.bolt.projectile.radius)) return false;
  }
  return true;
}

function reachable({ enemies, player }: World): Enemy[] {
  return enemies.filter((e) => e.solid && distance(e.pos, player.pos) <= player.bolt.projectile.range);
}

/** Alvo da mira automática: perto, à frente do movimento, com tiro livre e sem trocar por pouco. */
export function chooseTarget(world: World, forward: Vec2 | null, current: Enemy | null): Enemy | null {
  const { pos } = world.player;
  const cost = (enemy: Enemy): number => {
    const to = sub(enemy.pos, pos);
    const turn = forward ? (1 - dot(normalize(to), forward)) * TURN_COST : 0;
    return length(to) + turn - (enemy === current ? KEEP_TARGET : 0);
  };
  const ranked = reachable(world)
    .map((enemy) => ({ enemy, cost: cost(enemy) }))
    .sort((a, b) => a.cost - b.cost)
    .map(({ enemy }) => enemy);
  return ranked.find((e) => clearShot(world, pos, e.pos)) ?? ranked[0] ?? null;
}

/** Inimigo a que se está quase a apontar com a mira à mão. */
export function assistTarget(world: World, dir: Vec2): Enemy | null {
  let best: Enemy | null = null;
  let bestMiss = AIM_ASSIST;
  for (const enemy of reachable(world)) {
    const to = sub(enemy.pos, world.player.pos);
    const miss = Math.abs(cross(to, dir)) - enemy.config.radius;
    if (dot(to, dir) > 0 && miss < bestMiss) [best, bestMiss] = [enemy, miss];
  }
  return best;
}

/** Ponto a mirar para acertar em quem persegue. Só corrige para o lado: quem vem direito a nós não foge do tiro. */
export function leadShot({ player }: World, enemy: Enemy): Vec2 {
  if (enemy.state !== 'chase') return enemy.pos;
  const to = sub(enemy.pos, player.pos);
  const dir = normalize(to);
  const flight = player.bolt.windup + length(to) / player.bolt.projectile.speed;
  const sideways = sub(enemy.velocity, scale(dir, dot(enemy.velocity, dir)));
  return add(enemy.pos, scale(sideways, flight));
}

/**
 * Esquiva sem direção pedida: afasta-se do inimigo mais próximo, ou segue em frente se não houver nenhum.
 * De uma investida ou de uma flecha sai-se para o lado, porque recuar é ficar na linha.
 */
export function escapeDirection(world: World): Vec2 {
  const { player, terrain } = world;
  const ahead = fromAngle(player.facing);
  const nearest = reachable(world).sort((a, b) => distance(a.pos, player.pos) - distance(b.pos, player.pos))[0];
  if (!nearest) return ahead;
  const away = angleOf(normalize(sub(player.pos, nearest.pos), ahead));
  const inLine = nearest.attack && nearest.attack.config.kind !== 'cone';
  const turns = inLine ? [90, -90, 45, -45, 0] : [0, 45, -45, 90, -90];
  const options = turns.map((degrees) => fromAngle(away + (degrees * Math.PI) / 180));
  const landing = (dir: Vec2) => add(player.pos, scale(dir, player.config.dodge.distance));
  return options.find((dir) => terrain.isFree(landing(dir), player.config.radius)) ?? options[0]!;
}

/** Sem cursor, a habilidade escolhe o sítio: onde apanha mais inimigos ou, se for para fugir, para onde se anda. */
export function skillPoint(world: World, id: SkillId, forward: Vec2 | null): Vec2 {
  const { player, enemies } = world;
  const { range, radius } = player.abilities[id];
  const ahead = add(player.pos, scale(forward ?? fromAngle(player.facing), Math.max(1, range * 0.55)));
  // Numa linha conta quem lá fica atravessado; à volta de Lucius, conta quem está para esse lado.
  const line = id === 'lance';
  const near = enemies.filter((e) => e.solid && distance(e.pos, player.pos) <= (line ? range : range || radius) + radius * 0.4);
  const caught = (at: Vec2) => {
    const way = normalize(sub(at, player.pos));
    return near.filter((e) => (line ? dot(sub(e.pos, player.pos), way) > 0 && Math.abs(cross(sub(e.pos, player.pos), way)) < radius + e.config.radius : distance(e.pos, at) < radius)).length;
  };
  let best = ahead;
  let bestScore = 0;
  for (const enemy of near) {
    // Entre dois sítios iguais, o mais perto de Lucius.
    const score = caught(enemy.pos) - distance(enemy.pos, player.pos) / 100;
    if (score > bestScore) [best, bestScore] = [enemy.pos, score];
  }
  return best;
}
