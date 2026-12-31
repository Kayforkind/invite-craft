-- InviteCraft Migration 0003: Invitation PIN, Per-Event PINs & Creator Forgot-PIN Recovery

ALTER TABLE invites ADD COLUMN invite_pin_enabled INTEGER NOT NULL DEFAULT 0;
ALTER TABLE invites ADD COLUMN invite_pin_hash TEXT NOT NULL DEFAULT '';
ALTER TABLE invites ADD COLUMN invite_pin_hint TEXT NOT NULL DEFAULT '';
ALTER TABLE invites ADD COLUMN event_pins_json TEXT NOT NULL DEFAULT '{}';
ALTER TABLE invites ADD COLUMN recovery_passphrase_hash TEXT NOT NULL DEFAULT '';
ALTER TABLE invites ADD COLUMN recovery_hint TEXT NOT NULL DEFAULT '';
ALTER TABLE invites ADD COLUMN pin_version INTEGER NOT NULL DEFAULT 1;
