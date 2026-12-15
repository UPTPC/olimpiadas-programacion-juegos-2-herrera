/**
 * @file Escena Phaser 3 para Cruce Neón.
 * Aventura de cruce infinito en cuadrícula con las 4 flechas del teclado:
 * autopistas cibernéticas, ríos de plasma con plataformas móviles,
 * fragmentos de datos, escudo protector, estelas y sectores crecientes.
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
  CROSS_CELL,
  CROSS_COLS,
  CROSS_HEIGHT,
  CROSS_VISIBLE_ROWS,
  CROSS_WIDTH,
  CROSS_WRAP_PAD,
  CROSS_WRAP_SPAN,
  checkRiverSupport,
  checkRoadCollision,
  createCrossState,
  generateRowSpec,
  stepCrossPlayer
} from './logic.js';

/** Escena principal del juego Cruce Neón. */
export class CrossScene extends Phaser.Scene {
  /**
   * @param {object} [hooks={}] Callbacks del HUD del modal.
   */
  constructor(hooks = {}) {
    super('CrossScene');
    this.hooks = hooks;
  }

  /** Inicializa estado de partida, carriles visibles, dron jugador y entradas. */
  create() {
    this.state = createCrossState();
    this.alive = true;
    this.invulnUntil = 0;
    this.hopping = false;
    this.cameraRow = 0;
    this.playerX = this.colCenter(this.state.col);
    this.rows = new Map();
    this.unbindSwipe = null;

    this.ensureRowsInRange(0, CROSS_VISIBLE_ROWS + 4);
    this.createPlayer();
    this.setupInputs();
    this.syncRowPositions();
    this.syncPlayerVisual();
    this.syncHud();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.cleanup());
  }

  /**
   * Calcula el centro horizontal en píxeles de una columna de la cuadrícula.
   * @param {number} col Índice de columna.
   * @returns {number}
   */
  colCenter(col) {
    return col * CROSS_CELL + CROSS_CELL / 2;
  }

  /**
   * Convierte un índice de fila del mundo en coordenada Y de pantalla.
   * @param {number} rowIndex Índice vertical de la fila.
   * @returns {number}
   */
  rowToY(rowIndex) {
    return CROSS_HEIGHT - (rowIndex - this.cameraRow + 1.5) * CROSS_CELL;
  }

  /** Construye el dron cibernético propio del jugador con visor direccional. */
  createPlayer() {
    const aura = this.add.circle(0, 0, 15, PALETTE.cyan, 0.22);
    const body = this.add
      .rectangle(0, 0, 24, 24, PALETTE.cyan, 1)
      .setAngle(45)
      .setStrokeStyle(2, 0xffffff, 0.9);
    const eyeL = this.add.circle(-4, -3, 2.3, 0x0a0a0f);
    const eyeR = this.add.circle(4, -3, 2.3, 0x0a0a0f);
    this.shieldRing = this.add
      .circle(0, 0, 19, PALETTE.green, 0.16)
      .setStrokeStyle(2, PALETTE.green, 0.95)
      .setVisible(false);

    this.playerVisor = { eyeL, eyeR };
    this.player = this.add
      .container(this.playerX, this.rowToY(this.state.row), [
        aura,
        body,
        eyeL,
        eyeR,
        this.shieldRing
      ])
      .setDepth(25);
  }

  /**
   * Orienta los ojos del dron jugador hacia la dirección del último salto.
   * @param {'up' | 'down' | 'left' | 'right'} dir Dirección elegida.
   */
  orientPlayerVisor(dir) {
    const offsets = {
      up: { x: 0, y: -4 },
      down: { x: 0, y: 3 },
      left: { x: -4, y: -1 },
      right: { x: 4, y: -1 }
    };
    const off = offsets[dir] || offsets.up;
    this.playerVisor.eyeL.setPosition(off.x - 3.5, off.y);
    this.playerVisor.eyeR.setPosition(off.x + 3.5, off.y);
  }

  /**
   * Crea las filas procedimentalmente dentro del rango visible y destruye las lejanas.
   * @param {number} minRow Fila inferior visible.
   * @param {number} maxRow Fila superior visible.
   */
  ensureRowsInRange(minRow, maxRow) {
    for (let r = minRow; r <= maxRow; r++) {
      if (r < 0 || this.rows.has(r)) continue;
      this.rows.set(r, this.buildRow(r));
    }

    for (const [r, rowObj] of this.rows.entries()) {
      if (r < minRow - 3) {
        rowObj.container.destroy();
        this.rows.delete(r);
      }
    }
  }

  /**
   * Construye el contenedor gráfico de una fila (`safe`, `road` o `river`).
   * @param {number} rowIndex Índice vertical de la fila.
   * @returns {object} Objeto completo de fila con entidades y bonus.
   */
  buildRow(rowIndex) {
    const spec = generateRowSpec(rowIndex);
    const container = this.add.container(0, this.rowToY(rowIndex)).setDepth(2);

    const bgColor =
      spec.kind === 'safe' ? 0x101829 : spec.kind === 'road' ? 0x0b0b13 : 0x1a092b;
    const bg = this.add.rectangle(CROSS_WIDTH / 2, 0, CROSS_WIDTH, CROSS_CELL, bgColor, 1);
    container.add(bg);

    if (spec.kind === 'safe') {
      const borderTop = this.add.rectangle(
        CROSS_WIDTH / 2,
        -CROSS_CELL / 2 + 1,
        CROSS_WIDTH,
        2,
        PALETTE.green,
        0.35
      );
      container.add(borderTop);
      for (let x = 20; x < CROSS_WIDTH; x += 80) {
        container.add(this.add.rectangle(x, 0, 12, 4, PALETTE.cyan, 0.16));
      }
    } else if (spec.kind === 'road') {
      for (let x = 16; x < CROSS_WIDTH; x += 48) {
        container.add(this.add.rectangle(x, -CROSS_CELL / 2 + 1, 20, 2, 0xe0e0e8, 0.2));
      }
    } else if (spec.kind === 'river') {
      for (let x = 22; x < CROSS_WIDTH; x += 64) {
        container.add(this.add.rectangle(x, 0, 28, 3, PALETTE.magenta, 0.35));
      }
    }

    const entities = spec.entities.map((ent) => {
      let sprite;
      if (spec.kind === 'river') {
        sprite = this.add
          .rectangle(ent.x, 0, ent.width, CROSS_CELL - 10, 0x0e2a47, 0.95)
          .setStrokeStyle(2, PALETTE.cyan, 0.9);
      } else {
        sprite = this.add
          .rectangle(ent.x, 0, ent.width, CROSS_CELL - 12, ent.color, 0.92)
          .setStrokeStyle(2, 0xffffff, 0.72);
      }
      container.add(sprite);
      return { ...ent, sprite };
    });

    let bonusObj = null;
    if (spec.bonus) {
      const bx = this.colCenter(spec.bonus.col);
      const isShield = spec.bonus.kind === 'shield';
      const node = isShield
        ? this.add
            .circle(bx, 0, 9, PALETTE.green, 0.9)
            .setStrokeStyle(2, 0xffffff, 0.85)
        : this.add
            .rectangle(bx, 0, 13, 13, PALETTE.yellow, 0.95)
            .setAngle(45)
            .setStrokeStyle(2, 0xffffff, 0.85);
      container.add(node);
      bonusObj = {
        x: bx,
        kind: spec.bonus.kind,
        collected: false,
        node
      };
    }

    return {
      ...spec,
      container,
      entities,
      bonusObj
    };
  }

  /** Configura entradas de teclado (4 flechas/WASD), swipe táctil y D-pad virtual. */
  setupInputs() {
    this.input.keyboard.addCapture([
      Phaser.Input.Keyboard.KeyCodes.UP,
      Phaser.Input.Keyboard.KeyCodes.DOWN,
      Phaser.Input.Keyboard.KeyCodes.LEFT,
      Phaser.Input.Keyboard.KeyCodes.RIGHT
    ]);

    this.input.keyboard.on('keydown', (ev) => {
      if (!this.alive || ev.repeat) return;
      initAudio();
      const k = ev.key.toLowerCase();
      if (k === 'arrowup' || k === 'w') this.handleHop('up');
      else if (k === 'arrowdown' || k === 's') this.handleHop('down');
      else if (k === 'arrowleft' || k === 'a') this.handleHop('left');
      else if (k === 'arrowright' || k === 'd') this.handleHop('right');
    });

    this.hooks.registerVirtualInput?.((dir) => {
      if (this.alive) this.handleHop(dir);
    });

    this.unbindSwipe = bindSwipe(this.game.canvas, (dir) => {
      initAudio();
      if (this.alive) this.handleHop(dir);
    });
  }

  /**
   * Ejecuta un salto del jugador en una de las 4 direcciones con animación y puntuación.
   * @param {'up' | 'down' | 'left' | 'right'} dir Dirección del salto.
   */
  handleHop(dir) {
    if (!this.alive || this.hopping) return;

    const currentRow = this.rows.get(this.state.row);
    const onRiver = currentRow?.kind === 'river';

    // En río el movimiento horizontal desplaza sobre la posición real flotante
    if (onRiver && (dir === 'left' || dir === 'right')) {
      const nextX = this.playerX + (dir === 'left' ? -CROSS_CELL : CROSS_CELL);
      if (nextX < CROSS_CELL * 0.4 || nextX > CROSS_WIDTH - CROSS_CELL * 0.4) return;
      this.playerX = nextX;
      this.state.col = Phaser.Math.Clamp(
        Math.round((this.playerX - CROSS_CELL / 2) / CROSS_CELL),
        0,
        CROSS_COLS - 1
      );
      this.playHopTween(dir);
      return;
    }

    // Al salir de un río hacia arriba/abajo, alinea columna con la posición X actual
    if (onRiver && (dir === 'up' || dir === 'down')) {
      this.state.col = Phaser.Math.Clamp(
        Math.round((this.playerX - CROSS_CELL / 2) / CROSS_CELL),
        0,
        CROSS_COLS - 1
      );
    }

    const res = stepCrossPlayer(this.state, dir);
    if (!res.moved) return;

    this.playerX = this.colCenter(this.state.col);
    this.ensureRowsInRange(
      Math.max(0, this.state.maxRow - 7),
      this.state.maxRow + CROSS_VISIBLE_ROWS + 3
    );

    if (res.advanced) {
      this.hooks.onScore?.(this.state.score);
      if (res.newSector) {
        sfx.powerup();
        showFloatingText(
          this,
          CROSS_WIDTH / 2,
          CROSS_HEIGHT * 0.35,
          `¡SECTOR ${this.state.sector}!`,
          '#ffdd00'
        );
      }
      this.syncHud();
    }

    this.playHopTween(dir);
  }

  /**
   * Anima el salto visual del dron con efecto squash-and-stretch y sonido.
   * @param {'up' | 'down' | 'left' | 'right'} dir Dirección del desplazamiento.
   */
  playHopTween(dir) {
    this.hopping = true;
    this.orientPlayerVisor(dir);
    sfx.hop();

    this.tweens.killTweensOf(this.player);
    this.player.setScale(1.18, 0.85);
    this.tweens.add({
      targets: this.player,
      scaleX: 1,
      scaleY: 1,
      duration: 95,
      ease: 'Back.Out',
      onComplete: () => {
        this.hopping = false;
        this.collectRowBonus();
      }
    });
  }

  /** Verifica y recoge fragmentos dorados o escudos al posarse sobre una fila. */
  collectRowBonus() {
    const row = this.rows.get(this.state.row);
    if (!row?.bonusObj || row.bonusObj.collected) return;

    if (Math.abs(this.playerX - row.bonusObj.x) <= CROSS_CELL * 0.72) {
      row.bonusObj.collected = true;
      row.bonusObj.node.destroy();

      if (row.bonusObj.kind === 'shield') {
        this.state.shield = true;
        this.shieldRing.setVisible(true);
        sfx.powerup();
        burstParticles(this, this.player.x, this.player.y, PALETTE.green, 16, { circle: true });
        showFloatingText(this, this.player.x, this.player.y - 16, 'ESCUDO', '#00ff88');
      } else {
        this.state.score += 35;
        sfx.coin();
        burstParticles(this, this.player.x, this.player.y, PALETTE.yellow, 14, { circle: true });
        showFloatingText(this, this.player.x, this.player.y - 16, '+35', '#ffdd00');
        this.hooks.onScore?.(this.state.score);
      }
      this.syncHud();
    }
  }

  /** Sincroniza vidas, escudo y sector actual con el HUD del modal. */
  syncHud() {
    this.hooks.onScore?.(this.state.score);
    const shieldTxt = this.state.shield ? ' +🛡️' : '';
    this.hooks.onStats?.(
      'VIDAS / SECTOR',
      `${'♥'.repeat(Math.max(0, this.state.lives))}${shieldTxt} • S${this.state.sector}`
    );
  }

  /** Actualiza la posición vertical de todos los contenedores de fila según la cámara. */
  syncRowPositions() {
    for (const [r, rowObj] of this.rows.entries()) {
      rowObj.container.setY(this.rowToY(r));
    }
  }

  /** Sincroniza la posición en pantalla del contenedor del jugador. */
  syncPlayerVisual() {
    this.player.setPosition(this.playerX, this.rowToY(this.state.row));
  }

  /**
   * Gestiona el daño recibido por tráfico o caída al plasma, consumiendo escudo o vida.
   * @param {string} reason Texto flotante del impacto.
   */
  handleHazardHit(reason) {
    if (!this.alive || this.time.now < this.invulnUntil) return;

    if (this.state.shield) {
      this.state.shield = false;
      this.shieldRing.setVisible(false);
      this.invulnUntil = this.time.now + 1000;
      sfx.powerup();
      shakeCamera(this, 160, 0.009);
      burstParticles(this, this.player.x, this.player.y, PALETTE.green, 16, { circle: true });
      showFloatingText(this, this.player.x, this.player.y - 18, '¡ESCUDO ROTO!', '#00ff88');
      this.syncHud();
      return;
    }

    this.state.lives -= 1;
    this.invulnUntil = this.time.now + 1200;
    sfx.hit();
    shakeCamera(this, 240, 0.015);
    burstParticles(this, this.player.x, this.player.y, PALETTE.red, 22, { circle: true });
    showFloatingText(this, this.player.x, this.player.y - 18, reason, '#ff3b5c');
    this.syncHud();

    if (this.state.lives <= 0) {
      this.alive = false;
      this.player.setVisible(false);
      completeGameOver(this, 'cross', this.state.score, this.hooks);
      return;
    }

    // Reubica en la fila segura más cercana por debajo del punto de impacto
    let safeRow = this.state.minAllowedRow;
    for (let r = this.state.row; r >= this.state.minAllowedRow; r--) {
      if (this.rows.get(r)?.kind === 'safe') {
        safeRow = r;
        break;
      }
    }
    this.state.row = safeRow;
    this.state.col = Math.floor(CROSS_COLS / 2);
    this.playerX = this.colCenter(this.state.col);
    this.syncPlayerVisual();

    this.tweens.add({
      targets: this.player,
      alpha: 0.35,
      duration: 110,
      yoyo: true,
      repeat: 5
    });
  }

  /**
   * Actualiza desplazamiento de tráfico, plataformas, deriva sobre río y colisiones.
   * @param {number} _time Tiempo total de escena.
   * @param {number} delta Delta en ms.
   */
  update(_time, delta) {
    if (!this.alive) return;

    const dtSec = Math.min(delta, 80) / 1000;
    const targetCamRow = Math.max(0, this.state.maxRow - 3);
    this.cameraRow = Phaser.Math.Linear(this.cameraRow, targetCamRow, Math.min(1, dtSec * 8));

    // Actualiza entidades móviles de cada fila activa
    for (const rowObj of this.rows.values()) {
      if (rowObj.speed <= 0) continue;
      for (const ent of rowObj.entities) {
        ent.x += rowObj.dir * rowObj.speed * dtSec;
        if (rowObj.dir > 0 && ent.x > CROSS_WIDTH + CROSS_WRAP_PAD) {
          ent.x -= CROSS_WRAP_SPAN;
        } else if (rowObj.dir < 0 && ent.x < -CROSS_WRAP_PAD) {
          ent.x += CROSS_WRAP_SPAN;
        }
        ent.sprite.setX(ent.x);
      }
    }

    const currentRow = this.rows.get(this.state.row);
    if (currentRow && !this.hopping) {
      if (currentRow.kind === 'river') {
        const support = checkRiverSupport(this.playerX, currentRow.entities);
        if (support) {
          this.playerX += currentRow.dir * currentRow.speed * dtSec;
          this.state.col = Phaser.Math.Clamp(
            Math.round((this.playerX - CROSS_CELL / 2) / CROSS_CELL),
            0,
            CROSS_COLS - 1
          );
          if (this.playerX < 6 || this.playerX > CROSS_WIDTH - 6) {
            this.handleHazardHit('¡FUERA!');
          }
        } else {
          this.handleHazardHit('¡AL PLASMA!');
        }
      } else if (currentRow.kind === 'road') {
        if (checkRoadCollision(this.playerX, currentRow.entities)) {
          this.handleHazardHit('¡CHOQUE!');
        }
      }
    }

    this.syncRowPositions();
    this.syncPlayerVisual();
  }

  /** Limpia listeners táctiles y referencias de filas al cerrar la escena. */
  cleanup() {
    this.unbindSwipe?.();
    this.unbindSwipe = null;
    this.rows.clear();
  }
}

/**
 * Monta el juego Cruce Neón en el contenedor dado.
 * @param {HTMLElement} parent Nodo DOM de montaje.
 * @param {object} hooks Callbacks del HUD y Game Over.
 * @returns {Phaser.Game}
 */
export function createGame(parent, hooks) {
  return createPhaserGame({
    parent,
    width: CROSS_WIDTH,
    height: CROSS_HEIGHT,
    scene: new CrossScene(hooks)
  });
}
