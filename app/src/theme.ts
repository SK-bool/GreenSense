import { StyleSheet, useColorScheme } from 'react-native';

const LIGHT = {
  page: '#f3f6f2', surface: '#ffffff', text: '#191919', muted: '#5d655c', line: '#dfe5dd',
  sensors: { temperature: '#f47230', moisture: '#257de0', light: '#00b894' },
};
const DARK: typeof LIGHT = {
  page: '#101210', surface: '#191919', text: '#efefef', muted: '#a3aaa2', line: '#333833',
  sensors: { temperature: '#e76624', moisture: '#338ced', light: '#00a888' },
};
export const BRAND = '#1d5c36';
export const ALERT = '#dc3c3d';

export const useColors = () => (useColorScheme() === 'dark' ? DARK : LIGHT);

export const formatNumber = (value: number, decimals = 1) => value.toFixed(decimals).replace('.', ',');

export const shared = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 8, padding: 16, gap: 8 },
  heading: { fontSize: 16, fontWeight: '600' },
});
