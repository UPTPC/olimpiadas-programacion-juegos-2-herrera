/**
 * @file Escena Phaser 3 para Avión (Space Shooter Vertical).
 * Emplea Phaser.Physics.Arcade, pooling de grupos, fondo TileSprite infinito,
 * power-ups (disparo triple, láser, escudo), oleadas progresivas y partículas.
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
  PLANE_HEIGHT,
  PLANE_WIDTH,
  WEAPONS,
  getWaveConfig,
  pickEnemyArchetype
} from './logic.js';

/** Escena principal de combate espacial vertical Avión. */
export class PlaneScene extends Phaser.Scene {
  /**
   * @param {object} [hooks={}] Callbacks de HUD y Game Over.
   */
  constructor(hooks = {}) {
    super('PlaneScene');
    this.hooks = hooks;
  }

  /** Crea fondo estelar infinito, nave del jugador, grupos de pooling y colisiones. */
  create() {
    this.score = 0;
    this.kills = 0;
    this.lives = 3;
    this.wave = 1;
    this.weaponKey = 'single';
    this.weaponTimer = 0;
    this.shieldActive = false;
    this.invulnUntil = 0;
    this.fireAcc = 0;
    this.spawnAcc = 0;
    this.alive = true;

    this.generateTextures();

    this.bgNear = this.add
      .tileSprite(PLANE_WIDTH / 2, PLANE_HEIGHT / 2, PLANE_WIDTH, PLANE_HEIGHT, 'plane_stars')
      .setDepth(0);

    this.player = this.physics.add
      .sprite(PLANE_WIDTH / 2, PLANE_HEIGHT - 74, 'plane_ship')
      .setCollideWorldBounds(true)
      .setDepth(10);
    this.player.body.setSize(26, 30);

    this.shieldRing = this.add
      .circle(this.player.x, this.player.y, 28, PALETTE.cyan, 0.14)
      .setStrokeStyle(2, PALETTE.cyan, 0.9)
      .setVisible(false)
      .setDepth(11);

    this.bullets = this.physics.add.group({ maxSize: 60 });
    this.enemies = this.physics.add.group({ maxSize: 32 });
    this.powerups = this.physics.add.group({ maxSize: 10 });

    this.physics.add.overlap(this.bullets, this.enemies, this.onBulletHitEnemy, null, this);
    this.physics.add.overlap(this.player, this.enemies, this.onPlayerHitEnemy, null, this);
    this.physics.add.overlap(this.player, this.powerups, this.onCollectPowerup, null, this);

    this.setupInputs();
    this.syncHud();
  }

  /** Genera texturas vectoriales procedurales para nave, proyectiles, enemigos y power-ups. */
  generateTextures() {
    if (this.textures.exists('plane_stars')) return;

    const bg = this.make.graphics({ x: 0, y: 0, add: false });
    bg.fillStyle(0x0a0a0f, 1);
    bg.fillRect(0, 0, PLANE_WIDTH, 256);
    for (let i = 0; i < 65; i++) {
      const x = Math.floor(Math.random() * PLANE_WIDTH);
      const y = Math.floor(Math.random() * 256);
      const size = i % 7 === 0 ? 2 : 1;
      const color = i % 9 === 0 ? PALETTE.cyan : i % 11 === 0 ? PALETTE.magenta : 0xe0e0e8;
      bg.fillStyle(color, 0.35 + (i % 5) * 0.12);
      bg.fillRect(x, y, size, size * 2);
    }
    bg.generateTexture('plane_stars', PLANE_WIDTH, 256);
    bg.destroy();

    const ship = this.make.graphics({ x: 0, y: 0, add: false });
    ship.fillStyle(PALETTE.cyan, 1);
    ship.fillTriangle(20, 0, 4, 38, 36, 38);
    ship.fillStyle(0x0d1b2a, 1);
    ship.fillTriangle(20, 10, 13, 30, 27, 30);
    ship.fillStyle(PALETTE.magenta, 1);
    ship.fillRect(16, 36, 8, 6);
    ship.generateTexture('plane_ship', 40, 44);
    ship.destroy();

    const bullet = this.make.graphics({ x: 0, y: 0, add: false });
    bullet.fillStyle(PALETTE.yellow, 1);
    bullet.fillRoundedRect(0, 0, 6, 16, 3);
    bullet.generateTexture('plane_bullet', 6, 16);
    bullet.destroy();

    const laser = this.make.graphics({ x: 0, y: 0, add: false });
    laser.fillStyle(PALETTE.cyan, 1);
    laser.fillRect(0, 0, 8, 30);
    laser.fillStyle(0xffffff, 1);
    laser.fillRect(2, 0, 4, 30);
    laser.generateTexture('plane_laser', 8, 30);
    laser.destroy();

    this.makeEnemyTexture('plane_enemy_scout', PALETTE.magenta, 30, 28);
    this.makeEnemyTexture('plane_enemy_zigzag', 0xff9f1c, 34, 32);
    this.makeEnemyTexture('plane_enemy_tank', PALETTE.red, 44, 40);

    this.makePowerupTexture('plane_pu_triple', PALETTE.yellow);
    this.makePowerupTexture('plane_pu_laser', PALETTE.cyan);
    this.makePowerupTexture('plane_pu_shield', PALETTE.green);
  }

  /**
   * Dibuja textura triangular neón para un arquetipo de nave enemiga.
   * @param {string} key Clave de textura.
   * @param {number} color Color principal.
   * @param {number} w Ancho de textura.
   * @param {number} h Alto de textura.
   */
  makeEnemyTexture(key, color, w, h) {
    const g = this.make.graphics({ x: 0, y: 0, add: false });
    g.fillStyle(color, 1);
    g.fillTriangle(w / 2, h, 2, 4, w - 2, 4);
    g.lineStyle(2, 0xffffff, 0.65);
    g.strokeTriangle(w / 2, h, 2, 4, w - 2, 4);
    g.fillStyle(0x0a0a0f, 1);
    g.fillCircle(w / 2, h * 0.42, 4);
    g.generateTexture(key, w, h);
    g.destroy();
  }

  /**
   * Dibuja cápsula circular neón para un potenciador coleccionable.
   * @param {string} key Clave de textura.
   * @param {number} color Color identificativo del power-up.
   */
  makePowerupTexture(key, color) {
    const g = this.make.graphics({ x: 0, y: 0, add: false });
    g.fillStyle(0x111122, 1);
    g.fillCircle(14, 14, 13);
    g.lineStyle(2.5, color, 1);
    g.strokeCircle(14, 14, 12);
    g.fillStyle(color, 1);
    g.fillCircle(14, 14, 5);
    g.generateTexture(key, 28, 28);
    g.destroy();
  }

  /** Configura las 4 flechas del teclado, WASD, Espacio, arrastre táctil y barra virtual. */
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

    this.input.on('pointermove', (pointer) => {
      if (!this.alive || !pointer.isDown) return;
      initAudio();
      this.player.x = Phaser.Math.Clamp(pointer.x, 24, PLANE_WIDTH - 24);
      this.player.y = Phaser.Math.Clamp(pointer.y, 120, PLANE_HEIGHT - 36);
    });

    this.input.on('pointerdown', () => initAudio());

    this.hooks.registerVirtualInput?.((action) => {
      if (!this.alive) return;
      if (action === 'left') this.player.x = Math.max(24, this.player.x - 38);
      else if (action === 'right') this.player.x = Math.min(PLANE_WIDTH - 24, this.player.x + 38);
      else if (action === 'up') this.player.y = Math.max(120, this.player.y - 38);
      else if (action === 'down') this.player.y = Math.min(PLANE_HEIGHT - 36, this.player.y + 38);
      else if (action === 'fire') this.fireWeapon();
    });
  }

  /** Sincroniza puntuación, vidas, oleada y arma equipada con el HUD del modal. */
  syncHud() {
    this.hooks.onScore?.(this.score);
    const wLabel = WEAPONS[this.weaponKey].label;
    this.hooks.onStats?.('VIDAS / OLEADA', `${'♥'.repeat(Math.max(0, this.lives))} • O${this.wave} (${wLabel})`);
  }

  /** Recicla una entidad dentro de su grupo Arcade. */
  recycle(group, obj) {
    if (!obj || !obj.active) return;
    group.killAndHide(obj);
    if (obj.body) {
      obj.body.enable = false;
      obj.body.setVelocity(0, 0);
    }
  }

  /** Emite un proyectil reutilizando objetos del pool `bullets`. */
  spawnBullet(x, y, vx, vy, texture, damage, piercing = false) {
    const bullet = this.bullets.get(x, y, texture);
    if (!bullet) return;
    bullet.enableBody(true, x, y, true, true);
    bullet.setTexture(texture).setDepth(8);
    bullet.body.setSize(bullet.width, bullet.height);
    bullet.setVelocity(vx, vy);
    bullet.damage = damage;
    bullet.piercing = piercing;
    bullet.hitTargets = piercing ? new Set() : null;
  }

  /** Dispara según el arma activa (`single`, `triple` o `laser`). */
  fireWeapon() {
    const spec = WEAPONS[this.weaponKey];
    const x = this.player.x;
    const y = this.player.y - 24;

    if (this.weaponKey === 'triple') {
      this.spawnBullet(x, y, 0, spec.speed, 'plane_bullet', spec.damage);
      this.spawnBullet(x - 10, y + 4, -120, spec.speed, 'plane_bullet', spec.damage);
      this.spawnBullet(x + 10, y + 4, 120, spec.speed, 'plane_bullet', spec.damage);
      sfx.click();
    } else if (this.weaponKey === 'laser') {
      this.spawnBullet(x, y - 6, 0, spec.speed, 'plane_laser', spec.damage, true);
      sfx.laser();
    } else {
      this.spawnBullet(x, y, 0, spec.speed, 'plane_bullet', spec.damage);
      sfx.click();
    }
  }

  /** Genera un enemigo acorde a la oleada actual. */
  spawnEnemy() {
    const cfg = getWaveConfig(this.kills);
    this.wave = cfg.wave;
    const arch = pickEnemyArchetype(cfg.wave, Math.random());
    const texture = `plane_enemy_${arch.kind}`;
    const x = Phaser.Math.Between(34, PLANE_WIDTH - 34);

    const enemy = this.enemies.get(x, -26, texture);
    if (!enemy) return;

    enemy.enableBody(true, x, -26, true, true);
    enemy.setTexture(texture).setDepth(9).clearTint();
    enemy.body.setSize(enemy.width * 0.85, enemy.height * 0.85);
    enemy.hp = arch.hp;
    enemy.points = arch.points;
    enemy.kind = arch.kind;
    enemy.baseX = x;
    enemy.age = 0;

    const vy = cfg.enemySpeedBase * arch.speedMult;
    enemy.setVelocity(0, vy);
  }

  /** Suelta aleatoriamente un potenciador tras destruir una nave enemiga. */
  maybeSpawnPowerup(x, y) {
    if (Math.random() > 0.22) return;
    const roll = Math.random();
    const kind = roll < 0.38 ? 'triple' : roll < 0.72 ? 'laser' : 'shield';
    const pu = this.powerups.get(x, y, `plane_pu_${kind}`);
    if (!pu) return;

    pu.enableBody(true, x, y, true, true);
    pu.setTexture(`plane_pu_${kind}`).setDepth(9);
    pu.kind = kind;
    pu.setVelocity(0, 125);
  }

  /** Aplica daño por impacto de bala o láser sobre un enemigo. */
  onBulletHitEnemy(bullet, enemy) {
    if (!bullet.active || !enemy.active) return;

    if (bullet.piercing) {
      if (bullet.hitTargets?.has(enemy)) return;
      bullet.hitTargets?.add(enemy);
    } else {
      this.recycle(this.bullets, bullet);
    }

    enemy.hp -= bullet.damage || 1;
    enemy.setTintFill(0xffffff);
    this.time.delayedCall(60, () => {
      if (enemy.active) enemy.clearTint();
    });

    if (enemy.hp <= 0) {
      const ex = enemy.x;
      const ey = enemy.y;
      const pts = enemy.points || 15;
      this.recycle(this.enemies, enemy);

      this.kills += 1;
      this.score += pts;
      sfx.explosion();
      burstParticles(this, ex, ey, PALETTE.magenta, 16);
      showFloatingText(this, ex, ey, `+${pts}`, '#00f0ff');
      this.maybeSpawnPowerup(ex, ey);

      const newWave = getWaveConfig(this.kills).wave;
      if (newWave > this.wave) {
        this.wave = newWave;
        showFloatingText(this, PLANE_WIDTH / 2, 160, `OLEADA ${this.wave}`, '#ffdd00');
      }
      this.syncHud();
    }
  }

  /** Procesa colisión entre nave del jugador y enemigo (escudo o pérdida de vida). */
  onPlayerHitEnemy(_player, enemy) {
    if (!enemy.active || !this.alive) return;
    const ex = enemy.x;
    const ey = enemy.y;
    this.recycle(this.enemies, enemy);
    burstParticles(this, ex, ey, PALETTE.red, 16);

    if (this.time.now < this.invulnUntil) return;

    if (this.shieldActive) {
      this.shieldActive = false;
      this.shieldRing.setVisible(false);
      this.invulnUntil = this.time.now + 700;
      sfx.powerup();
      shakeCamera(this, 160, 0.008);
      showFloatingText(this, this.player.x, this.player.y - 24, '¡ESCUDO ROTO!', '#00ff88');
      return;
    }

    this.lives -= 1;
    this.invulnUntil = this.time.now + 1000;
    sfx.hit();
    shakeCamera(this, 240, 0.015);
    this.syncHud();

    if (this.lives <= 0) {
      this.handleDeath();
    } else {
      this.tweens.add({
        targets: this.player,
        alpha: 0.35,
        duration: 110,
        yoyo: true,
        repeat: 4
      });
    }
  }

  /** Activa el potenciador recolectado por el jugador. */
  onCollectPowerup(_player, pu) {
    if (!pu.active) return;
    const kind = pu.kind;
    this.recycle(this.powerups, pu);

    sfx.powerup();
    burstParticles(this, this.player.x, this.player.y, PALETTE.yellow, 14, { circle: true });

    if (kind === 'shield') {
      this.shieldActive = true;
      this.shieldRing.setVisible(true);
      showFloatingText(this, this.player.x, this.player.y - 28, 'ESCUDO ACTIVO', '#00ff88');
    } else {
      this.weaponKey = kind;
      this.weaponTimer = 9000;
      showFloatingText(
        this,
        this.player.x,
        this.player.y - 28,
        `ARMA: ${WEAPONS[kind].label}`,
        '#ffdd00'
      );
    }
    this.syncHud();
  }

  /** Actualiza movimiento con las 4 flechas, disparo automático, oleadas y reciclaje. */
  update(_time, delta) {
    this.bgNear.tilePositionY -= delta * 0.14;
    if (!this.alive) return;

    const speed = 320;
    let vx = 0;
    let vy = 0;

    if (this.cursors.left.isDown || this.wasd.A.isDown) vx -= speed;
    if (this.cursors.right.isDown || this.wasd.D.isDown) vx += speed;
    if (this.cursors.up.isDown || this.wasd.W.isDown) vy -= speed;
    if (this.cursors.down.isDown || this.wasd.S.isDown) vy += speed;
    this.player.setVelocity(vx, vy);

    if (this.shieldActive) {
      this.shieldRing.setPosition(this.player.x, this.player.y);
    }

    if (this.weaponTimer > 0) {
      this.weaponTimer -= delta;
      if (this.weaponTimer <= 0) {
        this.weaponKey = 'single';
        this.syncHud();
      }
    }

    const spec = WEAPONS[this.weaponKey];
    const cooldown = this.cursors.space.isDown || this.wasd.SPACE.isDown ? spec.fireCooldownMs * 0.85 : spec.fireCooldownMs;
    this.fireAcc += delta;
    if (this.fireAcc >= cooldown) {
      this.fireAcc = 0;
      this.fireWeapon();
    }

    const waveCfg = getWaveConfig(this.kills);
    this.spawnAcc += delta;
    if (this.spawnAcc >= waveCfg.spawnIntervalMs) {
      this.spawnAcc = 0;
      this.spawnEnemy();
    }

    for (const b of this.bullets.getChildren()) {
      if (b.active && b.y < -40) this.recycle(this.bullets, b);
    }
    for (const p of this.powerups.getChildren()) {
      if (p.active && p.y > PLANE_HEIGHT + 30) this.recycle(this.powerups, p);
    }
    for (const e of this.enemies.getChildren()) {
      if (!e.active) continue;
      e.age += delta;
      if (e.kind === 'zigzag') {
        e.setVelocityX(Math.sin(e.age * 0.006) * 145);
      }
      if (e.y > PLANE_HEIGHT + 40) {
        this.recycle(this.enemies, e);
      }
    }
  }

  /** Finaliza la partida tras perder todas las vidas con explosión y Game Over. */
  handleDeath() {
    this.alive = false;
    this.player.setVisible(false);
    this.player.body.enable = false;
    this.shieldRing.setVisible(false);

    sfx.explosion();
    shakeCamera(this, 320, 0.018);
    burstParticles(this, this.player.x, this.player.y, PALETTE.yellow, 32, {
      circle: true,
      speed: { min: 70, max: 280 }
    });

    completeGameOver(this, 'plane', this.score, this.hooks, { baseDelayMs: 700 });
  }
}

/**
 * Monta el juego Avión en el contenedor dado.
 * @param {HTMLElement} parent
 * @param {object} hooks
 * @returns {Phaser.Game}
 */
export function createGame(parent, hooks) {
  return createPhaserGame({
    parent,
    width: PLANE_WIDTH,
    height: PLANE_HEIGHT,
    physics: true,
    scene: new PlaneScene(hooks)
  });
}
