import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, ReferenceLine, Cell } from "recharts";

type Props = { probabilities: number[] };

function colorFor(p: number): string {
  if (p > 0.7) return "#FF3860"; // red
  if (p >= 0.4) return "#FFB800"; // amber
  return "#00C853"; // green
}

export function FrameProbabilityChart({ probabilities }: Props) {
  const data = probabilities.map((p, i) => ({
    frame: i + 1,
    pct: Math.round(p * 1000) / 10,
  }));

  return (
    <div className="rounded-xl border border-[color:var(--border)] p-5" style={{ background: "#161B22" }}>
      <div className="flex items-baseline justify-between mb-3 flex-wrap gap-2">
        <h3 className="font-display font-semibold text-lg">Frame-by-Frame Fake Probability</h3>
        <span className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">
          {probabilities.length} frames · red &gt; 70% · amber 40–70% · green &lt; 40%
        </span>
      </div>
      <ResponsiveContainer width="100%" height={260}>
        <BarChart data={data} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
          <XAxis
            dataKey="frame"
            tick={{ fill: "#8899BB", fontSize: 10 }}
            interval={Math.max(0, Math.floor(data.length / 10) - 1)}
            label={{ value: "Frame", position: "insideBottom", offset: -2, fill: "#8899BB", fontSize: 10 }}
          />
          <YAxis
            tick={{ fill: "#8899BB", fontSize: 10 }}
            domain={[0, 100]}
            tickFormatter={(v) => `${v}%`}
          />
          <Tooltip
            contentStyle={{ background: "#0A192F", border: "1px solid #00D4FF", borderRadius: 8, color: "#F0F4FF", fontSize: 12 }}
            formatter={(v: any) => [`${v}%`, "Fake probability"]}
            labelFormatter={(l) => `Frame ${l}`}
          />
          <ReferenceLine
            y={70}
            stroke="#FF3860"
            strokeDasharray="4 4"
            label={{ value: "Fake threshold (70%)", fill: "#FF3860", fontSize: 10, position: "insideTopRight" }}
          />
          <Bar dataKey="pct" radius={[4, 4, 0, 0]}>
            {data.map((d, i) => (
              <Cell key={i} fill={colorFor(d.pct / 100)} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
