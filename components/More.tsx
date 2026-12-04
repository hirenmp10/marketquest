"use client";
import { PageHead } from "./shared";
import type { View } from "./navigation";
import dynamic from "next/dynamic";
const Lab = dynamic(() => import("./Lab"));
const Quests = dynamic(() => import("./Quests"));
const Friends = dynamic(() => import("./Friends"));
const Mentor = dynamic(() => import("./Mentor"));
const Notices = dynamic(() => import("./Notices"));
const Profile = dynamic(() => import("./Profile"));
const Help = dynamic(() => import("./Help"));
const Admin = dynamic(() => import("./Admin"));
export default function More({
  view,
  toggleTheme,
  theme,
}: {
  view: View;
  toggleTheme: () => void;
  theme: string;
}) {
  switch (view) {
    case "profile":
      return <Profile theme={theme} toggle={toggleTheme} />;
    case "quests":
      return <Quests />;
    case "friends":
      return <Friends />;
    case "lab":
      return <Lab />;
    case "mentor":
      return <Mentor />;
    case "help":
      return <Help />;
    case "admin":
      return <Admin />;
    case "notices":
      return <Notices />;
    default:
      return (
        <>
          <PageHead
            eyebrow="MARKETQUEST"
            title="Terms & privacy"
            sub="Draft for review before public deployment."
          />
          <section className="panel feature prose">
            <h2>Educational use</h2>
            <p>
              All trading funds and prices are fictional. Simulated performance
              does not predict real returns. Lessons offer general education.
              They do not provide personalized investment advice. AI output may
              contain errors.
            </p>
            <h2>Data and choices</h2>
            <p>
              The local demo stores a random session identifier in an HTTP-only
              cookie. The server stores your nickname, preferences, learning
              attempts and virtual portfolio. Hosted authentication also uses an
              email address. Please keep real financial and identity details out
              of notes.
            </p>
            <p>
              Learning profiles are private by default. Adults may opt into
              private leagues that share their nickname and weekly XP.
              Withdrawing consent leaves joined leagues and closes owned
              leagues. Delete your records in Profile & settings.
            </p>
            <h2>External services</h2>
            <p>
              Configured generation sends curriculum material to the selected
              provider. Personal journal entries stay in your workspace.
              Reminders are optional. Contact and grievance procedures require a
              named operator before public launch.
            </p>
          </section>
        </>
      );
  }
}
