/**
 * @file Lógica pura de ritmo acelerado y puntuación con combos para Reflejos.
 */

export const REFLEX_WIDTH = 600;
export const REFLEX_HEIGHT = 520;

/**
 * Calcula intervalo de aparición y tiempo de vida del objetivo según aciertos.
 * @param {number} hits
 */
export function computeReflexTiming(hits) {
  const n = Math.max(0, hits);
  const spawnIntervalMs = Math.max(360, 1120 - n * 18);
  const targetLifetimeMs = Math.max(740, 1620 - n * 19);
  return { spawnIntervalMs, targetLifetimeMs };
}

/**
 * Calcula puntos obtenidos al acertar un objetivo según racha y tipo.
 * @param {number} streak
 * @param {boolean} isBonus
 */
export function computeReflexPoints(streak, isBonus = false) {
  const mult = 1 + Math.floor(Math.max(0, streak - 1) / 5);
  const base = isBonus ? 40 : 15;
  return { points: base * mult, multiplier: mult };
}
