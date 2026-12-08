"use client";
import {
  Flag,
  BookOpen,
  RotateCcw,
  FlaskConical,
  Target,
  Check,
  ArrowRight,
  Trophy,
} from "lucide-react";
import { useGame, PageHead, Chip } from "./shared";
import dynamic from "next/dynamic";
import DailySession from "./DailySession";
import { objectives, worlds } from "@/lib/curriculum";
const LearningAdventures = dynamic(() => import("./LearningAdventures"));
export default function Quests() {
  const { s, go } = useGame(),
    next = objectives.find((o) => o.id === s.next)!,
    due = s.mastery
      .filter((m) => m.review <= s.today)
      .sort((a, b) => a.score - b.score || a.review.localeCompare(b.review));
  const durableSkills = s.mastery.filter((skill) => skill.score >= 3).length;
  const items = [
    {
      name: next.title,
      sub: "Complete your next academy lesson.",
      done: s.todayLessons > 0,
      icon: BookOpen,
      target: "learn",
    },
    {
      name: "Review a concept",
      sub: due.length
        ? due.length + " concepts are ready for revision."
        : "Revisit your learning atlas for practice.",
      done: s.activities.includes("revision"),
      icon: RotateCcw,
      target: "learn",
    },
    {
      name: s.studyPlan.lab,
      sub: "Save a financial calculation for your learning goal.",
      done: s.activities.includes("lab"),
      icon: FlaskConical,
      target: "lab",
    },
    {
      name: "Observe " + s.studyPlan.company,
      sub: "Choose a company for your watchlist.",
      done: s.activities.includes("observation"),
      icon: Target,
      target: "market",
    },
  ] as const;
  return (
    <>
      <PageHead
        eyebrow="QUEST LOG"
        title="Your quests"
        sub={
          s.studyPlan.track +
          " · " +
          s.studyPlan.minutes +
          "-minute daily target. Work through today’s activities at your pace."
        }
      />
      <div data-tour-anchor="daily"><DailySession /></div>
      <LearningAdventures />
      <div className="dashboard-grid">
        <section className="panel feature">
          <div className="quest-progress">
            <h2>Daily objectives</h2>
            <span>
              {items.filter((quest) => quest.done).length} of {items.length}{" "}
              complete
            </span>
          </div>
          <progress
            aria-label="Daily objectives completed"
            max={items.length}
            value={items.filter((quest) => quest.done).length}
          />
          {items.map((q, i) => (
            <button
              className={"quickrow quest-row" + (q.done ? " quest-done" : "")}
              key={q.name}
              onClick={() => {
                if (i === 0 || i === 1)
                  sessionStorage.setItem(
                    "mq-open-objective",
                    i === 0
                      ? s.next
                      : due[0]?.objective || s.completed[0] || s.next,
                  );
                if (i === 2) sessionStorage.setItem("mq-lab", s.studyPlan.lab);
                if (i === 3)
                  sessionStorage.setItem("mq-symbol", s.studyPlan.company);
                go(q.target);
              }}
            >
              <q.icon />
              <span className="grow">
                <b>{q.name}</b>
                <small>{q.sub}</small>
              </span>
              {q.done ? <Check size={17} /> : <ArrowRight size={16} />}
            </button>
          ))}
        </section>
        <div>
          <section className="panel feature">
            <div className="cardhead">
              <Flag size={18} />
              <h2>Weekly challenge</h2>
            </div>
            <p>Complete three learning objectives over seven days.</p>
            <progress max={3} value={Math.min(3, s.weeklyLessons)} />
            <small>{Math.min(3, s.weeklyLessons)} / 3 lessons</small>
          </section>
          <section className="panel feature">
            <h2>
              <Trophy size={18} /> Achievements
            </h2>
            <div className="quest-badges" aria-label="Achievement collection">
              {s.learningEvidence.application > 0 && <span>Applied a concept independently</span>}
              {s.learningEvidence.retention > 0 && <span>Remembered a concept after a delay</span>}
              {s.badges.length === 0 && s.learningEvidence.application === 0 && <p>Your first badges will appear here as you complete skill checks.</p>}
              {s.badges.map((id) => <span key={id}>Mastered · {worlds[id - 1]?.name}</span>)}
            </div>
            <p>
              Explorer level {Math.floor(s.xp / 200) + 1} · {s.xp % 200}/200 XP
              to the next level · {s.badges.length}/12 mastery badges ·{" "}
              {s.accuracy.n
                ? Math.round((100 * s.accuracy.correct) / s.accuracy.n) +
                  "% quiz accuracy"
                : "Take a quiz to measure accuracy"}
            </p>
            <p>
              {s.completed.length
                ? "First Financial Step · earned"
                : "Complete a lesson to earn First Financial Step."}
            </p>
            <p>{s.streak >= 3 ? "Learning rhythm · current streak of " + s.streak + " days" : "Build a three-day learning streak by practising or revising."}</p>
            <p>{durableSkills} skills at a mastery score of 3 or above.</p>
            {worlds
              .filter((w) => s.badges.includes(w.id))
              .map((w) => (
                <Chip key={w.id}>{w.name} graduate</Chip>
              ))}
          </section>
        </div>
      </div>
    </>
  );
}
