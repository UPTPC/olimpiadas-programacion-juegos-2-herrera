/**
 * @file Escena Phaser 3 para Carro (Carrera Infinita en 3 carriles).
 * Carretera TileSprite infinita, cambio de carril con tween, turbo/freno
 * con flechas arriba/abajo, tráfico, monedas, detección Near Miss y aceleración progresiva.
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
  CAR_HEIGHT,
  CAR_WIDTH,
  LANE_CENTERS,
  PLAYER_Y,
  checkNearMiss,
  computeRoadSpeed,
  computeSpeedMultiplier,
  computeTargetPlayerY,
  pickTrafficWave
} from './logic.js';

/** Escena principal del juego de carreras neón en 3 carriles. */
export class CarScene extends Phaser.Scene {
  /**
   * @param {object} [hooks={}] Callbacks del HUD del modal.
   */
  constructor(hooks = {}) {
    super('CarScene');
    this.hooks = hooks;
  }

  /** Inicializa carretera, vehículo del jugador, grupos de físicas y entradas. */
  create() {
    this.lane = 1;
    this.score = 0;
    this.distScoreAcc = 0;
    this.elapsedSec = 0;
    this.spawnAcc = 0;
    this.virtualThrottle = 'cruise';
    this.virtualThrottleTimer = 0;
    this.turboParticlesAcc = 0;
    this.alive = true;

    this.generateTextures();

    this.road = this.add
      .tileSprite(CAR_WIDTH / 2, CAR_HEIGHT / 2, CAR_WIDTH, CAR_HEIGHT, 'car_road')
      .setDepth(0);

    this.player = this.physics.add
      .sprite(LANE_CENTERS[this.lane], PLAYER_Y, 'car_player')
      .setDepth(10);
    this.player.body.setSize(38, 72);

    this.turboFlame = this.add
      .triangle(this.player.x, this.player.y + 46, 0, 0, 14, 0, 7, 22, PALETTE.yellow, 0.9)
      .setDepth(9)
      .setVisible(false);

    this.obstacles = this.physics.add.group({ maxSize: 18 });
    this.coins = this.physics.add.group({ maxSize: 12 });

    this.physics.add.overlap(this.player, this.obstacles, this.onCrash, null, this);
    this.physics.add.overlap(this.player, this.coins, this.onCoin, null, this);

    this.setupInputs();
    this.hooks.onScore?.(0);
    this.hooks.onStats?.('VELOCIDAD', '110 km/h');
  }

  /** Genera en memoria las texturas procedurales de carretera, vehículos y monedas. */
  generateTextures() {
    if (this.textures.exists('car_road')) return;

    const road = this.make.graphics({ x: 0, y: 0, add: false });
    road.fillStyle(0x0a0a0f, 1);
    road.fillRect(0, 0, CAR_WIDTH, 128);
    road.fillStyle(0x131320, 1);
    road.fillRect(62, 0, CAR_WIDTH - 124, 128);
    road.fillStyle(PALETTE.cyan, 0.75);
    road.fillRect(58, 0, 4, 128);
    road.fillStyle(PALETTE.magenta, 0.75);
    road.fillRect(CAR_WIDTH - 62, 0, 4, 128);
    road.fillStyle(0xe0e0e8, 0.45);
    road.fillRect(181, 14, 4, 52);
    road.fillRect(295, 14, 4, 52);
    road.generateTexture('car_road', CAR_WIDTH, 128);
    road.destroy();

    this.makeCarTexture('car_player', PALETTE.cyan, 0xffffff);
    this.makeCarTexture('car_enemy_1', PALETTE.magenta, PALETTE.yellow);
    this.makeCarTexture('car_enemy_2', PALETTE.red, 0xff9f1c);

    const coin = this.make.graphics({ x: 0, y: 0, add: false });
    coin.fillStyle(PALETTE.yellow, 1);
    coin.fillCircle(14, 14, 12);
    coin.lineStyle(2, 0xffffff, 0.8);
    coin.strokeCircle(14, 14, 11);
    coin.fillStyle(0xb8860b, 1);
    coin.fillRect(12, 7, 4, 14);
    coin.generateTexture('car_coin', 28, 28);
    coin.destroy();
  }

  /**
   * Dibuja proceduralmente un automóvil neón visto desde arriba.
   * @param {string} key Clave de textura en Phaser.
   * @param {number} bodyColor Color hexadecimal de carrocería.
   * @param {number} trimColor Color hexadecimal del borde luminoso.
   */
  makeCarTexture(key, bodyColor, trimColor) {
    const g = this.make.graphics({ x: 0, y: 0, add: false });
    g.fillStyle(bodyColor, 1);
    g.fillRoundedRect(6, 4, 38, 76, 8);
    g.lineStyle(2, trimColor, 0.85);
    g.strokeRoundedRect(6, 4, 38, 76, 8);
    g.fillStyle(0x0a0a14, 0.9);
    g.fillRoundedRect(12, 18, 26, 22, 4);
    g.fillRoundedRect(13, 48, 24, 14, 3);
    g.fillStyle(0x050508, 1);
    g.fillRect(2, 12, 5, 16);
    g.fillRect(43, 12, 5, 16);
    g.fillRect(2, 54, 5, 16);
    g.fillRect(43, 54, 5, 16);
    g.generateTexture(key, 50, 84);
    g.destroy();
  }

  /** Configura entradas de teclado (4 flechas/WASD), swipe/tap táctil y D-pad virtual. */
  setupInputs() {
    this.cursors = this.input.keyboard.createCursorKeys();
    this.wasd = this.input.keyboard.addKeys('W,A,S,D');

    this.input.keyboard.on('keydown', (ev) => {
      if (!this.alive || ev.repeat) return;
      initAudio();
      const k = ev.key.toLowerCase();
      if (k === 'arrowleft' || k === 'a') this.shiftLane(-1);
      else if (k === 'arrowright' || k === 'd') this.shiftLane(1);
    });

    let downX = null;
    let downY = null;

    this.input.on('pointerdown', (pointer) => {
      if (!this.alive) return;
      initAudio();
      downX = pointer.x;
      downY = pointer.y;
    });

    this.input.on('pointerup', (pointer) => {
      if (!this.alive || downX === null) return;
      const dx = pointer.x - downX;
      const dy = pointer.y - downY;
      downX = null;
      downY = null;

      if (Math.abs(dx) >= 24 && Math.abs(dx) >= Math.abs(dy)) {
        this.shiftLane(dx > 0 ? 1 : -1);
      } else if (Math.abs(dy) >= 28 && Math.abs(dy) > Math.abs(dx)) {
        this.triggerVirtualThrottle(dy < 0 ? 'turbo' : 'brake');
      } else {
        this.shiftLane(pointer.x < CAR_WIDTH / 2 ? -1 : 1);
      }
    });

    this.hooks.registerVirtualInput?.((action) => {
      if (!this.alive) return;
      if (action === 'left') this.shiftLane(-1);
      else if (action === 'right') this.shiftLane(1);
      else if (action === 'up') this.triggerVirtualThrottle('turbo');
      else if (action === 'down') this.triggerVirtualThrottle('brake');
    });
  }

  /**
   * Activa temporalmente turbo o freno desde controles táctiles o swipe vertical.
   * @param {'turbo' | 'brake'} mode Modo de empuje temporal.
   */
  triggerVirtualThrottle(mode) {
    this.virtualThrottle = mode;
    this.virtualThrottleTimer = 750;
    sfx.turn();
  }

  /**
   * Resuelve el estado vertical actual combinando teclas mantenidas y pulsos táctiles.
   * @returns {'turbo' | 'brake' | 'cruise'}
   */
  getActiveThrottle() {
    if (this.cursors.up.isDown || this.wasd.W.isDown) return 'turbo';
    if (this.cursors.down.isDown || this.wasd.S.isDown) return 'brake';
    if (this.virtualThrottleTimer > 0) return this.virtualThrottle;
    return 'cruise';
  }

  /**
   * Cambia de carril suavemente con inclinación visual del chasis.
   * @param {number} deltaLane Desplazamiento de carril (-1 izquierda, +1 derecha).
   */
  shiftLane(deltaLane) {
    const next = Phaser.Math.Clamp(this.lane + deltaLane, 0, LANE_CENTERS.length - 1);
    if (next === this.lane) return;
    this.lane = next;
    sfx.turn();

    this.tweens.killTweensOf(this.player);
    this.player.angle = deltaLane * 10;
    this.tweens.add({
      targets: this.player,
      x: LANE_CENTERS[this.lane],
      angle: 0,
      duration: 120,
      ease: 'Cubic.Out'
    });
  }

  /**
   * Recicla una entidad física dentro de su grupo para evitar asignaciones en bucle.
   * @param {Phaser.Physics.Arcade.Group} group Grupo propietario.
   * @param {Phaser.Physics.Arcade.Sprite} obj Instancia a desactivar.
   */
  recycle(group, obj) {
    if (!obj || !obj.active) return;
    group.killAndHide(obj);
    if (obj.body) {
      obj.body.enable = false;
      obj.body.setVelocity(0, 0);
    }
  }

  /**
   * Genera una oleada de tráfico enemigo y una moneda opcional en un carril libre.
   * @param {number} speed Velocidad efectiva actual de la vía.
   */
  spawnWave(speed) {
    const { obstacleLanes, coinLane } = pickTrafficWave(speed);

    for (const laneIdx of obstacleLanes) {
      const tex = Math.random() > 0.5 ? 'car_enemy_1' : 'car_enemy_2';
      const obs = this.obstacles.get(LANE_CENTERS[laneIdx], -60, tex);
      if (!obs) continue;

      obs.enableBody(true, LANE_CENTERS[laneIdx], -60, true, true);
      obs.setTexture(tex).setDepth(9);
      obs.body.setSize(36, 70);
      obs.laneIdx = laneIdx;
      obs.nearMissed = false;
      obs.baseSpeedRatio = Phaser.Math.FloatBetween(0.82, 1.05);
      obs.setVelocity(0, speed * obs.baseSpeedRatio);
    }

    if (coinLane !== null) {
      const coin = this.coins.get(LANE_CENTERS[coinLane], -60, 'car_coin');
      if (coin) {
        coin.enableBody(true, LANE_CENTERS[coinLane], -60, true, true);
        coin.setTexture('car_coin').setDepth(8);
        coin.body.setSize(24, 24);
        coin.setVelocity(0, speed * 0.9);
      }
    }
  }

  /**
   * Maneja la recolección de monedas otorgando +20 puntos y partículas doradas.
   * @param {Phaser.Physics.Arcade.Sprite} _player
   * @param {Phaser.Physics.Arcade.Sprite} coin
   */
  onCoin(_player, coin) {
    if (!coin.active || !this.alive) return;
    const cx = coin.x;
    const cy = coin.y;
    this.recycle(this.coins, coin);

    this.score += 20;
    sfx.coin();
    burstParticles(this, cx, cy, PALETTE.yellow, 14, { circle: true });
    showFloatingText(this, cx, cy, '+20', '#ffdd00');
    this.hooks.onScore?.(this.score);
  }

  /**
   * Detiene la carrera al chocar con tráfico enemigo y ejecuta Game Over uniforme.
   * @param {Phaser.Physics.Arcade.Sprite} _player
   * @param {Phaser.Physics.Arcade.Sprite} obs
   */
  onCrash(_player, obs) {
    if (!obs.active || !this.alive) return;
    this.alive = false;
    this.turboFlame.setVisible(false);

    sfx.explosion();
    shakeCamera(this, 300, 0.017);
    burstParticles(this, this.player.x, this.player.y, PALETTE.red, 30, {
      circle: true,
      speed: { min: 60, max: 260 }
    });

    for (const o of this.obstacles.getChildren()) {
      if (o.active) o.setVelocity(0, 0);
    }
    for (const c of this.coins.getChildren()) {
      if (c.active) c.setVelocity(0, 0);
    }

    completeGameOver(this, 'car', this.score, this.hooks);
  }

  /**
   * Actualiza desplazamiento de carretera, turbo/freno, spawns, near-miss y limpieza.
   * @param {number} _time Tiempo total de escena.
   * @param {number} delta Delta entre fotogramas en ms.
   */
  update(_time, delta) {
    if (!this.alive) return;

    const dtSec = Math.min(delta, 100) / 1000;
    this.elapsedSec += dtSec;
    if (this.virtualThrottleTimer > 0) {
      this.virtualThrottleTimer = Math.max(0, this.virtualThrottleTimer - delta);
    }

    const throttle = this.getActiveThrottle();
    const speedMult = computeSpeedMultiplier(throttle);
    const speed = computeRoadSpeed(this.elapsedSec) * speedMult;

    // Suaviza el avance o retroceso vertical del vehículo según ↑/↓
    const targetY = computeTargetPlayerY(throttle);
    this.player.y = Phaser.Math.Linear(this.player.y, targetY, Math.min(1, dtSec * 11));

    const isTurbo = throttle === 'turbo';
    this.turboFlame.setVisible(isTurbo);
    if (isTurbo) {
      this.turboFlame.setPosition(
        this.player.x - 7,
        this.player.y + 42 + Math.sin(this.elapsedSec * 48) * 3
      );
      this.turboParticlesAcc += delta;
      if (this.turboParticlesAcc >= 75) {
        this.turboParticlesAcc = 0;
        burstParticles(this, this.player.x, this.player.y + 44, PALETTE.cyan, 4, {
          speed: { min: 25, max: 75 },
          lifespan: 220
        });
      }
    }

    this.road.tilePositionY -= speed * dtSec;

    this.distScoreAcc += dtSec * 12 * (isTurbo ? 1.5 : 1);
    if (this.distScoreAcc >= 1) {
      const add = Math.floor(this.distScoreAcc);
      this.distScoreAcc -= add;
      this.score += add;
      this.hooks.onScore?.(this.score);
    }

    const kmh = Math.round(speed * 0.38);
    const tag = isTurbo ? ' TURBO' : throttle === 'brake' ? ' FRENO' : '';
    this.hooks.onStats?.('VELOCIDAD', `${kmh} km/h${tag}`);

    const spawnIntervalMs = Math.max(430, (1050 - this.elapsedSec * 14) / speedMult);
    this.spawnAcc += delta;
    if (this.spawnAcc >= spawnIntervalMs) {
      this.spawnAcc = 0;
      this.spawnWave(speed);
    }

    for (const obs of this.obstacles.getChildren()) {
      if (!obs.active) continue;
      obs.setVelocityY(speed * (obs.baseSpeedRatio || 0.95));
      if (
        checkNearMiss({
          obsY: obs.y,
          obsLane: obs.laneIdx,
          playerLane: this.lane,
          playerY: this.player.y,
          alreadyAwarded: obs.nearMissed
        })
      ) {
        obs.nearMissed = true;
        this.score += 25;
        sfx.nearMiss();
        burstParticles(this, this.player.x, this.player.y - 20, PALETTE.cyan, 10);
        showFloatingText(this, this.player.x, this.player.y - 44, '¡ROCE +25!', '#00f0ff');
        this.hooks.onScore?.(this.score);
      }
      if (obs.y > CAR_HEIGHT + 70) this.recycle(this.obstacles, obs);
    }

    for (const coin of this.coins.getChildren()) {
      if (!coin.active) continue;
      coin.setVelocityY(speed * 0.9);
      if (coin.y > CAR_HEIGHT + 50) this.recycle(this.coins, coin);
    }
  }
}

/**
 * Monta el juego Carro en el contenedor dado.
 * @param {HTMLElement} parent Nodo DOM donde Phaser inyectará el canvas.
 * @param {object} hooks Hooks de puntuación, métricas y Game Over.
 * @returns {Phaser.Game}
 */
export function createGame(parent, hooks) {
  return createPhaserGame({
    parent,
    width: CAR_WIDTH,
    height: CAR_HEIGHT,
    physics: true,
    scene: new CarScene(hooks)
  });
}
