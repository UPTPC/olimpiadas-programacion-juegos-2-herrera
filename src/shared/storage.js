/**
 * @file Persistencia de puntuaciones máximas en localStorage.
 * Usa claves con el formato obligatorio `arcade_${gameKey}_highscore`.
 */

const PREFIX = 'arcade_';
const SUFFIX = '_highscore';

/** Lista oficial de claves registradas de juegos del Arcade Kit. */
export const GAME_KEYS = Object.freeze([
  'snake',
  'tetris',
  'plane',
  'car',
  'maze',
  'reflex',
  'breakout',
  'cross',
  'hockey'
]);

/**
 * Construye la clave de almacenamiento para un juego.
 * @param {string} gameKey
 * @returns {string}
 */
export function getScoreKey(gameKey) {
  return `${PREFIX}${gameKey}${SUFFIX}`;
}

/**
 * Obtiene el high score guardado para un juego.
 * @param {string} gameKey
 * @param {Storage | undefined} [store]
 * @returns {number}
 */
export function getHighScore(gameKey, store = globalThis?.localStorage) {
  if (!store || !gameKey) return 0;
  try {
    const raw = store.getItem(getScoreKey(gameKey));
    const parsed = raw ? Number.parseInt(raw, 10) : 0;
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

/**
 * Guarda una puntuación si supera el récord actual.
 * @param {string} gameKey
 * @param {number} score
 * @param {Storage | undefined} [store]
 * @returns {boolean} `true` si se estableció un nuevo récord.
 */
export function saveHighScore(gameKey, score, store = globalThis?.localStorage) {
  if (!store || !gameKey) return false;
  const cleanScore = Math.max(0, Math.floor(Number(score) || 0));
  const current = getHighScore(gameKey, store);
  if (cleanScore > current) {
    try {
      store.setItem(getScoreKey(gameKey), String(cleanScore));
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

/**
 * Reinicia el récord guardado para un juego.
 * @param {string} gameKey
 * @param {Storage | undefined} [store]
 */
export function resetHighScore(gameKey, store = globalThis?.localStorage) {
  if (!store || !gameKey) return;
  try {
    store.removeItem(getScoreKey(gameKey));
  } catch {
    // Ignorar errores de almacenamiento restringido
  }
}
