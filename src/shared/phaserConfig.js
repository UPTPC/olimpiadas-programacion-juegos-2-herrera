/**
 * @file Factory común para instanciar juegos de Phaser 3 con escala responsive
 * y configuración coherente con el kit arcade.
 */

import Phaser from 'phaser';

/**
 * Crea una instancia de Phaser.Game optimizada para el contenedor modal del Hub.
 * Mantiene proporción nítida mediante `Phaser.Scale.FIT` y captura global de teclado.
 * @param {object} opts Opciones de configuración de la instancia.
 * @param {HTMLElement} opts.parent Nodo DOM donde se inserta el canvas.
 * @param {number} opts.width Ancho lógico del juego en píxeles.
 * @param {number} opts.height Alto lógico del juego en píxeles.
 * @param {Phaser.Scene | typeof Phaser.Scene | Array} opts.scene Escena inicial.
 * @param {boolean} [opts.physics=false] Activa el motor Arcade Physics sin gravedad por defecto.
 * @param {string} [opts.backgroundColor='#0a0a0f'] Color de fondo del lienzo.
 * @returns {Phaser.Game} Instancia lista para ejecutarse dentro del modal.
 */
export function createPhaserGame({
  parent,
  width,
  height,
  scene,
  physics = false,
  backgroundColor = '#0a0a0f'
}) {
  const config = {
    type: Phaser.AUTO,
    parent,
    width,
    height,
    backgroundColor,
    antialias: true,
    banner: false,
    audio: {
      noAudio: true // El audio procedural vive en src/shared/audio.js
    },
    input: {
      keyboard: {
        target: typeof window !== 'undefined' ? window : undefined,
        capture: [
          Phaser.Input.Keyboard.KeyCodes.UP,
          Phaser.Input.Keyboard.KeyCodes.DOWN,
          Phaser.Input.Keyboard.KeyCodes.LEFT,
          Phaser.Input.Keyboard.KeyCodes.RIGHT,
          Phaser.Input.Keyboard.KeyCodes.SPACE
        ]
      }
    },
    scale: {
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH
    },
    scene
  };

  if (physics) {
    config.physics = {
      default: 'arcade',
      arcade: {
        gravity: { x: 0, y: 0 },
        debug: false
      }
    };
  }

  return new Phaser.Game(config);
}
