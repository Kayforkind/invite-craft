# Security Policy & Anti-Abuse Threat Assessment

## Reporting a Vulnerability or Suspicious Invite
- **Suspicious / Phishing Invite Link:** Click **"Report suspicious invite"** at the bottom of any hosted invitation (links receiving 3 distinct IP reports are automatically quarantined with HTTP `451`).
- **Code / Infrastructure Vulnerability:** Report privately via GitHub Security Advisories at `https://github.com/Kayforkind/invite-craft/security/advisories/new`.

---

## Threat Model & Enforced Controls (Anti-Phishing & Anti-Abuse)

Because InviteCraft lets public users publish shareable links under `navigatorslab.com/invite/<slug>`, the platform enforces defense-in-depth protections against bad actors trying to abuse the domain for phishing, malware redirects, spam, or guest tracking:

| Threat Vector | How Attackers Try to Abuse Invite Sites | Enforced Control in InviteCraft |
| :--- | :--- | :--- |
| **Phishing & Financial Scams** | Fake bank alerts, crypto seed-phrase/airdrop lures, IRS/courier notices disguised as event cards | Deterministic content filter ([shared/contentGuard.ts](shared/contentGuard.ts)) runs in both Studio & Worker (`POST/PUT /api/invites`, `POST /rsvp`), rejecting phishing & scam patterns with HTTP `400` and structured observability logs. |
| **Brand Impersonation Slugs** | Creating `/invite/paypal-verify`, `/invite/coinbase-airdrop`, `/invite/apple-id` | Slug sanitizer + impersonation blocklist blocks financial, crypto, government, and login/security slug patterns. |
| **Malicious Open Redirects** | Putting `https://evil-phish.example/login` or `bit.ly/...` in "Get Directions" or event buttons | Strict `isAllowedMapUrl()` domain allowlist accepts **only** Google Maps, Apple Maps, OpenStreetMap, and Waze. All arbitrary external links & URL shorteners in free text are rejected. |
| **Guest IP Tracking Pixels** | Embedding `https://attacker.com/track.png` as a hero or event photo to harvest guest IPs | Strict `isAllowedImageSource()` allowlist permits **only** same-origin `/showcase/*.webp`, R2 `/api/media/invites/*.webp`, or inline raster data URIs; `Content-Security-Policy` locks `img-src 'self' data: blob:`. |
| **Parasitic SEO Spam** | Hosting keyword-stuffed spam pages to borrow `navigatorslab.com` search rank | User-created `/invite/<slug>` pages emit `X-Robots-Tag: noindex, nofollow` and `<meta name="robots" content="noindex, nofollow" />`, plus `rel="nofollow noopener noreferrer"` on outbound links. |
| **Unreported Bad Links** | Novel social-engineering invites slipping past keyword rules | Every hosted invite displays a transparent `"User-created invitation"` trust notice + 1-click **Report suspicious invite** (`POST /api/invites/:slug/report`). Reached by `>= 3` distinct reporter IPs, the invite auto-quarantines (`status = 'quarantined'`, HTTP `451`). |
| **EXIF / GPS Privacy Leakage** | Guests downloading host photos containing home GPS coordinates | Browser canvas re-encodes every uploaded photo to EXIF-stripped `image/webp` (`<= 960px`); Worker verifies `RIFF....WEBP` magic bytes (`<= 350 KB`). |
| **IDOR & RSVP PII Theft** | Editing someone else's wedding invite or scraping guest names/notes | 192-bit CSPRNG `manageToken` stored strictly as `SHA-256` hash in D1 and verified in constant time via `X-Manage-Token` on `PUT`, `DELETE`, and `GET /rsvps`. |
| **Mass Spam & Bot Floods** | Automated scripts generating thousands of spam links or fake RSVPs | Per-IP rate limiting in D1 (`8 publishes/hour`, `30 RSVPs/hour`, `30 WebP uploads/hour`, `12 reports/hour`) + silent honeypot trap on RSVP forms. |
| **XSS & Script Breakout** | Injecting `</script><script>...` into invitation titles, OG tags, or standalone HTML export | Strict HTML escaping (`escapeHtml`) + JSON script escaping (`escapeJsonForHtmlScript`) + strict CSP (`object-src 'none'`, `frame-src` pinned strictly to Google Maps). |
| **Unauthorized Viewing of Private Invites / Events** | Uninvited guests opening private links or scraping HTML source / OpenGraph previews for venue addresses | Master Invitation PIN & Per-Event PINs are hashed with salted `PBKDF2-HMAC-SHA256` (`50,000` iterations) and stripped from `config_json`. Locked invites return only `LockedInviteSummary` (zero venue/map/photo/event leakage), OG cards redact venue/date, and per-event unlocks + RSVPs require a signed `HMAC-SHA256` `X-Unlock-Token` bound to `pin_version` (rate-limited at `15–20` attempts per 15 min per IP). |
| **Creator Forgot PIN / Lockout & Leaked PIN Rotation** | Host forgets an invitation or event PIN, or a PIN leaks to a public group chat | Creators verify ownership via `X-Manage-Token` **or** a PBKDF2-hashed optional Recovery Passphrase (`POST /api/invites/:slug/host-verify` & `/reset-pins`, rate-limited at `10` attempts / 15 min), create brand-new Invitation and Per-Event PINs, optionally rotate their Host Manage Key, and bump `pin_version` to immediately revoke all old guest unlock tokens. |
