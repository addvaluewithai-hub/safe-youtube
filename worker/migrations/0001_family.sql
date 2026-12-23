-- One household. Created when a parent sets the PIN; every device of theirs carries its own secret.
CREATE TABLE families (
  id TEXT PRIMARY KEY,
  created_at INTEGER NOT NULL,
  child_name TEXT NOT NULL DEFAULT '',
  tz TEXT NOT NULL DEFAULT 'Africa/Cairo',
  report_hour INTEGER NOT NULL DEFAULT 21,
  -- when the next daily report is due
  next_report_at INTEGER NOT NULL,
  -- 1 after the "nothing happened today" email, until there is activity again
  idle INTEGER NOT NULL DEFAULT 0,
  -- approved channels, playlists and videos, to put them back on a wiped device
  backup TEXT
);

CREATE TABLE devices (
  id TEXT PRIMARY KEY,
  family_id TEXT NOT NULL REFERENCES families(id),
  secret_hash TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE parents (
  id TEXT PRIMARY KEY,
  family_id TEXT NOT NULL REFERENCES families(id),
  email TEXT NOT NULL,
  -- waiting: the confirmation email is on its way; blocked: it couldn't be sent yet (tried again later); active; off: unsubscribed
  status TEXT NOT NULL DEFAULT 'waiting',
  token TEXT NOT NULL UNIQUE,
  created_at INTEGER NOT NULL,
  tried_at INTEGER NOT NULL DEFAULT 0,
  UNIQUE (family_id, email)
);
CREATE INDEX parents_email ON parents (email, status);

-- The activity log. Rows are only ever added.
CREATE TABLE events (
  id TEXT PRIMARY KEY,
  family_id TEXT NOT NULL REFERENCES families(id),
  kind TEXT NOT NULL,
  at INTEGER NOT NULL,
  -- watch and session: how long, in seconds. It can grow while the video is playing.
  seconds INTEGER NOT NULL DEFAULT 0,
  data TEXT NOT NULL DEFAULT '{}',
  received_at INTEGER NOT NULL,
  -- seconds already told to the parents; -1 = not in any report yet. So a phone that was offline for days, or a
  -- video still playing at report time, is never missed and never counted twice.
  reported INTEGER NOT NULL DEFAULT -1
);
CREATE INDEX events_family ON events (family_id, at);
CREATE INDEX families_due ON families (next_report_at);
CREATE INDEX events_kind ON events (family_id, kind, at);

-- The database itself refuses to lose or rewrite the log, whatever the code above it does.
CREATE TRIGGER events_keep BEFORE DELETE ON events
BEGIN
  SELECT RAISE(ABORT, 'the activity log cannot be deleted');
END;
CREATE TRIGGER events_fixed BEFORE UPDATE ON events
WHEN NEW.id <> OLD.id OR NEW.family_id <> OLD.family_id OR NEW.kind <> OLD.kind OR NEW.at <> OLD.at OR NEW.data <> OLD.data OR NEW.seconds < OLD.seconds
BEGIN
  SELECT RAISE(ABORT, 'the activity log cannot be changed');
END;
CREATE TRIGGER families_keep BEFORE DELETE ON families
BEGIN
  SELECT RAISE(ABORT, 'a family with an activity log cannot be deleted');
END;

-- Codes for getting a wiped device back
CREATE TABLE codes (
  email TEXT PRIMARY KEY,
  code_hash TEXT NOT NULL,
  expires INTEGER NOT NULL,
  tries INTEGER NOT NULL DEFAULT 0
);

-- Simple counters against abuse
CREATE TABLE limits (
  key TEXT PRIMARY KEY,
  n INTEGER NOT NULL,
  until INTEGER NOT NULL
);
