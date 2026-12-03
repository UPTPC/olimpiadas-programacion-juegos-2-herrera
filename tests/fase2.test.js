import test from 'node:test';
import assert from 'node:assert/strict';
import { getWaveConfig, pickEnemyArchetype } from '../src/games/plane/logic.js';
import {
  PLAYER_Y,
  checkNearMiss,
  computeRoadSpeed,
  pickTrafficWave
} from '../src/games/car/logic.js';

test('getWaveConfig escala oleada y reduce intervalo de aparición', () => {
  const w1 = getWaveConfig(0);
  const w3 = getWaveConfig(20);
  assert.equal(w1.wave, 1);
  assert.equal(w3.wave, 3);
  assert.ok(w3.spawnIntervalMs < w1.spawnIntervalMs);
  assert.ok(w3.enemySpeedBase > w1.enemySpeedBase);
  assert.equal(pickEnemyArchetype(3, 0.9).kind, 'tank');
});

test('pickTrafficWave siempre deja al menos un carril libre', () => {
  for (let i = 0; i < 20; i++) {
    const wave = pickTrafficWave(500, () => ((i * 37) % 100) / 100);
    assert.ok(wave.obstacleLanes.length >= 1 && wave.obstacleLanes.length <= 2);
    if (wave.coinLane !== null) {
      assert.equal(wave.obstacleLanes.includes(wave.coinLane), false);
    }
  }
});

test('checkNearMiss detecta rebase cercano en carril adyacente una sola vez', () => {
  assert.ok(computeRoadSpeed(10) > computeRoadSpeed(0));
  assert.equal(
    checkNearMiss({ obsY: PLAYER_Y + 60, obsLane: 0, playerLane: 1, alreadyAwarded: false }),
    true
  );
  assert.equal(
    checkNearMiss({ obsY: PLAYER_Y + 60, obsLane: 0, playerLane: 1, alreadyAwarded: true }),
    false
  );
  assert.equal(
    checkNearMiss({ obsY: PLAYER_Y + 60, obsLane: 0, playerLane: 2, alreadyAwarded: false }),
    false
  );
});
