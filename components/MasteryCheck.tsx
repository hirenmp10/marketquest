"use client";
import { useRef, useState } from "react";
import { Award } from "lucide-react";
import { Dialog, useGame } from "./shared";
import type { AssessmentResult } from "@/lib/assessment";
type Exam = { id: string; questions: { prompt: string; choices: string[] }[] };
export default function MasteryCheck({ world }: { world: number }) {
  const { s, cmd, busy } = useGame();
  const placement = world === 0;
  const title = placement ? "Knowledge placement" : "World mastery assessment";
  const [exam, setExam] = useState<Exam | null>(null),
    [picks, setPicks] = useState<number[]>([]),
    [step, setStep] = useState(0),
    [grade, setGrade] = useState<AssessmentResult | null>(null);
  const questionHeading = useRef<HTMLLegendElement>(null);
  const question = exam?.questions[step];
  const move = (index: number) => {
    setStep(index);
    requestAnimationFrame(() => questionHeading.current?.focus());
  };
  return (
    <>
      <button
        disabled={busy}
        className="lessonrow"
        onClick={async () => {
          const r = await cmd<Exam>("assessment", world);
          if (r) {
            setExam(r.result);
            setPicks(r.result.questions.map(() => -1));
            setStep(0);
            setGrade(null);
          }
        }}
      >
        <Award />
        <span>
          {placement
            ? "Take the placement check"
            : s.badges.includes(world)
              ? "Review mastery assessment"
              : "World mastery assessment"}
        </span>
      </button>
      {exam && (
        <Dialog title={title} close={() => setExam(null)}>
          {grade ? (
            <>
              <h3>
                {placement
                  ? "Recommendations updated"
                  : grade.passed
                    ? "World assessment passed"
                    : "Topics to revisit"}{" "}
                · {grade.score}/{grade.total}
              </h3>
              <p>
                {placement
                  ? "Your Academy and upcoming daily practice will use these results. Your earlier progress is saved."
                  : grade.rewards > 0
                    ? "Badge earned · " + grade.rewards + " XP awarded."
                    : "Revisit any concepts below whenever you’re ready."}
              </p>
              {grade.review.map((r, i) => (
                <div key={i}>
                  <b>{r.topic}</b>
                  <p>{r.reason}</p>
                </div>
              ))}
              <button className="primary" onClick={() => setExam(null)}>
                Back to Academy
              </button>
            </>
          ) : (
            <>
              <p>
                {placement
                  ? "Answer seven questions to find a good starting point. You can close this check and start with a lesson instead."
                  : "Take this check whenever you’re ready. Two correct answers in a topic can show you’re ready to move on. Score 80% to earn the world badge."}
              </p>
              <p>
                Question {step + 1} of {exam.questions.length}
              </p>
              {question && (
                <fieldset disabled={busy}>
                  <legend ref={questionHeading} tabIndex={-1}>
                    {question.prompt}
                  </legend>
                  {question.choices.map((c, j) => (
                    <label className="radio-choice" key={c}>
                      <input
                        type="radio"
                        name="assessment-answer"
                        checked={picks[step] === j}
                        onChange={() =>
                          setPicks(picks.map((v, k) => (k === step ? j : v)))
                        }
                      />
                      {c}
                    </label>
                  ))}
                </fieldset>
              )}
              <div className="lesson-adapt">
                <button
                  type="button"
                  className="secondary"
                  disabled={step === 0 || busy}
                  onClick={() => move(step - 1)}
                >
                  Back
                </button>
                {step < exam.questions.length - 1 ? (
                  <button
                    type="button"
                    className="primary"
                    disabled={picks[step] === -1 || busy}
                    onClick={() => move(step + 1)}
                  >
                    Next question
                  </button>
                ) : (
                  <button
                    type="button"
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
                )}
              </div>
            </>
          )}
        </Dialog>
      )}
    </>
  );
}
