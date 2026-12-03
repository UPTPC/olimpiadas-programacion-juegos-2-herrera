/**
 * @file Lógica pura de Culebrita en cuadrícula 2D (independiente de Phaser/DOM).
 */

export const GRID_SIZE = 20;
export const BASE_STEP_MS = 140;
export const MIN_STEP_MS = 58;

export const DIRS = Object.freeze({
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 }
});

function isOpposite(a, b) {
  return a && b && a.x + b.x === 0 && a.y + b.y === 0;
}

/**
 * Calcula el intervalo de paso según comidas ingeridas (acelera cada 5).
 * @param {number} eatenCount
 * @returns {number}
 */
export function computeStepMs(eatenCount) {
  const tiers = Math.floor(Math.max(0, eatenCount) / 5);
  return Math.max(MIN_STEP_MS, BASE_STEP_MS - tiers * 10);
}

/**
 * Crea el estado inicial de una partida de Culebrita.
 * @param {number} [gridSize=GRID_SIZE]
 * @param {() => number} [rng=Math.random]
 */
export function createSnakeState(gridSize = GRID_SIZE, rng = Math.random) {
  const mid = Math.floor(gridSize / 2);
  const body = [
    { x: mid, y: mid },
    { x: mid - 1, y: mid },
    { x: mid - 2, y: mid }
  ];

  const state = {
    gridSize,
    body,
    dir: DIRS.right,
    dirQueue: [],
    food: { x: 0, y: 0 },
    score: 0,
    eaten: 0,
    stepMs: BASE_STEP_MS,
    alive: true
  };

  state.food = spawnFood(state.body, gridSize, rng);
  return state;
}

/**
 * Encola un giro válido evitando giros de 180° y desbordamiento de cola.
 * @param {ReturnType<createSnakeState>} state
 * @param {'up' | 'down' | 'left' | 'right'} dirName
 * @returns {boolean}
 */
export function queueDirection(state, dirName) {
  const next = DIRS[dirName];
  if (!next || !state.alive) return false;
  if (state.dirQueue.length >= 2) return false;

  const ref = state.dirQueue.length > 0 ? state.dirQueue[state.dirQueue.length - 1] : state.dir;
  if (isOpposite(ref, next) || (ref.x === next.x && ref.y === next.y)) {
    return false;
  }

  state.dirQueue.push(next);
  return true;
}

/**
 * Selecciona una celda libre aleatoria para colocar comida.
 * @param {Array<{x: number, y: number}>} body
 * @param {number} gridSize
 * @param {() => number} [rng=Math.random]
 * @returns {{x: number, y: number} | null}
 */
export function spawnFood(body, gridSize = GRID_SIZE, rng = Math.random) {
  const occupied = new Set(body.map((s) => `${s.x},${s.y}`));
  const free = [];
  for (let y = 0; y < gridSize; y++) {
    for (let x = 0; x < gridSize; x++) {
      if (!occupied.has(`${x},${y}`)) {
        free.push({ x, y });
      }
    }
  }
  if (free.length === 0) return null;
  const idx = Math.min(free.length - 1, Math.floor(rng() * free.length));
  return free[idx];
}

/**
 * Avanza un paso lógico de la serpiente.
 * @param {ReturnType<createSnakeState>} state
 * @param {() => number} [rng=Math.random]
 * @returns {{ ate: boolean, died: boolean, speedUp: boolean, won: boolean, head: {x: number, y: number} }}
 */
export function stepSnake(state, rng = Math.random) {
  if (!state.alive) {
    return { ate: false, died: false, speedUp: false, won: false, head: state.body[0] };
  }

  if (state.dirQueue.length > 0) {
    state.dir = state.dirQueue.shift();
  }

  const nextHead = {
    x: state.body[0].x + state.dir.x,
    y: state.body[0].y + state.dir.y
  };

  const outOfBounds =
    nextHead.x < 0 ||
    nextHead.y < 0 ||
    nextHead.x >= state.gridSize ||
    nextHead.y >= state.gridSize;

  const willEat = Boolean(state.food && nextHead.x === state.food.x && nextHead.y === state.food.y);

  // Si no come, la última cola se liberará en este turno
  const bodyToCheck = willEat ? state.body : state.body.slice(0, -1);
  const hitSelf = bodyToCheck.some((seg) => seg.x === nextHead.x && seg.y === nextHead.y);

  if (outOfBounds || hitSelf) {
    state.alive = false;
    return { ate: false, died: true, speedUp: false, won: false, head: nextHead };
  }

  state.body.unshift(nextHead);
  if (!willEat) {
    state.body.pop();
    return { ate: false, died: false, speedUp: false, won: false, head: nextHead };
  }

  state.eaten += 1;
  const prevStep = state.stepMs;
  state.stepMs = computeStepMs(state.eaten);
  const speedUp = state.stepMs < prevStep;
  state.score += 10 + Math.floor(state.eaten / 5) * 5;
  state.food = spawnFood(state.body, state.gridSize, rng);

  const won = state.food === null;
  if (won) {
    state.alive = false;
  }

  return { ate: true, died: false, speedUp, won, head: nextHead };
}
