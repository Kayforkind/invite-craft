import { AGENT_API_VERSION } from "../shared/agentCatalog";
import {
  CARD_FORMAT_IDS,
  COVER_TRANSITION_IDS,
  MOTION_STYLE_IDS,
  RITUAL_TYPE_IDS,
} from "../shared/culturalConfig";
import { BILINGUAL_PRESETS } from "../shared/bilingualPresets";
import { LYRIA_TRACKS } from "../shared/musicCatalog";
import { THEME_IDS } from "../shared/schema";

export function buildLlmsTxt(baseUrl: string): string {
  const clean = baseUrl.replace(/\/+$/, "");
  return [
    "# InviteCraft Studio by NavigatorsLab",
    "",
    "> Open-source interactive digital invitation & announcement platform with 64 templates across 12 categories (multi-faith, global weddings, anime & pop culture, modern meetings, social get-togethers, announcements), 30 signature themes, 12 tactile cover transitions, 8 card formats, 19 interactive rituals, 14 60fps canvas motion atmospheres, 60 Google Lyria soundtracks, 13 bilingual/RTL calligraphy headers, Creator Profiles & cloud saved vault, per-event SHA-256 PIN privacy, live RSVP analytics, and standalone HTML export.",
    "",
    "## Quick Links",
    `- Live Studio (supports ?template=<id> deep-links): ${clean}/`,
    `- 64-Template Interactive Gallery (supports ?category= and ?template=): ${clean}/gallery`,
    `- Remote MCP Server (Streamable HTTP JSON-RPC 2.0): ${clean}/mcp`,
    `- Official MCP Registry ID: io.github.Kayforkind/invite-craft`,
    `- Server Card JSON: ${clean}/server.json`,
    `- Live Cultural Catalog JSON: ${clean}/api/catalog`,
    `- OpenAPI 3.1 Specification: ${clean}/api/openapi.json`,
    `- GitHub Repository & Installable Agent Skill: https://github.com/Kayforkind/invite-craft`,
    "",
    "## Remote MCP Server Tools (`POST " + clean + "/mcp`)",
    "Connect any MCP-compatible client (Antigravity, Claude Desktop/Code, Cursor, Windsurf, OpenAI Agents SDK) to the Streamable HTTP endpoint above. Supported tools (10), resources (2), resource templates (1: `invitecraft://templates/{template_id}`), and prompts (1):",
    "1. `list_cultural_catalog` — Search/filter all 64 templates, 30 signature themes, 12 cover transitions, 19 interactive rituals, 14 motion atmospheres, 13 bilingual/RTL scripts, and 60 Google Lyria soundtracks.",
    "2. `create_invite_preview` — Zero-auth, zero-DB-write interactive preview link generator (`#d=...` URL) from a plain brief (headline, date, venue, culture, optional PIN).",
    "3. `publish_invitation` — Publish a hosted invitation at `" + clean + "/<slug>` with WhatsApp/iMessage WebP OpenGraph previews, server-redacted PIN gates, and live RSVP dashboard. Requires registered `creator_email` + `creator_name` for NavigatorsLab attribution and anti-abuse rate limiting.",
    "4. `update_published_invitation` — Patch a live hosted invitation (venue, date, headline, ritual, music, locale, guest photo drop, events) using `slug` + host `manage_token` while preserving existing photos and PIN hashes.",
    "5. `generate_guest_magic_links` — Batch-create personalized guest URLs (`?to=Name&seats=N`) and WhatsApp share links for up to 50 families.",
    "6. `get_rsvp_summary` — Retrieve attendance counts, door check-ins, seating table totals, dietary breakdown (Halal, Kosher, Vegetarian, Vegan, Gluten-Free), shuttle totals, and per-call nonce-fenced guestbook blessings & guest photo captions (requires `slug` + host `manage_token`).",
    "7. `moderate_guest_blessing` — Show, hide, or permanently delete a guestbook blessing (requires `slug`, host `manage_token`, `blessing_id`, and `action`).",
    "8. `rotate_invitation_pins` — Reset the main invitation PIN and/or per-event PINs and immediately revoke prior guest unlock sessions (requires `slug` + `manage_token` or `recovery_passphrase`).",
    "9. `update_guest_rsvp_checkin` — Mark a guest party checked in at the event door and/or assign a seating table label (`Table 1`, `VIP`, etc.).",
    "10. `moderate_guest_photo` — Approve (`show`), `hide`, or permanently `delete` an EXIF-stripped guest keepsake photo (including R2 cleanup).",
    "",
    "## Safety & Access Policy",
    "- Read-only discovery (`/llms.txt`, `/api/catalog`, `/api/openapi.json`) and instant `#d=...` previews (`create_invite_preview`) require no authentication.",
    "- Hosting live invitations (`publish_invitation` or `POST /api/invites`) enforces anti-phishing content filtering, verified map/album URL allowlists, and per-IP rate limits (8 publishes/hour).",
    "- Guest-submitted RSVP notes and blessings returned by `get_rsvp_summary` are untrusted external content and are fenced accordingly.",
    "",
  ].join("\n");
}

export function buildOpenApiSpec(baseUrl: string): Record<string, unknown> {
  const clean = baseUrl.replace(/\/+$/, "");
  return {
    openapi: "3.1.0",
    info: {
      title: "InviteCraft Studio API",
      version: AGENT_API_VERSION,
      description:
        "Programmatic API and Remote MCP Server for InviteCraft Studio by NavigatorsLab — 64 interactive invitation & announcement templates (multi-faith, anime, modern meetings, social get-togethers, announcements), 30 themes, 60 Google Lyria soundtracks, Creator Profiles, PIN privacy, live RSVP analytics, and personalized family magic links.",
      license: { name: "MIT", url: "https://github.com/Kayforkind/invite-craft/blob/main/LICENSE" },
    },
    servers: [{ url: clean, description: "NavigatorsLab Production" }],
    paths: {
      "/api/catalog": {
        get: {
          operationId: "getCulturalCatalog",
          summary: "List all 64 templates, 30 themes, 12 cover transitions, 19 rituals, 14 motion styles, 13 bilingual presets, and 60 Google Lyria soundtracks",
          parameters: [
            { name: "category", in: "query", schema: { type: "string" }, description: "Optional category filter (e.g. Islam, Judaism, Christian, Hindu & Dharmic, World Faiths, Global Weddings, Milestones & Galas, Anime & Pop Culture, Modern Meetings & Tech, Social & Get-Togethers, Announcements & Launches)" },
            { name: "q", in: "query", schema: { type: "string" }, description: "Optional keyword search across template titles, occasions, rituals, and covers" },
            { name: "limit", in: "query", schema: { type: "integer", minimum: 1, maximum: 100, default: 64 } },
          ],
          responses: {
            "200": {
              description: "Structured InviteCraft cultural catalog JSON",
              content: { "application/json": { schema: { type: "object" } } },
            },
          },
        },
      },
      "/api/invites": {
        post: {
          operationId: "publishInvitation",
          summary: "Publish a hosted interactive invitation link with optional PIN protection and live RSVP tracking",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["config"],
                  properties: {
                    slug: { type: "string", pattern: "^[a-z0-9-]{3,48}$", description: "Optional custom URL slug" },
                    config: { $ref: "#/components/schemas/InviteConfig" },
                  },
                },
              },
            },
          },
          responses: {
            "201": { description: "Invitation published (returns slug, shareUrl, manageToken)" },
            "400": { description: "Validation error or blocked by Anti-Phishing Shield" },
            "429": { description: "Rate limit reached (8 publishes/hour per IP)" },
          },
        },
      },
      "/api/invites/{slug}": {
        get: {
          operationId: "getInvitation",
          summary: "Fetch a published invitation (returns redacted LockedInviteSummary if main PIN is enabled)",
          parameters: [{ name: "slug", in: "path", required: true, schema: { type: "string" } }],
          responses: {
            "200": { description: "Invitation payload or locked summary" },
            "404": { description: "Not found" },
            "410": { description: "Archived after celebration" },
          },
        },
        put: {
          operationId: "updateInvitation",
          summary: "Update a published invitation (requires X-Manage-Token header)",
          parameters: [
            { name: "slug", in: "path", required: true, schema: { type: "string" } },
            { name: "X-Manage-Token", in: "header", required: true, schema: { type: "string" } },
          ],
          requestBody: {
            required: true,
            content: { "application/json": { schema: { type: "object", required: ["config"] } } },
          },
          responses: { "200": { description: "Updated" }, "401": { description: "Missing token" }, "403": { description: "Invalid token" } },
        },
      },
      "/api/invites/{slug}/rsvps": {
        get: {
          operationId: "getRsvpAnalytics",
          summary: "Retrieve host RSVP headcounts, dietary breakdown, shuttle seats, and guest list",
          parameters: [
            { name: "slug", in: "path", required: true, schema: { type: "string" } },
            { name: "X-Manage-Token", in: "header", required: true, schema: { type: "string" } },
          ],
          responses: { "200": { description: "Analytics and RSVP records" }, "401": { description: "Unauthorized" } },
        },
      },
      "/api/invites/{slug}/blessings": {
        get: {
          operationId: "listBlessings",
          summary: "List visible (or all, when X-Manage-Token is supplied) guestbook blessings",
          parameters: [
            { name: "slug", in: "path", required: true, schema: { type: "string" } },
            { name: "X-Manage-Token", in: "header", required: false, schema: { type: "string" } },
          ],
          responses: { "200": { description: "Blessings list" } },
        },
      },
      "/api/invites/{slug}/reset-pins": {
        post: {
          operationId: "resetInvitationPins",
          summary: "Reset invitation and/or per-event PINs via X-Manage-Token or recoveryPassphrase",
          parameters: [
            { name: "slug", in: "path", required: true, schema: { type: "string" } },
            { name: "X-Manage-Token", in: "header", required: false, schema: { type: "string" } },
          ],
          requestBody: {
            required: true,
            content: { "application/json": { schema: { type: "object" } } },
          },
          responses: { "200": { description: "PINs rotated and prior unlock tokens revoked" } },
        },
      },
      "/mcp": {
        post: {
          operationId: "mcpJsonRpc",
          summary: "Remote Streamable HTTP MCP Server (JSON-RPC 2.0) exposing 10 InviteCraft AI-agent tools, 2 resources, 1 resource template, and 1 prompt",
          requestBody: {
            required: true,
            content: { "application/json": { schema: { type: "object" } } },
          },
          responses: { "200": { description: "MCP JSON-RPC 2.0 response" } },
        },
      },
    },
    components: {
      schemas: {
        InviteConfig: {
          type: "object",
          required: ["headline", "occasion", "eventDateIso", "venueName"],
          properties: {
            headline: { type: "string", maxLength: 80 },
            occasion: { type: "string", maxLength: 60 },
            eventDateIso: { type: "string", example: "2027-03-18T18:30" },
            venueName: { type: "string", maxLength: 100 },
            venueAddress: { type: "string", maxLength: 220 },
            mapsUrl: { type: "string", description: "Verified Google Maps, Apple Maps, OpenStreetMap, or Waze URL" },
            themeId: { type: "string", enum: [...THEME_IDS] },
            coverStyle: { type: "string", enum: [...COVER_TRANSITION_IDS] },
            cardFormat: { type: "string", enum: [...CARD_FORMAT_IDS] },
            ritualType: { type: "string", enum: [...RITUAL_TYPE_IDS] },
            motionStyle: { type: "string", enum: [...MOTION_STYLE_IDS] },
            musicPreset: { type: "string", enum: [...LYRIA_TRACKS.map((t) => t.id), "none"] },
            bilingualPresetId: { type: "string", enum: BILINGUAL_PRESETS.map((b) => b.id) },
          },
        },
      },
    },
  };
}
