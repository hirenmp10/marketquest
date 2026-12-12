"use client";
import { money, type Candle } from "@/lib/market";
export default function MarketChart({
  bars,
  line,
}: {
  bars: Candle[];
  line: boolean;
}) {
  const hi = Math.max(...bars.map((b) => b.high)),
    lo = Math.min(...bars.map((b) => b.low)),
    range = hi - lo || 1;
  const y = (v: number) => 12 + (143 * (hi - v)) / range;
  const maxVolume = Math.max(1, ...bars.map(bar => bar.volume));
  const w = 560 / bars.length;
  const levels = [0, 1, 2, 3];
  return (
    <figure className="chart">
      <div className="chart-plot">
        <svg
          viewBox="0 0 560 203"
          preserveAspectRatio="none"
          role="img"
          aria-label={
            "Simulated " +
            (line ? "line" : "candlestick") +
            " and volume chart from " +
            money(bars[0].open, 2) +
            " to " +
            money(bars.at(-1)!.close, 2)
          }
        >
          {levels.map((n) => (
            <path
              key={n}
              d={"M0 " + (12 + (143 * n) / 3) + "h560"}
              stroke="var(--line)"
              strokeDasharray="3 5"
            />
          ))}
          {bars.map((b, i) => {
            const color = b.close >= b.open ? "var(--mint)" : "var(--salmon)",
              x = w * (i + 0.5);
            return (
              <g key={b.tick}>
                {!line && (
                  <>
                    <path
                      stroke={color}
                      d={"M" + x + "," + y(b.high) + "V" + y(b.low)}
                    />
                    <rect
                      x={x - w * 0.33}
                      y={Math.min(y(b.close), y(b.open))}
                      width={w * 0.66}
                      height={Math.max(1, Math.abs(y(b.close) - y(b.open)))}
                      fill={color}
                    />
                  </>
                )}
                <rect
                  x={x - w * 0.32}
                  y={200 - 36 * b.volume / maxVolume}
                  width={w * 0.64}
                  height={36 * b.volume / maxVolume}
                  fill={color}
                  opacity=".35"
                />
              </g>
            );
          })}
          {line && (
            <polyline
              points={bars
                .map((b, i) => w * (i + 0.5) + "," + y(b.close))
                .join(" ")}
              fill="none"
              stroke="var(--mint)"
              strokeWidth="2"
            />
          )}
        </svg>
        <div className="chart-axis" aria-hidden="true">
          {levels.map((n) => <span key={n}>{money(hi - (range * n) / 3, 2)}</span>)}
        </div>
      </div>
      <figcaption>
        Fictional prices · One bar per simulator minute · lower bars show trading volume
      </figcaption>
    </figure>
  );
}
