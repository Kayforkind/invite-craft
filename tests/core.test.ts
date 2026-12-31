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
  auditInviteContent,
  auditRsvpContent,
  isAllowedImageSource,
  isAllowedMapUrl,
} from "../shared/contentGuard";
import { clonePreset, THEME_LIST } from "../shared/themes";
import { SHOWCASE_ARTWORK, SHOWCASE_EXAMPLES } from "../shared/showcaseCatalog";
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

describe("Schema validation, 12 Showcase Examples & security sanitization", () => {
  it("validates all 5 theme presets and all 12 rich showcase examples with zero false positives", () => {
    expect(SHOWCASE_EXAMPLES.length).toBe(12);
    expect(SHOWCASE_ARTWORK.length).toBe(12);

    for (const theme of THEME_LIST) {
      const preset = clonePreset(theme.id);
      expect(inviteConfigSchema.safeParse(preset).success).toBe(true);
      expect(auditInviteContent(preset).ok).toBe(true);
    }

    for (const ex of SHOWCASE_EXAMPLES) {
      const cfg = ex.buildConfig();
      const parsed = inviteConfigSchema.safeParse(cfg);
      expect(parsed.success, `Preset ${ex.id} schema failed`).toBe(true);
      const audit = auditInviteContent(cfg, ex.id);
      expect(audit.ok, `Preset ${ex.id} falsely flagged: ${audit.reasons.join("; ")}`).toBe(true);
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
    expect(isAllowedImageSource("/showcase/royal-palace-wedding.webp")).toBe(true);
    expect(isAllowedImageSource("/invite/showcase/haldi-marigold.webp")).toBe(true);
    expect(isAllowedImageSource("/invite/api/media/invites/abc-123.webp")).toBe(true);
    expect(isAllowedImageSource("data:image/webp;base64,UklGRh4AAABXRUJQ")).toBe(true);

    expect(isAllowedImageSource("https://attacker.example/pixel.png")).toBe(false);
    expect(isAllowedImageSource("data:image/svg+xml;base64,PHN2Zz4=")).toBe(false);
    expect(isSafeImageUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeHttpUrl("data:text/html,<script>alert(1)</script>")).toBe(false);
  });

  it("blocks phishing lures, brand impersonation slugs, URL shorteners, and RSVP link spam", () => {
    const cryptoScam = clonePreset("midnight-deco");
    cryptoScam.invitationLine = "Connect your wallet today to claim your airdrop giveaway!";
    const cryptoAudit = auditInviteContent(cryptoScam, "coinbase-airdrop");
    expect(cryptoAudit.ok).toBe(false);
    expect(cryptoAudit.reasons.length).toBeGreaterThanOrEqual(2);

    const bankPhish = clonePreset("ivory-wax");
    bankPhish.headline = "Urgent Action Required";
    bankPhish.rsvpPrompt = "Verify your account password reset before account suspended.";
    const bankAudit = auditInviteContent(bankPhish, "paypal-verify");
    expect(bankAudit.ok).toBe(false);

    const badEventMap = clonePreset("crimson-folio");
    badEventMap.events[0]!.mapsUrl = "https://steal-creds.example/signin";
    const evAudit = auditInviteContent(badEventMap);
    expect(evAudit.ok).toBe(false);

    const shortenerSpam = clonePreset("botanical-garden");
    shortenerSpam.ceremonyNote = "Claim gift at bit.ly/scam123";
    expect(auditInviteContent(shortenerSpam).ok).toBe(false);

    const spamRsvp = auditRsvpContent({
      guestName: "PromoBot",
      status: "accept",
      guestCount: 1,
      attendingEvents: [],
      note: "Check out https://casino-scam.example now!",
    });
    expect(spamRsvp.ok).toBe(false);
  });

  it("sanitizes slugs and escapes HTML / script-tag breakout payloads", () => {
    expect(sanitizeSlug("Aarav & Ananya!!")).toBe("aarav-ananya");
    expect(sanitizeSlug("api")).toBe("");
    expect(sanitizeSlug("verify")).toBe("");
    expect(escapeHtml(`<script>alert("x")</script>`)).toBe(
      "&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;"
    );
    const serialized = escapeJsonForHtmlScript({ evil: "</script><script>alert(1)</script>" });
    expect(serialized).not.toContain("</script>");
    expect(serialized).toContain("\\u003c/script\\u003e");
  });
});

describe("Calendar (.ics with VALARM reminders) & Google/Apple Maps links", () => {
  it("generates RFC 5545 .ics with 24-hour and 2-hour phone alerts", () => {
    const preset = clonePreset("crimson-folio");
    const ics = buildIcsContent(preset);
    expect(ics).toContain("BEGIN:VCALENDAR");
    expect(ics).toContain("BEGIN:VEVENT");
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

describe("Zero-backend URL hash codec & Standalone Single-File HTML Export", () => {
  it("round-trips config, preserves /showcase/ WebP paths, and strips inline data-URI photos", () => {
    const preset = clonePreset("emerald-arch");
    preset.heroPhotoUrl = "data:image/webp;base64,UklGRh4AAABXRUJQ";
    const encoded = encodeConfigToHash(preset);
    expect(encoded.hash.startsWith("#d=")).toBe(true);
    expect(encoded.strippedInlinePhotos).toBe(true);

    const decoded = decodeConfigFromHash(encoded.hash);
    expect(decoded).not.toBeNull();
    expect(decoded?.headline).toBe("Zain & Amina");
    expect(decoded?.heroPhotoUrl).toBe("");
    expect(decoded?.events[0]?.imageUrl).toBe("/showcase/festive-diyas-dinner.webp");
  });

  it("exports valid self-contained HTML across all 5 themes with Google Map embed and XSS escaping", () => {
    for (const theme of THEME_LIST) {
      const cfg = clonePreset(theme.id);
      cfg.headline = `Test </script><img src=x onerror=alert(1)> ${theme.name}`;
      const html = generateStandaloneHtml(cfg);
      expect(html).toContain("<!doctype html>");
      expect(html).toContain("BEGIN:VALARM");
      expect(html).toContain("https://maps.google.com/maps?q=");
      expect(html).not.toContain("<img src=x onerror=alert(1)>");
    }
  });
});
