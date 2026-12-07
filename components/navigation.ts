export const views = [
  "home",
  "learn",
  "market",
  "portfolio",
  "lab",
  "quests",
  "friends",
  "mentor",
  "profile",
  "more",
  "notices",
  "admin",
  "legal",
  "help",
] as const;
export type View = (typeof views)[number];
export const titles: Record<View, string> = {
  home: "Dashboard",
  learn: "Academy",
  market: "Market simulator",
  portfolio: "Portfolio",
  lab: "Finance lab",
  quests: "Quests",
  friends: "Friends league",
  mentor: "Finance Coach",
  more: "More",
  profile: "Profile & settings",
  notices: "Notifications",
  admin: "Administration",
  legal: "Terms & privacy",
  help: "Help & User Guide",
};

export const primarySections = [
  ["home", "Home"],
  ["learn", "Learn"],
  ["market", "Market"],
  ["mentor", "Coach"],
  ["more", "More"],
] as const;
export type Section = (typeof primarySections)[number][0];

export function parentSection(view: View): Section | null {
  if (view === "notices") return null;
  if (view === "quests") return "learn";
  if (view === "portfolio") return "market";
  if (primarySections.some(([item]) => item === view)) return view as Section;
  return "more";
}
export const sectionPages = {
  learn: [["learn", "Academy"], ["quests", "Daily practice & quests"]],
  market: [["market", "Exchange"], ["portfolio", "Portfolio & orders"]],
} as const;
export const pathFor = (view: View) => view === "home" ? "/" : "/" + view;
