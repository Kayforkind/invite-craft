-- InviteCraft D1 Schema (SQLite / Cloudflare D1)
-- Isolated tables for NavigatorsLab Invite Studio hosted links & live guest RSVPs.

CREATE TABLE IF NOT EXISTS invites (
  slug TEXT PRIMARY KEY,
  manage_token_hash TEXT NOT NULL,
  title TEXT NOT NULL,
  occasion TEXT NOT NULL,
  theme_id TEXT NOT NULL,
  event_date TEXT NOT NULL,
  config_json TEXT NOT NULL,
  views INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_invites_created_at ON invites(created_at DESC);

CREATE TABLE IF NOT EXISTS rsvps (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL,
  guest_name TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('accept', 'decline')),
  guest_count INTEGER NOT NULL DEFAULT 1,
  attending_events_json TEXT NOT NULL DEFAULT '[]',
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  FOREIGN KEY (slug) REFERENCES invites(slug) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_rsvps_slug_created ON rsvps(slug, created_at DESC);

CREATE TABLE IF NOT EXISTS rate_limits (
  bucket_key TEXT PRIMARY KEY,
  hits INTEGER NOT NULL DEFAULT 0,
  window_start INTEGER NOT NULL
);
