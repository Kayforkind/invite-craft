-- InviteCraft Migration 0002: Anti-Abuse Quarantine & Community Safety Reports

ALTER TABLE invites ADD COLUMN status TEXT NOT NULL DEFAULT 'active';

CREATE TABLE IF NOT EXISTS abuse_reports (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL,
  reason TEXT NOT NULL CHECK (reason IN ('phishing', 'impersonation', 'malicious_link', 'spam', 'inappropriate')),
  details TEXT NOT NULL DEFAULT '',
  reporter_ip_hash TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (slug) REFERENCES invites(slug) ON DELETE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_abuse_reports_unique_reporter
  ON abuse_reports(slug, reporter_ip_hash);

CREATE INDEX IF NOT EXISTS idx_abuse_reports_slug
  ON abuse_reports(slug, created_at DESC);
