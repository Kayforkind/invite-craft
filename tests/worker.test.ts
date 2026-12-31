import type { D1Database, Fetcher, R2Bucket } from "@cloudflare/workers-types";
import { describe, expect, it } from "vitest";
import worker, { type Env } from "../worker/index";
import { clonePreset } from "../shared/themes";

interface MockInviteRow {
  slug: string;
  manage_token_hash: string;
  title: string;
  occasion: string;
  theme_id: string;
  event_date: string;
  config_json: string;
  views: number;
  status: string;
  invite_pin_enabled: number;
  invite_pin_hash: string;
  invite_pin_hint: string;
  event_pins_json: string;
  recovery_passphrase_hash: string;
  recovery_hint: string;
  pin_version: number;
  expires_at: string;
  created_at: string;
  updated_at: string;
}

function createMockEnv(): Env {
  const invites = new Map<string, MockInviteRow>();
  const rsvps: Array<{
    id: string;
    slug: string;
    guest_name: string;
    status: "accept" | "decline";
    guest_count: number;
    attending_events_json: string;
    dietary: string;
    allergies: string;
    shuttle_needed: number;
    note: string;
    created_at: string;
  }> = [];
  const blessings: Array<{
    id: string;
    slug: string;
    author_name: string;
    message: string;
    status: "visible" | "hidden";
    created_at: string;
  }> = [];

  const abuseReports = new Map<string, { slug: string; reason: string; reporter_ip_hash: string }>();
  const rateLimits = new Map<string, { hits: number; window_start: number }>();
  const r2Store = new Map<string, Uint8Array>();

  const db = {
    prepare(sql: string) {
      let bound: unknown[] = [];
      const stmt = {
        bind(...args: unknown[]) {
          bound = args;
          return stmt;
        },
        async first<T>() {
          if (sql.includes("SELECT 1")) return { 1: 1 } as T;
          if (sql.includes("FROM rate_limits")) {
            return (rateLimits.get(String(bound[0])) ?? null) as T | null;
          }
          if (sql.includes("COUNT(*) AS total FROM abuse_reports")) {
            const slug = String(bound[0]);
            let total = 0;
            for (const rec of abuseReports.values()) {
              if (rec.slug === slug) total += 1;
            }
            return { total } as T;
          }
          if (sql.includes("FROM invites WHERE slug")) {
            const row = invites.get(String(bound[0]));
            return (row ? { ...row } : null) as T | null;
          }
          return null;
        },
        async run() {
          if (sql.includes("INSERT INTO rate_limits")) {
            rateLimits.set(String(bound[0]), { hits: 1, window_start: Number(bound[1]) });
          } else if (sql.includes("UPDATE rate_limits")) {
            const curr = rateLimits.get(String(bound[0]));
            if (curr) curr.hits += 1;
          } else if (sql.includes("INSERT INTO invites")) {
            invites.set(String(bound[0]), {
              slug: String(bound[0]),
              manage_token_hash: String(bound[1]),
              title: String(bound[2]),
              occasion: String(bound[3]),
              theme_id: String(bound[4]),
              event_date: String(bound[5]),
              config_json: String(bound[6]),
              views: 0,
              status: "active",
              invite_pin_enabled: Number(bound[7]),
              invite_pin_hash: String(bound[8]),
              invite_pin_hint: String(bound[9]),
              event_pins_json: String(bound[10]),
              recovery_passphrase_hash: String(bound[11]),
              recovery_hint: String(bound[12]),
              pin_version: Number(bound[13]),
              expires_at: String(bound[14]),
              created_at: String(bound[15]),
              updated_at: String(bound[15]),
            });
          } else if (sql.includes("UPDATE invites SET views")) {
            const row = invites.get(String(bound[0]));
            if (row) row.views += 1;
          } else if (sql.includes("UPDATE invites SET status = 'quarantined'")) {
            const row = invites.get(String(bound[0]));
            if (row) row.status = "quarantined";
          } else if (sql.includes("SET manage_token_hash = ?1")) {
            const row = invites.get(String(bound[10]));
            if (row) {
              row.manage_token_hash = String(bound[0]);
              row.config_json = String(bound[1]);
              row.invite_pin_enabled = Number(bound[2]);
              row.invite_pin_hash = String(bound[3]);
              row.invite_pin_hint = String(bound[4]);
              row.event_pins_json = String(bound[5]);
              row.recovery_passphrase_hash = String(bound[6]);
              row.recovery_hint = String(bound[7]);
              row.pin_version = Number(bound[8]);
              row.updated_at = String(bound[9]);
            }
          } else if (sql.includes("SET title = ?1")) {
            const row = invites.get(String(bound[14]));
            if (row) {
              row.title = String(bound[0]);
              row.occasion = String(bound[1]);
              row.theme_id = String(bound[2]);
              row.event_date = String(bound[3]);
              row.config_json = String(bound[4]);
              row.invite_pin_enabled = Number(bound[5]);
              row.invite_pin_hash = String(bound[6]);
              row.invite_pin_hint = String(bound[7]);
              row.event_pins_json = String(bound[8]);
              row.recovery_passphrase_hash = String(bound[9]);
              row.recovery_hint = String(bound[10]);
              row.pin_version = Number(bound[11]);
              row.expires_at = String(bound[12]);
              row.updated_at = String(bound[13]);
            }
          } else if (sql.includes("DELETE FROM invites")) {
            invites.delete(String(bound[0]));
          } else if (sql.includes("INSERT INTO rsvps")) {
            rsvps.push({
              id: String(bound[0]),
              slug: String(bound[1]),
              guest_name: String(bound[2]),
              status: String(bound[3]) as "accept" | "decline",
              guest_count: Number(bound[4]),
              attending_events_json: String(bound[5]),
              dietary: String(bound[6]),
              allergies: String(bound[7]),
              shuttle_needed: Number(bound[8]),
              note: String(bound[9]),
              created_at: String(bound[10]),
            });
          } else if (sql.includes("INSERT INTO blessings")) {
            blessings.push({
              id: String(bound[0]),
              slug: String(bound[1]),
              author_name: String(bound[2]),
              message: String(bound[3]),
              status: "visible",
              created_at: String(bound[4]),
            });
          } else if (sql.includes("UPDATE blessings SET status")) {
            const target = blessings.find(
              (b) => b.id === String(bound[1]) && b.slug === String(bound[2])
            );
            if (target) target.status = String(bound[0]) as "visible" | "hidden";
          } else if (sql.includes("DELETE FROM blessings")) {
            const idx = blessings.findIndex(
              (b) => b.id === String(bound[0]) && b.slug === String(bound[1])
            );
            if (idx >= 0) blessings.splice(idx, 1);
          } else if (sql.includes("INSERT OR IGNORE INTO abuse_reports")) {
            const slug = String(bound[1]);
            const reporterHash = String(bound[4]);
            const key = `${slug}:${reporterHash}`;
            if (!abuseReports.has(key)) {
              abuseReports.set(key, { slug, reason: String(bound[2]), reporter_ip_hash: reporterHash });
            }
          }
          return { success: true };
        },
        async all<T>() {
          if (sql.includes("FROM rsvps")) {
            const slug = String(bound[0]);
            return { results: rsvps.filter((r) => r.slug === slug) as T[] };
          }
          if (sql.includes("FROM blessings")) {
            const slug = String(bound[0]);
            const onlyVisible = sql.includes("status = 'visible'");
            return {
              results: blessings.filter(
                (b) => b.slug === slug && (!onlyVisible || b.status === "visible")
              ) as T[],
            };
          }
          return { results: [] as T[] };
        },
      };
      return stmt;
    },
  } as unknown as D1Database;

  const r2 = {
    async put(key: string, val: Uint8Array) {
      r2Store.set(key, val);
    },
    async get(key: string) {
      const data = r2Store.get(key);
      if (!data) return null;
      return {
        body: data,
        async arrayBuffer() {
          return data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength);
        },
      };
    },
  } as unknown as R2Bucket;

  const assets = {
    async fetch() {
      return new Response(
        `<!doctype html><html><head><title>InviteCraft</title></head><body><div id="root"></div></body></html>`,
        { status: 200, headers: { "Content-Type": "text/html" } }
      );
    },
  } as unknown as Fetcher;

  return {
    ASSETS: assets,
    INVITES_DB: db,
    MEDIA_R2: r2,
    PUBLIC_BASE_URL: "https://navigatorslab.com/invite",
  };
}

describe("Cloudflare Worker API, Server-Side PIN Gates, Per-Event PINs & Forgot-PIN Creator Recovery", () => {
  it("enforces full server-side Invitation PIN redaction, Per-Event PIN unlocks, and Forgot-PIN recovery with token revocation", async () => {
    const env = createMockEnv();
    const cfg = clonePreset("crimson-folio");
    cfg.accessControl.invitePinEnabled = true;
    cfg.accessControl.invitePin = "4829";
    cfg.accessControl.invitePinHint = "Ask the hosts";
    cfg.accessControl.recoveryPassphrase = "MyFamilyRecovery2027!";
    cfg.accessControl.recoveryHint = "Family word + year";
    cfg.events[0]!.pinEnabled = true;
    cfg.events[0]!.pin = "2410";
    cfg.events[1]!.pinEnabled = true;
    cfg.events[1]!.pin = "5831";

    // 1. Publish PIN-protected invite
    const createRes = await worker.fetch(
      new Request("https://navigatorslab.com/invite/api/invites", {
        method: "POST",
        headers: { "Content-Type": "application/json", "CF-Connecting-IP": "1.2.3.4" },
        body: JSON.stringify({ slug: "private-royal-wedding", config: cfg }),
      }),
      env
    );
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as {
      slug: string;
      shareUrl: string;
      manageToken: string;
      invitePinEnabled: boolean;
    };
    expect(created.invitePinEnabled).toBe(true);

    // 2. Public GET returns ONLY locked summary — ZERO venue, maps, or event details leaked!
    const getRes = await worker.fetch(
      new Request("https://navigatorslab.com/invite/api/invites/private-royal-wedding"),
      env
    );
    expect(getRes.status).toBe(200);
    const getBody = (await getRes.json()) as { locked: boolean; summary: { headline: string; eventPinCount: number }; config?: unknown };
    expect(getBody.locked).toBe(true);
    expect(getBody.config).toBeUndefined();
    expect(getBody.summary.headline).toBe("Aarav & Ananya");
    expect(getBody.summary.eventPinCount).toBe(cfg.events.length);

    // 3. SSR HTML injects __INVITE_LOCKED__ (never __INVITE_BOOTSTRAP__, never venue name, never plaintext PIN)
    const ssrRes = await worker.fetch(
      new Request("https://navigatorslab.com/invite/private-royal-wedding"),
      env
    );
    expect(ssrRes.status).toBe(200);
    expect(ssrRes.headers.get("X-Robots-Tag")).toBe("noindex, nofollow");
    const ssrHtml = await ssrRes.text();
    expect(ssrHtml).toContain("window.__INVITE_LOCKED__=");
    expect(ssrHtml).not.toContain("window.__INVITE_BOOTSTRAP__=");
    expect(ssrHtml).not.toContain("Raj Vilas Palace");
    expect(ssrHtml).not.toContain("4829");
    expect(ssrHtml).not.toContain("MyFamilyRecovery2027!");

    // 4. Unauthenticated RSVP and per-event unlock rejected (401)
    expect(
      (
        await worker.fetch(
          new Request("https://navigatorslab.com/invite/api/invites/private-royal-wedding/rsvp", {
            method: "POST",
            headers: { "Content-Type": "application/json", "CF-Connecting-IP": "5.6.7.8" },
            body: JSON.stringify({ guestName: "Intruder", status: "accept", guestCount: 1 }),
          }),
          env
        )
      ).status
    ).toBe(401);

    expect(
      (
        await worker.fetch(
          new Request("https://navigatorslab.com/invite/api/invites/private-royal-wedding/events/haldi/unlock", {
            method: "POST",
            headers: { "Content-Type": "application/json", "CF-Connecting-IP": "5.6.7.8" },
            body: JSON.stringify({ pin: "2410" }),
          }),
          env
        )
      ).status
    ).toBe(401);

    // 5. Wrong invitation PIN rejected (403)
    expect(
      (
        await worker.fetch(
          new Request("https://navigatorslab.com/invite/api/invites/private-royal-wedding/unlock", {
            method: "POST",
            headers: { "Content-Type": "application/json", "CF-Connecting-IP": "5.6.7.8" },
            body: JSON.stringify({ pin: "9999" }),
          }),
          env
        )
      ).status
    ).toBe(403);

    // 6. Correct invitation PIN unlocks invitation, returns unlockToken, while events stay redacted!
    const unlockRes = await worker.fetch(
      new Request("https://navigatorslab.com/invite/api/invites/private-royal-wedding/unlock", {
        method: "POST",
        headers: { "Content-Type": "application/json", "CF-Connecting-IP": "5.6.7.8" },
        body: JSON.stringify({ pin: "4829" }),
      }),
      env
    );
    expect(unlockRes.status).toBe(200);
    const unlocked = (await unlockRes.json()) as {
      unlocked: boolean;
      unlockToken: string;
      config: { venueName: string; events: Array<{ id: string; isLocked?: boolean; venue: string; mapsUrl: string }> };
    };
    expect(unlocked.unlocked).toBe(true);
    expect(unlocked.unlockToken.startsWith("v1.")).toBe(true);
    expect(unlocked.config.venueName).toBe("Raj Vilas Palace");
    // Individual PIN-protected events MUST remain redacted until unlocked!
    expect(unlocked.config.events[0]?.isLocked).toBe(true);
    expect(unlocked.config.events[0]?.venue).toBe("");
    expect(unlocked.config.events[0]?.mapsUrl).toBe("");

    // 7. Wrong Event PIN rejected (403); Correct Event PIN reveals full venue & verified Google Maps!
    expect(
      (
        await worker.fetch(
          new Request("https://navigatorslab.com/invite/api/invites/private-royal-wedding/events/haldi/unlock", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "CF-Connecting-IP": "5.6.7.8",
              "X-Unlock-Token": unlocked.unlockToken,
            },
            body: JSON.stringify({ pin: "0000" }),
          }),
          env
        )
      ).status
    ).toBe(403);

    const evUnlockRes = await worker.fetch(
      new Request("https://navigatorslab.com/invite/api/invites/private-royal-wedding/events/haldi/unlock", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "CF-Connecting-IP": "5.6.7.8",
          "X-Unlock-Token": unlocked.unlockToken,
        },
        body: JSON.stringify({ pin: "2410" }),
      }),
      env
    );
    expect(evUnlockRes.status).toBe(200);
    const evUnlocked = (await evUnlockRes.json()) as {
      unlocked: boolean;
      event: { venue: string; mapsUrl: string; isLocked: boolean };
    };
    expect(evUnlocked.unlocked).toBe(true);
    expect(evUnlocked.event.isLocked).toBe(false);
    expect(evUnlocked.event.venue).toBe("Garden Lawns, Raj Vilas Palace");
    expect(evUnlocked.event.mapsUrl).toContain("maps.google.com");

    // 8. RSVP succeeds with valid X-Unlock-Token
    expect(
      (
        await worker.fetch(
          new Request("https://navigatorslab.com/invite/api/invites/private-royal-wedding/rsvp", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "CF-Connecting-IP": "5.6.7.8",
              "X-Unlock-Token": unlocked.unlockToken,
            },
            body: JSON.stringify({ guestName: "Priya", status: "accept", guestCount: 2 }),
          }),
          env
        )
      ).status
    ).toBe(201);

    // 9. CREATOR FORGOT PIN -> Authenticate via Recovery Passphrase (even without Manage Key!)
    // Bad passphrase blocked (403)
    expect(
      (
        await worker.fetch(
          new Request("https://navigatorslab.com/invite/api/invites/private-royal-wedding/host-verify", {
            method: "POST",
            headers: { "Content-Type": "application/json", "CF-Connecting-IP": "9.9.9.9" },
            body: JSON.stringify({ recoveryPassphrase: "WrongPhrase" }),
          }),
          env
        )
      ).status
    ).toBe(403);

    // Correct recovery passphrase loads overview with all events
    const verifyRes = await worker.fetch(
      new Request("https://navigatorslab.com/invite/api/invites/private-royal-wedding/host-verify", {
        method: "POST",
        headers: { "Content-Type": "application/json", "CF-Connecting-IP": "9.9.9.9" },
        body: JSON.stringify({ recoveryPassphrase: "MyFamilyRecovery2027!" }),
      }),
      env
    );
    expect(verifyRes.status).toBe(200);
    const verified = (await verifyRes.json()) as {
      ok: boolean;
      authVia: string;
      overview: { events: Array<{ id: string; pinEnabled: boolean }> };
    };
    expect(verified.authVia).toBe("recovery");
    expect(verified.overview.events.length).toBe(cfg.events.length);

    // Creator creates brand-new Invitation PIN (7771) and brand-new Haldi Event PIN (8882) + rotates Manage Key!
    const resetRes = await worker.fetch(
      new Request("https://navigatorslab.com/invite/api/invites/private-royal-wedding/reset-pins", {
        method: "POST",
        headers: { "Content-Type": "application/json", "CF-Connecting-IP": "9.9.9.9" },
        body: JSON.stringify({
          recoveryPassphrase: "MyFamilyRecovery2027!",
          invitePinEnabled: true,
          newInvitePin: "7771",
          rotateManageToken: true,
          eventPins: [{ eventId: "haldi", pinEnabled: true, newPin: "8882", pinHint: "Updated family PIN" }],
        }),
      }),
      env
    );
    expect(resetRes.status).toBe(200);
    const resetBody = (await resetRes.json()) as { ok: boolean; pinVersion: number; manageToken?: string };
    expect(resetBody.pinVersion).toBe(2);
    expect(resetBody.manageToken).toBeTruthy();

    // 10. Old PIN (4829) fails, old unlockToken is immediately revoked (401), and brand-new PINs work!
    expect(
      (
        await worker.fetch(
          new Request("https://navigatorslab.com/invite/api/invites/private-royal-wedding/unlock", {
            method: "POST",
            headers: { "Content-Type": "application/json", "CF-Connecting-IP": "5.6.7.9" },
            body: JSON.stringify({ pin: "4829" }),
          }),
          env
        )
      ).status
    ).toBe(403);

    expect(
      (
        await worker.fetch(
          new Request("https://navigatorslab.com/invite/api/invites/private-royal-wedding/rsvp", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "CF-Connecting-IP": "5.6.7.9",
              "X-Unlock-Token": unlocked.unlockToken, // old token from pinVersion 1!
            },
            body: JSON.stringify({ guestName: "StaleGuest", status: "accept", guestCount: 1 }),
          }),
          env
        )
      ).status
    ).toBe(401);

    const freshUnlockRes = await worker.fetch(
      new Request("https://navigatorslab.com/invite/api/invites/private-royal-wedding/unlock", {
        method: "POST",
        headers: { "Content-Type": "application/json", "CF-Connecting-IP": "5.6.7.9" },
        body: JSON.stringify({ pin: "7771" }),
      }),
      env
    );
    expect(freshUnlockRes.status).toBe(200);
    const freshUnlock = (await freshUnlockRes.json()) as { unlockToken: string };

    // New Haldi event PIN (8882) works; old (2410) fails!
    expect(
      (
        await worker.fetch(
          new Request("https://navigatorslab.com/invite/api/invites/private-royal-wedding/events/haldi/unlock", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "CF-Connecting-IP": "5.6.7.9",
              "X-Unlock-Token": freshUnlock.unlockToken,
            },
            body: JSON.stringify({ pin: "2410" }),
          }),
          env
        )
      ).status
    ).toBe(403);

    expect(
      (
        await worker.fetch(
          new Request("https://navigatorslab.com/invite/api/invites/private-royal-wedding/events/haldi/unlock", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "CF-Connecting-IP": "5.6.7.9",
              "X-Unlock-Token": freshUnlock.unlockToken,
            },
            body: JSON.stringify({ pin: "8882" }),
          }),
          env
        )
      ).status
    ).toBe(200);
  });

  it("supports open (no-PIN) invites, prevents IDOR on mutations, blocks phishing, and auto-quarantines after 3 distinct reports", async () => {
    const env = createMockEnv();
    const cfg = clonePreset("botanical-garden");
    cfg.accessControl.invitePinEnabled = false;
    cfg.events = cfg.events.map((e) => ({ ...e, pinEnabled: false, pin: "" }));

    const createRes = await worker.fetch(
      new Request("https://navigatorslab.com/invite/api/invites", {
        method: "POST",
        headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.0.0.2" },
        body: JSON.stringify({ slug: "open-garden-test", config: cfg }),
      }),
      env
    );
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as { manageToken: string };

    // Open invite returns full config & SSR bootstrap
    const getRes = await worker.fetch(
      new Request("https://navigatorslab.com/invite/api/invites/open-garden-test"),
      env
    );
    const data = (await getRes.json()) as { locked: boolean; views: number; config: { venueName: string } };
    expect(data.locked).toBe(false);
    expect(data.views).toBe(1);
    expect(data.config.venueName).toBe("The Conservatory Tea Room");

    // IDOR blocks
    expect(
      (
        await worker.fetch(
          new Request("https://navigatorslab.com/invite/api/invites/open-garden-test", {
            method: "PUT",
            headers: { "Content-Type": "application/json", "X-Manage-Token": "wrong-key" },
            body: JSON.stringify({ config: cfg }),
          }),
          env
        )
      ).status
    ).toBe(403);

    // Creator can also reset PINs using X-Manage-Token (even without a recovery passphrase!)
    const tokenReset = await worker.fetch(
      new Request("https://navigatorslab.com/invite/api/invites/open-garden-test/reset-pins", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "CF-Connecting-IP": "10.0.0.2",
          "X-Manage-Token": created.manageToken,
        },
        body: JSON.stringify({ invitePinEnabled: true, newInvitePin: "5544" }),
      }),
      env
    );
    expect(tokenReset.status).toBe(200);

    // Phishing invite blocked at publish gate
    const phish = clonePreset("midnight-deco");
    phish.invitationLine = "Urgent action required: verify your account or connect wallet for airdrop.";
    expect(
      (
        await worker.fetch(
          new Request("https://navigatorslab.com/invite/api/invites", {
            method: "POST",
            headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.0.0.1" },
            body: JSON.stringify({ slug: "paypal-verify", config: phish }),
          }),
          env
        )
      ).status
    ).toBe(400);

    // 3 distinct abuse reports trigger auto-quarantine (HTTP 451)
    const reportFrom = async (ip: string) =>
      worker.fetch(
        new Request("https://navigatorslab.com/invite/api/invites/open-garden-test/report", {
          method: "POST",
          headers: { "Content-Type": "application/json", "CF-Connecting-IP": ip },
          body: JSON.stringify({ reason: "phishing", details: "Suspicious" }),
        }),
        env
      );

    expect(((await (await reportFrom("20.0.0.1")).json()) as { quarantined: boolean }).quarantined).toBe(false);
    expect(((await (await reportFrom("20.0.0.1")).json()) as { quarantined: boolean }).quarantined).toBe(false);
    expect(((await (await reportFrom("20.0.0.2")).json()) as { quarantined: boolean }).quarantined).toBe(false);
    expect(((await (await reportFrom("20.0.0.3")).json()) as { quarantined: boolean }).quarantined).toBe(true);

    expect(
      (await worker.fetch(new Request("https://navigatorslab.com/invite/api/invites/open-garden-test"), env)).status
    ).toBe(451);
    expect(
      (await worker.fetch(new Request("https://navigatorslab.com/invite/open-garden-test"), env)).status
    ).toBe(451);
  });

  it("enforces strict WebP magic byte validation on /api/upload", async () => {
    const env = createMockEnv();
    const fakeBytes = new TextEncoder().encode("<script>alert(1)</script>");
    expect(
      (
        await worker.fetch(
          new Request("https://navigatorslab.com/invite/api/upload", {
            method: "POST",
            headers: { "Content-Type": "image/webp" },
            body: fakeBytes,
          }),
          env
        )
      ).status
    ).toBe(400);

    const validWebp = new Uint8Array([
      0x52, 0x49, 0x46, 0x46, 0x10, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20,
    ]);
    const okRes = await worker.fetch(
      new Request("https://navigatorslab.com/invite/api/upload", {
        method: "POST",
        headers: { "Content-Type": "image/webp" },
        body: validWebp,
      }),
      env
    );
    expect(okRes.status).toBe(201);
  });

  it("supports Raster WebP og:image, Host Edit-on-Any-Device, Dietary RSVP Analytics, Moderated Blessings Wall, Audio Upload, Auto-Archive & /gallery", async () => {
    const env = createMockEnv();
    const cfg = clonePreset("emerald-arch");
    cfg.accessControl.invitePinEnabled = false;
    cfg.events = cfg.events.map((e) => ({ ...e, pinEnabled: false, pin: "" }));
    cfg.heroPhotoUrl = "/showcase/emerald-nikah-arch.webp";

    const createRes = await worker.fetch(
      new Request("https://navigatorslab.com/invite/api/invites", {
        method: "POST",
        headers: { "Content-Type": "application/json", "CF-Connecting-IP": "11.0.0.1" },
        body: JSON.stringify({ slug: "zain-amina-test", config: cfg }),
      }),
      env
    );
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as { manageToken: string };

    // 1. Raster WebP og:image for WhatsApp/iMessage (not SVG!)
    const ssrHtml = await (
      await worker.fetch(new Request("https://navigatorslab.com/invite/zain-amina-test"), env)
    ).text();
    expect(ssrHtml).toContain(`property="og:image" content="https://navigatorslab.com/invite/showcase/emerald-nikah-arch.webp"`);
    expect(ssrHtml).toContain(`property="og:image:type" content="image/webp"`);

    // 2. Public /invite/gallery showcase SSR route
    const galleryRes = await worker.fetch(new Request("https://navigatorslab.com/invite/gallery"), env);
    expect(galleryRes.status).toBe(200);
    const galleryHtml = await galleryRes.text();
    expect(galleryHtml).toContain("40 Luxury Multi-Faith");
    expect(galleryHtml).toContain("image/webp");

    // 3. Load Published Invite back into Studio (Host Edit-on-Any-Device)
    expect(
      (
        await worker.fetch(
          new Request("https://navigatorslab.com/invite/api/invites/zain-amina-test/host-edit", {
            headers: { "X-Manage-Token": "wrong-token" },
          }),
          env
        )
      ).status
    ).toBe(403);
    const hostEditRes = await worker.fetch(
      new Request("https://navigatorslab.com/invite/api/invites/zain-amina-test/host-edit", {
        headers: { "X-Manage-Token": created.manageToken },
      }),
      env
    );
    expect(hostEditRes.status).toBe(200);
    const hostEditBody = (await hostEditRes.json()) as { ok: boolean; config: { headline: string } };
    expect(hostEditBody.config.headline).toBe("Zain & Amina");

    // 4. RSVP with Dietary + Allergies + Shuttle + Per-Event Headcount Analytics
    expect(
      (
        await worker.fetch(
          new Request("https://navigatorslab.com/invite/api/invites/zain-amina-test/rsvp", {
            method: "POST",
            headers: { "Content-Type": "application/json", "CF-Connecting-IP": "11.0.0.2" },
            body: JSON.stringify({
              guestName: "Dr. & Mrs. Khan",
              status: "accept",
              guestCount: 4,
              attendingEvents: ["Nikah Ceremony", "Grand Walima"],
              dietary: "Halal",
              allergies: "No tree nuts",
              shuttleNeeded: true,
              note: "Mubarak!",
            }),
          }),
          env
        )
      ).status
    ).toBe(201);

    const ledgerRes = await worker.fetch(
      new Request("https://navigatorslab.com/invite/api/invites/zain-amina-test/rsvps", {
        headers: { "X-Manage-Token": created.manageToken },
      }),
      env
    );
    expect(ledgerRes.status).toBe(200);
    const ledger = (await ledgerRes.json()) as {
      analytics: {
        totalAttendingGuests: number;
        shuttleGuests: number;
        eventHeadcounts: Record<string, number>;
        dietaryCounts: Record<string, number>;
      };
    };
    expect(ledger.analytics.totalAttendingGuests).toBe(4);
    expect(ledger.analytics.shuttleGuests).toBe(4);
    expect(ledger.analytics.eventHeadcounts["Nikah Ceremony"]).toBe(4);
    expect(ledger.analytics.dietaryCounts["Halal"]).toBe(4);

    // 5. Moderated Blessings Wall (post, anti-spam reject, host hide)
    expect(
      (
        await worker.fetch(
          new Request("https://navigatorslab.com/invite/api/invites/zain-amina-test/blessings", {
            method: "POST",
            headers: { "Content-Type": "application/json", "CF-Connecting-IP": "11.0.0.3" },
            body: JSON.stringify({ authorName: "Spam", message: "Visit https://evil.example now!" }),
          }),
          env
        )
      ).status
    ).toBe(400);

    const postBlessing = await worker.fetch(
      new Request("https://navigatorslab.com/invite/api/invites/zain-amina-test/blessings", {
        method: "POST",
        headers: { "Content-Type": "application/json", "CF-Connecting-IP": "11.0.0.3" },
        body: JSON.stringify({ authorName: "Uncle Tariq", message: "May your home be filled with barakah!" }),
      }),
      env
    );
    expect(postBlessing.status).toBe(201);
    const posted = (await postBlessing.json()) as { blessing: { id: string } };

    // Host hides blessing -> public GET returns 0, host GET returns 1 hidden
    expect(
      (
        await worker.fetch(
          new Request(
            `https://navigatorslab.com/invite/api/invites/zain-amina-test/blessings/${posted.blessing.id}`,
            {
              method: "PATCH",
              headers: {
                "Content-Type": "application/json",
                "X-Manage-Token": created.manageToken,
              },
              body: JSON.stringify({ status: "hidden" }),
            }
          ),
          env
        )
      ).status
    ).toBe(200);

    const publicBless = (await (
      await worker.fetch(
        new Request("https://navigatorslab.com/invite/api/invites/zain-amina-test/blessings"),
        env
      )
    ).json()) as { blessings: unknown[] };
    expect(publicBless.blessings.length).toBe(0);

    // 6. Custom Audio Upload magic-byte verification (rejects HTML, accepts ID3 MP3)
    expect(
      (
        await worker.fetch(
          new Request("https://navigatorslab.com/invite/api/upload-audio", {
            method: "POST",
            headers: { "CF-Connecting-IP": "11.0.0.4" },
            body: new TextEncoder().encode("<html>not audio</html>"),
          }),
          env
        )
      ).status
    ).toBe(400);
    const validMp3 = new Uint8Array([0x49, 0x44, 0x33, 0x03, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0xff, 0xfb]);
    const okAudio = await worker.fetch(
      new Request("https://navigatorslab.com/invite/api/upload-audio", {
        method: "POST",
        headers: { "CF-Connecting-IP": "11.0.0.4" },
        body: validMp3,
      }),
      env
    );
    expect(okAudio.status).toBe(201);

    // 7. Privacy Auto-Archive: past event + 30 days expiry -> returns HTTP 410 Gone publicly!
    const archivedCfg = clonePreset("cathedral-gold");
    archivedCfg.accessControl.invitePinEnabled = false;
    archivedCfg.events = archivedCfg.events.map((e) => ({ ...e, pinEnabled: false, pin: "" }));
    archivedCfg.eventDateIso = "2020-01-01T12:00";
    archivedCfg.autoArchiveDays = 30;
    const archCreate = await worker.fetch(
      new Request("https://navigatorslab.com/invite/api/invites", {
        method: "POST",
        headers: { "Content-Type": "application/json", "CF-Connecting-IP": "11.0.0.5" },
        body: JSON.stringify({ slug: "past-archived-demo", config: archivedCfg }),
      }),
      env
    );
    expect(archCreate.status).toBe(201);
    expect(
      (await worker.fetch(new Request("https://navigatorslab.com/invite/api/invites/past-archived-demo"), env)).status
    ).toBe(410);
    expect(
      (await worker.fetch(new Request("https://navigatorslab.com/invite/past-archived-demo"), env)).status
    ).toBe(410);

    // 8. Telemetry beacon & Creator/Viewer Registration endpoints
    const telRes = await worker.fetch(
      new Request("https://navigatorslab.com/invite/api/telemetry", {
        method: "POST",
        headers: { "Content-Type": "application/json", "CF-Connecting-IP": "11.0.0.6" },
        body: JSON.stringify({
          vid: "inv_test12345",
          device: "mobile",
          events: [{ type: "pageview", slug: "zain-amina-test", section: "invite-viewer" }],
        }),
      }),
      env
    );
    expect(telRes.status).toBe(202);

    expect(
      (
        await worker.fetch(
          new Request("https://navigatorslab.com/invite/api/register", {
            method: "POST",
            headers: { "Content-Type": "application/json", "CF-Connecting-IP": "11.0.0.6" },
            body: JSON.stringify({ email: "bad-email", name: "A" }),
          }),
          env
        )
      ).status
    ).toBe(400);

    const regRes = await worker.fetch(
      new Request("https://navigatorslab.com/invite/api/register", {
        method: "POST",
        headers: { "Content-Type": "application/json", "CF-Connecting-IP": "11.0.0.6" },
        body: JSON.stringify({
          email: "creator@example.com",
          name: "Sarah Khan",
          location: "Chicago",
          role: "creator",
          source: "invite-craft-creator",
          vid: "inv_test12345",
        }),
      }),
      env
    );
    expect(regRes.status).toBe(201);
  });
});
