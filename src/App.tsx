import React, { useEffect, useState } from "react";
import {
  inviteConfigSchema,
  type AbuseReportInput,
  type InviteConfig,
  type RsvpSubmission,
} from "../shared/schema";
import { decodeConfigFromHash } from "../shared/urlCodec";
import { InviteRenderer } from "./engine/InviteRenderer";
import { StudioApp } from "./studio/StudioApp";
import { apiUrl } from "./lib/apiBase";

declare global {
  interface Window {
    __INVITE_BOOTSTRAP__?: {
      slug: string;
      config: InviteConfig;
    };
  }
}

interface RouteState {
  mode: "studio" | "guest-hosted" | "guest-hash";
  slug?: string;
  initialConfig?: InviteConfig;
}

function resolveRoute(): RouteState {
  if (typeof window === "undefined") {
    return { mode: "studio" };
  }

  // 1. Check Worker SSR bootstrap (0ms First Paint for /invite/<slug>)
  if (window.__INVITE_BOOTSTRAP__?.slug && window.__INVITE_BOOTSTRAP__.config) {
    const parsed = inviteConfigSchema.safeParse(window.__INVITE_BOOTSTRAP__.config);
    if (parsed.success) {
      return {
        mode: "guest-hosted",
        slug: window.__INVITE_BOOTSTRAP__.slug,
        initialConfig: parsed.data,
      };
    }
  }

  // 2. Check zero-backend URL hash (#d=...)
  if (window.location.hash.includes("d=")) {
    const decoded = decodeConfigFromHash(window.location.hash);
    if (decoded) {
      return {
        mode: "guest-hash",
        initialConfig: decoded,
      };
    }
  }

  // 3. Check clean URL path /invite/<slug> or /i/<slug> or ?slug=<slug>
  const params = new URLSearchParams(window.location.search);
  const querySlug = params.get("slug");
  if (querySlug && /^[a-z0-9-]{3,48}$/.test(querySlug)) {
    return { mode: "guest-hosted", slug: querySlug };
  }

  const pathMatch = /^\/(?:invite|i)\/([a-z0-9-]{3,48})\/?$/.exec(window.location.pathname);
  if (pathMatch?.[1] && pathMatch[1] !== "studio" && pathMatch[1] !== "create") {
    return { mode: "guest-hosted", slug: pathMatch[1] };
  }

  return { mode: "studio" };
}

export const App: React.FC = () => {
  const [route] = useState<RouteState>(resolveRoute);
  const [guestConfig, setGuestConfig] = useState<InviteConfig | null>(route.initialConfig ?? null);
  const [loading, setLoading] = useState<boolean>(
    route.mode === "guest-hosted" && !route.initialConfig
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (route.mode !== "guest-hosted" || !route.slug || route.initialConfig) return;
    let cancelled = false;
    setLoading(true);
    fetch(apiUrl(`/invites/${encodeURIComponent(route.slug)}`))
      .then(async (res) => {
        if (!res.ok) {
          throw new Error(res.status === 404 ? "This invitation link could not be found." : "Unable to load invitation.");
        }
        const data = (await res.json()) as { config: unknown };
        const parsed = inviteConfigSchema.safeParse(data.config);
        if (!parsed.success) {
          throw new Error("Invitation data format was invalid.");
        }
        if (!cancelled) {
          setGuestConfig(parsed.data);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Could not load invitation.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [route]);

  if (route.mode === "studio") {
    return <StudioApp />;
  }

  if (loading) {
    return (
      <div
        style={{
          minHeight: "100vh",
          display: "grid",
          placeItems: "center",
          background: "#FBF5F0",
          color: "#6B1226",
          fontFamily: "'Cormorant Garamond', Georgia, serif",
          fontSize: "1.4rem",
        }}
      >
        Unsealing your invitation…
      </div>
    );
  }

  if (error || !guestConfig) {
    return (
      <div
        style={{
          minHeight: "100vh",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: "12px",
          padding: "24px",
          textAlign: "center",
          background: "#f8fafc",
          color: "#0f172a",
        }}
      >
        <h1 style={{ margin: 0, fontSize: "1.4rem" }}>Invitation Not Found</h1>
        <p style={{ margin: 0, color: "#475569", maxWidth: "420px" }}>
          {error || "This link may have expired or been mistyped."}
        </p>
        <a
          href="/invite/"
          style={{
            padding: "10px 18px",
            borderRadius: "10px",
            background: "#0f172a",
            color: "#ffffff",
            textDecoration: "none",
            fontWeight: 600,
            fontSize: "0.86rem",
          }}
        >
          Create Your Own Interactive Invite →
        </a>
      </div>
    );
  }

  const handleHostedRsvp =
    route.mode === "guest-hosted" && route.slug
      ? async (payload: RsvpSubmission) => {
          const res = await fetch(apiUrl(`/invites/${encodeURIComponent(route.slug!)}/rsvp`), {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          });
          const body = (await res.json().catch(() => ({}))) as { message?: string; error?: string };
          if (!res.ok) {
            return {
              ok: false,
              message: body.error || "Could not record your RSVP right now.",
            };
          }
          return {
            ok: true,
            message:
              body.message ||
              `Thank you, ${payload.guestName}! Your RSVP has been delivered to the hosts.`,
          };
        }
      : undefined;

  const handleReportAbuse =
    route.mode === "guest-hosted" && route.slug
      ? async (payload: AbuseReportInput) => {
          const res = await fetch(apiUrl(`/invites/${encodeURIComponent(route.slug!)}/report`), {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          });
          const body = (await res.json().catch(() => ({}))) as { message?: string; error?: string };
          return {
            ok: res.ok,
            message:
              body.message ||
              body.error ||
              "Thank you. This report has been logged for safety review.",
          };
        }
      : undefined;

  return (
    <InviteRenderer
      config={guestConfig}
      shareUrl={typeof window !== "undefined" ? window.location.href : undefined}
      onSubmitRsvp={handleHostedRsvp}
      onReportAbuse={handleReportAbuse}
    />
  );
};
