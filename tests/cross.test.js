import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CROSS_COLS,
  START_COL,
  START_ROW,
  checkRiverSupport,
  checkRoadCollision,
  createCrossState,
  generateRowSpec,
  stepCrossPlayer
} from '../src/games/cross/logic.js';

test('generateRowSpec respeta filas seguras iniciales y genera tráfico/ríos válidos', () => {
  assert.equal(generateRowSpec(0).kind, 'safe');
  assert.equal(generateRowSpec(1).kind, 'safe');
  assert.equal(generateRowSpec(7).kind, 'safe');

  const road = generateRowSpec(3, () => 0.5);
  assert.equal(road.kind, 'road');
  assert.ok(road.entities.length >= 2);

  const river = generateRowSpec(4, () => 0.5);
  assert.equal(river.kind, 'river');
  assert.ok(river.entities.length >= 3);
});

test('stepCrossPlayer mueve en las 4 direcciones y puntúa solo al superar maxRow', () => {
  const state = createCrossState();
  assert.equal(state.col, START_COL);
  assert.equal(state.row, START_ROW);

  const up1 = stepCrossPlayer(state, 'up');
  assert.equal(up1.moved, true);
  assert.equal(up1.advanced, true);
  assert.equal(up1.pointsEarned, 10);
  assert.equal(state.score, 10);

  const down = stepCrossPlayer(state, 'down');
  assert.equal(down.moved, true);
  assert.equal(down.advanced, false);
  assert.equal(state.score, 10);

  const upRepeat = stepCrossPlayer(state, 'up');
  assert.equal(upRepeat.advanced, false);
  assert.equal(state.score, 10);

  for (let i = 0; i < CROSS_COLS; i++) stepCrossPlayer(state, 'left');
  assert.equal(state.col, 0);
  assert.equal(stepCrossPlayer(state, 'left').moved, false);
});

test('checkRiverSupport y checkRoadCollision evalúan soporte y colisiones con precisión', () => {
  const platforms = [{ x: 200, width: 100 }];
  assert.ok(checkRiverSupport(210, platforms));
  assert.equal(checkRiverSupport(80, platforms), null);

  const vehicles = [{ x: 300, width: 60 }];
  assert.equal(checkRoadCollision(305, vehicles), true);
  assert.equal(checkRoadCollision(120, vehicles), false);
});
