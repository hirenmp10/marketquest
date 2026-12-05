"use client";
import { useState } from "react";
import { useGame } from "./shared";
import type { State } from "@/lib/state";
export default function GroupChallenge({ g }: { g: State["groups"][number] }) {
  const { cmd, notify, busy } = useGame(),
    [budget, setBudget] = useState([3000, 1000, 1000]),
    [report, setReport] = useState("");
  const c = g.challenge;
  return (
    <div className="group-tasks">
      <details>
        <summary>Weekly group quiz · {c.total} participants</summary>
        <p>{c.question}</p>
        <div className="answers">
          {c.choices.map((v, i) => (
            <button
              key={v}
              disabled={busy || c.mine !== null}
              onClick={() =>
                cmd("groupTask", { kind: "quiz", league: g.id, choice: i })
              }
            >
              {v}
            </button>
          ))}
        </div>
        {c.reason && (
          <p>
            {c.mine ? "Correct. " : "Review. "}
            {c.reason}
          </p>
        )}
        <small>
          {c.correct} correct out of {c.total} responses · week of {c.week}
        </small>
      </details>
      <details>
        <summary>Collaborative allowance simulation</summary>
        <p>
          Split a hypothetical ₹5,000 among essentials, savings and optional
          expenses. Compare the group average.
        </p>
        <form
          className="form"
          onSubmit={async (e) => {
            e.preventDefault();
            if (
              await cmd("groupTask", {
                kind: "budget",
                league: g.id,
                essentials: budget[0],
                savings: budget[1],
                optional: budget[2],
              })
            )
              notify("Budget contribution saved");
          }}
        >
          {["Essentials", "Savings", "Optional expenses"].map((v, i) => (
            <label key={v}>
              {v} (₹)
              <input
                type="number"
                min="0"
                max="5000"
                required
                value={budget[i]}
                onChange={(e) =>
                  setBudget(
                    budget.map((b, k) =>
                      k === i ? Number(e.target.value) : b,
                    ),
                  )
                }
              />
            </label>
          ))}
          <button className="secondary">Contribute plan</button>
        </form>
        <p>
          {c.paired} {c.paired === 1 ? "learner has" : "learners have"} completed
          both the quiz and the practice budget this week.
        </p>
        {c.budget.n > 0 && (
          <p>
            Group average from {c.budget.n} plans · ₹{c.budget.essentials}{" "}
            essentials, ₹{c.budget.savings} savings, ₹{c.budget.optional}{" "}
            optional.
          </p>
        )}
      </details>
      <details>
        <summary>Report a group issue</summary>
        <form
          className="form"
          onSubmit={async (e) => {
            e.preventDefault();
            if (
              await cmd("groupTask", {
                kind: "report",
                league: g.id,
                reason: report,
              })
            ) {
              setReport("");
              notify("Report queued for review");
            }
          }}
        >
          <label>
            Describe the issue
            <textarea
              minLength={5}
              maxLength={500}
              required
              value={report}
              onChange={(e) => setReport(e.target.value)}
            />
          </label>
          <button className="secondary">Submit report</button>
        </form>
      </details>
    </div>
  );
}
