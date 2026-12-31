-- Migration 0004: Dietary/Shuttle RSVP Fields, Auto-Archive Expiry & Moderated Blessings Wall
-- Safe additive columns with defaults for existing production rows.

ALTER TABLE rsvps ADD COLUMN dietary TEXT NOT NULL DEFAULT '';
ALTER TABLE rsvps ADD COLUMN allergies TEXT NOT NULL DEFAULT '';
ALTER TABLE rsvps ADD COLUMN shuttle_needed INTEGER NOT NULL DEFAULT 0;

ALTER TABLE invites ADD COLUMN expires_at TEXT NOT NULL DEFAULT '';

CREATE TABLE IF NOT EXISTS blessings (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL,
  author_name TEXT NOT NULL,
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'visible',
  created_at TEXT NOT NULL,
  FOREIGN KEY (slug) REFERENCES invites(slug) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_blessings_slug ON blessings(slug, created_at DESC);
