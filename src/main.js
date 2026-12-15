/**
 * @file Punto de entrada del Hub Arcade Kit.
 * Renderiza el selector de juegos, desbloquea Web Audio y gestiona
 * la apertura en modal centrado, carga dinámica y destrucción limpia de Phaser 3.
 */

import './style.css';
import { GAMES_CATALOG } from './games/registry.js';
import { initAudio, isMuted, sfx, toggleMute } from './shared/audio.js';
import { getHighScore } from './shared/storage.js';
import { createGameShell } from './shared/ui.js';

const hubView = document.getElementById('hub-view');
const gameView = document.getElementById('game-view');
const gamesGrid = document.getElementById('games-grid');
const totalHighScoreEl = document.getElementById('total-highscore');
const hubMuteBtn = document.getElementById('hub-mute-btn');

let activeGame = null;
let activeShell = null;
let activeSessionToken = 0;
let lastTriggerEl = null;

/**
 * Actualiza el texto del botón global de silencio en el encabezado del Hub.
 */
function updateMuteButton() {
  hubMuteBtn.textContent = isMuted() ? '🔇 Sonido OFF' : '🔊 Sonido ON';
}

/**
 * Renderiza las tarjetas del catálogo y calcula la suma total de récords.
 */
function renderCatalog() {
  gamesGrid.innerHTML = '';
  let total = 0;

  for (const game of GAMES_CATALOG) {
    const highScore = getHighScore(game.id);
    total += highScore;

    const card = document.createElement('article');
    card.className = 'game-card glass-panel';
    card.style.setProperty('--card-accent', game.accent);
    card.innerHTML = `
      <div>
        <div class="card-top">
          <div class="card-icon" aria-hidden="true">${game.icon}</div>
          <span class="card-tag">${game.tag}</span>
        </div>
        <h2 class="card-title">${game.title}</h2>
        <p class="card-desc">${game.description}</p>
        <p class="card-controls">Controles: ${game.controlsHint}</p>
      </div>
      <div class="card-footer">
        <div class="card-score">
          <span>HIGH SCORE</span>
          <strong>${highScore}</strong>
        </div>
        <button type="button" class="btn-neon btn-primary" data-play="${game.id}">
          Jugar ▶
        </button>
      </div>
    `;

    card.addEventListener('click', (e) => {
      const btn = card.querySelector('[data-play]');
      lastTriggerEl = btn;
      if (e.target.closest('[data-play]')) {
        e.stopPropagation();
      }
      launchGame(game);
    });
    gamesGrid.appendChild(card);
  }

  totalHighScoreEl.textContent = String(total);
}

/**
 * Destruye de forma segura la instancia activa de Phaser y el shell del modal.
 */
function cleanupActiveGame() {
  activeSessionToken += 1;
  if (activeGame) {
    activeGame.destroy(true);
    activeGame = null;
  }
  if (activeShell) {
    activeShell.destroy();
    activeShell = null;
  }
}

/**
 * Cierra el modal centrado, desbloquea el scroll del Hub y refresca los récords.
 */
function returnToHub() {
  cleanupActiveGame();
  gameView.hidden = true;
  document.documentElement.classList.remove('modal-open');
  document.body.classList.remove('modal-open');
  hubView.removeAttribute('aria-hidden');
  hubView.inert = false;
  updateMuteButton();
  renderCatalog();

  if (lastTriggerEl instanceof HTMLElement && lastTriggerEl.isConnected) {
    lastTriggerEl.focus({ preventScroll: true });
  }
  lastTriggerEl = null;
}

/**
 * Abre un juego seleccionado dentro del modal centrado mediante carga dinámica.
 * @param {object} gameMeta Metadatos del juego definido en `GAMES_CATALOG`.
 */
async function launchGame(gameMeta) {
  initAudio();
  sfx.click();
  cleanupActiveGame();

  if (!lastTriggerEl && document.activeElement instanceof HTMLElement) {
    lastTriggerEl = document.activeElement;
  }

  const token = activeSessionToken;
  document.documentElement.classList.add('modal-open');
  document.body.classList.add('modal-open');
  hubView.setAttribute('aria-hidden', 'true');
  hubView.inert = true;
  gameView.hidden = false;

  let loadedModule = null;

  const startInstance = () => {
    if (!loadedModule || token !== activeSessionToken || !activeShell) return;
    if (activeGame) {
      activeGame.destroy(true);
      activeGame = null;
    }
    activeShell.resetHud();
    activeGame = loadedModule.createGame(activeShell.mountEl, activeShell.hooks);
    requestAnimationFrame(() => {
      if (token === activeSessionToken) {
        activeGame?.scale?.refresh();
      }
    });
  };

  activeShell = createGameShell(gameView, gameMeta, {
    onExit: returnToHub,
    onRestart: startInstance
  });

  try {
    loadedModule = await gameMeta.load();
    if (token !== activeSessionToken) return;
    startInstance();
  } catch (err) {
    console.error(`Error cargando ${gameMeta.id}:`, err);
    if (activeShell) {
      activeShell.mountEl.innerHTML = `
        <p style="color:#ff3b5c;text-align:center;padding:24px;">
          No se pudo cargar el juego. Intenta recargar la página.
        </p>
      `;
    }
  }
}

// Cerrar el modal al hacer clic fuera de la ventana central (sobre el fondo difuminado)
gameView.addEventListener('click', (e) => {
  if (e.target === gameView && !gameView.hidden) {
    initAudio();
    sfx.click();
    returnToHub();
  }
});

hubMuteBtn.addEventListener('click', () => {
  initAudio();
  toggleMute();
  updateMuteButton();
  if (!isMuted()) sfx.click();
});

updateMuteButton();
renderCatalog();
