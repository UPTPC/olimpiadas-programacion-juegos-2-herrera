/**
 * @file Escena Phaser 3 para Rompebloques Neón.
 * Combina muros procedurales multi-resistencia, bloques bomba en cadena,
 * multi-bola, bola de plasma perforante, cañones láser y controles de 4 flechas
 * (← → mover paleta, ↑ lanzar / pulso de potencia, ↓ imán de captura).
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
  BALL_BASE_SPEED,
  BREAKOUT_HEIGHT,
  BREAKOUT_WIDTH,
  PADDLE_BASE_WIDTH,
  PADDLE_WIDE_WIDTH,
  PADDLE_Y,
  computeBallVelocity,
  computeBounceAngle,
  computeBrickScore,
  createLevelLayout,
  findChainExplosionBricks
} from './logic.js';

const PADDLE_H = 16;
const PADDLE_SPEED = 560;
const BALL_RADIUS = 8;

const POWERUP_META = Object.freeze({
  multi: { label: 'MULTIBOLA', tag: 'x3', color: PALETTE.yellow },
  wide: { label: 'EXPANSOR', tag: '↔', color: PALETTE.cyan },
  plasma: { label: 'PLASMA', tag: '🔥', color: PALETTE.magenta },
  laser: { label: 'LÁSER', tag: '⚡', color: PALETTE.green }
});

/** Escena principal de Rompebloques Neón. */
export class BreakoutScene extends Phaser.Scene {
  /**
   * @param {object} [hooks={}] Callbacks del HUD del modal.
   */
  constructor(hooks = {}) {
    super('BreakoutScene');
    this.hooks = hooks;
  }

  /** Inicializa arena, paleta, nivel inicial, entradas y estado de partida. */
  create() {
    this.score = 0;
    this.lives = 3;
    this.level = 1;
    this.combo = 0;
    this.alive = true;

    this.paddleWidth = PADDLE_BASE_WIDTH;
    this.wideUntil = 0;
    this.plasmaUntil = 0;
    this.laserUntil = 0;
    this.laserAcc = 0;
    this.pulseCooldownUntil = 0;
    this.pulseActiveUntil = 0;
    this.virtualMagnetUntil = 0;

    this.bricks = [];
    this.balls = [];
    this.capsules = [];
    this.lasers = [];

    this.drawArena();
    this.createPaddle();
    this.loadLevel(this.level);
    this.spawnAttachedBall();
    this.setupInputs();
    this.syncHud();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.cleanup());
  }

  /** Dibuja el fondo cyberpunk, rejilla sutil y marco luminoso de rebote. */
  drawArena() {
    const g = this.add.graphics().setDepth(0);
    g.fillStyle(0x0a0a12, 1);
    g.fillRect(0, 0, BREAKOUT_WIDTH, BREAKOUT_HEIGHT);

    g.lineStyle(1, PALETTE.cyan, 0.06);
    for (let x = 0; x <= BREAKOUT_WIDTH; x += 35) {
      g.lineBetween(x, 0, x, BREAKOUT_HEIGHT);
    }
    for (let y = 0; y <= BREAKOUT_HEIGHT; y += 35) {
      g.lineBetween(0, y, BREAKOUT_WIDTH, y);
    }

    g.lineStyle(2, PALETTE.cyan, 0.55);
    g.strokeRect(4, 4, BREAKOUT_WIDTH - 8, BREAKOUT_HEIGHT - 8);

    // Línea de peligro inferior
    g.lineStyle(1, PALETTE.magenta, 0.28);
    g.lineBetween(12, BREAKOUT_HEIGHT - 18, BREAKOUT_WIDTH - 12, BREAKOUT_HEIGHT - 18);
  }

  /** Construye la paleta del jugador con núcleo energético y torretas láser opcionales. */
  createPaddle() {
    this.paddleBody = this.add
      .rectangle(0, 0, this.paddleWidth, PADDLE_H, PALETTE.cyan, 0.95)
      .setStrokeStyle(2, 0xffffff, 0.9);
    this.paddleCore = this.add.rectangle(0, 0, 34, 6, 0xffffff, 0.85);
    this.paddleLeftTip = this.add
      .rectangle(-this.paddleWidth / 2 + 6, -6, 5, 8, PALETTE.green)
      .setVisible(false);
    this.paddleRightTip = this.add
      .rectangle(this.paddleWidth / 2 - 6, -6, 5, 8, PALETTE.green)
      .setVisible(false);

    this.paddle = this.add
      .container(BREAKOUT_WIDTH / 2, PADDLE_Y, [
        this.paddleBody,
        this.paddleCore,
        this.paddleLeftTip,
        this.paddleRightTip
      ])
      .setDepth(15);
  }

  /**
   * Construye los bloques visuales para el nivel indicado.
   * @param {number} level Nivel a cargar.
   */
  loadLevel(level) {
    for (const b of this.bricks) {
      b.rect?.destroy();
      b.badge?.destroy();
    }
    this.bricks = [];

    const specs = createLevelLayout(level);
    for (const spec of specs) {
      const rect = this.add
        .rectangle(spec.x, spec.y, spec.w, spec.h, spec.color, 0.92)
        .setStrokeStyle(2, spec.kind === 'bomb' ? PALETTE.yellow : 0xffffff, 0.72)
        .setDepth(8);

      let badge = null;
      if (spec.kind === 'bomb') {
        badge = this.add
          .circle(spec.x, spec.y, 4.5, PALETTE.yellow, 0.95)
          .setDepth(9);
      } else if (spec.maxHp > 1) {
        badge = this.add
          .rectangle(spec.x, spec.y, spec.w * 0.45, 4, 0xffffff, 0.65)
          .setDepth(9);
      }

      this.bricks.push({ ...spec, rect, badge });
    }
  }

  /** Crea una bola nueva anclada sobre la paleta lista para lanzarse. */
  spawnAttachedBall() {
    const ball = this.createBallObj(this.paddle.x, PADDLE_Y - PADDLE_H / 2 - BALL_RADIUS - 2, 0, 0);
    ball.attached = true;
    ball.offsetX = 0;
    this.balls.push(ball);
  }

  /**
   * Instancia un objeto visual de bola con estela luminosa.
   * @param {number} x Posición X inicial.
   * @param {number} y Posición Y inicial.
   * @param {number} vx Velocidad horizontal.
   * @param {number} vy Velocidad vertical.
   */
  createBallObj(x, y, vx, vy) {
    const sprite = this.add
      .circle(x, y, BALL_RADIUS, 0xffffff, 1)
      .setStrokeStyle(2.5, PALETTE.cyan, 1)
      .setDepth(18);
    return {
      x,
      y,
      vx,
      vy,
      radius: BALL_RADIUS,
      attached: false,
      offsetX: 0,
      powerShot: false,
      sprite,
      trailAcc: 0
    };
  }

  /** Configura las 4 flechas del teclado, WASD, Espacio, ratón/touch y botones virtuales. */
  setupInputs() {
    this.cursors = this.input.keyboard.createCursorKeys();
    this.wasd = this.input.keyboard.addKeys('W,A,S,D,SPACE');
    this.input.keyboard.addCapture([
      Phaser.Input.Keyboard.KeyCodes.UP,
      Phaser.Input.Keyboard.KeyCodes.DOWN,
      Phaser.Input.Keyboard.KeyCodes.LEFT,
      Phaser.Input.Keyboard.KeyCodes.RIGHT,
      Phaser.Input.Keyboard.KeyCodes.SPACE
    ]);

    this.input.keyboard.on('keydown', (ev) => {
      if (!this.alive || ev.repeat) return;
      initAudio();
      const k = ev.key.toLowerCase();
      if (k === 'arrowup' || k === 'w' || ev.code === 'Space') {
        ev.preventDefault();
        this.triggerUpAction();
      }
    });

    this.input.on('pointermove', (pointer) => {
      if (!this.alive) return;
      if (pointer.isDown || pointer.wasTouch === false) {
        this.movePaddleTo(pointer.x);
      }
    });

    this.input.on('pointerdown', (pointer) => {
      if (!this.alive) return;
      initAudio();
      this.movePaddleTo(pointer.x);
      this.triggerUpAction();
    });

    this.hooks.registerVirtualInput?.((action) => {
      if (!this.alive) return;
      if (action === 'left') this.movePaddleTo(this.paddle.x - 44);
      else if (action === 'right') this.movePaddleTo(this.paddle.x + 44);
      else if (action === 'up') this.triggerUpAction();
      else if (action === 'down') {
        this.virtualMagnetUntil = this.time.now + 1400;
        sfx.turn();
      }
    });
  }

  /**
   * Mueve la paleta respetando los límites internos del tablero y arrastra bolas ancladas.
   * @param {number} targetX Coordenada X deseada.
   */
  movePaddleTo(targetX) {
    const half = this.paddleWidth / 2 + 8;
    this.paddle.x = Phaser.Math.Clamp(targetX, half, BREAKOUT_WIDTH - half);
    for (const b of this.balls) {
      if (b.attached) {
        b.x = this.paddle.x + b.offsetX;
        b.sprite.setPosition(b.x, b.y);
      }
    }
  }

  /**
   * Lanza bolas ancladas o dispara el Pulso Neón vertical si todas están en vuelo.
   */
  triggerUpAction() {
    let launched = false;
    const speed = BALL_BASE_SPEED + (this.level - 1) * 22;

    for (const b of this.balls) {
      if (!b.attached) continue;
      b.attached = false;
      const angle = computeBounceAngle(b.x, this.paddle.x, this.paddleWidth);
      const jitter = Math.abs(b.offsetX) < 4 ? (Math.random() > 0.5 ? 0.14 : -0.14) : 0;
      const vel = computeBallVelocity(angle + jitter, speed);
      b.vx = vel.vx;
      b.vy = vel.vy;
      launched = true;
    }

    if (launched) {
      sfx.paddle();
      return;
    }

    const now = this.time.now;
    if (now >= this.pulseCooldownUntil) {
      this.pulseCooldownUntil = now + 1600;
      this.pulseActiveUntil = now + 260;
      sfx.hop();

      const ring = this.add
        .rectangle(this.paddle.x, PADDLE_Y - 8, this.paddleWidth, 12, PALETTE.yellow, 0.35)
        .setStrokeStyle(2, PALETTE.yellow, 0.9)
        .setDepth(14);
      this.tweens.add({
        targets: ring,
        y: PADDLE_Y - 34,
        scaleX: 1.18,
        alpha: 0,
        duration: 240,
        onComplete: () => ring.destroy()
      });
    }
  }

  /** Actualiza puntuación, vidas, nivel y estado de potenciadores en el HUD. */
  syncHud() {
    this.hooks.onScore?.(this.score);
    this.hooks.onStats?.('VIDAS / NIVEL', `${'♥'.repeat(Math.max(0, this.lives))} • N${this.level}`);
  }

  /**
   * Evalúa colisión círculo-rectángulo y devuelve el lado de rebote.
   * @param {{ x: number, y: number, radius: number }} ball Bola actual.
   * @param {{ x: number, y: number, w: number, h: number }} box Rectángulo objetivo.
   * @returns {'x' | 'y' | null} Eje de rebote o `null` si no hay intersección.
   */
  hitTestCircleRect(ball, box) {
    const halfW = box.w / 2;
    const halfH = box.h / 2;
    const closestX = Phaser.Math.Clamp(ball.x, box.x - halfW, box.x + halfW);
    const closestY = Phaser.Math.Clamp(ball.y, box.y - halfH, box.y + halfH);
    const dx = ball.x - closestX;
    const dy = ball.y - closestY;
    if (dx * dx + dy * dy > ball.radius * ball.radius) return null;

    const overlapX = halfW + ball.radius - Math.abs(ball.x - box.x);
    const overlapY = halfH + ball.radius - Math.abs(ball.y - box.y);
    return overlapX < overlapY ? 'x' : 'y';
  }

  /**
   * Aplica daño a un bloque y ejecuta efectos de destrucción, bomba en cadena o cápsula.
   * @param {object} brick Bloque impactado.
   * @param {number} damage Puntos de daño aplicados.
   * @param {boolean} powerShot Si el impacto proviene de Pulso Neón.
   * @param {boolean} [allowDrop=true] Si puede soltar cápsula de poder.
   */
  damageBrick(brick, damage, powerShot, allowDrop = true) {
    if (!brick.alive) return;
    brick.hp -= damage;

    if (brick.hp > 0) {
      sfx.click();
      brick.rect.setAlpha(0.42 + (brick.hp / brick.maxHp) * 0.5);
      burstParticles(this, brick.x, brick.y, brick.color, 6);
      return;
    }

    brick.alive = false;
    brick.rect?.destroy();
    brick.badge?.destroy();

    this.combo += 1;
    const pts = computeBrickScore(brick.points, this.combo, this.level, powerShot);
    this.score += pts;
    this.hooks.onScore?.(this.score);

    sfx.brick(this.combo);
    burstParticles(this, brick.x, brick.y, brick.color, 14);
    const label = this.combo >= 4 ? `+${pts} x${this.combo}` : `+${pts}`;
    showFloatingText(this, brick.x, brick.y, label, powerShot ? '#ffdd00' : '#00f0ff');

    if (brick.kind === 'bomb') {
      sfx.explosion();
      shakeCamera(this, 220, 0.015);
      burstParticles(this, brick.x, brick.y, PALETTE.yellow, 26, { circle: true });
      const neighbors = findChainExplosionBricks(this.bricks, brick);
      for (const nb of neighbors) {
        this.damageBrick(nb, 99, powerShot, false);
      }
      showFloatingText(this, brick.x, brick.y - 14, '¡CADENA!', '#ffdd00');
    } else if (allowDrop && Math.random() < 0.2) {
      this.spawnPowerupCapsule(brick.x, brick.y);
    }
  }

  /**
   * Genera una cápsula descendente de potenciador en la posición del bloque roto.
   * @param {number} x Coordenada X.
   * @param {number} y Coordenada Y.
   */
  spawnPowerupCapsule(x, y) {
    const keys = Object.keys(POWERUP_META);
    const kind = keys[Math.floor(Math.random() * keys.length)];
    const meta = POWERUP_META[kind];

    const bg = this.add
      .rectangle(0, 0, 38, 20, 0x111324, 0.95)
      .setStrokeStyle(2, meta.color, 1);
    const txt = this.add
      .text(0, 0, meta.tag, {
        fontFamily: 'Rajdhani, Inter, sans-serif',
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#ffffff'
      })
      .setOrigin(0.5);

    const container = this.add.container(x, y, [bg, txt]).setDepth(14);
    this.capsules.push({ x, y, vy: 145, kind, container });
  }

  /**
   * Activa el potenciador capturado por la paleta.
   * @param {'multi' | 'wide' | 'plasma' | 'laser'} kind Tipo de cápsula.
   */
  applyPowerup(kind) {
    const now = this.time.now;
    const meta = POWERUP_META[kind];
    sfx.powerup();
    burstParticles(this, this.paddle.x, this.paddle.y, meta.color, 18, { circle: true });
    showFloatingText(this, this.paddle.x, this.paddle.y - 28, meta.label, '#ffdd00');

    if (kind === 'multi') {
      const source = this.balls[0];
      if (source && this.balls.length < 6) {
        if (source.attached) this.triggerUpAction();
        const speed = Math.hypot(source.vx, source.vy) || BALL_BASE_SPEED;
        for (const offsetAngle of [-0.36, 0.36]) {
          const baseAngle = Math.atan2(source.vy, source.vx);
          const vel = computeBallVelocity(baseAngle + offsetAngle, speed);
          this.balls.push(this.createBallObj(source.x, source.y, vel.vx, vel.vy));
        }
      }
    } else if (kind === 'wide') {
      this.wideUntil = now + 10500;
    } else if (kind === 'plasma') {
      this.plasmaUntil = now + 7500;
    } else if (kind === 'laser') {
      this.laserUntil = now + 8500;
    }
  }

  /** Dispara dos rayos láser verticales desde los extremos de la paleta. */
  firePaddleLasers() {
    sfx.laser();
    const lx = this.paddle.x - this.paddleWidth / 2 + 8;
    const rx = this.paddle.x + this.paddleWidth / 2 - 8;
    for (const x of [lx, rx]) {
      const beam = this.add.rectangle(x, PADDLE_Y - 16, 4, 18, PALETTE.green, 1).setDepth(13);
      this.lasers.push({ x, y: PADDLE_Y - 16, vy: -640, sprite: beam });
    }
  }

  /** Avanza al siguiente nivel cuando no quedan bloques activos. */
  advanceLevel() {
    this.level += 1;
    this.score += 250 * this.level;
    this.combo = 0;
    sfx.powerup();
    shakeCamera(this, 180, 0.01);
    burstParticles(this, BREAKOUT_WIDTH / 2, BREAKOUT_HEIGHT / 2, PALETTE.yellow, 32, {
      circle: true
    });
    showFloatingText(
      this,
      BREAKOUT_WIDTH / 2,
      BREAKOUT_HEIGHT / 2,
      `¡NIVEL ${this.level}! +${250 * this.level}`,
      '#ffdd00'
    );

    for (const b of this.balls) b.sprite.destroy();
    for (const c of this.capsules) c.container.destroy();
    for (const l of this.lasers) l.sprite.destroy();
    this.balls = [];
    this.capsules = [];
    this.lasers = [];

    this.loadLevel(this.level);
    this.spawnAttachedBall();
    this.syncHud();
  }

  /**
   * Simula física de bolas, paleta, imán, láseres, cápsulas y limpieza de nivel.
   * @param {number} time Tiempo total de escena.
   * @param {number} delta Delta en ms.
   */
  update(time, delta) {
    if (!this.alive) return;

    const dtSec = Math.min(delta, 50) / 1000;
    const now = this.time.now;

    // Estado de potenciadores de paleta
    const targetWidth = now < this.wideUntil ? PADDLE_WIDE_WIDTH : PADDLE_BASE_WIDTH;
    if (targetWidth !== this.paddleWidth) {
      this.paddleWidth = targetWidth;
      this.paddleBody.setSize(this.paddleWidth, PADDLE_H);
      this.paddleLeftTip.setX(-this.paddleWidth / 2 + 6);
      this.paddleRightTip.setX(this.paddleWidth / 2 - 6);
    }

    const magnetActive =
      this.cursors.down.isDown || this.wasd.S.isDown || now < this.virtualMagnetUntil;
    const pulseActive = now < this.pulseActiveUntil;
    const laserActive = now < this.laserUntil;
    const plasmaActive = now < this.plasmaUntil;

    this.paddleLeftTip.setVisible(laserActive);
    this.paddleRightTip.setVisible(laserActive);

    if (pulseActive) {
      this.paddleBody.setFillStyle(PALETTE.yellow, 1);
      this.paddle.y = PADDLE_Y - 12;
    } else if (magnetActive) {
      this.paddleBody.setFillStyle(PALETTE.green, 0.95);
      this.paddle.y = PADDLE_Y + 2;
    } else {
      this.paddleBody.setFillStyle(PALETTE.cyan, 0.95);
      this.paddle.y = PADDLE_Y;
    }

    let moveDir = 0;
    if (this.cursors.left.isDown || this.wasd.A.isDown) moveDir -= 1;
    if (this.cursors.right.isDown || this.wasd.D.isDown) moveDir += 1;
    if (moveDir !== 0) {
      this.movePaddleTo(this.paddle.x + moveDir * PADDLE_SPEED * dtSec);
    }

    if (laserActive) {
      this.laserAcc += delta;
      if (this.laserAcc >= 340) {
        this.laserAcc = 0;
        this.firePaddleLasers();
      }
    }

    // Sub-pasos para evitar atravesar bloques a alta velocidad
    const subSteps = 2;
    const stepDt = dtSec / subSteps;

    for (let s = 0; s < subSteps; s++) {
      for (const ball of this.balls) {
        if (ball.attached) continue;

        ball.x += ball.vx * stepDt;
        ball.y += ball.vy * stepDt;

        // Rebotes en muros laterales y superior
        if (ball.x <= BALL_RADIUS + 6) {
          ball.x = BALL_RADIUS + 6;
          ball.vx = Math.abs(ball.vx);
          sfx.click();
        } else if (ball.x >= BREAKOUT_WIDTH - BALL_RADIUS - 6) {
          ball.x = BREAKOUT_WIDTH - BALL_RADIUS - 6;
          ball.vx = -Math.abs(ball.vx);
          sfx.click();
        }

        if (ball.y <= BALL_RADIUS + 6) {
          ball.y = BALL_RADIUS + 6;
          ball.vy = Math.abs(ball.vy);
          sfx.click();
        }

        // Colisión con la paleta
        const paddleBox = {
          x: this.paddle.x,
          y: this.paddle.y,
          w: this.paddleWidth,
          h: PADDLE_H
        };
        if (ball.vy > 0 && this.hitTestCircleRect(ball, paddleBox)) {
          this.combo = 0;
          ball.y = this.paddle.y - PADDLE_H / 2 - BALL_RADIUS - 1;

          if (magnetActive) {
            ball.attached = true;
            ball.vx = 0;
            ball.vy = 0;
            ball.powerShot = false;
            ball.offsetX = Phaser.Math.Clamp(
              ball.x - this.paddle.x,
              -this.paddleWidth / 2 + 12,
              this.paddleWidth / 2 - 12
            );
            sfx.turn();
          } else {
            const baseSpeed = BALL_BASE_SPEED + (this.level - 1) * 22;
            ball.powerShot = pulseActive;
            const targetSpeed = pulseActive ? baseSpeed * 1.24 : baseSpeed;
            const angle = computeBounceAngle(ball.x, this.paddle.x, this.paddleWidth);
            const vel = computeBallVelocity(angle, targetSpeed);
            ball.vx = vel.vx;
            ball.vy = vel.vy;
            sfx.paddle();
            burstParticles(
              this,
              ball.x,
              this.paddle.y - 8,
              pulseActive ? PALETTE.yellow : PALETTE.cyan,
              pulseActive ? 14 : 7
            );
          }
        }

        // Colisión contra bloques activos
        for (const brick of this.bricks) {
          if (!brick.alive) continue;
          const axis = this.hitTestCircleRect(ball, brick);
          if (!axis) continue;

          if (!plasmaActive) {
            if (axis === 'x') ball.vx = -ball.vx;
            else ball.vy = -ball.vy;
          }

          // Evitar trayectorias casi horizontales infinitas
          if (Math.abs(ball.vy) < 75) {
            ball.vy = ball.vy < 0 ? -95 : 95;
          }

          const dmg = ball.powerShot || plasmaActive ? 2 : 1;
          this.damageBrick(brick, dmg, ball.powerShot);
          break;
        }
      }
    }

    // Actualizar visuales, estelas y bolas perdidas
    for (let i = this.balls.length - 1; i >= 0; i--) {
      const ball = this.balls[i];
      ball.sprite.setPosition(ball.x, ball.y);
      const tint = plasmaActive ? PALETTE.magenta : ball.powerShot ? PALETTE.yellow : PALETTE.cyan;
      ball.sprite.setStrokeStyle(2.5, tint, 1);

      if (!ball.attached) {
        ball.trailAcc += delta;
        if (ball.trailAcc >= 38) {
          ball.trailAcc = 0;
          const ghost = this.add.circle(ball.x, ball.y, BALL_RADIUS * 0.72, tint, 0.35).setDepth(16);
          this.tweens.add({
            targets: ghost,
            scale: 0.2,
            alpha: 0,
            duration: 180,
            onComplete: () => ghost.destroy()
          });
        }
      }

      if (ball.y > BREAKOUT_HEIGHT + 20) {
        ball.sprite.destroy();
        this.balls.splice(i, 1);
      }
    }

    // Actualizar cápsulas de power-up (el imán las atrae hacia la paleta)
    for (let i = this.capsules.length - 1; i >= 0; i--) {
      const cap = this.capsules[i];
      cap.y += cap.vy * dtSec;
      if (magnetActive) {
        cap.x = Phaser.Math.Linear(cap.x, this.paddle.x, Math.min(1, dtSec * 4.5));
      }
      cap.container.setPosition(cap.x, cap.y);

      const caught =
        Math.abs(cap.x - this.paddle.x) <= this.paddleWidth / 2 + 18 &&
        Math.abs(cap.y - this.paddle.y) <= PADDLE_H + 12;

      if (caught) {
        this.applyPowerup(cap.kind);
        cap.container.destroy();
        this.capsules.splice(i, 1);
      } else if (cap.y > BREAKOUT_HEIGHT + 24) {
        cap.container.destroy();
        this.capsules.splice(i, 1);
      }
    }

    // Actualizar rayos láser de paleta
    for (let i = this.lasers.length - 1; i >= 0; i--) {
      const beam = this.lasers[i];
      beam.y += beam.vy * dtSec;
      beam.sprite.setPosition(beam.x, beam.y);

      let consumed = beam.y < -20;
      if (!consumed) {
        for (const brick of this.bricks) {
          if (!brick.alive) continue;
          if (
            Math.abs(beam.x - brick.x) <= brick.w / 2 + 3 &&
            Math.abs(beam.y - brick.y) <= brick.h / 2 + 8
          ) {
            this.damageBrick(brick, 1, false);
            consumed = true;
            break;
          }
        }
      }

      if (consumed) {
        beam.sprite.destroy();
        this.lasers.splice(i, 1);
      }
    }

    // Comprobar victoria de nivel o pérdida de vida
    if (this.bricks.every((b) => !b.alive)) {
      this.advanceLevel();
      return;
    }

    if (this.balls.length === 0) {
      this.lives -= 1;
      this.combo = 0;
      this.wideUntil = 0;
      this.plasmaUntil = 0;
      this.laserUntil = 0;
      sfx.hit();
      shakeCamera(this, 240, 0.015);
      this.syncHud();

      if (this.lives <= 0) {
        this.alive = false;
        completeGameOver(this, 'breakout', this.score, this.hooks);
      } else {
        this.spawnAttachedBall();
      }
    }
  }

  /** Libera referencias visuales temporales al destruir la escena. */
  cleanup() {
    this.bricks = [];
    this.balls = [];
    this.capsules = [];
    this.lasers = [];
  }
}

/**
 * Monta el juego Rompebloques Neón en el contenedor dado.
 * @param {HTMLElement} parent Nodo DOM de montaje.
 * @param {object} hooks Callbacks del HUD y Game Over.
 * @returns {Phaser.Game}
 */
export function createGame(parent, hooks) {
  return createPhaserGame({
    parent,
    width: BREAKOUT_WIDTH,
    height: BREAKOUT_HEIGHT,
    scene: new BreakoutScene(hooks)
  });
}
