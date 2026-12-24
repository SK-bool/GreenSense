import AsyncStorage from '@react-native-async-storage/async-storage';
import * as BackgroundTask from 'expo-background-task';
import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import { decideWaterAlert, type Sensor } from './alert';
import type { Range, SeriesResponse } from './chart';

const TASK = 'greensense-water-check';
const CHANNEL = 'water';
const SERVER_KEY = 'server';
const NOTIFIED_KEY = 'waterNotified';
export const DEFAULT_SERVER = 'http://192.168.4.1:8000';

export const getServer = async () => (await AsyncStorage.getItem(SERVER_KEY)) ?? DEFAULT_SERVER;

export async function setServer(url: string) {
  await AsyncStorage.multiSet([[SERVER_KEY, url], [NOTIFIED_KEY, 'false']]);
}

async function getJson(path: string) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(`${await getServer()}${path}`, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.json();
  } finally {
    clearTimeout(timeout);
  }
}

async function fetchSensors(): Promise<Sensor[]> {
  const { sensors } = await getJson('/api/status');
  if (!Array.isArray(sensors)) throw new Error('Onverwacht antwoord');
  return sensors;
}

export async function fetchSeries(range: Range): Promise<SeriesResponse> {
  const data = await getJson(`/api/series?range=${range}`);
  if (!data.series || !data.stats) throw new Error('Onverwacht antwoord');
  return data;
}

/** Haalt de metingen op en stuurt een melding als de grond net te droog is geworden. */
export async function checkGreenhouse(): Promise<Sensor[]> {
  const sensors = await fetchSensors();
  const before = (await AsyncStorage.getItem(NOTIFIED_KEY)) === 'true';
  const { notify, notified, moisture } = decideWaterAlert(sensors, before);

  if (notify && moisture) {
    // Zonder toestemming niets onthouden, zodat de melding alsnog komt na het aanzetten.
    if (!(await Notifications.getPermissionsAsync()).granted) return sensors;
    await Notifications.scheduleNotificationAsync({
      content: {
        title: 'Te weinig water',
        body: `Het bodemvocht is ${Math.round(moisture.value ?? 0)}%. De grens is ${moisture.threshold}%.`,
      },
      trigger: { channelId: CHANNEL },
    });
  }
  if (notified !== before) await AsyncStorage.setItem(NOTIFIED_KEY, String(notified));
  return sensors;
}

// Moet buiten een component staan: het systeem start de taak ook zonder scherm.
TaskManager.defineTask(TASK, async () => {
  try {
    await checkGreenhouse();
    return BackgroundTask.BackgroundTaskResult.Success;
  } catch {
    return BackgroundTask.BackgroundTaskResult.Failed;
  }
});

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

/** Vraagt toestemming en start de controle op de achtergrond. Geeft terug of meldingen aan staan. */
export async function enableAlerts(): Promise<boolean> {
  // Android toont de toestemmingsvraag pas als er een kanaal bestaat.
  await Notifications.setNotificationChannelAsync(CHANNEL, {
    name: 'Te weinig water',
    importance: Notifications.AndroidImportance.HIGH,
  });
  if (!(await Notifications.requestPermissionsAsync()).granted) return false;
  await BackgroundTask.registerTaskAsync(TASK, { minimumInterval: 15 });
  return true;
}
