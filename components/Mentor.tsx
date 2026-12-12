"use client";

import { useEffect, useRef, useState } from "react";
import { Send } from "lucide-react";
import { Chip, PageHead, useGame } from "./shared";
import { lessonLevels, type LessonLevel } from "@/lib/learning";
import { objectives } from "@/lib/curriculum";
import type { InterestContext } from "@/lib/coach";
import type { TeachingPath } from "@/lib/coach-paths";
import { geminiPilotConsent } from "@/lib/gemini-pilot";
import { GeminiQuota, useGeminiQuota } from "./GeminiQuota";

type TopicLink = { id: string; title: string };
type Reply = {
  text: string;
  title?: string;
  level?: LessonLevel;
  minutes?: number;
  topics: string[];
  suggestions?: TopicLink[];
  path?: TeachingPath;
  pathExample?: number;
  pathLinks?: TopicLink[];
  adventure?: string;
  recommendation?: TopicLink;
  practice?: { id: string; scenario: string; choices: string[] };
  calculation?: InterestContext;
  table?: { caption: string; headings: string[]; rows: string[][] };
};
type Turn = { question: string; reply: Reply };
type Feedback = { ok: boolean; reason: string; correctAnswer: string; chosen: string };

export default function Mentor() {
  const { cmd, go, busy } = useGame();
  const [question, setQuestion] = useState("");
  const [difficulty, setDifficulty] = useState<"Adaptive" | LessonLevel>("Adaptive");
  const [learning, setLearning] = useState(false);
  const [portfolio, setPortfolio] = useState(false);
  const [cloudConsent, setCloudConsent] = useState(false);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [currentLesson, setCurrentLesson] = useState<TopicLink>();
  const [choice, setChoice] = useState<number>();
  const [feedback, setFeedback] = useState<Feedback>();
  const [showReason, setShowReason] = useState(false);
  const variant = useRef(0);
  const historyPanel = useRef<HTMLElement>(null);
  const [context, setContext] = useState<Pick<Reply, "topics" | "level" | "calculation" | "path" | "pathExample">>();
  const { quota, refresh } = useGeminiQuota();
  const latest = turns.at(-1)?.reply;
  const topics = context?.topics ?? (currentLesson ? [currentLesson.id] : []);

  useEffect(() => {
    const prompt=sessionStorage.getItem("mq-market-question");
    sessionStorage.removeItem("mq-market-question");
    if(prompt) queueMicrotask(()=>setQuestion(prompt));
    const id = sessionStorage.getItem("mq-coach-objective");
    if (!id) return;
    sessionStorage.removeItem("mq-coach-objective");
    const topic = objectives.find((item) => item.id === id);
    if (topic) queueMicrotask(() => setCurrentLesson({ id: topic.id, title: topic.title }));
  }, []);
  useEffect(() => {
    const panel = historyPanel.current;
    const latest = panel?.lastElementChild;
    if (panel && latest) panel.scrollTop += latest.getBoundingClientRect().top - panel.getBoundingClientRect().top;
  }, [turns]);

  async function ask(
    text: string,
    action?: string,
    target = topics,
  ) {
    const level = !action && difficulty !== "Adaptive" ? difficulty : undefined;
    const result = cloudConsent && quota && !action
      ? await cmd<Reply>("mentor", {
          question: text, style: "Beginner", context: false, cloudConsent: geminiPilotConsent,
        })
      : await cmd<Reply>("coach", {
          question: action ? undefined : text,
          action,
          topics: target,
          level,
          contextLevel: context?.level,
          calculation: context?.calculation,
          path: target[0] === context?.topics[0] ? context?.path : undefined,
          pathExample: context?.pathExample,
          learning,
          portfolio,
          previous: [...turns].reverse().find((turn) => turn.reply.practice)?.reply.practice?.id,
          variant: variant.current++ % 10000,
        });
    if (cloudConsent) refresh();
    setCloudConsent(false);
    if (!result) return;
    const reply = { ...result.result, topics: result.result.topics ?? target };
    if (reply.title && reply.topics.length) {
      setContext((previous) => {
        const sameTopic = previous?.topics[0] === reply.topics[0];
        return {
          topics: reply.topics,
          level: reply.level,
          path: reply.path,
          pathExample: reply.pathExample ?? (sameTopic ? previous?.pathExample : undefined),
          calculation: reply.calculation ?? (sameTopic ? previous?.calculation : undefined),
        };
      });
    }
    setTurns((history) => [...history.slice(-7), { question: text, reply }]);
    setChoice(undefined);
    setFeedback(undefined);
    setShowReason(false);
    setQuestion("");
  }
  function openTopic(id: string) {
    sessionStorage.setItem("mq-open-objective", id);
    go("learn");
  }

  return (
    <>
      <PageHead eyebrow="STUDY COMPANION" title="Finance Coach"
        sub="Ask about a finance topic, work through an example or check your understanding." />
      <section className="panel feature form">
        <Chip>Reference-guided learning</Chip>
        {currentLesson && !turns.length && (
          <button className="secondary" disabled={busy}
            onClick={() => void ask("Explain " + currentLesson.title, "explain", [currentLesson.id])}>
            Continue from {currentLesson.title}
          </button>
        )}
        <form className="form coach-composer" onSubmit={(event) => {
          event.preventDefault();
          if (question.trim().length >= 2 && !busy) void ask(question.trim());
        }}>
          <label>
            {turns.length ? "Ask a follow-up" : "Your question"}
            <textarea rows={2} value={question} maxLength={600} onChange={(event) => setQuestion(event.target.value)}
              data-tour-anchor="mentor" placeholder="How does compound interest work?" />
          </label>
          <details className="financials">
            <summary>Difficulty and privacy</summary>
            <label>Explanation difficulty
              <select value={difficulty} onChange={(event) => setDifficulty(event.target.value as typeof difficulty)}>
                {["Adaptive", ...lessonLevels].map((level) => <option key={level}>{level}</option>)}
              </select>
            </label>
            <small>Adaptive uses a foundational explanation until you opt in to using your saved learning progress.</small>
            <label className="check">
              <input type="checkbox" checked={learning} onChange={(event) => setLearning(event.target.checked)} />
              Use my learning progress and study preferences for this conversation
            </label>
            <label className="check">
              <input type="checkbox" checked={portfolio} onChange={(event) => setPortfolio(event.target.checked)} />
              Use my virtual portfolio summary when discussing diversification
            </label>
            {quota && <GeminiQuota quota={quota} refresh={refresh} />}
            {quota && <label className="check">
              <input type="checkbox" checked={cloudConsent} onChange={(event) => setCloudConsent(event.target.checked)} />
              Ask Gemini to explain reviewed curriculum material for the next question. Your personal records stay in MarketQuest.
            </label>}
          </details>
          <button type="submit" className="primary" disabled={busy || question.trim().length < 2}>
            Ask Coach <Send size={15} aria-hidden="true" />
          </button>
        </form>
        {turns.length > 0 && (
          <section ref={historyPanel} className="mentor-history" tabIndex={0} aria-label="Conversation" aria-live="polite">
            {turns.map(({ question: asked, reply }, index) => (
              <article className="callout" key={index}>
                <p><strong>{asked}</strong></p>
                {reply.title && <b>{reply.title} · {reply.level}
                  {reply.minutes ? " · " + reply.minutes + " min to practise" : ""}</b>}
                <p className="pre">{reply.text}</p>
                {reply.table && <div className="tablewrap">
                  <table>
                    <caption>{reply.table.caption}</caption>
                    <thead><tr>{reply.table.headings.map(heading => <th scope="col" key={heading}>{heading}</th>)}</tr></thead>
                    <tbody>{reply.table.rows.map(([year, ...values]) =>
                      <tr key={year}><th scope="row">{year}</th>{values.map((value, i) => <td key={i}>{value}</td>)}</tr>
                    )}</tbody>
                  </table>
                </div>}
                {index === turns.length - 1 && (
                  <>
                    {reply.suggestions?.map((item) => (
                      <button type="button" className="secondary" key={item.id} disabled={busy}
                        onClick={() => void ask("Explain " + item.title, "explain", [item.id])}>
                        {item.title}
                      </button>
                    ))}
                    {reply.pathLinks && <div className="coach-path">
                      <b>{reply.pathLinks.length > 1 ? "Study this path in Academy" : "Recommended next lesson"}</b>
                      <ol>{reply.pathLinks.map(({ id, title }) => <li key={id}>
                        <button className="textlink" type="button" onClick={() => openTopic(id)}>{title}</button>
                      </li>)}</ol>
                      {reply.adventure && <button className="secondary" type="button" onClick={() => {
                        sessionStorage.setItem("mq-open-adventure", reply.adventure!);
                        go("quests");
                      }}>Practise with Run a small shop</button>}
                    </div>}
                    {reply.recommendation && (
                      <button type="button" className="textlink" onClick={() => openTopic(reply.recommendation!.id)}>
                        Review prerequisite · {reply.recommendation.title}
                      </button>
                    )}
                  </>
                )}
              </article>
            ))}
          </section>
        )}
        {latest?.practice && (
          <div className="coach-practice">
            <fieldset disabled={busy || Boolean(feedback)}>
              <legend>{latest.practice.scenario}</legend>
              {latest.practice.choices.map((answer, index) => (
                <label className="radio-choice" key={answer}>
                  <input type="radio" name="coach-answer" checked={choice === index}
                    onChange={() => setChoice(index)} /> {answer}
                </label>
              ))}
            </fieldset>
            {feedback ? (
              <div className={"feedback " + (feedback.ok ? "yes" : "no")} role="status">
                <b>{feedback.ok ? "Correct" : "You chose " + feedback.chosen}</b>
                <p>{feedback.ok ? feedback.reason : "The answer is " + feedback.correctAnswer + "."}</p>
                {!feedback.ok && !showReason && (
                  <button type="button" className="secondary" onClick={() => setShowReason(true)}>
                    Why is my answer wrong?
                  </button>
                )}
                {!feedback.ok && showReason && <p>{feedback.reason}</p>}
              </div>
            ) : (
              <button type="button" className="primary" disabled={busy || choice === undefined} onClick={async () => {
                const result = await cmd<Feedback>("coachAnswer", { id: latest.practice?.id, choice });
                if (result) setFeedback(result.result);
              }}>Check practice answer</button>
            )}
          </div>
        )}
        {context && topics.length > 0 && (!latest?.practice || feedback) && (
          <div className="lesson-adapt" aria-label="Coaching actions">
            {[
              ["Explain more simply", "simpler"],
              ["Show another example", "example"],
              ["Explain the calculation", "calculation"],
              [feedback ? "Practise independently" : "Quiz me", "practice"],
              [context.level === "Expert" ? "Try another Expert case" : "Give me a harder question", "harder"],
              ...(topics.length > 1 ? [["Compare these concepts", "compare"]] : []),
            ].map(([label, action]) => (
              <button type="button" key={action} className="secondary" disabled={busy}
                onClick={() => {
                  if (action === "calculation" && feedback) setShowReason(true);
                  else void ask(label, action);
                }}>
                {label}
              </button>
            ))}
            <button type="button" className="textlink" onClick={() => openTopic(topics[0])}>Open topic in Academy</button>
          </div>
        )}
        {learning && <button className="secondary" type="button" disabled={busy}
          onClick={() => void ask("What should I revise?", "revision", [])}>What should I revise?</button>}
        {(turns.length > 0 || currentLesson) && <button className="textlink" type="button" disabled={busy} onClick={() => {
          setTurns([]);
          setContext(undefined);
          setCurrentLesson(undefined);
          setFeedback(undefined);
          setChoice(undefined);
          setQuestion("");
          setLearning(false);
          setPortfolio(false);
          setCloudConsent(false);
          variant.current = 0;
        }}>Start a new conversation</button>}
      </section>
    </>
  );
}
