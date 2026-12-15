/**
 * @file Utilidades de efectos visuales procedurales en Phaser 3 ("juice").
 * Genera texturas en memoria sin depender de sprites externos.
 */

import { sfx } from './audio.js';
import { saveHighScore } from './storage.js';

/** Paleta neón compartida por todas las escenas Phaser 3 del Arcade Kit. */
export const PALETTE = Object.freeze({
  bg: 0x0a0a0f,
  cyan: 0x00f0ff,
  magenta: 0xff00aa,
  yellow: 0xffdd00,
  text: 0xe0e0e8,
  muted: 0x8888aa,
  green: 0x00ff88,
  red: 0xff3b5c
});

/**
 * Crea una textura cuadrada blanca reutilizable para partículas si no existe.
 * @param {Phaser.Scene} scene
 * @param {string} [key='fx_px']
 * @param {number} [size=8]
 * @returns {string}
 */
export function ensureParticleTexture(scene, key = 'fx_px', size = 8) {
  if (!scene.textures.exists(key)) {
    const g = scene.make.graphics({ x: 0, y: 0, add: false });
    g.fillStyle(0xffffff, 1);
    g.fillRect(0, 0, size, size);
    g.generateTexture(key, size, size);
    g.destroy();
  }
  return key;
}

/**
 * Crea una textura circular blanca reutilizable para partículas y sprites.
 * @param {Phaser.Scene} scene
 * @param {string} [key='fx_dot']
 * @param {number} [radius=6]
 * @returns {string}
 */
export function ensureCircleTexture(scene, key = 'fx_dot', radius = 6) {
  if (!scene.textures.exists(key)) {
    const size = radius * 2;
    const g = scene.make.graphics({ x: 0, y: 0, add: false });
    g.fillStyle(0xffffff, 1);
    g.fillCircle(radius, radius, radius);
    g.generateTexture(key, size, size);
    g.destroy();
  }
  return key;
}

/**
 * Emite una ráfaga puntual de partículas y limpia el emisor automáticamente.
 * @param {Phaser.Scene} scene
 * @param {number} x
 * @param {number} y
 * @param {number} [color=PALETTE.cyan]
 * @param {number} [count=18]
 * @param {object} [opts]
 */
export function burstParticles(scene, x, y, color = PALETTE.cyan, count = 18, opts = {}) {
  if (!scene?.add || !scene?.time) return;
  const key = opts.circle ? ensureCircleTexture(scene) : ensureParticleTexture(scene);
  const lifespan = opts.lifespan ?? 460;
  const emitter = scene.add.particles(x, y, key, {
    speed: opts.speed ?? { min: 45, max: 210 },
    scale: opts.scale ?? { start: 1, end: 0 },
    alpha: { start: 1, end: 0 },
    lifespan,
    tint: color,
    angle: opts.angle ?? { min: 0, max: 360 },
    gravityY: opts.gravityY ?? 0,
    emitting: false
  });
  emitter.setDepth(opts.depth ?? 40);
  emitter.explode(count);

  scene.time.delayedCall(lifespan + 80, () => {
    if (emitter && emitter.scene) {
      emitter.destroy();
    }
  });
}

/**
 * Aplica screen shake estándar en la cámara principal.
 * @param {Phaser.Scene} scene
 * @param {number} [duration=200]
 * @param {number} [intensity=0.01]
 */
export function shakeCamera(scene, duration = 200, intensity = 0.01) {
  scene?.cameras?.main?.shake(duration, intensity);
}

/**
 * Muestra un texto flotante animado (+puntos, combos, alertas).
 * @param {Phaser.Scene} scene
 * @param {number} x
 * @param {number} y
 * @param {string} message
 * @param {string} [color='#00f0ff']
 */
export function showFloatingText(scene, x, y, message, color = '#00f0ff') {
  if (!scene?.add || !scene?.tweens) return;
  const label = scene.add
    .text(x, y, message, {
      fontFamily: 'Rajdhani, Inter, sans-serif',
      fontSize: '20px',
      fontStyle: 'bold',
      color,
      stroke: '#0a0a0f',
      strokeThickness: 4
    })
    .setOrigin(0.5)
    .setDepth(50);

  scene.tweens.add({
    targets: label,
    y: y - 34,
    alpha: 0,
    scale: 1.15,
    duration: 620,
    ease: 'Cubic.Out',
    onComplete: () => label.destroy()
  });
}

/**
 * Muestra el banner animado "¡NUEVO RÉCORD!" dentro del canvas de Phaser.
 * @param {Phaser.Scene} scene
 */
export function showNewRecordBanner(scene) {
  if (!scene?.add || !scene?.cameras?.main) return;
  const { centerX, centerY } = scene.cameras.main;

  burstParticles(scene, centerX - 60, centerY - 30, PALETTE.yellow, 24, {
    circle: true,
    lifespan: 700,
    speed: { min: 80, max: 260 }
  });
  burstParticles(scene, centerX + 60, centerY - 30, PALETTE.cyan, 24, {
    circle: true,
    lifespan: 700,
    speed: { min: 80, max: 260 }
  });

  const banner = scene.add
    .text(centerX, centerY - 26, '★ ¡NUEVO RÉCORD! ★', {
      fontFamily: 'Rajdhani, Inter, sans-serif',
      fontSize: '30px',
      fontStyle: 'bold',
      color: '#ffdd00',
      stroke: '#0a0a0f',
      strokeThickness: 6
    })
    .setOrigin(0.5)
    .setDepth(80)
    .setScale(0.3);

  scene.tweens.add({
    targets: banner,
    scale: 1.12,
    duration: 280,
    ease: 'Back.Out',
    yoyo: false,
    onComplete: () => {
      if (!banner.scene) return;
      scene.tweens.add({
        targets: banner,
        scale: 1,
        duration: 220,
        yoyo: true,
        repeat: 2
      });
    }
  });

  return banner;
}

/**
 * Cierra la partida de forma uniforme: guarda high score, reproduce fanfarria
 * o game over, muestra banner "¡NUEVO RÉCORD!" si aplica y notifica al HUD.
 * @param {Phaser.Scene} scene
 * @param {string} gameKey
 * @param {number} score
 * @param {object} hooks
 * @param {{ won?: boolean, baseDelayMs?: number }} [options]
 * @returns {boolean} Si se superó el récord anterior.
 */
export function completeGameOver(scene, gameKey, score, hooks, options = {}) {
  const { won = false, baseDelayMs = 650 } = options;
  const isNewRecord = saveHighScore(gameKey, score);

  if (isNewRecord) {
    sfx.newRecord();
    showNewRecordBanner(scene);
  } else if (won) {
    sfx.powerup();
  } else {
    sfx.gameover();
  }

  hooks?.onGameOver?.({
    score,
    isNewRecord,
    delayMs: isNewRecord ? 1100 : baseDelayMs
  });

  return isNewRecord;
}
