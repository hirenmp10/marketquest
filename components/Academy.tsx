"use client";
import { useState, useEffect, useEffectEvent } from "react";
import {
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  Clock3,
  Flag,
  RotateCcw,
  Target,
} from "lucide-react";
import { useGame, PageHead, Island, Dialog, Chip } from "./shared";
import MasteryCheck from "./MasteryCheck";
import ProgressivePlacement from "./ProgressivePlacement";
import { worlds, objectives } from "@/lib/curriculum";
import type { Lesson } from "@/lib/lessons";
import { lessonLevels, levelForScore, type LessonLevel } from "@/lib/learning";
type Assigned = Omit<Lesson, "correct" | "reason"> & {
  id: string;
  source: string;
  preparation: string;
};
export default function Academy() {
  const { s, cmd, busy, go } = useGame(),
    next = objectives.find((x) => x.id === s.next)!;
  const skills = new Map(s.mastery.map((item) => [item.objective, item.score]));
  const achieved = new Set([...s.completed, ...s.mastery.filter((m) => m.score >= 3).map((m) => m.objective)]);
  const [expanded, expand] = useState(next.world),
    [lesson, show] = useState<Assigned | null>(null),
    [hint, setHint] = useState<string | null>(null),
    [choice, pick] = useState<number | null>(null),
    [feedback, setFeedback] = useState<{
      ok: boolean;
      reason: string;
      earned: number;
    } | null>(null);
  const start = async (id: string, level?: LessonLevel, fresh = false) => {
    const r = await cmd<Assigned>("lesson", level || fresh ? { objective: id, level, fresh, previous: lesson?.id } : id);
    if (r) {
      expand(objectives.find((o) => o.id === id)!.world);
      show(r.result);
      pick(null);
      setHint(null);
      setFeedback(null);
    }
  };
  const autoStart = useEffectEvent(start);
  useEffect(() => {
    const id = sessionStorage.getItem("mq-open-objective");
    const world = Number(sessionStorage.getItem("mq-open-world"));
    sessionStorage.removeItem("mq-open-world");
    if (!id && world >= 1 && world <= worlds.length)
      queueMicrotask(() => expand(world));
    if (id) {
      sessionStorage.removeItem("mq-open-objective");
      const level = sessionStorage.getItem("mq-open-level");
      sessionStorage.removeItem("mq-open-level");
      queueMicrotask(() => void autoStart(id, level === "Expert" ? "Expert" : undefined));
    }
  }, []);
  const submit = async () => {
    if (!lesson || choice === null) return;
    const r = await cmd<NonNullable<typeof feedback>>("answer", {
      id: lesson.id,
      choice,
    });
    if (r) setFeedback(r.result);
  };
  return (
    <>
      <PageHead
        eyebrow="FINANCE ACADEMY"
        title="Learning atlas"
        sub="Learn at your level of understanding across twelve worlds of money skills."
      />
      <div className="academy-summary panel" data-tour-anchor="worlds">
        <span className="icon-tile mint">
          <BookOpen />
        </span>
        <div className="grow">
          <b>
            {achieved.size} of {objectives.length} skills completed or mastered
          </b>
          <progress aria-label="Academy progress" max={objectives.length} value={achieved.size} />
        </div>
        <Chip>World {next.world} of 12</Chip>
      </div>
      <details className="panel worldbody">
        <summary>How your learning progress is measured</summary>
        <dl>
          <dt>Explored · {s.learningEvidence.explored}</dt><dd>Topics you opened in the Academy.</dd>
          <dt>Completed · {s.learningEvidence.completed}</dt><dd>Lessons you finished and earned credit for.</dd>
          <dt>Guided practice · {s.learningEvidence.guided}</dt><dd>Topics you answered with help.</dd>
          <dt>Independent application · {s.learningEvidence.application}</dt><dd>Topics with a new unaided application answer.</dd>
          <dt>Demonstrated mastery · {s.learningEvidence.mastery}</dt><dd>Topics with enough recorded understanding to move beyond practice.</dd>
          <dt>Delayed retention · {s.learningEvidence.retention}</dt><dd>Topics with a qualifying independent check after the recall interval. Older achievements remain credited separately.</dd>
        </dl>
      </details>
      <section className="panel worldbody learning-placement" aria-labelledby="placement-heading">
        <div>
          <h2 id="placement-heading">Find your starting point</h2>
          <p>Try a short optional check or start with the basics. Explore any topic and change difficulty as you go.</p>
        </div>
        <ProgressivePlacement study={(id, level) => void start(id, level, true)} />
        <button className="lessonrow" onClick={() => start("1-1", "Foundation")} disabled={busy}>
          <BookOpen /><span>Start from the basics</span><ArrowRight />
        </button>
      </section>
      <details className="panel worldbody atlas-map">
        <summary data-tour-anchor="atlas">Explore the 12-world map</summary>
        <nav className="atlas-grid" aria-label="Academy world map">
          {worlds.map((w) => <button className="map-world" key={w.id} aria-current={w.id === next.world ? "step" : undefined}
            onClick={() => {
              expand(w.id);
              const target = document.getElementById("world-" + w.id);
              target?.scrollIntoView({ block: "start" });
              target?.querySelector("button")?.focus({ preventScroll: true });
            }}>
            <Island index={w.id - 1} /><span>{w.name}</span>
          </button>)}
        </nav>
      </details>
      <div className="worlds">
        {worlds.map((w) => {
          const complete = w.topics.filter((_, index) =>
            achieved.has(w.id + "-" + (index + 1)),
          ).length;
          const active = w.id === next.world,
            detail = w.id === expanded;
          return (
            <section
              className={"panel world " + (active ? "sel" : "")}
              key={w.id}
              id={"world-" + w.id}
            >
              <button
                className="worldhead"
                onClick={() => expand(detail ? 0 : w.id)}
                aria-expanded={detail}
              >
                <Island index={w.id - 1} />
                <span className="grow">
                  <small>WORLD {String(w.id).padStart(2, "0")}</small>
                  <b>{w.name}</b>
                  <span>{w.description}</span>
                  <progress aria-label={w.name + " skills completed or mastered"} max={w.topics.length} value={complete} />
                </span>
                <ChevronDown size={17} />
              </button>
              {detail && (
                <div className="worldbody">
                  <div className="skill-tree" aria-label={w.name + " skills"}>
                  {objectives
                    .filter((o) => o.world === w.id)
                    .map((o) => {
                      const done = achieved.has(o.id);
                      const score = skills.get(o.id) ?? 0;
                      return (
                        <button
                          className="lessonrow"
                          data-tour-anchor={o.id === s.next ? "lesson" : undefined}
                          disabled={busy}
                          key={o.id}
                          onClick={() => start(o.id)}
                        >
                          {done ? <Check /> : <Flag />}
                          <span>{o.title}<small className="lesson-level">
                            {score >= 3 ? "Mastered · " : ""}{levelForScore(score)}
                          </small></span>
                          {done ? <RotateCcw /> : <ArrowRight />}
                        </button>
                      );
                    })}
                  </div>
                  <MasteryCheck world={w.id} />
                </div>
              )}
            </section>
          );
        })}
      </div>
      {lesson && (
        <Dialog title={lesson.title} close={() => show(null)}>
          <div className="chips">
            <Chip>{lesson.difficulty}</Chip>
            <Chip tone="neutral">
              <Clock3 size={12} />
              {lesson.minutes} min
            </Chip>
          </div>
          <p>{lesson.explanation}</p>
          <details className="financials">
            <summary>Worked Indian example</summary>
            <p>{lesson.example}</p>
          </details>
          <div className="callout">
            <b>Try the idea</b>
            <p>{lesson.application}</p>
          </div>
          {lesson.prerequisites.length > 0 && (
            <button className="secondary lesson-prerequisite" disabled={busy} onClick={() => {
              const prerequisite = objectives.find((item) => item.title === lesson.prerequisites[0]);
              if (prerequisite) void start(prerequisite.id, "Foundation");
            }}>Review {lesson.prerequisites[0]}</button>
          )}
          <div className="lesson-adapt">
            <label>
              Lesson difficulty
              <select value={lesson.difficulty} disabled={busy} onChange={(event) =>
                void start(lesson.objective, event.target.value as LessonLevel, true)
              }>
                {lessonLevels.map((level) => <option key={level}>{level}</option>)}
              </select>
            </label>
            {lesson.difficulty !== "Foundation" && <button className="secondary" disabled={busy} onClick={() => start(lesson.objective, "Foundation", true)}>
              Explain this more simply
            </button>}
            <button className="secondary" disabled={busy} onClick={() => start(lesson.objective, lesson.difficulty, true)}>
              {feedback || hint ? "Try a fresh exercise" : "Show another example"}
            </button>
          </div>
          <h3>
            <Target size={17} /> Knowledge check
          </h3>
          <p>{lesson.scenario}</p>
          {!feedback?.ok && <div className="lesson-hint">
            {hint ? <p role="status">{hint}</p> : <button className="secondary" disabled={busy} onClick={async () => {
              const response = await cmd<{ example: string }>("lessonHint", lesson.id);
              if (response) setHint(response.result.example);
            }}>Show a hint</button>}
          </div>}
          <div className="answers">
            {lesson.choices.map((c, i) => (
              <button
                disabled={feedback?.ok || busy}
                key={c}
                className={choice === i ? "chosen" : ""}
                onClick={() => {
                  pick(i);
                  setFeedback(null);
                }}
              >
                <span>{String.fromCharCode(65 + i)}</span>
                {c}
              </button>
            ))}
          </div>
          {feedback && (
            <div
              className={"feedback " + (feedback.ok ? "yes" : "no")}
              role="status"
            >
              <b>
                {feedback.ok
                  ? "Lesson complete · +" + feedback.earned + " XP"
                  : "Give it another try"}
              </b>
              <p>{feedback.reason}</p>
            </div>
          )}
          {feedback?.ok ? (
            <button className="primary" onClick={() => show(null)}>
              Back to academy
              <ArrowRight size={16} />
            </button>
          ) : (
            <button
              className="primary"
              disabled={choice === null || busy}
              onClick={submit}
            >
              Check answer
              <ArrowRight size={16} />
            </button>
          )}
          <button type="button" className="secondary" onClick={() => {
            sessionStorage.setItem("mq-coach-objective", lesson.objective);
            go("mentor");
          }}>Ask Coach about this topic</button>
          <small className="source">
            {lesson.source} · {lesson.sources.join(", ")}
              {lesson.preparation?.startsWith("Provider unavailable")
              ? " · " + lesson.preparation
              : ""}
          </small>
        </Dialog>
      )}
    </>
  );
}
