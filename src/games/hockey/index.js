/**
 * @file Escena Phaser 3 para Hockey Neón (Air Hockey Arcade).
 * Pista luminosa procedural, estela dinámica del disco según velocidad,
 * rival IA adaptativo por rondas, orbes potenciadores, chispas de impacto
 * y control total con las 4 flechas del teclado (↑ ↓ ← →), Espacio turbo y mouse/touch.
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
  GOAL_WIDTH,
  HOCKEY_HEIGHT,
  HOCKEY_WIDTH,
  PUCK_RADIUS,
  RINK_PAD,
  STRIKER_RADIUS,
  checkGoalScored,
  computeAiTarget,
  computeGoalScore,
  resolveCircleBounce
} from './logic.js';

const PLAYER_BASE_SPEED = 435;
const DASH_SPEED = 700;
const GOALS_PER_ROUND = 3;

const ORB_TYPES = Object.freeze({
  big: { label: 'PALETA XL', color: PALETTE.cyan },
  wall: { label: 'BARRERA LÁSER', color: PALETTE.green },
  turbo: { label: 'GOLPE TURBO', color: PALETTE.yellow }
});

/** Escena principal de Hockey Neón en pista vertical. */
export class HockeyScene extends Phaser.Scene {
  /**
   * @param {object} [hooks={}] Callbacks del HUD del modal.
   */
  constructor(hooks = {}) {
    super('HockeyScene');
    this.hooks = hooks;
  }

  /** Inicializa la pista, paletas, disco, marcadores en pista y controles. */
  create() {
    this.score = 0;
    this.lives = 5;
    this.round = 1;
    this.playerRoundGoals = 0;
    this.aiRoundGoals = 0;
    this.rallyHits = 0;
    this.alive = true;
    this.resetPauseUntil = 0;

    this.dashUntil = 0;
    this.dashCooldownUntil = 0;
    this.bigPaddleUntil = 0;
    this.goalShieldUntil = 0;
    this.nextTurboShot = false;
    this.orbSpawnAcc = 0;
    this.activeOrb = null;
    this.trailAcc = 0;
    this.virtualImpulse = { vx: 0, vy: 0, until: 0 };

    this.drawRink();
    this.createEntities();
    this.setupInputs();
    this.resetServe('player');
    this.syncHud();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.cleanup());
  }

  /** Dibuja la pista neón, línea central, áreas de portería y barrera láser defensiva. */
  drawRink() {
    const g = this.add.graphics().setDepth(0);
    g.fillStyle(0x0a0b14, 1);
    g.fillRect(0, 0, HOCKEY_WIDTH, HOCKEY_HEIGHT);

    // Superficie interior de hielo cibernético
    g.fillStyle(0x0f1221, 1);
    g.fillRoundedRect(
      RINK_PAD,
      RINK_PAD,
      HOCKEY_WIDTH - RINK_PAD * 2,
      HOCKEY_HEIGHT - RINK_PAD * 2,
      20
    );

    // Mitad superior (IA) y mitad inferior (Jugador)
    g.lineStyle(2, PALETTE.cyan, 0.28);
    g.lineBetween(RINK_PAD, HOCKEY_HEIGHT / 2, HOCKEY_WIDTH - RINK_PAD, HOCKEY_HEIGHT / 2);
    g.strokeCircle(HOCKEY_WIDTH / 2, HOCKEY_HEIGHT / 2, 62);
    g.fillStyle(PALETTE.cyan, 0.25);
    g.fillCircle(HOCKEY_WIDTH / 2, HOCKEY_HEIGHT / 2, 6);

    // Áreas de portería
    g.lineStyle(2, PALETTE.magenta, 0.42);
    g.strokeCircle(HOCKEY_WIDTH / 2, RINK_PAD, GOAL_WIDTH / 2);
    g.lineStyle(2, PALETTE.cyan, 0.42);
    g.strokeCircle(HOCKEY_WIDTH / 2, HOCKEY_HEIGHT - RINK_PAD, GOAL_WIDTH / 2);

    // Borde exterior con aberturas en ambas porterías
    const goalLeft = HOCKEY_WIDTH / 2 - GOAL_WIDTH / 2;
    const goalRight = HOCKEY_WIDTH / 2 + GOAL_WIDTH / 2;
    g.lineStyle(3, PALETTE.magenta, 0.8);
    g.lineBetween(RINK_PAD, RINK_PAD, goalLeft, RINK_PAD);
    g.lineBetween(goalRight, RINK_PAD, HOCKEY_WIDTH - RINK_PAD, RINK_PAD);
    g.lineBetween(RINK_PAD, RINK_PAD, RINK_PAD, HOCKEY_HEIGHT / 2);
    g.lineBetween(HOCKEY_WIDTH - RINK_PAD, RINK_PAD, HOCKEY_WIDTH - RINK_PAD, HOCKEY_HEIGHT / 2);

    g.lineStyle(3, PALETTE.cyan, 0.8);
    g.lineBetween(RINK_PAD, HOCKEY_HEIGHT / 2, RINK_PAD, HOCKEY_HEIGHT - RINK_PAD);
    g.lineBetween(
      HOCKEY_WIDTH - RINK_PAD,
      HOCKEY_HEIGHT / 2,
      HOCKEY_WIDTH - RINK_PAD,
      HOCKEY_HEIGHT - RINK_PAD
    );
    g.lineBetween(RINK_PAD, HOCKEY_HEIGHT - RINK_PAD, goalLeft, HOCKEY_HEIGHT - RINK_PAD);
    g.lineBetween(
      goalRight,
      HOCKEY_HEIGHT - RINK_PAD,
      HOCKEY_WIDTH - RINK_PAD,
      HOCKEY_HEIGHT - RINK_PAD
    );

    // Marcador sutil impreso en pista
    this.courtScoreText = this.add
      .text(HOCKEY_WIDTH / 2, HOCKEY_HEIGHT / 2, '0 - 0', {
        fontFamily: 'Rajdhani, Inter, sans-serif',
        fontSize: '32px',
        fontStyle: 'bold',
        color: '#8888aa'
      })
      .setOrigin(0.5)
      .setAlpha(0.32)
      .setDepth(1);

    // Barrera láser temporal frente a la portería del jugador
    this.goalBarrier = this.add
      .rectangle(
        HOCKEY_WIDTH / 2,
        HOCKEY_HEIGHT - RINK_PAD - 4,
        GOAL_WIDTH - 10,
        6,
        PALETTE.green,
        0.92
      )
      .setDepth(8)
      .setVisible(false);
  }

  /** Crea las paletas (jugador e IA) y el disco energético. */
  createEntities() {
    this.playerState = {
      x: HOCKEY_WIDTH / 2,
      y: HOCKEY_HEIGHT - 105,
      vx: 0,
      vy: 0,
      radius: STRIKER_RADIUS
    };
    this.aiState = {
      x: HOCKEY_WIDTH / 2,
      y: 105,
      vx: 0,
      vy: 0,
      radius: STRIKER_RADIUS
    };
    this.puck = {
      x: HOCKEY_WIDTH / 2,
      y: HOCKEY_HEIGHT / 2,
      vx: 0,
      vy: 0,
      radius: PUCK_RADIUS,
      lastTouch: 'player',
      turboShot: false
    };

    const pOuter = this.add
      .circle(0, 0, STRIKER_RADIUS, PALETTE.cyan, 0.9)
      .setStrokeStyle(3, 0xffffff, 0.9);
    const pInner = this.add.circle(0, 0, 10, 0x0a0b14, 0.85).setStrokeStyle(2, PALETTE.cyan, 1);
    this.playerOuter = pOuter;
    this.playerSprite = this.add
      .container(this.playerState.x, this.playerState.y, [pOuter, pInner])
      .setDepth(14);

    const aOuter = this.add
      .circle(0, 0, STRIKER_RADIUS, PALETTE.magenta, 0.9)
      .setStrokeStyle(3, 0xffffff, 0.85);
    const aInner = this.add
      .circle(0, 0, 10, 0x0a0b14, 0.85)
      .setStrokeStyle(2, PALETTE.magenta, 1);
    this.aiSprite = this.add
      .container(this.aiState.x, this.aiState.y, [aOuter, aInner])
      .setDepth(14);

    this.puckSprite = this.add
      .circle(this.puck.x, this.puck.y, PUCK_RADIUS, PALETTE.yellow, 1)
      .setStrokeStyle(2.5, 0xffffff, 0.95)
      .setDepth(16);
  }

  /** Configura entradas con las 4 flechas, WASD, Espacio (impulso), drag táctil y D-pad. */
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
      if (ev.code === 'Space') {
        ev.preventDefault();
        this.triggerDash();
      }
    });

    this.input.on('pointermove', (pointer) => {
      if (!this.alive || !pointer.isDown) return;
      initAudio();
      const prevX = this.playerState.x;
      const prevY = this.playerState.y;
      const targetX = this.clampPlayerX(pointer.x);
      const targetY = this.clampPlayerY(pointer.y);
      this.playerState.vx = (targetX - prevX) * 28;
      this.playerState.vy = (targetY - prevY) * 28;
      this.playerState.x = targetX;
      this.playerState.y = targetY;
    });

    this.input.on('pointerdown', () => initAudio());

    this.hooks.registerVirtualInput?.((action) => {
      if (!this.alive) return;
      const speed = 360;
      const map = {
        left: { vx: -speed, vy: 0 },
        right: { vx: speed, vy: 0 },
        up: { vx: 0, vy: -speed },
        down: { vx: 0, vy: speed }
      };
      const vec = map[action];
      if (vec) {
        this.virtualImpulse = { ...vec, until: this.time.now + 190 };
      }
    });
  }

  /** Activa un breve impulso de velocidad para remates potentes. */
  triggerDash() {
    const now = this.time.now;
    if (now < this.dashCooldownUntil) return;
    this.dashUntil = now + 220;
    this.dashCooldownUntil = now + 900;
    sfx.hop();
    burstParticles(this, this.playerState.x, this.playerState.y, PALETTE.cyan, 10, { circle: true });
  }

  /** Limita la posición horizontal de la paleta del jugador dentro de la pista. */
  clampPlayerX(x) {
    const r = this.playerState.radius;
    return Phaser.Math.Clamp(x, RINK_PAD + r, HOCKEY_WIDTH - RINK_PAD - r);
  }

  /** Limita la posición vertical de la paleta del jugador dentro de su mitad de pista. */
  clampPlayerY(y) {
    const r = this.playerState.radius;
    return Phaser.Math.Clamp(y, HOCKEY_HEIGHT / 2 + r + 4, HOCKEY_HEIGHT - RINK_PAD - r);
  }

  /**
   * Coloca el disco y las paletas para el saque tras un gol o inicio de ronda.
   * @param {'player' | 'ai'} toward Lado hacia el cual parte suavemente el saque.
   */
  resetServe(toward) {
    this.rallyHits = 0;
    this.playerState.x = HOCKEY_WIDTH / 2;
    this.playerState.y = HOCKEY_HEIGHT - 110;
    this.playerState.vx = 0;
    this.playerState.vy = 0;

    this.aiState.x = HOCKEY_WIDTH / 2;
    this.aiState.y = 110;
    this.aiState.vx = 0;
    this.aiState.vy = 0;

    this.puck.x = HOCKEY_WIDTH / 2;
    this.puck.y = HOCKEY_HEIGHT / 2 + (toward === 'player' ? 42 : -42);
    this.puck.vx = (Math.random() > 0.5 ? 1 : -1) * 90;
    this.puck.vy = toward === 'player' ? 140 : -140;
    this.puck.turboShot = false;
    this.resetPauseUntil = this.time.now + 450;
  }

  /** Sincroniza puntos, vidas, ronda y marcador en pista con el HUD. */
  syncHud() {
    this.hooks.onScore?.(this.score);
    this.hooks.onStats?.(
      'VIDAS / RONDA',
      `${'♥'.repeat(Math.max(0, this.lives))} • R${this.round} (${this.playerRoundGoals}-${this.aiRoundGoals})`
    );
    this.courtScoreText?.setText(`${this.playerRoundGoals} - ${this.aiRoundGoals}`);
  }

  /** Genera un orbe potenciador en la zona central de la pista. */
  spawnCenterOrb() {
    if (this.activeOrb) return;
    const keys = Object.keys(ORB_TYPES);
    const kind = keys[Math.floor(Math.random() * keys.length)];
    const meta = ORB_TYPES[kind];
    const x = Phaser.Math.Between(95, HOCKEY_WIDTH - 95);
    const y = Phaser.Math.Between(HOCKEY_HEIGHT * 0.38, HOCKEY_HEIGHT * 0.62);

    const node = this.add
      .circle(x, y, 13, meta.color, 0.25)
      .setStrokeStyle(2.5, meta.color, 1)
      .setDepth(10);
    this.tweens.add({
      targets: node,
      scale: 1.22,
      duration: 420,
      yoyo: true,
      repeat: -1
    });

    this.activeOrb = { x, y, kind, node };
  }

  /**
   * Activa el potenciador obtenido al golpear el orbe central.
   * @param {'big' | 'wall' | 'turbo'} kind Tipo de orbe capturado.
   */
  activateOrb(kind) {
    const now = this.time.now;
    const meta = ORB_TYPES[kind];
    sfx.powerup();
    burstParticles(this, this.puck.x, this.puck.y, meta.color, 18, { circle: true });
    showFloatingText(this, this.puck.x, this.puck.y - 16, meta.label, '#ffdd00');

    if (kind === 'big') {
      this.bigPaddleUntil = now + 8500;
    } else if (kind === 'wall') {
      this.goalShieldUntil = now + 9000;
    } else if (kind === 'turbo') {
      this.nextTurboShot = true;
    }
  }

  /**
   * Procesa un gol en cualquiera de las porterías y actualiza ronda o fin de partida.
   * @param {'player' | 'ai'} scorer Autor del gol.
   */
  handleGoal(scorer) {
    if (scorer === 'player') {
      this.playerRoundGoals += 1;
      const pts = computeGoalScore(this.round, this.rallyHits, this.puck.turboShot);
      this.score += pts;
      sfx.goal();
      shakeCamera(this, 240, 0.014);
      burstParticles(this, this.puck.x, RINK_PAD + 14, PALETTE.cyan, 34, { circle: true });
      showFloatingText(this, HOCKEY_WIDTH / 2, 160, `¡GOLAZO! +${pts}`, '#00f0ff');

      if (this.playerRoundGoals >= GOALS_PER_ROUND) {
        const roundBonus = 300 * this.round;
        this.score += roundBonus;
        this.round += 1;
        this.playerRoundGoals = 0;
        this.aiRoundGoals = 0;
        this.lives = Math.min(5, this.lives + 1);
        sfx.powerup();
        showFloatingText(
          this,
          HOCKEY_WIDTH / 2,
          HOCKEY_HEIGHT / 2 - 44,
          `¡RONDA ${this.round}! +${roundBonus}`,
          '#ffdd00'
        );
      }

      this.syncHud();
      this.resetServe('ai');
      return;
    }

    // Gol de la IA
    this.aiRoundGoals += 1;
    this.lives -= 1;
    sfx.hit();
    shakeCamera(this, 260, 0.016);
    burstParticles(this, this.puck.x, HOCKEY_HEIGHT - RINK_PAD - 14, PALETTE.red, 28, {
      circle: true
    });
    showFloatingText(this, HOCKEY_WIDTH / 2, HOCKEY_HEIGHT - 160, '¡GOL RIVAL!', '#ff3b5c');

    if (this.aiRoundGoals >= GOALS_PER_ROUND) {
      this.playerRoundGoals = 0;
      this.aiRoundGoals = 0;
    }
    this.syncHud();

    if (this.lives <= 0) {
      this.alive = false;
      this.puckSprite.setVisible(false);
      completeGameOver(this, 'hockey', this.score, this.hooks);
      return;
    }

    this.resetServe('player');
  }

  /**
   * Simula física de paletas, disco, paredes, porterías, IA y estelas luminosas.
   * @param {number} _time Tiempo total de escena.
   * @param {number} delta Delta en ms.
   */
  update(_time, delta) {
    if (!this.alive) return;

    const now = this.time.now;
    const dtSec = Math.min(delta, 50) / 1000;

    // Tamaño dinámico de paleta y barrera láser defensiva
    const targetRadius = now < this.bigPaddleUntil ? STRIKER_RADIUS + 11 : STRIKER_RADIUS;
    if (this.playerState.radius !== targetRadius) {
      this.playerState.radius = targetRadius;
      this.playerOuter.setRadius(targetRadius);
    }
    const shieldOn = now < this.goalShieldUntil;
    this.goalBarrier.setVisible(shieldOn);

    // Movimiento continuo del jugador con las 4 flechas o WASD
    let dx = 0;
    let dy = 0;
    if (this.cursors.left.isDown || this.wasd.A.isDown) dx -= 1;
    if (this.cursors.right.isDown || this.wasd.D.isDown) dx += 1;
    if (this.cursors.up.isDown || this.wasd.W.isDown) dy -= 1;
    if (this.cursors.down.isDown || this.wasd.S.isDown) dy += 1;

    const dashActive = now < this.dashUntil;
    const moveSpeed = dashActive ? DASH_SPEED : PLAYER_BASE_SPEED;

    if (dx !== 0 || dy !== 0) {
      const len = Math.hypot(dx, dy);
      this.playerState.vx = (dx / len) * moveSpeed;
      this.playerState.vy = (dy / len) * moveSpeed;
      this.playerState.x = this.clampPlayerX(this.playerState.x + this.playerState.vx * dtSec);
      this.playerState.y = this.clampPlayerY(this.playerState.y + this.playerState.vy * dtSec);
    } else if (now < this.virtualImpulse.until) {
      this.playerState.vx = this.virtualImpulse.vx;
      this.playerState.vy = this.virtualImpulse.vy;
      this.playerState.x = this.clampPlayerX(this.playerState.x + this.playerState.vx * dtSec);
      this.playerState.y = this.clampPlayerY(this.playerState.y + this.playerState.vy * dtSec);
    } else {
      this.playerState.vx *= 0.8;
      this.playerState.vy *= 0.8;
    }

    // Movimiento de IA en la mitad superior
    const aiTarget = computeAiTarget(this.puck, this.aiState, this.round);
    const adx = aiTarget.x - this.aiState.x;
    const ady = aiTarget.y - this.aiState.y;
    const adist = Math.hypot(adx, ady);
    if (adist > 2) {
      const step = Math.min(adist, aiTarget.maxSpeed * dtSec);
      this.aiState.vx = (adx / adist) * aiTarget.maxSpeed;
      this.aiState.vy = (ady / adist) * aiTarget.maxSpeed;
      this.aiState.x += (adx / adist) * step;
      this.aiState.y += (ady / adist) * step;
    } else {
      this.aiState.vx = 0;
      this.aiState.vy = 0;
    }

    // Orbes centrales periódicos
    this.orbSpawnAcc += delta;
    if (this.orbSpawnAcc >= 11500) {
      this.orbSpawnAcc = 0;
      this.spawnCenterOrb();
    }

    if (now >= this.resetPauseUntil) {
      const subSteps = 2;
      const stepDt = dtSec / subSteps;

      for (let s = 0; s < subSteps; s++) {
        this.puck.x += this.puck.vx * stepDt;
        this.puck.y += this.puck.vy * stepDt;
        this.puck.vx *= 0.9985;
        this.puck.vy *= 0.9985;

        // Barrera láser defensiva ante la portería del jugador
        const goalMinX = HOCKEY_WIDTH / 2 - GOAL_WIDTH / 2;
        const goalMaxX = HOCKEY_WIDTH / 2 + GOAL_WIDTH / 2;
        if (
          shieldOn &&
          this.puck.vy > 0 &&
          this.puck.y + PUCK_RADIUS >= HOCKEY_HEIGHT - RINK_PAD - 8 &&
          this.puck.x >= goalMinX &&
          this.puck.x <= goalMaxX
        ) {
          this.puck.y = HOCKEY_HEIGHT - RINK_PAD - 10 - PUCK_RADIUS;
          this.puck.vy = -Math.abs(this.puck.vy) * 1.05;
          this.goalShieldUntil = 0;
          sfx.paddle();
          burstParticles(this, this.puck.x, this.puck.y, PALETTE.green, 16, { circle: true });
          showFloatingText(this, this.puck.x, this.puck.y - 18, '¡BLOQUEO!', '#00ff88');
        }

        // Comprobar gol antes de rebote en pared superior/inferior
        const scored = checkGoalScored(this.puck);
        if (scored) {
          this.handleGoal(scored);
          break;
        }

        // Rebotes en paredes laterales
        if (this.puck.x - PUCK_RADIUS <= RINK_PAD) {
          this.puck.x = RINK_PAD + PUCK_RADIUS;
          this.puck.vx = Math.abs(this.puck.vx);
          sfx.click();
          burstParticles(this, this.puck.x, this.puck.y, PALETTE.cyan, 6);
        } else if (this.puck.x + PUCK_RADIUS >= HOCKEY_WIDTH - RINK_PAD) {
          this.puck.x = HOCKEY_WIDTH - RINK_PAD - PUCK_RADIUS;
          this.puck.vx = -Math.abs(this.puck.vx);
          sfx.click();
          burstParticles(this, this.puck.x, this.puck.y, PALETTE.cyan, 6);
        }

        // Rebotes en fondos fuera de portería
        const inGoalOpening = this.puck.x >= goalMinX && this.puck.x <= goalMaxX;
        if (!inGoalOpening) {
          if (this.puck.y - PUCK_RADIUS <= RINK_PAD) {
            this.puck.y = RINK_PAD + PUCK_RADIUS;
            this.puck.vy = Math.abs(this.puck.vy);
            sfx.click();
          } else if (this.puck.y + PUCK_RADIUS >= HOCKEY_HEIGHT - RINK_PAD) {
            this.puck.y = HOCKEY_HEIGHT - RINK_PAD - PUCK_RADIUS;
            this.puck.vy = -Math.abs(this.puck.vy);
            sfx.click();
          }
        }

        // Colisión disco <-> jugador
        const playerBoost = dashActive || this.nextTurboShot ? 1.38 : 1.04;
        const pHit = resolveCircleBounce(
          this.puck,
          this.playerState,
          { vx: this.playerState.vx, vy: this.playerState.vy },
          playerBoost
        );
        if (pHit.hit) {
          this.puck.x = pHit.x;
          this.puck.y = pHit.y;
          this.puck.vx = pHit.vx;
          this.puck.vy = pHit.vy;
          this.puck.lastTouch = 'player';
          this.puck.turboShot = dashActive || this.nextTurboShot;
          this.nextTurboShot = false;
          this.rallyHits += 1;
          this.score += 5;
          this.hooks.onScore?.(this.score);
          sfx.paddle();
          burstParticles(
            this,
            this.puck.x,
            this.puck.y,
            this.puck.turboShot ? PALETTE.yellow : PALETTE.cyan,
            this.puck.turboShot ? 16 : 9
          );
          if (this.puck.turboShot) {
            shakeCamera(this, 110, 0.007);
          }
        }

        // Colisión disco <-> IA
        const aiHit = resolveCircleBounce(
          this.puck,
          this.aiState,
          { vx: this.aiState.vx, vy: this.aiState.vy },
          1.02
        );
        if (aiHit.hit) {
          this.puck.x = aiHit.x;
          this.puck.y = aiHit.y;
          this.puck.vx = aiHit.vx;
          this.puck.vy = aiHit.vy;
          this.puck.lastTouch = 'ai';
          this.puck.turboShot = false;
          this.rallyHits += 1;
          sfx.paddle();
          burstParticles(this, this.puck.x, this.puck.y, PALETTE.magenta, 8);
        }
      }
    }

    // Recolección de orbe central si el disco pasa sobre él
    if (this.activeOrb) {
      const distOrb = Math.hypot(this.puck.x - this.activeOrb.x, this.puck.y - this.activeOrb.y);
      if (distOrb <= PUCK_RADIUS + 15) {
        const kind = this.activeOrb.kind;
        this.tweens.killTweensOf(this.activeOrb.node);
        this.activeOrb.node.destroy();
        this.activeOrb = null;
        this.activateOrb(kind);
      }
    }

    // Sincronizar sprites y estela luminosa según rapidez del disco
    this.playerSprite.setPosition(this.playerState.x, this.playerState.y);
    this.aiSprite.setPosition(this.aiState.x, this.aiState.y);
    this.puckSprite.setPosition(this.puck.x, this.puck.y);

    const puckSpeed = Math.hypot(this.puck.vx, this.puck.vy);
    const trailColor =
      this.puck.turboShot || puckSpeed > 560
        ? PALETTE.magenta
        : puckSpeed > 380
          ? PALETTE.yellow
          : PALETTE.cyan;
    this.puckSprite.setFillStyle(trailColor, 1);

    this.trailAcc += delta;
    if (this.trailAcc >= 34 && puckSpeed > 180) {
      this.trailAcc = 0;
      const ghost = this.add
        .circle(this.puck.x, this.puck.y, PUCK_RADIUS * 0.78, trailColor, 0.34)
        .setDepth(15);
      this.tweens.add({
        targets: ghost,
        scale: 0.25,
        alpha: 0,
        duration: 180,
        onComplete: () => ghost.destroy()
      });
    }
  }

  /** Limpia orbes y tweens activos al cerrar la escena. */
  cleanup() {
    if (this.activeOrb?.node) {
      this.tweens.killTweensOf(this.activeOrb.node);
      this.activeOrb.node.destroy();
    }
    this.activeOrb = null;
  }
}

/**
 * Monta el juego Hockey Neón en el contenedor dado.
 * @param {HTMLElement} parent Nodo DOM de montaje.
 * @param {object} hooks Callbacks del HUD y Game Over.
 * @returns {Phaser.Game}
 */
export function createGame(parent, hooks) {
  return createPhaserGame({
    parent,
    width: HOCKEY_WIDTH,
    height: HOCKEY_HEIGHT,
    scene: new HockeyScene(hooks)
  });
}
