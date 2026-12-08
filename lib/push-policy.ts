export const pushCategories = {
  mission: {
    label: "Daily mission",
    body: "Your next learning mission is ready.",
    path: "/quests",
  },
  revision: {
    label: "Due revision",
    body: "You have a concept ready to revisit.",
    path: "/learn",
  },
  weekly: {
    label: "Weekly review",
    body: "Your weekly learning review is ready.",
    path: "/quests",
  },
  achievement: {
    label: "Achievement earned",
    body: "Open MarketQuest to see your latest achievement.",
    path: "/quests",
  },
  invitation: {
    label: "Private league invitations",
    body: "Check your private league activity.",
    path: "/friends",
  },
  cooperative: {
    label: "Cooperative challenge",
    body: "A private learning challenge is available.",
    path: "/friends",
  },
} as const;
export type PushCategory = keyof typeof pushCategories;
export const defaultPushCategories: PushCategory[] = ["mission"];

export function pushEndpoint(raw: string) {
  try {
    const u = new URL(raw);
    if (
      u.protocol !== "https:" ||
      u.port ||
      u.username ||
      u.password ||
      u.hash ||
      u.search ||
      u.href !== raw ||
      u.href.length > 2048
    )
      return null;
    if (
      u.hostname === "fcm.googleapis.com" &&
      /^\/fcm\/send\/[\w:.-]+$/.test(u.pathname)
    )
      return u;
    if (
      u.hostname === "updates.push.services.mozilla.com" &&
      /^\/wpush\/v2\/[\w-]+$/.test(u.pathname)
    )
      return u;
    if (
      u.hostname === "web.push.apple.com" &&
      /^\/[\w\/+=.-]+$/.test(u.pathname)
    )
      return u;
    return null;
  } catch {
    return null;
  }
}

export const privatePushCopy = {
  body: "Your MarketQuest device notifications are connected.",
  path: "/notices",
};
