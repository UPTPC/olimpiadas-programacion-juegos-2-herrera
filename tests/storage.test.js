import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GAME_KEYS,
  getHighScore,
  getScoreKey,
  resetHighScore,
  saveHighScore
} from '../src/shared/storage.js';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k)
  };
}

test('getScoreKey construye claves con formato arcade_<juego>_highscore', () => {
  assert.equal(getScoreKey('snake'), 'arcade_snake_highscore');
  assert.equal(getScoreKey('maze'), 'arcade_maze_highscore');
  assert.equal(getScoreKey('breakout'), 'arcade_breakout_highscore');
  assert.equal(GAME_KEYS.length, 9);
});

test('saveHighScore guarda solo si supera récord y retorna true en nuevo récord', () => {
  const store = createMemoryStorage();
  assert.equal(getHighScore('snake', store), 0);

  assert.equal(saveHighScore('snake', 120, store), true);
  assert.equal(getHighScore('snake', store), 120);

  assert.equal(saveHighScore('snake', 90, store), false);
  assert.equal(getHighScore('snake', store), 120);

  assert.equal(saveHighScore('snake', 250, store), true);
  assert.equal(getHighScore('snake', store), 250);

  resetHighScore('snake', store);
  assert.equal(getHighScore('snake', store), 0);
});

test('getHighScore y saveHighScore toleran valores inválidos sin lanzar excepciones', () => {
  const store = createMemoryStorage();
  store.setItem('arcade_tetris_highscore', 'no-numero');
  assert.equal(getHighScore('tetris', store), 0);
  assert.equal(saveHighScore('tetris', -50, store), false);
  assert.equal(saveHighScore('tetris', 100.9, store), true);
  assert.equal(getHighScore('tetris', store), 100);
});
