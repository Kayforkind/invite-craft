import type { D1Database, Fetcher, R2Bucket } from "@cloudflare/workers-types";
import {
  abuseReportSchema,
  escapeHtml,
  escapeJsonForHtmlScript,
  hostVerifySchema,
  inviteConfigSchema,
  publishInviteSchema,
  resetPinsSchema,
  rsvpSubmissionSchema,
  sanitizeSlug,
  unlockPinSchema,
  type EventItem,
  type HostPinOverview,
  type InviteConfig,
  type LockedInviteSummary,
} from "../shared/schema";
import { auditInviteContent, auditRsvpContent } from "../shared/contentGuard";
import {
  createUnlockToken,
  hashSecretPbkdf2,
  isValidPin,
  timingSafeEqualStr,
  verifySecretPbkdf2,
  verifyUnlockToken,
} from "../shared/pinCrypto";
import { THEMES } from "../shared/themes";
import { formatReadableDateParts } from "../shared/calendar";

export interface Env {
  ASSETS: Fetcher;
  INVITES_DB: D1Database;
  MEDIA_R2?: R2Bucket;
  PUBLIC_BASE_URL?: string;
}

interface StoredEventPin {
  hash: string;
  hint: string;
}

type StoredEventPinsMap = Record<string, StoredEventPin>;

interface InviteRow {
  slug: string;
  manage_token_hash: string;
  title: string;
  occasion: string;
  theme_id: string;
  event_date: string;
  config_json: string;
  views: number;
  status?: string;
  invite_pin_enabled?: number;
  invite_pin_hash?: string;
  invite_pin_hint?: string;
  event_pins_json?: string;
  recovery_passphrase_hash?: string;
  recovery_hint?: string;
  pin_version?: number;
  created_at: string;
  updated_at: string;
}

const MAX_UPLOAD_BYTES = 350_000; // 350 KB WebP cap
const MAX_CONFIG_BYTES = 480_000;
const RATE_WINDOW_SEC = 3600;
const PIN_RATE_WINDOW_SEC = 900; // 15-minute window for PIN & recovery attempts
const AUTO_QUARANTINE_THRESHOLD = 3;

const CSP_POLICY = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com data:",
  "img-src 'self' data: blob:",
  "media-src 'self' https://navigatorslab.com",
  "frame-src https://maps.google.com https://www.google.com",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "frame-ancestors 'self'",
].join("; ");

const SECURITY_HEADERS: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "SAMEORIGIN",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
};

function logSecurityEvent(event: string, payload: Record<string, unknown>): void {
  console.log(JSON.stringify({ level: "security", event, ts: new Date().toISOString(), ...payload }));
}

function jsonResponse(data: unknown, status = 200, extraHeaders: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...SECURITY_HEADERS,
      ...extraHeaders,
    },
  });
}

function getClientIp(request: Request): string {
  return request.headers.get("CF-Connecting-IP") || request.headers.get("X-Forwarded-For") || "local";
}

async function sha256Hex(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function randomBase64Url(byteLen = 24): string {
  const buf = new Uint8Array(byteLen);
  crypto.getRandomValues(buf);
  let binary = "";
  for (const byte of buf) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function randomShortSuffix(len = 4): string {
  const chars = "abcdefghjkmnpqrstuvwxyz23456789";
  const buf = new Uint8Array(len);
  crypto.getRandomValues(buf);
  let out = "";
  for (const byte of buf) {
    out += chars[byte % chars.length] ?? "x";
  }
  return out;
}

async function checkRateLimit(
  db: D1Database,
  bucketPrefix: string,
  ip: string,
  maxHits: number,
  windowSec = RATE_WINDOW_SEC
): Promise<boolean> {
  const nowSec = Math.floor(Date.now() / 1000);
  const ipHash = (await sha256Hex(ip)).slice(0, 20);
  const bucketKey = `${bucketPrefix}:${ipHash}`;

  const row = await db
    .prepare("SELECT hits, window_start FROM rate_limits WHERE bucket_key = ?1")
    .bind(bucketKey)
    .first<{ hits: number; window_start: number }>();

  if (!row || nowSec - row.window_start >= windowSec) {
    await db
      .prepare(
        "INSERT INTO rate_limits (bucket_key, hits, window_start) VALUES (?1, 1, ?2) ON CONFLICT(bucket_key) DO UPDATE SET hits = 1, window_start = ?2"
      )
      .bind(bucketKey, nowSec)
      .run();
    return true;
  }

  if (row.hits >= maxHits) {
    return false;
  }

  await db
    .prepare("UPDATE rate_limits SET hits = hits + 1 WHERE bucket_key = ?1")
    .bind(bucketKey)
    .run();
  return true;
}

function isWebpMagic(bytes: Uint8Array): boolean {
  if (bytes.length < 12) return false;
  return (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  );
}

function parseStoredEventPins(raw?: string): StoredEventPinsMap {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as StoredEventPinsMap;
    }
  } catch {
    // ignore malformed
  }
  return {};
}

/**
 * Strips all plaintext PINs and recovery passphrases from InviteConfig before
 * saving to D1 and computes salted PBKDF2-HMAC-SHA256 hashes.
 */
async function preparePinStorage(
  config: InviteConfig,
  existing?: {
    invitePinEnabled: boolean;
    invitePinHash: string;
    eventPins: StoredEventPinsMap;
    recoveryPassphraseHash: string;
    pinVersion: number;
  }
): Promise<
  | {
      ok: true;
      sanitizedConfig: InviteConfig;
      invitePinEnabled: number;
      invitePinHash: string;
      invitePinHint: string;
      eventPinsJson: string;
      recoveryPassphraseHash: string;
      recoveryHint: string;
      pinVersion: number;
    }
  | { ok: false; error: string }
> {
  const ac = config.accessControl;
  let pinChanged = false;

  let invitePinHash = "";
  const invitePinEnabled = ac.invitePinEnabled ? 1 : 0;
  if (ac.invitePinEnabled) {
    if (ac.invitePin.trim()) {
      if (!isValidPin(ac.invitePin)) {
        return { ok: false, error: "Invitation PIN must be 4–12 letters or numbers." };
      }
      invitePinHash = await hashSecretPbkdf2(ac.invitePin, true);
      pinChanged = true;
    } else if (existing?.invitePinHash) {
      invitePinHash = existing.invitePinHash;
    } else {
      return { ok: false, error: "Please enter a 4–12 character Invitation PIN before publishing." };
    }
  } else if (existing?.invitePinEnabled) {
    pinChanged = true;
  }

  let recoveryPassphraseHash = existing?.recoveryPassphraseHash ?? "";
  if (ac.recoveryPassphrase.trim()) {
    if (ac.recoveryPassphrase.trim().length < 6) {
      return { ok: false, error: "Creator recovery passphrase must be at least 6 characters." };
    }
    recoveryPassphraseHash = await hashSecretPbkdf2(ac.recoveryPassphrase, false);
  }

  const nextEventPins: StoredEventPinsMap = {};
  for (const ev of config.events) {
    if (ev.pinEnabled) {
      if (ev.pin.trim()) {
        if (!isValidPin(ev.pin)) {
          return {
            ok: false,
            error: `Event "${ev.title}" PIN must be 4–12 letters or numbers.`,
          };
        }
        nextEventPins[ev.id] = {
          hash: await hashSecretPbkdf2(ev.pin, true),
          hint: ev.pinHint.trim(),
        };
      } else if (existing?.eventPins[ev.id]?.hash) {
        nextEventPins[ev.id] = {
          hash: existing.eventPins[ev.id]!.hash,
          hint: ev.pinHint.trim() || existing.eventPins[ev.id]!.hint,
        };
      } else {
        return {
          ok: false,
          error: `Event "${ev.title}" has PIN protection enabled — please set a 4–12 character PIN.`,
        };
      }
    }
  }

  const sanitizedConfig: InviteConfig = {
    ...config,
    accessControl: {
      invitePinEnabled: Boolean(invitePinEnabled),
      invitePin: "",
      invitePinHash: "",
      invitePinHint: ac.invitePinHint.trim(),
      recoveryPassphrase: "",
      recoveryHint: ac.recoveryHint.trim(),
    },
    events: config.events.map((ev) => ({
      ...ev,
      pinEnabled: Boolean(nextEventPins[ev.id]),
      pin: "",
      pinHash: "",
      pinHint: ev.pinHint.trim(),
      isLocked: undefined,
    })),
  };

  const baseVersion = existing?.pinVersion ?? 1;
  return {
    ok: true,
    sanitizedConfig,
    invitePinEnabled,
    invitePinHash,
    invitePinHint: ac.invitePinHint.trim(),
    eventPinsJson: JSON.stringify(nextEventPins),
    recoveryPassphraseHash,
    recoveryHint: ac.recoveryHint.trim(),
    pinVersion: existing ? (pinChanged ? baseVersion + 1 : baseVersion) : 1,
  };
}

/**
 * Redacts private venue/map/photo details for any individual event protected by an Event PIN.
 * Never returns plaintext PINs, hashes, or creator recovery passphrases.
 */
function redactConfigForGuest(config: InviteConfig, eventPins: StoredEventPinsMap): InviteConfig {
  return {
    ...config,
    accessControl: {
      invitePinEnabled: config.accessControl.invitePinEnabled,
      invitePin: "",
      invitePinHash: "",
      invitePinHint: config.accessControl.invitePinHint,
      recoveryPassphrase: "",
      recoveryHint: config.accessControl.recoveryHint,
    },
    events: config.events.map((ev): EventItem => {
      const pinMeta = eventPins[ev.id];
      if (!pinMeta?.hash) {
        return { ...ev, pin: "", pinHash: "", isLocked: false };
      }
      return {
        ...ev,
        timeLabel: "",
        venue: "",
        mapsUrl: "",
        imageUrl: "",
        dressCode: "",
        pinEnabled: true,
        pin: "",
        pinHash: "",
        pinHint: pinMeta.hint || ev.pinHint || "",
        isLocked: true,
      };
    }),
  };
}

/**
 * Safe public summary returned when an invitation is locked by an Invitation PIN.
 * Strictly excludes venue address, Google Maps, private event details, photos, and RSVPs.
 */
function buildLockedSummary(row: InviteRow, config: InviteConfig, eventPins: StoredEventPinsMap): LockedInviteSummary {
  return {
    locked: true,
    slug: row.slug,
    themeId: config.themeId,
    coverStyle: config.coverStyle,
    layoutTarget: config.layoutTarget,
    monogram: config.monogram || "✦",
    occasion: config.occasion,
    headline: config.headline,
    coverSubtitle: config.coverSubtitle,
    pinHint: row.invite_pin_hint || config.accessControl.invitePinHint || "",
    hasRecoveryPassphrase: Boolean(row.recovery_passphrase_hash),
    recoveryHint: row.recovery_hint || config.accessControl.recoveryHint || "",
    eventPinCount: Object.keys(eventPins).length,
  };
}

async function verifyHostOwnership(
  request: Request,
  row: InviteRow,
  recoveryPassphrase?: string
): Promise<{ ok: boolean; via: "token" | "recovery" | "none" }> {
  const token = (request.headers.get("X-Manage-Token") || "").trim();
  if (token) {
    const suppliedHash = await sha256Hex(token);
    if (timingSafeEqualStr(suppliedHash, row.manage_token_hash)) {
      return { ok: true, via: "token" };
    }
  }
  const phrase = (recoveryPassphrase || "").trim();
  if (phrase && row.recovery_passphrase_hash) {
    const valid = await verifySecretPbkdf2(phrase, row.recovery_passphrase_hash, false);
    if (valid) {
      return { ok: true, via: "recovery" };
    }
  }
  return { ok: false, via: "none" };
}

function buildOgSvg(config: InviteConfig, isPinLocked: boolean): string {
  const theme = THEMES[config.themeId];
  const bg = config.customPalette.primary ?? theme.palette.coverBg;
  const bgAlt = theme.palette.coverBgAlt;
  const ink = theme.palette.coverInk;
  const dateParts = formatReadableDateParts(config.eventDateIso);
  const subtitleLine = isPinLocked
    ? "Private PIN-Protected Invitation · Tap to Unlock"
    : `${dateParts.fullLine} · ${config.venueName}`;
  const ctaText = isPinLocked ? "ENTER PIN TO OPEN" : "TAP TO OPEN INVITE";

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${escapeHtml(bg)}"/>
      <stop offset="100%" stop-color="${escapeHtml(bgAlt)}"/>
    </linearGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#bg)"/>
  <rect x="38" y="38" width="1124" height="554" rx="24" fill="none" stroke="${escapeHtml(ink)}" stroke-opacity="0.45" stroke-width="2"/>
  <rect x="52" y="52" width="1096" height="526" rx="18" fill="none" stroke="${escapeHtml(ink)}" stroke-opacity="0.25" stroke-width="1"/>
  <circle cx="600" cy="146" r="46" fill="none" stroke="${escapeHtml(ink)}" stroke-width="1.8" stroke-opacity="0.8"/>
  <text x="600" y="156" text-anchor="middle" fill="${escapeHtml(ink)}" font-family="Georgia, serif" font-size="28" font-weight="600">${escapeHtml(config.monogram || "✦")}</text>
  <text x="600" y="242" text-anchor="middle" fill="${escapeHtml(ink)}" fill-opacity="0.8" font-family="Inter, system-ui, sans-serif" font-size="20" letter-spacing="6">${escapeHtml(config.occasion.toUpperCase())}</text>
  <text x="600" y="338" text-anchor="middle" fill="${escapeHtml(ink)}" font-family="Georgia, serif" font-size="72" font-weight="600">${escapeHtml(config.headline)}</text>
  <text x="600" y="408" text-anchor="middle" fill="${escapeHtml(ink)}" fill-opacity="0.88" font-family="Inter, system-ui, sans-serif" font-size="26">${escapeHtml(subtitleLine)}</text>
  <rect x="442" y="460" width="316" height="50" rx="25" fill="${escapeHtml(ink)}" fill-opacity="0.14" stroke="${escapeHtml(ink)}" stroke-opacity="0.65"/>
  <text x="600" y="492" text-anchor="middle" fill="${escapeHtml(ink)}" font-family="Inter, system-ui, sans-serif" font-size="18" font-weight="600" letter-spacing="3">${ctaText}</text>
  <text x="600" y="556" text-anchor="middle" fill="${escapeHtml(ink)}" fill-opacity="0.6" font-family="Inter, system-ui, sans-serif" font-size="15">Crafted with InviteCraft · NavigatorsLab</text>
</svg>`;
}

function buildQuarantinedHtml(slug: string): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="robots" content="noindex, nofollow" />
<title>Invitation Under Safety Review · NavigatorsLab</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;background:#f8fafc;color:#0f172a;font-family:system-ui,-apple-system,sans-serif}.box{max-width:460px;background:#fff;border:1px solid rgba(15,23,42,.12);border-radius:18px;padding:28px;text-align:center;box-shadow:0 16px 40px rgba(15,23,42,.08)}h1{margin:0 0 10px;font-size:1.3rem}p{margin:0 0 18px;color:#475569;font-size:.92rem;line-height:1.5}a{display:inline-block;padding:10px 18px;border-radius:10px;background:#0f172a;color:#fff;text-decoration:none;font-weight:600;font-size:.85rem}</style>
</head>
<body>
<div class="box">
  <h1>Invitation Under Safety Review</h1>
  <p>The link <code>/invite/${escapeHtml(slug)}</code> has been temporarily quarantined by NavigatorsLab's automated anti-phishing &amp; community safety shield.</p>
  <a href="/invite/">Create a Verified Invitation →</a>
</div>
</body>
</html>`;
}

function getBaseShareOrigin(request: Request, env: Env): string {
  if (env.PUBLIC_BASE_URL) {
    return env.PUBLIC_BASE_URL.replace(/\/+$/, "");
  }
  const url = new URL(request.url);
  return `${url.origin}/invite`;
}

async function resolveUniqueSlug(db: D1Database, preferredRaw: string | undefined, fallbackHeadline: string): Promise<string> {
  const base = sanitizeSlug(preferredRaw || "") || sanitizeSlug(fallbackHeadline) || "celebration";
  const existing = await db
    .prepare("SELECT slug FROM invites WHERE slug = ?1")
    .bind(base)
    .first<{ slug: string }>();

  if (!existing) return base;

  for (let i = 0; i < 6; i += 1) {
    const candidate = `${base.slice(0, 34)}-${randomShortSuffix(4)}`;
    const taken = await db
      .prepare("SELECT slug FROM invites WHERE slug = ?1")
      .bind(candidate)
      .first<{ slug: string }>();
    if (!taken) return candidate;
  }
  return `${base.slice(0, 28)}-${Date.now().toString(36)}`;
}

async function fetchInviteRow(db: D1Database, slug: string): Promise<InviteRow | null> {
  return db
    .prepare(
      `SELECT slug, manage_token_hash, title, occasion, theme_id, event_date, config_json, views, status,
              invite_pin_enabled, invite_pin_hash, invite_pin_hint, event_pins_json,
              recovery_passphrase_hash, recovery_hint, pin_version, created_at, updated_at
       FROM invites WHERE slug = ?1`
    )
    .bind(slug)
    .first<InviteRow>();
}

async function handleApi(request: Request, env: Env, apiPath: string, mountPrefix: string): Promise<Response> {
  const method = request.method.toUpperCase();

  // 1. Health endpoint
  if (apiPath === "/api/health" && method === "GET") {
    try {
      await env.INVITES_DB.prepare("SELECT 1").first();
      return jsonResponse({
        ok: true,
        service: "invite-craft",
        db: "ok",
        securityShield: "active",
        pinAccessControl: "active",
      });
    } catch {
      return jsonResponse({ ok: false, service: "invite-craft", db: "error" }, 503);
    }
  }

  // 2. Upload EXIF-stripped WebP photo to R2
  if (apiPath === "/api/upload" && method === "POST") {
    if (!env.MEDIA_R2) {
      return jsonResponse({ error: "Media bucket not configured" }, 501);
    }
    const allowed = await checkRateLimit(env.INVITES_DB, "upload", getClientIp(request), 30);
    if (!allowed) {
      return jsonResponse({ error: "Upload rate limit reached. Please wait a bit." }, 429);
    }

    const body = new Uint8Array(await request.arrayBuffer());
    if (body.byteLength === 0 || body.byteLength > MAX_UPLOAD_BYTES) {
      return jsonResponse({ error: "Image must be a WebP file under 350 KB." }, 413);
    }
    if (!isWebpMagic(body)) {
      logSecurityEvent("upload_rejected_bad_magic", { bytes: body.byteLength });
      return jsonResponse({ error: "Only valid WebP images are accepted." }, 400);
    }

    const key = `invites/${crypto.randomUUID()}.webp`;
    await env.MEDIA_R2.put(key, body, {
      httpMetadata: {
        contentType: "image/webp",
        cacheControl: "public, max-age=31536000, immutable",
      },
    });
    return jsonResponse({ url: `${mountPrefix}/api/media/${key}`, bytes: body.byteLength }, 201);
  }

  // 3. Serve WebP photo from R2
  if (apiPath.startsWith("/api/media/") && method === "GET") {
    if (!env.MEDIA_R2) {
      return new Response("Not found", { status: 404, headers: SECURITY_HEADERS });
    }
    const key = apiPath.slice("/api/media/".length);
    if (!/^invites\/[a-zA-Z0-9-]+\.webp$/.test(key)) {
      return new Response("Invalid media key", { status: 400, headers: SECURITY_HEADERS });
    }
    const obj = await env.MEDIA_R2.get(key);
    if (!obj) {
      return new Response("Not found", { status: 404, headers: SECURITY_HEADERS });
    }
    const bytes = await obj.arrayBuffer();
    return new Response(bytes, {
      status: 200,
      headers: {
        "Content-Type": "image/webp",
        "Cache-Control": "public, max-age=31536000, immutable",
        ...SECURITY_HEADERS,
      },
    });
  }

  // 4. Dynamic OG Social Preview Card SVG (redacts venue/date when PIN-locked)
  const ogMatch = /^\/api\/og\/([a-z0-9-]{3,48})\.svg$/.exec(apiPath);
  if (ogMatch?.[1] && method === "GET") {
    const row = await fetchInviteRow(env.INVITES_DB, ogMatch[1]);
    if (!row || row.status === "quarantined") {
      return new Response("Not found", { status: 404, headers: SECURITY_HEADERS });
    }
    const parsed = inviteConfigSchema.safeParse(JSON.parse(row.config_json));
    if (!parsed.success) {
      return new Response("Corrupt invite", { status: 500, headers: SECURITY_HEADERS });
    }
    const isPinLocked = Number(row.invite_pin_enabled ?? 0) === 1 && Boolean(row.invite_pin_hash);
    return new Response(buildOgSvg(parsed.data, isPinLocked), {
      status: 200,
      headers: {
        "Content-Type": "image/svg+xml; charset=utf-8",
        "Cache-Control": "public, max-age=300",
        ...SECURITY_HEADERS,
      },
    });
  }

  // 5. Publish new hosted invitation (strict anti-phishing + PBKDF2 PIN hashing)
  if (apiPath === "/api/invites" && method === "POST") {
    const allowed = await checkRateLimit(env.INVITES_DB, "publish", getClientIp(request), 8);
    if (!allowed) {
      return jsonResponse({ error: "Publish limit reached (8 invites/hour). Please try again later." }, 429);
    }

    const rawText = await request.text();
    if (rawText.length > MAX_CONFIG_BYTES) {
      return jsonResponse({ error: "Invitation payload is too large." }, 413);
    }

    let parsedBody: unknown;
    try {
      parsedBody = JSON.parse(rawText);
    } catch {
      return jsonResponse({ error: "Malformed JSON body." }, 400);
    }

    const result = publishInviteSchema.safeParse(parsedBody);
    if (!result.success) {
      return jsonResponse(
        { error: "Invalid invitation configuration.", details: result.error.flatten() },
        400
      );
    }

    const { config, slug: desiredSlug } = result.data;
    const candidateSlug = sanitizeSlug(desiredSlug || "") || sanitizeSlug(config.headline);
    const audit = auditInviteContent(config, candidateSlug || desiredSlug);
    if (!audit.ok) {
      logSecurityEvent("invite_publish_blocked", {
        category: audit.category,
        riskScore: audit.riskScore,
        slug: candidateSlug,
      });
      return jsonResponse(
        {
          error: "Blocked by InviteCraft Anti-Phishing & Safety Filter.",
          category: audit.category,
          reasons: audit.reasons,
        },
        400
      );
    }

    const prepared = await preparePinStorage(config);
    if (!prepared.ok) {
      return jsonResponse({ error: prepared.error }, 400);
    }

    const slug = await resolveUniqueSlug(env.INVITES_DB, desiredSlug, config.headline);
    const manageToken = randomBase64Url(24);
    const manageTokenHash = await sha256Hex(manageToken);
    const now = new Date().toISOString();

    await env.INVITES_DB.prepare(
      `INSERT INTO invites (
         slug, manage_token_hash, title, occasion, theme_id, event_date, config_json, views, status,
         invite_pin_enabled, invite_pin_hash, invite_pin_hint, event_pins_json,
         recovery_passphrase_hash, recovery_hint, pin_version, created_at, updated_at
       )
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 0, 'active', ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?15)`
    )
      .bind(
        slug,
        manageTokenHash,
        prepared.sanitizedConfig.headline,
        prepared.sanitizedConfig.occasion,
        prepared.sanitizedConfig.themeId,
        prepared.sanitizedConfig.eventDateIso,
        JSON.stringify(prepared.sanitizedConfig),
        prepared.invitePinEnabled,
        prepared.invitePinHash,
        prepared.invitePinHint,
        prepared.eventPinsJson,
        prepared.recoveryPassphraseHash,
        prepared.recoveryHint,
        prepared.pinVersion,
        now
      )
      .run();

    const shareUrl = `${getBaseShareOrigin(request, env)}/${slug}`;
    return jsonResponse(
      {
        slug,
        shareUrl,
        manageToken,
        invitePinEnabled: Boolean(prepared.invitePinEnabled),
        createdAt: now,
        updatedAt: now,
      },
      201
    );
  }

  // 6. Per-Event PIN Unlock: POST /api/invites/:slug/events/:eventId/unlock
  const eventUnlockMatch =
    /^\/api\/invites\/([a-z0-9-]{3,48})\/events\/([a-zA-Z0-9_-]{1,40})\/unlock$/.exec(apiPath);
  if (eventUnlockMatch?.[1] && eventUnlockMatch[2] && method === "POST") {
    const slug = eventUnlockMatch[1];
    const eventId = eventUnlockMatch[2];
    const allowed = await checkRateLimit(
      env.INVITES_DB,
      `ev_unlock:${slug}`,
      getClientIp(request),
      20,
      PIN_RATE_WINDOW_SEC
    );
    if (!allowed) {
      return jsonResponse({ error: "Too many PIN attempts. Please wait 15 minutes and try again." }, 429);
    }

    const row = await fetchInviteRow(env.INVITES_DB, slug);
    if (!row) return jsonResponse({ error: "Invitation not found." }, 404);
    if (row.status === "quarantined") {
      return jsonResponse({ error: "This invitation is under safety review." }, 451);
    }

    const isInviteLocked = Number(row.invite_pin_enabled ?? 0) === 1 && Boolean(row.invite_pin_hash);
    if (isInviteLocked) {
      const unlockToken = (request.headers.get("X-Unlock-Token") || "").trim();
      const validSession = await verifyUnlockToken(
        unlockToken,
        slug,
        Number(row.pin_version ?? 1),
        row.manage_token_hash
      );
      if (!validSession) {
        return jsonResponse({ error: "Please unlock the invitation with its main PIN first." }, 401);
      }
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return jsonResponse({ error: "Malformed JSON body." }, 400);
    }

    const parsedPin = unlockPinSchema.safeParse(body);
    if (!parsedPin.success) {
      return jsonResponse({ error: "Please enter a valid 4–12 character event PIN." }, 400);
    }

    const cfgParsed = inviteConfigSchema.safeParse(JSON.parse(row.config_json));
    if (!cfgParsed.success) return jsonResponse({ error: "Corrupt invite data." }, 500);

    const targetEvent = cfgParsed.data.events.find((e) => e.id === eventId);
    if (!targetEvent) return jsonResponse({ error: "Event not found." }, 404);

    const eventPins = parseStoredEventPins(row.event_pins_json);
    const pinEntry = eventPins[eventId];
    if (pinEntry?.hash) {
      const matched = await verifySecretPbkdf2(parsedPin.data.pin, pinEntry.hash, true);
      if (!matched) {
        logSecurityEvent("event_pin_rejected", { slug, eventId });
        return jsonResponse(
          { error: "Incorrect event PIN. Please check with the host for this event's code." },
          403
        );
      }
    }

    return jsonResponse({
      unlocked: true,
      event: {
        ...targetEvent,
        pin: "",
        pinHash: "",
        isLocked: false,
      },
    });
  }

  // 7. Invite item routes: /api/invites/:slug, /unlock, /host-verify, /reset-pins, /rsvp, /rsvps, /report
  const inviteMatch =
    /^\/api\/invites\/([a-z0-9-]{3,48})(?:\/(unlock|host-verify|reset-pins|rsvp|rsvps|report))?$/.exec(
      apiPath
    );
  if (inviteMatch?.[1]) {
    const slug = inviteMatch[1];
    const subAction = inviteMatch[2];

    // 7a. GET /api/invites/:slug (Returns LockedInviteSummary if invite PIN enabled; redacts locked events otherwise)
    if (!subAction && method === "GET") {
      const row = await fetchInviteRow(env.INVITES_DB, slug);
      if (!row) {
        return jsonResponse({ error: "Invitation not found." }, 404);
      }
      if (row.status === "quarantined") {
        return jsonResponse({ error: "This invitation is under safety review." }, 451);
      }

      const cfgParsed = inviteConfigSchema.safeParse(JSON.parse(row.config_json));
      if (!cfgParsed.success) {
        return jsonResponse({ error: "Invitation format error." }, 500);
      }

      await env.INVITES_DB.prepare("UPDATE invites SET views = views + 1 WHERE slug = ?1")
        .bind(slug)
        .run();

      const eventPins = parseStoredEventPins(row.event_pins_json);
      const isInviteLocked = Number(row.invite_pin_enabled ?? 0) === 1 && Boolean(row.invite_pin_hash);
      if (isInviteLocked) {
        return jsonResponse({
          locked: true,
          slug: row.slug,
          summary: buildLockedSummary(row, cfgParsed.data, eventPins),
          views: row.views + 1,
        });
      }

      return jsonResponse({
        locked: false,
        slug: row.slug,
        config: redactConfigForGuest(cfgParsed.data, eventPins),
        views: row.views + 1,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      });
    }

    // 7b. POST /api/invites/:slug/unlock (Verify Invitation PIN & issue short-lived signed unlockToken)
    if (subAction === "unlock" && method === "POST") {
      const allowed = await checkRateLimit(
        env.INVITES_DB,
        `pin_unlock:${slug}`,
        getClientIp(request),
        15,
        PIN_RATE_WINDOW_SEC
      );
      if (!allowed) {
        return jsonResponse(
          { error: "Too many incorrect PIN attempts. Please wait 15 minutes and try again." },
          429
        );
      }

      const row = await fetchInviteRow(env.INVITES_DB, slug);
      if (!row) return jsonResponse({ error: "Invitation not found." }, 404);
      if (row.status === "quarantined") {
        return jsonResponse({ error: "This invitation is under safety review." }, 451);
      }

      let body: unknown;
      try {
        body = await request.json();
      } catch {
        return jsonResponse({ error: "Malformed JSON body." }, 400);
      }

      const parsedPin = unlockPinSchema.safeParse(body);
      if (!parsedPin.success) {
        return jsonResponse({ error: "Please enter a valid 4–12 character PIN." }, 400);
      }

      const cfgParsed = inviteConfigSchema.safeParse(JSON.parse(row.config_json));
      if (!cfgParsed.success) return jsonResponse({ error: "Corrupt invite data." }, 500);

      const isInviteLocked = Number(row.invite_pin_enabled ?? 0) === 1 && Boolean(row.invite_pin_hash);
      if (isInviteLocked) {
        const matched = await verifySecretPbkdf2(parsedPin.data.pin, row.invite_pin_hash || "", true);
        if (!matched) {
          logSecurityEvent("invite_pin_rejected", { slug });
          return jsonResponse(
            { error: "Incorrect invitation PIN. Please double-check with the host." },
            403
          );
        }
      }

      const pinVersion = Number(row.pin_version ?? 1);
      const unlockToken = await createUnlockToken(slug, pinVersion, row.manage_token_hash);
      const eventPins = parseStoredEventPins(row.event_pins_json);

      return jsonResponse({
        unlocked: true,
        slug: row.slug,
        unlockToken,
        config: redactConfigForGuest(cfgParsed.data, eventPins),
      });
    }

    // 7c. POST /api/invites/:slug/host-verify (Creator forgot PIN: authenticate via Manage Key OR Recovery Passphrase)
    if (subAction === "host-verify" && method === "POST") {
      const allowed = await checkRateLimit(
        env.INVITES_DB,
        `host_verify:${slug}`,
        getClientIp(request),
        10,
        PIN_RATE_WINDOW_SEC
      );
      if (!allowed) {
        return jsonResponse({ error: "Too many verification attempts. Please try again in 15 minutes." }, 429);
      }

      const row = await fetchInviteRow(env.INVITES_DB, slug);
      if (!row) return jsonResponse({ error: "Invitation not found." }, 404);

      let rawBody: unknown = {};
      try {
        const txt = await request.text();
        rawBody = txt ? JSON.parse(txt) : {};
      } catch {
        return jsonResponse({ error: "Malformed JSON body." }, 400);
      }
      const parsedBody = hostVerifySchema.safeParse(rawBody);
      if (!parsedBody.success) {
        return jsonResponse({ error: "Invalid request." }, 400);
      }

      const auth = await verifyHostOwnership(request, row, parsedBody.data.recoveryPassphrase);
      if (!auth.ok) {
        logSecurityEvent("host_verify_failed", { slug });
        return jsonResponse(
          { error: "Invalid Host Management Key or Recovery Passphrase." },
          403
        );
      }

      const cfgParsed = inviteConfigSchema.safeParse(JSON.parse(row.config_json));
      if (!cfgParsed.success) return jsonResponse({ error: "Corrupt invite data." }, 500);

      const eventPins = parseStoredEventPins(row.event_pins_json);
      const overview: HostPinOverview = {
        slug: row.slug,
        headline: cfgParsed.data.headline,
        occasion: cfgParsed.data.occasion,
        invitePinEnabled: Number(row.invite_pin_enabled ?? 0) === 1,
        invitePinHint: row.invite_pin_hint || cfgParsed.data.accessControl.invitePinHint || "",
        hasRecoveryPassphrase: Boolean(row.recovery_passphrase_hash),
        recoveryHint: row.recovery_hint || cfgParsed.data.accessControl.recoveryHint || "",
        pinVersion: Number(row.pin_version ?? 1),
        events: cfgParsed.data.events.map((ev) => ({
          id: ev.id,
          title: ev.title,
          dateLabel: ev.dateLabel,
          pinEnabled: Boolean(eventPins[ev.id]?.hash),
          pinHint: eventPins[ev.id]?.hint || ev.pinHint || "",
        })),
      };

      return jsonResponse({ ok: true, authVia: auth.via, overview });
    }

    // 7d. POST /api/invites/:slug/reset-pins (Create brand-new Invitation PIN & Per-Event PINs if creator forgot!)
    if (subAction === "reset-pins" && method === "POST") {
      const allowed = await checkRateLimit(
        env.INVITES_DB,
        `pin_reset:${slug}`,
        getClientIp(request),
        10,
        PIN_RATE_WINDOW_SEC
      );
      if (!allowed) {
        return jsonResponse({ error: "Too many PIN reset attempts. Please wait 15 minutes." }, 429);
      }

      const row = await fetchInviteRow(env.INVITES_DB, slug);
      if (!row) return jsonResponse({ error: "Invitation not found." }, 404);
      if (row.status === "quarantined") {
        return jsonResponse({ error: "Quarantined invitations cannot be modified." }, 403);
      }

      let rawBody: unknown;
      try {
        rawBody = await request.json();
      } catch {
        return jsonResponse({ error: "Malformed JSON body." }, 400);
      }

      const parsed = resetPinsSchema.safeParse(rawBody);
      if (!parsed.success) {
        return jsonResponse(
          { error: "Invalid PIN reset payload.", details: parsed.error.flatten() },
          400
        );
      }

      const auth = await verifyHostOwnership(request, row, parsed.data.recoveryPassphrase);
      if (!auth.ok) {
        logSecurityEvent("pin_reset_unauthorized", { slug });
        return jsonResponse(
          { error: "Invalid Host Management Key or Recovery Passphrase." },
          403
        );
      }

      const cfgParsed = inviteConfigSchema.safeParse(JSON.parse(row.config_json));
      if (!cfgParsed.success) return jsonResponse({ error: "Corrupt invite data." }, 500);
      const cfg = cfgParsed.data;

      let nextInvitePinEnabled = Number(row.invite_pin_enabled ?? 0);
      let nextInvitePinHash = row.invite_pin_hash || "";
      let nextInvitePinHint = row.invite_pin_hint || cfg.accessControl.invitePinHint || "";

      if (typeof parsed.data.invitePinEnabled === "boolean") {
        nextInvitePinEnabled = parsed.data.invitePinEnabled ? 1 : 0;
      }
      if (parsed.data.newInvitePinHint !== undefined) {
        nextInvitePinHint = parsed.data.newInvitePinHint.trim();
      }
      if (parsed.data.newInvitePin && parsed.data.newInvitePin.trim()) {
        if (!isValidPin(parsed.data.newInvitePin)) {
          return jsonResponse({ error: "New Invitation PIN must be 4–12 letters or numbers." }, 400);
        }
        nextInvitePinHash = await hashSecretPbkdf2(parsed.data.newInvitePin, true);
        nextInvitePinEnabled = 1;
      } else if (nextInvitePinEnabled === 1 && !nextInvitePinHash) {
        return jsonResponse({ error: "Please provide a new 4–12 character Invitation PIN." }, 400);
      } else if (nextInvitePinEnabled === 0) {
        nextInvitePinHash = "";
      }

      // Update per-event PINs
      const existingEventPins = parseStoredEventPins(row.event_pins_json);
      const nextEventPins: StoredEventPinsMap = { ...existingEventPins };
      let updatedEventsCount = 0;

      if (parsed.data.eventPins) {
        for (const item of parsed.data.eventPins) {
          const existsInInvite = cfg.events.some((ev) => ev.id === item.eventId);
          if (!existsInInvite) continue;

          if (!item.pinEnabled) {
            delete nextEventPins[item.eventId];
            updatedEventsCount += 1;
            continue;
          }

          const hintText = item.pinHint?.trim() ?? existingEventPins[item.eventId]?.hint ?? "";
          if (item.newPin && item.newPin.trim()) {
            if (!isValidPin(item.newPin)) {
              return jsonResponse(
                { error: `New PIN for event "${item.eventId}" must be 4–12 letters or numbers.` },
                400
              );
            }
            nextEventPins[item.eventId] = {
              hash: await hashSecretPbkdf2(item.newPin, true),
              hint: hintText,
            };
            updatedEventsCount += 1;
          } else if (existingEventPins[item.eventId]?.hash) {
            nextEventPins[item.eventId] = {
              hash: existingEventPins[item.eventId]!.hash,
              hint: hintText,
            };
            updatedEventsCount += 1;
          } else {
            return jsonResponse(
              { error: `Please enter a new PIN to lock event "${item.eventId}".` },
              400
            );
          }
        }
      }

      // Optional recovery passphrase update
      let nextRecoveryHash = row.recovery_passphrase_hash || "";
      let nextRecoveryHint = row.recovery_hint || cfg.accessControl.recoveryHint || "";
      if (parsed.data.newRecoveryPassphrase && parsed.data.newRecoveryPassphrase.trim()) {
        if (parsed.data.newRecoveryPassphrase.trim().length < 6) {
          return jsonResponse({ error: "Recovery passphrase must be at least 6 characters." }, 400);
        }
        nextRecoveryHash = await hashSecretPbkdf2(parsed.data.newRecoveryPassphrase, false);
      }
      if (parsed.data.newRecoveryHint !== undefined) {
        nextRecoveryHint = parsed.data.newRecoveryHint.trim();
      }

      // Sanitize & audit updated hints in config_json
      const nextConfig: InviteConfig = {
        ...cfg,
        accessControl: {
          invitePinEnabled: nextInvitePinEnabled === 1,
          invitePin: "",
          invitePinHash: "",
          invitePinHint: nextInvitePinHint,
          recoveryPassphrase: "",
          recoveryHint: nextRecoveryHint,
        },
        events: cfg.events.map((ev) => ({
          ...ev,
          pinEnabled: Boolean(nextEventPins[ev.id]?.hash),
          pin: "",
          pinHash: "",
          pinHint: nextEventPins[ev.id]?.hint ?? ev.pinHint,
          isLocked: undefined,
        })),
      };

      const audit = auditInviteContent(nextConfig, slug);
      if (!audit.ok) {
        return jsonResponse(
          { error: "Hint text blocked by safety filter.", reasons: audit.reasons },
          400
        );
      }

      let nextManageTokenHash = row.manage_token_hash;
      let rotatedManageToken: string | undefined;
      if (parsed.data.rotateManageToken) {
        rotatedManageToken = randomBase64Url(24);
        nextManageTokenHash = await sha256Hex(rotatedManageToken);
      }

      const nextPinVersion = Number(row.pin_version ?? 1) + 1;
      const now = new Date().toISOString();

      await env.INVITES_DB.prepare(
        `UPDATE invites
         SET manage_token_hash = ?1,
             config_json = ?2,
             invite_pin_enabled = ?3,
             invite_pin_hash = ?4,
             invite_pin_hint = ?5,
             event_pins_json = ?6,
             recovery_passphrase_hash = ?7,
             recovery_hint = ?8,
             pin_version = ?9,
             updated_at = ?10
         WHERE slug = ?11`
      )
        .bind(
          nextManageTokenHash,
          JSON.stringify(nextConfig),
          nextInvitePinEnabled,
          nextInvitePinHash,
          nextInvitePinHint,
          JSON.stringify(nextEventPins),
          nextRecoveryHash,
          nextRecoveryHint,
          nextPinVersion,
          now,
          slug
        )
        .run();

      logSecurityEvent("pins_reset_success", {
        slug,
        authVia: auth.via,
        pinVersion: nextPinVersion,
        updatedEventsCount,
      });

      return jsonResponse({
        ok: true,
        slug,
        pinVersion: nextPinVersion,
        invitePinEnabled: nextInvitePinEnabled === 1,
        updatedEventsCount,
        ...(rotatedManageToken ? { manageToken: rotatedManageToken } : {}),
        message: "New PINs saved! Previous PINs and active guest sessions have been revoked.",
      });
    }

    // 7e. PUT /api/invites/:slug (Host authenticated edit — zero IDOR + anti-phishing + PIN preservation)
    if (!subAction && method === "PUT") {
      const token = request.headers.get("X-Manage-Token") || "";
      if (!token) {
        return jsonResponse({ error: "Missing host management token." }, 401);
      }
      const row = await fetchInviteRow(env.INVITES_DB, slug);
      if (!row) {
        return jsonResponse({ error: "Invitation not found." }, 404);
      }
      const suppliedHash = await sha256Hex(token);
      if (!timingSafeEqualStr(suppliedHash, row.manage_token_hash)) {
        return jsonResponse({ error: "Unauthorized host token." }, 403);
      }
      if (row.status === "quarantined") {
        return jsonResponse({ error: "Quarantined invitations cannot be edited." }, 403);
      }

      const rawText = await request.text();
      if (rawText.length > MAX_CONFIG_BYTES) {
        return jsonResponse({ error: "Invitation payload too large." }, 413);
      }

      let parsedBody: unknown;
      try {
        parsedBody = JSON.parse(rawText);
      } catch {
        return jsonResponse({ error: "Malformed JSON body." }, 400);
      }

      const result = publishInviteSchema.safeParse(parsedBody);
      if (!result.success) {
        return jsonResponse({ error: "Invalid invitation configuration." }, 400);
      }

      const audit = auditInviteContent(result.data.config, slug);
      if (!audit.ok) {
        logSecurityEvent("invite_update_blocked", { category: audit.category, slug });
        return jsonResponse(
          {
            error: "Update blocked by InviteCraft Anti-Phishing & Safety Filter.",
            reasons: audit.reasons,
          },
          400
        );
      }

      const prepared = await preparePinStorage(result.data.config, {
        invitePinEnabled: Number(row.invite_pin_enabled ?? 0) === 1,
        invitePinHash: row.invite_pin_hash || "",
        eventPins: parseStoredEventPins(row.event_pins_json),
        recoveryPassphraseHash: row.recovery_passphrase_hash || "",
        pinVersion: Number(row.pin_version ?? 1),
      });
      if (!prepared.ok) {
        return jsonResponse({ error: prepared.error }, 400);
      }

      const now = new Date().toISOString();
      await env.INVITES_DB.prepare(
        `UPDATE invites
         SET title = ?1, occasion = ?2, theme_id = ?3, event_date = ?4, config_json = ?5,
             invite_pin_enabled = ?6, invite_pin_hash = ?7, invite_pin_hint = ?8, event_pins_json = ?9,
             recovery_passphrase_hash = ?10, recovery_hint = ?11, pin_version = ?12, updated_at = ?13
         WHERE slug = ?14`
      )
        .bind(
          prepared.sanitizedConfig.headline,
          prepared.sanitizedConfig.occasion,
          prepared.sanitizedConfig.themeId,
          prepared.sanitizedConfig.eventDateIso,
          JSON.stringify(prepared.sanitizedConfig),
          prepared.invitePinEnabled,
          prepared.invitePinHash,
          prepared.invitePinHint,
          prepared.eventPinsJson,
          prepared.recoveryPassphraseHash,
          prepared.recoveryHint,
          prepared.pinVersion,
          now,
          slug
        )
        .run();

      return jsonResponse({
        slug,
        shareUrl: `${getBaseShareOrigin(request, env)}/${slug}`,
        invitePinEnabled: Boolean(prepared.invitePinEnabled),
        updatedAt: now,
      });
    }

    // 7f. DELETE /api/invites/:slug (Host authenticated delete)
    if (!subAction && method === "DELETE") {
      const token = request.headers.get("X-Manage-Token") || "";
      if (!token) return jsonResponse({ error: "Missing host management token." }, 401);

      const row = await fetchInviteRow(env.INVITES_DB, slug);
      if (!row) return jsonResponse({ error: "Invitation not found." }, 404);

      const suppliedHash = await sha256Hex(token);
      if (!timingSafeEqualStr(suppliedHash, row.manage_token_hash)) {
        return jsonResponse({ error: "Unauthorized host token." }, 403);
      }

      await env.INVITES_DB.prepare("DELETE FROM invites WHERE slug = ?1").bind(slug).run();
      return jsonResponse({ deleted: true, slug });
    }

    // 7g. POST /api/invites/:slug/rsvp (Requires valid X-Unlock-Token when invite PIN is enabled)
    if (subAction === "rsvp" && method === "POST") {
      const allowed = await checkRateLimit(env.INVITES_DB, "rsvp", getClientIp(request), 30);
      if (!allowed) {
        return jsonResponse({ error: "Too many RSVP attempts. Please try again shortly." }, 429);
      }

      const row = await fetchInviteRow(env.INVITES_DB, slug);
      if (!row || row.status === "quarantined") {
        return jsonResponse({ error: "Invitation not found." }, 404);
      }

      const isInviteLocked = Number(row.invite_pin_enabled ?? 0) === 1 && Boolean(row.invite_pin_hash);
      if (isInviteLocked) {
        const unlockToken = (request.headers.get("X-Unlock-Token") || "").trim();
        const validSession = await verifyUnlockToken(
          unlockToken,
          slug,
          Number(row.pin_version ?? 1),
          row.manage_token_hash
        );
        if (!validSession) {
          return jsonResponse(
            { error: "Please unlock this invitation with your PIN before submitting an RSVP." },
            401
          );
        }
      }

      let body: unknown;
      try {
        body = await request.json();
      } catch {
        return jsonResponse({ error: "Malformed JSON body." }, 400);
      }

      const parsed = rsvpSubmissionSchema.safeParse(body);
      if (!parsed.success) {
        return jsonResponse({ error: "Please check your RSVP details." }, 400);
      }

      // Honeypot check: silent drop
      if (parsed.data.website && parsed.data.website.trim().length > 0) {
        return jsonResponse({ ok: true, message: "Thank you for your response!" }, 200);
      }

      const rsvpAudit = auditRsvpContent(parsed.data);
      if (!rsvpAudit.ok) {
        logSecurityEvent("rsvp_blocked", { slug, category: rsvpAudit.category });
        return jsonResponse(
          { error: rsvpAudit.reasons[0] || "RSVP message blocked by safety filter." },
          400
        );
      }

      const id = crypto.randomUUID();
      const now = new Date().toISOString();
      await env.INVITES_DB.prepare(
        `INSERT INTO rsvps (id, slug, guest_name, status, guest_count, attending_events_json, note, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)`
      )
        .bind(
          id,
          slug,
          parsed.data.guestName,
          parsed.data.status,
          parsed.data.guestCount,
          JSON.stringify(parsed.data.attendingEvents),
          parsed.data.note,
          now
        )
        .run();

      return jsonResponse(
        {
          ok: true,
          id,
          message:
            parsed.data.status === "accept"
              ? `Thank you, ${parsed.data.guestName}! We can't wait to celebrate with you.`
              : `Thank you for letting us know, ${parsed.data.guestName}. You'll be in our thoughts!`,
        },
        201
      );
    }

    // 7h. GET /api/invites/:slug/rsvps (Host authenticated RSVP ledger)
    if (subAction === "rsvps" && method === "GET") {
      const token = request.headers.get("X-Manage-Token") || "";
      if (!token) {
        return jsonResponse({ error: "Host management token required to view RSVPs." }, 401);
      }

      const row = await fetchInviteRow(env.INVITES_DB, slug);
      if (!row) {
        return jsonResponse({ error: "Invitation not found." }, 404);
      }

      const suppliedHash = await sha256Hex(token);
      if (!timingSafeEqualStr(suppliedHash, row.manage_token_hash)) {
        return jsonResponse({ error: "Invalid host management token." }, 403);
      }

      const rows = await env.INVITES_DB.prepare(
        `SELECT id, slug, guest_name, status, guest_count, attending_events_json, note, created_at
         FROM rsvps WHERE slug = ?1 ORDER BY created_at DESC LIMIT 500`
      )
        .bind(slug)
        .all<{
          id: string;
          slug: string;
          guest_name: string;
          status: "accept" | "decline";
          guest_count: number;
          attending_events_json: string;
          note: string;
          created_at: string;
        }>();

      const rsvps = (rows.results ?? []).map((r) => ({
        id: r.id,
        slug: r.slug,
        guestName: r.guest_name,
        status: r.status,
        guestCount: r.guest_count,
        attendingEvents: JSON.parse(r.attending_events_json || "[]") as string[],
        note: r.note,
        createdAt: r.created_at,
      }));

      return jsonResponse({ slug, count: rsvps.length, rsvps });
    }

    // 7i. POST /api/invites/:slug/report (Community abuse report + auto-quarantine at >= 3 distinct IPs)
    if (subAction === "report" && method === "POST") {
      const ip = getClientIp(request);
      const allowed = await checkRateLimit(env.INVITES_DB, "report", ip, 12);
      if (!allowed) {
        return jsonResponse({ error: "Report rate limit reached." }, 429);
      }

      const row = await fetchInviteRow(env.INVITES_DB, slug);
      if (!row) {
        return jsonResponse({ error: "Invitation not found." }, 404);
      }

      let body: unknown;
      try {
        body = await request.json();
      } catch {
        return jsonResponse({ error: "Malformed JSON body." }, 400);
      }

      const parsed = abuseReportSchema.safeParse(body);
      if (!parsed.success) {
        return jsonResponse({ error: "Please choose a valid report reason." }, 400);
      }

      const reporterIpHash = (await sha256Hex(`${slug}:${ip}`)).slice(0, 32);
      const now = new Date().toISOString();
      await env.INVITES_DB.prepare(
        `INSERT OR IGNORE INTO abuse_reports (id, slug, reason, details, reporter_ip_hash, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6)`
      )
        .bind(crypto.randomUUID(), slug, parsed.data.reason, parsed.data.details, reporterIpHash, now)
        .run();

      const countRow = await env.INVITES_DB.prepare(
        "SELECT COUNT(*) AS total FROM abuse_reports WHERE slug = ?1"
      )
        .bind(slug)
        .first<{ total: number }>();

      const totalReports = Number(countRow?.total ?? 0);
      let quarantined = row.status === "quarantined";
      if (!quarantined && totalReports >= AUTO_QUARANTINE_THRESHOLD) {
        await env.INVITES_DB.prepare("UPDATE invites SET status = 'quarantined' WHERE slug = ?1")
          .bind(slug)
          .run();
        quarantined = true;
        logSecurityEvent("invite_auto_quarantined", { slug, totalReports, reason: parsed.data.reason });
      } else {
        logSecurityEvent("invite_reported", { slug, totalReports, reason: parsed.data.reason });
      }

      return jsonResponse(
        {
          ok: true,
          quarantined,
          message: quarantined
            ? "Thank you — this invitation reached the safety threshold and has been automatically quarantined."
            : "Thank you — your safety report has been recorded.",
        },
        201
      );
    }
  }

  return jsonResponse({ error: "API route not found." }, 404);
}

function normalizePathname(pathname: string): { logicalPath: string; mountPrefix: string } {
  if (pathname === "/invite") {
    return { logicalPath: "/", mountPrefix: "/invite" };
  }
  if (pathname.startsWith("/invite/")) {
    return { logicalPath: pathname.slice("/invite".length), mountPrefix: "/invite" };
  }
  return { logicalPath: pathname, mountPrefix: "" };
}

async function serveAssetWithOptionalSsr(
  request: Request,
  env: Env,
  logicalPath: string,
  mountPrefix: string
): Promise<Response> {
  const url = new URL(request.url);

  // Serve static built assets, curated WebP showcase plates & Google Lyria MP3 tracks cleanly
  if (
    logicalPath.startsWith("/assets/") ||
    logicalPath.startsWith("/showcase/") ||
    logicalPath.startsWith("/music/") ||
    logicalPath === "/favicon.ico"
  ) {
    const assetUrl = new URL(logicalPath, url.origin);
    const resp = await env.ASSETS.fetch(assetUrl.toString());
    const headers = new Headers();
    resp.headers.forEach((v, k) => headers.set(k, v));
    for (const [k, v] of Object.entries(SECURITY_HEADERS)) headers.set(k, v);
    if (logicalPath.startsWith("/showcase/") || logicalPath.startsWith("/music/")) {
      headers.set("Cache-Control", "public, max-age=604800, immutable");
    }
    return new Response(await resp.arrayBuffer(), { status: resp.status, headers });
  }

  const indexUrl = new URL("/index.html", url.origin);
  const indexResp = await env.ASSETS.fetch(indexUrl.toString());
  let html = await indexResp.text();

  const baseHref = mountPrefix ? `${mountPrefix}/` : "/";
  html = html.replace("<head>", `<head>\n    <base href="${escapeHtml(baseHref)}" />`);

  const guestMatch =
    /^\/i\/([a-z0-9-]{3,48})\/?$/.exec(logicalPath) ||
    /^\/([a-z0-9-]{3,48})\/?$/.exec(logicalPath);
  const candidateSlug = guestMatch?.[1];
  const extraHeaders: Record<string, string> = {
    "Content-Security-Policy": CSP_POLICY,
  };

  if (candidateSlug && candidateSlug !== "studio" && candidateSlug !== "create") {
    // Prevent bad actors from exploiting navigatorslab.com SEO authority via user-generated slugs
    extraHeaders["X-Robots-Tag"] = "noindex, nofollow";

    const row = await fetchInviteRow(env.INVITES_DB, candidateSlug);

    if (row?.status === "quarantined") {
      return new Response(buildQuarantinedHtml(candidateSlug), {
        status: 451,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "no-store",
          "X-Robots-Tag": "noindex, nofollow",
          "Content-Security-Policy": CSP_POLICY,
          ...SECURITY_HEADERS,
        },
      });
    }

    if (row) {
      const parsed = inviteConfigSchema.safeParse(JSON.parse(row.config_json));
      if (parsed.success) {
        const cfg = parsed.data;
        const eventPins = parseStoredEventPins(row.event_pins_json);
        const isInviteLocked = Number(row.invite_pin_enabled ?? 0) === 1 && Boolean(row.invite_pin_hash);
        const dateParts = formatReadableDateParts(cfg.eventDateIso);
        const ogTitle = `${cfg.headline} — ${cfg.occasion} Invitation`;
        const ogDesc = isInviteLocked
          ? "Private PIN-protected invitation crafted with InviteCraft · Enter your PIN to view details."
          : `${cfg.invitationLine} · ${dateParts.fullLine} at ${cfg.venueName}`;
        const ogImg = `${url.origin}${mountPrefix}/api/og/${candidateSlug}.svg`;

        const bootstrapScript = isInviteLocked
          ? `<script>window.__INVITE_LOCKED__=${escapeJsonForHtmlScript(buildLockedSummary(row, cfg, eventPins))};</script>`
          : `<script>window.__INVITE_BOOTSTRAP__=${escapeJsonForHtmlScript({ slug: candidateSlug, config: redactConfigForGuest(cfg, eventPins) })};</script>`;

        const ogTags = [
          `<title>${escapeHtml(ogTitle)}</title>`,
          `<meta name="robots" content="noindex, nofollow" />`,
          `<meta property="og:type" content="website" />`,
          `<meta property="og:title" content="${escapeHtml(ogTitle)}" />`,
          `<meta property="og:description" content="${escapeHtml(ogDesc)}" />`,
          `<meta property="og:image" content="${escapeHtml(ogImg)}" />`,
          `<meta property="og:url" content="${escapeHtml(url.toString())}" />`,
          `<meta name="twitter:card" content="summary_large_image" />`,
          `<meta name="twitter:title" content="${escapeHtml(ogTitle)}" />`,
          `<meta name="twitter:description" content="${escapeHtml(ogDesc)}" />`,
          `<meta name="twitter:image" content="${escapeHtml(ogImg)}" />`,
          bootstrapScript,
        ].join("\n    ");

        html = html.replace(/<title>[\s\S]*?<\/title>/, ogTags);
      }
    }
  }

  return new Response(html, {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-cache",
      ...SECURITY_HEADERS,
      ...extraHeaders,
    },
  });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const { logicalPath, mountPrefix } = normalizePathname(url.pathname);

    if (logicalPath.startsWith("/api/")) {
      return handleApi(request, env, logicalPath, mountPrefix);
    }

    if (request.method !== "GET" && request.method !== "HEAD") {
      return jsonResponse({ error: "Method not allowed." }, 405);
    }

    return serveAssetWithOptionalSsr(request, env, logicalPath, mountPrefix);
  },
};
