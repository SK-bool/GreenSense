export type Sensor = {
  id: number;
  key: 'temperature' | 'moisture' | 'light';
  name: string;
  unit: string;
  threshold: number;
  value: number | null;
  measured_at: string | null;
  status: 'ok' | 'alert' | 'offline';
  status_text: string;
};

/**
 * Bepaalt of er een melding nodig is. Per droge periode komt er maar een:
 * pas als het vocht weer goed is geweest, kan er een nieuwe volgen.
 */
export function decideWaterAlert(sensors: Sensor[], alreadyNotified: boolean) {
  const moisture = sensors.find((sensor) => sensor.key === 'moisture');

  // Zonder recente meting weten we niets, dus de vorige toestand blijft staan.
  if (!moisture || moisture.status === 'offline') {
    return { notify: false, notified: alreadyNotified, moisture };
  }
  const dry = moisture.status === 'alert';
  return { notify: dry && !alreadyNotified, notified: dry, moisture };
}

/** Maakt van "192.168.4.1:8000/" een volledig adres. */
export function normalizeServerUrl(input: string): string {
  const url = input.trim().replace(/\/+$/, '');
  return /^https?:\/\//i.test(url) ? url : `http://${url}`;
}
