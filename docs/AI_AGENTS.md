# Using InviteCraft Studio with AI Agents (MCP, `llms.txt`, OpenAPI & Skill)

InviteCraft Studio ships a built-in **Remote Streamable-HTTP MCP Server**, **`llms.txt` discovery manifest**, **live JSON Cultural Catalog**, **OpenAPI 3.1 specification**, and an **installable Agent Skill (`SKILL.md`)** so any AI assistant—Antigravity, Claude Code / Desktop, Cursor, Windsurf, ChatGPT Custom GPTs, OpenAI Agents SDK, LangChain, or OpenClaw—can craft, preview, publish, personalize, and track culturally-authentic interactive digital invitations in seconds.

---

## Live Agent Endpoints

| Endpoint | Format | Auth | Purpose |
|---|---|---|---|
| `https://navigatorslab.com/invite/mcp` | Streamable HTTP JSON-RPC 2.0 (MCP `2025-06-18` / `2025-03-26` / `2024-11-05`) | Open for discovery & preview; `creator_email` + `creator_name` on publish; `manage_token` for host edits/RSVPs/check-in/moderation/PIN ops | Remote MCP Server exposing 10 typed tools, 2 resources, 1 resource template, and 1 prompt |
| `https://registry.modelcontextprotocol.io/v0/servers?search=io.github.Kayforkind/invite-craft` | Official MCP Registry JSON | Public | Official MCP Registry entry (`io.github.Kayforkind/invite-craft`, OIDC published) |
| `https://mcpservers.org/servers/kayforkind/invite-craft` | Web Directory | Public | Approved `mcpservers.org` directory listing for InviteCraft Studio MCP Server |
| `https://navigatorslab.com/invite/server.json` | MCP Server Card JSON (`2025-12-11` schema) | Public | Also served at `/.well-known/mcp/server-card.json` |
| `https://navigatorslab.com/invite/llms.txt` | `text/plain` | Public | Machine-readable AI agent guide & policy |
| `https://navigatorslab.com/invite/api/catalog` | `application/json` | Public | Live JSON catalog of all 64 templates, 30 themes, 12 covers, 8 formats, 19 rituals, 14 motion styles, 13 bilingual/RTL presets, and 60 Lyria tracks |
| `https://navigatorslab.com/invite/api/openapi.json` | OpenAPI `3.1.0` JSON | Public | Drop-in schema for ChatGPT Actions, LangChain, CrewAI & AutoGen |

---

## 1. Connect via Remote MCP Server (Zero Local Install)

### Antigravity IDE (`mcp_config.json`)
```json
{
  "mcpServers": {
    "invite-craft": {
      "serverUrl": "https://navigatorslab.com/invite/mcp"
    }
  }
}
```

### Claude Code CLI
```bash
claude mcp add --transport http invite-craft https://navigatorslab.com/invite/mcp
```

### Cursor / Windsurf (`mcp.json`)
```json
{
  "mcpServers": {
    "invite-craft": {
      "url": "https://navigatorslab.com/invite/mcp"
    }
  }
}
```

### Install the Agent Skill directly from GitHub
```bash
npx skills add Kayforkind/invite-craft
```
Or copy [`skills/invite-craft/SKILL.md`](../skills/invite-craft/SKILL.md) into your agent's skills directory.

---

## 2. All 10 MCP Tools

| Tool | Read-Only | Purpose |
|---|---|---|
| `list_cultural_catalog` | Yes | Search & filter all 64 templates, 30 themes, 12 covers, 8 formats, 19 rituals, 14 motion styles, 13 bilingual/RTL presets, and 60 Google Lyria tracks (returns `?template=<id>` deep-links). |
| `create_invite_preview` | Yes | Zero-auth, zero-DB-write interactive preview generator returning an instant `#d=...` link with hashed PINs and matched cultural profile. |
| `publish_invitation` | No | Publishes a live hosted card at `https://navigatorslab.com/invite/<slug>` with dynamic `1200×630` WebP previews, 10-language localization, PBKDF2 PIN privacy, and RSVP tracking. Requires `creator_email` + `creator_name` for NavigatorsLab attribution. |
| `update_published_invitation` | No | Patches a live hosted invitation (`headline`, `event_date_iso`, `venue_name`, `venue_address`, `maps_url`, `music_preset`, `ritual_type`, `guest_locale`, `guest_photos_enabled`, `events`, etc.) using `slug` + host `manage_token` while preserving existing photos and PIN hashes. |
| `generate_guest_magic_links` | Yes | Converts up to 50 guest/family rows into personalized `?to=Name&seats=N` links + ready-to-send `wa.me` WhatsApp invite messages. |
| `get_rsvp_summary` | Yes | Returns live attendance totals, check-in counts, table counts, dietary breakdown (Halal, Kosher, Vegetarian, Vegan, Gluten-Free), shuttle seats, and per-call nonce-fenced recent RSVPs, blessings & guest photos (requires `slug` + `manage_token`). |
| `moderate_guest_blessing` | No (Destructive) | Shows, hides, or permanently deletes a guestbook blessing (`slug`, `manage_token`, `blessing_id`, `action: "show" | "hide" | "delete"`). |
| `rotate_invitation_pins` | No (Destructive) | Resets main and/or per-event PINs via `manage_token` or `recovery_passphrase` and immediately revokes prior guest unlock tokens. |
| `update_guest_rsvp_checkin` | No | Toggles door check-in (`checked_in`) and/or assigns a seating table (`table_label`) for an RSVP (`slug`, `manage_token`, `rsvp_id`). |
| `moderate_guest_photo` | No (Destructive) | Approves (`show`), hides (`hide`), or permanently deletes (`delete`, removing D1 row & R2 blob) a guest-uploaded keepsake photo (`slug`, `manage_token`, `photo_id`). |

### MCP Resources, Resource Templates & Prompts
- **Resource `invitecraft://catalog/summary`:** Complete structured JSON catalog.
- **Resource `invitecraft://guide/how-to-use`:** Concise `llms.txt` operational guide.
- **Resource Template `invitecraft://templates/{template_id}`:** Full cultural profile, sample events, and direct `?template=<id>` Studio/Gallery links for any of the 64 templates (listed via `resources/templates/list`).
- **Prompt `design_cultural_invitation`:** End-to-end guided workflow from host brief -> catalog match -> live preview -> publish -> personalized guest links.

---

## 3. Quick `curl` Smoke Test (MCP JSON-RPC 2.0)

```bash
# 1. Initialize MCP session
curl -s -X POST https://navigatorslab.com/invite/mcp \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"curl-test","version":"1.0"}}}'

# 2. Search Ramadan & Islamic templates
curl -s -X POST https://navigatorslab.com/invite/mcp \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"list_cultural_catalog","arguments":{"query":"ramadan","limit":5}}}'

# 3. Generate an instant zero-auth preview link
curl -s -X POST https://navigatorslab.com/invite/mcp \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"create_invite_preview","arguments":{"template_id":"ramadan-iftar-majlis","headline":"The Rahman Family Grand Iftar","event_date_iso":"2027-03-18T18:45","venue_name":"Al-Noor Courtyard Pavilion","venue_address":"240 W Madison St, Chicago, IL","invite_pin":"4821"}}}'
```

---

## 4. Security & Anti-Abuse Protections for Agent Traffic
- **Origin Validation:** Browser cross-origin CSRF calls to `/invite/mcp` from arbitrary domains are rejected (`403`). Non-browser MCP clients and `navigatorslab.com` / `localhost` MCP Inspector origins are permitted.
- **Rate Limiting:** 60 MCP requests/hour per IP, 8 live publishes/hour per IP, and 15-minute brute-force lockout windows on PIN/host auth endpoints.
- **Anti-Phishing & URL Allowlists:** Every `create_invite_preview` and `publish_invitation` call runs through `auditInviteContent()` (blocking deceptive slugs, phishing lures, and unverified map URLs).
- **Prompt-Injection Fencing (4-Layer Defense):** Guest-authored RSVP names, allergies, notes, and blessings returned by `get_rsvp_summary` are stripped of control chars, zero-width chars, Unicode BiDi overrides/isolates (`U+202A–202E`, `U+2066–2069`), and `<<<`/`>>>` delimiter breakout sequences, hard-capped per field, and wrapped inside a per-response CSPRNG nonce envelope (`<<<BEGIN UNTRUSTED GUEST CONTENT [nonce:<8-hex>] ... END UNTRUSTED GUEST CONTENT [nonce:<8-hex>]>>>`). Paired with honest MCP tool annotations (`destructiveHint: true` on `rotate_invitation_pins`) so MCP hosts keep human confirmation on mutating actions. Full threat model & wire format documented in **[SECURITY.md](../SECURITY.md#remote-mcp-prompt-injection-threat-model--fencing-architecture)**.
- **NavigatorsLab Admin Visibility:** Agent-published invitations record creator attribution (`source: "invite-craft-mcp"`) and non-PII usage telemetry (`agent_publish`) into D1 and NavigatorsLab's Admin Dashboard (`navigatorslab.com/admin`).
