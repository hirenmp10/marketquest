CREATE TABLE IF NOT EXISTS push_devices (
  id text PRIMARY KEY,
  owner text NOT NULL REFERENCES profiles ON DELETE CASCADE,
  envelope text NOT NULL,
  renewed text NOT NULL,
  last_attempted text NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS push_devices_owner_idx ON push_devices(owner);
CREATE TABLE IF NOT EXISTS push_deliveries (
  device text REFERENCES push_devices ON DELETE CASCADE,
  slot text NOT NULL,
  created text NOT NULL,
  PRIMARY KEY(device,slot)
);
CREATE INDEX IF NOT EXISTS push_deliveries_created_idx ON push_deliveries(created);
CREATE TABLE IF NOT EXISTS community_blocks (
  owner text REFERENCES profiles ON DELETE CASCADE,
  blocked text REFERENCES profiles ON DELETE CASCADE,
  PRIMARY KEY(owner,blocked),
  CHECK(owner<>blocked)
);
CREATE INDEX IF NOT EXISTS community_blocks_reverse_idx ON community_blocks(blocked,owner);
