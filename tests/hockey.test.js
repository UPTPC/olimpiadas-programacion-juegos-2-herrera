import test from 'node:test';
import assert from 'node:assert/strict';
import {
  HOCKEY_HEIGHT,
  HOCKEY_WIDTH,
  MAX_PUCK_SPEED,
  RINK_PAD,
  checkGoalScored,
  computeAiTarget,
  computeGoalScore,
  resolveCircleBounce
} from '../src/games/hockey/logic.js';

test('computeAiTarget defiende portería si el disco está lejos y ataca en su mitad', () => {
  const defend = computeAiTarget(
    { x: 410, y: HOCKEY_HEIGHT - 140, vx: 0, vy: 200 },
    { x: 240, y: 90 },
    1
  );
  assert.equal(defend.y, 92);

  const attack = computeAiTarget(
    { x: 240, y: 210, vx: 0, vy: -80 },
    { x: 240, y: 90 },
    2
  );
  assert.ok(attack.y > 140);
  assert.ok(attack.maxSpeed > defend.maxSpeed);
});

test('resolveCircleBounce separa disco superpuesto y limita velocidad máxima', () => {
  const res = resolveCircleBounce(
    { x: 240, y: 500, vx: 0, vy: 120 },
    { x: 240, y: 520 },
    { vx: 200, vy: -900 },
    1.4
  );

  assert.equal(res.hit, true);
  assert.ok(res.y < 500);
  assert.ok(res.vy < 0);
  assert.ok(Math.hypot(res.vx, res.vy) <= MAX_PUCK_SPEED + 1e-6);
});

test('checkGoalScored detecta goles en ambas porterías e ignora paredes laterales', () => {
  assert.equal(checkGoalScored({ x: HOCKEY_WIDTH / 2, y: RINK_PAD + 5 }), 'player');
  assert.equal(checkGoalScored({ x: HOCKEY_WIDTH / 2, y: HOCKEY_HEIGHT - RINK_PAD - 5 }), 'ai');
  assert.equal(checkGoalScored({ x: 40, y: RINK_PAD + 5 }), null);
  assert.ok(computeGoalScore(2, 5, true) > computeGoalScore(1, 0, false));
});
