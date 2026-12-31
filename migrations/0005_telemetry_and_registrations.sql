-- Migration 0005: InviteCraft Telemetry Funnel & Registration Ledger
-- Mirrors NavigatorsLab ecosystem telemetry while storing granular InviteCraft card usage.

CREATE TABLE IF NOT EXISTS invite_telemetry (
  id TEXT PRIMARY KEY,
  event_type TEXT NOT NULL,
  slug TEXT NOT NULL DEFAULT '',
  visitor_id TEXT NOT NULL DEFAULT '',
  user_email TEXT NOT NULL DEFAULT '',
  device TEXT NOT NULL DEFAULT 'desktop',
  country TEXT NOT NULL DEFAULT '',
  meta_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_invite_telemetry_created ON invite_telemetry(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_invite_telemetry_slug ON invite_telemetry(slug, event_type);

CREATE TABLE IF NOT EXISTS invite_registrations (
  email TEXT PRIMARY KEY,
  name TEXT NOT NULL DEFAULT '',
  location TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT 'creator',
  source TEXT NOT NULL DEFAULT 'invite-craft',
  visitor_id TEXT NOT NULL DEFAULT '',
  country TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_invite_reg_created ON invite_registrations(created_at DESC);
