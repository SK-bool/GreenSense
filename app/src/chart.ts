export const RANGES = { '1u': 1, '24u': 24, '7d': 168 } as const;
export type Range = keyof typeof RANGES;
export type Point = [time: number, value: number];
export type Stats = { min: number; avg: number; max: number };
export type SeriesResponse = {
  series: Record<number, Point[]>;
  stats: Record<number, Stats | null>;
};
export type Box = { left: number; right: number; top: number; bottom: number };

/** Ronde getallen voor de verticale as, van net onder het minimum tot net boven het maximum. */
export function valueTicks(min: number, max: number): number[] {
  const rough = (max - min || 1) / 3;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 5, 10].map((n) => n * power).find((s) => s >= rough)!;
  const first = Math.floor(min / step);
  const last = Math.max(Math.ceil(max / step), first + 1);
  return Array.from({ length: last - first + 1 }, (_, i) => Number(((first + i) * step).toFixed(6)));
}

/** Ronde kloktijden voor de horizontale as. */
export function timeTicks(from: number, to: number, range: Range): number[] {
  const minutes = { '1u': 15, '24u': 360, '7d': 2880 }[range];
  const tick = new Date(from);
  tick.setHours(0, 0, 0, 0);
  const ticks: number[] = [];
  for (; tick.getTime() <= to; tick.setMinutes(tick.getMinutes() + minutes)) {
    if (tick.getTime() >= from) ticks.push(tick.getTime());
  }
  return ticks;
}

export function scale(value: number, from: number, to: number, start: number, end: number): number {
  return start + ((value - from) / (to - from)) * (end - start);
}

/** SVG-pad door alle punten. */
export function linePath(points: Point[], x: (t: number) => number, y: (v: number) => number): string {
  return points.map(([t, v], i) => `${i ? 'L' : 'M'}${x(t).toFixed(1)} ${y(v).toFixed(1)}`).join('');
}

export function nearestPoint(points: Point[], time: number): Point | null {
  return points.reduce<Point | null>(
    (best, point) => (!best || Math.abs(point[0] - time) < Math.abs(best[0] - time) ? point : best),
    null,
  );
}
