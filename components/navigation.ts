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
  "notices",
  "admin",
  "legal",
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
  mentor: "AI mentor",
  profile: "Profile & settings",
  notices: "Notifications",
  admin: "Administration",
  legal: "Terms & privacy",
};
