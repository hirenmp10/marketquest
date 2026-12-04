import assert from "node:assert/strict";
import postgres from "postgres";

const auth = "http://127.0.0.1:3195";
const mail = "http://127.0.0.1:3197";
const sql = postgres("postgres://postgres:mq-fixture-local-pg@127.0.0.1:3194/marketquest_audit");
const password = "Local-fixture-password-123";
const approved = "approved@example.test";

function authPost(path, body) {
  return fetch(auth + path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

const login = () => authPost("/token?grant_type=password", { email: approved, password });
const signup = (email) => authPost("/signup", {
  email,
  password,
  data: { adult: true, consent: true },
});

async function deny(email, status) {
  const response = await signup(email);
  assert.equal(response.status, status, await response.text());
  assert.equal((await sql`select id from auth.users where email = ${email}`).length, 0);
  assert.equal((await sql`select id from auth.identities where identity_data->>'email' = ${email}`).length, 0);
}

try {
  await sql`
    insert into marketquest_auth_private.approved_learners values
      (${approved}, now(), now(), 'pilot', null),
      ('stale@example.test', now(), now(), 'old', null),
      ('future@example.test', now(), now() + interval '1 day', 'pilot', null),
      ('revoked@example.test', now(), now(), 'pilot', now())
  `;
  await deny(approved, 403);
  await sql`insert into marketquest_auth_private.admission_policy (privacy_notice_version) values ('pilot')`;
  for (const email of ["stale@example.test", "future@example.test", "revoked@example.test", "unknown@example.test"]) {
    await deny(email, 403);
  }
  await sql`alter function public.mq_before_user_created(jsonb) rename to mq_admission_unavailable`;
  await deny(approved, 500);
  await sql`alter function public.mq_admission_unavailable(jsonb) rename to mq_before_user_created`;
  console.log("GoTrue denied missing policy, stale or future consent, revoked and unknown emails, and an unavailable hook without creating users or identities.");

  const response = await signup(approved);
  assert.equal(response.status, 200);
  const { id } = await response.json();
  assert.ok(id);
  const beforeConfirmation = await login();
  assert.equal((await beforeConfirmation.json()).error_code, "email_not_confirmed");

  const { messages } = await (await fetch(mail + "/api/v1/messages")).json();
  assert.equal(messages.length, 1);
  const message = await (await fetch(mail + "/api/v1/message/" + messages[0].ID)).json();
  const link = message.Text.match(/https?:\/\/[^\s)>]+\/verify\?[^\s)>]+/)?.[0];
  assert.ok(link, "Mailpit captured a verification link");
  const confirmation = await fetch(auth + "/verify" + new URL(link).search, { redirect: "manual" });
  assert.ok(new URL(confirmation.headers.get("location")).hash.includes("access_token="));
  const signedIn = await login();
  assert.equal(signedIn.status, 200);
  assert.equal((await signedIn.json()).user.id, id);

  const duplicate = await signup(approved);
  assert.equal(duplicate.status, 200, await duplicate.text());
  const users = await sql`select id from auth.users where email = ${approved}`;
  assert.equal(users.length, 1);
  assert.equal(users[0].id, id);
  const [{ count: identities }] = await sql`select count(*)::int from auth.identities where user_id = ${id}`;
  assert.equal(identities, 1);

  await sql`update marketquest_auth_private.approved_learners set revoked_at = now() where email = ${approved}`;
  const existingLogin = await login();
  assert.equal(existingLogin.status, 200);
  const session = await existingLogin.json();
  assert.equal(session.user.id, id);
  const refreshed = await authPost("/token?grant_type=refresh_token", { refresh_token: session.refresh_token });
  assert.equal(refreshed.status, 200);
  assert.equal((await refreshed.json()).user.id, id);
  console.log("Approved email required confirmation, duplicate signup kept one identity, and the existing learner retained password sign-in and refresh after registration approval was revoked.");
} finally {
  await sql.end();
}
