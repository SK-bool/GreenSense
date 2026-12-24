<?php

namespace App\Services;

use App\Models\Meting;

class SensorOverview
{
    /** Aantal punten per grafiek; langere periodes worden per tijdvak gemiddeld. */
    private const POINTS = 120;

    public const RANGES = ['1u' => 1, '24u' => 24, '7d' => 168];

    /** Laatste waarde en status per sensor. */
    public function current(): array
    {
        return array_map(function (int $id, array $sensor) {
            $latest = Meting::where('sensor_id', $id)->latest('meetdatum')->latest('id')->first();

            return [
                'id' => $id,
                'key' => $sensor['key'],
                'name' => $sensor['name'],
                'unit' => $sensor['unit'],
                'threshold' => $sensor['threshold'],
                'value' => $latest?->meetwaarde,
                'measured_at' => $latest?->meetdatum->toIso8601String(),
                ...$this->status($sensor, $latest),
            ];
        }, array_keys(config('greensense.sensors')), config('greensense.sensors'));
    }

    /** Per sensor de meetpunten als [tijd in ms, gemiddelde] en het minimum, gemiddelde en maximum. */
    public function series(string $range): array
    {
        $hours = self::RANGES[$range];
        $from = now()->subHours($hours);
        $bucket = (int) ($hours * 3600 / self::POINTS);
        $sums = [];
        $stats = [];

        $rows = Meting::where('meetdatum', '>=', $from)->orderBy('meetdatum')
            ->toBase()->select('sensor_id', 'meetwaarde', 'meetdatum')->cursor();

        foreach ($rows as $row) {
            $slot = intdiv(strtotime($row->meetdatum), $bucket) * $bucket;
            $value = (float) $row->meetwaarde;
            $sums[$row->sensor_id][$slot][0] = ($sums[$row->sensor_id][$slot][0] ?? 0) + $value;
            $sums[$row->sensor_id][$slot][1] = ($sums[$row->sensor_id][$slot][1] ?? 0) + 1;

            $stats[$row->sensor_id] ??= ['min' => $value, 'max' => $value, 'sum' => 0, 'count' => 0];
            $stats[$row->sensor_id]['min'] = min($stats[$row->sensor_id]['min'], $value);
            $stats[$row->sensor_id]['max'] = max($stats[$row->sensor_id]['max'], $value);
            $stats[$row->sensor_id]['sum'] += $value;
            $stats[$row->sensor_id]['count']++;
        }

        $series = [];
        $summary = [];
        foreach (array_keys(config('greensense.sensors')) as $id) {
            $series[$id] = [];
            foreach ($sums[$id] ?? [] as $slot => [$sum, $count]) {
                $series[$id][] = [$slot * 1000, round($sum / $count, 2)];
            }
            $s = $stats[$id] ?? null;
            $summary[$id] = $s ? ['min' => $s['min'], 'avg' => round($s['sum'] / $s['count'], 2), 'max' => $s['max']] : null;
        }

        return ['series' => $series, 'stats' => $summary];
    }

    private function status(array $sensor, ?Meting $latest): array
    {
        if (! $latest || $latest->meetdatum->lt(now()->subSeconds(config('greensense.offline_after')))) {
            return ['status' => 'offline', 'status_text' => 'Geen recente meting'];
        }

        $alert = $sensor['alert_when'] === 'below'
            ? $latest->meetwaarde < $sensor['threshold']
            : $latest->meetwaarde > $sensor['threshold'];

        return $alert
            ? ['status' => 'alert', 'status_text' => $sensor['alert']]
            : ['status' => 'ok', 'status_text' => 'Goed'];
    }
}
