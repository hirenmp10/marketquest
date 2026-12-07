"use client";
import { useState } from "react";
import { Compass, Timer } from "lucide-react";
import { useGame, Chip } from "./shared";
import { objectives } from "@/lib/curriculum";
import { geminiPilotConsent } from "@/lib/gemini-pilot";
import { GeminiQuota, useGeminiQuota } from "./GeminiQuota";
import type { DailySession as Session } from "@/lib/daily";
export default function DailySession() {
  const { cmd, busy, go } = useGame(),
    [session, set] = useState<Session | null>(null),
    [picks, choose] = useState<number[]>([]),
    [cloudConsent, setCloudConsent] = useState(false);
  const { quota, refresh } = useGeminiQuota();
  if (!session)
    return (
      <section className="panel feature daily-feature">
        <div className="daily-feature-heading">
          <Compass size={25} aria-hidden="true" />
          <h2>Today’s learning session</h2>
        </div>
        <p>
          Practise a financial decision and check your understanding. Your
          session is saved across visits.
        </p>
        {quota && <GeminiQuota quota={quota} refresh={refresh} />}
        {quota && (
          <label className="check">
            <input type="checkbox" checked={cloudConsent} onChange={(event) => setCloudConsent(event.target.checked)} />
            Ask Gemini to adapt this session using curriculum topics and broad
            difficulty settings. Google may use submitted material to improve
            its products.
          </label>
        )}
        <button
          className="primary"
          disabled={busy}
          onClick={async () => {
            const r = await cmd<Session>("daily", cloudConsent ? { cloudConsent: geminiPilotConsent } : undefined);
            if (cloudConsent) refresh();
            setCloudConsent(false);
            if (r) {
              set(r.result);
              choose(r.result.questions.map(() => -1));
            }
          }}
        >
          Open daily session
        </button>
      </section>
    );
  return (
    <section className="panel feature form">
      <Chip>{session.source}</Chip>
      {quota && <GeminiQuota quota={quota} refresh={refresh} />}
      <h2>
        {session.weekly
          ? "Weekly revision and mastery check"
          : "Daily practice"}{" "}
        · {session.day}
      </h2>
      <small className="session-time">
        <Timer size={15} /> {session.minutes} minutes
        {session.practiceDifficulty ? " · " + session.practiceDifficulty + " practice" : ""}
      </small>
      {session.minutes <= 5 && <p>Five-minute core: read the idea and revision, then answer the short check.</p>}
      <h3>{objectives.find((o) => o.id === session.objective)?.title}</h3>
      {session.weeklySummary && (
        <div className="callout">{session.weeklySummary}</div>
      )}
      <p>{session.lesson}</p>
      <button
        className="secondary"
        onClick={() => {
          sessionStorage.setItem("mq-open-objective", session.objective);
          go("learn");
        }}
      >
        Open full lesson
      </button>
      <h3>Revision</h3>
      {session.revisionReason && <small>{session.revisionReason}</small>}
      <p>{session.revision}</p>
      {session.questions.map((q, i) => (
        <fieldset key={i} disabled={Boolean(session.result) || busy}>
          <legend>{q.prompt}</legend>
          {q.level && <small>{q.level}</small>}
          {q.choices.map((c, j) => (
            <label className="check" key={j}>
              <input
                type="radio"
                name={"daily-" + i}
                checked={picks[i] === j}
                onChange={() => choose(picks.map((v, k) => (k === i ? j : v)))}
              />
              {c}
            </label>
          ))}
          {session.result && <p>{session.result.feedback[i]}</p>}
        </fieldset>
      ))}
      {session.result ? (
        <p role="status">
          {session.result.score}/{session.result.total} correct ·{" "}
          {session.result.xp} XP earned
          {session.result.recovered ? " · Learning streak restored" : ""}
        </p>
      ) : (
        <button
          className="primary"
          disabled={busy || picks.includes(-1)}
          onClick={async () => {
            const r = await cmd<NonNullable<Session["result"]>>("gradeDaily", {
              day: session.day,
              picks,
            });
            if (r) set({ ...session, result: r.result });
          }}
        >
          Check daily answers
        </button>
      )}
      <details className="financials">
        <summary>Optional exploration and challenges</summary>
        <p>{session.challenge}</p>
        {session.economicActivity && <p>{session.economicActivity}</p>}
        <button className="secondary" onClick={() => {
          sessionStorage.setItem("mq-symbol", session.company);
          go("market");
        }}>Explore {session.company}</button>
        {session.optionalChallenge && (
          <button className="secondary" onClick={() => {
            sessionStorage.setItem("mq-open-objective", session.optionalChallenge!);
            sessionStorage.setItem("mq-open-level", "Expert");
            go("learn");
          }}>Optional expert challenge · {objectives.find((item) => item.id === session.optionalChallenge)?.title}</button>
        )}
      </details>
    </section>
  );
}
