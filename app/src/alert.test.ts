import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decideWaterAlert, normalizeServerUrl, type Sensor } from './alert.ts';

const moisture = (status: Sensor['status']): Sensor[] => [
  { id: 1, key: 'moisture', name: 'Bodemvocht', unit: '%', threshold: 30, value: 20, measured_at: null, status, status_text: '' },
];

test('meldt een droge periode precies een keer', () => {
  let notified = false;
  const sent = (['ok', 'alert', 'alert', 'offline', 'alert', 'ok', 'alert'] as const).map((status) => {
    const result = decideWaterAlert(moisture(status), notified);
    notified = result.notified;
    return result.notify;
  });
  assert.deepEqual(sent, [false, true, false, false, false, false, true]);
});

test('meldt niets zonder vochtsensor of recente meting', () => {
  assert.equal(decideWaterAlert([], false).notify, false);
  assert.equal(decideWaterAlert(moisture('offline'), false).notify, false);
});

test('vult het serveradres aan', () => {
  assert.equal(normalizeServerUrl(' 192.168.4.1:8000/ '), 'http://192.168.4.1:8000');
  assert.equal(normalizeServerUrl('https://demo.example'), 'https://demo.example');
});
