/**
 * @file Escena Phaser 3 para Reflejos (Reaction).
 * Genera formas geométricas con tween de escala (aparecer -> desaparecer),
 * sistema de 3 vidas, racha multiplicadora, ritmo acelerado y partículas.
 */

import Phaser from 'phaser';
import { initAudio, sfx } from '../../shared/audio.js';
import {
  PALETTE,
  burstParticles,
  shakeCamera,
  showFloatingText,
  showNewRecordBanner
} from '../../shared/fx.js';
import { createPhaserGame } from '../../shared/phaserConfig.js';
import { saveHighScore } from '../../shared/storage.js';
import {
  REFLEX_HEIGHT,
  REFLEX_WIDTH,
  computeReflexPoints,
  computeReflexTiming
} from './logic.js';

export class ReflexScene extends Phaser.Scene {
  constructor(hooks = {}) {
    super('ReflexScene');
    this.hooks = hooks;
  }

  create() {
    this.score = 0;
    this.lives = 3;
    this.hits = 0;
    this.streak = 0;
    this.alive = true;
    this.spawnAcc = 0;
    this.targets = new Set();

    this.drawArena();
    this.syncHud();

    // Detectar clics en vacío para penalizar fallos de puntería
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

  syncHud() {
    this.hooks.onScore?.(this.score);
    const mult = 1 + Math.floor(Math.max(0, this.streak - 1) / 5);
    this.hooks.onStats?.('VIDAS / RACHA', `${'♥'.repeat(Math.max(0, this.lives))} • x${mult}`);
  }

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

    shape
      .setStrokeStyle(3, 0xffffff, 0.85)
      .setScale(0.15)
      .setDepth(10)
      .setInteractive({ useHandCursor: true });

    const { targetLifetimeMs } = computeReflexTiming(this.hits);
    this.targets.add(shape);

    shape.once('pointerdown', () => {
      if (!this.alive || !shape.scene) return;
      initAudio();
      this.targets.delete(shape);
      this.tweens.killTweensOf(shape);

      const sx = shape.x;
      const sy = shape.y;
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

  loseLife(x, y, reason) {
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

  handleDeath() {
    this.alive = false;
    for (const t of this.targets) {
      this.tweens.killTweensOf(t);
      t.destroy();
    }
    this.targets.clear();

    shakeCamera(this, 280, 0.016);
    burstParticles(this, REFLEX_WIDTH / 2, REFLEX_HEIGHT / 2, PALETTE.magenta, 30, {
      circle: true
    });

    const isNewRecord = saveHighScore('reflex', this.score);
    if (isNewRecord) {
      sfx.newRecord();
      showNewRecordBanner(this);
    } else {
      sfx.gameover();
    }

    this.hooks.onGameOver?.({
      score: this.score,
      isNewRecord,
      delayMs: isNewRecord ? 1100 : 650
    });
  }

  update(_time, delta) {
    if (!this.alive) return;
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
 * @param {HTMLElement} parent
 * @param {object} hooks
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
