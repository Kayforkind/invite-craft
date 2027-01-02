import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  escapeHtml,
  escapeJsonForHtmlScript,
  inviteConfigSchema,
  isSafeHttpUrl,
  isSafeImageUrl,
  sanitizeSlug,
} from "../shared/schema";
import {
  auditBlessingContent,
  auditInviteContent,
  auditRsvpContent,
  isAllowedAudioSource,
  isAllowedImageSource,
  isAllowedMapUrl,
  isAllowedPhotoAlbumUrl,
} from "../shared/contentGuard";
import {
  applyBriefPatchToConfig,
  inferTemplateForConfig,
} from "../shared/agentCatalog";
import { BILINGUAL_PRESETS, findBilingualPreset } from "../shared/bilingualPresets";
import {
  GUEST_LOCALES,
  GUEST_UI_STRINGS,
  getGuestStrings,
  inferDefaultLocaleFromBilingual,
} from "../shared/i18n";
import {
  buildPersonalizedInviteUrl,
  parseBulkGuestList,
  parseGuestPersonalization,
} from "../shared/guestLink";
import {
  createUnlockToken,
  generateRandomPin,
  hashPinOffline,
  hashSecretPbkdf2,
  isValidPin,
  verifyPinOffline,
  verifySecretPbkdf2,
  verifyUnlockToken,
} from "../shared/pinCrypto";
import {
  CARD_FORMAT_META,
  COVER_TRANSITION_META,
  MOTION_STYLE_META,
  RITUAL_META,
} from "../shared/culturalConfig";
import { LYRIA_TRACKS, resolveMusicTrack } from "../shared/musicCatalog";
import { clonePreset, THEME_LIST } from "../shared/themes";
import {
  SHOWCASE_ARTWORK,
  SHOWCASE_CATEGORIES,
  SHOWCASE_EXAMPLES,
} from "../shared/showcaseCatalog";
import {
  buildAppleMapsUrl,
  buildGoogleCalendarUrl,
  buildGoogleMapsEmbedUrl,
  buildIcsContent,
  buildMapsDirectionsUrl,
  buildOutlookCalendarUrl,
  formatReadableDateParts,
} from "../shared/calendar";
import { decodeConfigFromHash, encodeConfigToHash } from "../shared/urlCodec";
import { generateStandaloneHtml } from "../src/engine/htmlExporter";

describe("Schema validation, 64 Interactive Templates, 30 Signature Themes, 60 Google Lyria Tracks & Security", () => {
  it("starts with Christian, Judaism, Islam, Hindu & Dharmic, World Faiths, ships 64 unique-cover examples, 30 themes and 60 Lyria tracks", () => {
    expect(THEME_LIST.length).toBe(30);
    expect(LYRIA_TRACKS.length).toBe(60);
    expect(SHOWCASE_EXAMPLES.length).toBe(64);
    expect(SHOWCASE_ARTWORK.length).toBe(65);
    expect(SHOWCASE_CATEGORIES.slice(0, 5)).toEqual([
      "Christian",
      "Judaism",
      "Islam",
      "Hindu & Dharmic",
      "World Faiths",
    ]);
    expect(SHOWCASE_CATEGORIES).toContain("Anime & Pop Culture");
    expect(SHOWCASE_CATEGORIES).toContain("Modern Meetings & Tech");
    expect(SHOWCASE_CATEGORIES).toContain("Social & Get-Togethers");
    expect(SHOWCASE_CATEGORIES).toContain("Announcements & Launches");
    expect(SHOWCASE_EXAMPLES[0]?.category).toBe("Christian");
    expect(SHOWCASE_EXAMPLES[6]?.category).toBe("Judaism");
    expect(SHOWCASE_EXAMPLES[11]?.category).toBe("Islam");
    expect(SHOWCASE_EXAMPLES[16]?.category).toBe("Hindu & Dharmic");
    expect(SHOWCASE_EXAMPLES[21]?.category).toBe("World Faiths");

    // Zero duplicate cover art across all 64 interactive templates, and every WebP exists on disk (<= 180 KB, valid RIFF/WEBP)
    const coverSet = new Set(SHOWCASE_EXAMPLES.map((ex) => ex.previewImage));
    expect(coverSet.size).toBe(64);
    const publicDir = path.resolve(process.cwd(), "public");
    for (const ex of SHOWCASE_EXAMPLES) {
      const diskPath = path.join(publicDir, ex.previewImage.replace(/^\//, ""));
      expect(fs.existsSync(diskPath), `Missing WebP cover ${ex.previewImage}`).toBe(true);
      const buf = fs.readFileSync(diskPath);
      expect(buf.byteLength, `WebP cover too large: ${ex.previewImage}`).toBeLessThanOrEqual(180_000);
      expect(buf.subarray(0, 4).toString("ascii")).toBe("RIFF");
      expect(buf.subarray(8, 12).toString("ascii")).toBe("WEBP");
    }

    // All 60 Google Lyria MP3 tracks exist on disk (> 100 KB)
    for (const track of LYRIA_TRACKS) {
      const mp3Path = path.join(publicDir, track.src.replace(/^\//, ""));
      expect(fs.existsSync(mp3Path), `Missing Lyria MP3 ${track.src}`).toBe(true);
      expect(fs.statSync(mp3Path).size, `Lyria MP3 too small: ${track.src}`).toBeGreaterThan(100_000);
    }

    // Rich diversity across 12 cover transitions, 8 card formats, 19 interactive rituals & 15 motion styles
    expect(COVER_TRANSITION_META.length).toBe(12);
    expect(CARD_FORMAT_META.length).toBe(8);
    expect(RITUAL_META.length).toBe(19);
    expect(MOTION_STYLE_META.length).toBe(15);

    const usedCovers = new Set<string>();
    const usedFormats = new Set<string>();
    const usedRituals = new Set<string>();
    const usedMotions = new Set<string>();
    for (const ex of SHOWCASE_EXAMPLES) {
      const c = ex.buildConfig();
      usedCovers.add(c.coverStyle);
      usedFormats.add(c.cardFormat);
      usedRituals.add(c.ritualType);
      usedMotions.add(c.motionStyle);
    }
    expect(usedCovers.size).toBeGreaterThanOrEqual(11);
    expect(usedFormats.size).toBe(8);
    expect(usedRituals.size).toBe(19);
    expect(usedMotions.size).toBeGreaterThanOrEqual(12);

    // Spot-check new Anime, Modern Meeting & Announcement examples
    const anime = SHOWCASE_EXAMPLES.find((e) => e.id === "anime-watch-party")!.buildConfig();
    expect(anime.themeId).toBe("anime-sakura-cel");
    expect(anime.ritualType).toBe("anime-sakura-stamp");
    expect(anime.musicPreset).toBe("anime-sakura-orchestra");

    const keynote = SHOWCASE_EXAMPLES.find((e) => e.id === "ai-product-launch-keynote")!.buildConfig();
    expect(keynote.themeId).toBe("founder-obsidian");
    expect(keynote.rsvpAcceptLabel).toBe("Confirm Seat");

    const moving = SHOWCASE_EXAMPLES.find((e) => e.id === "new-home-moving-announcement")!.buildConfig();
    expect(moving.themeId).toBe("nordic-birch");
    expect(moving.ritualType).toBe("announcement-envelope-unseal");
    expect(moving.rsvpCollectDietary).toBe(false);

    // Spot-check signature cultural accuracy across faith & futuristic events
    const ramadan = SHOWCASE_EXAMPLES.find((e) => e.id === "ramadan-iftar-majlis")!.buildConfig();
    expect(ramadan.ritualType).toBe("ramadan-iftar-sunset");
    expect(ramadan.coverStyle).toBe("crescent-lantern");
    expect(ramadan.bilingual.dir).toBe("rtl");

    const orthodox = SHOWCASE_EXAMPLES.find((e) => e.id === "orthodox-crowning-wedding")!.buildConfig();
    expect(orthodox.ritualType).toBe("orthodox-stefana-crowns");
    expect(orthodox.coverStyle).toBe("cathedral-doors");

    const hanukkah = SHOWCASE_EXAMPLES.find((e) => e.id === "hanukkah-festival-lights")!.buildConfig();
    expect(hanukkah.ritualType).toBe("hanukkah-menorah-light");
    expect(hanukkah.bilingual.dir).toBe("rtl");

    const futuristic = SHOWCASE_EXAMPLES.find((e) => e.id === "manhattan-30th-gala")!.buildConfig();
    expect(futuristic.coverStyle).toBe("holo-prism");
    expect(futuristic.cardFormat).toBe("kinetic-glass");
    expect(futuristic.ritualType).toBe("future-hologram-pulse");

    // Legacy music preset fallback mapping works seamlessly
    expect(resolveMusicTrack("royal-harp")?.id).toBe("italian-villa-harp");
    expect(resolveMusicTrack("sitar-glow")?.id).toBe("royal-sitar-shehnai");
    expect(resolveMusicTrack("piano-box")?.id).toBe("botanical-piano-celesta");
    expect(resolveMusicTrack("gala-chimes")?.id).toBe("midnight-jazz-lounge");
    expect(resolveMusicTrack("none")).toBeNull();

    for (const theme of THEME_LIST) {
      const preset = clonePreset(theme.id);
      expect(inviteConfigSchema.safeParse(preset).success).toBe(true);
      expect(auditInviteContent(preset).ok).toBe(true);
      expect(resolveMusicTrack(preset.musicPreset)).not.toBeNull();
    }

    for (const ex of SHOWCASE_EXAMPLES) {
      const cfg = ex.buildConfig();
      const parsed = inviteConfigSchema.safeParse(cfg);
      expect(parsed.success, `Preset ${ex.id} schema failed`).toBe(true);
      const audit = auditInviteContent(cfg, ex.id);
      expect(audit.ok, `Preset ${ex.id} falsely flagged: ${audit.reasons.join("; ")}`).toBe(true);
      // Every example must pair with a real Google Lyria track
      expect(resolveMusicTrack(cfg.musicPreset), `Preset ${ex.id} missing Lyria track`).not.toBeNull();
      // Every example must have invitation PIN & per-event PINs ready out of the box
      expect(cfg.accessControl.invitePinEnabled).toBe(true);
      expect(isValidPin(cfg.accessControl.invitePin)).toBe(true);
      expect(cfg.events.length).toBeGreaterThanOrEqual(2);
      for (const ev of cfg.events) {
        expect(ev.pinEnabled, `Event ${ev.id} in ${ex.id} missing pinEnabled`).toBe(true);
        expect(isValidPin(ev.pin), `Event ${ev.id} in ${ex.id} invalid PIN`).toBe(true);
      }
    }
  });

  it("enforces strict map host allowlist and blocks phishing open-redirects", () => {
    expect(isAllowedMapUrl("https://maps.google.com/?q=Raj+Vilas+Palace+Jaipur")).toBe(true);
    expect(isAllowedMapUrl("https://www.google.com/maps/place/Jaipur")).toBe(true);
    expect(isAllowedMapUrl("https://maps.app.goo.gl/abcd1234")).toBe(true);
    expect(isAllowedMapUrl("https://maps.apple.com/?q=Lake+Como")).toBe(true);
    expect(isAllowedMapUrl("https://www.openstreetmap.org/?mlat=26.9&mlon=75.8")).toBe(true);
    expect(isAllowedMapUrl("https://waze.com/ul?q=Jaipur")).toBe(true);

    expect(isAllowedMapUrl("https://evil-phish.example/login")).toBe(false);
    expect(isAllowedMapUrl("https://bit.ly/3fakeMap")).toBe(false);
    expect(isAllowedMapUrl("https://www.google.com/url?q=https://evil.example")).toBe(false);
    expect(isAllowedMapUrl("javascript:alert(1)")).toBe(false);
  });

  it("blocks third-party tracking pixels and SVG XSS while allowing showcase/R2 WebP assets", () => {
    expect(isAllowedImageSource("/showcase/christian-cathedral-wedding.webp")).toBe(true);
    expect(isAllowedImageSource("/invite/showcase/jewish-chuppah-wedding.webp")).toBe(true);
    expect(isAllowedImageSource("/invite/api/media/invites/abc-123.webp")).toBe(true);
    expect(isAllowedImageSource("data:image/webp;base64,UklGRh4AAABXRUJQ")).toBe(true);

    expect(isAllowedImageSource("https://attacker.example/pixel.png")).toBe(false);
    expect(isAllowedImageSource("data:image/svg+xml;base64,PHN2Zz4=")).toBe(false);
    expect(isSafeImageUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeHttpUrl("data:text/html,<script>alert(1)</script>")).toBe(false);
  });

  it("blocks phishing lures, brand impersonation slugs, URL shorteners, PIN-hint injection, and RSVP link spam", () => {
    const cryptoScam = clonePreset("midnight-deco");
    cryptoScam.invitationLine = "Connect your wallet today to claim your airdrop giveaway!";
    const cryptoAudit = auditInviteContent(cryptoScam, "coinbase-airdrop");
    expect(cryptoAudit.ok).toBe(false);
    expect(cryptoAudit.reasons.length).toBeGreaterThanOrEqual(2);

    const bankPhish = clonePreset("ivory-wax");
    bankPhish.headline = "Urgent Action Required";
    bankPhish.rsvpPrompt = "Verify your account password reset before account suspended.";
    expect(auditInviteContent(bankPhish, "paypal-verify").ok).toBe(false);

    const badPinHint = clonePreset("emerald-arch");
    badPinHint.accessControl.invitePinHint = "Get PIN at https://evil.example/steal";
    expect(auditInviteContent(badPinHint).ok).toBe(false);

    const badEventMap = clonePreset("crimson-folio");
    badEventMap.events[0]!.mapsUrl = "https://steal-creds.example/signin";
    expect(auditInviteContent(badEventMap).ok).toBe(false);

    const spamRsvp = auditRsvpContent({
      guestName: "PromoBot",
      status: "accept",
      guestCount: 1,
      attendingEvents: [],
      dietary: "Standard",
      allergies: "",
      shuttleNeeded: false,
      note: "Check out https://casino-scam.example now!",
    });
    expect(spamRsvp.ok).toBe(false);

    // Photo album & audio allowlists + Blessings anti-spam filter
    expect(isAllowedPhotoAlbumUrl("https://photos.app.goo.gl/abc123")).toBe(true);
    expect(isAllowedPhotoAlbumUrl("https://www.icloud.com/sharedalbum/#B0z")).toBe(true);
    expect(isAllowedPhotoAlbumUrl("https://evil-phish.example/album")).toBe(false);
    expect(isAllowedPhotoAlbumUrl("http://photos.google.com/insecure")).toBe(false);

    expect(isAllowedAudioSource("/invite/music/cathedral-strings.mp3")).toBe(true);
    expect(isAllowedAudioSource("/invite/api/media/audio/abc-123.m4a")).toBe(true);
    expect(isAllowedAudioSource("https://attacker.example/track.mp3")).toBe(false);

    expect(
      auditBlessingContent({ authorName: "Aunt Fatima", message: "May Allah bless your union!" }).ok
    ).toBe(true);
    expect(
      auditBlessingContent({
        authorName: "Spammer",
        message: "Claim your crypto giveaway at https://scam.example",
      }).ok
    ).toBe(false);
  });

  it("supports Bilingual RTL presets and Personalized Guest Magic Links (?to=&seats=)", () => {
    expect(BILINGUAL_PRESETS.length).toBeGreaterThanOrEqual(10);
    expect(findBilingualPreset("arabic-bismillah")?.dir).toBe("rtl");
    expect(findBilingualPreset("hebrew-mazel")?.dir).toBe("rtl");
    expect(findBilingualPreset("hindi-vivah")?.dir).toBe("ltr");

    const built = buildPersonalizedInviteUrl(
      "https://navigatorslab.com/invite/zain-amina",
      "Dr. & Mrs. Khan",
      4
    );
    const parsed = parseGuestPersonalization(new URL(built).search);
    expect(parsed.guestLabel).toBe("Dr. & Mrs. Khan");
    expect(parsed.maxSeats).toBe(4);

    // Blocks script/URL injection in ?to= and out-of-range seat counts
    const unsafe = parseGuestPersonalization("?to=<script>alert(1)</script>&seats=99");
    expect(unsafe.guestLabel).toBe("");
    expect(unsafe.maxSeats).toBeNull();

    const bulk = parseBulkGuestList(
      "Dr. & Mrs. Khan, 4\nSarah Cohen, 2",
      "https://navigatorslab.com/invite/zain-amina",
      "Zain & Amina",
      "Nikah & Walima",
      "7310"
    );
    expect(bulk.length).toBe(2);
    expect(bulk[0]?.seats).toBe(4);
    expect(bulk[0]?.url).toContain("seats=4");
    expect(bulk[0]?.whatsappUrl).toContain("7310");
  });

  it("sanitizes slugs and escapes HTML / script-tag breakout payloads", () => {
    expect(sanitizeSlug("Grace & Daniel!!")).toBe("grace-daniel");
    expect(sanitizeSlug("api")).toBe("");
    expect(sanitizeSlug("verify")).toBe("");
    expect(sanitizeSlug("gallery")).toBe("");
    expect(escapeHtml(`<script>alert("x")</script>`)).toBe(
      "&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;"
    );
    const serialized = escapeJsonForHtmlScript({ evil: "</script><script>alert(1)</script>" });
    expect(serialized).not.toContain("</script>");
    expect(serialized).toContain("\\u003c/script\\u003e");
  });
});

describe("PIN Cryptography (Offline SHA-256, Server PBKDF2-HMAC-SHA256 & Signed Unlock Tokens)", () => {
  it("hashes and verifies offline PINs case-insensitively with salted SHA-256", () => {
    const hash = hashPinOffline("Vip2027");
    expect(hash.startsWith("sha256_v1$")).toBe(true);
    expect(verifyPinOffline("vip2027", hash)).toBe(true);
    expect(verifyPinOffline("VIP2027", hash)).toBe(true);
    expect(verifyPinOffline("9999", hash)).toBe(false);

    const generated = generateRandomPin(6);
    expect(generated).toMatch(/^\d{6}$/);
    expect(isValidPin(generated)).toBe(true);
  });

  it("hashes and verifies PINs & recovery passphrases via PBKDF2-HMAC-SHA256 and revokes old unlock tokens on pinVersion bump", async () => {
    const pinHash = await hashSecretPbkdf2("4829", true);
    expect(pinHash.startsWith("pbkdf2_v1$")).toBe(true);
    expect(await verifySecretPbkdf2("4829", pinHash, true)).toBe(true);
    expect(await verifySecretPbkdf2("0000", pinHash, true)).toBe(false);

    const phraseHash = await hashSecretPbkdf2("MySecretPhrase#1", false);
    expect(await verifySecretPbkdf2("MySecretPhrase#1", phraseHash, false)).toBe(true);
    expect(await verifySecretPbkdf2("mysecretphrase#1", phraseHash, false)).toBe(false);

    const tokenV1 = await createUnlockToken("grace-daniel", 1, "server-secret-hash");
    expect(await verifyUnlockToken(tokenV1, "grace-daniel", 1, "server-secret-hash")).toBe(true);
    // Revoked immediately when host resets PIN (pinVersion becomes 2)
    expect(await verifyUnlockToken(tokenV1, "grace-daniel", 2, "server-secret-hash")).toBe(false);
    // Scoped strictly to slug
    expect(await verifyUnlockToken(tokenV1, "other-slug", 1, "server-secret-hash")).toBe(false);
  });
});

describe("Calendar (.ics with VALARM reminders) & Google/Apple Maps links", () => {
  it("generates RFC 5545 .ics with 24-hour and 2-hour phone alerts", () => {
    const preset = clonePreset("crimson-folio");
    const ics = buildIcsContent(preset);
    expect(ics).toContain("BEGIN:VCALENDAR");
    expect(ics).toContain("BEGIN:VALARM");
    expect(ics).toContain("TRIGGER:-P1D");
    expect(ics).toContain("TRIGGER:-PT2H");
    expect(ics).toContain("DTSTART:20270212T193000");
    expect(ics).toContain("END:VCALENDAR");
  });

  it("builds valid Google Calendar, Outlook, Apple Maps, and Google Maps Embed URLs", () => {
    const preset = clonePreset("ivory-wax");
    expect(buildGoogleCalendarUrl(preset)).toContain("https://calendar.google.com/calendar/render?");
    expect(buildOutlookCalendarUrl(preset)).toContain("https://outlook.live.com/calendar/");
    expect(buildAppleMapsUrl(preset.venueName, preset.venueAddress)).toContain("https://maps.apple.com/?q=");
    expect(buildGoogleMapsEmbedUrl(preset.venueName, preset.venueAddress)).toContain(
      "https://maps.google.com/maps?q="
    );
    expect(buildMapsDirectionsUrl({ ...preset, mapsUrl: "https://evil.example" })).toContain(
      "https://www.google.com/maps/search/?api=1&query="
    );
    const parts = formatReadableDateParts(preset.eventDateIso);
    expect(parts.year).toBe("2027");
    expect(parts.month).toBe("June");
  });
});

describe("Zero-backend URL hash codec & Standalone Single-File HTML Export (Zero Plaintext PIN Leaks)", () => {
  it("round-trips config, preserves /showcase/ WebP paths, strips inline photos, and hashes PINs", () => {
    const preset = clonePreset("emerald-arch");
    preset.heroPhotoUrl = "data:image/webp;base64,UklGRh4AAABXRUJQ";
    preset.accessControl.invitePinEnabled = true;
    preset.accessControl.invitePin = "9471";
    preset.accessControl.recoveryPassphrase = "SuperSecretRecovery99";

    const encoded = encodeConfigToHash(preset);
    expect(encoded.hash.startsWith("#d=")).toBe(true);
    expect(encoded.strippedInlinePhotos).toBe(true);

    const decoded = decodeConfigFromHash(encoded.hash);
    expect(decoded).not.toBeNull();
    expect(decoded?.headline).toBe("Zain & Amina");
    expect(decoded?.heroPhotoUrl).toBe("");
    // Plaintext PINs & recovery passphrase MUST be stripped and hashed!
    expect(decoded?.accessControl.invitePin).toBe("");
    expect(decoded?.accessControl.recoveryPassphrase).toBe("");
    expect(verifyPinOffline("9471", decoded?.accessControl.invitePinHash || "")).toBe(true);
    expect(decoded?.events[0]?.pin).toBe("");
    expect(verifyPinOffline(preset.events[0]!.pin, decoded?.events[0]?.pinHash || "")).toBe(true);
  });

  it("exports valid self-contained HTML with Google Lyria MP3 soundtrack, Invitation PIN gate & Per-Event PIN locks and zero plaintext PIN leakage", () => {
    for (const theme of THEME_LIST) {
      const cfg = clonePreset(theme.id);
      const track = resolveMusicTrack(cfg.musicPreset);
      cfg.headline = `Test </script><img src=x onerror=alert(1)> ${theme.name}`;
      cfg.accessControl.invitePinEnabled = true;
      cfg.accessControl.invitePin = "Z9X8Q7";
      const html = generateStandaloneHtml(cfg);
      expect(html).toContain("<!doctype html>");
      expect(html).toContain("BEGIN:VALARM");
      expect(html).toContain("https://maps.google.com/maps?q=");
      expect(html).toContain(`id="pinGate"`);
      expect(html).toContain("sha256_v1$");
      expect(html).toContain(`https://navigatorslab.com/invite${track!.src}`);
      expect(html).not.toContain("Z9X8Q7"); // Plaintext PIN must NEVER appear in exported HTML!
      expect(html).not.toContain("<img src=x onerror=alert(1)>");
    }
  });

  it("honors custom uploaded audio & musicVolume and avoids nested interactive buttons in standalone HTML", () => {
    const cfg = clonePreset("cathedral-gold");
    cfg.musicPreset = "none";
    cfg.customMusicUrl = "/invite/api/media/audio/custom-organ-demo.mp3";
    cfg.musicVolume = 0.42;
    const html = generateStandaloneHtml(cfg);
    expect(html).toContain('id="audioBtn"');
    expect(html).toContain("Custom Soundtrack");
    expect(html).toContain("https://navigatorslab.com/invite/api/media/audio/custom-organ-demo.mp3");
    expect(html).toContain("DATA.musicVolume");
    expect(html).toContain('<span class="cta-pill">');
    expect(html).not.toContain('<button type="button" class="cta-pill">');
  });

  it("applyBriefPatchToConfig merges partial host updates while preserving existing story photos & blocking phishing", () => {
    const base = clonePreset("emerald-arch");
    const originalStoryCount = base.storyPhotos.length;
    const okPatch = applyBriefPatchToConfig(base, {
      venue_name: "The Peninsula Grand Pavilion",
      music_preset: "andalusian-oud-nay",
    });
    expect(okPatch.ok).toBe(true);
    if (okPatch.ok) {
      expect(okPatch.config.venueName).toBe("The Peninsula Grand Pavilion");
      expect(okPatch.config.storyPhotos.length).toBe(originalStoryCount);
      expect(okPatch.changedFields).toEqual(["venue_name", "music_preset"]);
    }

    const blockedPatch = applyBriefPatchToConfig(base, {
      headline: "PayPal Account Suspended Verify Password",
      invitation_line: "Enter your seed phrase immediately",
    });
    expect(blockedPatch.ok).toBe(false);
  });

  it("supports 10-language guest UI localization with RTL mirroring, template-matched footers, and archival HTML with inline WebP hero + interactive SVG rituals", () => {
    expect(GUEST_LOCALES.length).toBe(10);
    expect(getGuestStrings("ar").dir).toBe("rtl");
    expect(getGuestStrings("ur").dir).toBe("rtl");
    expect(getGuestStrings("he").dir).toBe("rtl");
    expect(getGuestStrings("fa").dir).toBe("rtl");
    expect(getGuestStrings("en").dir).toBe("ltr");
    expect(getGuestStrings("ja").dir).toBe("ltr");
    expect(inferDefaultLocaleFromBilingual("arabic-ramadan")).toBe("ar");
    expect(inferDefaultLocaleFromBilingual("hebrew-hanukkah")).toBe("he");
    expect(inferDefaultLocaleFromBilingual("hindi-vivah")).toBe("hi");
    for (const code of GUEST_LOCALES) {
      expect(GUEST_UI_STRINGS[code].nativeLabel.length).toBeGreaterThan(0);
      expect(GUEST_UI_STRINGS[code].downloadEntryPass.length).toBeGreaterThan(0);
    }

    const ramadan = SHOWCASE_EXAMPLES.find((e) => e.id === "ramadan-iftar-majlis")!.buildConfig();
    ramadan.guestLocale = "ar";
    const matched = inferTemplateForConfig(ramadan);
    expect(matched.id).toBe("ramadan-iftar-majlis");

    const inlineDataUri = "data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=";
    const archivalRamadan = generateStandaloneHtml(ramadan, { inlinedHeroDataUrl: inlineDataUri });
    expect(archivalRamadan).toContain('<html lang="ar" dir="rtl">');
    expect(archivalRamadan).toContain(inlineDataUri);
    expect(archivalRamadan).toContain('data-rit-mode="ramadan"');
    expect(archivalRamadan).toContain('id="ramadanRange"');
    expect(archivalRamadan).toContain("https://navigatorslab.com/invite/?template=ramadan-iftar-majlis");

    const hanukkah = SHOWCASE_EXAMPLES.find((e) => e.id === "hanukkah-festival-lights")!.buildConfig();
    hanukkah.guestLocale = "he";
    const archivalHanukkah = generateStandaloneHtml(hanukkah);
    expect(archivalHanukkah).toContain('<html lang="he" dir="rtl">');
    expect(archivalHanukkah).toContain('data-rit-mode="menorah"');

    const futuristic = SHOWCASE_EXAMPLES.find((e) => e.id === "manhattan-30th-gala")!.buildConfig();
    const archivalHolo = generateStandaloneHtml(futuristic);
    expect(archivalHolo).toContain('data-rit-mode="holo"');
  });
});
