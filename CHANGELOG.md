# Changelog

All notable changes to **InviteCraft Studio** by NavigatorsLab are documented here.

## [2.2.0] — 2027-01-01

### Added
- **Remote MCP Server Expanded to 8 Tools + Resource Template:**
  - `update_published_invitation` — Patch live hosted invitations (`venue_name`, `headline`, `event_date_iso`, `music_preset`, `ritual_type`, `events`, etc.) via `slug` + host `manage_token` while preserving existing photos and PBKDF2 PIN hashes.
  - `moderate_guest_blessing` — Show, hide, or permanently delete guestbook blessings on the Blessings Wall via MCP (`destructiveHint: true`).
  - `resources/templates/list` + parameterized `resources/read` (`invitecraft://templates/{template_id}`) returning full cultural profiles and direct `?template=<id>` Studio/Gallery URLs.
  - Added clean `HEAD /invite/mcp` support (`200 OK`) for link and health checkers.
- **Direct Shareable Template Deep-Links (`?template=<id>`):**
  - Open any of the 40 templates straight inside Studio (`https://navigatorslab.com/invite/?template=ramadan-iftar-majlis`) or auto-open its live preview modal in Gallery (`https://navigatorslab.com/invite/gallery?template=hanukkah-festival-lights`).
- **Gallery Live Preview & Accessibility Upgrades:**
  - Added a **Mobile / Desktop** layout switcher and **Copy Direct Link** button inside the Gallery preview modal.
  - Added `Escape`-key modal dismissal, backdrop-click close, keyboard-accessible preview cards (`Enter` / `Space`), and search matching across ritual labels and theme names.
- **In-Studio AI / MCP Quick-Connect Modal & JSON Project Backup:**
  - Added topbar **AI / MCP** modal with 1-click Claude Connector, Claude Code CLI, Antigravity/Cursor/Windsurf JSON config, Official MCP Registry link (`io.github.Kayforkind/invite-craft`), and a pre-filled starter prompt matching the active draft.
  - Added free **Export JSON** / **Import JSON** project backup and restore (`inviteConfigSchema`-validated).
- **Host RSVP Search & Quick Filters:**
  - Instant search (`guest`, `dietary`, `allergies`, `events`, `note`) and filter pills (`All`, `Accepts`, `Declines`, `Shuttle`) inside the Host Dashboard modal.

### Fixed
- **Official MCP Registry Schema Parity:** Aligned `worker/index.ts` `buildMcpServerCardJson()` (`/invite/server.json` & `/invite/.well-known/mcp/server-card.json`) with `server.json` (`version: 2.2.0` and `<= 100`-char description matching official `2025-12-11` schema).
- **SSR Twitter Card Meta Tags:** Fixed `/invite/` SSR tags from `property="twitter:*"` to valid `name="twitter:card"`, `name="twitter:title"`, `name="twitter:description"`, `name="twitter:image"`, plus `og:image:width`/`height`.
- **Standalone HTML Exporter (`htmlExporter.ts`):** Removed invalid nested `<button>` inside `#openCoverBtn`, wired custom uploaded host audio (`customMusicUrl`) to render the floating play button, and honored `musicVolume` instead of hardcoded `0.6`.
- **CI Modernization:** Upgraded GitHub Actions workflows to Node-24-native `actions/checkout@v5` and `actions/setup-node@v5`.

## [2.1.0] — 2026-12-31

### Added
- Built-in **Remote Streamable-HTTP MCP Server** at `/invite/mcp` (`6` tools, `2` resources, `1` prompt) with browser Origin CSRF blocking (`403`), D1 rate limits, and 4-layer prompt-injection fencing (Unicode BiDi isolate stripping + delimiter neutralization + per-call CSPRNG nonce wrapping).
- Published `io.github.Kayforkind/invite-craft` to the **Official MCP Registry** (`registry.modelcontextprotocol.io`) via zero-secret Sigstore-verified GitHub Actions OIDC, plus **Glama** & **PulseMCP**.
- Added `/invite/llms.txt`, `/invite/api/catalog`, `/invite/api/openapi.json`, `/invite/server.json`, `/invite/sitemap.xml`, 8 category SEO pages, and installable `skills/invite-craft/SKILL.md`.

## [2.0.0] — 2026-12-31

### Added
- Expanded catalog to **40 unique-cover multi-faith & global templates** across 8 categories with **12 tactile cover openings**, **8 architectural card formats**, **17 hands-on interactive cultural rituals**, **12 60fps canvas motion atmospheres**, **13 bilingual/RTL calligraphy headers**, and **10 Google Lyria 4 soundtracks**.
- Added server-redacted Main & Per-Event PBKDF2-HMAC-SHA256 PIN locks with Creator Forgot-PIN recovery (`pin_version++` revocation), dietary/shuttle RSVPs, moderated Blessings Wall, `9:16` Story Card PNG exporter, personalized family magic links (`?to=&seats=`), and D1/NavigatorsLab telemetry.

## [1.0.0] — 2026-12-30

### Added
- Initial open-source MIT release of InviteCraft Studio with 5 luxury themes, Quick Auto & Custom modes, Google Maps, `.ics` reminders, standalone HTML export, and Cloudflare Workers + D1 + R2 hosting.
