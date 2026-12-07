import { createHash } from "node:crypto";
import { dayIST } from "./curriculum";
import type { Tx } from "./db";

export function evidenceKey(
  objective: string,
  prompt: string,
  choices: string[],
) {
  const fingerprint = createHash("sha256")
    .update(JSON.stringify([objective, prompt, [...choices].sort()]))
    .digest("hex");
  return "evidence/" + objective + "/" + fingerprint;
}

export async function claimExercise(
  tx: Tx,
  owner: string,
  objective: string,
  prompt: string,
  choices: string[],
) {
  const kind = evidenceKey(objective, prompt, choices);
  const recorded = await tx.rows(
    "INSERT INTO activities(owner,day,kind) SELECT ?,?,? WHERE NOT EXISTS (SELECT 1 FROM activities WHERE owner=? AND kind=?) ON CONFLICT DO NOTHING RETURNING kind",
    [owner, dayIST(), kind, owner, kind],
  );
  return recorded.length > 0;
}
