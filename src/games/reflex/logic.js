/**
 * @file Lógica pura de ritmo acelerado, retícula direccional y puntuación con combos para Reflejos.
 */

export const REFLEX_WIDTH = 600;
export const REFLEX_HEIGHT = 520;
export const RETICLE_SPEED = 420;
export const RETICLE_RADIUS = 22;

/**
 * Calcula intervalo de aparición y tiempo de vida del objetivo según aciertos.
 * @param {number} hits Cantidad de objetivos acertados en la partida.
 * @returns {{ spawnIntervalMs: number, targetLifetimeMs: number }}
 */
export function computeReflexTiming(hits) {
  const n = Math.max(0, hits);
  const spawnIntervalMs = Math.max(360, 1120 - n * 18);
  const targetLifetimeMs = Math.max(740, 1620 - n * 19);
  return { spawnIntervalMs, targetLifetimeMs };
}

/**
 * Calcula puntos obtenidos al acertar un objetivo según racha y tipo.
 * @param {number} streak Racha consecutiva actual.
 * @param {boolean} [isBonus=false] Si el objetivo es dorado de bonificación.
 * @returns {{ points: number, multiplier: number }}
 */
export function computeReflexPoints(streak, isBonus = false) {
  const mult = 1 + Math.floor(Math.max(0, streak - 1) / 5);
  const base = isBonus ? 40 : 15;
  return { points: base * mult, multiplier: mult };
}

/**
 * Busca el objetivo activo más cercano dentro del radio efectivo de la retícula.
 * @template {{ x: number, y: number, hitRadius?: number }} T
 * @param {{ x: number, y: number }} reticle Posición actual de la retícula.
 * @param {Iterable<T>} targets Colección de objetivos activos.
 * @param {number} [extraRadius=RETICLE_RADIUS] Tolerancia adicional de la mira.
 * @returns {T | null} Objetivo impactado o `null` si el disparo falló.
 */
export function findTargetInReticle(reticle, targets, extraRadius = RETICLE_RADIUS) {
  let bestTarget = null;
  let bestDistSq = Infinity;

  for (const target of targets) {
    const dx = target.x - reticle.x;
    const dy = target.y - reticle.y;
    const distSq = dx * dx + dy * dy;
    const maxR = (target.hitRadius ?? 28) + extraRadius;
    if (distSq <= maxR * maxR && distSq < bestDistSq) {
      bestDistSq = distSq;
      bestTarget = target;
    }
  }

  return bestTarget;
}
