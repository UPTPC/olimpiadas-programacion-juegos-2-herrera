import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAZE_COLS,
  MAZE_DIRS,
  canWalk,
  choosePursuerDir,
  createMazeGrid,
  wrapCoord
} from '../src/games/maze/logic.js';
import {
  computeReflexPoints,
  computeReflexTiming,
  findTargetInReticle
} from '../src/games/reflex/logic.js';

test('createMazeGrid conecta el 100% de orbes, píldoras y spawns de perseguidores', () => {
  const { walls, orbs, powers, playerSpawn, enemySpawns } = createMazeGrid();
  const seen = new Set([`${playerSpawn.x},${playerSpawn.y}`]);
  const queue = [playerSpawn];

  while (queue.length > 0) {
    const cur = queue.shift();
    for (const d of Object.values(MAZE_DIRS)) {
      if (!canWalk(walls, cur.x + d.x, cur.y + d.y)) continue;
      const w = wrapCoord(cur.x + d.x, cur.y + d.y, MAZE_COLS);
      const key = `${w.x},${w.y}`;
      if (!seen.has(key)) {
        seen.add(key);
        queue.push(w);
      }
    }
  }

  assert.ok(orbs.size > 100);
  assert.equal(powers.size, 4);
  for (const k of orbs) assert.equal(seen.has(k), true, `Orbe inalcanzable: ${k}`);
  for (const k of powers) assert.equal(seen.has(k), true, `Poder inalcanzable: ${k}`);
  for (const e of enemySpawns) {
    assert.equal(seen.has(`${e.x},${e.y}`), true, `Spawn enemigo inalcanzable: ${e.x},${e.y}`);
  }
});

test('choosePursuerDir acerca en modo chase y aleja en modo frightened', () => {
  const { walls } = createMazeGrid();
  const pursuer = { x: 9, y: 3, dir: 'up' };
  const target = { x: 1, y: 3 };

  assert.equal(choosePursuerDir(walls, pursuer, target, false, () => 0.9), 'left');
  assert.equal(choosePursuerDir(walls, pursuer, target, true, () => 0.9), 'right');
});

test('computeReflexTiming acelera ritmo y computeReflexPoints escala con racha', () => {
  const early = computeReflexTiming(0);
  const late = computeReflexTiming(30);
  assert.ok(late.spawnIntervalMs < early.spawnIntervalMs);
  assert.ok(late.targetLifetimeMs < early.targetLifetimeMs);

  assert.deepEqual(computeReflexPoints(1, false), { points: 15, multiplier: 1 });
  assert.deepEqual(computeReflexPoints(6, false), { points: 30, multiplier: 2 });
  assert.deepEqual(computeReflexPoints(6, true), { points: 80, multiplier: 2 });
});

test('findTargetInReticle selecciona el objetivo más cercano dentro del radio de mira', () => {
  const targets = [
    { id: 'far', x: 300, y: 300, hitRadius: 26 },
    { id: 'near', x: 112, y: 105, hitRadius: 26 }
  ];
  assert.equal(findTargetInReticle({ x: 100, y: 100 }, targets)?.id, 'near');
  assert.equal(findTargetInReticle({ x: 500, y: 450 }, targets), null);
});
