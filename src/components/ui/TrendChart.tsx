import { formatNumber } from "@/lib/money";

export function TrendChart({
  points,
  metric = "clicks",
  kind = "bar",
}: {
  points: { date: string; clicks: number; conversions: number; earnings?: number }[];
  metric?: "clicks" | "conversions" | "earnings";
  kind?: "bar" | "line";
}) {
  if (!points.length) return <div className="text-sm text-text-secondary py-10 text-center">No chart data yet.</div>;
  const values = points.map((p) => Number(p[metric] ?? 0));
  const max = Math.max(1, ...values);
  const width = 720;
  const height = 180;
  const pad = 22;
  const barWidth = Math.max(2, (width - pad * 2) / points.length - 4);
  const step = (width - pad * 2) / Math.max(1, points.length - 1);

  let line = "";
  if (kind === "line") {
    line = points
      .map((p, i) => {
        const x = pad + i * step;
        const y = height - pad - (Number(p[metric] ?? 0) / max) * (height - pad * 2);
        return `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(" ");
  }

  return (
    <div className="w-full overflow-hidden">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-44" role="img" aria-label={`${metric} trend`}>
        <line x1={pad} y1={height - pad} x2={width - pad} y2={height - pad} stroke="#e5e5ea" />
        {kind === "bar"
          ? points.map((p, i) => {
              const value = Number(p[metric] ?? 0);
              const h = (value / max) * (height - pad * 2);
              return (
                <rect
                  key={p.date}
                  x={pad + i * (barWidth + 4)}
                  y={height - pad - h}
                  width={barWidth}
                  height={Math.max(0, h)}
                  rx={3}
                  fill="#0071e3"
                  opacity={0.85}
                >
                  <title>{`${p.date}: ${formatNumber(value)}`}</title>
                </rect>
              );
            })
          : (
            <>
              <path d={line} fill="none" stroke="#0071e3" strokeWidth={2.5} />
              {points.map((p, i) => {
                const x = pad + i * step;
                const y = height - pad - (Number(p[metric] ?? 0) / max) * (height - pad * 2);
                return <circle key={p.date} cx={x} cy={y} r={3} fill="#0071e3" />;
              })}
            </>
          )}
        <text x={pad} y={12} fontSize="10" fill="#86868b">{formatNumber(max)}</text>
        <text x={width - pad - 80} y={height - 4} fontSize="10" fill="#86868b">{points[points.length - 1]?.date}</text>
      </svg>
    </div>
  );
}
