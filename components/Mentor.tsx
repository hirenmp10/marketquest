"use client";
import { useState } from "react";
import { Send, MessageSquare } from "lucide-react";
import { useGame, PageHead, Chip } from "./shared";
type Turn = { question: string; source: string; text: string };
export default function Mentor() {
  const { cmd, busy } = useGame(),
    [q, setQ] = useState(""),
    [style, setStyle] = useState("Beginner"),
    [ctx, setCtx] = useState(false),
    [cloudConsent, setCloudConsent] = useState(false),
    [turns, setTurns] = useState<Turn[]>([]);
  const previousQuestion = turns.at(-1)?.question;
  return (
    <>
      <PageHead
        eyebrow="STUDY COMPANION"
        title="Finance mentor"
        sub="Ask about a money concept, try an example, or follow up on an answer."
      />
      <section className="panel feature form">
        <Chip>{turns.at(-1)?.source ?? "Reference-guided learning"}</Chip>
        {turns.length > 0 && (
          <section
            className="mentor-history"
            aria-label="Conversation"
            aria-live="polite"
          >
            {turns.map((turn, index) => (
              <article className="callout" key={index}>
                <p>
                  <strong>{turn.question}</strong>
                </p>
                <b>
                  <MessageSquare size={15} /> {turn.source}
                </b>
                <p className="pre">{turn.text}</p>
              </article>
            ))}
            <button
              type="button"
              className="secondary"
              disabled={busy}
              onClick={() => setTurns([])}
            >
              Start a new conversation
            </button>
          </section>
        )}
        <label>
          Teaching style
          <select value={style} onChange={(e) => setStyle(e.target.value)}>
            {[
              "Beginner",
              "With Indian examples",
              "In detail",
              "Quiz me",
              "Step by step",
              "Review my progress",
              "Explain my mistake",
              "Give me a practical challenge",
            ].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <label>
          {previousQuestion ? "Ask a follow-up" : "Your question"}
          <textarea
            value={q}
            maxLength={600}
            onChange={(e) => setQ(e.target.value)}
            data-tour-anchor="mentor"
              placeholder="How does compound interest work?"
          />
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={ctx}
            onChange={(e) => setCtx(e.target.checked)}
          />
          Include my learning and simulated portfolio summary in this answer
          and, when enabled, send that summary to the AI tutor
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={cloudConsent}
            onChange={(e) => setCloudConsent(e.target.checked)}
          />
          Allow the cloud tutor to process this question and its previous
          question when available. Avoid personal details. Free-tier providers
          may use submitted content to improve their products.
        </label>
        <button
          className="primary"
          disabled={busy || q.trim().length < 2}
          onClick={async () => {
            const question = q.trim();
            const r = await cmd<Omit<Turn, "question">>("mentor", {
              question,
              style,
              context: ctx,
              previousQuestion,
              cloudConsent,
            });
            if (r) {
              setTurns((recent) => [
                ...recent.slice(-5),
                { question, ...r.result },
              ]);
              setQ("");
            }
          }}
        >
          Ask mentor
          <Send size={15} />
        </button>
        <small>
          Educational explanations can contain errors. Real investments involve
          risk.
        </small>
      </section>
    </>
  );
}
