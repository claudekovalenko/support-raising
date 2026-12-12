-- Growing the community: who invited whom, how each partner joined, and the admin's invite link.
ALTER TABLE members ADD COLUMN invited_by INTEGER REFERENCES members (id) ON DELETE SET NULL;
ALTER TABLE members ADD COLUMN joined_via TEXT NOT NULL DEFAULT '';  -- 'invite-link', 'friend', 'request', 'list', 'admin'

CREATE TABLE settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
