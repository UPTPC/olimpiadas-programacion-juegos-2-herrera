/**
 * @file Lógica pura de Cruce Neón (generación procedural de carriles, avance en
 * cuadrícula con las 4 flechas, soporte sobre plataformas de plasma y colisiones).
 */

export const CROSS_COLS = 13;
export const CROSS_CELL = 40;
export const CROSS_VISIBLE_ROWS = 15;
export const CROSS_WIDTH = CROSS_COLS * CROSS_CELL; // 520px
export const CROSS_HEIGHT = CROSS_VISIBLE_ROWS * CROSS_CELL; // 600px
export const CROSS_WRAP_PAD = 90;
export const CROSS_WRAP_SPAN = CROSS_WIDTH + CROSS_WRAP_PAD * 2;
export const START_COL = 6;
export const START_ROW = 1;

const VEHICLE_COLORS = Object.freeze([0xff00aa, 0xff9f1c, 0xff3b5c, 0xa855f7]);

/**
 * Crea el estado lógico inicial para una partida de Cruce Neón.
 * @returns {{
 *   col: number,
 *   row: number,
 *   maxRow: number,
 *   minAllowedRow: number,
 *   score: number,
 *   lives: number,
 *   shield: boolean,
 *   sector: number
 * }}
 */
export function createCrossState() {
  return {
    col: START_COL,
    row: START_ROW,
    maxRow: START_ROW,
    minAllowedRow: 0,
    score: 0,
    lives: 3,
    shield: false,
    sector: 1
  };
}

/**
 * Calcula el sector de dificultad (1, 2, 3...) en función de la fila máxima alcanzada.
 * @param {number} row Índice de fila en el mundo.
 * @returns {number}
 */
export function getSectorFromRow(row) {
  return 1 + Math.floor(Math.max(0, row) / 12);
}

/**
 * Genera la especificación determinista de una fila (`safe`, `road` o `river`).
 * Garantiza zonas seguras periódicas y separaciones transitables entre entidades.
 * @param {number} rowIndex Índice vertical de la fila (>= 0).
 * @param {() => number} [rng=Math.random] Generador pseudoaleatorio en [0, 1).
 * @returns {{
 *   rowIndex: number,
 *   kind: 'safe' | 'road' | 'river',
 *   dir: -1 | 1,
 *   speed: number,
 *   entities: Array<{ x: number, width: number, color: number }>,
 *   bonus: { col: number, kind: 'shard' | 'shield' } | null
 * }}
 */
export function generateRowSpec(rowIndex, rng = Math.random) {
  if (rowIndex <= 2 || rowIndex % 7 === 0) {
    const hasBonus = rowIndex > 2 && rng() < 0.45;
    return {
      rowIndex,
      kind: 'safe',
      dir: 1,
      speed: 0,
      entities: [],
      bonus: hasBonus
        ? {
            col: Math.floor(rng() * CROSS_COLS) % CROSS_COLS,
            kind: rng() < 0.28 ? 'shield' : 'shard'
          }
        : null
    };
  }

  const sector = getSectorFromRow(rowIndex);
  const blockCycle = rowIndex % 7;
  const isRiver = blockCycle === 4 || blockCycle === 5;
  const dir = rowIndex % 2 === 0 ? 1 : -1;

  if (isRiver) {
    const count = 3;
    const width = Math.max(84, 118 - (sector - 1) * 6);
    const speed = 64 + Math.min(130, rowIndex * 1.65 + rng() * 24);
    const step = CROSS_WRAP_SPAN / count;
    const phase = rng() * step;
    const entities = [];

    for (let i = 0; i < count; i++) {
      entities.push({
        x: -CROSS_WRAP_PAD + ((phase + i * step) % CROSS_WRAP_SPAN),
        width,
        color: 0x00f0ff
      });
    }

    return {
      rowIndex,
      kind: 'river',
      dir,
      speed,
      entities,
      bonus:
        rng() < 0.22
          ? {
              col: Math.floor(rng() * CROSS_COLS) % CROSS_COLS,
              kind: 'shard'
            }
          : null
    };
  }

  // Autopista cibernética ('road')
  const count = sector >= 3 && rng() > 0.45 ? 3 : 2;
  const width = rng() > 0.65 ? 76 : 54;
  const speed = 90 + Math.min(195, rowIndex * 2.1 + rng() * 48);
  const step = CROSS_WRAP_SPAN / count;
  const phase = rng() * step;
  const color = VEHICLE_COLORS[rowIndex % VEHICLE_COLORS.length];
  const entities = [];

  for (let i = 0; i < count; i++) {
    entities.push({
      x: -CROSS_WRAP_PAD + ((phase + i * step) % CROSS_WRAP_SPAN),
      width,
      color
    });
  }

  return {
    rowIndex,
    kind: 'road',
    dir,
    speed,
    entities,
    bonus:
      rng() < 0.18
        ? {
            col: Math.floor(rng() * CROSS_COLS) % CROSS_COLS,
            kind: rng() < 0.2 ? 'shield' : 'shard'
          }
        : null
  };
}

/**
 * Ejecuta un salto discreto del jugador en cualquiera de las 4 direcciones.
 * Otorga puntos y actualiza el sector únicamente al superar la fila máxima previa.
 * @param {ReturnType<createCrossState>} state Estado actual del jugador.
 * @param {'up' | 'down' | 'left' | 'right'} dir Dirección del salto.
 * @returns {{ moved: boolean, advanced: boolean, newSector: boolean, pointsEarned: number }}
 */
export function stepCrossPlayer(state, dir) {
  if (dir === 'left') {
    if (state.col <= 0) {
      return { moved: false, advanced: false, newSector: false, pointsEarned: 0 };
    }
    state.col -= 1;
    return { moved: true, advanced: false, newSector: false, pointsEarned: 0 };
  }

  if (dir === 'right') {
    if (state.col >= CROSS_COLS - 1) {
      return { moved: false, advanced: false, newSector: false, pointsEarned: 0 };
    }
    state.col += 1;
    return { moved: true, advanced: false, newSector: false, pointsEarned: 0 };
  }

  if (dir === 'down') {
    if (state.row - 1 < state.minAllowedRow) {
      return { moved: false, advanced: false, newSector: false, pointsEarned: 0 };
    }
    state.row -= 1;
    return { moved: true, advanced: false, newSector: false, pointsEarned: 0 };
  }

  if (dir === 'up') {
    state.row += 1;
    if (state.row > state.maxRow) {
      const prevSector = state.sector;
      state.maxRow = state.row;
      state.sector = getSectorFromRow(state.maxRow);
      const pointsEarned = 10 * state.sector;
      state.score += pointsEarned;
      state.minAllowedRow = Math.max(0, state.maxRow - 6);
      return {
        moved: true,
        advanced: true,
        newSector: state.sector > prevSector,
        pointsEarned
      };
    }
    return { moved: true, advanced: false, newSector: false, pointsEarned: 0 };
  }

  return { moved: false, advanced: false, newSector: false, pointsEarned: 0 };
}

/**
 * Comprueba si el jugador se encuentra apoyado sobre alguna plataforma móvil de un río.
 * @param {number} playerX Coordenada horizontal actual del jugador en píxeles.
 * @param {Array<{ x: number, width: number }>} platforms Plataformas activas en esa fila.
 * @param {number} [margin=10] Tolerancia en los bordes de la plataforma.
 * @returns {{ x: number, width: number } | null} Plataforma que sostiene al jugador o `null`.
 */
export function checkRiverSupport(playerX, platforms, margin = 10) {
  for (const p of platforms) {
    if (Math.abs(playerX - p.x) <= p.width / 2 + margin) {
      return p;
    }
  }
  return null;
}

/**
 * Evalúa si un vehículo en autopista colisiona con el jugador usando margen justo.
 * @param {number} playerX Coordenada horizontal del jugador en píxeles.
 * @param {Array<{ x: number, width: number }>} vehicles Vehículos en la misma fila.
 * @param {number} [playerHalfW=12] Semiancho efectivo de la caja de impacto.
 * @returns {boolean} `true` si existe colisión.
 */
export function checkRoadCollision(playerX, vehicles, playerHalfW = 12) {
  for (const v of vehicles) {
    if (Math.abs(playerX - v.x) < v.width / 2 + playerHalfW - 4) {
      return true;
    }
  }
  return false;
}
