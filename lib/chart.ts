// Where each reading of one vital sign goes on its small chart.
export type Plot = {
  points: { x: number; y: number; value: number; at: string; over: boolean }[];
  limits: { y: number; value: number }[];
};

export function plot(
  readings: { at: string; value?: number }[],
  limit: { min?: number; max?: number },
  { width, height, pad }: { width: number; height: number; pad: number },
): Plot | null {
  const found = readings
    .flatMap((r) => (r.value === undefined ? [] : [{ at: r.at, value: r.value, time: Date.parse(r.at) }]))
    .sort((a, b) => a.time - b.time);
  if (found.length < 2) return null;

  const marks = [limit.max, limit.min].filter((v): v is number => v !== undefined);
  const values = [...found.map((f) => f.value), ...marks];
  const margin = (Math.max(...values) - Math.min(...values)) * 0.1 || 1;
  const low = Math.min(...values) - margin;
  const high = Math.max(...values) + margin;
  const first = found[0].time;
  const span = found[found.length - 1].time - first;
  const y = (v: number) => pad + ((high - v) / (high - low)) * (height - 2 * pad);

  return {
    points: found.map(({ at, value, time }) => ({
      x: span ? pad + ((time - first) / span) * (width - 2 * pad) : width / 2,
      y: y(value), value, at,
      over: (limit.max !== undefined && value > limit.max) || (limit.min !== undefined && value < limit.min),
    })),
    limits: marks.map((value) => ({ y: y(value), value })),
  };
}
