"use client";
import { useState } from "react";
import { useGame, Spark } from "./shared";
import { money, orderBook, type Quote } from "@/lib/market";
import { lessonLevels, levelForScore } from "@/lib/learning";
import type { Replay } from "@/lib/replay";

export default function Scenario({ company }: { company: Quote }) {
  const { s, cmd, busy, go } = useGame();
  const [index, setIndex] = useState(0);
  const [run, setRun] = useState<Replay>();
  const [reason, setReason] = useState("");
  const [reflection, setReflection] = useState("");
  const [minute, setMinute] = useState(95);
  const [qty, setQty] = useState(1);
  const [level, setLevel] = useState(() =>
    levelForScore(s.mastery.find((m) => m.objective === "8-3")?.score ?? 0),
  );
  const [cursor, setCursor] = useState<string>();
  const [saved, setSaved] = useState<number[]>([]);
  const [caseId, setCaseId] = useState(s.scenarios[0]?.id);
  const bar = company.bars[minute];
  const quote = orderBook(bar, qty, s.tradingCosts.slippage);
  const high = Math.max(
    ...company.bars.slice(0, minute + 1).map((b) => b.close),
  );
  const y = (price: number) =>
    15 + (115 * (bar.high - price)) / (bar.high - bar.low || 1);
  async function advance(decision?: string) {
    const response = await cmd<Replay>(
      "replay",
      decision && run
        ? { prior: run.prior, signature: run.signature, decision, reason }
        : { index },
    );
    if (!response) return;
    setRun(response.result);
    setReflection(decision ? reason : "");
    setReason("");
  }
  return (
    <>
      <details className="panel feature">
        <summary>Market Learning Lab</summary>
        <div className="form">
          <label>
            Explanation level
            <select
              value={level}
              onChange={(e) => setLevel(lessonLevels[e.target.selectedIndex])}
            >
              {lessonLevels.map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
          </label>
          <label>
            Fictional minute · {minute + 1} of 96
            <input
              type="range"
              min="0"
              max="95"
              value={minute}
              onChange={(e) => setMinute(Number(e.target.value))}
            />
          </label>
          <div className="market-demo">
            <svg
              viewBox="0 0 80 145"
              width="80"
              height="145"
              aria-label="Fictional candle with high and low wicks"
              role="img"
            >
              <path d="M40 15 V130" stroke="currentColor" strokeWidth="2" />
              <rect
                x="20"
                y={y(Math.max(bar.open, bar.close))}
                width="40"
                height={Math.max(2, Math.abs(y(bar.open) - y(bar.close)))}
                fill={bar.close >= bar.open ? "var(--mint)" : "var(--salmon)"}
              />
            </svg>
            <p>
              High {money(bar.high, 2)}
              <br />
              Open {money(bar.open, 2)} → Close {money(bar.close, 2)}
              <br />
              Low {money(bar.low, 2)}
              <br />
              Volume {bar.volume} shares
            </p>
          </div>
          <p>
            The body connects opening and closing prices. The wicks show the
            extremes. Volume counts shares traded, including both rising and
            falling minutes.
          </p>
          <label>
            Illustrative order · {qty} shares
            <input
              type="range"
              min="1"
              max="150"
              value={qty}
              onChange={(e) => setQty(Number(e.target.value))}
            />
          </label>
          <p>
            Bid {money(quote.bid, 2)} · Ask {money(quote.ask, 2)} · Estimated
            buy {money(quote.buy, 2)} per share before fees. Increase size to
            see slippage in thin liquidity. A market order seeks execution. A
            buy limit caps the price and may never fill.
          </p>
          {level !== "Foundation" && (
            <p>
              Drawdown from the highest close so far is{" "}
              {((1 - bar.close / high) * 100).toFixed(2)}%. Volatility measures
              variation in returns. Holding companies exposed to different risks
              can reduce concentration, yet a broad shock can hit them together.
            </p>
          )}
          {(level === "Mastery" || level === "Expert") && (
            <p>
              Compare sales, operating profit, debt and cash flow in simulated
              financials. Valuation depends on expected future cash flows. How
              might a higher discount rate offset rising profit?
            </p>
          )}
          {level === "Expert" && (
            <p>
              Test a second explanation for the same move. Was a good result
              already priced in? Could crowd optimism, liquidity or sector
              exposure explain the gap? Which evidence would change your view?
            </p>
          )}
          <p>
            Charts describe past trades. A familiar shape cannot establish cause
            or guarantee a future return.
          </p>
          <div className="lesson-adapt">
            {[
              ["8-3", "Read candles"],
              ["7-5", "Check valuation"],
              ["9-1", "Check diversification"],
              ["9-5", "Recognize bias"],
            ].map(([id, title]) => (
              <button
                key={id}
                className="secondary"
                onClick={() => {
                  sessionStorage.setItem("mq-open-objective", id);
                  go("learn");
                }}
              >
                {title}
              </button>
            ))}
          </div>
        </div>
      </details>
      <details className="panel feature">
        <summary>Market Replay</summary>
        <div className="form">
          <p>
            Six fictional decisions. Time pauses between choices. Start with
            ₹1,000 and two shares. This practice account is separate from your
            wallet and earns no trading XP.
          </p>
          <label>
            Replay scenario
            <select
              disabled={busy}
              value={index}
              onChange={(e) => {
                setIndex(Number(e.target.value));
                setRun(undefined);
                setReason("");
              }}
            >
              {s.replayNames.map((name, i) => (
                <option value={i} key={name}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <button
            disabled={busy}
            className="secondary"
            onClick={() => void advance()}
          >
            {run ? "Restart replay" : "Start replay"}
          </button>
          {run && (
            <>
              <p>{run.brief}</p>
              <b>
                Decision {run.prior.step} of 6 · Fictional quote{" "}
                {money(run.price, 2)}
              </b>
              {run.prior.prices.length > 1 && (
                <div className="equity">
                  <small>Fictional replay value · cash plus shares</small>
                  <Spark values={run.prior.values} />
                </div>
              )}
              <p>
                Cash {money(run.prior.cash, 2)} · Shares {run.prior.qty} · Total{" "}
                {money(run.equity, 2)}
                <br />
                Bid {money(run.bid, 2)} · Ask {money(run.ask, 2)}
                <br />
                Buy at {money(run.buy, 2)} or sell at {money(run.sell, 2)}{" "}
                including slippage, plus a 0.1% fee rounded up to the next
                paise.
              </p>
              {reflection && (
                <blockquote>Your reasoning · {reflection}</blockquote>
              )}
              <p role="status">{run.outcome}</p>
              {run.prior.step < 6 ? (
                <>
                  <label>
                    Why make this decision? Give a reason in at least 8
                    characters. Use fictional details only.
                    <textarea
                      value={reason}
                      maxLength={200}
                      onChange={(e) => setReason(e.target.value)}
                    />
                  </label>
                  <div className="lesson-adapt">
                    {["Buy one", "Hold", "Sell one"].map((action) => (
                      <button
                        key={action}
                        className="secondary"
                        disabled={
                          busy ||
                          reason.trim().length < 8 ||
                          (action === "Sell one" && !run.prior.qty)
                        }
                        onClick={() => void advance(action)}
                      >
                        {action}
                      </button>
                    ))}
                  </div>
                </>
              ) : (
                <p>
                  Replay complete. Compare your reasoning with what happened.
                  What risk did you miss? Use an Academy check to demonstrate
                  understanding.
                </p>
              )}
            </>
          )}
        </div>
      </details>
      {s.scenarios.length > 0 && (
        <details className="panel feature">
          <summary>Replay a market scenario</summary>
          <div className="form">
            <label>
              Saved fictional scenario
              <select
                disabled={busy}
                value={caseId}
                onChange={(e) => {
                  setCaseId(e.target.value);
                  setSaved([]);
                }}
              >
                {s.scenarios.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>
            <p>{s.scenarios.find((item) => item.id === caseId)?.lesson}</p>
            <button
              className="secondary"
              disabled={busy || saved.length > 180}
              onClick={async () => {
                const result = await cmd<{ close: number; token: string }>(
                  "scenarioFrame",
                  {
                    token: cursor,
                    id: caseId,
                    minute: saved.length,
                  },
                );
                if (result) {
                  setCursor(result.result.token);
                  setSaved([...saved, result.result.close]);
                }
              }}
            >
              Advance one minute
            </button>
            {saved.length > 0 && (
              <p>Fictional Prism Circuitry · {money(saved.at(-1)!, 2)}</p>
            )}
            {saved.length > 1 && (
              <div className="equity">
                <Spark values={saved} />
              </div>
            )}
            <button className="textlink" onClick={() => setSaved([])}>
              Restart scenario
            </button>
          </div>
        </details>
      )}
    </>
  );
}
