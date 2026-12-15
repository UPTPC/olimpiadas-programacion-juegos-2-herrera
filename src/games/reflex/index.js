/**
 * @file Escena Phaser 3 para Reflejos (Reaction).
 * Genera formas geométricas con tween de escala (aparecer -> desaparecer),
 * sistema de 3 vidas, racha multiplicadora, ritmo acelerado, partículas
 * y soporte dual: clic/tap directo o retícula neón con flechas + Espacio.
 */

import Phaser from 'phaser';
import { initAudio, sfx } from '../../shared/audio.js';
import {
  PALETTE,
  burstParticles,
  completeGameOver,
  shakeCamera,
  showFloatingText
} from '../../shared/fx.js';
import { createPhaserGame } from '../../shared/phaserConfig.js';
import {
  REFLEX_HEIGHT,
  REFLEX_WIDTH,
  RETICLE_RADIUS,
  RETICLE_SPEED,
  computeReflexPoints,
  computeReflexTiming,
  findTargetInReticle
} from './logic.js';

/** Escena principal de precisión y reflejos neón. */
export class ReflexScene extends Phaser.Scene {
  /**
   * @param {object} [hooks={}] Callbacks del HUD del modal.
   */
  constructor(hooks = {}) {
    super('ReflexScene');
    this.hooks = hooks;
  }

  /** Inicializa arena, retícula de teclado, puntero y temporizadores de aparición. */
  create() {
    this.score = 0;
    this.lives = 3;
    this.hits = 0;
    this.streak = 0;
    this.alive = true;
    this.spawnAcc = 0;
    this.targets = new Set();

    this.drawArena();
    this.createReticle();
    this.setupInputs();
    this.syncHud();

    // Detectar clics en vacío para penalizar fallos de puntería directa
    this.input.on('pointerdown', (pointer, currentlyOver) => {
      if (!this.alive) return;
      initAudio();
      if (currentlyOver.length === 0) {
        this.loseLife(pointer.x, pointer.y, '¡FALLO!');
      }
    });

    // Generar primer objetivo casi de inmediato para ritmo instantáneo
    this.spawnAcc = 850;

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.targets.clear();
    });
  }

  /** Dibuja el fondo cuadriculado neón y el marco de la arena. */
  drawArena() {
    const g = this.add.graphics().setDepth(0);
    g.fillStyle(0x0b0b14, 1);
    g.fillRect(0, 0, REFLEX_WIDTH, REFLEX_HEIGHT);

    g.lineStyle(1, PALETTE.magenta, 0.08);
    for (let x = 0; x <= REFLEX_WIDTH; x += 40) {
      g.lineBetween(x, 0, x, REFLEX_HEIGHT);
    }
    for (let y = 0; y <= REFLEX_HEIGHT; y += 40) {
      g.lineBetween(0, y, REFLEX_WIDTH, y);
    }

    g.lineStyle(2, PALETTE.magenta, 0.45);
    g.strokeRect(1, 1, REFLEX_WIDTH - 2, REFLEX_HEIGHT - 2);
  }

  /** Construye la retícula neón controlada por las 4 flechas del teclado. */
  createReticle() {
    const ring = this.add.circle(0, 0, RETICLE_RADIUS, PALETTE.cyan, 0.08);
    ring.setStrokeStyle(2, PALETTE.cyan, 0.9);
    const crossH = this.add.rectangle(0, 0, 18, 2, PALETTE.yellow, 0.95);
    const crossV = this.add.rectangle(0, 0, 2, 18, PALETTE.yellow, 0.95);

    this.reticle = this.add
      .container(REFLEX_WIDTH / 2, REFLEX_HEIGHT / 2, [ring, crossH, crossV])
      .setDepth(35)
      .setVisible(false);
  }

  /** Configura las entradas de teclado (4 flechas + Espacio/Enter) y botones virtuales. */
  setupInputs() {
    this.cursors = this.input.keyboard.createCursorKeys();
    this.wasd = this.input.keyboard.addKeys('W,A,S,D,SPACE,ENTER');

    this.input.keyboard.on('keydown', (ev) => {
      if (!this.alive) return;
      initAudio();
      const k = ev.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 'a', 's', 'd'].includes(k)) {
        this.reticle.setVisible(true);
      } else if (ev.code === 'Space' || ev.code === 'Enter') {
        ev.preventDefault();
        if (!ev.repeat) {
          this.reticle.setVisible(true);
          this.fireReticle();
        }
      }
    });

    this.hooks.registerVirtualInput?.((action) => {
      if (!this.alive) return;
      this.reticle.setVisible(true);
      const step = 36;
      if (action === 'left') this.reticle.x = Math.max(28, this.reticle.x - step);
      else if (action === 'right') this.reticle.x = Math.min(REFLEX_WIDTH - 28, this.reticle.x + step);
      else if (action === 'up') this.reticle.y = Math.max(28, this.reticle.y - step);
      else if (action === 'down') this.reticle.y = Math.min(REFLEX_HEIGHT - 28, this.reticle.y + step);
      else if (action === 'fire') this.fireReticle();
    });
  }

  /** Dispara un pulso de precisión en la posición de la retícula. */
  fireReticle() {
    const pulse = this.add
      .circle(this.reticle.x, this.reticle.y, RETICLE_RADIUS, PALETTE.cyan, 0.25)
      .setStrokeStyle(2, 0xffffff, 0.9)
      .setDepth(34);
    this.tweens.add({
      targets: pulse,
      scale: 1.45,
      alpha: 0,
      duration: 150,
      onComplete: () => pulse.destroy()
    });

    const hit = findTargetInReticle(this.reticle, this.targets, RETICLE_RADIUS);
    if (hit && hit.scene) {
      this.collectTarget(hit);
    } else {
      this.loseLife(this.reticle.x, this.reticle.y, '¡FALLO!');
    }
  }

  /** Actualiza puntos, vidas y multiplicador de racha en el HUD del modal. */
  syncHud() {
    this.hooks.onScore?.(this.score);
    const mult = 1 + Math.floor(Math.max(0, this.streak - 1) / 5);
    this.hooks.onStats?.('VIDAS / RACHA', `${'♥'.repeat(Math.max(0, this.lives))} • x${mult}`);
  }

  /**
   * Procesa el acierto de un objetivo activo, otorga puntos y emite partículas.
   * @param {Phaser.GameObjects.Shape} shape Figura impactada.
   */
  collectTarget(shape) {
    if (!this.alive || !shape?.scene || !this.targets.has(shape)) return;
    this.targets.delete(shape);
    this.tweens.killTweensOf(shape);

    const sx = shape.x;
    const sy = shape.y;
    const isBonus = Boolean(shape.isBonus);
    const isCircle = Boolean(shape.isCircle);
    const color = shape.baseColor ?? PALETTE.cyan;
    shape.destroy();

    this.hits += 1;
    this.streak += 1;
    const { points, multiplier } = computeReflexPoints(this.streak, isBonus);
    this.score += points;

    isBonus ? sfx.powerup() : sfx.coin();
    burstParticles(this, sx, sy, color, isBonus ? 22 : 14, { circle: isCircle });
    const msg = multiplier > 1 ? `+${points} (x${multiplier})` : `+${points}`;
    showFloatingText(this, sx, sy, msg, isBonus ? '#ffdd00' : '#00f0ff');
    this.syncHud();
  }

  /** Genera un nuevo objetivo neón (círculo o cuadrado, estándar o dorado bonus). */
  spawnTarget() {
    const isBonus = Math.random() < 0.16;
    const isCircle = Math.random() < 0.55;
    const radius = isBonus ? 24 : Phaser.Math.Between(25, 34);
    const margin = 52;
    const x = Phaser.Math.Between(margin, REFLEX_WIDTH - margin);
    const y = Phaser.Math.Between(margin, REFLEX_HEIGHT - margin);
    const color = isBonus ? PALETTE.yellow : isCircle ? PALETTE.cyan : PALETTE.magenta;

    const shape = isCircle
      ? this.add.circle(x, y, radius, color, 0.9)
      : this.add.rectangle(x, y, radius * 1.8, radius * 1.8, color, 0.9);

    shape.isBonus = isBonus;
    shape.isCircle = isCircle;
    shape.baseColor = color;
    shape.hitRadius = radius;

    shape
      .setStrokeStyle(3, 0xffffff, 0.85)
      .setScale(0.15)
      .setDepth(10)
      .setInteractive({ useHandCursor: true });

    const { targetLifetimeMs } = computeReflexTiming(this.hits);
    this.targets.add(shape);

    shape.once('pointerdown', () => {
      initAudio();
      this.collectTarget(shape);
    });

    this.tweens.add({
      targets: shape,
      scale: 1.05,
      duration: 160,
      ease: 'Back.Out',
      onComplete: () => {
        if (!shape.scene) return;
        this.tweens.add({
          targets: shape,
          scale: 0.05,
          alpha: 0.25,
          duration: targetLifetimeMs,
          ease: 'Sine.In',
          onComplete: () => {
            if (!shape.scene) return;
            this.targets.delete(shape);
            const sx = shape.x;
            const sy = shape.y;
            shape.destroy();
            if (this.alive) {
              this.loseLife(sx, sy, '¡EXPIRÓ!');
            }
          }
        });
      }
    });
  }

  /**
   * Resta una vida, reinicia racha y dispara retroalimentación visual/sonora.
   * @param {number} x Coordenada X del fallo.
   * @param {number} y Coordenada Y del fallo.
   * @param {string} reason Etiqueta descriptiva del fallo.
   */
  loseLife(x, y, reason) {
    if (!this.alive) return;
    this.streak = 0;
    this.lives -= 1;
    sfx.hit();
    shakeCamera(this, 190, 0.012);
    burstParticles(this, x, y, PALETTE.red, 14, { circle: true });
    showFloatingText(this, x, y, reason, '#ff3b5c');
    this.syncHud();

    if (this.lives <= 0) {
      this.handleDeath();
    }
  }

  /** Limpia objetivos pendientes y ejecuta cierre uniforme de fin de partida. */
  handleDeath() {
    this.alive = false;
    this.reticle.setVisible(false);
    for (const t of this.targets) {
      this.tweens.killTweensOf(t);
      t.destroy();
    }
    this.targets.clear();

    shakeCamera(this, 280, 0.016);
    burstParticles(this, REFLEX_WIDTH / 2, REFLEX_HEIGHT / 2, PALETTE.magenta, 30, {
      circle: true
    });
    completeGameOver(this, 'reflex', this.score, this.hooks);
  }

  /**
   * Actualiza movimiento continuo de la retícula con flechas y cadencia de spawns.
   * @param {number} _time Tiempo total de escena.
   * @param {number} delta Delta en milisegundos.
   */
  update(_time, delta) {
    if (!this.alive) return;

    const dtSec = Math.min(delta, 100) / 1000;
    let dx = 0;
    let dy = 0;
    if (this.cursors.left.isDown || this.wasd.A.isDown) dx -= 1;
    if (this.cursors.right.isDown || this.wasd.D.isDown) dx += 1;
    if (this.cursors.up.isDown || this.wasd.W.isDown) dy -= 1;
    if (this.cursors.down.isDown || this.wasd.S.isDown) dy += 1;

    if (dx !== 0 || dy !== 0) {
      this.reticle.setVisible(true);
      const len = Math.hypot(dx, dy);
      this.reticle.x = Phaser.Math.Clamp(
        this.reticle.x + (dx / len) * RETICLE_SPEED * dtSec,
        28,
        REFLEX_WIDTH - 28
      );
      this.reticle.y = Phaser.Math.Clamp(
        this.reticle.y + (dy / len) * RETICLE_SPEED * dtSec,
        28,
        REFLEX_HEIGHT - 28
      );
    }

    const { spawnIntervalMs } = computeReflexTiming(this.hits);
    this.spawnAcc += Math.min(delta, 100);
    if (this.spawnAcc >= spawnIntervalMs) {
      this.spawnAcc = 0;
      this.spawnTarget();
    }
  }
}

/**
 * Monta el juego Reflejos en el contenedor dado.
 * @param {HTMLElement} parent Nodo DOM de montaje.
 * @param {object} hooks Hooks del modal HUD.
 * @returns {Phaser.Game}
 */
export function createGame(parent, hooks) {
  return createPhaserGame({
    parent,
    width: REFLEX_WIDTH,
    height: REFLEX_HEIGHT,
    scene: new ReflexScene(hooks)
  });
}
