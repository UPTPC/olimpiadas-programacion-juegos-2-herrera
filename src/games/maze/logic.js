/**
 * @file Lógica pura del juego Laberinto (tilemap, cola de dirección,
 * perseguidores chase/frightened y recolección de orbes).
 */

export const MAZE_TEMPLATE = [
  '###################',
  '#o.......#.......o#',
  '#.##.###.#.###.##.#',
  '#.................#',
  '#.##.#.#####.#.##.#',
  '#....#...#...#....#',
  '####.###.#.###.####',
  '#....#.......#....#',
  '#.##.#.## ##.#.##.#',
  '.......#EEE#.......',
  '####.#.#####.#.####',
  '#....#.......#....#',
  '#.##.###.#.###.##.#',
  '#..#...........#..#',
  '##.#.#.#####.#.#.##',
  '#....#...#...#....#',
  '#.######.#.######.#',
  '#o.......P.......o#',
  '###################'
];

export const MAZE_ROWS = MAZE_TEMPLATE.length;
export const MAZE_COLS = MAZE_TEMPLATE[0].length;

export const MAZE_DIRS = Object.freeze({
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 }
});

const DIR_LIST = ['up', 'left', 'down', 'right'];

/** Construye la cuadrícula inicial del laberinto con muros, orbes, píldoras y spawns. */
export function createMazeGrid() {
  const walls = [];
  const orbs = new Set();
  const powers = new Set();
  let playerSpawn = { x: 9, y: 17 };
  const enemySpawns = [];

  for (let y = 0; y < MAZE_ROWS; y++) {
    const row = [];
    for (let x = 0; x < MAZE_COLS; x++) {
      const ch = MAZE_TEMPLATE[y][x];
      row.push(ch === '#' ? 1 : 0);
      if (ch === '.') orbs.add(`${x},${y}`);
      else if (ch === 'o') powers.add(`${x},${y}`);
      else if (ch === 'P') playerSpawn = { x, y };
      else if (ch === 'E') enemySpawns.push({ x, y });
    }
    walls.push(row);
  }

  return { walls, orbs, powers, playerSpawn, enemySpawns };
}

/** Envuelve coordenadas horizontales para el túnel lateral del laberinto. */
export function wrapCoord(x, y, cols = MAZE_COLS) {
  let nx = x;
  if (nx < 0) nx = cols - 1;
  else if (nx >= cols) nx = 0;
  return { x: nx, y };
}

/** Comprueba si una celda del mapa es transitable (no contiene muro). */
export function canWalk(walls, x, y) {
  if (y < 0 || y >= walls.length) return false;
  const wrapped = wrapCoord(x, y, walls[0].length);
  return walls[wrapped.y][wrapped.x] === 0;
}

/** Lista direcciones transitables desde `(x, y)` evitando giro inverso salvo callejón. */
export function getValidDirections(walls, x, y, currentDirName, allowReverse = false) {
  const cur = currentDirName ? MAZE_DIRS[currentDirName] : null;
  const options = [];

  for (const name of DIR_LIST) {
    const d = MAZE_DIRS[name];
    if (!allowReverse && cur && d.x + cur.x === 0 && d.y + cur.y === 0) continue;
    if (canWalk(walls, x + d.x, y + d.y)) {
      options.push(name);
    }
  }

  if (options.length === 0 && cur && canWalk(walls, x - cur.x, y - cur.y)) {
    const rev = DIR_LIST.find((n) => MAZE_DIRS[n].x === -cur.x && MAZE_DIRS[n].y === -cur.y);
    if (rev) options.push(rev);
  }

  return options;
}

/**
 * Selecciona siguiente dirección para un perseguidor en una intersección.
 * En modo normal persigue al jugador con algo de aleatoriedad; en frightened huye.
 */
export function choosePursuerDir(
  walls,
  pursuer,
  target,
  frightened,
  rng = Math.random
) {
  const options = getValidDirections(walls, pursuer.x, pursuer.y, pursuer.dir, false);
  if (options.length === 0) return pursuer.dir;
  if (options.length === 1) return options[0];

  // 28% exploración aleatoria para evitar que todos sigan la misma ruta exacta
  if (rng() < 0.28) {
    return options[Math.floor(rng() * options.length) % options.length];
  }

  let bestDir = options[0];
  let bestScore = frightened ? -Infinity : Infinity;

  for (const dirName of options) {
    const d = MAZE_DIRS[dirName];
    const next = wrapCoord(pursuer.x + d.x, pursuer.y + d.y, walls[0].length);
    const dist = Math.abs(next.x - target.x) + Math.abs(next.y - target.y);
    if (frightened ? dist > bestScore : dist < bestScore) {
      bestScore = dist;
      bestDir = dirName;
    }
  }

  return bestDir;
}
