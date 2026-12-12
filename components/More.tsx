"use client";
import { pathFor, titles, type View } from "./navigation";
import { ChevronRight, CircleHelp, FlaskConical, Settings2, ShieldCheck, Users, FileText } from "lucide-react";
import { PageHead, useGame } from "./shared";
import dynamic from "next/dynamic";
const ShareLink = dynamic(() => import("./ShareLink"));
const Lab = dynamic(() => import("./Lab"));
const Quests = dynamic(() => import("./Quests"));
const Friends = dynamic(() => import("./Friends"));
const Mentor = dynamic(() => import("./Mentor"));
const Notices = dynamic(() => import("./Notices"));
const Profile = dynamic(() => import("./Profile"));
const Help = dynamic(() => import("./Help"));
const Admin = dynamic(() => import("./Admin"));
const PrivacyNotice = dynamic(() => import("./PrivacyNotice"));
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
    case "more":
      return <MoreIndex />;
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
      return <PrivacyNotice />;
  }
}

function MoreIndex() {
  const { s, go } = useGame();
  const groups = [
    { heading: "Apply what you learn", items: [["lab", FlaskConical, "Calculators and expense tracker"], ...(!s.privateLearning ? [["friends", Users, "Private leagues and challenges"]] as const : [])] as const },
    { heading: "Account and support", items: [["profile", Settings2, "Study preferences and account security"], ["help", CircleHelp, "Searchable guide and installation"], ["legal", FileText, "Terms, privacy and guardian support"], ...(s.admin ? [["admin", ShieldCheck, "Authorized administration"]] as const : [])] as const },
  ];
  return <>
    <PageHead eyebrow="MARKETQUEST" title="More" sub="Calculators, account settings and help." />
    <div className="dashboard-grid">
      {groups.map(({ heading, items }) => <section key={heading} className="panel feature">
        <h2>{heading}</h2>
        {items.map(([destination, Icon, detail]) => (
          <a key={destination} href={pathFor(destination)} className="quickrow more-link" onClick={(event) => {
            if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            go(destination);
          }}>
            <Icon aria-hidden="true" /><span className="grow"><b>{titles[destination]}</b><small>{detail}</small></span>
            <ChevronRight size={16} aria-hidden="true" />
          </a>
        ))}
      </section>)}
    </div>
    <section className="panel feature"><h2>Invite someone to learn</h2><p>Share the public app or use a separate invitation for a private league.</p><div data-tour-anchor="share-app"><ShareLink /></div></section>
  </>;
}
