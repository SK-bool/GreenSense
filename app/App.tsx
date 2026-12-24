import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AppState, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { normalizeServerUrl, type Sensor } from './src/alert';
import { RANGES, type Range, type SeriesResponse } from './src/chart';
import { checkGreenhouse, enableAlerts, fetchSeries, getServer, setServer } from './src/monitor';
import { SensorChart } from './src/SensorChart';
import { ALERT, BRAND, formatNumber, shared, useColors } from './src/theme';

const REFRESH_MS = 10000;
const CHART_REFRESH_MS = 60000;
const ICONS = { ok: '✓', alert: '!', offline: '?' };
const ICON_COLORS = { ok: '#008a17', alert: ALERT, offline: '#6d746c' };
const TABS = ['Overzicht', 'Grafieken', 'Instellingen'] as const;

type ChartData = SeriesResponse & { range: Range; now: number };

/** Voert de taak direct uit en daarna steeds opnieuw, zolang de app in beeld is. */
function usePolling(task: () => Promise<void>, interval: number, enabled = true) {
  useEffect(() => {
    if (!enabled) return;
    task();
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') task();
    }, interval);
    return () => clearInterval(timer);
  }, [task, interval, enabled]);
}

export default function App() {
  const colors = useColors();
  const [tab, setTab] = useState<(typeof TABS)[number]>('Overzicht');
  const [sensors, setSensors] = useState<Sensor[]>([]);
  const [range, setRange] = useState<Range>('24u');
  const [chart, setChart] = useState<ChartData | null>(null);
  const latestRange = useRef(range);
  const [address, setAddress] = useState('');
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [alertsOn, setAlertsOn] = useState<boolean | null>(null);

  const refresh = useCallback(async () => {
    try {
      setSensors(await checkGreenhouse());
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);

  const refreshCharts = useCallback(async () => {
    try {
      latestRange.current = range;
      const data = await fetchSeries(range);
      // Ondertussen kan een andere periode gekozen zijn.
      if (latestRange.current === range) setChart({ ...data, range, now: Date.now() });
    } catch {
      setFailed(true);
    }
  }, [range]);

  const requestAlerts = useCallback(
    () => enableAlerts().then(setAlertsOn, () => setAlertsOn(false)),
    [],
  );

  useEffect(() => {
    getServer().then(setAddress);
    requestAlerts();
  }, [requestAlerts]);
  usePolling(refresh, REFRESH_MS);
  usePolling(refreshCharts, CHART_REFRESH_MS, tab === 'Grafieken');

  const saveAddress = async () => {
    const url = normalizeServerUrl(address);
    setAddress(url);
    setSensors([]);
    setChart(null);
    await setServer(url);
    await refresh();
  };

  const pull = async () => {
    setRefreshing(true);
    await Promise.all(tab === 'Grafieken' ? [refresh(), refreshCharts()] : [refresh()]);
    setRefreshing(false);
  };

  const card = [shared.card, { backgroundColor: colors.surface, borderColor: colors.line }];
  const text = { color: colors.text };
  const muted = { color: colors.muted };

  return (
    <SafeAreaProvider>
      <SafeAreaView style={[styles.page, { backgroundColor: colors.page }]}>
        <StatusBar style="auto" />
        <ScrollView
          style={styles.page}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={pull} />}
        >
          <Text accessibilityRole="header" style={[styles.title, text]}>GreenSense</Text>

          {failed && (
            <Text accessibilityRole="alert" style={[card, text]}>
              Geen verbinding met de broeikas. Controleer het adres bij Instellingen en of je op hetzelfde wifi-netwerk zit.
            </Text>
          )}

          {tab === 'Overzicht' && sensors.map((sensor) => (
            <View key={sensor.id} style={[card, sensor.status === 'alert' && styles.alert]}>
              <Text style={muted}>{sensor.name}</Text>
              <Text style={[styles.value, text]}>
                {sensor.value === null ? '–' : formatNumber(sensor.value)}
                <Text style={[styles.unit, muted]}> {sensor.unit}</Text>
              </Text>
              <View style={styles.row}>
                <Text style={[styles.icon, { backgroundColor: ICON_COLORS[sensor.status] }]}>{ICONS[sensor.status]}</Text>
                <Text style={text}>{sensor.status_text}</Text>
              </View>
              {sensor.measured_at && (
                <Text style={muted}>Gemeten op {new Date(sensor.measured_at).toLocaleString('nl-NL')}</Text>
              )}
            </View>
          ))}

          {tab === 'Grafieken' && (
            <>
              <View style={styles.row}>
                {(Object.keys(RANGES) as Range[]).map((option) => (
                  <Choice key={option} label={option} selected={option === range} onPress={() => setRange(option)} />
                ))}
              </View>
              {chart && sensors.map((sensor) => (
                <SensorChart
                  key={sensor.id}
                  sensor={sensor}
                  points={chart.series[sensor.id] ?? []}
                  stats={chart.stats[sensor.id] ?? null}
                  range={chart.range}
                  now={chart.now}
                />
              ))}
            </>
          )}

          {tab === 'Instellingen' && (
            <>
              <View style={card}>
                <Text style={[shared.heading, text]}>Meldingen</Text>
                <Text style={muted}>
                  {alertsOn === false
                    ? 'Meldingen staan uit. Geef toestemming, eventueel via de instellingen van je telefoon.'
                    : 'Je krijgt een melding zodra de grond te droog is.'}
                </Text>
                {alertsOn === false && <Button label="Meldingen aanzetten" onPress={requestAlerts} />}
              </View>
              <View style={card}>
                <Text style={[shared.heading, text]}>Adres van het dashboard</Text>
                <TextInput
                  accessibilityLabel="Adres van het dashboard"
                  style={[styles.input, text, { borderColor: colors.muted }]}
                  value={address}
                  onChangeText={setAddress}
                  onSubmitEditing={saveAddress}
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="url"
                />
                <Button label="Opslaan" onPress={saveAddress} />
              </View>
            </>
          )}
        </ScrollView>

        <View accessibilityRole="tablist" style={[styles.tabs, { backgroundColor: colors.surface, borderColor: colors.line }]}>
          {TABS.map((name) => (
            <Pressable
              key={name}
              accessibilityRole="tab"
              accessibilityState={{ selected: name === tab }}
              onPress={() => setTab(name)}
              style={[styles.tab, name === tab && { borderColor: colors.text }]}
            >
              <Text style={name === tab ? [shared.heading, text] : [styles.tabText, muted]}>{name}</Text>
            </Pressable>
          ))}
        </View>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

function Choice({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  const colors = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.choice, { borderColor: selected ? BRAND : colors.muted }, selected && styles.chosen]}
    >
      <Text style={{ color: selected ? '#ffffff' : colors.text }}>{label}</Text>
    </Pressable>
  );
}

function Button({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
      <Text style={styles.buttonText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  content: { padding: 16, gap: 12 },
  title: { fontSize: 28, fontWeight: '700' },
  alert: { borderColor: ALERT },
  value: { fontSize: 34, fontWeight: '700' },
  unit: { fontSize: 16, fontWeight: '400' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  icon: { width: 22, height: 22, borderRadius: 11, overflow: 'hidden', textAlign: 'center', lineHeight: 22, color: '#ffffff', fontWeight: '700' },
  input: { borderWidth: 1, borderRadius: 6, paddingHorizontal: 12, minHeight: 44, fontSize: 16 },
  button: { backgroundColor: BRAND, borderRadius: 6, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.8 },
  buttonText: { color: '#ffffff', fontSize: 16, fontWeight: '600' },
  choice: { borderWidth: 1, borderRadius: 6, minWidth: 56, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  chosen: { backgroundColor: BRAND },
  tabs: { flexDirection: 'row', borderTopWidth: 1 },
  tab: { flex: 1, minHeight: 52, alignItems: 'center', justifyContent: 'center', borderTopWidth: 2, borderColor: 'transparent' },
  tabText: { fontSize: 16 },
});
