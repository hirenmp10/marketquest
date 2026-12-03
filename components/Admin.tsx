"use client";
import { useState } from "react";
import { useGame, PageHead } from "./shared";
import { objectives } from "@/lib/curriculum";
import type { Lesson } from "@/lib/lessons";
type Row = { id: string; body: string };
type Desk = {
  ai: {
    tier: string;
    provider: string | null;
    model: string | null;
    dailyTokens: number;
    dailyRequests: number;
  };
  errors: { route: string; category: string; created: string }[];
  queue: Row[];
  usage: {
    day: string;
    provider: string;
    reserved: number;
    attempts: number;
    model: string | null;
    estimated_inr: number | string | null;
  }[];
  settings: { key: string; value: string }[];
  reports: { id: string; reason: string; league: string }[];
  jobs: { key: string; finished: string; processed: number }[];
  audit: { action: string; created: string }[];
};
function Draft({
  draft,
  act,
}: {
  draft: Row;
  act: (action: string, key: string, value?: string) => void;
}) {
  const l = JSON.parse(draft.body) as Lesson;
  const [copy, set] = useState(l.explanation);
  return (
    <article className="form callout">
      <h3>{l.title}</h3>
      <p>{l.example}</p>
      <p>{l.scenario}</p>
      <p>
        Answer key · {l.choices[l.correct]} · {l.reason}
      </p>
      <details>
        <summary>Full structured lesson</summary>
        <pre>{JSON.stringify(l, null, 2)}</pre>
      </details>
      <label>
        Explanation
        <textarea value={copy} onChange={(e) => set(e.target.value)} />
      </label>
      <div className="filters">
        <button onClick={() => act("edit", draft.id, copy)}>
          Save correction
        </button>
        <button onClick={() => act("approve", draft.id)}>Approve</button>
        <button onClick={() => act("reject", draft.id)}>Reject</button>
      </div>
    </article>
  );
}
export default function Admin() {
  const { s, cmd } = useGame(),
    [a, setA] = useState<Desk | null>(null),
    [xp, setXp] = useState("40"),
    [ref, setRef] = useState(""),
    [obj, setObj] = useState(objectives[0].id),
    [scenarioName, setScenarioName] = useState(""),
    [seed, setSeed] = useState("73"),
    [brief, setBrief] = useState("");
  const run = async (action: string, key = "", value = "") => {
    const r = await cmd<Desk>("admin", { action, key, value });
    if (r) setA(r.result);
  };
  return (
    <>
      <PageHead
        eyebrow="ADMINISTRATION"
        title="Content desk"
        sub="Review teaching material, monitor usage and manage learning settings."
      />
      {s.admin ? (
        <section className="panel feature form">
          <button className="secondary" onClick={() => run("list")}>
            Load administration desk
          </button>
          {a && (
            <>
              <h2>Content review</h2>
              <small>{a.queue.length} pending drafts</small>
              {a.queue.map((d) => (
                <Draft key={d.id} draft={d} act={run} />
              ))}
              <h2>Curriculum references</h2>
              <label>
                Objective
                <select value={obj} onChange={(e) => setObj(e.target.value)}>
                  {objectives.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.title}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Reviewed teaching reference
                <textarea
                  minLength={20}
                  maxLength={1800}
                  value={ref}
                  onChange={(e) => setRef(e.target.value)}
                />
              </label>
              <button
                disabled={ref.trim().length < 20}
                onClick={() => run("reference", obj, ref)}
              >
                Update reference
              </button>
              <h2>Rewards & providers</h2>
              <label>
                Lesson reward
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={xp}
                  onChange={(e) => setXp(e.target.value)}
                />
              </label>
              <button onClick={() => run("xp", "", xp)}>Save XP reward</button>
              <button onClick={() => run("provider", "", "true")}>
                Pause AI generation
              </button>
              <button onClick={() => run("provider", "", "false")}>
                Resume configured provider
              </button>
              <h3>League enrolment</h3>
              <button onClick={() => run("enrolment", "", "paused")}>
                Pause new memberships
              </button>
              <button onClick={() => run("enrolment", "", "enabled")}>
                Allow new memberships
              </button>
              <h3>Current settings</h3>
              {a.settings.map((s) => (
                <small key={s.key}>
                  {s.key} · {s.value}
                </small>
              ))}
              <h2>Market scenarios</h2>
              <label>
                Scenario name
                <input
                  value={scenarioName}
                  onChange={(e) => setScenarioName(e.target.value)}
                />
              </label>
              <label>
                Market seed
                <input
                  type="number"
                  min="0"
                  max="99999"
                  value={seed}
                  onChange={(e) => setSeed(e.target.value)}
                />
              </label>
              <label>
                Observation exercise
                <input
                  value={brief}
                  onChange={(e) => setBrief(e.target.value)}
                />
              </label>
              <button
                disabled={!scenarioName || brief.length < 10}
                onClick={() =>
                  run(
                    "scenario",
                    "",
                    JSON.stringify({
                      name: scenarioName,
                      seed: Number(seed),
                      start: 0,
                      lesson: brief,
                    }),
                  )
                }
              >
                Add replay scenario
              </button>
              <h2>AI usage</h2>
              <p>
                {a.settings.some(
                  (setting) =>
                    setting.key === "ai_disabled" && setting.value === "true",
                )
                  ? "Paused by administrator"
                  : a.ai.tier === "offline"
                    ? "Offline curriculum mode"
                    : [a.ai.tier, a.ai.provider, a.ai.model]
                        .filter(Boolean)
                        .join(" · ")}
                {" · "}
                {a.ai.dailyRequests} requests and {a.ai.dailyTokens} tokens per
                day
              </p>
              {a.usage.length ? (
                a.usage.map((u) => (
                  <p key={u.day + u.provider + u.model}>
                    {u.day} · {u.provider} {u.model} · {u.attempts} attempts ·{" "}
                    {u.reserved} reported or reserved tokens
                    {u.estimated_inr !== null
                      ? " · estimated ₹" + Number(u.estimated_inr).toFixed(2)
                      : ""}
                  </p>
                ))
              ) : (
                <p>No live provider requests recorded.</p>
              )}
              <h2>Group reports</h2>
              {a.reports.length ? (
                a.reports.map((r) => (
                  <div className="callout" key={r.id}>
                    <p>{r.reason}</p>
                    <button onClick={() => run("resolve", r.id)}>
                      Resolve report
                    </button>
                    <button onClick={() => run("suspend", r.id)}>
                      Suspend reported league
                    </button>
                  </div>
                ))
              ) : (
                <p>No open reports.</p>
              )}
              <h2>Scheduled runs</h2>
              {a.jobs.map((j) => (
                <p key={j.key}>
                  {j.finished} · {j.processed} learners
                </p>
              ))}
              <h2>Application errors</h2>
              {a.errors.length ? (
                a.errors.map((e, i) => (
                  <p key={i}>
                    {e.created} · {e.route} · {e.category}
                  </p>
                ))
              ) : (
                <p>No application errors recorded.</p>
              )}
              <h2>Audit history</h2>
              {a.audit.map((j, i) => (
                <p key={i}>
                  {j.created} · {j.action}
                </p>
              ))}
            </>
          )}
        </section>
      ) : (
        <p>Administrator access required.</p>
      )}
    </>
  );
}
