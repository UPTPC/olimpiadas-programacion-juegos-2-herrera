/**
 * @file HUD reutilizable, overlay de Game Over con banner de récord
 * y controles táctiles compartidos para todos los juegos del kit.
 */

import { initAudio, isMuted, sfx, toggleMute } from './audio.js';
import { getHighScore } from './storage.js';

/**
 * Crea la interfaz envolvente del juego activo (HUD + mount + touch + overlay).
 * @param {HTMLElement} hostEl
 * @param {object} meta
 * @param {string} meta.id
 * @param {string} meta.title
 * @param {string} meta.icon
 * @param {string} meta.controlsHint
 * @param {string} [meta.touchMode='none']
 * @param {object} callbacks
 * @param {() => void} callbacks.onExit
 * @param {() => void} callbacks.onRestart
 * @returns {object} Controlador de UI y hooks para pasar al juego.
 */
export function createGameShell(hostEl, meta, { onExit, onRestart }) {
  hostEl.innerHTML = '';

  const shell = document.createElement('section');
  shell.className = 'game-shell';
  shell.innerHTML = `
    <header class="game-hud glass-panel">
      <div class="hud-left">
        <button type="button" class="btn-neon btn-back" data-action="back">
          ← Volver al Hub
        </button>
        <div class="hud-title">
          <span class="hud-icon" aria-hidden="true">${meta.icon}</span>
          <div>
            <h2>${meta.title}</h2>
            <p class="hud-hint">${meta.controlsHint}</p>
          </div>
        </div>
      </div>

      <div class="hud-metrics">
        <div class="metric-pill">
          <span class="metric-label">PUNTOS</span>
          <strong class="metric-value" data-hud="score">0</strong>
        </div>
        <div class="metric-pill metric-best">
          <span class="metric-label">RÉCORD</span>
          <strong class="metric-value" data-hud="best">${getHighScore(meta.id)}</strong>
        </div>
        <div class="metric-pill" data-hud-extra-box hidden>
          <span class="metric-label" data-hud="extra-label">ESTADO</span>
          <strong class="metric-value" data-hud="extra-value">-</strong>
        </div>
        <button type="button" class="btn-icon" data-action="mute" aria-label="Alternar sonido">
          ${isMuted() ? '🔇' : '🔊'}
        </button>
      </div>
    </header>

    <div class="game-stage glass-panel">
      <div class="phaser-mount" data-mount></div>
      <div class="gameover-overlay" data-overlay hidden>
        <div class="gameover-card glass-panel">
          <div class="new-record-badge" data-new-record hidden>★ ¡NUEVO RÉCORD! ★</div>
          <h3 class="gameover-title">FIN DE PARTIDA</h3>
          <div class="gameover-scores">
            <div>
              <span>Puntuación</span>
              <strong data-final-score>0</strong>
            </div>
            <div>
              <span>Mejor Marca</span>
              <strong data-final-best>0</strong>
            </div>
          </div>
          <div class="gameover-actions">
            <button type="button" class="btn-neon btn-primary" data-action="restart">
              ↻ Jugar de nuevo
            </button>
            <button type="button" class="btn-neon" data-action="overlay-back">
              ← Volver al Hub
            </button>
          </div>
        </div>
      </div>
    </div>

    <div class="touch-controls" data-touch-bar></div>
  `;

  hostEl.appendChild(shell);

  const mountEl = shell.querySelector('[data-mount]');
  const scoreEl = shell.querySelector('[data-hud="score"]');
  const bestEl = shell.querySelector('[data-hud="best"]');
  const extraBox = shell.querySelector('[data-hud-extra-box]');
  const extraLabel = shell.querySelector('[data-hud="extra-label"]');
  const extraValue = shell.querySelector('[data-hud="extra-value"]');
  const overlayEl = shell.querySelector('[data-overlay]');
  const newRecordEl = shell.querySelector('[data-new-record]');
  const finalScoreEl = shell.querySelector('[data-final-score]');
  const finalBestEl = shell.querySelector('[data-final-best]');
  const muteBtn = shell.querySelector('[data-action="mute"]');
  const touchBar = shell.querySelector('[data-touch-bar]');

  let currentBest = getHighScore(meta.id);
  let virtualActionHandler = null;
  let overlayTimer = null;

  const handleBack = () => {
    initAudio();
    sfx.click();
    clearTimeout(overlayTimer);
    onExit();
  };

  const handleRestart = () => {
    initAudio();
    sfx.click();
    clearTimeout(overlayTimer);
    overlayEl.hidden = true;
    newRecordEl.hidden = true;
    scoreEl.textContent = '0';
    onRestart();
  };

  shell.querySelector('[data-action="back"]').addEventListener('click', handleBack);
  shell.querySelector('[data-action="overlay-back"]').addEventListener('click', handleBack);
  shell.querySelector('[data-action="restart"]').addEventListener('click', (e) => {
    e.currentTarget.blur();
    handleRestart();
  });

  muteBtn.addEventListener('click', (e) => {
    e.currentTarget.blur();
    initAudio();
    const next = toggleMute();
    muteBtn.textContent = next ? '🔇' : '🔊';
    if (!next) sfx.click();
  });

  if (document.activeElement instanceof HTMLElement) {
    document.activeElement.blur();
  }

  const preventScrollKeys = (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
  };
  window.addEventListener('keydown', preventScrollKeys);

  renderTouchPad(touchBar, meta.touchMode, (action) => {
    initAudio();
    virtualActionHandler?.(action);
  });

  const hooks = {
    onScore(nextScore) {
      const clean = Math.max(0, Math.floor(Number(nextScore) || 0));
      scoreEl.textContent = String(clean);
      if (clean > currentBest) {
        currentBest = clean;
        bestEl.textContent = String(clean);
      }
    },
    onStats(label, value) {
      if (!label) {
        extraBox.hidden = true;
        return;
      }
      extraBox.hidden = false;
      extraLabel.textContent = String(label).toUpperCase();
      extraValue.textContent = String(value);
    },
    onGameOver({ score, isNewRecord = false, delayMs = 650 }) {
      const clean = Math.max(0, Math.floor(Number(score) || 0));
      currentBest = Math.max(currentBest, clean, getHighScore(meta.id));
      bestEl.textContent = String(currentBest);
      finalScoreEl.textContent = String(clean);
      finalBestEl.textContent = String(currentBest);
      newRecordEl.hidden = !isNewRecord;

      clearTimeout(overlayTimer);
      overlayTimer = setTimeout(() => {
        overlayEl.hidden = false;
      }, delayMs);
    },
    registerVirtualInput(fn) {
      virtualActionHandler = fn;
    }
  };

  return {
    mountEl,
    hooks,
    resetHud() {
      clearTimeout(overlayTimer);
      overlayEl.hidden = true;
      newRecordEl.hidden = true;
      scoreEl.textContent = '0';
      currentBest = getHighScore(meta.id);
      bestEl.textContent = String(currentBest);
    },
    destroy() {
      clearTimeout(overlayTimer);
      window.removeEventListener('keydown', preventScrollKeys);
      virtualActionHandler = null;
      hostEl.innerHTML = '';
    }
  };
}

function renderTouchPad(container, mode, emit) {
  const layouts = {
    dpad: [
      { action: 'up', label: '▲', area: 'up' },
      { action: 'left', label: '◀', area: 'left' },
      { action: 'down', label: '▼', area: 'down' },
      { action: 'right', label: '▶', area: 'right' }
    ],
    tetris: [
      { action: 'left', label: '◀' },
      { action: 'rotate', label: '↻ Rotar' },
      { action: 'down', label: '▼ Bajar' },
      { action: 'drop', label: '⤓ Caer' },
      { action: 'right', label: '▶' }
    ],
    lanes: [
      { action: 'left', label: '◀ Carril Izq.' },
      { action: 'right', label: 'Carril Der. ▶' }
    ],
    shooter: [
      { action: 'left', label: '◀ Mover' },
      { action: 'fire', label: '⚡ Disparo' },
      { action: 'right', label: 'Mover ▶' }
    ]
  };

  const buttons = layouts[mode];
  if (!buttons) {
    container.hidden = true;
    return;
  }

  container.dataset.mode = mode;
  for (const item of buttons) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `touch-btn ${item.area ? `area-${item.area}` : ''}`;
    btn.textContent = item.label;
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      emit(item.action);
    });
    container.appendChild(btn);
  }
}

/**
 * Conecta detección de gestos swipe táctiles sobre un elemento DOM.
 * @param {HTMLElement} target
 * @param {(dir: 'up' | 'down' | 'left' | 'right') => void} onSwipe
 * @returns {() => void} Función para limpiar listeners.
 */
export function bindSwipe(target, onSwipe) {
  if (!target) return () => {};
  let startX = 0;
  let startY = 0;
  const THRESHOLD = 26;

  const onStart = (e) => {
    const pt = e.touches ? e.touches[0] : e;
    startX = pt.clientX;
    startY = pt.clientY;
  };

  const onEnd = (e) => {
    const pt = e.changedTouches ? e.changedTouches[0] : e;
    const dx = pt.clientX - startX;
    const dy = pt.clientY - startY;
    if (Math.abs(dx) < THRESHOLD && Math.abs(dy) < THRESHOLD) return;

    if (Math.abs(dx) > Math.abs(dy)) {
      onSwipe(dx > 0 ? 'right' : 'left');
    } else {
      onSwipe(dy > 0 ? 'down' : 'up');
    }
  };

  target.addEventListener('touchstart', onStart, { passive: true });
  target.addEventListener('touchend', onEnd, { passive: true });

  return () => {
    target.removeEventListener('touchstart', onStart);
    target.removeEventListener('touchend', onEnd);
  };
}
