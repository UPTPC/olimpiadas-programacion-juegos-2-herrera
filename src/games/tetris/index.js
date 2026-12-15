/**
 * @file Escena Phaser 3 para Tetris (matriz 10×20).
 * Usa pool de Rectangles con stroke, pieza fantasma, vista previa,
 * combos, flash de líneas, screen shake en Tetris y controles táctiles.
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
  COLS,
  ROWS,
  clearCompletedLines,
  computeFallInterval,
  computeLineScore,
  createBoard,
  createRandomPiece,
  getGhostY,
  hasCollision,
  lockPiece,
  tryMovePiece,
  tryRotatePiece
} from './logic.js';

const CELL = 28;
const BOARD_W = COLS * CELL;
const BOARD_H = ROWS * CELL;
const PAD = 16;
const SIDE_W = 164;
const SCENE_W = PAD * 3 + BOARD_W + SIDE_W;
const SCENE_H = PAD * 2 + BOARD_H;

/** Escena principal de Tetris sobre matriz 10×20. */
export class TetrisScene extends Phaser.Scene {
  /**
   * @param {object} [hooks={}] Callbacks del HUD y Game Over.
   */
  constructor(hooks = {}) {
    super('TetrisScene');
    this.hooks = hooks;
  }

  /** Inicializa tablero, piezas, panel lateral de vista previa y controles. */
  create() {
    this.board = createBoard();
    this.score = 0;
    this.lines = 0;
    this.level = 1;
    this.combo = 0;
    this.alive = true;
    this.fallAcc = 0;
    this.fallInterval = computeFallInterval(this.level);

    this.current = createRandomPiece();
    this.nextPiece = createRandomPiece();

    this.drawBackdrop();
    this.cellRects = this.createGridRects(PAD, PAD, COLS, ROWS, CELL);
    this.previewRects = this.createGridRects(PAD * 2 + BOARD_W + 18, PAD + 44, 4, 4, 26);

    this.levelText = this.add.text(PAD * 2 + BOARD_W + 14, PAD + 195, 'NIVEL\n1', {
      fontFamily: 'Rajdhani, Inter, sans-serif',
      fontSize: '24px',
      fontStyle: 'bold',
      color: '#00f0ff',
      lineSpacing: 2
    });

    this.linesText = this.add.text(PAD * 2 + BOARD_W + 14, PAD + 275, 'LÍNEAS\n0', {
      fontFamily: 'Rajdhani, Inter, sans-serif',
      fontSize: '24px',
      fontStyle: 'bold',
      color: '#e0e0e8',
      lineSpacing: 2
    });

    this.comboText = this.add.text(PAD * 2 + BOARD_W + 14, PAD + 355, '', {
      fontFamily: 'Rajdhani, Inter, sans-serif',
      fontSize: '20px',
      fontStyle: 'bold',
      color: '#ffdd00'
    });

    this.hooks.onScore?.(0);
    this.hooks.onStats?.('NIVEL', '1');

    this.setupInputs();
    this.renderBoard();
    this.renderPreview();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.cleanup());
  }

  drawBackdrop() {
    const g = this.add.graphics();
    g.fillStyle(0x0d0d17, 1);
    g.fillRect(PAD, PAD, BOARD_W, BOARD_H);

    g.lineStyle(1, 0x00f0ff, 0.08);
    for (let x = 0; x <= COLS; x++) {
      g.lineBetween(PAD + x * CELL, PAD, PAD + x * CELL, PAD + BOARD_H);
    }
    for (let y = 0; y <= ROWS; y++) {
      g.lineBetween(PAD, PAD + y * CELL, PAD + BOARD_W, PAD + y * CELL);
    }
    g.lineStyle(2, PALETTE.cyan, 0.5);
    g.strokeRect(PAD - 1, PAD - 1, BOARD_W + 2, BOARD_H + 2);

    const sx = PAD * 2 + BOARD_W;
    g.fillStyle(0x11111e, 0.9);
    g.fillRoundedRect(sx, PAD, SIDE_W, 165, 10);
    g.lineStyle(1, PALETTE.magenta, 0.45);
    g.strokeRoundedRect(sx, PAD, SIDE_W, 165, 10);

    this.add.text(sx + 14, PAD + 12, 'SIGUIENTE', {
      fontFamily: 'Rajdhani, Inter, sans-serif',
      fontSize: '18px',
      fontStyle: 'bold',
      color: '#ff00aa'
    });
  }

  createGridRects(ox, oy, cols, rows, size) {
    const grid = [];
    for (let y = 0; y < rows; y++) {
      const row = [];
      for (let x = 0; x < cols; x++) {
        const rect = this.add
          .rectangle(ox + x * size + size / 2, oy + y * size + size / 2, size - 2, size - 2, 0x000000, 0)
          .setVisible(false)
          .setDepth(5);
        row.push(rect);
      }
      grid.push(row);
    }
    return grid;
  }

  /** Configura las 4 flechas del teclado, Espacio, gestos swipe y botonera táctil. */
  setupInputs() {
    this.input.keyboard.addCapture([
      Phaser.Input.Keyboard.KeyCodes.UP,
      Phaser.Input.Keyboard.KeyCodes.DOWN,
      Phaser.Input.Keyboard.KeyCodes.LEFT,
      Phaser.Input.Keyboard.KeyCodes.RIGHT,
      Phaser.Input.Keyboard.KeyCodes.SPACE
    ]);
    this.input.keyboard.on('keydown', (ev) => {
      if (!this.alive) return;
      initAudio();
      const k = ev.key.toLowerCase();
      if (k === 'arrowleft' || k === 'a') this.handleAction('left');
      else if (k === 'arrowright' || k === 'd') this.handleAction('right');
      else if (k === 'arrowup' || k === 'w' || k === 'x') this.handleAction('rotate');
      else if (k === 'arrowdown' || k === 's') this.handleAction('down');
      else if (ev.code === 'Space') {
        ev.preventDefault();
        this.handleAction('drop');
      }
    });

    this.hooks.registerVirtualInput?.((action) => this.handleAction(action));

    this.unbindSwipe = bindSwipe(this.game.canvas, (dir) => {
      initAudio();
      if (dir === 'left') this.handleAction('left');
      else if (dir === 'right') this.handleAction('right');
      else if (dir === 'down') this.handleAction('drop');
      else if (dir === 'up') this.handleAction('rotate');
    });
  }

  handleAction(action) {
    if (!this.alive) return;
    let moved = false;

    if (action === 'left') moved = tryMovePiece(this.board, this.current, -1, 0);
    else if (action === 'right') moved = tryMovePiece(this.board, this.current, 1, 0);
    else if (action === 'rotate') {
      moved = tryRotatePiece(this.board, this.current);
      if (moved) sfx.turn();
    } else if (action === 'down') {
      moved = tryMovePiece(this.board, this.current, 0, 1);
      if (moved) {
        this.score += 1;
        this.hooks.onScore?.(this.score);
        this.fallAcc = 0;
      } else {
        this.lockAndAdvance();
        return;
      }
    } else if (action === 'drop') {
      const targetY = getGhostY(this.board, this.current);
      const dist = targetY - this.current.y;
      this.current.y = targetY;
      this.score += Math.max(2, dist * 2);
      this.hooks.onScore?.(this.score);
      sfx.click();
      this.lockAndAdvance();
      return;
    }

    if (moved) this.renderBoard();
  }

  update(_time, delta) {
    if (!this.alive) return;
    this.fallAcc += Math.min(delta, 120);
    if (this.fallAcc >= this.fallInterval) {
      this.fallAcc -= this.fallInterval;
      if (!tryMovePiece(this.board, this.current, 0, 1)) {
        this.lockAndAdvance();
      } else {
        this.renderBoard();
      }
    }
  }

  lockAndAdvance() {
    lockPiece(this.board, this.current);
    const cleared = clearCompletedLines(this.board);

    if (cleared.length > 0) {
      this.combo += 1;
      this.lines += cleared.length;
      this.level = 1 + Math.floor(this.lines / 10);
      this.fallInterval = computeFallInterval(this.level);

      const pts = computeLineScore(cleared.length, this.level, this.combo);
      this.score += pts;

      this.playLineClearEffects(cleared, pts);
      this.hooks.onScore?.(this.score);
      this.hooks.onStats?.('NIVEL', String(this.level));
    } else {
      this.combo = 0;
      sfx.click();
    }

    this.levelText.setText(`NIVEL\n${this.level}`);
    this.linesText.setText(`LÍNEAS\n${this.lines}`);
    this.comboText.setText(this.combo > 1 ? `COMBO x${this.combo}` : '');

    this.current = this.nextPiece;
    this.nextPiece = createRandomPiece();
    this.fallAcc = 0;

    if (hasCollision(this.board, this.current)) {
      this.renderBoard();
      this.handleDeath();
      return;
    }

    this.renderBoard();
    this.renderPreview();
  }

  playLineClearEffects(clearedRows, pts) {
    sfx.lineClear(clearedRows.length);

    for (const rowIdx of clearedRows) {
      const py = PAD + rowIdx * CELL + CELL / 2;
      const flash = this.add
        .rectangle(PAD + BOARD_W / 2, py, BOARD_W, CELL - 2, 0xffffff, 0.85)
        .setDepth(20);
      this.tweens.add({
        targets: flash,
        alpha: 0,
        duration: 210,
        onComplete: () => flash.destroy()
      });

      burstParticles(this, PAD + BOARD_W * 0.25, py, PALETTE.cyan, 10);
      burstParticles(this, PAD + BOARD_W * 0.75, py, PALETTE.yellow, 10);
    }

    const midRow = clearedRows[Math.floor(clearedRows.length / 2)];
    const labelY = PAD + midRow * CELL + CELL / 2;

    if (clearedRows.length >= 4) {
      shakeCamera(this, 240, 0.015);
      showFloatingText(this, PAD + BOARD_W / 2, labelY, `¡TETRIS! +${pts}`, '#ffdd00');
    } else if (this.combo > 1) {
      showFloatingText(this, PAD + BOARD_W / 2, labelY, `COMBO x${this.combo} +${pts}`, '#00f0ff');
    } else {
      showFloatingText(this, PAD + BOARD_W / 2, labelY, `+${pts}`, '#00f0ff');
    }
  }

  renderBoard() {
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        const rect = this.cellRects[y][x];
        const color = this.board[y][x];
        if (color) {
          rect.setVisible(true).setFillStyle(color, 1).setStrokeStyle(2, 0xffffff, 0.35);
        } else {
          rect.setVisible(false);
        }
      }
    }

    const ghostY = getGhostY(this.board, this.current);
    this.drawPieceOverlay(this.current.x, ghostY, this.current.matrix, this.current.color, 0.16, 0.45);
    this.drawPieceOverlay(
      this.current.x,
      this.current.y,
      this.current.matrix,
      this.current.color,
      1,
      0.8
    );
  }

  drawPieceOverlay(px, py, matrix, color, fillAlpha, strokeAlpha) {
    for (let y = 0; y < matrix.length; y++) {
      for (let x = 0; x < matrix[y].length; x++) {
        if (!matrix[y][x]) continue;
        const bx = px + x;
        const by = py + y;
        if (by >= 0 && by < ROWS && bx >= 0 && bx < COLS) {
          this.cellRects[by][bx]
            .setVisible(true)
            .setFillStyle(color, fillAlpha)
            .setStrokeStyle(2, fillAlpha < 1 ? color : 0xffffff, strokeAlpha);
        }
      }
    }
  }

  renderPreview() {
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 4; x++) {
        this.previewRects[y][x].setVisible(false);
      }
    }

    const m = this.nextPiece.matrix;
    for (let y = 0; y < m.length; y++) {
      for (let x = 0; x < m[y].length; x++) {
        if (m[y][x]) {
          this.previewRects[y][x]
            .setVisible(true)
            .setFillStyle(this.nextPiece.color, 1)
            .setStrokeStyle(2, 0xffffff, 0.6);
        }
      }
    }
  }

  handleDeath() {
    this.alive = false;
    sfx.hit();
    shakeCamera(this, 260, 0.014);
    burstParticles(this, PAD + BOARD_W / 2, PAD + 40, PALETTE.magenta, 28);
    completeGameOver(this, 'tetris', this.score, this.hooks);
  }

  cleanup() {
    this.unbindSwipe?.();
    this.unbindSwipe = null;
  }
}

/**
 * Monta el juego Tetris en el contenedor dado.
 * @param {HTMLElement} parent
 * @param {object} hooks
 * @returns {Phaser.Game}
 */
export function createGame(parent, hooks) {
  return createPhaserGame({
    parent,
    width: SCENE_W,
    height: SCENE_H,
    scene: new TetrisScene(hooks)
  });
}
