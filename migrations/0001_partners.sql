-- Partners, updates, prayer requests, and ideas from prayer ("leadings") with partner responses.

CREATE TABLE members (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE,                 -- lower case, the Google account email
  name TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'declined')),
  pray INTEGER NOT NULL DEFAULT 0,            -- how they partner (intentions; no money moves here)
  give_monthly INTEGER NOT NULL DEFAULT 0,
  monthly_amount INTEGER,                     -- whole dollars, intention only
  give_one_time INTEGER NOT NULL DEFAULT 0,
  church TEXT NOT NULL DEFAULT '',            -- church they'd connect, if any
  hear_email INTEGER NOT NULL DEFAULT 1,      -- how they want to hear from me
  hear_text INTEGER NOT NULL DEFAULT 0,
  hear_signal INTEGER NOT NULL DEFAULT 0,
  notes TEXT NOT NULL DEFAULT '',             -- private to the admin
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  approved_at TEXT,
  last_sign_in_at TEXT
);
CREATE INDEX members_status ON members (status);

CREATE TABLE updates (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date TEXT NOT NULL,                         -- YYYY-MM-DD
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',              -- paragraphs separated by a blank line
  prayer TEXT NOT NULL DEFAULT '',            -- one prayer request per line
  published INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

CREATE TABLE prayer_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  member_id INTEGER NOT NULL REFERENCES members (id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'prayed')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

-- Ideas I sense the Lord putting on my heart. Private until shared with partners.
CREATE TABLE leadings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  sensed TEXT NOT NULL DEFAULT '',            -- what I sensed in prayer
  scripture TEXT NOT NULL DEFAULT '',         -- passages it rests on / is weighed against
  status TEXT NOT NULL DEFAULT 'praying' CHECK (status IN ('praying', 'confirmed', 'acting', 'set-aside')),
  shared INTEGER NOT NULL DEFAULT 0,          -- 1 = partners can see it and respond
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);

-- Partners praying over a shared leading, and what they sense or a Scripture they'd add.
CREATE TABLE leading_responses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  leading_id INTEGER NOT NULL REFERENCES leadings (id) ON DELETE CASCADE,
  member_id INTEGER NOT NULL REFERENCES members (id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  hidden INTEGER NOT NULL DEFAULT 0,          -- the admin can hide a response
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
CREATE INDEX leading_responses_leading ON leading_responses (leading_id);

CREATE TABLE leading_prayers (
  leading_id INTEGER NOT NULL REFERENCES leadings (id) ON DELETE CASCADE,
  member_id INTEGER NOT NULL REFERENCES members (id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now')),
  PRIMARY KEY (leading_id, member_id)
);

INSERT INTO updates (date, title, body, prayer, published) VALUES (
  '2026-12-12',
  'Welcome, partner',
  'Thank you for carrying this vision with me. This is where I''ll share updates and prayer requests as the work in Los Angeles takes shape.

For now I''m praying and preparing: shaping the vision and setting up the right foundation before anything goes public.',
  'Wisdom on the timing and the right structure for receiving support.
Open doors with local churches in Los Angeles.',
  1
);
