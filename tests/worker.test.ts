import type { D1Database, Fetcher, R2Bucket } from "@cloudflare/workers-types";
import { describe, expect, it } from "vitest";
import worker, { type Env } from "../worker/index";
import { clonePreset } from "../shared/themes";

function createMockEnv(): Env {
  const invites = new Map<
    string,
    {
      slug: string;
      manage_token_hash: string;
      title: string;
      occasion: string;
      theme_id: string;
      event_date: string;
      config_json: string;
      views: number;
      status: string;
      created_at: string;
      updated_at: string;
    }
  >();

  const rsvps: Array<{
    id: string;
    slug: string;
    guest_name: string;
    status: "accept" | "decline";
    guest_count: number;
    attending_events_json: string;
    note: string;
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
              created_at: String(bound[7]),
              updated_at: String(bound[7]),
            });
          } else if (sql.includes("UPDATE invites SET views")) {
            const row = invites.get(String(bound[0]));
            if (row) row.views += 1;
          } else if (sql.includes("UPDATE invites SET status = 'quarantined'")) {
            const row = invites.get(String(bound[0]));
            if (row) row.status = "quarantined";
          } else if (sql.includes("UPDATE invites\n         SET title")) {
            const row = invites.get(String(bound[6]));
            if (row) {
              row.title = String(bound[0]);
              row.occasion = String(bound[1]);
              row.theme_id = String(bound[2]);
              row.event_date = String(bound[3]);
              row.config_json = String(bound[4]);
              row.updated_at = String(bound[5]);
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
              note: String(bound[6]),
              created_at: String(bound[7]),
            });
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

describe("Cloudflare Worker API, Anti-Phishing Shield, Auto-Quarantine & SSR", () => {
  it("publishes an invite, protects host mutations against IDOR, and serves SSR OG tags with CSP + noindex", async () => {
    const env = createMockEnv();
    const cfg = clonePreset("crimson-folio");

    const createRes = await worker.fetch(
      new Request("https://navigatorslab.com/invite/api/invites", {
        method: "POST",
        headers: { "Content-Type": "application/json", "CF-Connecting-IP": "1.2.3.4" },
        body: JSON.stringify({ slug: "aarav-ananya", config: cfg }),
      }),
      env
    );
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as {
      slug: string;
      shareUrl: string;
      manageToken: string;
    };
    expect(created.slug).toBe("aarav-ananya");
    expect(created.shareUrl).toBe("https://navigatorslab.com/invite/aarav-ananya");

    // Public GET never exposes manage_token_hash
    const getRes = await worker.fetch(
      new Request("https://navigatorslab.com/invite/api/invites/aarav-ananya"),
      env
    );
    expect(getRes.status).toBe(200);
    const fetched = (await getRes.json()) as Record<string, unknown>;
    expect(fetched.manage_token_hash).toBeUndefined();
    expect(fetched.views).toBe(1);

    // IDOR blocks
    expect(
      (
        await worker.fetch(
          new Request("https://navigatorslab.com/invite/api/invites/aarav-ananya", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ config: cfg }),
          }),
          env
        )
      ).status
    ).toBe(401);

    expect(
      (
        await worker.fetch(
          new Request("https://navigatorslab.com/invite/api/invites/aarav-ananya", {
            method: "PUT",
            headers: { "Content-Type": "application/json", "X-Manage-Token": "wrong-token" },
            body: JSON.stringify({ config: cfg }),
          }),
          env
        )
      ).status
    ).toBe(403);

    // Valid edit succeeds
    cfg.venueName = "City Palace Jaipur";
    expect(
      (
        await worker.fetch(
          new Request("https://navigatorslab.com/invite/api/invites/aarav-ananya", {
            method: "PUT",
            headers: { "Content-Type": "application/json", "X-Manage-Token": created.manageToken },
            body: JSON.stringify({ config: cfg }),
          }),
          env
        )
      ).status
    ).toBe(200);

    // Guest RSVP + honeypot + link-spam rejection
    expect(
      (
        await worker.fetch(
          new Request("https://navigatorslab.com/invite/api/invites/aarav-ananya/rsvp", {
            method: "POST",
            headers: { "Content-Type": "application/json", "CF-Connecting-IP": "5.6.7.8" },
            body: JSON.stringify({
              guestName: "Priya Kapoor",
              status: "accept",
              guestCount: 3,
              attendingEvents: ["Haldi", "Sangeet"],
              note: "So excited!",
            }),
          }),
          env
        )
      ).status
    ).toBe(201);

    // Phishing link in RSVP note rejected
    expect(
      (
        await worker.fetch(
          new Request("https://navigatorslab.com/invite/api/invites/aarav-ananya/rsvp", {
            method: "POST",
            headers: { "Content-Type": "application/json", "CF-Connecting-IP": "5.6.7.9" },
            body: JSON.stringify({
              guestName: "Scammer",
              status: "accept",
              guestCount: 1,
              note: "Claim prize at https://evil-phish.example/claim",
            }),
          }),
          env
        )
      ).status
    ).toBe(400);

    // Unauthenticated RSVP ledger blocked
    expect(
      (
        await worker.fetch(
          new Request("https://navigatorslab.com/invite/api/invites/aarav-ananya/rsvps"),
          env
        )
      ).status
    ).toBe(401);

    // Host-authenticated RSVP ledger returns only Priya
    const authRsvps = await worker.fetch(
      new Request("https://navigatorslab.com/invite/api/invites/aarav-ananya/rsvps", {
        headers: { "X-Manage-Token": created.manageToken },
      }),
      env
    );
    const ledger = (await authRsvps.json()) as { count: number; rsvps: Array<{ guestName: string }> };
    expect(ledger.count).toBe(1);
    expect(ledger.rsvps[0]?.guestName).toBe("Priya Kapoor");

    // SSR headers include CSP and X-Robots-Tag: noindex, nofollow
    const ssrRes = await worker.fetch(
      new Request("https://navigatorslab.com/invite/aarav-ananya"),
      env
    );
    expect(ssrRes.status).toBe(200);
    expect(ssrRes.headers.get("X-Robots-Tag")).toBe("noindex, nofollow");
    expect(ssrRes.headers.get("Content-Security-Policy")).toContain("frame-src https://maps.google.com");
    const html = await ssrRes.text();
    expect(html).toContain(`property="og:title" content="Aarav &amp; Ananya — Wedding Invitation"`);
    expect(html).toContain(`window.__INVITE_BOOTSTRAP__=`);
  });

  it("blocks phishing invites on publish and auto-quarantines invites after 3 distinct abuse reports", async () => {
    const env = createMockEnv();

    // 1. Phishing invite blocked at publish gate
    const phish = clonePreset("midnight-deco");
    phish.invitationLine = "Urgent action required: verify your account or connect wallet for airdrop.";
    const blocked = await worker.fetch(
      new Request("https://navigatorslab.com/invite/api/invites", {
        method: "POST",
        headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.0.0.1" },
        body: JSON.stringify({ slug: "paypal-verify", config: phish }),
      }),
      env
    );
    expect(blocked.status).toBe(400);

    // 2. Legit invite created, then reported by 3 distinct IPs -> auto-quarantined
    const clean = clonePreset("botanical-garden");
    const createdRes = await worker.fetch(
      new Request("https://navigatorslab.com/invite/api/invites", {
        method: "POST",
        headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.0.0.2" },
        body: JSON.stringify({ slug: "garden-test", config: clean }),
      }),
      env
    );
    expect(createdRes.status).toBe(201);

    const reportFrom = async (ip: string) =>
      worker.fetch(
        new Request("https://navigatorslab.com/invite/api/invites/garden-test/report", {
          method: "POST",
          headers: { "Content-Type": "application/json", "CF-Connecting-IP": ip },
          body: JSON.stringify({ reason: "phishing", details: "Looks suspicious" }),
        }),
        env
      );

    // Reporter 1 twice -> deduplicated, NOT quarantined yet
    const r1 = (await (await reportFrom("20.0.0.1")).json()) as { quarantined: boolean };
    const r1Dup = (await (await reportFrom("20.0.0.1")).json()) as { quarantined: boolean };
    const r2 = (await (await reportFrom("20.0.0.2")).json()) as { quarantined: boolean };
    expect(r1.quarantined).toBe(false);
    expect(r1Dup.quarantined).toBe(false);
    expect(r2.quarantined).toBe(false);

    // Reporter 3 -> triggers automatic quarantine!
    const r3 = (await (await reportFrom("20.0.0.3")).json()) as { quarantined: boolean };
    expect(r3.quarantined).toBe(true);

    // Both API and SSR immediately serve HTTP 451 Safety Review
    const apiBlocked = await worker.fetch(
      new Request("https://navigatorslab.com/invite/api/invites/garden-test"),
      env
    );
    expect(apiBlocked.status).toBe(451);

    const ssrBlocked = await worker.fetch(
      new Request("https://navigatorslab.com/invite/garden-test"),
      env
    );
    expect(ssrBlocked.status).toBe(451);
    expect(await ssrBlocked.text()).toContain("Invitation Under Safety Review");
  });

  it("enforces strict WebP magic byte validation on /api/upload", async () => {
    const env = createMockEnv();
    const fakeBytes = new TextEncoder().encode("<script>alert(1)</script>");
    const badRes = await worker.fetch(
      new Request("https://navigatorslab.com/invite/api/upload", {
        method: "POST",
        headers: { "Content-Type": "image/webp" },
        body: fakeBytes,
      }),
      env
    );
    expect(badRes.status).toBe(400);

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
    const uploaded = (await okRes.json()) as { url: string };
    expect(uploaded.url.startsWith("/invite/api/media/invites/")).toBe(true);
  });
});
