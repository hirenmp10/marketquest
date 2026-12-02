"use client";
import { useState } from "react";
import { Send, MessageSquare } from "lucide-react";
import { useGame, PageHead, Chip } from "./shared";
export default function Mentor() {
  const { cmd, busy } = useGame(),
    [q, setQ] = useState(""),
    [style, setStyle] = useState("Beginner"),
    [ctx, setCtx] = useState(false),
    [reply, setReply] = useState<{ source: string; text: string } | null>(null);
  return (
    <>
      <PageHead
        eyebrow="STUDY COMPANION"
        title="Finance mentor"
        sub="Explore financial concepts with a reference tutor. A configured AI tutor explains your question using approved curriculum references."
      />
      <section className="panel feature form">
        <Chip>{reply?.source ?? "Reference-guided learning"}</Chip>
        <label>
          Teaching style
          <select value={style} onChange={(e) => setStyle(e.target.value)}>
            {[
              "Beginner",
              "With an example",
              "In detail",
              "Quiz me",
              "Step by step",
              "Review my progress",
            ].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <label>
          Your question
          <textarea
            value={q}
            maxLength={600}
            onChange={(e) => setQ(e.target.value)}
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
        <button
          className="primary"
          disabled={busy || q.trim().length < 2}
          onClick={async () => {
            const r = await cmd<NonNullable<typeof reply>>("mentor", {
              question: q,
              style,
              context: ctx,
            });
            if (r) setReply(r.result);
          }}
        >
          Ask mentor
          <Send size={15} />
        </button>
        {reply && (
          <div className="callout" role="status">
            <b>
              <MessageSquare size={15} /> {reply.source}
            </b>
            <p className="pre">{reply.text}</p>
          </div>
        )}
        <small>
          Educational explanations can contain errors. Real investments involve
          risk.
        </small>
      </section>
    </>
  );
}
