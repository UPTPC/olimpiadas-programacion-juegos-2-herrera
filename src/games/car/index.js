/**
 * @file Escena Phaser 3 para Carro (Carrera Infinita en 3 carriles).
 * Carretera TileSprite infinita, cambio de carril con tween, tráfico,
 * monedas, detección Near Miss y aceleración progresiva.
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
import { bindSwipe } from '../../shared/ui.js';
import {
  CAR_HEIGHT,
  CAR_WIDTH,
  LANE_CENTERS,
  PLAYER_Y,
  checkNearMiss,
  computeRoadSpeed,
  pickTrafficWave
} from './logic.js';

export class CarScene extends Phaser.Scene {
  constructor(hooks = {}) {
    super('CarScene');
    this.hooks = hooks;
  }

  create() {
    this.lane = 1;
    this.score = 0;
    this.distScoreAcc = 0;
    this.elapsedSec = 0;
    this.spawnAcc = 0;
    this.alive = true;
    this.unbindSwipe = null;

    this.generateTextures();

    this.road = this.add
      .tileSprite(CAR_WIDTH / 2, CAR_HEIGHT / 2, CAR_WIDTH, CAR_HEIGHT, 'car_road')
      .setDepth(0);

    this.player = this.physics.add
      .sprite(LANE_CENTERS[this.lane], PLAYER_Y, 'car_player')
      .setDepth(10);
    this.player.body.setSize(38, 72);

    this.obstacles = this.physics.add.group({ maxSize: 18 });
    this.coins = this.physics.add.group({ maxSize: 12 });

    this.physics.add.overlap(this.player, this.obstacles, this.onCrash, null, this);
    this.physics.add.overlap(this.player, this.coins, this.onCoin, null, this);

    this.setupInputs();
    this.hooks.onScore?.(0);
    this.hooks.onStats?.('VELOCIDAD', '110 km/h');

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.cleanup());
  }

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

  setupInputs() {
    this.input.keyboard.on('keydown', (ev) => {
      if (!this.alive) return;
      initAudio();
      const k = ev.key.toLowerCase();
      if (k === 'arrowleft' || k === 'a') this.shiftLane(-1);
      else if (k === 'arrowright' || k === 'd') this.shiftLane(1);
    });

    this.input.on('pointerdown', (pointer) => {
      if (!this.alive) return;
      initAudio();
      this.shiftLane(pointer.x < CAR_WIDTH / 2 ? -1 : 1);
    });

    this.hooks.registerVirtualInput?.((action) => {
      if (!this.alive) return;
      if (action === 'left') this.shiftLane(-1);
      else if (action === 'right') this.shiftLane(1);
    });

    this.unbindSwipe = bindSwipe(this.game.canvas, (dir) => {
      initAudio();
      if (dir === 'left') this.shiftLane(-1);
      else if (dir === 'right') this.shiftLane(1);
    });
  }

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

  recycle(group, obj) {
    if (!obj || !obj.active) return;
    group.killAndHide(obj);
    if (obj.body) {
      obj.body.enable = false;
      obj.body.setVelocity(0, 0);
    }
  }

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
      obs.setVelocity(0, speed * Phaser.Math.FloatBetween(0.82, 1.05));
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

  onCrash(_player, obs) {
    if (!obs.active || !this.alive) return;
    this.alive = false;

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

    const isNewRecord = saveHighScore('car', this.score);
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

    const dtSec = Math.min(delta, 100) / 1000;
    this.elapsedSec += dtSec;
    const speed = computeRoadSpeed(this.elapsedSec);

    this.road.tilePositionY -= speed * dtSec;

    this.distScoreAcc += dtSec * 12;
    if (this.distScoreAcc >= 1) {
      const add = Math.floor(this.distScoreAcc);
      this.distScoreAcc -= add;
      this.score += add;
      this.hooks.onScore?.(this.score);
    }

    const kmh = Math.round(speed * 0.38);
    this.hooks.onStats?.('VELOCIDAD', `${kmh} km/h`);

    const spawnIntervalMs = Math.max(460, 1050 - this.elapsedSec * 14);
    this.spawnAcc += delta;
    if (this.spawnAcc >= spawnIntervalMs) {
      this.spawnAcc = 0;
      this.spawnWave(speed);
    }

    for (const obs of this.obstacles.getChildren()) {
      if (!obs.active) continue;
      if (
        checkNearMiss({
          obsY: obs.y,
          obsLane: obs.laneIdx,
          playerLane: this.lane,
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
      if (coin.active && coin.y > CAR_HEIGHT + 50) this.recycle(this.coins, coin);
    }
  }

  cleanup() {
    this.unbindSwipe?.();
    this.unbindSwipe = null;
  }
}

/**
 * Monta el juego Carro en el contenedor dado.
 * @param {HTMLElement} parent
 * @param {object} hooks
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
