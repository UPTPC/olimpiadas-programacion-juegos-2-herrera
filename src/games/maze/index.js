/**
 * @file Escena Phaser 3 para Laberinto (juego propio sin copyright de terceros).
 * Personaje circular propio con ojos animados, movimiento por grid con cola,
 * 4 perseguidores con estados chase/frightened, partículas y screen shake.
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
import { bindSwipe } from '../../shared/ui.js';
import {
  MAZE_COLS,
  MAZE_DIRS,
  MAZE_ROWS,
  canWalk,
  choosePursuerDir,
  createMazeGrid,
  wrapCoord
} from './logic.js';

const CELL = 28;
const SCENE_W = MAZE_COLS * CELL;
const SCENE_H = MAZE_ROWS * CELL;
const PLAYER_STEP_MS = 145;
const PURSUER_COLORS = [PALETTE.magenta, 0xff9f1c, PALETTE.green, 0xa855f7];

/** Escena principal del juego Laberinto. */
export class MazeScene extends Phaser.Scene {
  /**
   * @param {object} [hooks={}] Callbacks del HUD y Game Over.
   */
  constructor(hooks = {}) {
    super('MazeScene');
    this.hooks = hooks;
  }

  /** Inicializa muros, orbes, personaje propio, perseguidores y controles. */
  create() {
    this.score = 0;
    this.lives = 3;
    this.level = 1;
    this.alive = true;
    this.frightenedMs = 0;
    this.eatCombo = 0;
    this.unbindSwipe = null;

    this.orbSprites = new Map();
    this.powerSprites = new Map();

    this.grid = createMazeGrid();
    this.drawWalls();
    this.spawnCollectibles();
    this.createPlayer();
    this.createPursuers();

    this.setupInputs();
    this.syncHud();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.cleanup());
  }

  cellCenter(v) {
    return v * CELL + CELL / 2;
  }

  drawWalls() {
    const g = this.add.graphics().setDepth(1);
    g.fillStyle(0x0a0a12, 1);
    g.fillRect(0, 0, SCENE_W, SCENE_H);

    for (let y = 0; y < MAZE_ROWS; y++) {
      for (let x = 0; x < MAZE_COLS; x++) {
        if (this.grid.walls[y][x] === 1) {
          const px = x * CELL + 2;
          const py = y * CELL + 2;
          g.fillStyle(0x131a36, 1);
          g.fillRoundedRect(px, py, CELL - 4, CELL - 4, 5);
          g.lineStyle(1.5, PALETTE.cyan, 0.45);
          g.strokeRoundedRect(px, py, CELL - 4, CELL - 4, 5);
        }
      }
    }
  }

  spawnCollectibles() {
    for (const spr of this.orbSprites.values()) spr.destroy();
    for (const spr of this.powerSprites.values()) spr.destroy();
    this.orbSprites.clear();
    this.powerSprites.clear();

    for (const key of this.grid.orbs) {
      const [x, y] = key.split(',').map(Number);
      const orb = this.add
        .circle(this.cellCenter(x), this.cellCenter(y), 3.2, PALETTE.text)
        .setDepth(3);
      this.orbSprites.set(key, orb);
    }

    for (const key of this.grid.powers) {
      const [x, y] = key.split(',').map(Number);
      const node = this.add
        .circle(this.cellCenter(x), this.cellCenter(y), 7.5, PALETTE.yellow)
        .setStrokeStyle(2, 0xffffff, 0.8)
        .setDepth(4);
      this.tweens.add({
        targets: node,
        scale: 1.25,
        duration: 420,
        yoyo: true,
        repeat: -1
      });
      this.powerSprites.set(key, node);
    }
  }

  createPlayer() {
    const { x, y } = this.grid.playerSpawn;
    this.playerState = {
      x,
      y,
      prevX: x,
      prevY: y,
      dir: 'left',
      queuedDir: 'left',
      stepAcc: 0
    };

    const body = this.add.circle(0, 0, 11, PALETTE.cyan).setStrokeStyle(2, 0xffffff, 0.85);
    const leftEye = this.add.circle(-4, -2, 3.2, 0xffffff);
    const rightEye = this.add.circle(4, -2, 3.2, 0xffffff);
    this.pupilL = this.add.circle(-5, -2, 1.6, 0x0a0a0f);
    this.pupilR = this.add.circle(3, -2, 1.6, 0x0a0a0f);

    this.playerContainer = this.add
      .container(this.cellCenter(x), this.cellCenter(y), [
        body,
        leftEye,
        rightEye,
        this.pupilL,
        this.pupilR
      ])
      .setDepth(12);
    this.updatePlayerEyes('left');
  }

  updatePlayerEyes(dirName) {
    const d = MAZE_DIRS[dirName] || MAZE_DIRS.left;
    this.pupilL.setPosition(-4 + d.x * 1.6, -2 + d.y * 1.6);
    this.pupilR.setPosition(4 + d.x * 1.6, -2 + d.y * 1.6);
  }

  createPursuers() {
    this.pursuers = [];
    const spawns = [
      this.grid.enemySpawns[0] || { x: 8, y: 9 },
      this.grid.enemySpawns[1] || { x: 9, y: 9 },
      this.grid.enemySpawns[2] || { x: 10, y: 9 },
      { x: 9, y: 7 }
    ];

    spawns.forEach((sp, i) => {
      const color = PURSUER_COLORS[i % PURSUER_COLORS.length];
      const diamond = this.add
        .rectangle(0, 0, 18, 18, color)
        .setAngle(45)
        .setStrokeStyle(2, 0xffffff, 0.7);
      const eyeL = this.add.circle(-3.5, -1, 2.3, 0x0a0a0f);
      const eyeR = this.add.circle(3.5, -1, 2.3, 0x0a0a0f);
      const container = this.add
        .container(this.cellCenter(sp.x), this.cellCenter(sp.y), [diamond, eyeL, eyeR])
        .setDepth(11);

      this.pursuers.push({
        x: sp.x,
        y: sp.y,
        prevX: sp.x,
        prevY: sp.y,
        spawn: { ...sp },
        dir: i % 2 === 0 ? 'up' : 'left',
        stepAcc: 0,
        baseColor: color,
        shape: diamond,
        container,
        respawnMs: 0
      });
    });
  }

  /** Configura las 4 flechas del teclado, WASD, gestos swipe y D-pad táctil. */
  setupInputs() {
    this.input.keyboard.addCapture([
      Phaser.Input.Keyboard.KeyCodes.UP,
      Phaser.Input.Keyboard.KeyCodes.DOWN,
      Phaser.Input.Keyboard.KeyCodes.LEFT,
      Phaser.Input.Keyboard.KeyCodes.RIGHT
    ]);
    this.input.keyboard.on('keydown', (ev) => {
      if (!this.alive) return;
      initAudio();
      const k = ev.key.toLowerCase();
      if (k === 'arrowup' || k === 'w') this.playerState.queuedDir = 'up';
      else if (k === 'arrowdown' || k === 's') this.playerState.queuedDir = 'down';
      else if (k === 'arrowleft' || k === 'a') this.playerState.queuedDir = 'left';
      else if (k === 'arrowright' || k === 'd') this.playerState.queuedDir = 'right';
    });

    this.hooks.registerVirtualInput?.((dir) => {
      if (this.alive && MAZE_DIRS[dir]) {
        this.playerState.queuedDir = dir;
      }
    });

    this.unbindSwipe = bindSwipe(this.game.canvas, (dir) => {
      initAudio();
      if (this.alive) this.playerState.queuedDir = dir;
    });
  }

  syncHud() {
    this.hooks.onScore?.(this.score);
    const mode = this.frightenedMs > 0 ? 'PODER' : `N${this.level}`;
    this.hooks.onStats?.('VIDAS / NIVEL', `${'♥'.repeat(Math.max(0, this.lives))} • ${mode}`);
  }

  resetPositions() {
    const ps = this.playerState;
    ps.x = this.grid.playerSpawn.x;
    ps.y = this.grid.playerSpawn.y;
    ps.prevX = ps.x;
    ps.prevY = ps.y;
    ps.dir = 'left';
    ps.queuedDir = 'left';
    ps.stepAcc = 0;
    this.playerContainer.setPosition(this.cellCenter(ps.x), this.cellCenter(ps.y));
    this.updatePlayerEyes('left');

    for (const p of this.pursuers) {
      p.x = p.spawn.x;
      p.y = p.spawn.y;
      p.prevX = p.spawn.x;
      p.prevY = p.spawn.y;
      p.stepAcc = 0;
      p.respawnMs = 0;
      p.container.setVisible(true).setPosition(this.cellCenter(p.x), this.cellCenter(p.y));
      p.shape.setFillStyle(p.baseColor);
    }
  }

  stepPlayer() {
    const ps = this.playerState;
    ps.prevX = ps.x;
    ps.prevY = ps.y;

    const qd = MAZE_DIRS[ps.queuedDir];
    if (qd && canWalk(this.grid.walls, ps.x + qd.x, ps.y + qd.y)) {
      ps.dir = ps.queuedDir;
    }

    const d = MAZE_DIRS[ps.dir];
    if (d && canWalk(this.grid.walls, ps.x + d.x, ps.y + d.y)) {
      const next = wrapCoord(ps.x + d.x, ps.y + d.y, MAZE_COLS);
      ps.x = next.x;
      ps.y = next.y;
      this.updatePlayerEyes(ps.dir);
    }

    this.collectAtPlayerTile();
  }

  collectAtPlayerTile() {
    const key = `${this.playerState.x},${this.playerState.y}`;
    const px = this.cellCenter(this.playerState.x);
    const py = this.cellCenter(this.playerState.y);

    if (this.grid.orbs.has(key)) {
      this.grid.orbs.delete(key);
      this.orbSprites.get(key)?.destroy();
      this.orbSprites.delete(key);
      this.score += 10;
      sfx.coin();
      this.hooks.onScore?.(this.score);
    }

    if (this.grid.powers.has(key)) {
      this.grid.powers.delete(key);
      const powerNode = this.powerSprites.get(key);
      if (powerNode) {
        this.tweens.killTweensOf(powerNode);
        powerNode.destroy();
      }
      this.powerSprites.delete(key);
      this.score += 50;
      this.frightenedMs = 7000;
      this.eatCombo = 0;
      sfx.powerup();
      burstParticles(this, px, py, PALETTE.yellow, 18, { circle: true });
      showFloatingText(this, px, py, '¡MODO CAZA!', '#ffdd00');
      this.syncHud();
    }

    if (this.grid.orbs.size === 0 && this.grid.powers.size === 0) {
      this.advanceLevel();
    }
  }

  advanceLevel() {
    this.level += 1;
    this.score += 300;
    this.frightenedMs = 0;
    sfx.powerup();
    burstParticles(this, SCENE_W / 2, SCENE_H / 2, PALETTE.cyan, 30, { circle: true });
    showFloatingText(this, SCENE_W / 2, SCENE_H / 2, `¡NIVEL ${this.level}! +300`, '#00f0ff');

    const fresh = createMazeGrid();
    this.grid.orbs = fresh.orbs;
    this.grid.powers = fresh.powers;
    this.spawnCollectibles();
    this.resetPositions();
    this.syncHud();
  }

  stepPursuers(delta) {
    const frightened = this.frightenedMs > 0;
    const baseInterval = Math.max(118, 195 - (this.level - 1) * 12);
    const stepMs = frightened ? baseInterval * 1.38 : baseInterval;

    for (const p of this.pursuers) {
      if (p.respawnMs > 0) {
        p.respawnMs -= delta;
        if (p.respawnMs <= 0) {
          p.x = p.spawn.x;
          p.y = p.spawn.y;
          p.prevX = p.x;
          p.prevY = p.y;
          p.container.setVisible(true);
        }
        continue;
      }

      if (frightened) {
        const blink = this.frightenedMs < 2000 && Math.floor(this.frightenedMs / 160) % 2 === 0;
        p.shape.setFillStyle(blink ? 0xffffff : 0x2563eb);
      } else {
        p.shape.setFillStyle(p.baseColor);
      }

      p.stepAcc += delta;
      while (p.stepAcc >= stepMs) {
        p.stepAcc -= stepMs;
        p.prevX = p.x;
        p.prevY = p.y;
        p.dir = choosePursuerDir(this.grid.walls, p, this.playerState, frightened);
        const d = MAZE_DIRS[p.dir];
        if (d && canWalk(this.grid.walls, p.x + d.x, p.y + d.y)) {
          const next = wrapCoord(p.x + d.x, p.y + d.y, MAZE_COLS);
          p.x = next.x;
          p.y = next.y;
        }
      }

      const t = Phaser.Math.Clamp(p.stepAcc / stepMs, 0, 1);
      const wrapJump = Math.abs(p.x - p.prevX) > 1;
      const vx = wrapJump ? p.x : Phaser.Math.Linear(p.prevX, p.x, t);
      const vy = Phaser.Math.Linear(p.prevY, p.y, t);
      p.container.setPosition(this.cellCenter(vx), this.cellCenter(vy));
    }
  }

  checkCollisions() {
    const px = this.playerContainer.x;
    const py = this.playerContainer.y;

    for (const p of this.pursuers) {
      if (p.respawnMs > 0) continue;
      const dist = Phaser.Math.Distance.Between(px, py, p.container.x, p.container.y);
      if (dist > CELL * 0.56) continue;

      if (this.frightenedMs > 0) {
        this.eatCombo += 1;
        const pts = 200 * Math.pow(2, this.eatCombo - 1);
        this.score += pts;
        p.respawnMs = 2600;
        p.container.setVisible(false);
        sfx.explosion();
        burstParticles(this, p.container.x, p.container.y, PALETTE.cyan, 18);
        showFloatingText(this, p.container.x, p.container.y, `+${pts}`, '#00f0ff');
        this.hooks.onScore?.(this.score);
      } else {
        this.onPlayerCaught();
        return;
      }
    }
  }

  onPlayerCaught() {
    this.lives -= 1;
    sfx.hit();
    shakeCamera(this, 240, 0.015);
    burstParticles(this, this.playerContainer.x, this.playerContainer.y, PALETTE.red, 24, {
      circle: true
    });

    if (this.lives <= 0) {
      this.handleDeath();
      return;
    }

    this.frightenedMs = 0;
    this.resetPositions();
    this.syncHud();
  }

  handleDeath() {
    this.alive = false;
    this.playerContainer.setVisible(false);
    completeGameOver(this, 'maze', this.score, this.hooks);
  }

  update(_time, delta) {
    if (!this.alive) return;

    if (this.frightenedMs > 0) {
      this.frightenedMs = Math.max(0, this.frightenedMs - delta);
      if (this.frightenedMs === 0) this.syncHud();
    }

    const ps = this.playerState;
    ps.stepAcc += Math.min(delta, 80);
    while (ps.stepAcc >= PLAYER_STEP_MS) {
      ps.stepAcc -= PLAYER_STEP_MS;
      this.stepPlayer();
    }

    const pt = Phaser.Math.Clamp(ps.stepAcc / PLAYER_STEP_MS, 0, 1);
    const wrapJump = Math.abs(ps.x - ps.prevX) > 1;
    const drawX = wrapJump ? ps.x : Phaser.Math.Linear(ps.prevX, ps.x, pt);
    const drawY = Phaser.Math.Linear(ps.prevY, ps.y, pt);
    this.playerContainer.setPosition(this.cellCenter(drawX), this.cellCenter(drawY));

    this.stepPursuers(delta);
    this.checkCollisions();
  }

  cleanup() {
    this.unbindSwipe?.();
    this.unbindSwipe = null;
  }
}

/**
 * Monta el juego Laberinto en el contenedor dado.
 * @param {HTMLElement} parent
 * @param {object} hooks
 * @returns {Phaser.Game}
 */
export function createGame(parent, hooks) {
  return createPhaserGame({
    parent,
    width: SCENE_W,
    height: SCENE_H,
    scene: new MazeScene(hooks)
  });
}
