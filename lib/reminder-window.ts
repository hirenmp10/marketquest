export const timeZones = [
  "Asia/Kolkata",
  "Asia/Singapore",
  "Europe/London",
  "America/New_York",
  "UTC",
] as const;
export type ReminderPreferences = {
  remind?: string;
  reminder?: string;
  zone?: string;
  emailRemind?: boolean;
  quietFrom?: string;
  quietUntil?: string;
};
export function reminderWindow(p: ReminderPreferences, date: Date) {
  const zone = timeZones.includes(p.zone as (typeof timeZones)[number])
    ? p.zone
    : "Asia/Kolkata";
  const clock = new Intl.DateTimeFormat("en-GB", {
    timeZone: zone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(date);
  const start = p.quietFrom || "21:00",
    end = p.quietUntil || "08:00",
    quiet =
      start > end
        ? clock >= start || clock < end
        : clock >= start && clock < end;
  return {
    due: p.remind === "on" && clock >= (p.reminder || "18:00") && !quiet,
    quiet,
    day: new Intl.DateTimeFormat("en-CA", {
      timeZone: zone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(date),
  };
}
