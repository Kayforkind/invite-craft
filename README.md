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

- **Tactile Opening Covers:** 3D hardbound book flip, sculpted pearlescent wax-seal envelope, Islamic geometric emerald arch with interactive *Slide-to-Unseal*, botanical watercolor fold, and midnight Art Deco VIP pass.
- **Interactive "Pull-to-Reveal" Silk Tassel:** Guests physically drag the silk tassel down to unroll the parchment scroll with a burst of rose petals & confetti, revealing the live countdown and **1-Tap Add to Calendar** (`.ics` + Google Calendar).
- **3D Swipeable Festivities & Dress Code Deck:** Multi-event schedule cards (*Haldi*, *Mehendi*, *Sangeet*, *Nikah*, *Walima*, *Reception*, or any custom itinerary) with built-in color-swatch dress-code pills.
- **Arched Photo Story & EXIF-Stripped WebP Uploads:** Automatically strips GPS/camera EXIF in local browser memory and compresses photos to crisp WebP.
- **Illustrated Route Map & Live RSVP:** One-tap Google Maps directions, copy address, procedural Web Audio ambient soundscapes, and real-time guest RSVP collection with CSV export.
- **One Link, Every Screen:** Create in **Quick Auto** or **Full Custom** mode, toggle **Mobile**, **Desktop**, or **Auto-Responsive**, and share one URL that adapts smoothly between thumb-friendly phones and 2-column editorial desktops (with an *Open on Phone* QR companion).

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
