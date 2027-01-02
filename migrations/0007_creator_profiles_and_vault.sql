-- v2.4.0: Creator Profiles, Saved Preferences & Cloud Saved Items Vault
-- Strictly additive migration preserving all existing invites, rsvps, blessings, guest_photos & registrations.

CREATE TABLE IF NOT EXISTS creator_profiles (
  email TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  location TEXT NOT NULL DEFAULT '',
  avatar_color TEXT NOT NULL DEFAULT '#2563EB',
  password_hash TEXT NOT NULL,
  session_secret TEXT NOT NULL,
  preferences_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS creator_saved_items (
  id TEXT PRIMARY KEY,
  owner_email TEXT NOT NULL,
  item_type TEXT NOT NULL DEFAULT 'draft',
  title TEXT NOT NULL,
  occasion TEXT NOT NULL DEFAULT '',
  theme_id TEXT NOT NULL DEFAULT 'cathedral-gold',
  slug TEXT NOT NULL DEFAULT '',
  share_url TEXT NOT NULL DEFAULT '',
  manage_token TEXT NOT NULL DEFAULT '',
  config_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_creator_saved_items_owner
  ON creator_saved_items(owner_email, updated_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS idx_creator_saved_items_owner_slug
  ON creator_saved_items(owner_email, slug)
  WHERE slug != '';
