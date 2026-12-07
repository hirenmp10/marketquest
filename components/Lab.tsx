"use client";
import { useState } from "react";
import { FlaskConical, Check } from "lucide-react";
import { useGame, PageHead, Chip } from "./shared";
import { calculators, calculate } from "@/lib/finance";
import Expenses from "./Expenses";
export default function Lab() {
  const { s, cmd, notify } = useGame();
  const [index, setIndex] = useState(() =>
      typeof window === "undefined"
        ? 0
        : Math.max(
            0,
            calculators.findIndex(
              (c) => c.name === sessionStorage.getItem("mq-lab"),
            ),
          ),
    ),
    c = calculators[index];
  const initial = (i: number) =>
    JSON.parse(
      s.plans.find((p) => p.tool === calculators[i].name)?.inputs ||
        JSON.stringify(calculators[i].defaults),
    ) as number[];
  const [v, setV] = useState(() => initial(index).map(String)),
    result = v.some((x) => !x.trim()) ? null : calculate(c, v.map(Number));
  return (
    <>
      <PageHead
        eyebrow="PERSONAL FINANCE"
        title="Finance lab"
        sub="Experiment with everyday money decisions using hypothetical amounts."
      />
      <div className="lab-layout">
        <section className="panel tool-list">
          {calculators.map((tool, i) => (
            <button
              className={i === index ? "selected" : ""}
              data-tour-anchor={i === 0 ? "calculators" : undefined}
              key={tool.name}
              onClick={() => {
                setIndex(i);
                setV(initial(i).map(String));
              }}
            >
              <FlaskConical size={16} />
              {tool.name}
            </button>
          ))}
        </section>
        <section className="panel feature form">
          <Chip>Interactive exercise</Chip>
          <h2>{c.name}</h2>
          {c.fields.map((f, j) => (
            <label key={f}>
              {f}
              <input
                type="number"
                min={f === "Months" ? 1 : 0}
                step={f === "Months" ? 1 : "any"}
                value={v[j]}
                onChange={(e) =>
                  setV(v.map((n, k) => (k === j ? e.target.value : n)))
                }
              />
            </label>
          ))}
          <div className="calc-answer" aria-live="polite">
            <small>PROJECTED RESULT</small>
            <strong>
              {result === null
                ? "Check inputs"
                : result.toLocaleString("en-IN", { maximumFractionDigits: 2 })}
            </strong>
            <span>{c.unit}</span>
          </div>
          <p>{c.note}</p>
          <button
            className="primary"
            disabled={result === null}
            onClick={async () => {
              if (await cmd("plan", { tool: c.name, values: v.map(Number) }))
                notify("Scenario saved");
            }}
          >
            Save scenario
            <Check size={16} />
          </button>
        </section>
      </div>
      <Expenses />
    </>
  );
}
