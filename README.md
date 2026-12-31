<p align="center">
  <img alt="InviteCraft by NavigatorsLab" src="https://img.shields.io/badge/NavigatorsLab-InviteCraft%20%C2%B7%20MIT%20Open%20Source-059669?style=for-the-badge&labelColor=0f172a" />
</p>

<h1 align="center">InviteCraft — Interactive Tactile Invitation Studio</h1>

<p align="center">
  <strong>Turn any wedding, Nikah, birthday, baby shower, or gala into an unforgettable interactive digital invitation — mobile-first, auto-responsive across phone &amp; desktop, with 1-click live links, RSVP tracking, and standalone HTML export.</strong><br/>
  Built &amp; open-sourced by <a href="https://navigatorslab.com">NavigatorsLab</a> · Live Studio: <a href="https://navigatorslab.com/invite/">navigatorslab.com/invite/</a>
</p>

---

## Why InviteCraft?

Viral interactive invitations shouldn't require pasting brittle prompts into an LLM and figuring out how to host raw HTML files. **InviteCraft** gives anyone—on a cell phone or laptop—a studio to craft bespoke, tactile invitations in under two minutes:

- **28 Ready-to-Use Religious, Cultural & Global Event Examples + 24 Curated WebP Artworks:** Starting with **Christian** (Cathedral Wedding, Baptism & Christening, Christmas Eve Candlelight), **Judaism** (Jewish Chuppah Wedding, Bar/Bat Mitzvah Gala, Shabbat & Hanukkah Feast), **Islam** (Nikah & Walima, Eid Mubarak Courtyard Feast, Ramadan Iftar & Aqiqah), and **Other Religions** (Hindu Royal Wedding, Diwali & Griha Pravesh Puja, Sikh Anand Karaj, Buddhist Blessing & Zen Tea, Interfaith Unity & Nowruz) — plus Weddings & Family (Lake Como, Chinese Tea Ceremony, Engagement, 25th Anniversary, Housewarming), Parties & Milestones (Baby Shower, Quinceañera, 30th/40th Birthdays, Graduation), and Corporate & Community (Founders Summit, Charity Art Gala, Retirement Tribute, Celebration of Life Memorial).
- **Invitation PIN Gate, Per-Event PINs & Creator Forgot-PIN Recovery:** Protect the entire invitation behind a server-redacted PIN lock (so venue, Google Maps, photos, and RSVPs stay hidden until guests enter the PIN) AND set an individual PIN on **every event** (e.g., private ceremony vs. open banquet). If a creator ever forgets a PIN, they can authenticate with their **Host Manage Key** or **Creator Recovery Passphrase** right from the Studio or guest lock screen to generate brand-new PINs and immediately revoke old sessions.
- **Guided 6-Page Customizer (Every Page Customizable):** Walk step-by-step through Cover & Colors → Hero & Backdrop Art → Save the Date, Live Countdown Timer & Calendar Reminders → Per-Event Photos, Dress Codes & Per-Event Google Maps → Photo Story & Highlight Gala → Live Interactive Google Maps Embed & RSVP.
- **Built-In Calendar Alerts (No Spammy SMS Needed):** Live countdown timer paired with **Google Calendar**, **Outlook Web**, and **Apple / Outlook `.ics`** exports containing built-in 24-hour & 2-hour `VALARM` phone notifications.
- **Anti-Phishing & Abuse Shield (`SECURITY.md`):** Strict map-provider URL allowlist (Google/Apple/OSM/Waze only — blocks phishing redirects), third-party tracking-pixel block, brand-impersonation slug & phishing copy filter, `noindex, nofollow` SEO protection, SHA-256 host tokens (zero IDOR), and community **Report suspicious invite** with automatic quarantine.

## Two Ways to Run

### 1. Zero-Backend Static Mode (Local / GitHub Pages / Netlify)
Works out of the box with zero database setup — supports instant **Standalone Single-File HTML Export** and **LZ-compressed URL Hash Sharing** (`#d=...`):

```bash
git clone https://github.com/Kayforkind/invite-craft.git
cd invite-craft
npm install
npm run dev
```

Build static bundle:
```bash
npm run build
```

### 2. Full-Power Cloudflare Workers + D1 + R2 Hosted Mode (Short Links + Live RSVP + Dynamic WhatsApp/iMessage OG Previews)
Deploy clean short links (`/invite/<slug>`), EXIF-stripped R2 WebP photo storage, dynamic SVG OpenGraph social cards, and host-authenticated RSVP dashboards:

```bash
wrangler d1 create navigators-invites-db
# Update database_id in wrangler.jsonc
wrangler d1 execute navigators-invites-db --remote --file=migrations/0001_init.sql
wrangler d1 execute navigators-invites-db --remote --file=migrations/0002_security_abuse.sql
wrangler d1 execute navigators-invites-db --remote --file=migrations/0003_pin_access_control.sql
npm run cf:deploy
```

## Architecture & Security

- `shared/` — Strict TypeScript + Zod schemas, URL/XSS sanitizers, 5 luxury themes, RFC 5545 `.ics` generator, and LZ-string hash codec shared between client and Worker.
- `src/engine/` — GPU-accelerated tactile renderer (`InviteRenderer.tsx`), procedural Web Audio chime engine, EXIF-stripping WebP processor, and zero-CDN **Standalone Single-File HTML Exporter**.
- `src/studio/` — Dual-mode (**Quick Auto** / **Full Custom**) Alabaster Bento & Prussian Blueprint creator studio with live mobile/desktop previews and mobile bottom-sheet editor.
- `worker/` — Cloudflare Worker serving static assets, SSR OpenGraph injection (`window.__INVITE_BOOTSTRAP__`), D1 CRUD with SHA-256 constant-time host tokens (zero IDOR), per-IP rate limiting, honeypot RSVP spam protection, and `RIFF....WEBP` magic-byte upload verification.

## Verification

```bash
npm run typecheck   # Strict TypeScript check (client + Worker)
npm test            # Vitest unit, security, HTML export & Worker API suites
npm run build       # Production Vite bundle
```

## License

MIT © [NavigatorsLab](https://navigatorslab.com) / [Kazim Merchant](https://github.com/Kayforkind)
