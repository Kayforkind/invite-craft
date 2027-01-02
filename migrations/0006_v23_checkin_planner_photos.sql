-- Migration 0006: Guest RSVP Edit Tokens, Door Check-In, Table Assignments,
-- Scoped Caterer/Planner Read-Only Token, Dynamic R2 WebP OG Cards & Moderated Guest Photo Drop

ALTER TABLE invites ADD COLUMN planner_token_hash TEXT NOT NULL DEFAULT '';
ALTER TABLE invites ADD COLUMN og_card_url TEXT NOT NULL DEFAULT '';
ALTER TABLE invites ADD COLUMN og_card_locked INTEGER NOT NULL DEFAULT 0;

ALTER TABLE rsvps ADD COLUMN edit_token_hash TEXT NOT NULL DEFAULT '';
ALTER TABLE rsvps ADD COLUMN checked_in INTEGER NOT NULL DEFAULT 0;
ALTER TABLE rsvps ADD COLUMN checked_in_at TEXT NOT NULL DEFAULT '';
ALTER TABLE rsvps ADD COLUMN table_label TEXT NOT NULL DEFAULT '';
ALTER TABLE rsvps ADD COLUMN updated_at TEXT NOT NULL DEFAULT '';

CREATE TABLE IF NOT EXISTS guest_photos (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL,
  author_name TEXT NOT NULL,
  caption TEXT NOT NULL DEFAULT '',
  r2_key TEXT NOT NULL,
  media_url TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'visible', 'hidden')),
  created_at TEXT NOT NULL,
  FOREIGN KEY (slug) REFERENCES invites(slug) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_guest_photos_slug ON guest_photos(slug, created_at DESC);
