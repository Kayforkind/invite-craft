import type {
  D1Database,
  ExecutionContext,
  Fetcher,
  R2Bucket,
  ScheduledController,
} from "@cloudflare/workers-types";
import {
  AGENT_API_VERSION,
  applyBriefPatchToConfig,
  buildAgentCatalogPayload,
} from "../shared/agentCatalog";
import {
  abuseReportSchema,
  blessingSubmissionSchema,
  creatorPreferencesSchema,
  DEFAULT_CREATOR_PREFERENCES,
  escapeHtml,
  escapeJsonForHtmlScript,
  hostVerifySchema,
  inviteConfigSchema,
  profileLoginSchema,
  profilePasswordChangeSchema,
  profilePreferencesPatchSchema,
  profileSaveItemSchema,
  profileSignupSchema,
  publishInviteSchema,
  resetPinsSchema,
  rsvpHostPatchSchema,
  rsvpSubmissionSchema,
  sanitizeSlug,
  unlockPinSchema,
  type BlessingRecord,
  type CreatorPreferences,
  type CreatorProfilePublic,
  type CreatorSavedItem,
  type EventItem,
  type GuestPhotoRecord,
  type HostPinOverview,
  type InviteConfig,
  type LockedInviteSummary,
  type PlannerViewPayload,
  type RsvpAnalytics,
  type RsvpRecord,
  type ThemeId,
} from "../shared/schema";
import {
  auditBlessingContent,
  auditGuestPhotoCaption,
  auditInviteContent,
  auditRsvpContent,
} from "../shared/contentGuard";
import {
  createUnlockToken,
  hashSecretPbkdf2,
  isValidPin,
  timingSafeEqualStr,
  verifySecretPbkdf2,
  verifyUnlockToken,
} from "../shared/pinCrypto";
import { THEMES } from "../shared/themes";
import { formatReadableDateParts, parseLocalIsoDate } from "../shared/calendar";
import { buildLlmsTxt, buildOpenApiSpec } from "./openapi";
import { handleMcpRequest, type McpRuntimeDeps } from "./mcpServer";

export interface Env {
  ASSETS: Fetcher;
  INVITES_DB: D1Database;
  MEDIA_R2?: R2Bucket;
  PUBLIC_BASE_URL?: string;
  TURNSTILE_SECRET_KEY?: string;
  TURNSTILE_SITE_KEY?: string;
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
  expires_at?: string;
  planner_token_hash?: string;
  og_card_url?: string;
  og_card_locked?: number;
  created_at: string;
  updated_at: string;
}

const MAX_UPLOAD_BYTES = 350_000; // 350 KB WebP cap
const MAX_OG_AND_GUEST_PHOTO_BYTES = 260_000; // 260 KB WebP cap for OG cards & guest photo drops
const MAX_AUDIO_UPLOAD_BYTES = 2_000_000; // 2.0 MB MP3/M4A cap
const MAX_CONFIG_BYTES = 480_000;
const RATE_WINDOW_SEC = 3600;
const PIN_RATE_WINDOW_SEC = 900; // 15-minute window for PIN & recovery attempts
const AUTO_QUARANTINE_THRESHOLD = 3;

const THEME_OG_FALLBACK_PLATE: Record<ThemeId, string> = {
  "cathedral-gold": "/showcase/christian-cathedral-wedding.webp",
  "sapphire-silver": "/showcase/jewish-chuppah-wedding.webp",
  "emerald-arch": "/showcase/emerald-nikah-arch.webp",
  "crimson-folio": "/showcase/royal-palace-wedding.webp",
  "saffron-royal": "/showcase/south-indian-temple-mandap.webp",
  "kyoto-cedar": "/showcase/buddhist-lotus-temple.webp",
  "ivory-wax": "/showcase/lake-como-villa.webp",
  "botanical-garden": "/showcase/botanical-tea-shower.webp",
  "hacienda-terracotta": "/showcase/quinceanera-hacienda-gala.webp",
  "midnight-deco": "/showcase/midnight-nyc-gala.webp",
  "anime-sakura-cel": "/showcase/anime-sakura-meadow.webp",
  "shonen-cyber-neon": "/showcase/cyber-tokyo-rooftop.webp",
  "shoujo-starlight": "/showcase/shoujo-starlight-rooftop.webp",
  "manga-ink-vermilion": "/showcase/manga-ink-atelier.webp",
  "swiss-editorial": "/showcase/swiss-design-atelier.webp",
  "founder-obsidian": "/showcase/keynote-obsidian-stage.webp",
  "boardroom-frost": "/showcase/boardroom-skyline-glass.webp",
  "hackathon-matrix": "/showcase/hackathon-warroom-loft.webp",
  "academic-oxford": "/showcase/oxford-library-folio.webp",
  "lofi-matcha-cafe": "/showcase/matcha-book-club-cafe.webp",
  "amalfi-citrus": "/showcase/amalfi-lemon-pergola.webp",
  "synthwave-arcade": "/showcase/retro-arcade-lan.webp",
  "varsity-stadium": "/showcase/stadium-watch-party.webp",
  "velvet-speakeasy": "/showcase/founder-fireside-library.webp",
  "autumn-harvest": "/showcase/friendsgiving-harvest-table.webp",
  "pastel-cloud-nursery": "/showcase/pastel-nursery-cradle.webp",
  "nordic-birch": "/showcase/new-home-front-door.webp",
  "watercolor-storybook": "/showcase/watercolor-engagement-cliff.webp",
  "desert-terracotta": "/showcase/loft-housewarming-terrace.webp",
  "tropical-sunset-cove": "/showcase/sunrise-run-club-pier.webp",
};

interface CreatorProfileRow {
  email: string;
  name: string;
  location: string;
  avatar_color: string;
  password_hash: string;
  session_secret: string;
  preferences_json: string;
  created_at: string;
  updated_at: string;
}

interface CreatorSavedItemRow {
  id: string;
  owner_email: string;
  item_type: string;
  title: string;
  occasion: string;
  theme_id: string;
  slug: string;
  share_url: string;
  manage_token: string;
  config_json: string;
  created_at: string;
  updated_at: string;
}

const PROFILE_SESSION_TTL_SEC = 30 * 86400; // 30 days
const MAX_SAVED_ITEMS_PER_PROFILE = 100;
const DUMMY_PBKDF2_HASH =
  "pbkdf2_v1$50000$00112233445566778899aabbccddeeff$00112233445566778899aabbccddeeff00112233445566778899aabbccddeeff";

function encodeBase64UrlUtf8(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function decodeBase64UrlUtf8(encoded: string): string | null {
  try {
    const padded = encoded.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (encoded.length % 4)) % 4);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  } catch {
    return null;
  }
}

async function signProfileSessionHmac(email: string, expSec: number, sessionSecret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(`ic_profile_v1:${sessionSecret}`),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(`prof1:${email}:${expSec}`)
  );
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function createProfileSessionToken(
  email: string,
  sessionSecret: string,
  ttlSec = PROFILE_SESSION_TTL_SEC
): Promise<string> {
  const expSec = Math.floor(Date.now() / 1000) + ttlSec;
  const sig = await signProfileSessionHmac(email, expSec, sessionSecret);
  return `prof1.${encodeBase64UrlUtf8(email)}.${expSec}.${sig}`;
}

async function authenticateProfileRequest(
  request: Request,
  db: D1Database
): Promise<CreatorProfileRow | null> {
  const raw = (request.headers.get("X-Profile-Session") || "").trim();
  if (!raw) return null;
  const parts = raw.split(".");
  if (parts.length !== 4 || parts[0] !== "prof1") return null;
  const [, emailB64, expStr, suppliedSig] = parts;
  if (!emailB64 || !expStr || !suppliedSig || !/^\d+$/.test(expStr)) return null;
  const expSec = Number.parseInt(expStr, 10);
  if (!Number.isFinite(expSec) || expSec <= Math.floor(Date.now() / 1000)) return null;
  const email = decodeBase64UrlUtf8(emailB64);
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return null;

  const row = await db
    .prepare(
      `SELECT email, name, location, avatar_color, password_hash, session_secret, preferences_json, created_at, updated_at
       FROM creator_profiles WHERE email = ?1`
    )
    .bind(email.toLowerCase())
    .first<CreatorProfileRow>();
  if (!row || !row.session_secret) return null;

  const expectedSig = await signProfileSessionHmac(row.email, expSec, row.session_secret);
  if (!timingSafeEqualStr(suppliedSig, expectedSig)) return null;
  return row;
}

function parseCreatorPreferences(rawJson: string): CreatorPreferences {
  try {
    const parsed = creatorPreferencesSchema.safeParse(JSON.parse(rawJson || "{}"));
    return parsed.success ? parsed.data : { ...DEFAULT_CREATOR_PREFERENCES };
  } catch {
    return { ...DEFAULT_CREATOR_PREFERENCES };
  }
}

function toPublicCreatorProfile(row: CreatorProfileRow): CreatorProfilePublic {
  return {
    email: row.email,
    name: row.name,
    location: row.location || "",
    avatarColor: row.avatar_color || "#2563EB",
    preferences: parseCreatorPreferences(row.preferences_json),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function stripPlaintextPinsForVault(cfg: InviteConfig, itemType: "draft" | "published"): InviteConfig {
  if (itemType === "draft") return cfg;
  return {
    ...cfg,
    accessControl: {
      ...cfg.accessControl,
      invitePin: "",
      recoveryPassphrase: "",
    },
    events: cfg.events.map((ev) => ({ ...ev, pin: "" })),
  };
}

async function listProfileSavedItems(db: D1Database, ownerEmail: string): Promise<CreatorSavedItem[]> {
  const res = await db
    .prepare(
      `SELECT id, owner_email, item_type, title, occasion, theme_id, slug, share_url, manage_token, config_json, created_at, updated_at
       FROM creator_saved_items
       WHERE owner_email = ?1
       ORDER BY updated_at DESC
       LIMIT ?2`
    )
    .bind(ownerEmail, MAX_SAVED_ITEMS_PER_PROFILE)
    .all<CreatorSavedItemRow>();

  const out: CreatorSavedItem[] = [];
  for (const row of res.results ?? []) {
    try {
      const parsedCfg = inviteConfigSchema.safeParse(JSON.parse(row.config_json));
      if (!parsedCfg.success) continue;
      out.push({
        id: row.id,
        itemType: row.item_type === "published" ? "published" : "draft",
        title: row.title,
        occasion: row.occasion,
        themeId: parsedCfg.data.themeId,
        slug: row.slug || "",
        shareUrl: row.share_url || "",
        manageToken: row.manage_token || "",
        config: parsedCfg.data,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      });
    } catch {
      // skip corrupt row
    }
  }
  return out;
}

async function upsertPublishedInviteInProfileVault(
  db: D1Database,
  ownerEmail: string,
  slug: string,
  shareUrl: string,
  manageToken: string,
  sanitizedConfig: InviteConfig
): Promise<void> {
  const now = new Date().toISOString();
  const safeCfg = stripPlaintextPinsForVault(sanitizedConfig, "published");
  const existing = await db
    .prepare("SELECT id FROM creator_saved_items WHERE owner_email = ?1 AND slug = ?2")
    .bind(ownerEmail, slug)
    .first<{ id: string }>();

  if (existing?.id) {
    await db
      .prepare(
        `UPDATE creator_saved_items
         SET item_type = 'published', title = ?1, occasion = ?2, theme_id = ?3,
             share_url = ?4, manage_token = CASE WHEN ?5 != '' THEN ?5 ELSE manage_token END,
             config_json = ?6, updated_at = ?7
         WHERE id = ?8 AND owner_email = ?9`
      )
      .bind(
        safeCfg.headline,
        safeCfg.occasion,
        safeCfg.themeId,
        shareUrl,
        manageToken,
        JSON.stringify(safeCfg),
        now,
        existing.id,
        ownerEmail
      )
      .run();
    return;
  }

  await db
    .prepare(
      `INSERT INTO creator_saved_items (id, owner_email, item_type, title, occasion, theme_id, slug, share_url, manage_token, config_json, created_at, updated_at)
       VALUES (?1, ?2, 'published', ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?10)`
    )
    .bind(
      crypto.randomUUID(),
      ownerEmail,
      safeCfg.headline,
      safeCfg.occasion,
      safeCfg.themeId,
      slug,
      shareUrl,
      manageToken,
      JSON.stringify(safeCfg),
      now
    )
    .run();
}

const CSP_POLICY = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://challenges.cloudflare.com",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com data:",
  "img-src 'self' data: blob:",
  "media-src 'self' https://navigatorslab.com",
  "frame-src https://maps.google.com https://www.google.com https://challenges.cloudflare.com",
  "connect-src 'self' https://insights.navigatorslab.com",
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

async function createCheckInCode(
  slug: string,
  rsvpId: string,
  manageTokenHash: string
): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(`ic_checkin_v1:${manageTokenHash}`),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(`${slug}:${rsvpId}`)
  );
  const hex = Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, 16);
  return `${rsvpId}.${hex}`;
}

async function verifyCheckInCode(
  slug: string,
  code: string,
  manageTokenHash: string
): Promise<{ ok: boolean; rsvpId: string }> {
  const trimmed = code.trim();
  const dot = trimmed.lastIndexOf(".");
  if (dot <= 4) return { ok: false, rsvpId: "" };
  const rsvpId = trimmed.slice(0, dot);
  const expected = await createCheckInCode(slug, rsvpId, manageTokenHash);
  return { ok: timingSafeEqualStr(trimmed, expected), rsvpId };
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

function detectAudioFormat(bytes: Uint8Array): { ext: "mp3" | "m4a"; mime: string } | null {
  if (bytes.length < 12) return null;
  // MP3 with ID3 tag ("ID3") or raw MPEG frame sync (0xFF 0xE0..0xFF)
  if (
    (bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) ||
    (bytes[0] === 0xff && ((bytes[1] ?? 0) & 0xe0) === 0xe0)
  ) {
    return { ext: "mp3", mime: "audio/mpeg" };
  }
  // M4A / MP4 ISO Base Media container ("ftyp" at byte offset 4)
  if (bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70) {
    return { ext: "m4a", mime: "audio/mp4" };
  }
  return null;
}

function computeExpiresAt(eventDateIso: string, autoArchiveDays: 0 | 30 | 90): string {
  if (!autoArchiveDays) return "";
  const dt = parseLocalIsoDate(eventDateIso);
  if (Number.isNaN(dt.getTime())) return "";
  dt.setDate(dt.getDate() + autoArchiveDays);
  return dt.toISOString();
}

function isRowArchived(row: InviteRow): boolean {
  if (!row.expires_at) return false;
  const ts = Date.parse(row.expires_at);
  return Number.isFinite(ts) && Date.now() > ts;
}

async function verifyTurnstileIfConfigured(
  env: Env,
  token: string | undefined,
  ip: string
): Promise<boolean> {
  if (!env.TURNSTILE_SECRET_KEY) return true;
  if (!token || !token.trim()) return false;
  try {
    const form = new URLSearchParams();
    form.set("secret", env.TURNSTILE_SECRET_KEY);
    form.set("response", token.trim());
    form.set("remoteip", ip);
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: form.toString(),
    });
    const data = (await res.json()) as { success?: boolean };
    return Boolean(data.success);
  } catch {
    return false;
  }
}

function resolveRasterOgImageUrl(
  cfg: InviteConfig,
  isInviteLocked: boolean,
  origin: string,
  mountPrefix: string,
  row?: InviteRow
): { url: string; width: number; height: number } {
  // Use personalized 1200x630 R2 WebP OG card only if its lock state matches the live PIN state!
  if (row?.og_card_url && (!isInviteLocked || Number(row.og_card_locked ?? 0) === 1)) {
    const ogPath = row.og_card_url.startsWith("/invite/")
      ? `${origin}${row.og_card_url}`
      : `${origin}${mountPrefix}${row.og_card_url}`;
    return { url: ogPath, width: 1200, height: 630 };
  }

  const fallbackPlate = THEME_OG_FALLBACK_PLATE[cfg.themeId] ?? "/showcase/christian-cathedral-wedding.webp";
  // Never leak personal uploaded R2 photos on PIN-locked invitations — use the public theme plate
  const candidate = !isInviteLocked && cfg.heroPhotoUrl ? cfg.heroPhotoUrl : fallbackPlate;
  if (candidate.startsWith("/invite/")) {
    return { url: `${origin}${candidate}`, width: 840, height: 630 };
  }
  if (candidate.startsWith("/showcase/") || candidate.startsWith("/api/media/")) {
    return { url: `${origin}${mountPrefix}${candidate}`, width: 840, height: 630 };
  }
  return { url: `${origin}${mountPrefix}${fallbackPlate}`, width: 840, height: 630 };
}

function buildArchivedHtml(slug: string, title: string): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="robots" content="noindex, nofollow" />
<title>${escapeHtml(title || "Invitation")} · Archived for Privacy</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;background:#f8fafc;color:#0f172a;font-family:system-ui,-apple-system,sans-serif}.box{max-width:460px;background:#fff;border:1px solid rgba(15,23,42,.12);border-radius:18px;padding:30px 26px;text-align:center;box-shadow:0 16px 40px rgba(15,23,42,.08)}h1{margin:0 0 10px;font-family:Georgia,serif;font-size:1.5rem}p{margin:0 0 18px;color:#475569;font-size:.92rem;line-height:1.55}a{display:inline-block;padding:10px 18px;border-radius:10px;background:#0f172a;color:#fff;text-decoration:none;font-weight:600;font-size:.85rem}</style>
</head>
<body>
<div class="box">
  <h1>${escapeHtml(title || "Celebration")} — Archived</h1>
  <p>This celebration has concluded and <code>/invite/${escapeHtml(slug)}</code> has been automatically archived to protect the hosts' venue &amp; guest privacy.</p>
  <a href="/invite/gallery">Explore 64 Interactive Templates →</a>
</div>
</body>
</html>`;
}

function computeRsvpAnalytics(rsvps: RsvpRecord[]): RsvpAnalytics {
  const eventHeadcounts: Record<string, number> = {};
  const dietaryCounts: Record<string, number> = {};
  const tableCounts: Record<string, number> = {};
  let acceptedResponses = 0;
  let declinedResponses = 0;
  let totalAttendingGuests = 0;
  let shuttleGuests = 0;
  let checkedInGuests = 0;
  let checkedInParties = 0;

  for (const r of rsvps) {
    if (r.status === "accept") {
      acceptedResponses += 1;
      totalAttendingGuests += r.guestCount;
      if (r.shuttleNeeded) {
        shuttleGuests += r.guestCount;
      }
      if (r.checkedIn) {
        checkedInParties += 1;
        checkedInGuests += r.guestCount;
      }
      if (r.tableLabel) {
        tableCounts[r.tableLabel] = (tableCounts[r.tableLabel] ?? 0) + r.guestCount;
      }
      for (const evTitle of r.attendingEvents) {
        eventHeadcounts[evTitle] = (eventHeadcounts[evTitle] ?? 0) + r.guestCount;
      }
      if (r.dietary) {
        dietaryCounts[r.dietary] = (dietaryCounts[r.dietary] ?? 0) + r.guestCount;
      }
    } else {
      declinedResponses += 1;
    }
  }

  return {
    totalResponses: rsvps.length,
    acceptedResponses,
    declinedResponses,
    totalAttendingGuests,
    shuttleGuests,
    checkedInGuests,
    checkedInParties,
    tableCounts,
    eventHeadcounts,
    dietaryCounts,
  };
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
              recovery_passphrase_hash, recovery_hint, pin_version, expires_at, created_at, updated_at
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
        agentMcp: "active",
      });
    } catch {
      return jsonResponse({ ok: false, service: "invite-craft", db: "error" }, 503);
    }
  }

  // 1a. Public AI-Agent Discovery: Cultural Catalog JSON & OpenAPI 3.1 Spec
  if (apiPath === "/api/catalog" && method === "GET") {
    const reqUrl = new URL(request.url);
    const category = reqUrl.searchParams.get("category") ?? undefined;
    const query = reqUrl.searchParams.get("q") ?? undefined;
    const rawLimit = reqUrl.searchParams.get("limit");
    const limit = rawLimit && /^\d{1,3}$/.test(rawLimit) ? Math.min(100, Number.parseInt(rawLimit, 10)) : 64;
    const baseUrl = getBaseShareOrigin(request, env);
    return jsonResponse(buildAgentCatalogPayload(baseUrl, { category, query, limit }), 200, {
      "Cache-Control": "public, max-age=300",
      "Access-Control-Allow-Origin": "*",
    });
  }

  if (apiPath === "/api/openapi.json" && method === "GET") {
    const baseUrl = getBaseShareOrigin(request, env);
    return jsonResponse(buildOpenApiSpec(baseUrl), 200, {
      "Cache-Control": "public, max-age=300",
      "Access-Control-Allow-Origin": "*",
    });
  }

  // 1b. First-party InviteCraft usage telemetry beacon (complements insights.navigatorslab.com/api/telemetry)
  if (apiPath === "/api/telemetry" && method === "POST") {
    const allowed = await checkRateLimit(env.INVITES_DB, "telemetry", getClientIp(request), 120);
    if (!allowed) {
      return jsonResponse({ ok: true, skipped: "rate_limited" }, 200);
    }
    let body: {
      vid?: string;
      device?: string;
      userEmail?: string;
      events?: Array<{ type?: string; slug?: string; target?: string; section?: string; dwellSec?: number }>;
    };
    try {
      body = (await request.json()) as typeof body;
    } catch {
      return jsonResponse({ error: "Malformed JSON" }, 400);
    }
    const events = Array.isArray(body.events) ? body.events.slice(0, 15) : [];
    const vid = String(body.vid || "").slice(0, 48);
    const device = body.device === "mobile" ? "mobile" : body.device === "tablet" ? "tablet" : "desktop";
    const userEmail = String(body.userEmail || "").slice(0, 140).toLowerCase();
    const country = request.headers.get("CF-IPCountry") || "";
    const now = new Date().toISOString();

    for (const ev of events) {
      const evType = String(ev.type || "").slice(0, 32);
      if (!evType) continue;
      const evSlug = String(ev.slug || "").slice(0, 48);
      const metaJson = JSON.stringify({
        target: String(ev.target || "").slice(0, 120),
        section: String(ev.section || "").slice(0, 60),
        dwellSec: typeof ev.dwellSec === "number" ? ev.dwellSec : undefined,
      });
      await env.INVITES_DB.prepare(
        `INSERT INTO invite_telemetry (id, event_type, slug, visitor_id, user_email, device, country, meta_json, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)`
      )
        .bind(crypto.randomUUID(), evType, evSlug, vid, userEmail, device, country, metaJson, now)
        .run()
        .catch(() => undefined);
    }
    return jsonResponse({ ok: true, recorded: events.length }, 202);
  }

  // 1c. Mirror creator/viewer registrations into InviteCraft's local D1 ledger
  if (apiPath === "/api/register" && method === "POST") {
    const allowed = await checkRateLimit(env.INVITES_DB, "register", getClientIp(request), 20);
    if (!allowed) {
      return jsonResponse({ error: "Too many registration attempts. Please try again later." }, 429);
    }
    let body: { email?: string; name?: string; location?: string; role?: string; source?: string; vid?: string };
    try {
      body = (await request.json()) as typeof body;
    } catch {
      return jsonResponse({ error: "Malformed JSON" }, 400);
    }
    const email = String(body.email || "").trim().toLowerCase().slice(0, 140);
    const name = String(body.name || "").trim().slice(0, 80);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || name.length < 2) {
      return jsonResponse({ error: "Please enter a valid name and email address." }, 400);
    }
    const location = String(body.location || "").trim().slice(0, 80);
    const role = body.role === "viewer" ? "viewer" : "creator";
    const source = String(body.source || "invite-craft").trim().slice(0, 48);
    const vid = String(body.vid || "").trim().slice(0, 48);
    const country = request.headers.get("CF-IPCountry") || "";
    const now = new Date().toISOString();

    await env.INVITES_DB.prepare(
      `INSERT INTO invite_registrations (email, name, location, role, source, visitor_id, country, created_at, updated_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?8)
       ON CONFLICT(email) DO UPDATE SET name = ?2, location = ?3, role = ?4, updated_at = ?8`
    )
      .bind(email, name, location, role, source, vid, country, now)
      .run()
      .catch(() => undefined);

    return jsonResponse({ ok: true, email, name, role }, 201);
  }

  // =========================================================================
  // 1d. Creator Profiles, Saved Preferences & Cloud Saved Items Vault (v2.4.0)
  // =========================================================================
  if (apiPath === "/api/profile/signup" && method === "POST") {
    const allowed = await checkRateLimit(env.INVITES_DB, "profile_signup", getClientIp(request), 15);
    if (!allowed) {
      return jsonResponse({ error: "Too many account signup attempts. Please try again later." }, 429);
    }
    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return jsonResponse({ error: "Malformed JSON body." }, 400);
    }
    const parsed = profileSignupSchema.safeParse(rawBody);
    if (!parsed.success) {
      const firstErr = parsed.error.issues[0]?.message || "Please check your profile details.";
      return jsonResponse({ error: firstErr }, 400);
    }

    const email = parsed.data.email.toLowerCase();
    const existing = await env.INVITES_DB.prepare("SELECT email FROM creator_profiles WHERE email = ?1")
      .bind(email)
      .first<{ email: string }>();
    if (existing?.email) {
      return jsonResponse(
        { error: "An account with this email already exists — please sign in instead." },
        409
      );
    }

    const passwordHash = await hashSecretPbkdf2(parsed.data.password, false);
    const sessionSecret = randomBase64Url(32);
    const prefs = creatorPreferencesSchema.parse({
      ...DEFAULT_CREATOR_PREFERENCES,
      ...(parsed.data.preferences ?? {}),
    });
    const now = new Date().toISOString();

    await env.INVITES_DB.prepare(
      `INSERT INTO creator_profiles (email, name, location, avatar_color, password_hash, session_secret, preferences_json, created_at, updated_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?8)`
    )
      .bind(
        email,
        parsed.data.name,
        parsed.data.location,
        parsed.data.avatarColor,
        passwordHash,
        sessionSecret,
        JSON.stringify(prefs),
        now
      )
      .run();

    // Also mirror creator signup into invite_registrations ledger
    const country = request.headers.get("CF-IPCountry") || "";
    await env.INVITES_DB.prepare(
      `INSERT INTO invite_registrations (email, name, location, role, source, visitor_id, country, created_at, updated_at)
       VALUES (?1, ?2, ?3, 'creator', ?4, ?5, ?6, ?7, ?7)
       ON CONFLICT(email) DO UPDATE SET name = ?2, location = ?3, role = 'creator', updated_at = ?7`
    )
      .bind(
        email,
        parsed.data.name,
        parsed.data.location,
        String(parsed.data.source || "invite-craft-profile").slice(0, 48),
        String(parsed.data.vid || "").slice(0, 48),
        country,
        now
      )
      .run()
      .catch(() => undefined);

    const sessionToken = await createProfileSessionToken(email, sessionSecret);
    const profile: CreatorProfilePublic = {
      email,
      name: parsed.data.name,
      location: parsed.data.location,
      avatarColor: parsed.data.avatarColor,
      preferences: prefs,
      createdAt: now,
      updatedAt: now,
    };
    return jsonResponse({ ok: true, sessionToken, profile, items: [] }, 201);
  }

  if (apiPath === "/api/profile/login" && method === "POST") {
    const allowed = await checkRateLimit(
      env.INVITES_DB,
      "profile_login",
      getClientIp(request),
      20,
      PIN_RATE_WINDOW_SEC
    );
    if (!allowed) {
      return jsonResponse({ error: "Too many sign-in attempts. Please wait 15 minutes." }, 429);
    }
    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return jsonResponse({ error: "Malformed JSON body." }, 400);
    }
    const parsed = profileLoginSchema.safeParse(rawBody);
    if (!parsed.success) {
      return jsonResponse({ error: "Please enter a valid email and password." }, 400);
    }

    const email = parsed.data.email.toLowerCase();
    const row = await env.INVITES_DB.prepare(
      `SELECT email, name, location, avatar_color, password_hash, session_secret, preferences_json, created_at, updated_at
       FROM creator_profiles WHERE email = ?1`
    )
      .bind(email)
      .first<CreatorProfileRow>();

    if (!row) {
      // Constant-time anti-enumeration dummy PBKDF2 work
      await verifySecretPbkdf2(parsed.data.password, DUMMY_PBKDF2_HASH, false);
      return jsonResponse({ error: "Invalid email or password." }, 401);
    }

    const valid = await verifySecretPbkdf2(parsed.data.password, row.password_hash, false);
    if (!valid) {
      logSecurityEvent("profile_login_rejected", { emailHash: (await sha256Hex(email)).slice(0, 12) });
      return jsonResponse({ error: "Invalid email or password." }, 401);
    }

    const sessionToken = await createProfileSessionToken(row.email, row.session_secret);
    const items = await listProfileSavedItems(env.INVITES_DB, row.email);
    return jsonResponse({
      ok: true,
      sessionToken,
      profile: toPublicCreatorProfile(row),
      items,
    });
  }

  if (apiPath === "/api/profile/me" && method === "GET") {
    const profileRow = await authenticateProfileRequest(request, env.INVITES_DB);
    if (!profileRow) {
      return jsonResponse({ error: "Please sign in to access your profile." }, 401);
    }
    const items = await listProfileSavedItems(env.INVITES_DB, profileRow.email);
    return jsonResponse({
      ok: true,
      profile: toPublicCreatorProfile(profileRow),
      items,
    });
  }

  if (apiPath === "/api/profile/preferences" && method === "PUT") {
    const profileRow = await authenticateProfileRequest(request, env.INVITES_DB);
    if (!profileRow) {
      return jsonResponse({ error: "Please sign in to update profile preferences." }, 401);
    }
    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return jsonResponse({ error: "Malformed JSON body." }, 400);
    }
    const parsed = profilePreferencesPatchSchema.safeParse(rawBody);
    if (!parsed.success) {
      return jsonResponse({ error: "Invalid profile preferences payload." }, 400);
    }

    const currentPrefs = parseCreatorPreferences(profileRow.preferences_json);
    const mergedPrefs = creatorPreferencesSchema.parse({
      ...currentPrefs,
      ...(parsed.data.preferences ?? {}),
    });
    const nextName = parsed.data.name ?? profileRow.name;
    const nextLocation = parsed.data.location ?? profileRow.location;
    const nextColor = parsed.data.avatarColor ?? profileRow.avatar_color;
    const now = new Date().toISOString();

    await env.INVITES_DB.prepare(
      `UPDATE creator_profiles
       SET name = ?1, location = ?2, avatar_color = ?3, preferences_json = ?4, updated_at = ?5
       WHERE email = ?6`
    )
      .bind(nextName, nextLocation, nextColor, JSON.stringify(mergedPrefs), now, profileRow.email)
      .run();

    return jsonResponse({
      ok: true,
      profile: {
        email: profileRow.email,
        name: nextName,
        location: nextLocation,
        avatarColor: nextColor,
        preferences: mergedPrefs,
        createdAt: profileRow.created_at,
        updatedAt: now,
      } satisfies CreatorProfilePublic,
    });
  }

  if (apiPath === "/api/profile/password" && method === "POST") {
    const profileRow = await authenticateProfileRequest(request, env.INVITES_DB);
    if (!profileRow) {
      return jsonResponse({ error: "Please sign in first." }, 401);
    }
    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return jsonResponse({ error: "Malformed JSON body." }, 400);
    }
    const parsed = profilePasswordChangeSchema.safeParse(rawBody);
    if (!parsed.success) {
      return jsonResponse({ error: parsed.error.issues[0]?.message || "Invalid password input." }, 400);
    }

    const okCurrent = await verifySecretPbkdf2(
      parsed.data.currentPassword,
      profileRow.password_hash,
      false
    );
    if (!okCurrent) {
      return jsonResponse({ error: "Current password is incorrect." }, 403);
    }

    const nextHash = await hashSecretPbkdf2(parsed.data.newPassword, false);
    const nextSessionSecret = randomBase64Url(32);
    const now = new Date().toISOString();

    await env.INVITES_DB.prepare(
      `UPDATE creator_profiles SET password_hash = ?1, session_secret = ?2, updated_at = ?3 WHERE email = ?4`
    )
      .bind(nextHash, nextSessionSecret, now, profileRow.email)
      .run();

    const sessionToken = await createProfileSessionToken(profileRow.email, nextSessionSecret);
    return jsonResponse({
      ok: true,
      sessionToken,
      message: "Password updated and prior sessions revoked.",
    });
  }

  if (apiPath === "/api/profile/items" && method === "POST") {
    const profileRow = await authenticateProfileRequest(request, env.INVITES_DB);
    if (!profileRow) {
      return jsonResponse({ error: "Please sign in to save items to your profile." }, 401);
    }
    const rawText = await request.text();
    if (rawText.length > MAX_CONFIG_BYTES) {
      return jsonResponse({ error: "Saved invitation payload is too large." }, 413);
    }
    let rawBody: unknown;
    try {
      rawBody = JSON.parse(rawText);
    } catch {
      return jsonResponse({ error: "Malformed JSON body." }, 400);
    }
    const parsed = profileSaveItemSchema.safeParse(rawBody);
    if (!parsed.success) {
      return jsonResponse({ error: "Invalid saved item payload." }, 400);
    }

    const { itemType, config, slug, shareUrl, manageToken } = parsed.data;
    const audit = auditInviteContent(config, slug || undefined);
    if (!audit.ok) {
      return jsonResponse(
        { error: "Blocked by InviteCraft Safety Filter.", reasons: audit.reasons },
        400
      );
    }

    const now = new Date().toISOString();
    const itemTitle = (parsed.data.title || config.headline || "Untitled Invitation").slice(0, 90);

    // Zero-IDOR Ownership Verification when attaching a published invite
    if (itemType === "published") {
      if (!slug || !manageToken) {
        return jsonResponse({ error: "Published vault items require slug and host manageToken." }, 400);
      }
      const inviteRow = await fetchInviteRow(env.INVITES_DB, slug);
      if (!inviteRow) {
        return jsonResponse({ error: "Published invitation not found." }, 404);
      }
      const suppliedHash = await sha256Hex(manageToken);
      if (!timingSafeEqualStr(suppliedHash, inviteRow.manage_token_hash)) {
        logSecurityEvent("profile_vault_idor_blocked", { slug });
        return jsonResponse({ error: "Invalid host management token for this invitation." }, 403);
      }
      const safeCfg = stripPlaintextPinsForVault(config, "published");
      const effectiveUrl = shareUrl || `${getBaseShareOrigin(request, env)}/${slug}`;
      await upsertPublishedInviteInProfileVault(
        env.INVITES_DB,
        profileRow.email,
        slug,
        effectiveUrl,
        manageToken,
        safeCfg
      );
      const saved = await env.INVITES_DB.prepare(
        "SELECT id, created_at, updated_at FROM creator_saved_items WHERE owner_email = ?1 AND slug = ?2"
      )
        .bind(profileRow.email, slug)
        .first<{ id: string; created_at: string; updated_at: string }>();

      const item: CreatorSavedItem = {
        id: saved?.id ?? crypto.randomUUID(),
        itemType: "published",
        title: itemTitle,
        occasion: safeCfg.occasion,
        themeId: safeCfg.themeId,
        slug,
        shareUrl: effectiveUrl,
        manageToken,
        config: safeCfg,
        createdAt: saved?.created_at ?? now,
        updatedAt: saved?.updated_at ?? now,
      };
      return jsonResponse({ ok: true, item }, 200);
    }

    // Save or update a cloud Draft (strictly scoped to owner_email)
    if (parsed.data.id) {
      const existingDraft = await env.INVITES_DB.prepare(
        "SELECT id, created_at FROM creator_saved_items WHERE id = ?1 AND owner_email = ?2 AND item_type = 'draft'"
      )
        .bind(parsed.data.id, profileRow.email)
        .first<{ id: string; created_at: string }>();
      if (!existingDraft) {
        return jsonResponse({ error: "Saved draft not found in your profile." }, 404);
      }
      await env.INVITES_DB.prepare(
        `UPDATE creator_saved_items
         SET title = ?1, occasion = ?2, theme_id = ?3, config_json = ?4, updated_at = ?5
         WHERE id = ?6 AND owner_email = ?7`
      )
        .bind(
          itemTitle,
          config.occasion,
          config.themeId,
          JSON.stringify(config),
          now,
          existingDraft.id,
          profileRow.email
        )
        .run();
      return jsonResponse({
        ok: true,
        item: {
          id: existingDraft.id,
          itemType: "draft",
          title: itemTitle,
          occasion: config.occasion,
          themeId: config.themeId,
          slug: "",
          shareUrl: "",
          manageToken: "",
          config,
          createdAt: existingDraft.created_at,
          updatedAt: now,
        } satisfies CreatorSavedItem,
      });
    }

    const countRow = await env.INVITES_DB.prepare(
      "SELECT COUNT(*) AS total FROM creator_saved_items WHERE owner_email = ?1"
    )
      .bind(profileRow.email)
      .first<{ total: number }>();
    if (Number(countRow?.total ?? 0) >= MAX_SAVED_ITEMS_PER_PROFILE) {
      return jsonResponse(
        { error: `Profile vault limit (${MAX_SAVED_ITEMS_PER_PROFILE} items) reached. Delete an old draft first.` },
        400
      );
    }

    const newId = crypto.randomUUID();
    await env.INVITES_DB.prepare(
      `INSERT INTO creator_saved_items (id, owner_email, item_type, title, occasion, theme_id, slug, share_url, manage_token, config_json, created_at, updated_at)
       VALUES (?1, ?2, 'draft', ?3, ?4, ?5, '', '', '', ?6, ?7, ?7)`
    )
      .bind(
        newId,
        profileRow.email,
        itemTitle,
        config.occasion,
        config.themeId,
        JSON.stringify(config),
        now
      )
      .run();

    return jsonResponse(
      {
        ok: true,
        item: {
          id: newId,
          itemType: "draft",
          title: itemTitle,
          occasion: config.occasion,
          themeId: config.themeId,
          slug: "",
          shareUrl: "",
          manageToken: "",
          config,
          createdAt: now,
          updatedAt: now,
        } satisfies CreatorSavedItem,
      },
      201
    );
  }

  const profileItemDelMatch = /^\/api\/profile\/items\/([a-zA-Z0-9-]{6,64})$/.exec(apiPath);
  if (profileItemDelMatch?.[1] && method === "DELETE") {
    const profileRow = await authenticateProfileRequest(request, env.INVITES_DB);
    if (!profileRow) {
      return jsonResponse({ error: "Please sign in to delete saved items." }, 401);
    }
    const itemId = profileItemDelMatch[1];
    const delRes = await env.INVITES_DB.prepare(
      "DELETE FROM creator_saved_items WHERE id = ?1 AND owner_email = ?2"
    )
      .bind(itemId, profileRow.email)
      .run();
    const deleted = Number(delRes.meta?.changes ?? 0) > 0;
    if (!deleted) {
      return jsonResponse({ error: "Saved item not found in your profile." }, 404);
    }
    return jsonResponse({ ok: true, deleted: true, id: itemId });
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

  // 2b. Upload personal background music clip (MP3 / M4A <= 2 MB) to R2
  if (apiPath === "/api/upload-audio" && method === "POST") {
    if (!env.MEDIA_R2) {
      return jsonResponse({ error: "Media bucket not configured" }, 501);
    }
    const allowed = await checkRateLimit(env.INVITES_DB, "upload_audio", getClientIp(request), 12);
    if (!allowed) {
      return jsonResponse({ error: "Audio upload rate limit reached. Please wait a bit." }, 429);
    }

    const body = new Uint8Array(await request.arrayBuffer());
    if (body.byteLength === 0 || body.byteLength > MAX_AUDIO_UPLOAD_BYTES) {
      return jsonResponse({ error: "Audio file must be an MP3 or M4A under 2.0 MB." }, 413);
    }
    const detected = detectAudioFormat(body);
    if (!detected) {
      logSecurityEvent("audio_upload_rejected_bad_magic", { bytes: body.byteLength });
      return jsonResponse({ error: "Only valid MP3 or M4A audio clips are accepted." }, 400);
    }

    const key = `audio/${crypto.randomUUID()}.${detected.ext}`;
    await env.MEDIA_R2.put(key, body, {
      httpMetadata: {
        contentType: detected.mime,
        cacheControl: "public, max-age=31536000, immutable",
      },
    });
    return jsonResponse(
      { url: `${mountPrefix}/api/media/${key}`, bytes: body.byteLength, mime: detected.mime },
      201
    );
  }

  // 3. Serve WebP photo, personalized OG card, guest keepsake photo, or MP3/M4A audio from R2
  if (apiPath.startsWith("/api/media/") && method === "GET") {
    if (!env.MEDIA_R2) {
      return new Response("Not found", { status: 404, headers: SECURITY_HEADERS });
    }
    const key = apiPath.slice("/api/media/".length);
    let contentType = "";
    let cacheControl = "public, max-age=31536000, immutable";
    if (/^(?:invites|guest-photos)\/[a-zA-Z0-9-]+\.webp$/.test(key)) {
      contentType = "image/webp";
    } else if (/^og\/[a-z0-9-]+\.webp$/.test(key)) {
      contentType = "image/webp";
      cacheControl = "public, max-age=86400";
    } else if (/^audio\/[a-zA-Z0-9-]+\.mp3$/.test(key)) {
      contentType = "audio/mpeg";
    } else if (/^audio\/[a-zA-Z0-9-]+\.m4a$/.test(key)) {
      contentType = "audio/mp4";
    } else {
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
        "Content-Type": contentType,
        "Cache-Control": cacheControl,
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
    const expiresAt = computeExpiresAt(
      prepared.sanitizedConfig.eventDateIso,
      prepared.sanitizedConfig.autoArchiveDays
    );

    await env.INVITES_DB.prepare(
      `INSERT INTO invites (
         slug, manage_token_hash, title, occasion, theme_id, event_date, config_json, views, status,
         invite_pin_enabled, invite_pin_hash, invite_pin_hint, event_pins_json,
         recovery_passphrase_hash, recovery_hint, pin_version, expires_at, created_at, updated_at
       )
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 0, 'active', ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?16)`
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
        expiresAt,
        now
      )
      .run();

    const shareUrl = `${getBaseShareOrigin(request, env)}/${slug}`;
    // Auto-save published invite into signed-in creator's cloud vault if X-Profile-Session is provided
    const authedProfile = await authenticateProfileRequest(request, env.INVITES_DB).catch(() => null);
    if (authedProfile) {
      await upsertPublishedInviteInProfileVault(
        env.INVITES_DB,
        authedProfile.email,
        slug,
        shareUrl,
        manageToken,
        prepared.sanitizedConfig
      ).catch(() => undefined);
    }
    return jsonResponse(
      {
        slug,
        shareUrl,
        manageToken,
        invitePinEnabled: Boolean(prepared.invitePinEnabled),
        expiresAt,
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

  // 6b. Host Blessing Moderation: PATCH /api/invites/:slug/blessings/:blessingId
  const blessingModMatch =
    /^\/api\/invites\/([a-z0-9-]{3,48})\/blessings\/([a-zA-Z0-9-]{6,64})$/.exec(apiPath);
  if (blessingModMatch?.[1] && blessingModMatch[2] && method === "PATCH") {
    const slug = blessingModMatch[1];
    const blessingId = blessingModMatch[2];
    const token = request.headers.get("X-Manage-Token") || "";
    if (!token) {
      return jsonResponse({ error: "Host management token required to moderate blessings." }, 401);
    }
    const row = await fetchInviteRow(env.INVITES_DB, slug);
    if (!row) return jsonResponse({ error: "Invitation not found." }, 404);
    const suppliedHash = await sha256Hex(token);
    if (!timingSafeEqualStr(suppliedHash, row.manage_token_hash)) {
      return jsonResponse({ error: "Invalid host management token." }, 403);
    }

    let body: { status?: string; delete?: boolean };
    try {
      body = (await request.json()) as { status?: string; delete?: boolean };
    } catch {
      return jsonResponse({ error: "Malformed JSON body." }, 400);
    }

    if (body.delete) {
      await env.INVITES_DB.prepare("DELETE FROM blessings WHERE id = ?1 AND slug = ?2")
        .bind(blessingId, slug)
        .run();
      return jsonResponse({ ok: true, deleted: true, id: blessingId });
    }

    const nextStatus = body.status === "hidden" ? "hidden" : "visible";
    await env.INVITES_DB.prepare("UPDATE blessings SET status = ?1 WHERE id = ?2 AND slug = ?3")
      .bind(nextStatus, blessingId, slug)
      .run();
    return jsonResponse({ ok: true, id: blessingId, status: nextStatus });
  }

  // 6c. Host RSVP Check-In & Table Assignment: PATCH /api/invites/:slug/rsvps/:rsvpId
  const rsvpPatchMatch =
    /^\/api\/invites\/([a-z0-9-]{3,48})\/rsvps\/([a-zA-Z0-9-]{6,64})$/.exec(apiPath);
  if (rsvpPatchMatch?.[1] && rsvpPatchMatch[2] && method === "PATCH") {
    const slug = rsvpPatchMatch[1];
    const rsvpId = rsvpPatchMatch[2];
    const token = request.headers.get("X-Manage-Token") || "";
    if (!token) {
      return jsonResponse({ error: "Host management token required to update guest check-in or tables." }, 401);
    }
    const row = await fetchInviteRow(env.INVITES_DB, slug);
    if (!row) return jsonResponse({ error: "Invitation not found." }, 404);
    const suppliedHash = await sha256Hex(token);
    if (!timingSafeEqualStr(suppliedHash, row.manage_token_hash)) {
      return jsonResponse({ error: "Invalid host management token." }, 403);
    }

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return jsonResponse({ error: "Malformed JSON body." }, 400);
    }
    const parsed = rsvpHostPatchSchema.safeParse(rawBody);
    if (!parsed.success) {
      return jsonResponse({ error: "Invalid check-in or table update payload." }, 400);
    }
    if (parsed.data.checkedIn === undefined && parsed.data.tableLabel === undefined) {
      return jsonResponse({ error: "Provide checkedIn and/or tableLabel to update." }, 400);
    }

    const existing = await env.INVITES_DB.prepare(
      "SELECT id, checked_in, checked_in_at, table_label FROM rsvps WHERE id = ?1 AND slug = ?2"
    )
      .bind(rsvpId, slug)
      .first<{ id: string; checked_in?: number; checked_in_at?: string; table_label?: string }>();
    if (!existing) {
      return jsonResponse({ error: "RSVP record not found." }, 404);
    }

    const now = new Date().toISOString();
    const nextCheckedIn =
      parsed.data.checkedIn !== undefined ? (parsed.data.checkedIn ? 1 : 0) : Number(existing.checked_in ?? 0);
    const nextCheckedInAt =
      parsed.data.checkedIn !== undefined
        ? parsed.data.checkedIn
          ? now
          : ""
        : (existing.checked_in_at ?? "");
    const nextTableLabel =
      parsed.data.tableLabel !== undefined ? parsed.data.tableLabel : (existing.table_label ?? "");

    await env.INVITES_DB.prepare(
      "UPDATE rsvps SET checked_in = ?1, checked_in_at = ?2, table_label = ?3, updated_at = ?4 WHERE id = ?5 AND slug = ?6"
    )
      .bind(nextCheckedIn, nextCheckedInAt, nextTableLabel, now, rsvpId, slug)
      .run();

    return jsonResponse({
      ok: true,
      id: rsvpId,
      checkedIn: nextCheckedIn === 1,
      checkedInAt: nextCheckedInAt,
      tableLabel: nextTableLabel,
    });
  }

  // 6d. Host Guest Photo Keepsake Moderation: PATCH /api/invites/:slug/photos/:photoId
  const photoModMatch =
    /^\/api\/invites\/([a-z0-9-]{3,48})\/photos\/([a-zA-Z0-9-]{6,64})$/.exec(apiPath);
  if (photoModMatch?.[1] && photoModMatch[2] && method === "PATCH") {
    const slug = photoModMatch[1];
    const photoId = photoModMatch[2];
    const token = request.headers.get("X-Manage-Token") || "";
    if (!token) {
      return jsonResponse({ error: "Host management token required to moderate guest photos." }, 401);
    }
    const row = await fetchInviteRow(env.INVITES_DB, slug);
    if (!row) return jsonResponse({ error: "Invitation not found." }, 404);
    const suppliedHash = await sha256Hex(token);
    if (!timingSafeEqualStr(suppliedHash, row.manage_token_hash)) {
      return jsonResponse({ error: "Invalid host management token." }, 403);
    }

    let body: { status?: string; delete?: boolean };
    try {
      body = (await request.json()) as { status?: string; delete?: boolean };
    } catch {
      return jsonResponse({ error: "Malformed JSON body." }, 400);
    }

    const photoRow = await env.INVITES_DB.prepare(
      "SELECT id, r2_key FROM guest_photos WHERE id = ?1 AND slug = ?2"
    )
      .bind(photoId, slug)
      .first<{ id: string; r2_key?: string }>();
    if (!photoRow) {
      return jsonResponse({ error: "Photo not found." }, 404);
    }

    if (body.delete) {
      await env.INVITES_DB.prepare("DELETE FROM guest_photos WHERE id = ?1 AND slug = ?2")
        .bind(photoId, slug)
        .run();
      if (photoRow.r2_key && env.MEDIA_R2) {
        await env.MEDIA_R2.delete(photoRow.r2_key).catch(() => undefined);
      }
      return jsonResponse({ ok: true, deleted: true, id: photoId });
    }

    const nextStatus = body.status === "hidden" ? "hidden" : "visible";
    await env.INVITES_DB.prepare("UPDATE guest_photos SET status = ?1 WHERE id = ?2 AND slug = ?3")
      .bind(nextStatus, photoId, slug)
      .run();
    return jsonResponse({ ok: true, id: photoId, status: nextStatus });
  }

  // 7. Invite item routes
  const inviteMatch =
    /^\/api\/invites\/([a-z0-9-]{3,48})(?:\/(unlock|host-edit|host-verify|reset-pins|rsvp|rsvp-lookup|rsvps|checkin-verify|planner-token|planner-view|og-card|photos|blessings|report))?$/.exec(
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
      if (isRowArchived(row)) {
        return jsonResponse(
          { archived: true, error: "This celebration has ended and its invitation has been archived for privacy." },
          410
        );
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
      if (isRowArchived(row)) {
        return jsonResponse(
          { archived: true, error: "This invitation has been archived for privacy." },
          410
        );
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

    // 7b2. GET /api/invites/:slug/host-edit (Load full published InviteConfig back into Studio from any device!)
    if (subAction === "host-edit" && method === "GET") {
      const token = (request.headers.get("X-Manage-Token") || "").trim();
      if (!token) {
        return jsonResponse({ error: "Host management token required." }, 401);
      }
      const row = await fetchInviteRow(env.INVITES_DB, slug);
      if (!row) return jsonResponse({ error: "Invitation not found." }, 404);
      const suppliedHash = await sha256Hex(token);
      if (!timingSafeEqualStr(suppliedHash, row.manage_token_hash)) {
        return jsonResponse({ error: "Invalid host management token." }, 403);
      }
      const cfgParsed = inviteConfigSchema.safeParse(JSON.parse(row.config_json));
      if (!cfgParsed.success) {
        return jsonResponse({ error: "Corrupt invitation data." }, 500);
      }
      return jsonResponse({
        ok: true,
        slug: row.slug,
        shareUrl: `${getBaseShareOrigin(request, env)}/${row.slug}`,
        config: cfgParsed.data,
        views: row.views,
        expiresAt: row.expires_at ?? "",
        pinVersion: Number(row.pin_version ?? 1),
        createdAt: row.created_at,
        updatedAt: row.updated_at,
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
      // If invitation just transitioned to PIN-locked, clear any previous unredacted custom OG card
      const clearUnredactedOg = nextInvitePinEnabled === 1 && Number(row.og_card_locked ?? 0) === 0;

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
             og_card_url = CASE WHEN ?12 = 1 THEN '' ELSE og_card_url END,
             og_card_locked = CASE WHEN ?12 = 1 THEN 0 ELSE og_card_locked END,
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
          slug,
          clearUnredactedOg ? 1 : 0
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
      const expiresAt = computeExpiresAt(
        prepared.sanitizedConfig.eventDateIso,
        prepared.sanitizedConfig.autoArchiveDays
      );
      await env.INVITES_DB.prepare(
        `UPDATE invites
         SET title = ?1, occasion = ?2, theme_id = ?3, event_date = ?4, config_json = ?5,
             invite_pin_enabled = ?6, invite_pin_hash = ?7, invite_pin_hint = ?8, event_pins_json = ?9,
             recovery_passphrase_hash = ?10, recovery_hint = ?11, pin_version = ?12, expires_at = ?13, updated_at = ?14
         WHERE slug = ?15`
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
          expiresAt,
          now,
          slug
        )
        .run();

      const updatedShareUrl = `${getBaseShareOrigin(request, env)}/${slug}`;
      const authedProfile = await authenticateProfileRequest(request, env.INVITES_DB).catch(() => null);
      if (authedProfile) {
        await upsertPublishedInviteInProfileVault(
          env.INVITES_DB,
          authedProfile.email,
          slug,
          updatedShareUrl,
          token,
          prepared.sanitizedConfig
        ).catch(() => undefined);
      }

      return jsonResponse({
        slug,
        shareUrl: updatedShareUrl,
        invitePinEnabled: Boolean(prepared.invitePinEnabled),
        expiresAt,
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
      if (isRowArchived(row)) {
        return jsonResponse({ error: "This invitation has been archived and no longer accepts RSVPs." }, 410);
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

      const turnstileOk = await verifyTurnstileIfConfigured(
        env,
        parsed.data.turnstileToken,
        getClientIp(request)
      );
      if (!turnstileOk) {
        return jsonResponse({ error: "Bot verification failed. Please retry." }, 403);
      }

      const rsvpAudit = auditRsvpContent(parsed.data);
      if (!rsvpAudit.ok) {
        logSecurityEvent("rsvp_blocked", { slug, category: rsvpAudit.category });
        return jsonResponse(
          { error: rsvpAudit.reasons[0] || "RSVP message blocked by safety filter." },
          400
        );
      }

      const now = new Date().toISOString();
      const incomingToken = (parsed.data.rsvpEditToken ?? "").trim();

      if (incomingToken) {
        const tokHash = await sha256Hex(incomingToken);
        const existing = await env.INVITES_DB.prepare(
          "SELECT id FROM rsvps WHERE slug = ?1 AND edit_token_hash = ?2"
        )
          .bind(slug, tokHash)
          .first<{ id: string }>();

        if (existing?.id) {
          await env.INVITES_DB.prepare(
            `UPDATE rsvps
             SET guest_name = ?1, status = ?2, guest_count = ?3, attending_events_json = ?4,
                 dietary = ?5, allergies = ?6, shuttle_needed = ?7, note = ?8, updated_at = ?9
             WHERE id = ?10 AND slug = ?11`
          )
            .bind(
              parsed.data.guestName,
              parsed.data.status,
              parsed.data.guestCount,
              JSON.stringify(parsed.data.attendingEvents),
              parsed.data.dietary,
              parsed.data.allergies,
              parsed.data.shuttleNeeded ? 1 : 0,
              parsed.data.note,
              now,
              existing.id,
              slug
            )
            .run();

          const checkInCode =
            parsed.data.status === "accept"
              ? await createCheckInCode(slug, existing.id, row.manage_token_hash)
              : "";
          return jsonResponse(
            {
              ok: true,
              id: existing.id,
              updated: true,
              rsvpEditToken: incomingToken,
              checkInCode,
              message:
                parsed.data.status === "accept"
                  ? `Updated your RSVP, ${parsed.data.guestName}! Your QR Entry Pass is ready below.`
                  : `Updated your response, ${parsed.data.guestName}. You'll be in our thoughts!`,
            },
            200
          );
        }
      }

      const id = crypto.randomUUID();
      const rsvpEditToken = `rsvpt_${randomBase64Url(18)}`;
      const editTokenHash = await sha256Hex(rsvpEditToken);
      await env.INVITES_DB.prepare(
        `INSERT INTO rsvps (id, slug, guest_name, status, guest_count, attending_events_json, dietary, allergies, shuttle_needed, note, edit_token_hash, checked_in, checked_in_at, table_label, updated_at, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, 0, '', '', ?12, ?12)`
      )
        .bind(
          id,
          slug,
          parsed.data.guestName,
          parsed.data.status,
          parsed.data.guestCount,
          JSON.stringify(parsed.data.attendingEvents),
          parsed.data.dietary,
          parsed.data.allergies,
          parsed.data.shuttleNeeded ? 1 : 0,
          parsed.data.note,
          editTokenHash,
          now
        )
        .run();

      const checkInCode =
        parsed.data.status === "accept"
          ? await createCheckInCode(slug, id, row.manage_token_hash)
          : "";

      return jsonResponse(
        {
          ok: true,
          id,
          updated: false,
          rsvpEditToken,
          checkInCode,
          message:
            parsed.data.status === "accept"
              ? `Thank you, ${parsed.data.guestName}! We can't wait to celebrate with you.`
              : `Thank you for letting us know, ${parsed.data.guestName}. You'll be in our thoughts!`,
        },
        201
      );
    }

    // 7g2. GET /api/invites/:slug/rsvp-lookup?token=... (Guest self-service RSVP reload for editing)
    if (subAction === "rsvp-lookup" && method === "GET") {
      const allowed = await checkRateLimit(env.INVITES_DB, `rsvp_lookup:${slug}`, getClientIp(request), 30);
      if (!allowed) {
        return jsonResponse({ error: "Too many lookup requests. Please wait a bit." }, 429);
      }
      const row = await fetchInviteRow(env.INVITES_DB, slug);
      if (!row || row.status === "quarantined") {
        return jsonResponse({ error: "Invitation not found." }, 404);
      }
      if (isRowArchived(row)) {
        return jsonResponse({ error: "Invitation archived." }, 410);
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
          return jsonResponse({ error: "Unlock the invitation first." }, 401);
        }
      }
      const tok = (new URL(request.url).searchParams.get("token") || "").trim();
      if (!tok || tok.length < 10) {
        return jsonResponse({ error: "Missing RSVP edit token." }, 400);
      }
      const tokHash = await sha256Hex(tok);
      const r = await env.INVITES_DB.prepare(
        `SELECT id, slug, guest_name, status, guest_count, attending_events_json, dietary, allergies, shuttle_needed, note, checked_in, checked_in_at, table_label, created_at, updated_at
         FROM rsvps WHERE slug = ?1 AND edit_token_hash = ?2`
      )
        .bind(slug, tokHash)
        .first<{
          id: string;
          slug: string;
          guest_name: string;
          status: "accept" | "decline";
          guest_count: number;
          attending_events_json: string;
          dietary?: string;
          allergies?: string;
          shuttle_needed?: number;
          note: string;
          checked_in?: number;
          checked_in_at?: string;
          table_label?: string;
          created_at: string;
          updated_at?: string;
        }>();
      if (!r) {
        return jsonResponse({ error: "RSVP record not found for that token." }, 404);
      }
      const checkInCode =
        r.status === "accept" ? await createCheckInCode(slug, r.id, row.manage_token_hash) : "";
      return jsonResponse({
        ok: true,
        checkInCode,
        rsvp: {
          id: r.id,
          slug: r.slug,
          guestName: r.guest_name,
          status: r.status,
          guestCount: r.guest_count,
          attendingEvents: JSON.parse(r.attending_events_json || "[]") as string[],
          dietary: r.dietary ?? "",
          allergies: r.allergies ?? "",
          shuttleNeeded: Number(r.shuttle_needed ?? 0) === 1,
          note: r.note,
          checkedIn: Number(r.checked_in ?? 0) === 1,
          checkedInAt: r.checked_in_at ?? "",
          tableLabel: r.table_label ?? "",
          createdAt: r.created_at,
          updatedAt: r.updated_at ?? "",
        },
      });
    }

    // 7g3. POST /api/invites/:slug/checkin-verify (Host QR door scanner verification)
    if (subAction === "checkin-verify" && method === "POST") {
      const token = request.headers.get("X-Manage-Token") || "";
      if (!token) return jsonResponse({ error: "Host management token required." }, 401);
      const row = await fetchInviteRow(env.INVITES_DB, slug);
      if (!row) return jsonResponse({ error: "Invitation not found." }, 404);
      const suppliedHash = await sha256Hex(token);
      if (!timingSafeEqualStr(suppliedHash, row.manage_token_hash)) {
        return jsonResponse({ error: "Invalid host management token." }, 403);
      }
      let body: { checkInCode?: string };
      try {
        body = (await request.json()) as { checkInCode?: string };
      } catch {
        return jsonResponse({ error: "Malformed JSON body." }, 400);
      }
      const verified = await verifyCheckInCode(slug, body.checkInCode || "", row.manage_token_hash);
      if (!verified.ok) {
        return jsonResponse({ error: "Invalid or tampered QR check-in code." }, 403);
      }
      const guest = await env.INVITES_DB.prepare(
        "SELECT id, guest_name, guest_count, dietary, table_label, checked_in FROM rsvps WHERE id = ?1 AND slug = ?2"
      )
        .bind(verified.rsvpId, slug)
        .first<{
          id: string;
          guest_name: string;
          guest_count: number;
          dietary?: string;
          table_label?: string;
          checked_in?: number;
        }>();
      if (!guest) return jsonResponse({ error: "Guest RSVP not found." }, 404);
      const now = new Date().toISOString();
      await env.INVITES_DB.prepare(
        "UPDATE rsvps SET checked_in = 1, checked_in_at = ?1, updated_at = ?1 WHERE id = ?2 AND slug = ?3"
      )
        .bind(now, guest.id, slug)
        .run();
      return jsonResponse({
        ok: true,
        id: guest.id,
        guestName: guest.guest_name,
        guestCount: guest.guest_count,
        dietary: guest.dietary ?? "",
        tableLabel: guest.table_label ?? "",
        alreadyCheckedIn: Number(guest.checked_in ?? 0) === 1,
        checkedInAt: now,
      });
    }

    // 7g4. POST /api/invites/:slug/planner-token (Generate/rotate read-only Caterer & Planner link)
    if (subAction === "planner-token" && method === "POST") {
      const token = request.headers.get("X-Manage-Token") || "";
      if (!token) return jsonResponse({ error: "Host management token required." }, 401);
      const row = await fetchInviteRow(env.INVITES_DB, slug);
      if (!row) return jsonResponse({ error: "Invitation not found." }, 404);
      const suppliedHash = await sha256Hex(token);
      if (!timingSafeEqualStr(suppliedHash, row.manage_token_hash)) {
        return jsonResponse({ error: "Invalid host management token." }, 403);
      }
      const plannerToken = `pln_${randomBase64Url(18)}`;
      const plannerTokenHash = await sha256Hex(plannerToken);
      await env.INVITES_DB.prepare(
        "UPDATE invites SET planner_token_hash = ?1, updated_at = ?2 WHERE slug = ?3"
      )
        .bind(plannerTokenHash, new Date().toISOString(), slug)
        .run();
      const plannerUrl = `${getBaseShareOrigin(request, env)}/${slug}?planner=${encodeURIComponent(plannerToken)}`;
      return jsonResponse({ ok: true, slug, plannerToken, plannerUrl }, 201);
    }

    // 7g5. GET /api/invites/:slug/planner-view (Strictly read-only Caterer & Planner catering board)
    if (subAction === "planner-view" && method === "GET") {
      const allowed = await checkRateLimit(
        env.INVITES_DB,
        `planner:${slug}`,
        getClientIp(request),
        30,
        PIN_RATE_WINDOW_SEC
      );
      if (!allowed) {
        return jsonResponse({ error: "Too many planner board requests. Please wait a bit." }, 429);
      }
      const pTok = (request.headers.get("X-Planner-Token") || "").trim();
      if (!pTok) {
        return jsonResponse({ error: "Planner read-only token required." }, 401);
      }
      const row = await fetchInviteRow(env.INVITES_DB, slug);
      if (!row || !row.planner_token_hash) {
        return jsonResponse({ error: "Planner link not found or not enabled." }, 404);
      }
      const pHash = await sha256Hex(pTok);
      if (!timingSafeEqualStr(pHash, row.planner_token_hash)) {
        return jsonResponse({ error: "Invalid planner token." }, 403);
      }
      const cfgParsed = inviteConfigSchema.safeParse(JSON.parse(row.config_json));
      const rows = await env.INVITES_DB.prepare(
        `SELECT id, slug, guest_name, status, guest_count, attending_events_json, dietary, allergies, shuttle_needed, note, checked_in, checked_in_at, table_label, created_at
         FROM rsvps WHERE slug = ?1 ORDER BY table_label ASC, created_at DESC LIMIT 500`
      )
        .bind(slug)
        .all<{
          id: string;
          slug: string;
          guest_name: string;
          status: "accept" | "decline";
          guest_count: number;
          attending_events_json: string;
          dietary?: string;
          allergies?: string;
          shuttle_needed?: number;
          note: string;
          checked_in?: number;
          checked_in_at?: string;
          table_label?: string;
          created_at: string;
        }>();
      const allRsvps: RsvpRecord[] = (rows.results ?? []).map((r) => ({
        id: r.id,
        slug: r.slug,
        guestName: r.guest_name,
        status: r.status,
        guestCount: r.guest_count,
        attendingEvents: JSON.parse(r.attending_events_json || "[]") as string[],
        dietary: r.dietary ?? "",
        allergies: r.allergies ?? "",
        shuttleNeeded: Number(r.shuttle_needed ?? 0) === 1,
        note: "",
        checkedIn: Number(r.checked_in ?? 0) === 1,
        checkedInAt: r.checked_in_at ?? "",
        tableLabel: r.table_label ?? "",
        createdAt: r.created_at,
      }));
      const payload: PlannerViewPayload = {
        slug: row.slug,
        headline: cfgParsed.success ? cfgParsed.data.headline : row.title,
        occasion: cfgParsed.success ? cfgParsed.data.occasion : row.occasion,
        eventDateIso: cfgParsed.success ? cfgParsed.data.eventDateIso : row.event_date,
        venueName: cfgParsed.success ? cfgParsed.data.venueName : "",
        analytics: computeRsvpAnalytics(allRsvps),
        guests: allRsvps
          .filter((r) => r.status === "accept")
          .map((r) => ({
            id: r.id,
            guestName: r.guestName,
            guestCount: r.guestCount,
            dietary: r.dietary,
            allergies: r.allergies,
            shuttleNeeded: r.shuttleNeeded,
            tableLabel: r.tableLabel,
            attendingEvents: r.attendingEvents,
            checkedIn: r.checkedIn,
          })),
      };
      return jsonResponse(payload);
    }

    // 7g6. POST /api/invites/:slug/og-card (Store dynamic personalized 1200x630 WebP OG card in R2)
    if (subAction === "og-card" && method === "POST") {
      if (!env.MEDIA_R2) {
        return jsonResponse({ error: "Media bucket not configured" }, 501);
      }
      const token = request.headers.get("X-Manage-Token") || "";
      if (!token) return jsonResponse({ error: "Host management token required." }, 401);
      const row = await fetchInviteRow(env.INVITES_DB, slug);
      if (!row) return jsonResponse({ error: "Invitation not found." }, 404);
      const suppliedHash = await sha256Hex(token);
      if (!timingSafeEqualStr(suppliedHash, row.manage_token_hash)) {
        return jsonResponse({ error: "Invalid host management token." }, 403);
      }
      const body = new Uint8Array(await request.arrayBuffer());
      if (body.byteLength === 0 || body.byteLength > MAX_OG_AND_GUEST_PHOTO_BYTES) {
        return jsonResponse({ error: "OG card must be a WebP image under 260 KB." }, 413);
      }
      if (!isWebpMagic(body)) {
        logSecurityEvent("og_card_rejected_bad_magic", { slug, bytes: body.byteLength });
        return jsonResponse({ error: "Only valid WebP images are accepted for OG cards." }, 400);
      }
      const key = `og/${slug}.webp`;
      await env.MEDIA_R2.put(key, body, {
        httpMetadata: { contentType: "image/webp", cacheControl: "public, max-age=86400" },
      });
      const ogUrl = `/api/media/${key}`;
      const lockedFlag = Number(row.invite_pin_enabled ?? 0) === 1 ? 1 : 0;
      await env.INVITES_DB.prepare(
        "UPDATE invites SET og_card_url = ?1, og_card_locked = ?2, updated_at = ?3 WHERE slug = ?4"
      )
        .bind(ogUrl, lockedFlag, new Date().toISOString(), slug)
        .run();
      return jsonResponse({ ok: true, ogCardUrl: `${mountPrefix}${ogUrl}`, locked: lockedFlag === 1 }, 201);
    }

    // 7g7. GET / POST /api/invites/:slug/photos (Moderated Guest Photo Keepsake Drop)
    if (subAction === "photos" && method === "GET") {
      const row = await fetchInviteRow(env.INVITES_DB, slug);
      if (!row || row.status === "quarantined") {
        return jsonResponse({ error: "Invitation not found." }, 404);
      }
      const token = (request.headers.get("X-Manage-Token") || "").trim();
      let isHost = false;
      if (token) {
        const suppliedHash = await sha256Hex(token);
        isHost = timingSafeEqualStr(suppliedHash, row.manage_token_hash);
      }
      if (!isHost) {
        if (isRowArchived(row)) return jsonResponse({ error: "Invitation archived." }, 410);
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
            return jsonResponse({ error: "Unlock the invitation first to view photos." }, 401);
          }
        }
      }
      const sql = isHost
        ? "SELECT id, slug, author_name, caption, media_url, status, created_at FROM guest_photos WHERE slug = ?1 ORDER BY created_at DESC LIMIT 120"
        : "SELECT id, slug, author_name, caption, media_url, status, created_at FROM guest_photos WHERE slug = ?1 AND status = 'visible' ORDER BY created_at DESC LIMIT 60";
      const res = await env.INVITES_DB.prepare(sql)
        .bind(slug)
        .all<{
          id: string;
          slug: string;
          author_name: string;
          caption: string;
          media_url: string;
          status: "pending" | "visible" | "hidden";
          created_at: string;
        }>();
      const photos: GuestPhotoRecord[] = (res.results ?? []).map((p) => ({
        id: p.id,
        slug: p.slug,
        authorName: p.author_name,
        caption: p.caption,
        mediaUrl: p.media_url,
        status: p.status,
        createdAt: p.created_at,
      }));
      return jsonResponse({ slug, isHost, photos });
    }

    if (subAction === "photos" && method === "POST") {
      if (!env.MEDIA_R2) {
        return jsonResponse({ error: "Media bucket not configured" }, 501);
      }
      const allowed = await checkRateLimit(env.INVITES_DB, "guest_photo", getClientIp(request), 10);
      if (!allowed) {
        return jsonResponse({ error: "Photo upload limit reached (10/hour). Please try again later." }, 429);
      }
      const row = await fetchInviteRow(env.INVITES_DB, slug);
      if (!row || row.status === "quarantined") {
        return jsonResponse({ error: "Invitation not found." }, 404);
      }
      if (isRowArchived(row)) {
        return jsonResponse({ error: "This invitation has been archived." }, 410);
      }
      const cfgParsed = inviteConfigSchema.safeParse(JSON.parse(row.config_json));
      if (!cfgParsed.success || !cfgParsed.data.guestPhotosEnabled) {
        return jsonResponse({ error: "Guest photo uploads are not enabled for this invitation." }, 403);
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
          return jsonResponse({ error: "Unlock the invitation first to share a photo." }, 401);
        }
      }

      const safeDecode = (val: string | null) => {
        if (!val) return "";
        try {
          return decodeURIComponent(val).trim();
        } catch {
          return val.trim();
        }
      };
      const authorName = safeDecode(request.headers.get("X-Author-Name")).slice(0, 60) || "Celebration Guest";
      const caption = safeDecode(request.headers.get("X-Photo-Caption")).slice(0, 140);
      const captionAudit = auditGuestPhotoCaption(authorName, caption);
      if (!captionAudit.ok) {
        logSecurityEvent("guest_photo_caption_blocked", { slug, category: captionAudit.category });
        return jsonResponse({ error: captionAudit.reasons[0] || "Blocked by safety filter." }, 400);
      }

      const body = new Uint8Array(await request.arrayBuffer());
      if (body.byteLength === 0 || body.byteLength > MAX_OG_AND_GUEST_PHOTO_BYTES) {
        return jsonResponse({ error: "Photo must be an EXIF-stripped WebP under 260 KB." }, 413);
      }
      if (!isWebpMagic(body)) {
        logSecurityEvent("guest_photo_rejected_bad_magic", { slug, bytes: body.byteLength });
        return jsonResponse({ error: "Only valid WebP photos are accepted." }, 400);
      }

      const id = crypto.randomUUID();
      const r2Key = `guest-photos/${id}.webp`;
      await env.MEDIA_R2.put(r2Key, body, {
        httpMetadata: { contentType: "image/webp", cacheControl: "public, max-age=31536000, immutable" },
      });
      const mediaUrl = `${mountPrefix}/api/media/${r2Key}`;
      const now = new Date().toISOString();
      await env.INVITES_DB.prepare(
        `INSERT INTO guest_photos (id, slug, author_name, caption, r2_key, media_url, status, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, 'pending', ?7)`
      )
        .bind(id, slug, authorName, caption, r2Key, mediaUrl, now)
        .run();

      const photo: GuestPhotoRecord = {
        id,
        slug,
        authorName,
        caption,
        mediaUrl,
        status: "pending",
        createdAt: now,
      };
      return jsonResponse(
        {
          ok: true,
          photo,
          message: "Thank you! Your photo was sent to the hosts for approval.",
        },
        201
      );
    }

    // 7h. GET /api/invites/:slug/rsvps (Host authenticated RSVP ledger + per-event & dietary headcount analytics)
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
        `SELECT id, slug, guest_name, status, guest_count, attending_events_json, dietary, allergies, shuttle_needed, note, checked_in, checked_in_at, table_label, updated_at, created_at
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
          dietary?: string;
          allergies?: string;
          shuttle_needed?: number;
          note: string;
          checked_in?: number;
          checked_in_at?: string;
          table_label?: string;
          updated_at?: string;
          created_at: string;
        }>();

      const rsvps: RsvpRecord[] = (rows.results ?? []).map((r) => ({
        id: r.id,
        slug: r.slug,
        guestName: r.guest_name,
        status: r.status,
        guestCount: r.guest_count,
        attendingEvents: JSON.parse(r.attending_events_json || "[]") as string[],
        dietary: r.dietary ?? "",
        allergies: r.allergies ?? "",
        shuttleNeeded: Number(r.shuttle_needed ?? 0) === 1,
        note: r.note,
        checkedIn: Number(r.checked_in ?? 0) === 1,
        checkedInAt: r.checked_in_at ?? "",
        tableLabel: r.table_label ?? "",
        updatedAt: r.updated_at ?? "",
        createdAt: r.created_at,
      }));

      return jsonResponse({
        slug,
        title: row.title,
        occasion: row.occasion,
        views: row.views,
        count: rsvps.length,
        analytics: computeRsvpAnalytics(rsvps),
        rsvps,
      });
    }

    // 7h2. GET / POST /api/invites/:slug/blessings (Moderated Guestbook / Blessings Wall)
    if (subAction === "blessings" && method === "GET") {
      const row = await fetchInviteRow(env.INVITES_DB, slug);
      if (!row || row.status === "quarantined") {
        return jsonResponse({ error: "Invitation not found." }, 404);
      }

      const token = (request.headers.get("X-Manage-Token") || "").trim();
      let isHost = false;
      if (token) {
        const suppliedHash = await sha256Hex(token);
        isHost = timingSafeEqualStr(suppliedHash, row.manage_token_hash);
      }

      if (!isHost) {
        if (isRowArchived(row)) {
          return jsonResponse({ error: "Invitation archived." }, 410);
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
            return jsonResponse({ error: "Unlock the invitation first to view blessings." }, 401);
          }
        }
      }

      const sql = isHost
        ? `SELECT id, slug, author_name, message, status, created_at FROM blessings WHERE slug = ?1 ORDER BY created_at DESC LIMIT 120`
        : `SELECT id, slug, author_name, message, status, created_at FROM blessings WHERE slug = ?1 AND status = 'visible' ORDER BY created_at DESC LIMIT 80`;

      const res = await env.INVITES_DB.prepare(sql)
        .bind(slug)
        .all<{
          id: string;
          slug: string;
          author_name: string;
          message: string;
          status: "visible" | "hidden";
          created_at: string;
        }>();

      const blessings: BlessingRecord[] = (res.results ?? []).map((b) => ({
        id: b.id,
        slug: b.slug,
        authorName: b.author_name,
        message: b.message,
        status: b.status,
        createdAt: b.created_at,
      }));
      return jsonResponse({ slug, isHost, blessings });
    }

    if (subAction === "blessings" && method === "POST") {
      const allowed = await checkRateLimit(env.INVITES_DB, "blessing", getClientIp(request), 20);
      if (!allowed) {
        return jsonResponse({ error: "Too many messages submitted. Please wait a bit." }, 429);
      }

      const row = await fetchInviteRow(env.INVITES_DB, slug);
      if (!row || row.status === "quarantined") {
        return jsonResponse({ error: "Invitation not found." }, 404);
      }
      if (isRowArchived(row)) {
        return jsonResponse({ error: "This invitation has been archived." }, 410);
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
          return jsonResponse({ error: "Unlock the invitation first to post a blessing." }, 401);
        }
      }

      let body: unknown;
      try {
        body = await request.json();
      } catch {
        return jsonResponse({ error: "Malformed JSON body." }, 400);
      }

      const parsed = blessingSubmissionSchema.safeParse(body);
      if (!parsed.success) {
        return jsonResponse({ error: "Please enter your name and a brief blessing." }, 400);
      }
      if (parsed.data.website && parsed.data.website.trim().length > 0) {
        return jsonResponse({ ok: true }, 200);
      }

      const audit = auditBlessingContent(parsed.data);
      if (!audit.ok) {
        logSecurityEvent("blessing_blocked", { slug, category: audit.category });
        return jsonResponse(
          { error: audit.reasons[0] || "Blessing blocked by anti-spam filter." },
          400
        );
      }

      const id = crypto.randomUUID();
      const now = new Date().toISOString();
      await env.INVITES_DB.prepare(
        `INSERT INTO blessings (id, slug, author_name, message, status, created_at)
         VALUES (?1, ?2, ?3, ?4, 'visible', ?5)`
      )
        .bind(id, slug, parsed.data.authorName, parsed.data.message, now)
        .run();

      const record: BlessingRecord = {
        id,
        slug,
        authorName: parsed.data.authorName,
        message: parsed.data.message,
        status: "visible",
        createdAt: now,
      };
      return jsonResponse({ ok: true, blessing: record }, 201);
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

const GALLERY_CATEGORY_SEO: Record<
  string,
  { title: string; description: string; image: string; canonicalParam: string }
> = {
  christian: {
    title: "Christian Digital Invitations — Cathedral, Orthodox, Baptism & Christmas · InviteCraft",
    description:
      "Interactive Christian wedding, Greek Orthodox Stefana crowning, Baptism, First Communion, Christmas Eve & Easter invitations with Cathedral Organ music & PIN privacy.",
    image: "/showcase/christian-cathedral-wedding.webp",
    canonicalParam: "Christian",
  },
  judaism: {
    title: "Jewish Digital Invitations — Chuppah, Bar/Bat Mitzvah, Seder & Hanukkah · InviteCraft",
    description:
      "Interactive Jewish invitations with 9-Branch Hanukkiah Menorah & Dreidel, Chuppah Mazel Tov glass, Torah Scroll unroll, Hebrew RTL calligraphy & Kosher RSVP tracking.",
    image: "/showcase/hanukkah-menorah-salon.webp",
    canonicalParam: "Judaism",
  },
  islam: {
    title: "Islamic Digital Invitations — Ramadan Iftar, Eid, Nikah & Walima · InviteCraft",
    description:
      "Interactive Islamic invitations with Ramadan Maghrib sunset Fanous lanterns, Eid crescent sighting, Nikah covenant seal, Arabic & Urdu RTL calligraphy & Halal RSVP tracking.",
    image: "/showcase/ramadan-crescent-majlis.webp",
    canonicalParam: "Islam",
  },
  "hindu & dharmic": {
    title: "Hindu, Diwali & Sikh Digital Invitations — Palace Wedding, Sangeet & Anand Karaj · InviteCraft",
    description:
      "Interactive Indian & Dharmic invitations with Marigold Toran covers, 5 Brass Diyas & sacred Agni, Sikh 4 Laavan, Hindi/Punjabi headers & Raag Yaman Sitar soundtracks.",
    image: "/showcase/royal-palace-wedding.webp",
    canonicalParam: "Hindu & Dharmic",
  },
  "world faiths": {
    title: "World Faith Digital Invitations — Shinto, Buddhist, Persian Sofreh, Jain & Parsi · InviteCraft",
    description:
      "Interactive cultural invitations featuring Kyoto Cedar Shoji doors, ceremonial Sake/Tea pour, Persian Sofreh Aghd sugar cones, Buddhist lotus pond & Zoroastrian heritage.",
    image: "/showcase/shinto-shrine-sakura.webp",
    canonicalParam: "World Faiths",
  },
  "global weddings": {
    title: "Luxury Global Wedding Invitations — Lake Como, Santorini, Chinese Tea, Korean Paebaek & Owambe · InviteCraft",
    description:
      "Bespoke interactive wedding invitations spanning Lake Como, Santorini, French Château, Chinese Double Happiness Tea, Korean Hanok Paebaek & Nigerian Royal Owambe.",
    image: "/showcase/lake-como-villa.webp",
    canonicalParam: "Global Weddings",
  },
  "milestones & galas": {
    title: "Luxury Gala, Quinceañera, Anniversary & Baby Shower Digital Invitations · InviteCraft",
    description:
      "Interactive milestone invitations for Quinceañera Hacienda galas, Manhattan Black-Tie 30th birthdays, anniversaries, golden jubilees & botanical baby showers.",
    image: "/showcase/midnight-nyc-gala.webp",
    canonicalParam: "Milestones & Galas",
  },
  "arts, honors & tributes": {
    title: "2030 Holographic Summit, Charity Gala, Graduation & Memorial Invitations · InviteCraft",
    description:
      "Futuristic 2030 spatial holographic glass passes for executive summits & museum benefits alongside serene botanical Celebration of Life tributes.",
    image: "/showcase/conference-charity-gallery.webp",
    canonicalParam: "Arts, Honors & Tributes",
  },
  "anime & pop culture": {
    title: "Anime Watch Party, Cosplay Matsuri, Retro Arcade & Manga Invitations · InviteCraft",
    description:
      "Hand-painted Studio Sakura, Neo-Tokyo cyber neon, sumi-ink manga hanko stamp & retro synthwave LAN invitations with 10 anime Google Lyria soundtracks.",
    image: "/showcase/anime-sakura-meadow.webp",
    canonicalParam: "Anime & Pop Culture",
  },
  "modern meetings & tech": {
    title: "Modern Meeting, Product Launch Keynote, Founder Dinner & Hackathon Invitations · InviteCraft",
    description:
      "Sleek obsidian keynotes, executive boardroom briefings, Swiss design critiques, 48-hour AI hackathons & global town halls with QR passes & calendar sync.",
    image: "/showcase/keynote-obsidian-stage.webp",
    canonicalParam: "Modern Meetings & Tech",
  },
  "social & get-togethers": {
    title: "Housewarming, Book Club, Friendsgiving, Watch Party & Supper Club Invitations · InviteCraft",
    description:
      "Modern get-together invitations for loft housewarmings, ceremonial matcha book clubs, championship watch parties, Amalfi supper clubs & sunrise run clubs.",
    image: "/showcase/loft-housewarming-terrace.webp",
    canonicalParam: "Social & Get-Togethers",
  },
  "announcements & launches": {
    title: "Digital Announcements — New Home, Birth, Engagement Save-the-Date & Startup Launch · InviteCraft",
    description:
      "Interactive announcement cards for moving news, baby arrivals, engagement Save-the-Dates, startup seed launches, doctoral defenses & indie game reveals.",
    image: "/showcase/new-home-front-door.webp",
    canonicalParam: "Announcements & Launches",
  },
};

function buildSitemapXml(baseUrl: string): string {
  const clean = baseUrl.replace(/\/+$/, "");
  const today = new Date().toISOString().slice(0, 10);
  const urls = [
    { loc: `${clean}/`, priority: "1.0" },
    { loc: `${clean}/gallery`, priority: "0.95" },
    ...Object.values(GALLERY_CATEGORY_SEO).map((cat) => ({
      loc: `${clean}/gallery?category=${encodeURIComponent(cat.canonicalParam)}`,
      priority: "0.85",
    })),
  ];
  const entries = urls
    .map(
      (u) =>
        `  <url><loc>${escapeHtml(u.loc)}</loc><lastmod>${today}</lastmod><changefreq>weekly</changefreq><priority>${u.priority}</priority></url>`
    )
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries}\n</urlset>\n`;
}

function buildMcpServerCardJson(baseUrl: string): Record<string, unknown> {
  const clean = baseUrl.replace(/\/+$/, "");
  return {
    $schema: "https://static.modelcontextprotocol.io/schemas/2025-12-11/server.schema.json",
    name: "io.github.Kayforkind/invite-craft",
    title: "InviteCraft Studio MCP Server",
    description:
      "Remote MCP server to design & manage interactive invitations (64 templates, 30 themes, 60 tracks).",
    version: AGENT_API_VERSION,
    websiteUrl: `${clean}/`,
    repository: {
      url: "https://github.com/Kayforkind/invite-craft",
      source: "github",
    },
    remotes: [
      {
        type: "streamable-http",
        url: `${clean}/mcp`,
      },
    ],
  };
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

  if (candidateSlug === "gallery") {
    const rawCat = (url.searchParams.get("category") ?? "").trim().toLowerCase();
    const matchedSeo =
      GALLERY_CATEGORY_SEO[rawCat] ??
      Object.values(GALLERY_CATEGORY_SEO).find(
        (c) => c.canonicalParam.toLowerCase().replace(/[^a-z0-9]+/g, "-") === rawCat
      );
    const pageTitle =
      matchedSeo?.title ??
      "Explore 64 Interactive Invitation Templates (Multi-Faith, Anime, Meetings & Announcements) · InviteCraft";
    const pageDesc =
      matchedSeo?.description ??
      "Preview 64 interactive invitations across 12 categories (multi-faith, anime, modern meetings, social get-togethers & announcements) with 30 signature themes, 19 interactive rituals, 60 Google Lyria soundtracks, Creator Profiles Vault & PIN locks.";
    const galleryOgImg = `${url.origin}${mountPrefix}${matchedSeo?.image ?? "/showcase/christian-cathedral-wedding.webp"}`;
    const canonicalUrl = matchedSeo
      ? `${url.origin}${mountPrefix}/gallery?category=${encodeURIComponent(matchedSeo.canonicalParam)}`
      : `${url.origin}${mountPrefix}/gallery`;
    const galleryTags = [
      `<title>${escapeHtml(pageTitle)}</title>`,
      `<meta name="description" content="${escapeHtml(pageDesc)}" />`,
      `<link rel="canonical" href="${escapeHtml(canonicalUrl)}" />`,
      `<meta property="og:type" content="website" />`,
      `<meta property="og:url" content="${escapeHtml(canonicalUrl)}" />`,
      `<meta property="og:title" content="${escapeHtml(pageTitle)}" />`,
      `<meta property="og:description" content="${escapeHtml(pageDesc)}" />`,
      `<meta property="og:image" content="${escapeHtml(galleryOgImg)}" />`,
      `<meta property="og:image:type" content="image/webp" />`,
      `<meta property="og:image:width" content="840" />`,
      `<meta property="og:image:height" content="630" />`,
      `<meta name="twitter:card" content="summary_large_image" />`,
      `<meta name="twitter:title" content="${escapeHtml(pageTitle)}" />`,
      `<meta name="twitter:description" content="${escapeHtml(pageDesc)}" />`,
      `<meta name="twitter:image" content="${escapeHtml(galleryOgImg)}" />`,
    ].join("\n    ");
    html = html.replace(/<title>[\s\S]*?<\/title>/, galleryTags);
  } else if (!candidateSlug || candidateSlug === "studio" || candidateSlug === "create") {
    const studioUrl = `${url.origin}${mountPrefix}/`;
    const studioOgImg = `${url.origin}${mountPrefix}/showcase/ramadan-crescent-majlis.webp`;
    const studioLdJson = escapeJsonForHtmlScript({
      "@context": "https://schema.org",
      "@type": "SoftwareApplication",
      name: "InviteCraft Studio by NavigatorsLab",
      applicationCategory: "DesignApplication",
      operatingSystem: "Web, iOS, Android",
      url: studioUrl,
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
      description:
        "Open-source interactive digital invitation studio with 64 templates across 12 categories (multi-faith, anime, modern meetings, social & announcements), 30 themes, 19 hands-on rituals, 12 cover animations, 60 Google Lyria soundtracks, Creator Profiles Vault, per-event PIN privacy, and 10-tool Remote MCP Server.",
    });
    const studioTags = [
      `<title>InviteCraft Studio — 64 Interactive Digital Invitations &amp; 30 Themes · NavigatorsLab</title>`,
      `<meta name="description" content="Create interactive digital invitations with 64 templates (multi-faith, anime, modern meetings, social &amp; announcements), 30 signature themes, 19 hands-on rituals, 60 Google Lyria soundtracks, Creator Profiles Vault, PIN privacy &amp; live RSVPs — free on NavigatorsLab." />`,
      `<link rel="canonical" href="${escapeHtml(studioUrl)}" />`,
      `<meta property="og:type" content="website" />`,
      `<meta property="og:url" content="${escapeHtml(studioUrl)}" />`,
      `<meta property="og:title" content="InviteCraft Studio — 64 Interactive Digital Invitations &amp; 30 Themes" />`,
      `<meta property="og:description" content="64 templates across 12 categories (multi-faith, anime, keynotes, social &amp; announcements), 30 themes, 19 hands-on rituals, 60 Google Lyria soundtracks, Creator Profiles Vault &amp; PIN-protected RSVPs." />`,
      `<meta property="og:image" content="${escapeHtml(studioOgImg)}" />`,
      `<meta property="og:image:type" content="image/webp" />`,
      `<meta property="og:image:width" content="840" />`,
      `<meta property="og:image:height" content="630" />`,
      `<meta name="twitter:card" content="summary_large_image" />`,
      `<meta name="twitter:title" content="InviteCraft Studio — 64 Interactive Digital Invitations &amp; 30 Themes" />`,
      `<meta name="twitter:description" content="64 templates, 30 themes (incl. anime), 19 hands-on rituals, 60 Google Lyria soundtracks, Creator Profiles Vault, PBKDF2 PIN privacy, live RSVPs &amp; 10-tool Remote MCP Server." />`,
      `<meta name="twitter:image" content="${escapeHtml(studioOgImg)}" />`,
      `<script type="application/ld+json">${studioLdJson}</script>`,
    ].join("\n    ");
    html = html.replace(/<title>[\s\S]*?<\/title>/, studioTags);
  } else if (candidateSlug) {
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

    if (row && isRowArchived(row)) {
      return new Response(buildArchivedHtml(candidateSlug, row.title), {
        status: 410,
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
        // WhatsApp, iMessage, X & LinkedIn require raster og:image (WebP/PNG/JPG), not SVG!
        const ogImg = resolveRasterOgImageUrl(cfg, isInviteLocked, url.origin, mountPrefix, row);

        const bootstrapScript = isInviteLocked
          ? `<script>window.__INVITE_LOCKED__=${escapeJsonForHtmlScript(buildLockedSummary(row, cfg, eventPins))};</script>`
          : `<script>window.__INVITE_BOOTSTRAP__=${escapeJsonForHtmlScript({ slug: candidateSlug, config: redactConfigForGuest(cfg, eventPins) })};</script>`;

        const ogTags = [
          `<title>${escapeHtml(ogTitle)}</title>`,
          `<meta name="robots" content="noindex, nofollow" />`,
          `<meta property="og:type" content="website" />`,
          `<meta property="og:title" content="${escapeHtml(ogTitle)}" />`,
          `<meta property="og:description" content="${escapeHtml(ogDesc)}" />`,
          `<meta property="og:image" content="${escapeHtml(ogImg.url)}" />`,
          `<meta property="og:image:type" content="image/webp" />`,
          `<meta property="og:image:width" content="${ogImg.width}" />`,
          `<meta property="og:image:height" content="${ogImg.height}" />`,
          `<meta property="og:url" content="${escapeHtml(url.toString())}" />`,
          `<meta name="twitter:card" content="summary_large_image" />`,
          `<meta name="twitter:title" content="${escapeHtml(ogTitle)}" />`,
          `<meta name="twitter:description" content="${escapeHtml(ogDesc)}" />`,
          `<meta name="twitter:image" content="${escapeHtml(ogImg.url)}" />`,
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

function buildMcpDeps(
  request: Request,
  env: Env,
  mountPrefix: string,
  ctx?: ExecutionContext
): McpRuntimeDeps {
  return {
    checkRateLimit: (bucketPrefix, ip, maxHits, windowSec) =>
      checkRateLimit(env.INVITES_DB, bucketPrefix, ip, maxHits, windowSec),
    getClientIp,
    logSecurityEvent,
    recordCreatorAndTelemetry: async ({ email, name, location, slug, templateUsed, country, clientLabel }) => {
      const now = new Date().toISOString();
      const vid = `mcp_${(await sha256Hex(email)).slice(0, 16)}`;
      await env.INVITES_DB.prepare(
        `INSERT INTO invite_registrations (email, name, location, role, source, visitor_id, country, created_at, updated_at)
         VALUES (?1, ?2, ?3, 'creator', 'invite-craft-mcp', ?4, ?5, ?6, ?6)
         ON CONFLICT(email) DO UPDATE SET name = ?2, location = ?3, updated_at = ?6`
      )
        .bind(email, name, location, vid, country, now)
        .run()
        .catch(() => undefined);

      const metaJson = JSON.stringify({
        target: `mcp:${templateUsed}`,
        section: "mcp-publish",
        client: clientLabel,
      });
      await env.INVITES_DB.prepare(
        `INSERT INTO invite_telemetry (id, event_type, slug, visitor_id, user_email, device, country, meta_json, created_at)
         VALUES (?1, 'agent_publish', ?2, ?3, ?4, 'desktop', ?5, ?6, ?7)`
      )
        .bind(crypto.randomUUID(), slug, vid, email, country, metaJson, now)
        .run()
        .catch(() => undefined);

      // Fire-and-forget privacy-safe attribution ping to NavigatorsLab Admin when deployed on navigatorslab.com
      if (ctx && env.PUBLIC_BASE_URL?.startsWith("https://navigatorslab.com")) {
        const ping = fetch("https://insights.navigatorslab.com/api/telemetry", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Origin: "https://navigatorslab.com",
          },
          body: JSON.stringify({
            vid,
            sid: `mcps_${Date.now().toString(36)}`,
            device: "desktop",
            isRegistered: true,
            events: [
              {
                type: "cta_click",
                path: "/invite/mcp",
                target: `mcp:publish:${templateUsed}`,
                section: "invite-craft-mcp",
                ts: Date.now(),
              },
            ],
          }),
        }).catch(() => undefined);
        ctx.waitUntil(ping);
      }
    },
    publishConfig: async ({ config, desiredSlug, ip }) => {
      const synthReq = new Request(new URL("/api/invites", request.url).toString(), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "CF-Connecting-IP": ip,
        },
        body: JSON.stringify({ config, ...(desiredSlug ? { slug: desiredSlug } : {}) }),
      });
      const resp = await handleApi(synthReq, env, "/api/invites", mountPrefix);
      const data = (await resp.json()) as {
        slug?: string;
        shareUrl?: string;
        manageToken?: string;
        invitePinEnabled?: boolean;
        expiresAt?: string;
        createdAt?: string;
        error?: string;
        reasons?: string[];
      };
      if (!resp.ok || !data.slug || !data.shareUrl || !data.manageToken) {
        return {
          ok: false,
          status: resp.status,
          error: data.error || "Failed to publish invitation.",
          reasons: data.reasons,
        };
      }
      return {
        ok: true,
        slug: data.slug,
        shareUrl: data.shareUrl,
        manageToken: data.manageToken,
        invitePinEnabled: Boolean(data.invitePinEnabled),
        expiresAt: data.expiresAt ?? "",
        createdAt: data.createdAt ?? new Date().toISOString(),
      };
    },
    getHostRsvpAndBlessings: async ({ slug, manageToken, ip }) => {
      const allowed = await checkRateLimit(env.INVITES_DB, `mcp_rsvp:${slug}`, ip, 20, PIN_RATE_WINDOW_SEC);
      if (!allowed) {
        return { ok: false, error: "Too many host lookup attempts. Please wait 15 minutes and retry." };
      }
      const headers = { "X-Manage-Token": manageToken, "CF-Connecting-IP": ip };
      const rsvpReq = new Request(new URL(`/api/invites/${slug}/rsvps`, request.url).toString(), {
        method: "GET",
        headers,
      });
      const rsvpResp = await handleApi(rsvpReq, env, `/api/invites/${slug}/rsvps`, mountPrefix);
      const rsvpData = (await rsvpResp.json()) as {
        title?: string;
        occasion?: string;
        views?: number;
        analytics?: RsvpAnalytics;
        rsvps?: RsvpRecord[];
        error?: string;
      };
      if (!rsvpResp.ok || !rsvpData.analytics) {
        return { ok: false, error: rsvpData.error || "Unable to authorize or fetch RSVP summary." };
      }

      const blessReq = new Request(new URL(`/api/invites/${slug}/blessings`, request.url).toString(), {
        method: "GET",
        headers,
      });
      const blessResp = await handleApi(blessReq, env, `/api/invites/${slug}/blessings`, mountPrefix);
      const blessData = blessResp.ok
        ? ((await blessResp.json()) as { blessings?: BlessingRecord[] })
        : { blessings: [] };

      const photoReq = new Request(new URL(`/api/invites/${slug}/photos`, request.url).toString(), {
        method: "GET",
        headers,
      });
      const photoResp = await handleApi(photoReq, env, `/api/invites/${slug}/photos`, mountPrefix);
      const photoData = photoResp.ok
        ? ((await photoResp.json()) as { photos?: GuestPhotoRecord[] })
        : { photos: [] };

      return {
        ok: true,
        title: rsvpData.title ?? slug,
        occasion: rsvpData.occasion ?? "",
        views: Number(rsvpData.views ?? 0),
        analytics: rsvpData.analytics,
        rsvps: rsvpData.rsvps ?? [],
        blessings: blessData.blessings ?? [],
        photos: photoData.photos ?? [],
      };
    },
    rotatePins: async ({
      slug,
      manageToken,
      recoveryPassphrase,
      invitePinEnabled,
      newInvitePin,
      newInvitePinHint,
      eventPins,
      ip,
    }) => {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
        "CF-Connecting-IP": ip,
      };
      if (manageToken) headers["X-Manage-Token"] = manageToken;
      const bodyPayload: Record<string, unknown> = {};
      if (recoveryPassphrase) bodyPayload.recoveryPassphrase = recoveryPassphrase;
      if (typeof invitePinEnabled === "boolean") bodyPayload.invitePinEnabled = invitePinEnabled;
      if (newInvitePin !== undefined) bodyPayload.newInvitePin = newInvitePin;
      if (newInvitePinHint !== undefined) bodyPayload.newInvitePinHint = newInvitePinHint;
      if (eventPins) bodyPayload.eventPins = eventPins;

      const synthReq = new Request(new URL(`/api/invites/${slug}/reset-pins`, request.url).toString(), {
        method: "POST",
        headers,
        body: JSON.stringify(bodyPayload),
      });
      const resp = await handleApi(synthReq, env, `/api/invites/${slug}/reset-pins`, mountPrefix);
      const data = (await resp.json()) as {
        ok?: boolean;
        slug?: string;
        pinVersion?: number;
        invitePinEnabled?: boolean;
        updatedEventsCount?: number;
        error?: string;
      };
      if (!resp.ok || !data.ok) {
        return { ok: false, error: data.error || "Unable to rotate invitation PINs." };
      }
      return {
        ok: true,
        slug: data.slug ?? slug,
        pinVersion: Number(data.pinVersion ?? 2),
        invitePinEnabled: Boolean(data.invitePinEnabled),
        updatedEventsCount: Number(data.updatedEventsCount ?? 0),
      };
    },
    updatePublishedInvite: async ({ slug, manageToken, patch, ip }) => {
      const allowed = await checkRateLimit(env.INVITES_DB, `mcp_edit:${slug}`, ip, 20, PIN_RATE_WINDOW_SEC);
      if (!allowed) {
        return { ok: false, error: "Too many host update attempts. Please wait 15 minutes and retry." };
      }

      const loadReq = new Request(new URL(`/api/invites/${slug}/host-edit`, request.url).toString(), {
        method: "GET",
        headers: { "X-Manage-Token": manageToken, "CF-Connecting-IP": ip },
      });
      const loadResp = await handleApi(loadReq, env, `/api/invites/${slug}/host-edit`, mountPrefix);
      const loadData = (await loadResp.json()) as { ok?: boolean; config?: unknown; error?: string };
      if (!loadResp.ok || !loadData.ok || !loadData.config) {
        return { ok: false, error: loadData.error || "Unable to load invitation for editing." };
      }

      const existingParsed = inviteConfigSchema.safeParse(loadData.config);
      if (!existingParsed.success) {
        return { ok: false, error: "Existing invitation configuration could not be parsed." };
      }

      const patched = applyBriefPatchToConfig(existingParsed.data, patch);
      if (!patched.ok) {
        return { ok: false, error: patched.error, reasons: patched.reasons };
      }

      const putReq = new Request(new URL(`/api/invites/${slug}`, request.url).toString(), {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          "X-Manage-Token": manageToken,
          "CF-Connecting-IP": ip,
        },
        body: JSON.stringify({ config: patched.config }),
      });
      const putResp = await handleApi(putReq, env, `/api/invites/${slug}`, mountPrefix);
      const putData = (await putResp.json()) as {
        slug?: string;
        shareUrl?: string;
        invitePinEnabled?: boolean;
        expiresAt?: string;
        updatedAt?: string;
        error?: string;
        reasons?: string[];
      };
      if (!putResp.ok || !putData.slug) {
        return {
          ok: false,
          error: putData.error || "Failed to save updated invitation.",
          reasons: putData.reasons,
        };
      }
      return {
        ok: true,
        slug: putData.slug,
        shareUrl: putData.shareUrl ?? `${getBaseShareOrigin(request, env)}/${putData.slug}`,
        changedFields: patched.changedFields,
        invitePinEnabled: Boolean(putData.invitePinEnabled),
        expiresAt: putData.expiresAt ?? "",
        updatedAt: putData.updatedAt ?? new Date().toISOString(),
      };
    },
    moderateBlessing: async ({ slug, manageToken, blessingId, action, ip }) => {
      const allowed = await checkRateLimit(env.INVITES_DB, `mcp_mod:${slug}`, ip, 30, PIN_RATE_WINDOW_SEC);
      if (!allowed) {
        return { ok: false, error: "Too many moderation requests. Please wait 15 minutes and retry." };
      }
      const patchReq = new Request(
        new URL(`/api/invites/${slug}/blessings/${encodeURIComponent(blessingId)}`, request.url).toString(),
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            "X-Manage-Token": manageToken,
            "CF-Connecting-IP": ip,
          },
          body: JSON.stringify(
            action === "delete"
              ? { delete: true }
              : { status: action === "hide" ? "hidden" : "visible" }
          ),
        }
      );
      const resp = await handleApi(
        patchReq,
        env,
        `/api/invites/${slug}/blessings/${encodeURIComponent(blessingId)}`,
        mountPrefix
      );
      const data = (await resp.json()) as {
        ok?: boolean;
        id?: string;
        status?: string;
        deleted?: boolean;
        error?: string;
      };
      if (!resp.ok || !data.ok) {
        return { ok: false, error: data.error || "Could not moderate blessing." };
      }
      return {
        ok: true,
        id: data.id ?? blessingId,
        status: data.status,
        deleted: data.deleted,
      };
    },
    updateGuestRsvpCheckin: async ({ slug, manageToken, rsvpId, checkedIn, tableLabel, ip }) => {
      const allowed = await checkRateLimit(env.INVITES_DB, `mcp_chk:${slug}`, ip, 60, PIN_RATE_WINDOW_SEC);
      if (!allowed) {
        return { ok: false, error: "Too many check-in updates. Please wait a bit." };
      }
      const patchReq = new Request(
        new URL(`/api/invites/${slug}/rsvps/${encodeURIComponent(rsvpId)}`, request.url).toString(),
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            "X-Manage-Token": manageToken,
            "CF-Connecting-IP": ip,
          },
          body: JSON.stringify({
            ...(checkedIn !== undefined ? { checkedIn } : {}),
            ...(tableLabel !== undefined ? { tableLabel } : {}),
          }),
        }
      );
      const resp = await handleApi(
        patchReq,
        env,
        `/api/invites/${slug}/rsvps/${encodeURIComponent(rsvpId)}`,
        mountPrefix
      );
      const data = (await resp.json()) as {
        ok?: boolean;
        id?: string;
        checkedIn?: boolean;
        checkedInAt?: string;
        tableLabel?: string;
        error?: string;
      };
      if (!resp.ok || !data.ok) {
        return { ok: false, error: data.error || "Could not update guest check-in or table." };
      }
      return {
        ok: true,
        id: data.id ?? rsvpId,
        checkedIn: Boolean(data.checkedIn),
        checkedInAt: data.checkedInAt ?? "",
        tableLabel: data.tableLabel ?? "",
      };
    },
    moderateGuestPhoto: async ({ slug, manageToken, photoId, action, ip }) => {
      const allowed = await checkRateLimit(env.INVITES_DB, `mcp_photo:${slug}`, ip, 30, PIN_RATE_WINDOW_SEC);
      if (!allowed) {
        return { ok: false, error: "Too many photo moderation requests. Please wait a bit." };
      }
      const patchReq = new Request(
        new URL(`/api/invites/${slug}/photos/${encodeURIComponent(photoId)}`, request.url).toString(),
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            "X-Manage-Token": manageToken,
            "CF-Connecting-IP": ip,
          },
          body: JSON.stringify(
            action === "delete"
              ? { delete: true }
              : { status: action === "hide" ? "hidden" : "visible" }
          ),
        }
      );
      const resp = await handleApi(
        patchReq,
        env,
        `/api/invites/${slug}/photos/${encodeURIComponent(photoId)}`,
        mountPrefix
      );
      const data = (await resp.json()) as {
        ok?: boolean;
        id?: string;
        status?: string;
        deleted?: boolean;
        error?: string;
      };
      if (!resp.ok || !data.ok) {
        return { ok: false, error: data.error || "Could not moderate guest photo." };
      }
      return {
        ok: true,
        id: data.id ?? photoId,
        status: data.status,
        deleted: data.deleted,
      };
    },
  };
}

/**
 * Daily Privacy Hygiene Maintenance (triggered by Cloudflare Cron `0 4 * * *`):
 * 1. Prunes stale rate_limits buckets older than 24 hours.
 * 2. Hard-scrubs guest PII (RSVPs, blessings, guest photos + R2 blobs) 14 days after expires_at.
 */
export async function runPrivacyMaintenanceCron(
  env: Env,
  nowMs = Date.now()
): Promise<{ prunedRateLimits: number; purgedInvites: number; deletedR2Objects: number }> {
  const rateCutoffSec = Math.floor(nowMs / 1000) - 86400;
  const rlRes = await env.INVITES_DB.prepare(
    "DELETE FROM rate_limits WHERE window_start < ?1"
  )
    .bind(rateCutoffSec)
    .run();
  const prunedRateLimits = Number(rlRes.meta?.changes ?? 0);

  const piiCutoffIso = new Date(nowMs - 14 * 86400_000).toISOString();
  const expired = await env.INVITES_DB.prepare(
    "SELECT slug, og_card_url FROM invites WHERE expires_at != '' AND expires_at < ?1 LIMIT 100"
  )
    .bind(piiCutoffIso)
    .all<{ slug: string; og_card_url?: string }>();

  let purgedInvites = 0;
  let deletedR2Objects = 0;

  for (const row of expired.results ?? []) {
    const photos = await env.INVITES_DB.prepare(
      "SELECT r2_key FROM guest_photos WHERE slug = ?1"
    )
      .bind(row.slug)
      .all<{ r2_key?: string }>();

    if (env.MEDIA_R2) {
      for (const p of photos.results ?? []) {
        if (p.r2_key) {
          await env.MEDIA_R2.delete(p.r2_key).catch(() => undefined);
          deletedR2Objects += 1;
        }
      }
      if (row.og_card_url) {
        await env.MEDIA_R2.delete(`og/${row.slug}.webp`).catch(() => undefined);
        deletedR2Objects += 1;
      }
    }

    await env.INVITES_DB.prepare("DELETE FROM rsvps WHERE slug = ?1").bind(row.slug).run();
    await env.INVITES_DB.prepare("DELETE FROM blessings WHERE slug = ?1").bind(row.slug).run();
    await env.INVITES_DB.prepare("DELETE FROM guest_photos WHERE slug = ?1").bind(row.slug).run();
    await env.INVITES_DB.prepare(
      "UPDATE invites SET og_card_url = '', og_card_locked = 0, planner_token_hash = '' WHERE slug = ?1"
    )
      .bind(row.slug)
      .run();
    purgedInvites += 1;
  }

  console.log(
    JSON.stringify({
      level: "privacy",
      event: "cron_privacy_hygiene",
      ts: new Date(nowMs).toISOString(),
      prunedRateLimits,
      purgedInvites,
      deletedR2Objects,
    })
  );
  return { prunedRateLimits, purgedInvites, deletedR2Objects };
}

export default {
  async fetch(request: Request, env: Env, ctx?: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const { logicalPath, mountPrefix } = normalizePathname(url.pathname);

    if (logicalPath === "/sitemap.xml" && (request.method === "GET" || request.method === "HEAD")) {
      const baseUrl = getBaseShareOrigin(request, env);
      return new Response(buildSitemapXml(baseUrl), {
        status: 200,
        headers: {
          "Content-Type": "application/xml; charset=utf-8",
          "Cache-Control": "public, max-age=3600",
          ...SECURITY_HEADERS,
        },
      });
    }

    if (
      (logicalPath === "/server.json" || logicalPath === "/.well-known/mcp/server-card.json") &&
      (request.method === "GET" || request.method === "HEAD")
    ) {
      const baseUrl = getBaseShareOrigin(request, env);
      return jsonResponse(buildMcpServerCardJson(baseUrl), 200, {
        "Cache-Control": "public, max-age=300",
        "Access-Control-Allow-Origin": "*",
      });
    }

    if (logicalPath === "/llms.txt" && (request.method === "GET" || request.method === "HEAD")) {
      const baseUrl = getBaseShareOrigin(request, env);
      return new Response(buildLlmsTxt(baseUrl), {
        status: 200,
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          "Cache-Control": "public, max-age=300",
          "Access-Control-Allow-Origin": "*",
          ...SECURITY_HEADERS,
        },
      });
    }

    if (logicalPath === "/mcp" || logicalPath === "/mcp/") {
      const baseUrl = getBaseShareOrigin(request, env);
      return handleMcpRequest(request, baseUrl, buildMcpDeps(request, env, mountPrefix, ctx));
    }

    if (logicalPath.startsWith("/api/")) {
      return handleApi(request, env, logicalPath, mountPrefix);
    }

    if (request.method !== "GET" && request.method !== "HEAD") {
      return jsonResponse({ error: "Method not allowed." }, 405);
    }

    return serveAssetWithOptionalSsr(request, env, logicalPath, mountPrefix);
  },

  async scheduled(
    _controller: ScheduledController,
    env: Env,
    ctx: ExecutionContext
  ): Promise<void> {
    ctx.waitUntil(runPrivacyMaintenanceCron(env));
  },
};
