/**
 * @file Lógica pura de Rompebloques Neón (niveles procedurales, rebote angular,
 * reacciones en cadena de bloques bomba y cálculo de puntuación por combo).
 */

export const BREAKOUT_WIDTH = 560;
export const BREAKOUT_HEIGHT = 640;
export const BRICK_COLS = 9;
export const BRICK_ROWS = 6;
export const PADDLE_Y = 586;
export const PADDLE_BASE_WIDTH = 104;
export const PADDLE_WIDE_WIDTH = 148;
export const BALL_BASE_SPEED = 365;

const BRICK_MARGIN_X = 24;
const BRICK_TOP_Y = 72;
const BRICK_GAP = 6;
const BRICK_H = 24;
const BRICK_W =
  (BREAKOUT_WIDTH - BRICK_MARGIN_X * 2 - BRICK_GAP * (BRICK_COLS - 1)) / BRICK_COLS;

const ROW_COLORS = Object.freeze([
  0xff00aa, // Magenta neón
  0xffdd00, // Amarillo neón
  0x00f0ff, // Cian neón
  0x00ff88, // Verde neón
  0xa855f7, // Violeta eléctrico
  0x38bdf8 // Azul brillante
]);

/**
 * Construye la distribución de bloques neón para un nivel determinado.
 * Alterna patrones geométricos y escala resistencia en niveles avanzados.
 * @param {number} [level=1] Número de nivel (1 o superior).
 * @returns {Array<{
 *   id: string,
 *   row: number,
 *   col: number,
 *   x: number,
 *   y: number,
 *   w: number,
 *   h: number,
 *   hp: number,
 *   maxHp: number,
 *   kind: 'normal' | 'armor' | 'crystal' | 'bomb',
 *   points: number,
 *   color: number,
 *   alive: boolean
 * }>}
 */
export function createLevelLayout(level = 1) {
  const safeLevel = Math.max(1, Math.floor(level));
  const pattern = (safeLevel - 1) % 3;
  const bricks = [];

  for (let row = 0; row < BRICK_ROWS; row++) {
    for (let col = 0; col < BRICK_COLS; col++) {
      // Patrón 1 (Diamante) deja huecos elegantes en las esquinas
      if (pattern === 1) {
        const distCenter = Math.abs(col - 4) + Math.abs(row - 2.5);
        if (distCenter > 5.5) continue;
      }
      // Patrón 2 (Fortaleza) alterna pasillos de rebote en filas centrales
      if (pattern === 2 && row % 2 === 1 && (col === 0 || col === BRICK_COLS - 1)) {
        continue;
      }

      let kind = 'normal';
      let hp = 1;
      let points = 20;
      let color = ROW_COLORS[row % ROW_COLORS.length];

      const isBombSlot =
        (row === 2 && (col === 2 || col === 6)) ||
        (pattern === 2 && row === 4 && col === 4);

      if (isBombSlot) {
        kind = 'bomb';
        hp = 1;
        points = 45;
        color = 0xff3b5c;
      } else if (row === 0 || (safeLevel >= 3 && row === 1 && col % 2 === 0)) {
        kind = safeLevel >= 2 ? 'crystal' : 'armor';
        hp = safeLevel >= 2 ? 3 : 2;
        points = kind === 'crystal' ? 50 : 35;
        color = kind === 'crystal' ? 0xffdd00 : 0xff00aa;
      } else if (row === 1 || (pattern === 2 && (row + col) % 3 === 0)) {
        kind = 'armor';
        hp = 2;
        points = 35;
      }

      const x = BRICK_MARGIN_X + col * (BRICK_W + BRICK_GAP) + BRICK_W / 2;
      const y = BRICK_TOP_Y + row * (BRICK_H + BRICK_GAP) + BRICK_H / 2;

      bricks.push({
        id: `${row}_${col}`,
        row,
        col,
        x,
        y,
        w: BRICK_W,
        h: BRICK_H,
        hp,
        maxHp: hp,
        kind,
        points,
        color,
        alive: true
      });
    }
  }

  return bricks;
}

/**
 * Calcula el ángulo de rebote hacia arriba según dónde impacta la bola en la paleta.
 * @param {number} hitX Coordenada X del centro de la bola al impactar.
 * @param {number} paddleX Coordenada X del centro de la paleta.
 * @param {number} paddleWidth Ancho efectivo de la paleta.
 * @returns {number} Ángulo en radianes orientado hacia arriba (`-PI/2` es vertical puro).
 */
export function computeBounceAngle(hitX, paddleX, paddleWidth) {
  const half = Math.max(1, paddleWidth / 2);
  const norm = Math.max(-1, Math.min(1, (hitX - paddleX) / half));
  const maxDeflection = Math.PI * 0.36; // ±64.8°
  return -Math.PI / 2 + norm * maxDeflection;
}

/**
 * Convierte un ángulo en radianes y rapidez escalar en vector `(vx, vy)`.
 * @param {number} angleRad Ángulo de desplazamiento en radianes.
 * @param {number} speed Rapidez en píxeles por segundo.
 * @returns {{ vx: number, vy: number }}
 */
export function computeBallVelocity(angleRad, speed) {
  return {
    vx: Math.cos(angleRad) * speed,
    vy: Math.sin(angleRad) * speed
  };
}

/**
 * Resuelve los bloques adyacentes alcanzados por una reacción en cadena al destruir un bloque bomba.
 * @template {{ id: string, row: number, col: number, kind: string, alive: boolean }} T
 * @param {T[]} bricks Lista completa de bloques del nivel.
 * @param {T} originBrick Bloque bomba recién destruido.
 * @returns {T[]} Lista de bloques vecinos afectados sin duplicados ni bucles infinitos.
 */
export function findChainExplosionBricks(bricks, originBrick) {
  const affected = [];
  const visited = new Set([originBrick.id]);
  const queue = [originBrick];

  while (queue.length > 0) {
    const src = queue.shift();
    for (const candidate of bricks) {
      if (!candidate.alive || visited.has(candidate.id)) continue;
      const dr = Math.abs(candidate.row - src.row);
      const dc = Math.abs(candidate.col - src.col);
      if (dr <= 1 && dc <= 1) {
        visited.add(candidate.id);
        affected.push(candidate);
        if (candidate.kind === 'bomb') {
          queue.push(candidate);
        }
      }
    }
  }

  return affected;
}

/**
 * Calcula los puntos de un bloque destruido aplicando racha combo y nivel actual.
 * @param {number} basePoints Puntos base del bloque.
 * @param {number} combo Golpes consecutivos sin tocar la paleta.
 * @param {number} [level=1] Nivel actual.
 * @param {boolean} [powerShot=false] Si el impacto ocurrió con Pulso Neón activo.
 * @returns {number} Puntuación entera resultante.
 */
export function computeBrickScore(basePoints, combo, level = 1, powerShot = false) {
  const comboSteps = Math.min(4, Math.floor(Math.max(0, combo - 1) / 3));
  const comboMult = 1 + comboSteps * 0.5;
  const levelMult = 1 + (Math.max(1, level) - 1) * 0.15;
  const shotMult = powerShot ? 1.5 : 1;
  return Math.round(basePoints * comboMult * levelMult * shotMult);
}
