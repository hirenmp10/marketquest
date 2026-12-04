"use client";
import { useState, useEffect, useEffectEvent } from "react";
import {
  ArrowRight,
  BookOpen,
  Check,
  ChevronDown,
  LockKeyhole,
  Clock3,
  Flag,
  RotateCcw,
  Target,
} from "lucide-react";
import { useGame, PageHead, Island, Dialog, Chip } from "./shared";
import MasteryCheck from "./MasteryCheck";
import { worlds, objectives } from "@/lib/curriculum";
import type { Lesson } from "@/lib/lessons";
type Assigned = Omit<Lesson, "correct" | "reason"> & {
  id: string;
  source: string;
  preparation: string;
};
export default function Academy() {
  const { s, cmd, busy } = useGame(),
    next = objectives.find((x) => x.id === s.next)!;
  const [expanded, expand] = useState(next.world),
    [lesson, show] = useState<Assigned | null>(null),
    [choice, pick] = useState<number | null>(null),
    [feedback, setFeedback] = useState<{
      ok: boolean;
      reason: string;
      earned: number;
    } | null>(null);
  const start = async (id: string) => {
    const r = await cmd<Assigned>("lesson", id);
    if (r) {
      show(r.result);
      pick(null);
      setFeedback(null);
    }
  };
  const autoStart = useEffectEvent(start);
  useEffect(() => {
    const id = sessionStorage.getItem("mq-open-objective");
    if (id) {
      sessionStorage.removeItem("mq-open-objective");
      queueMicrotask(() => void autoStart(id));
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
        sub="Explore twelve worlds of money skills at your own pace."
      />
      <div className="academy-summary panel" data-tour-anchor="worlds">
        <span className="icon-tile mint">
          <BookOpen />
        </span>
        <div className="grow">
          <b>
            {s.completed.length} of {objectives.length} objectives completed
          </b>
          <progress max={objectives.length} value={s.completed.length} />
        </div>
        <Chip>World {next.world} of 12</Chip>
      </div>
      <div className="worlds">
        {worlds.map((w) => {
          const complete = w.topics.filter((_, index) =>
            s.completed.includes(w.id + "-" + (index + 1)),
          ).length;
          const active = w.id === next.world,
            open = w.id <= next.world,
            detail = w.id === expanded;
          return (
            <section
              className={"panel world " + (active ? "sel" : "")}
              key={w.id}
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
                  {open && (
                    <progress
                      aria-label={w.name + " skills completed"}
                      max={w.topics.length}
                      value={complete}
                    />
                  )}
                </span>
                {!open ? <LockKeyhole size={16} /> : <ChevronDown size={17} />}
              </button>
              {detail && (
                <div className="worldbody">
                  {objectives
                    .filter((o) => o.world === w.id)
                    .map((o) => {
                      const done = s.completed.includes(o.id),
                        available = done || o.id === s.next;
                      return (
                        <button
                          className="lessonrow"
                          data-tour-anchor={o.id === s.next ? "lesson" : undefined}
                          disabled={!available || busy}
                          key={o.id}
                          onClick={() => start(o.id)}
                        >
                          {done ? (
                            <Check />
                          ) : available ? (
                            <Flag />
                          ) : (
                            <LockKeyhole />
                          )}
                          <span>{o.title}</span>
                          {done ? (
                            <RotateCcw />
                          ) : available ? (
                            <ArrowRight />
                          ) : null}
                        </button>
                      );
                    })}
                  <MasteryCheck
                    world={w.id}
                    ready={w.topics.every((_, i) =>
                      s.completed.includes(w.id + "-" + (i + 1)),
                    )}
                  />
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
          <div className="callout">
            <b>Try the idea</b>
            <p>{lesson.application}</p>
          </div>
          <h3>
            <Target size={17} /> Knowledge check
          </h3>
          <p>{lesson.scenario}</p>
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
              {feedback.ok && (
                <details>
                  <summary>Worked Indian example</summary>
                  <p>{lesson.example}</p>
                </details>
              )}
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
          <small className="source">
            {lesson.source} · {lesson.sources.join(", ")}
            {lesson.preparation.startsWith("Provider unavailable")
              ? " · " + lesson.preparation
              : ""}
          </small>
        </Dialog>
      )}
    </>
  );
}
