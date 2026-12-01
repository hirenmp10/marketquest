"use client";
import { useState } from "react";
import { useGame, PageHead } from "./shared";
export default function Notices() {
  const { s, cmd } = useGame(),
    [status, setStatus] = useState(() =>
      typeof Notification !== "undefined" ? Notification.permission : "",
    );
  return (
    <>
      <PageHead
        eyebrow="WORKSPACE"
        title="Notifications"
        sub="Your learning reminders and scheduled updates."
      />
      <section className="panel feature">
        {s.notices.length ? (
          s.notices.map((n, i) => (
            <p key={i}>
              {n.day} · {n.body}
            </p>
          ))
        ) : (
          <p className="empty">Your notification inbox is clear.</p>
        )}
        {status && (
          <button
            className="secondary"
            disabled={status === "denied"}
            onClick={async () => {
              const p = await Notification.requestPermission();
              setStatus(p);
              if (p === "granted") await cmd("state");
            }}
          >
            Browser notifications · {status}
          </button>
        )}
      </section>
    </>
  );
}
