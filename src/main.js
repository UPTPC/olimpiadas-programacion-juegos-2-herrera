/**
 * @file Punto de entrada del Hub Arcade Kit.
 * Renderiza el selector de juegos, desbloquea Web Audio y gestiona
 * la carga dinámica y destrucción limpia de cada instancia de Phaser 3.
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

function updateMuteButton() {
  hubMuteBtn.textContent = isMuted() ? '🔇 Sonido OFF' : '🔊 Sonido ON';
}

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

    card.querySelector('[data-play]').addEventListener('click', () => launchGame(game));
    gamesGrid.appendChild(card);
  }

  totalHighScoreEl.textContent = String(total);
}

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

function returnToHub() {
  cleanupActiveGame();
  gameView.hidden = true;
  hubView.hidden = false;
  updateMuteButton();
  renderCatalog();
}

async function launchGame(gameMeta) {
  initAudio();
  sfx.click();
  cleanupActiveGame();

  const token = activeSessionToken;
  hubView.hidden = true;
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

hubMuteBtn.addEventListener('click', () => {
  initAudio();
  toggleMute();
  updateMuteButton();
  if (!isMuted()) sfx.click();
});

updateMuteButton();
renderCatalog();
