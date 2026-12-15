import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BALL_BASE_SPEED,
  BREAKOUT_WIDTH,
  PADDLE_BASE_WIDTH,
  computeBallVelocity,
  computeBounceAngle,
  computeBrickScore,
  createLevelLayout,
  findChainExplosionBricks
} from '../src/games/breakout/logic.js';

test('createLevelLayout genera bloques válidos dentro de los límites y escala con el nivel', () => {
  const lvl1 = createLevelLayout(1);
  const lvl2 = createLevelLayout(2);
  assert.ok(lvl1.length >= 40);
  assert.ok(lvl2.some((b) => b.kind === 'crystal' && b.hp === 3));
  assert.ok(lvl1.some((b) => b.kind === 'bomb'));

  for (const b of lvl1) {
    assert.ok(b.x - b.w / 2 > 0 && b.x + b.w / 2 < BREAKOUT_WIDTH);
    assert.equal(b.alive, true);
  }
});

test('computeBounceAngle orienta el rebote simétricamente según impacto en paleta', () => {
  const centerAngle = computeBounceAngle(280, 280, PADDLE_BASE_WIDTH);
  const leftAngle = computeBounceAngle(228, 280, PADDLE_BASE_WIDTH);
  const rightAngle = computeBounceAngle(332, 280, PADDLE_BASE_WIDTH);

  assert.ok(Math.abs(centerAngle + Math.PI / 2) < 1e-6);
  assert.ok(leftAngle < centerAngle);
  assert.ok(rightAngle > centerAngle);

  const vel = computeBallVelocity(centerAngle, BALL_BASE_SPEED);
  assert.ok(Math.abs(vel.vx) < 1e-3);
  assert.ok(vel.vy < -300);
});

test('findChainExplosionBricks encadena bloques bomba vecinos sin duplicados', () => {
  const bricks = [
    { id: '0_0', row: 0, col: 0, kind: 'normal', alive: true },
    { id: '0_1', row: 0, col: 1, kind: 'bomb', alive: true },
    { id: '0_2', row: 0, col: 2, kind: 'bomb', alive: true },
    { id: '0_3', row: 0, col: 3, kind: 'normal', alive: true },
    { id: '2_5', row: 2, col: 5, kind: 'normal', alive: true }
  ];
  bricks[1].alive = false; // La bomba origen acaba de explotar

  const impacted = findChainExplosionBricks(bricks, bricks[1]);
  const ids = impacted.map((b) => b.id).sort();
  assert.deepEqual(ids, ['0_0', '0_2', '0_3']);
});

test('computeBrickScore incrementa con combos, nivel y disparo de pulso', () => {
  const base = computeBrickScore(20, 1, 1, false);
  const comboHigh = computeBrickScore(20, 7, 1, false);
  const power = computeBrickScore(20, 7, 2, true);

  assert.equal(base, 20);
  assert.ok(comboHigh > base);
  assert.ok(power > comboHigh);
});
