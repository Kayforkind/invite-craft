# Contributing to InviteCraft

Thank you for helping make **InviteCraft** the most welcoming, culturally authentic, and privacy-first open-source interactive invitation studio on the web!

## Ways to Contribute

1. **Add a Cultural, Religious, or Regional Event Template**
   - Add an editorial WebP artwork (`840×630`, `image/webp`, `<= 140 KB`, zero watermarks/text, zero human/divine faces for sacred traditions) to `public/showcase/`.
   - Register the artwork and luxury seed in `shared/showcaseCatalog.ts` paired with one of our 10 signature themes (`shared/themes.ts`) and 10 Google Lyria soundtracks (`shared/musicCatalog.ts`).
2. **Add a Bilingual or RTL Script Preset**
   - Add a traditional blessing header and script font stack in `shared/bilingualPresets.ts` (specify `dir: "rtl"` for Arabic, Urdu, Hebrew, or Persian).
3. **Improve Accessibility, Mobile Interactions, or Security**
   - Submit improvements to keyboard navigation, screen-reader labels, anti-phishing rules (`shared/contentGuard.ts`), or PIN cryptography (`shared/pinCrypto.ts`).

## Local Setup

```bash
git clone https://github.com/Kayforkind/invite-craft.git
cd invite-craft
npm install
npm run dev
```

## Required Checks Before Opening a PR

All pull requests must pass strict TypeScript, unit/Worker tests, and a clean Vite production build:

```bash
npm run typecheck
npm test
npm audit --audit-level=moderate
npm run build
```

## Security & Image Guidelines

- **Zero External Tracking Pixels:** Never reference external image hosts in `showcaseCatalog.ts` or `themes.ts`. All showcase art must be local `.webp` assets in `public/showcase/`.
- **Strict Map & Photo Allowlists:** Only verified navigation hosts (`maps.google.com`, `maps.apple.com`, `openstreetmap.org`, `waze.com`) and verified photo album hosts (`photos.google.com`, `icloud.com`, `dropbox.com`, `flickr.com`, `smugmug.com`) are permitted.
- **No Plaintext PINs in Storage or HTML:** Never store raw guest PINs or host recovery passphrases in D1, URL hashes, or standalone HTML exports.
