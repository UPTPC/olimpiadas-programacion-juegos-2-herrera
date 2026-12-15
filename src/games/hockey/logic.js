/**
 * @file Lógica pura de Hockey Neón (IA adaptativa por rondas, colisiones elásticas
 * disco-paleta, detección de goles y puntuación por racha de toques).
 */

export const HOCKEY_WIDTH = 480;
export const HOCKEY_HEIGHT = 680;
export const RINK_PAD = 18;
export const GOAL_WIDTH = 164;
export const STRIKER_RADIUS = 26;
export const PUCK_RADIUS = 14;
export const MAX_PUCK_SPEED = 760;
export const MIN_PUCK_SPEED = 160;

/**
 * Calcula la posición objetivo y rapidez máxima de la paleta rival (IA).
 * Evita autogoles rodeando el disco cuando queda detrás de su línea defensiva.
 * @param {{ x: number, y: number, vx: number, vy: number }} puck Estado del disco.
 * @param {{ x: number, y: number }} aiPos Posición actual del rival IA.
 * @param {number} [round=1] Ronda actual del torneo.
 * @returns {{ x: number, y: number, maxSpeed: number }}
 */
export function computeAiTarget(puck, aiPos, round = 1) {
  const safeRound = Math.max(1, Math.floor(round));
  const maxSpeed = Math.min(480, 240 + (safeRound - 1) * 42);
  const midY = HOCKEY_HEIGHT / 2;
  const minX = RINK_PAD + STRIKER_RADIUS;
  const maxX = HOCKEY_WIDTH - RINK_PAD - STRIKER_RADIUS;
  const minY = RINK_PAD + STRIKER_RADIUS + 6;
  const maxY = midY - STRIKER_RADIUS - 6;

  let targetX = HOCKEY_WIDTH / 2;
  let targetY = 92;

  if (puck.y <= midY + 12) {
    // Si el disco está detrás de la IA, bordear lateralmente antes de empujar
    if (puck.y < aiPos.y - 6) {
      const flankOffset = puck.x < HOCKEY_WIDTH / 2 ? 48 : -48;
      targetX = puck.x + flankOffset;
      targetY = Math.max(minY, puck.y - 24);
    } else {
      targetX = puck.x + puck.vx * 0.08;
      targetY = Math.min(maxY, puck.y - 4);
    }
  } else {
    // Modo defensa cubriendo el arco superior
    const halfGoal = GOAL_WIDTH * 0.48;
    targetX = Math.max(
      HOCKEY_WIDTH / 2 - halfGoal,
      Math.min(HOCKEY_WIDTH / 2 + halfGoal, puck.x)
    );
    targetY = 92;
  }

  return {
    x: Math.max(minX, Math.min(maxX, targetX)),
    y: Math.max(minY, Math.min(maxY, targetY)),
    maxSpeed
  };
}

/**
 * Resuelve colisión elástica entre el disco y una paleta móvil con transferencia de impulso.
 * @param {{ x: number, y: number, vx: number, vy: number, radius?: number }} puck Disco.
 * @param {{ x: number, y: number, radius?: number }} striker Paleta (jugador o IA).
 * @param {{ vx: number, vy: number }} strikerVel Velocidad instantánea de la paleta.
 * @param {number} [boost=1] Multiplicador extra (por turbo/smash del jugador).
 * @returns {{ hit: boolean, x: number, y: number, vx: number, vy: number, impactSpeed: number }}
 */
export function resolveCircleBounce(puck, striker, strikerVel, boost = 1) {
  const puckR = puck.radius ?? PUCK_RADIUS;
  const strikerR = striker.radius ?? STRIKER_RADIUS;
  const minDist = puckR + strikerR;

  let dx = puck.x - striker.x;
  let dy = puck.y - striker.y;
  let dist = Math.hypot(dx, dy);

  if (dist >= minDist) {
    return {
      hit: false,
      x: puck.x,
      y: puck.y,
      vx: puck.vx,
      vy: puck.vy,
      impactSpeed: 0
    };
  }

  if (dist < 1e-4) {
    dx = 0;
    dy = striker.y > HOCKEY_HEIGHT / 2 ? -1 : 1;
    dist = 1;
  }

  const nx = dx / dist;
  const ny = dy / dist;

  // Separa el disco para evitar penetración múltiple
  const separatedX = striker.x + nx * (minDist + 1.5);
  const separatedY = striker.y + ny * (minDist + 1.5);

  const relVx = puck.vx - strikerVel.vx;
  const relVy = puck.vy - strikerVel.vy;
  const relNormal = relVx * nx + relVy * ny;

  let nextVx = puck.vx;
  let nextVy = puck.vy;
  if (relNormal < 0) {
    nextVx -= 1.85 * relNormal * nx;
    nextVy -= 1.85 * relNormal * ny;
  }

  nextVx += strikerVel.vx * 0.45;
  nextVy += strikerVel.vy * 0.45;
  nextVx *= boost;
  nextVy *= boost;

  let speed = Math.hypot(nextVx, nextVy);
  if (speed < MIN_PUCK_SPEED) {
    const scale = MIN_PUCK_SPEED / Math.max(1, speed);
    nextVx *= scale;
    nextVy *= scale;
    speed = MIN_PUCK_SPEED;
  } else if (speed > MAX_PUCK_SPEED) {
    const scale = MAX_PUCK_SPEED / speed;
    nextVx *= scale;
    nextVy *= scale;
    speed = MAX_PUCK_SPEED;
  }

  return {
    hit: true,
    x: separatedX,
    y: separatedY,
    vx: nextVx,
    vy: nextVy,
    impactSpeed: speed
  };
}

/**
 * Evalúa si el disco cruzó completamente la línea de alguna portería.
 * @param {{ x: number, y: number, radius?: number }} puck Posición del disco.
 * @param {number} [rinkPad=RINK_PAD] Margen del borde de la pista.
 * @param {number} [goalWidth=GOAL_WIDTH] Ancho de las porterías.
 * @returns {'player' | 'ai' | null} Quién anotó el gol o `null`.
 */
export function checkGoalScored(puck, rinkPad = RINK_PAD, goalWidth = GOAL_WIDTH) {
  const r = puck.radius ?? PUCK_RADIUS;
  const goalMinX = HOCKEY_WIDTH / 2 - goalWidth / 2 + r * 0.4;
  const goalMaxX = HOCKEY_WIDTH / 2 + goalWidth / 2 - r * 0.4;

  if (puck.x < goalMinX || puck.x > goalMaxX) return null;
  if (puck.y - r <= rinkPad) return 'player';
  if (puck.y + r >= HOCKEY_HEIGHT - rinkPad) return 'ai';
  return null;
}

/**
 * Calcula los puntos obtenidos al anotar un gol según ronda, rally y turbo.
 * @param {number} round Ronda actual.
 * @param {number} rallyHits Toques acumulados durante el punto.
 * @param {boolean} [isTurboShot=false] Si el gol ocurrió tras disparo turbo.
 * @returns {number}
 */
export function computeGoalScore(round, rallyHits, isTurboShot = false) {
  const base = 150 * Math.max(1, round);
  const rallyBonus = Math.min(150, Math.max(0, rallyHits) * 10);
  const turboBonus = isTurboShot ? 60 : 0;
  return base + rallyBonus + turboBonus;
}
