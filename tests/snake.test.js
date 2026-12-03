import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeStepMs,
  createSnakeState,
  queueDirection,
  stepSnake
} from '../src/games/snake/logic.js';

test('queueDirection bloquea giros de 180° incluso en cola rápida', () => {
  const state = createSnakeState(20, () => 0);
  assert.equal(queueDirection(state, 'left'), false);
  assert.equal(queueDirection(state, 'up'), true);
  assert.equal(queueDirection(state, 'down'), false);
});

test('stepSnake mueve la serpiente y detecta colisión contra muro', () => {
  const state = createSnakeState(6, () => 0);
  state.food = { x: 0, y: 0 };
  state.body = [
    { x: 5, y: 2 },
    { x: 4, y: 2 }
  ];
  const res = stepSnake(state);
  assert.equal(res.died, true);
  assert.equal(state.alive, false);
});

test('stepSnake crece al comer y acelera cada 5 comidas', () => {
  const state = createSnakeState(10, () => 0);
  state.eaten = 4;
  state.stepMs = computeStepMs(4);
  state.food = { x: state.body[0].x + 1, y: state.body[0].y };
  const initialLen = state.body.length;

  const res = stepSnake(state, () => 0);
  assert.equal(res.ate, true);
  assert.equal(res.speedUp, true);
  assert.equal(state.body.length, initialLen + 1);
  assert.ok(state.stepMs < computeStepMs(4));
});
