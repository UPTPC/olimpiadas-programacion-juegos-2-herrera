/**
 * @file Escena Phaser 3 para Culebrita (Snake).
 * Renderizado procedural con Rectangles, acumulador independiente del framerate,
 * cámara lenta 300ms + screen shake al morir y soporte desktop/móvil.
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
import { GRID_SIZE, createSnakeState, queueDirection, stepSnake } from './logic.js';

const CELL = 28;
const BOARD_PX = GRID_SIZE * CELL;

/** Escena principal de Culebrita sobre cuadrícula neón. */
export class SnakeScene extends Phaser.Scene {
  /**
   * @param {object} [hooks={}] Callbacks del HUD del modal.
   */
  constructor(hooks = {}) {
    super('SnakeScene');
    this.hooks = hooks;
  }

  /** Inicializa el tablero, la comida con pulso neón, segmentos y entradas. */
  create() {
    this.state = createSnakeState(GRID_SIZE);
    this.accumulator = 0;
    this.segments = [];
    this.dying = false;
    this.unbindSwipe = null;

    this.drawBoardGrid();

    this.foodRect = this.add
      .rectangle(0, 0, CELL - 6, CELL - 6, PALETTE.magenta)
      .setStrokeStyle(2, PALETTE.yellow)
      .setDepth(5);

    this.tweens.add({
      targets: this.foodRect,
      scale: 1.14,
      duration: 420,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.InOut'
    });

    this.syncSegments();
    this.syncFood();

    this.hooks.onScore?.(0);
    this.hooks.onStats?.('VELOCIDAD', '1x');

    this.setupInputs();
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.cleanup());
  }

  /** Dibuja el fondo y la rejilla neón del tablero. */
  drawBoardGrid() {
    const g = this.add.graphics();
    g.fillStyle(0x0d0d17, 1);
    g.fillRect(0, 0, BOARD_PX, BOARD_PX);

    g.lineStyle(1, 0x00f0ff, 0.08);
    for (let i = 0; i <= GRID_SIZE; i++) {
      const pos = i * CELL;
      g.lineBetween(pos, 0, pos, BOARD_PX);
      g.lineBetween(0, pos, BOARD_PX, pos);
    }

    g.lineStyle(2, PALETTE.cyan, 0.45);
    g.strokeRect(1, 1, BOARD_PX - 2, BOARD_PX - 2);
  }

  /** Configura las 4 flechas del teclado, WASD, gestos swipe y D-pad virtual. */
  setupInputs() {
    this.input.keyboard.addCapture([
      Phaser.Input.Keyboard.KeyCodes.UP,
      Phaser.Input.Keyboard.KeyCodes.DOWN,
      Phaser.Input.Keyboard.KeyCodes.LEFT,
      Phaser.Input.Keyboard.KeyCodes.RIGHT
    ]);
    this.input.keyboard.on('keydown', (ev) => {
      initAudio();
      const key = ev.key.toLowerCase();
      if (key === 'arrowup' || key === 'w') this.handleTurn('up');
      else if (key === 'arrowdown' || key === 's') this.handleTurn('down');
      else if (key === 'arrowleft' || key === 'a') this.handleTurn('left');
      else if (key === 'arrowright' || key === 'd') this.handleTurn('right');
    });

    this.hooks.registerVirtualInput?.((dir) => this.handleTurn(dir));
    this.unbindSwipe = bindSwipe(this.game.canvas, (dir) => {
      initAudio();
      this.handleTurn(dir);
    });
  }

  /**
   * Encola un giro válido y reproduce sonido táctil.
   * @param {'up' | 'down' | 'left' | 'right'} dir Dirección solicitada.
   */
  handleTurn(dir) {
    if (this.dying || !this.state.alive) return;
    if (queueDirection(this.state, dir)) {
      sfx.turn();
    }
  }

  /** Convierte una coordenada de celda en píxeles centrados. */
  cellCenter(coord) {
    return coord * CELL + CELL / 2;
  }

  /** Sincroniza la posición visual de la comida en pantalla. */
  syncFood() {
    if (!this.state.food) {
      this.foodRect.setVisible(false);
      return;
    }
    this.foodRect.setPosition(
      this.cellCenter(this.state.food.x),
      this.cellCenter(this.state.food.y)
    );
  }

  /** Actualiza la geometría y degradado de opacidad de los segmentos de la serpiente. */
  syncSegments() {
    while (this.segments.length < this.state.body.length) {
      const idx = this.segments.length;
      const isHead = idx === 0;
      const rect = this.add
        .rectangle(
          0,
          0,
          CELL - (isHead ? 3 : 5),
          CELL - (isHead ? 3 : 5),
          isHead ? PALETTE.cyan : 0x00a8c6
        )
        .setStrokeStyle(isHead ? 2 : 1, isHead ? 0xffffff : PALETTE.cyan, isHead ? 0.9 : 0.45)
        .setDepth(isHead ? 10 : 8);
      this.segments.push(rect);
    }

    for (let i = 0; i < this.state.body.length; i++) {
      const seg = this.state.body[i];
      const rect = this.segments[i];
      rect.setPosition(this.cellCenter(seg.x), this.cellCenter(seg.y));
      if (i > 0) {
        const fade = Math.max(0.42, 1 - i * 0.02);
        rect.setAlpha(fade);
      }
    }
  }

  /**
   * Ejecuta la simulación a paso fijo con acumulador independiente del framerate.
   * @param {number} _time Tiempo total de escena.
   * @param {number} delta Delta en ms.
   */
  update(_time, delta) {
    if (this.dying || !this.state.alive) return;

    this.accumulator += Math.min(delta, 120);
    while (this.accumulator >= this.state.stepMs && this.state.alive) {
      this.accumulator -= this.state.stepMs;
      const result = stepSnake(this.state);

      if (result.died) {
        this.handleDeath();
        return;
      }

      this.syncSegments();

      if (result.ate) {
        const hx = this.cellCenter(result.head.x);
        const hy = this.cellCenter(result.head.y);
        sfx.eat();
        burstParticles(this, hx, hy, PALETTE.yellow, 14);
        this.hooks.onScore?.(this.state.score);

        const speedRank = 1 + Math.floor(this.state.eaten / 5);
        this.hooks.onStats?.('VELOCIDAD', `${speedRank}x`);

        if (result.speedUp) {
          sfx.powerup();
          showFloatingText(this, hx, hy, '¡MÁS RÁPIDO!', '#ffdd00');
        } else {
          showFloatingText(this, hx, hy, '+10', '#00f0ff');
        }
        this.syncFood();
      }

      if (result.won) {
        this.finishGame(true);
        return;
      }
    }
  }

  /** Dispara cámara lenta (300ms), screen shake y partículas al chocar. */
  handleDeath() {
    this.dying = true;
    const head = this.state.body[0];
    const hx = this.cellCenter(head.x);
    const hy = this.cellCenter(head.y);

    sfx.hit();
    shakeCamera(this, 280, 0.014);
    burstParticles(this, hx, hy, PALETTE.magenta, 28, { speed: { min: 60, max: 240 } });

    // Efecto cámara lenta 300ms reales antes de presentar fin de partida
    this.tweens.timeScale = 0.25;
    this.segments[0]?.setFillStyle(PALETTE.red);

    this.time.delayedCall(300, () => {
      if (!this.scene) return;
      this.tweens.timeScale = 1;
      this.finishGame(false);
    });
  }

  /** Cierra la partida enviando puntuación final al controlador compartido. */
  finishGame(won) {
    completeGameOver(this, 'snake', this.state.score, this.hooks, {
      won,
      baseDelayMs: 550
    });
  }

  /** Libera listeners táctiles al destruir la escena. */
  cleanup() {
    this.unbindSwipe?.();
    this.unbindSwipe = null;
  }
}

/**
 * Monta el juego Culebrita en el contenedor dado.
 * @param {HTMLElement} parent
 * @param {object} hooks
 * @returns {Phaser.Game}
 */
export function createGame(parent, hooks) {
  return createPhaserGame({
    parent,
    width: BOARD_PX,
    height: BOARD_PX,
    scene: new SnakeScene(hooks)
  });
}
