/**
 * @file Lógica pura de carriles, velocidad progresiva, turbo/freno, spawns seguros
 * y detección near-miss para el juego Carro.
 */

export const CAR_WIDTH = 480;
export const CAR_HEIGHT = 680;
export const LANE_CENTERS = Object.freeze([125, 240, 355]);
export const PLAYER_Y = 565;
export const PLAYER_Y_MIN = 455;
export const PLAYER_Y_MAX = 605;

/**
 * Calcula velocidad actual base de carretera (px/s) según segundos transcurridos.
 * @param {number} elapsedSec Segundos de supervivencia en la partida.
 * @returns {number} Velocidad base en píxeles por segundo.
 */
export function computeRoadSpeed(elapsedSec) {
  return Math.min(640, 290 + Math.max(0, elapsedSec) * 9.5);
}

/**
 * Obtiene el multiplicador de velocidad según el estado de aceleración (↑/↓).
 * @param {'turbo' | 'brake' | 'cruise'} throttleState Estado vertical actual.
 * @returns {number} Factor multiplicador de velocidad.
 */
export function computeSpeedMultiplier(throttleState) {
  if (throttleState === 'turbo') return 1.35;
  if (throttleState === 'brake') return 0.78;
  return 1;
}

/**
 * Calcula la coordenada vertical objetivo del vehículo del jugador según ↑/↓.
 * @param {'turbo' | 'brake' | 'cruise'} throttleState Estado vertical actual.
 * @returns {number} Coordenada Y objetivo dentro de la pista.
 */
export function computeTargetPlayerY(throttleState) {
  if (throttleState === 'turbo') return PLAYER_Y_MIN;
  if (throttleState === 'brake') return PLAYER_Y_MAX;
  return PLAYER_Y;
}

/**
 * Elige 1 o 2 carriles ocupados garantizando siempre al menos un carril libre.
 * @param {number} speed Velocidad actual de carretera.
 * @param {() => number} [rng=Math.random] Generador pseudoaleatorio en [0, 1).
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
 * @param {object} params Parámetros de evaluación espacial.
 * @param {number} params.obsY Posición vertical del vehículo enemigo.
 * @param {number} params.obsLane Índice de carril del vehículo enemigo.
 * @param {number} params.playerLane Índice de carril del jugador.
 * @param {number} [params.playerY=PLAYER_Y] Posición vertical actual del jugador.
 * @param {boolean} params.alreadyAwarded Indica si ya se premió el rebase.
 * @returns {boolean}
 */
export function checkNearMiss({
  obsY,
  obsLane,
  playerLane,
  playerY = PLAYER_Y,
  alreadyAwarded
}) {
  if (alreadyAwarded) return false;
  const passedZone = obsY >= playerY + 46 && obsY <= playerY + 115;
  const adjacent = Math.abs(obsLane - playerLane) === 1;
  return passedZone && adjacent;
}
