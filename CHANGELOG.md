# Changelog

All notable changes to **InviteCraft Studio** by NavigatorsLab are documented here.

## [2.4.1] — 2027-01-02

### Fixed & Polished
- **Single-Row `1280px` Studio Topbar & Mobile `390px` Profile Access:** Compacted Studio topbar spacing at `<= 1360px` so the `Create Profile` pill stays strictly single-row without wrapping, and added dedicated `.st-profile-pill` mobile visibility across both Studio (`/invite/`) and Gallery (`/invite/gallery`).
- **Zero Horizontal Scrollbar on 30-Theme Swatch Grid:** Added `min-width: 0`, `overflow-x: hidden`, and `overflow-wrap: anywhere` to `.st-theme-grid` / `.st-theme-tile` / `.st-theme-name` so the 5-column swatch selector scrolls vertically only.
- **Wax-Seal Envelope Vertical Clearance:** Increased `.ic-envelope-pocket` height (`78% → 84%`) with explicit flex gap and wax-seal margins (`68×68px`) so longer occasion subtitles like `"NEW HOME ANNOUNCEMENT"` maintain clean breathing room above the seal and CTA.
- **Non-Overlapping Studio Toast Placement:** Moved `.st-toast` to top-right on desktop (`top: 64px; right: 18px`) and top-center below the header on mobile (`top: 56px`, `pointer-events: none`, `2.6s` auto-dismiss) so initial template load notices never cover the cover CTA button or bottom nav bar.

## [2.4.0] — 2027-01-02

### Added
- **+20 Signature Themes (`10 → 30` Total Themes, including Anime & Modern Palettes):**
  - *Anime & Stylized (4):* **Sakura Anime Studio**, **Shonen Cyber-Tokyo**, **Starlight Shoujo**, and **Manga Sumi & Vermilion**.
  - *Modern Meetings & Tech (5):* **Swiss Editorial Grid**, **Founder Keynote Obsidian**, **Executive Glass Boardroom**, **Builder Terminal Emerald**, and **Oxford Library & Brass**.
  - *Social & Get-Togethers (6):* **Lo-Fi Matcha & Espresso**, **Amalfi Lemon Terrace**, **Retro Synthwave Arcade**, **Championship Turf & Gold**, **Velvet Jazz Speakeasy**, and **Friendsgiving Harvest Table**.
  - *Announcements & Minimalist Heirlooms (5):* **Pastel Cloud & Blush**, **Nordic Birch Minimal**, **Watercolor Storybook**, **Sonoran Adobe & Turquoise**, and **Hibiscus Sunset Cove**.
  - Added theme category tabs in Studio so browsing all 30 themes stays crisp and fast.
- **+24 Modern Get-Together, Meeting, Anime & Announcement Templates (`40 → 64` Unique-Cover Templates across 12 Categories):**
  - Added **Anime & Pop Culture (4)**, **Modern Meetings & Tech (6)**, **Social & Get-Togethers (7)**, and **Announcements & Launches (7)** — each with a bespoke 1-of-1 `840×630` WebP artwork (`<= 150 KB`), custom occasion-aware RSVP/Congrats button labels (`rsvpAcceptLabel` / `rsvpDeclineLabel`), 2 new interactive rituals (**Anime Sakura Hanko Stamp** & **Keynote/Heirloom Envelope Unseal**, `17 → 19`), and 2 new 60fps canvas motion styles (**Anime Cel Sparkles** & **Keynote Light-Grid Motes**, `12 → 14`).
- **+50 More Google Lyria 4 Instrumental Soundtracks (`10 → 60` Total Tracks):**
  - Added 50 newly mastered seamless stereo loops (`44.1 kHz`, `96 kbps`, `-18 LUFS`, lazy `preload="none"`) organized across **6 genres** (*Sacred & Heritage*, *Anime & J-Pop*, *Modern Keynote & Tech*, *Social & Get-Togethers*, *Announcements & Milestones*, *Global Weddings & Galas*) with a genre filter, `<optgroup>` dropdown, and `♥` Favorites crate inside Studio.
- **Creator Profiles, Saved Preferences & Cloud Saved Items Vault (`0007_creator_profiles_and_vault.sql`):**
  - Added PBKDF2-HMAC-SHA256 authenticated Creator Profiles (`POST /api/profile/signup`, `POST /api/profile/login`, `GET /api/profile/me`, `PUT /api/profile/preferences`, `POST /api/profile/password`, `POST /api/profile/items`, `DELETE /api/profile/items/:id`) backed by per-profile revocable HMAC session tokens (`X-Profile-Session`) and zero-IDOR ownership verification.
  - Creators can save unlimited work-in-progress drafts, auto-sync published invitations (restoring host edit & RSVP management on any device), bookmark templates from the 64-template catalog, star favorite Google Lyria soundtracks, and apply 1-click brand/theme defaults to future events.
  - Added proactive, non-blocking account creation encouragement across the Studio & Gallery topbars, template bookmark (`☆ Save`) pills, soundtrack favorites, and Studio sidebar banner while preserving frictionless zero-wall browsing.

## [2.3.0] — 2027-01-02

### Added
- **Guest QR Check-In Pass PNG & Self-Service RSVP Editing (Zero Duplicate Rows):**
  - Accepting an RSVP now issues a signed HMAC `checkInCode` and private `rsvpEditToken` (`?rsvp=` / local device persistence), letting guests download a themed **`1080×1920` QR Entry Pass PNG** and update their party size, meal preference, or events in place with zero duplicate rows.
  - Added `GET /api/invites/:slug/rsvp-lookup`, `POST /api/invites/:slug/checkin-verify`, and `PATCH /api/invites/:slug/rsvps/:rsvpId` plus 1-tap Host Dashboard check-in toggles, `Checked In` stat card & filter, and inline table assignments.
- **Full 10-Language Guest UI Localization + Auto RTL:**
  - Added `shared/i18n.ts` localizing every guest chrome string (Cover CTA, Countdown, Calendar, Google/Apple Maps, RSVP, Blessings, Photo Drop, and Footer) across **English, Arabic, Urdu, Hebrew, Persian, Hindi, Spanish, French, Chinese, and Japanese** with automatic `dir="rtl"` mirroring and a 1-tap guest language switcher pill.
- **Scoped Read-Only Caterer & Event Planner Board (`?planner=<token>`) + Table Assignments:**
  - Hosts can generate a revocable read-only planner link (`POST /api/invites/:slug/planner-token` -> `GET /api/invites/:slug/planner-view`) showing live dietary counts, allergy callouts, shuttle seats, table seating assignments, and arrival check-ins while strictly stripping private guest notes and host tokens.
  - Printable Seating Summaries and CSV exports now group accepted guests by Table and include Door Check-In status.
- **Dynamic Personalized `1200×630` WebP OG Cards Cached in R2:**
  - Publishing or updating an invite renders a personalized `1200×630` WebP WhatsApp/iMessage preview card (`src/engine/ogCardExporter.ts`) cached in R2 (`POST /api/invites/:slug/og-card`), automatically PIN-redacted when locked and auto-cleared if a host enables PIN protection later via `reset-pins`.
- **True Archival Standalone HTML Parity:**
  - `Export HTML` (`prepareArchivalStandaloneHtml`) now inlines same-origin WebP hero artwork as compact `data:image/webp;base64` (`<= 160 KB`), applies localized 10-language UI strings (`lang`/`dir`), and embeds offline interactive vanilla SVG/JS cultural rituals (Ramadan Maghrib Sunset slider, Hanukkah 9-Branch Menorah, 5 Brass Diyas, Stefana Crowns, Sacred Lotus, Hologram Scan, and Silk Tassel).
- **Moderated Guest Photo Keepsake Drop (EXIF-Stripped WebP):**
  - Optional `guestPhotosEnabled` wall where guests share celebration memories stripped of GPS/EXIF locally in browser RAM (`<= 260 KB` WebP -> R2 `guest-photos/*.webp`), held in `pending` moderation until approved in the Host Dashboard (`Photos Moderation` tab) or via MCP.
- **Remote MCP Server Expanded to 10 Tools:**
  - Added Tool #9 **`update_guest_rsvp_checkin`** (assign tables & mark guest arrivals) and Tool #10 **`moderate_guest_photo`** (`approve`, `hide`, or `delete` guest photos + R2 cleanup), plus CSPRNG nonce-fenced `recentPhotos` inside `get_rsvp_summary`.
- **Daily Cloudflare Cron Privacy Maintenance (`0 4 * * *`):**
  - Added `runPrivacyMaintenanceCron()` + Worker `scheduled()` trigger pruning stale `rate_limits` older than 24h and hard-scrubbing guest PII (`rsvps`, `blessings`, `guest_photos`, R2 blobs) 14 days after `expires_at`.
- **Template-Matched Viral Guest Footer:**
  - Guest footers now link directly to `https://navigatorslab.com/invite/?template=<matched-id>` via `inferTemplateForConfig`.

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
