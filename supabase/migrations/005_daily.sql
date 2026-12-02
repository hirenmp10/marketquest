CREATE TABLE IF NOT EXISTS daily_sessions(
 owner text NOT NULL REFERENCES profiles ON DELETE CASCADE,
 day text NOT NULL, plan text NOT NULL, result text, opened integer NOT NULL DEFAULT 0,
 PRIMARY KEY(owner,day)
);
CREATE TABLE IF NOT EXISTS tutor_notes(
 owner text NOT NULL REFERENCES profiles ON DELETE CASCADE,
 key text NOT NULL, body text NOT NULL, created text NOT NULL,
 PRIMARY KEY(owner,key)
);
CREATE TABLE IF NOT EXISTS order_checks(
 order_id text PRIMARY KEY REFERENCES orders(id) ON DELETE CASCADE,
 last_tick integer NOT NULL
);
