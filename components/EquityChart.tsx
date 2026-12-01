"use client";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { money } from "@/lib/market";
export default function EquityChart({ values }: { values: number[] }) {
  const data = values.map((value, i) => ({
    minute: i - values.length + 1,
    value,
  }));
  return (
    <figure
      aria-label={
        "Virtual portfolio over the last 96 simulator minutes, starting at " +
        money(values[0], 2) +
        " and ending at " +
        money(values.at(-1)!, 2)
      }
    >
      <div style={{ height: 176, minWidth: 0 }}>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart
            data={data}
            margin={{ left: 2, right: 10, top: 10, bottom: 0 }}
          >
            <CartesianGrid
              vertical={false}
              stroke="var(--line)"
              strokeDasharray="3 5"
            />
            <XAxis
              dataKey="minute"
              tick={{ fill: "var(--muted)", fontSize: 10 }}
              tickLine={false}
              axisLine={false}
              ticks={[-90, -60, -30, 0]}
            />
            <YAxis
              width={73}
              domain={[
                (v: number) => Math.floor(v * 0.999),
                (v: number) => Math.ceil(v * 1.001),
              ]}
              tickFormatter={(v) => money(v)}
              tick={{ fill: "var(--muted)", fontSize: 10 }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              formatter={(value) => [money(Number(value), 2), "Virtual equity"]}
              labelFormatter={(label) =>
                Math.abs(Number(label)) + " simulator minutes ago"
              }
              contentStyle={{
                background: "var(--panel)",
                color: "var(--text)",
                border: "1px solid var(--line)",
              }}
            />
            <Area
              isAnimationActive={false}
              dataKey="value"
              stroke="var(--mint)"
              strokeWidth={2}
              fill="var(--mint)"
              fillOpacity={0.12}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </figure>
  );
}
