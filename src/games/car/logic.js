/**
 * @file Lógica pura de carriles, velocidad progresiva, spawns seguros y near-miss para Carro.
 */

export const CAR_WIDTH = 480;
export const CAR_HEIGHT = 680;
export const LANE_CENTERS = Object.freeze([125, 240, 355]);
export const PLAYER_Y = 565;

/**
 * Calcula velocidad actual de carretera (px/s) según segundos transcurridos.
 * @param {number} elapsedSec
 * @returns {number}
 */
export function computeRoadSpeed(elapsedSec) {
  return Math.min(640, 290 + Math.max(0, elapsedSec) * 9.5);
}

/**
 * Elige 1 o 2 carriles ocupados garantizando siempre al menos un carril libre.
 * @param {number} speed
 * @param {() => number} [rng=Math.random]
 * @returns {{ obstacleLanes: number[], coinLane: number | null }}
 */
export function pickTrafficWave(speed, rng = Math.random) {
  const lanes = [0, 1, 2];
  const primary = Math.floor(rng() * 3) % 3;
  const obstacleLanes = [primary];

  // En velocidades medias/altas puede aparecer un segundo vehículo dejando 1 carril libre
  if (speed > 340 && rng() > 0.45) {
    const others = lanes.filter((l) => l !== primary);
    const second = others[Math.floor(rng() * others.length) % others.length];
    obstacleLanes.push(second);
  }

  const freeLanes = lanes.filter((l) => !obstacleLanes.includes(l));
  const coinLane = rng() > 0.42 ? freeLanes[Math.floor(rng() * freeLanes.length) % freeLanes.length] : null;

  return { obstacleLanes, coinLane };
}

/**
 * Evalúa si un obstáculo genera evento Near Miss al superar al jugador sin colisión.
 * @param {object} params
 * @param {number} params.obsY
 * @param {number} params.obsLane
 * @param {number} params.playerLane
 * @param {boolean} params.alreadyAwarded
 * @returns {boolean}
 */
export function checkNearMiss({ obsY, obsLane, playerLane, alreadyAwarded }) {
  if (alreadyAwarded) return false;
  const passedZone = obsY >= PLAYER_Y + 46 && obsY <= PLAYER_Y + 115;
  const adjacent = Math.abs(obsLane - playerLane) === 1;
  return passedZone && adjacent;
}
