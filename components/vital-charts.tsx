// One small chart per vital sign, with the care team's limits drawn across it.
import { plot } from "@/lib/chart";
import { dateTime } from "@/lib/format";
import { VITALS, type VitalKey } from "@/lib/vital-signs";
import type { Limits, VitalRow } from "@/lib/vitals";

const size = { width: 340, height: 120, pad: 14 };

export function VitalCharts({ rows, limits }: { rows: VitalRow[]; limits: Limits }) {
  const charts = (Object.keys(VITALS) as VitalKey[]).flatMap((key) => {
    const chart = plot(rows.map((r) => ({ at: r.at, value: r.readings[key] })), limits[key] ?? {}, size);
    return chart ? [{ key, chart, ...VITALS[key] }] : [];
  });
  if (!charts.length) return <p className="text-muted">A chart appears once something has been measured twice.</p>;

  return (
    <ul className="grid gap-4">
      {charts.map(({ key, label, unit, chart }) => {
        const last = chart.points[chart.points.length - 1];
        const over = chart.points.filter((p) => p.over).length;
        return (
          <li key={key}>
            <p className="flex flex-wrap items-baseline justify-between gap-x-3">
              <span className="font-extrabold">{label}</span>
              <span className="text-small text-muted">Latest {last.value} {unit}{over > 0 && `, ${over} past a limit`}</span>
            </p>
            <svg viewBox={`0 0 ${size.width} ${size.height}`} className="w-full" role="img"
              aria-label={`${label}: ${chart.points.map((p) => p.value).join(", ")} ${unit}`}>
              {chart.limits.map((l) => (
                <g key={l.value}>
                  <line x1={0} x2={size.width} y1={l.y} y2={l.y} stroke="var(--color-amber)" strokeWidth={1.5} strokeDasharray="6 4" />
                  <text x={0} y={l.y - 4} fill="var(--color-muted)" fontSize={11}>Limit {l.value}</text>
                </g>
              ))}
              <polyline points={chart.points.map((p) => `${p.x},${p.y}`).join(" ")} fill="none" stroke="var(--color-berry)" strokeWidth={2} strokeLinejoin="round" />
              {chart.points.map((p) => (
                <circle key={p.at} cx={p.x} cy={p.y} r={p.over ? 7 : 4} fill={p.over ? "var(--color-amber)" : "var(--color-berry)"} stroke="white" strokeWidth={2}>
                  <title>{`${p.value} ${unit}, ${dateTime(p.at)}${p.over ? ", past a limit" : ""}`}</title>
                </circle>
              ))}
            </svg>
            <p className="flex justify-between text-small text-muted"><span>{dateTime(chart.points[0].at)}</span><span>{dateTime(last.at)}</span></p>
          </li>
        );
      })}
    </ul>
  );
}
