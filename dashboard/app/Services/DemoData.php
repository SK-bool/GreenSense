<?php

namespace App\Services;

use App\Models\Meting;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use RuntimeException;

/** Middleware die in demomodus de database aanvult met gesimuleerde metingen. */
class DemoData
{
    private const HISTORY = 7 * 86400;

    private const HISTORY_STEP = 600;

    private const LIVE_STEP = 60;

    public function handle(Request $request, Closure $next): mixed
    {
        if (config('greensense.demo')) {
            $this->refresh();
        }

        return $next($request);
    }

    private function refresh(): void
    {
        // Demomodus ruimt oude rijen op. Dat mag nooit op de echte database van de broeikas.
        if (DB::connection()->getDriverName() !== 'sqlite') {
            throw new RuntimeException('GREENSENSE_DEMO werkt alleen met DB_CONNECTION=sqlite.');
        }

        // Is een andere aanvraag al bezig, dan is wachten niet nodig.
        Cache::lock('greensense-demo', 30)->get(fn () => $this->fill());
    }

    private function fill(): void
    {
        $now = now()->getTimestamp();
        $latest = Meting::latest('meetdatum')->first()?->meetdatum->getTimestamp() ?? 0;
        $rows = [];

        $start = max($latest + 1, $now - self::HISTORY);
        for ($t = $this->align($start, self::HISTORY_STEP); $t < $now - 3600; $t += self::HISTORY_STEP) {
            array_push($rows, ...$this->rowsAt($t));
        }
        for ($t = $this->align(max($start, $now - 3600), self::LIVE_STEP); $t <= $now; $t += self::LIVE_STEP) {
            array_push($rows, ...$this->rowsAt($t));
        }
        if (! $rows) {
            return;
        }

        DB::transaction(function () use ($rows, $now) {
            foreach (array_chunk($rows, 300) as $chunk) {
                Meting::insert($chunk);
            }
            Meting::where('meetdatum', '<', now()->setTimestamp($now - self::HISTORY))->delete();
        });
    }

    private function align(int $time, int $step): int
    {
        return (int) ceil($time / $step) * $step;
    }

    private function rowsAt(int $time): array
    {
        $date = now()->setTimestamp($time);
        $hour = $date->hour + $date->minute / 60;
        $day = max(0, sin(($hour - 6) / 12 * M_PI)); // 0 's nachts, 1 om 12 uur
        $noise = fn (int $seed, float $size) => (crc32("$time-$seed") % 1000 / 500 - 1) * $size;

        // Elke 5 uur zakt het vocht van 62% tot onder de drempel, daarna geeft de pomp water.
        $moisture = 62 - 35 * fmod($time, 18000) / 18000;

        return array_map(fn (int $id, float $value) => [
            'sensor_id' => $id,
            'meetwaarde' => round($value, 2),
            'meetdatum' => $date->toDateTimeString(),
        ], [0, 1, 2], [
            19 + 7.5 * $day + $noise(0, 0.3),
            $moisture + $noise(1, 0.4),
            max(0, 120 + 900 * $day + $noise(2, 25)),
        ]);
    }
}
