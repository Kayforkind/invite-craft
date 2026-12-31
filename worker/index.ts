import type { D1Database, Fetcher, R2Bucket } from "@cloudflare/workers-types";
import {
  abuseReportSchema,
  escapeHtml,
  escapeJsonForHtmlScript,
  inviteConfigSchema,
  publishInviteSchema,
  rsvpSubmissionSchema,
  sanitizeSlug,
  type InviteConfig,
} from "../shared/schema";
import { auditInviteContent, auditRsvpContent } from "../shared/contentGuard";
import { THEMES } from "../shared/themes";
import { formatReadableDateParts } from "../shared/calendar";

export interface Env {
  ASSETS: Fetcher;
  INVITES_DB: D1Database;
  MEDIA_R2?: R2Bucket;
  PUBLIC_BASE_URL?: string;
}

const MAX_UPLOAD_BYTES = 350_000; // 350 KB WebP cap
const MAX_CONFIG_BYTES = 480_000;
const RATE_WINDOW_SEC = 3600;
const AUTO_QUARANTINE_THRESHOLD = 3;

const CSP_POLICY = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com data:",
  "img-src 'self' data: blob:",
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

function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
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
  maxHits: number
): Promise<boolean> {
  const nowSec = Math.floor(Date.now() / 1000);
  const ipHash = (await sha256Hex(ip)).slice(0, 20);
  const bucketKey = `${bucketPrefix}:${ipHash}`;

  const row = await db
    .prepare("SELECT hits, window_start FROM rate_limits WHERE bucket_key = ?1")
    .bind(bucketKey)
    .first<{ hits: number; window_start: number }>();

  if (!row || nowSec - row.window_start >= RATE_WINDOW_SEC) {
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

function buildOgSvg(config: InviteConfig): string {
  const theme = THEMES[config.themeId];
  const bg = config.customPalette.primary ?? theme.palette.coverBg;
  const bgAlt = theme.palette.coverBgAlt;
  const ink = theme.palette.coverInk;
  const dateParts = formatReadableDateParts(config.eventDateIso);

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
  <text x="600" y="408" text-anchor="middle" fill="${escapeHtml(ink)}" fill-opacity="0.88" font-family="Inter, system-ui, sans-serif" font-size="26">${escapeHtml(dateParts.fullLine)} · ${escapeHtml(config.venueName)}</text>
  <rect x="442" y="460" width="316" height="50" rx="25" fill="${escapeHtml(ink)}" fill-opacity="0.14" stroke="${escapeHtml(ink)}" stroke-opacity="0.65"/>
  <text x="600" y="492" text-anchor="middle" fill="${escapeHtml(ink)}" font-family="Inter, system-ui, sans-serif" font-size="18" font-weight="600" letter-spacing="3">TAP TO OPEN INVITE</text>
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

async function handleApi(request: Request, env: Env, apiPath: string, mountPrefix: string): Promise<Response> {
  const method = request.method.toUpperCase();

  // 1. Health endpoint
  if (apiPath === "/api/health" && method === "GET") {
    try {
      await env.INVITES_DB.prepare("SELECT 1").first();
      return jsonResponse({ ok: true, service: "invite-craft", db: "ok", securityShield: "active" });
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

  // 4. Dynamic OG Social Preview Card SVG
  const ogMatch = /^\/api\/og\/([a-z0-9-]{3,48})\.svg$/.exec(apiPath);
  if (ogMatch?.[1] && method === "GET") {
    const row = await env.INVITES_DB.prepare(
      "SELECT config_json, status FROM invites WHERE slug = ?1"
    )
      .bind(ogMatch[1])
      .first<{ config_json: string; status?: string }>();
    if (!row || row.status === "quarantined") {
      return new Response("Not found", { status: 404, headers: SECURITY_HEADERS });
    }
    const parsed = inviteConfigSchema.safeParse(JSON.parse(row.config_json));
    if (!parsed.success) {
      return new Response("Corrupt invite", { status: 500, headers: SECURITY_HEADERS });
    }
    return new Response(buildOgSvg(parsed.data), {
      status: 200,
      headers: {
        "Content-Type": "image/svg+xml; charset=utf-8",
        "Cache-Control": "public, max-age=300",
        ...SECURITY_HEADERS,
      },
    });
  }

  // 5. Publish new hosted invitation (strict anti-phishing & rate-limit gate)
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

    const slug = await resolveUniqueSlug(env.INVITES_DB, desiredSlug, config.headline);
    const manageToken = randomBase64Url(24);
    const manageTokenHash = await sha256Hex(manageToken);
    const now = new Date().toISOString();

    await env.INVITES_DB.prepare(
      `INSERT INTO invites (slug, manage_token_hash, title, occasion, theme_id, event_date, config_json, views, status, created_at, updated_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 0, 'active', ?8, ?8)`
    )
      .bind(
        slug,
        manageTokenHash,
        config.headline,
        config.occasion,
        config.themeId,
        config.eventDateIso,
        JSON.stringify(config),
        now
      )
      .run();

    const shareUrl = `${getBaseShareOrigin(request, env)}/${slug}`;
    return jsonResponse(
      {
        slug,
        shareUrl,
        manageToken,
        createdAt: now,
        updatedAt: now,
      },
      201
    );
  }

  // 6. Invite item routes: /api/invites/:slug, /rsvp, /rsvps, /report
  const inviteMatch = /^\/api\/invites\/([a-z0-9-]{3,48})(?:\/(rsvp|rsvps|report))?$/.exec(apiPath);
  if (inviteMatch?.[1]) {
    const slug = inviteMatch[1];
    const subAction = inviteMatch[2];

    // 6a. GET /api/invites/:slug (Public guest read — blocks quarantined, never leaks token hash)
    if (!subAction && method === "GET") {
      const row = await env.INVITES_DB.prepare(
        "SELECT slug, config_json, views, status, created_at, updated_at FROM invites WHERE slug = ?1"
      )
        .bind(slug)
        .first<{
          slug: string;
          config_json: string;
          views: number;
          status?: string;
          created_at: string;
          updated_at: string;
        }>();

      if (!row) {
        return jsonResponse({ error: "Invitation not found." }, 404);
      }
      if (row.status === "quarantined") {
        return jsonResponse({ error: "This invitation is under safety review." }, 451);
      }

      await env.INVITES_DB.prepare("UPDATE invites SET views = views + 1 WHERE slug = ?1")
        .bind(slug)
        .run();

      return jsonResponse({
        slug: row.slug,
        config: JSON.parse(row.config_json),
        views: row.views + 1,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      });
    }

    // 6b. PUT /api/invites/:slug (Host authenticated edit — zero IDOR + anti-phishing audit)
    if (!subAction && method === "PUT") {
      const token = request.headers.get("X-Manage-Token") || "";
      if (!token) {
        return jsonResponse({ error: "Missing host management token." }, 401);
      }
      const row = await env.INVITES_DB.prepare(
        "SELECT manage_token_hash, status FROM invites WHERE slug = ?1"
      )
        .bind(slug)
        .first<{ manage_token_hash: string; status?: string }>();

      if (!row) {
        return jsonResponse({ error: "Invitation not found." }, 404);
      }
      const suppliedHash = await sha256Hex(token);
      if (!timingSafeEqualHex(suppliedHash, row.manage_token_hash)) {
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

      const now = new Date().toISOString();
      const { config } = result.data;
      await env.INVITES_DB.prepare(
        `UPDATE invites
         SET title = ?1, occasion = ?2, theme_id = ?3, event_date = ?4, config_json = ?5, updated_at = ?6
         WHERE slug = ?7`
      )
        .bind(
          config.headline,
          config.occasion,
          config.themeId,
          config.eventDateIso,
          JSON.stringify(config),
          now,
          slug
        )
        .run();

      return jsonResponse({
        slug,
        shareUrl: `${getBaseShareOrigin(request, env)}/${slug}`,
        updatedAt: now,
      });
    }

    // 6c. DELETE /api/invites/:slug (Host authenticated delete)
    if (!subAction && method === "DELETE") {
      const token = request.headers.get("X-Manage-Token") || "";
      if (!token) return jsonResponse({ error: "Missing host management token." }, 401);

      const row = await env.INVITES_DB.prepare(
        "SELECT manage_token_hash FROM invites WHERE slug = ?1"
      )
        .bind(slug)
        .first<{ manage_token_hash: string }>();
      if (!row) return jsonResponse({ error: "Invitation not found." }, 404);

      const suppliedHash = await sha256Hex(token);
      if (!timingSafeEqualHex(suppliedHash, row.manage_token_hash)) {
        return jsonResponse({ error: "Unauthorized host token." }, 403);
      }

      await env.INVITES_DB.prepare("DELETE FROM invites WHERE slug = ?1").bind(slug).run();
      return jsonResponse({ deleted: true, slug });
    }

    // 6d. POST /api/invites/:slug/rsvp (Guest RSVP with anti-spam + anti-phishing filter)
    if (subAction === "rsvp" && method === "POST") {
      const allowed = await checkRateLimit(env.INVITES_DB, "rsvp", getClientIp(request), 30);
      if (!allowed) {
        return jsonResponse({ error: "Too many RSVP attempts. Please try again shortly." }, 429);
      }

      const invite = await env.INVITES_DB.prepare("SELECT slug, status FROM invites WHERE slug = ?1")
        .bind(slug)
        .first<{ slug: string; status?: string }>();
      if (!invite || invite.status === "quarantined") {
        return jsonResponse({ error: "Invitation not found." }, 404);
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

    // 6e. GET /api/invites/:slug/rsvps (Host authenticated RSVP ledger)
    if (subAction === "rsvps" && method === "GET") {
      const token = request.headers.get("X-Manage-Token") || "";
      if (!token) {
        return jsonResponse({ error: "Host management token required to view RSVPs." }, 401);
      }

      const invite = await env.INVITES_DB.prepare(
        "SELECT manage_token_hash FROM invites WHERE slug = ?1"
      )
        .bind(slug)
        .first<{ manage_token_hash: string }>();

      if (!invite) {
        return jsonResponse({ error: "Invitation not found." }, 404);
      }

      const suppliedHash = await sha256Hex(token);
      if (!timingSafeEqualHex(suppliedHash, invite.manage_token_hash)) {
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

    // 6f. POST /api/invites/:slug/report (Community abuse report + auto-quarantine at >= 3 distinct IPs)
    if (subAction === "report" && method === "POST") {
      const ip = getClientIp(request);
      const allowed = await checkRateLimit(env.INVITES_DB, "report", ip, 12);
      if (!allowed) {
        return jsonResponse({ error: "Report rate limit reached." }, 429);
      }

      const invite = await env.INVITES_DB.prepare("SELECT slug, status FROM invites WHERE slug = ?1")
        .bind(slug)
        .first<{ slug: string; status?: string }>();
      if (!invite) {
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
      let quarantined = invite.status === "quarantined";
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

  // Serve static built assets & curated WebP showcase gallery cleanly
  if (
    logicalPath.startsWith("/assets/") ||
    logicalPath.startsWith("/showcase/") ||
    logicalPath === "/favicon.ico"
  ) {
    const assetUrl = new URL(logicalPath, url.origin);
    const resp = await env.ASSETS.fetch(assetUrl.toString());
    const headers = new Headers();
    resp.headers.forEach((v, k) => headers.set(k, v));
    for (const [k, v] of Object.entries(SECURITY_HEADERS)) headers.set(k, v);
    if (logicalPath.startsWith("/showcase/")) {
      headers.set("Cache-Control", "public, max-age=86400, stale-while-revalidate=604800");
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

    const row = await env.INVITES_DB.prepare(
      "SELECT config_json, status FROM invites WHERE slug = ?1"
    )
      .bind(candidateSlug)
      .first<{ config_json: string; status?: string }>();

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
        const dateParts = formatReadableDateParts(cfg.eventDateIso);
        const ogTitle = `${cfg.headline} — ${cfg.occasion} Invitation`;
        const ogDesc = `${cfg.invitationLine} · ${dateParts.fullLine} at ${cfg.venueName}`;
        const ogImg = `${url.origin}${mountPrefix}/api/og/${candidateSlug}.svg`;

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
          `<script>window.__INVITE_BOOTSTRAP__=${escapeJsonForHtmlScript({ slug: candidateSlug, config: cfg })};</script>`,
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
