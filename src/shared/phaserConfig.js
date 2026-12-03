/**
 * @file Factory común para instanciar juegos de Phaser 3 con escala responsive
 * y configuración coherente con el kit arcade.
 */

import Phaser from 'phaser';

/**
 * Crea una instancia de Phaser.Game optimizada para el contenedor del Hub.
 * @param {object} opts
 * @param {HTMLElement} opts.parent
 * @param {number} opts.width
 * @param {number} opts.height
 * @param {Phaser.Scene | typeof Phaser.Scene | Array} opts.scene
 * @param {boolean} [opts.physics=false]
 * @param {string} [opts.backgroundColor='#0a0a0f']
 * @returns {Phaser.Game}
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
