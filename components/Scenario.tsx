"use client";
import { useGame, Spark } from "./shared";
import { useState } from "react";
import { marketSnapshot, money } from "@/lib/market";
export default function Scenario() {
  const { s } = useGame(),
    [key, setKey] = useState(""),
    [tick, setTick] = useState(0);
  const scenario = s.scenarios.find((v) => v.id === key) || s.scenarios[0];
  if (!scenario) return null;
  const c = marketSnapshot(scenario.start + tick, scenario.seed)[0];
  return (
    <details className="panel feature">
      <summary>Replay a market scenario</summary>
      <div className="form">
        <p>
          Observe a reproducible, fictional market without changing your trading
          account.
        </p>
        <label>
          Scenario
          <select
            value={scenario.id}
            onChange={(e) => {
              setKey(e.target.value);
              setTick(0);
            }}
          >
            {s.scenarios.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name}
              </option>
            ))}
          </select>
        </label>
        <p>{scenario.lesson}</p>
        <label>
          Simulator minute · {tick}
          <input
            type="range"
            min="0"
            max="180"
            value={tick}
            onChange={(e) => setTick(Number(e.target.value))}
          />
        </label>
        <b>
          {c.name} · {money(c.price, 2)}
        </b>
        <div className="equity">
          <Spark values={c.bars.map((b) => b.close)} />
        </div>
      </div>
    </details>
  );
}
