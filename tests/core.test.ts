import { describe, expect, it } from "vitest";
import {
  escapeHtml,
  escapeJsonForHtmlScript,
  inviteConfigSchema,
  isSafeHttpUrl,
  isSafeImageUrl,
  sanitizeSlug,
} from "../shared/schema";
import { clonePreset, THEME_LIST } from "../shared/themes";
import {
  buildGoogleCalendarUrl,
  buildIcsContent,
  buildMapsDirectionsUrl,
  formatReadableDateParts,
} from "../shared/calendar";
import { decodeConfigFromHash, encodeConfigToHash } from "../shared/urlCodec";
import { generateStandaloneHtml } from "../src/engine/htmlExporter";

describe("Schema validation & security sanitization", () => {
  it("validates all 5 built-in theme presets cleanly", () => {
    for (const theme of THEME_LIST) {
      const preset = clonePreset(theme.id);
      const res = inviteConfigSchema.safeParse(preset);
      expect(res.success).toBe(true);
    }
  });

  it("blocks javascript: and dangerous data:text/html URLs", () => {
    expect(isSafeHttpUrl("https://maps.google.com/?q=Jaipur")).toBe(true);
    expect(isSafeHttpUrl("javascript:alert(1)")).toBe(false);
    expect(isSafeHttpUrl("data:text/html,<script>alert(1)</script>")).toBe(false);

    expect(isSafeImageUrl("data:image/webp;base64,UklGRh4AAABXRUJQ")).toBe(true);
    expect(isSafeImageUrl("/invite/api/media/invites/test.webp")).toBe(true);
    expect(isSafeImageUrl("data:image/svg+xml;base64,PHN2Zz4=")).toBe(false);
    expect(isSafeImageUrl("javascript:alert(1)")).toBe(false);
  });

  it("sanitizes slugs and rejects reserved system routes", () => {
    expect(sanitizeSlug("Aarav & Ananya!!")).toBe("aarav-ananya");
    expect(sanitizeSlug("api")).toBe("");
    expect(sanitizeSlug("admin")).toBe("");
    expect(sanitizeSlug("ab")).toBe("");
    expect(sanitizeSlug("  Zain + Amina 2027  ")).toBe("zain-amina-2027");
  });

  it("escapes HTML and prevents </script> breakout in embedded JSON", () => {
    expect(escapeHtml(`<script>alert("x")</script>`)).toBe(
      "&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;"
    );
    const serialized = escapeJsonForHtmlScript({ evil: "</script><script>alert(1)</script>" });
    expect(serialized).not.toContain("</script>");
    expect(serialized).toContain("\\u003c/script\\u003e");
  });
});

describe("Calendar (.ics) & Google Maps links", () => {
  it("generates RFC 5545 compliant .ics content", () => {
    const preset = clonePreset("crimson-folio");
    const ics = buildIcsContent(preset);
    expect(ics).toContain("BEGIN:VCALENDAR");
    expect(ics).toContain("BEGIN:VEVENT");
    expect(ics).toContain("DTSTART:20270212T193000");
    expect(ics).toContain("SUMMARY:Aarav & Ananya — Wedding");
    expect(ics).toContain("END:VCALENDAR");
  });

  it("builds valid Google Calendar and Maps URLs", () => {
    const preset = clonePreset("ivory-wax");
    const calUrl = buildGoogleCalendarUrl(preset);
    expect(calUrl).toContain("https://calendar.google.com/calendar/render?");
    expect(calUrl).toContain("Clara");

    const mapUrl = buildMapsDirectionsUrl({ ...preset, mapsUrl: "" });
    expect(mapUrl).toContain("https://www.google.com/maps/search/?api=1&query=");
    expect(mapUrl).toContain("Villa");

    const parts = formatReadableDateParts(preset.eventDateIso);
    expect(parts.year).toBe("2027");
    expect(parts.month).toBe("June");
  });
});

describe("Zero-backend URL hash codec", () => {
  it("round-trips full InviteConfig and strips inline data-URI photos", () => {
    const preset = clonePreset("emerald-arch");
    preset.heroPhotoUrl = "data:image/webp;base64,UklGRh4AAABXRUJQ";
    const encoded = encodeConfigToHash(preset);
    expect(encoded.hash.startsWith("#d=")).toBe(true);
    expect(encoded.strippedInlinePhotos).toBe(true);

    const decoded = decodeConfigFromHash(encoded.hash);
    expect(decoded).not.toBeNull();
    expect(decoded?.headline).toBe("Zain & Amina");
    expect(decoded?.heroPhotoUrl).toBe("");
    expect(decoded?.events.length).toBe(preset.events.length);
  });

  it("returns null on corrupt hash input", () => {
    expect(decodeConfigFromHash("#d=not-valid-lz-data")).toBeNull();
    expect(decodeConfigFromHash("")).toBeNull();
  });
});

describe("Standalone Single-File HTML Exporter", () => {
  it("exports valid self-contained HTML across all 5 themes with XSS escaping", () => {
    for (const theme of THEME_LIST) {
      const cfg = clonePreset(theme.id);
      cfg.headline = `Test </script><img src=x onerror=alert(1)> ${theme.name}`;
      const html = generateStandaloneHtml(cfg);
      expect(html).toContain("<!doctype html>");
      expect(html).toContain("BEGIN:VCALENDAR");
      expect(html).not.toContain("<img src=x onerror=alert(1)>");
      expect(html).toContain("&lt;/script&gt;&lt;img src=x onerror=alert(1)&gt;");
    }
  });
});
