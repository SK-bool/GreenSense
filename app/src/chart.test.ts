import assert from 'node:assert/strict';
import { test } from 'node:test';
import { linePath, nearestPoint, scale, timeTicks, valueTicks, type Point } from './chart.ts';

test('verticale as omvat alle waarden met ronde stappen', () => {
  assert.deepEqual(valueTicks(19, 26.6), [15, 20, 25, 30]);
  assert.deepEqual(valueTicks(0, 1000), [0, 500, 1000]);
  for (const [min, max] of [[30, 30], [0, 0], [-3, 2.5], [28.1, 61.9]]) {
    const ticks = valueTicks(min, max);
    assert.ok(ticks[0] <= min && ticks.at(-1)! >= max && ticks.length >= 2 && ticks.length <= 6);
  }
});

test('horizontale as gebruikt ronde kloktijden binnen de periode', () => {
  const to = new Date(2026, 5, 10, 14, 7).getTime();
  const hours = timeTicks(to - 24 * 3600e3, to, '24u').map((t) => new Date(t).getHours());
  assert.deepEqual(hours, [18, 0, 6, 12]);
  assert.equal(timeTicks(to - 3600e3, to, '1u').length, 4);
});

test('punten komen op de juiste plek', () => {
  const points: Point[] = [[0, 0], [50, 10], [100, 5]];
  assert.equal(linePath(points, (t) => t, (v) => scale(v, 0, 10, 100, 0)), 'M0.0 100.0L50.0 0.0L100.0 50.0');
  assert.deepEqual(nearestPoint(points, 70), [50, 10]);
  assert.equal(nearestPoint([], 70), null);
});
