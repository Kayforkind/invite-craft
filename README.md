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

- **40 Luxury Multi-Faith & Global Examples (Zero Basic Templates, 40 Unique Editorial WebP Covers + 41 Artworks):** Starting with **Christian (6)** (Cathedral Wedding, Eastern Orthodox Crowning, Infant Baptism, First Holy Communion, Christmas Eve Candlelight, Easter Sunrise Cloister), **Judaism (5)** (Jerusalem Chuppah Wedding, Bar Mitzvah, Bat Mitzvah Ballroom, Passover Seder, Hanukkah Menorah Salon), **Islam (5)** (Nikah & Walima, Eid Mubarak Feast, Mehndi & Qawwali Courtyard, Ramadan Crescent Majlis, Aqiqah Jasmine Blessing), **Hindu & Dharmic (5)** (Jaipur Royal Palace Wedding, South Indian Temple Muhurtham, Udaipur Sangeet, Diwali Festival of Lights, Sikh Anand Karaj), and **World Faiths (5)** (Kyoto Buddhist Lotus, Shinto Sakura Shrine, Persian Sofreh Aghd, Jain Marble Temple, Parsi Heritage Navjote) — plus **Global Weddings (6)** (Lake Como, Chinese Imperial Tea, Korean Hanok Paebaek, Santorini Cliffside, Nigerian Royal Owambe, French Château), **Milestones & Galas (5)** (Quinceañera Hacienda, Manhattan Midnight Gala, Tuscan Anniversary, Gilded Estate Jubilee, Conservatory Baby Shower), and **Arts, Honors & Tributes (3)** (Executive Summit, Charity Art Museum Gala, Celebration of Life).
- **10 Studio-Mastered Google Lyria Instrumental Soundtracks & 10 Signature Luxury Themes:** Bespoke acoustic compositions (Cathedral Organ & Strings, Jerusalem Harp & Strings, Andalusian Oud & Ney Flute, Royal Palace Sitar & Santoor, Kyoto Lotus Koto & Bamboo, Mediterranean Villa Harp, Hacienda Classical Guitar, Conservatory Felt Piano, Manhattan Midnight Jazz, Sanctuary Peace Strings) mastered into seamless loops with live Studio auditioning, floating invitation visualizer pills, and standalone HTML audio support — paired with 10 signature tactile themes (`Cathedral Gold`, `Sapphire Silver`, `Emerald Arch`, `Crimson Folio`, `Saffron Royal`, `Kyoto Cedar`, `Ivory Wax Seal`, `Botanical Garden`, `Hacienda Rose`, `Midnight Gala`).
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

- `shared/` — Strict TypeScript + Zod schemas, URL/XSS sanitizers, 10 signature luxury themes, 40 luxury multi-faith & global examples, 10 Google Lyria soundtrack definitions, RFC 5545 `.ics` generator, and LZ-string hash codec shared between client and Worker.
- `src/engine/` — GPU-accelerated tactile renderer (`InviteRenderer.tsx`), streaming Google Lyria MP3 audio engine (`audioEngine.ts`), EXIF-stripping WebP processor, and zero-CDN **Standalone Single-File HTML Exporter**.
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
