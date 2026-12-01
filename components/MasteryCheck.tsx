"use client";
import { useState } from "react";
import { Award } from "lucide-react";
import { Dialog, useGame } from "./shared";
import type { AssessmentResult } from "@/lib/assessment";
type Exam = { id: string; questions: { prompt: string; choices: string[] }[] };
export default function MasteryCheck({
  world,
  ready,
}: {
  world: number;
  ready: boolean;
}) {
  const { s, cmd, busy } = useGame();
  const [exam, setExam] = useState<Exam | null>(null),
    [picks, setPicks] = useState<number[]>([]),
    [grade, setGrade] = useState<AssessmentResult | null>(null);
  return (
    <>
      <button
        disabled={!ready || busy}
        className="lessonrow"
        onClick={async () => {
          const r = await cmd<Exam>("assessment", world);
          if (r) {
            setExam(r.result);
            setPicks(r.result.questions.map(() => -1));
            setGrade(null);
          }
        }}
      >
        <Award />
        <span>
          {s.badges.includes(world)
            ? "Review mastery assessment"
            : "World mastery assessment"}
        </span>
      </button>
      {exam && (
        <Dialog title="World mastery assessment" close={() => setExam(null)}>
          {grade ? (
            <>
              <h3>
                {grade.passed ? "World mastered" : "Ready for revision"} ·{" "}
                {grade.score}/{grade.total}
              </h3>
              <p>
                {grade.passed
                  ? "Badge earned · " + grade.rewards + " XP awarded."
                  : "Revisit these concepts, then try another assessment."}
              </p>
              {grade.review.map((r) => (
                <div key={r.topic}>
                  <b>{r.topic}</b>
                  <p>{r.reason}</p>
                </div>
              ))}
              <button className="primary" onClick={() => setExam(null)}>
                Back to world
              </button>
            </>
          ) : (
            <>
              <p>Answer at least 80% correctly to earn the world badge.</p>
              {exam.questions.map((q, i) => (
                <fieldset key={q.prompt}>
                  <legend>{q.prompt}</legend>
                  {q.choices.map((c, j) => (
                    <label className="radio-choice" key={c}>
                      <input
                        type="radio"
                        name={"question-" + i}
                        checked={picks[i] === j}
                        onChange={() =>
                          setPicks(picks.map((v, k) => (k === i ? j : v)))
                        }
                      />
                      {c}
                    </label>
                  ))}
                </fieldset>
              ))}
              <button
                className="primary"
                disabled={busy || picks.includes(-1)}
                onClick={async () => {
                  const r = await cmd<AssessmentResult>("grade", {
                    id: exam.id,
                    picks,
                  });
                  if (r) setGrade(r.result);
                }}
              >
                Grade assessment
              </button>
            </>
          )}
        </Dialog>
      )}
    </>
  );
}
