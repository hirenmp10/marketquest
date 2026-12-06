"use client";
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
