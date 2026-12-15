/**
 * @file Lógica pura de progresión de oleadas, catálogo de armas y enemigos para Avión.
 */

export const PLANE_WIDTH = 480;
export const PLANE_HEIGHT = 680;

/** Especificaciones de cadencia, velocidad y daño por tipo de arma. */
export const WEAPONS = Object.freeze({
  single: { fireCooldownMs: 210, speed: -540, damage: 1, label: 'NORMAL' },
  triple: { fireCooldownMs: 220, speed: -560, damage: 1, label: 'TRIPLE' },
  laser: { fireCooldownMs: 120, speed: -820, damage: 2, label: 'LÁSER' }
});

/**
 * Calcula la oleada y parámetros de dificultad según bajas acumuladas.
 * @param {number} kills Enemigos destruidos durante la partida.
 * @returns {{ wave: number, spawnIntervalMs: number, enemySpeedBase: number }}
 */
export function getWaveConfig(kills) {
  const wave = 1 + Math.floor(Math.max(0, kills) / 10);
  const spawnIntervalMs = Math.max(360, 1050 - (wave - 1) * 75);
  const enemySpeedBase = Math.min(340, 130 + (wave - 1) * 20);
  return { wave, spawnIntervalMs, enemySpeedBase };
}

/**
 * Determina el tipo de enemigo a generar en función de la oleada y RNG.
 * @param {number} wave
 * @param {number} roll Valor en [0, 1)
 * @returns {{ kind: 'scout' | 'zigzag' | 'tank', hp: number, points: number, speedMult: number }}
 */
export function pickEnemyArchetype(wave, roll) {
  if (wave >= 3 && roll > 0.78) {
    return { kind: 'tank', hp: 3, points: 45, speedMult: 0.72 };
  }
  if (wave >= 2 && roll > 0.48) {
    return { kind: 'zigzag', hp: 2, points: 25, speedMult: 1.05 };
  }
  return { kind: 'scout', hp: 1, points: 15, speedMult: 1.15 };
}
