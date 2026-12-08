import { dayIST } from "./curriculum";
import { challenge } from "./challenges";
import { randomBytes, randomUUID } from "node:crypto";
import { DomainError, mode, type Tx } from "./db";
import { verifiedAdult } from "./privacy";
export async function leagueEligible(tx: Tx, owner: string) {
  const hosted = mode() === "hosted";
  const [profile] = await tx.rows<{ adult: number; share: number; meta?: Record<string, unknown> }>(
    `SELECT p.adult,p.share${hosted ? ",u.raw_app_meta_data AS meta" : ""} FROM profiles p
    ${hosted ? "JOIN auth.users u ON u.id::text=p.id AND u.email_confirmed_at IS NOT NULL AND (u.banned_until IS NULL OR u.banned_until<=now())" : ""}
    WHERE p.id=?`, [owner],
  );
  return !!(profile?.adult && profile.share && (!hosted || verifiedAdult(profile.meta ?? {})));
}
export async function requireLeagueEligibility(tx: Tx, owner: string) {
  if (!await leagueEligible(tx, owner))
    throw new DomainError("Private leagues require server-verified adult eligibility and active sharing consent.", 403);
}
export async function leagues(tx: Tx, owner: string) {
  if (!await leagueEligible(tx, owner)) return [];
  const rows = await tx.rows<{
    id: string;
    name: string;
    creator: string;
    invite: string;
    expires: string;
  }>(
    "SELECT g.* FROM leagues g JOIN members m ON m.league=g.id WHERE m.owner=? AND g.id NOT IN (SELECT league FROM suspended_leagues)",
    [owner],
  );
  const groups = await Promise.all(
    rows.map(async (g) => {
      if (g.creator !== owner && !await leagueEligible(tx, g.creator)) return null;
      const hosted = mode() === "hosted";
      const people = await tx.rows<{ id: string; name: string; points: number; preferences: string; badges: number; meta?: Record<string, unknown> }>(
        `SELECT p.id,p.name,p.preferences,COUNT(DISTINCT a.kind) AS points,(SELECT COUNT(*) FROM xp WHERE owner=p.id AND event LIKE 'world/%') AS badges${hosted ? ",u.raw_app_meta_data AS meta" : ""}
         FROM members m JOIN profiles p ON p.id=m.owner
         ${hosted ? "JOIN auth.users u ON u.id::text=p.id AND u.email_confirmed_at IS NOT NULL AND (u.banned_until IS NULL OR u.banned_until<=now())" : ""}
         LEFT JOIN activities a ON a.owner=p.id AND a.day>=? AND (a.kind LIKE 'application/%' OR a.kind LIKE 'retention/%')
         WHERE m.league=? AND p.adult=1 AND p.share=1 AND NOT EXISTS(
          SELECT 1 FROM community_blocks b WHERE (b.owner=? AND b.blocked=m.owner) OR (b.blocked=? AND b.owner=m.owner)
         ) GROUP BY p.id,p.name,p.preferences${hosted ? ",u.raw_app_meta_data" : ""} ORDER BY points DESC,p.name`,
        [dayIST(new Date(Date.now() - 6 * 86400000)), g.id, owner, owner],
      );
      const members = people.filter((person) => !hosted || verifiedAdult(person.meta ?? {}))
        .map(({ id, name, points, preferences, badges }) => ({ id, name, points, mine: id === owner,
          badges: JSON.parse(preferences).shareAchievements === true ? badges : null }));
      return {
      id: g.id,
      creatorId: g.creator,
      name: g.name,
      mine: g.creator === owner,
      invite: g.creator === owner && new Date(g.expires).getTime() > Date.now() ? g.invite : null,
      expires: g.expires,
      challenge: await challenge(tx, g.id, owner, members.map(({ id }) => id)),
      members,
      };
    }),
  );
  return groups.filter((group) => group !== null);
}
export async function leaveMembership(tx: Tx, owner: string, league?: string) {
  const where = league ? "owner=? AND league=?" : "owner=?";
  const args = league ? [owner, league] : [owner];
  for (const table of ["group_quizzes", "group_budgets", "members"])
    await tx.run("DELETE FROM " + table + " WHERE " + where, args);
}
export async function groupAction(
  tx: Tx,
  owner: string,
  action: string,
  value: string,
) {
  await requireLeagueEligibility(tx, owner);
  if (action === "leave") {
    await tx.run("DELETE FROM leagues WHERE id=? AND creator=?", [
      value,
      owner,
    ]);
    await leaveMembership(tx, owner, value);
    return;
  }
  if (action === "renew" || action === "revoke") {
    const [group] = await tx.rows("SELECT 1 FROM leagues WHERE id=? AND creator=? AND id NOT IN (SELECT league FROM suspended_leagues)", [value, owner]);
    if (!group) throw new DomainError("Group owner access required", 403);
    await tx.run(
      "UPDATE leagues SET invite=?,expires=? WHERE id=? AND creator=?",
      [
        randomBytes(16).toString("hex"),
        new Date(action === "revoke" ? 0 : Date.now() + 7 * 86400000).toISOString(),
        value,
        owner,
      ],
    );
    return;
  }
  const [enrolment] = await tx.rows<{ value: string }>(
    "SELECT value FROM settings WHERE key='league_enrolment'",
  );
  if (enrolment?.value === "paused")
    throw new DomainError("New league memberships are paused", 409);
  const count = await tx.rows("SELECT league FROM members WHERE owner=?", [
    owner,
  ]);
  if (count.length >= 8)
    throw new DomainError("Eight leagues per learner are supported");
  let id: string = randomUUID();
  if (action === "create") {
    if (value.includes("@")) throw new DomainError("Use a private group nickname without email addresses.");
    await tx.run("INSERT INTO leagues VALUES(?,?,?,?,?)", [
      id,
      value,
      owner,
      randomBytes(16).toString("hex"),
      new Date(Date.now() + 7 * 86400000).toISOString(),
    ]);
  } else {
    if (!/^[a-f0-9]{20}(?:[a-f0-9]{12})?$/.test(value)) throw new DomainError("Invitation is invalid or expired");
    const [g] = await tx.rows<{ id: string; creator: string }>(
      "SELECT id,creator FROM leagues WHERE invite=? AND expires>? AND id NOT IN (SELECT league FROM suspended_leagues)",
      [value, new Date().toISOString()],
    );
    if (!g || !await leagueEligible(tx, g.creator)) throw new DomainError("Invitation is invalid or expired");
    const [already] = await tx.rows("SELECT 1 FROM members WHERE league=? AND owner=?", [g.id, owner]);
    if (already) return;
    const [blocked] = await tx.rows(
      "SELECT 1 FROM members m JOIN community_blocks b ON (b.owner=m.owner AND b.blocked=?) OR (b.blocked=m.owner AND b.owner=?) WHERE m.league=? LIMIT 1",
      [owner, owner, g.id],
    );
    if (blocked) throw new DomainError("Membership unavailable", 403);
    const [excluded] = await tx.rows(
      "SELECT owner FROM league_exclusions WHERE league=? AND owner=?",
      [g.id, owner],
    );
    if (excluded) throw new DomainError("Membership unavailable", 403);
    const [size] = await tx.rows<{ n: number }>("SELECT COUNT(*) AS n FROM members WHERE league=?", [g.id]);
    if (size.n >= 24) throw new DomainError("This private league has reached its member limit.");
    id = g.id;
    if (action === "bookmark") {
      await tx.run("INSERT INTO notices VALUES(?,?,?,?) ON CONFLICT DO NOTHING",
        [owner, "invitation", dayIST(), "You saved a private invitation for later."]);
      return;
    }
    await tx.run("INSERT INTO notices VALUES(?,?,?,?) ON CONFLICT DO NOTHING",
      [owner, "cooperative", dayIST(), "Your new private league has a cooperative challenge."]);
  }
  await tx.run("INSERT INTO members VALUES(?,?) ON CONFLICT DO NOTHING", [
    id,
    owner,
  ]);
}

export async function blockMember(tx: Tx, owner: string, league: string, blocked: string) {
  await requireLeagueEligibility(tx, owner);
  if (owner === blocked) throw new DomainError("Choose another member.");
  const [member] = await tx.rows(
    "SELECT 1 FROM members a JOIN members b ON a.league=b.league WHERE a.owner=? AND b.owner=? AND a.league=?",
    [owner, blocked, league],
  );
  if (!member) throw new DomainError("Shared league membership required", 403);
  await tx.run("INSERT INTO community_blocks VALUES(?,?) ON CONFLICT DO NOTHING", [owner, blocked]);
  const shared = await tx.rows<{ id: string; creator: string }>(
    "SELECT g.id,g.creator FROM leagues g JOIN members a ON a.league=g.id JOIN members b ON b.league=g.id WHERE a.owner=? AND b.owner=?", [owner, blocked],
  );
  for (const group of shared)
    await leaveMembership(tx, group.creator === owner ? blocked : owner, group.id);
}
