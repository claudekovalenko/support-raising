-- Community: partners share with one another, pray for each other, and reply.

-- Opt in to appear in the "carrying this together" list, with a short line about yourself.
ALTER TABLE members ADD COLUMN show_in_community INTEGER NOT NULL DEFAULT 0;
ALTER TABLE members ADD COLUMN about TEXT NOT NULL DEFAULT '';

CREATE TABLE posts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  member_id INTEGER NOT NULL REFERENCES members (id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('praise', 'prayer', 'word')), -- praise report, prayer need, something I sensed
  body TEXT NOT NULL,
  hidden INTEGER NOT NULL DEFAULT 0,          -- the admin can hide a post
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE INDEX posts_created ON posts (id DESC);

CREATE TABLE post_prayers (
  post_id INTEGER NOT NULL REFERENCES posts (id) ON DELETE CASCADE,
  member_id INTEGER NOT NULL REFERENCES members (id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  PRIMARY KEY (post_id, member_id)
);

CREATE TABLE post_replies (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  post_id INTEGER NOT NULL REFERENCES posts (id) ON DELETE CASCADE,
  member_id INTEGER NOT NULL REFERENCES members (id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  hidden INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE INDEX post_replies_post ON post_replies (post_id);

-- Dated progress notes on an idea from prayer ("Met with two pastors this week..."), so
-- partners can follow how it is being tested and confirmed over time.
CREATE TABLE leading_notes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  leading_id INTEGER NOT NULL REFERENCES leadings (id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE INDEX leading_notes_leading ON leading_notes (leading_id);
