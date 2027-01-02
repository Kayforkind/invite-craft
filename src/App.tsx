import React, { Suspense, lazy, useEffect, useState } from "react";
import {
  inviteConfigSchema,
  type AbuseReportInput,
  type BlessingRecord,
  type BlessingSubmission,
  type EventItem,
  type GuestPhotoRecord,
  type InviteConfig,
  type LockedInviteSummary,
  type RsvpRecord,
  type RsvpSubmission,
} from "../shared/schema";
import { verifyPinOffline } from "../shared/pinCrypto";
import { decodeConfigFromHash } from "../shared/urlCodec";
import { ForgotPinModal } from "./components/ForgotPinModal";
import { InvitePinGate } from "./components/InvitePinGate";
import { NlRegistrationModal } from "./components/NlRegistrationModal";
import { InviteRenderer } from "./engine/InviteRenderer";
import { apiUrl } from "./lib/apiBase";
import { initNlTelemetrySession, isNlRegistered, trackNlEvent } from "./lib/nlTelemetry";
import "./styles/invite.css";

const StudioApp = lazy(() =>
  import("./studio/StudioApp").then((m) => ({ default: m.StudioApp }))
);

const GalleryPage = lazy(() =>
  import("./pages/GalleryPage").then((m) => ({ default: m.GalleryPage }))
);

const PlannerBoardPage = lazy(() =>
  import("./components/PlannerBoardPage").then((m) => ({ default: m.PlannerBoardPage }))
);

declare global {
  interface Window {
    __INVITE_BOOTSTRAP__?: {
      slug: string;
      config: InviteConfig;
    };
    __INVITE_LOCKED__?: LockedInviteSummary;
  }
}

interface RouteState {
  mode: "studio" | "gallery" | "planner" | "guest-hosted" | "guest-hash";
  slug?: string;
  plannerToken?: string;
  initialConfig?: InviteConfig;
  initialLocked?: LockedInviteSummary;
}

function buildOfflineLockedSummary(config: InviteConfig): LockedInviteSummary {
  return {
    locked: true,
    slug: "offline-invite",
    themeId: config.themeId,
    coverStyle: config.coverStyle,
    layoutTarget: config.layoutTarget,
    monogram: config.monogram || "✦",
    occasion: config.occasion,
    headline: config.headline,
    coverSubtitle: config.coverSubtitle,
    pinHint: config.accessControl.invitePinHint || "",
    hasRecoveryPassphrase: false,
    recoveryHint: "",
    eventPinCount: config.events.filter((e) => e.pinEnabled && (e.pinHash || e.pin)).length,
  };
}

function resolveRoute(): RouteState {
  if (typeof window === "undefined") {
    return { mode: "studio" };
  }

  const params = new URLSearchParams(window.location.search);
  const plannerToken = (params.get("planner") || "").trim();
  const querySlug = params.get("slug");
  const pathMatch = /^\/(?:invite|i)\/([a-z0-9-]{3,48})\/?$/.exec(window.location.pathname);
  const resolvedSlug =
    window.__INVITE_LOCKED__?.slug ||
    window.__INVITE_BOOTSTRAP__?.slug ||
    (querySlug && /^[a-z0-9-]{3,48}$/.test(querySlug) ? querySlug : undefined) ||
    (pathMatch?.[1] &&
    pathMatch[1] !== "studio" &&
    pathMatch[1] !== "create" &&
    pathMatch[1] !== "gallery"
      ? pathMatch[1]
      : undefined);

  // 0. Check read-only Caterer / Event Planner live board (?planner=<token>)
  if (plannerToken && resolvedSlug) {
    return {
      mode: "planner",
      slug: resolvedSlug,
      plannerToken,
    };
  }

  // 1a. Check Worker SSR PIN-locked state (zero sensitive fields shipped before unlock!)
  if (window.__INVITE_LOCKED__?.locked && window.__INVITE_LOCKED__.slug) {
    return {
      mode: "guest-hosted",
      slug: window.__INVITE_LOCKED__.slug,
      initialLocked: window.__INVITE_LOCKED__,
    };
  }

  // 1b. Check Worker SSR open bootstrap (0ms First Paint for /invite/<slug>)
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
  if (querySlug && /^[a-z0-9-]{3,48}$/.test(querySlug)) {
    return { mode: "guest-hosted", slug: querySlug };
  }

  if (/^\/(?:invite\/)?gallery\/?$/.test(window.location.pathname)) {
    return { mode: "gallery" };
  }

  if (
    pathMatch?.[1] &&
    pathMatch[1] !== "studio" &&
    pathMatch[1] !== "create" &&
    pathMatch[1] !== "gallery"
  ) {
    return { mode: "guest-hosted", slug: pathMatch[1] };
  }

  return { mode: "studio" };
}

export const App: React.FC = () => {
  const [route] = useState<RouteState>(resolveRoute);
  const [guestConfig, setGuestConfig] = useState<InviteConfig | null>(route.initialConfig ?? null);
  const [lockedSummary, setLockedSummary] = useState<LockedInviteSummary | null>(
    route.initialLocked ?? null
  );
  const [offlineUnlocked, setOfflineUnlocked] = useState<boolean>(false);
  const [unlockToken, setUnlockToken] = useState<string>("");
  const [blessings, setBlessings] = useState<BlessingRecord[]>([]);
  const [guestPhotos, setGuestPhotos] = useState<GuestPhotoRecord[]>([]);
  const [forgotModalOpen, setForgotModalOpen] = useState<boolean>(false);
  const [viewerRegPromptVisible, setViewerRegPromptVisible] = useState<boolean>(false);
  const [viewerRegModalOpen, setViewerRegModalOpen] = useState<boolean>(false);
  const [viewerRegDismissed, setViewerRegDismissed] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(
    route.mode === "guest-hosted" && !route.initialConfig && !route.initialLocked
  );
  const [error, setError] = useState<string | null>(null);

  // Start NavigatorsLab first-party telemetry session for guest invites & public gallery
  useEffect(() => {
    if (route.mode === "studio") return;
    return initNlTelemetrySession(
      route.mode === "gallery" ? "invite-gallery" : "invite-viewer",
      route.slug
    );
  }, [route.mode, route.slug]);

  // Soft Viewer Registration Prompt: zero wall initially; after 4 minutes (240s) of visible
  // interactive engagement on a guest invite, gently invite unregistered viewers to join free.
  useEffect(() => {
    if (
      (route.mode !== "guest-hosted" && route.mode !== "guest-hash") ||
      !guestConfig ||
      viewerRegDismissed ||
      isNlRegistered()
    ) {
      return;
    }
    const params = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
    const qaSec = params?.get("viewer_prompt_sec");
    const targetSec =
      qaSec && /^\d{1,3}$/.test(qaSec) ? Math.max(2, Number.parseInt(qaSec, 10)) : 240;

    let engagedSec = 0;
    const id = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      engagedSec += 1;
      if (engagedSec >= targetSec) {
        window.clearInterval(id);
        if (!isNlRegistered()) {
          setViewerRegPromptVisible(true);
          trackNlEvent("gate_voluntary", {
            section: "invite-viewer-4m",
            target: "soft_banner_shown",
            slug: route.slug,
          });
        }
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [route.mode, route.slug, guestConfig, viewerRegDismissed]);

  useEffect(() => {
    if (route.mode !== "guest-hosted" || !route.slug || route.initialConfig || route.initialLocked) {
      return;
    }
    let cancelled = false;
    setLoading(true);
    fetch(apiUrl(`/invites/${encodeURIComponent(route.slug)}`))
      .then(async (res) => {
        if (!res.ok) {
          if (res.status === 451) {
            throw new Error("This invitation is currently under safety review.");
          }
          if (res.status === 410) {
            throw new Error("This celebration has ended and its invitation was archived for privacy.");
          }
          throw new Error(
            res.status === 404
              ? "This invitation link could not be found."
              : "Unable to load invitation."
          );
        }
        const data = (await res.json()) as {
          locked?: boolean;
          summary?: LockedInviteSummary;
          config?: unknown;
        };
        if (data.locked && data.summary) {
          if (!cancelled) {
            setLockedSummary(data.summary);
            setError(null);
          }
          return;
        }
        const parsed = inviteConfigSchema.safeParse(data.config);
        if (!parsed.success) {
          throw new Error("Invitation data format was invalid.");
        }
        if (!cancelled) {
          setGuestConfig(parsed.data);
          setLockedSummary(null);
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

  // Load visible Blessings Wall once hosted invitation is unlocked/ready
  useEffect(() => {
    if (route.mode !== "guest-hosted" || !route.slug || !guestConfig?.blessingsEnabled) {
      return;
    }
    let cancelled = false;
    const headers: Record<string, string> = {};
    if (unlockToken) headers["X-Unlock-Token"] = unlockToken;
    fetch(apiUrl(`/invites/${encodeURIComponent(route.slug)}/blessings`), { headers })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { blessings?: BlessingRecord[] } | null) => {
        if (!cancelled && data?.blessings) {
          setBlessings(data.blessings);
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [route.mode, route.slug, guestConfig?.blessingsEnabled, unlockToken]);

  // Load approved Guest Photo Keepsakes once hosted invitation is unlocked/ready
  useEffect(() => {
    if (route.mode !== "guest-hosted" || !route.slug || !guestConfig?.guestPhotosEnabled) {
      return;
    }
    let cancelled = false;
    const headers: Record<string, string> = {};
    if (unlockToken) headers["X-Unlock-Token"] = unlockToken;
    fetch(apiUrl(`/invites/${encodeURIComponent(route.slug)}/photos`), { headers })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { photos?: GuestPhotoRecord[] } | null) => {
        if (!cancelled && data?.photos) {
          setGuestPhotos(data.photos);
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [route.mode, route.slug, guestConfig?.guestPhotosEnabled, unlockToken]);

  if (route.mode === "planner" && route.slug && route.plannerToken) {
    return (
      <Suspense
        fallback={
          <div
            style={{
              minHeight: "100vh",
              display: "grid",
              placeItems: "center",
              background: "#f1f5f9",
              color: "#0f172a",
              fontFamily: "Inter, system-ui, sans-serif",
            }}
          >
            Loading Caterer &amp; Event Planner Board…
          </div>
        }
      >
        <PlannerBoardPage slug={route.slug} plannerToken={route.plannerToken} />
      </Suspense>
    );
  }

  if (route.mode === "gallery") {
    return (
      <Suspense
        fallback={
          <div
            style={{
              minHeight: "100vh",
              display: "grid",
              placeItems: "center",
              background: "#f4f6f9",
              color: "#0f172a",
              fontFamily: "Inter, system-ui, sans-serif",
            }}
          >
            Loading 40 Luxury Examples Gallery…
          </div>
        }
      >
        <GalleryPage />
      </Suspense>
    );
  }

  if (route.mode === "studio") {
    return (
      <Suspense
        fallback={
          <div
            style={{
              minHeight: "100vh",
              display: "grid",
              placeItems: "center",
              background: "#f4f6f9",
              color: "#0f172a",
              fontFamily: "Inter, system-ui, sans-serif",
              fontSize: "0.95rem",
            }}
          >
            Loading InviteCraft Studio…
          </div>
        }
      >
        <StudioApp />
      </Suspense>
    );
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

  // Hosted PIN-Locked Invitation Gate (Server-side redacted until PIN verified!)
  if (route.mode === "guest-hosted" && route.slug && lockedSummary && !guestConfig) {
    const handleHostedUnlock = async (pin: string) => {
      const res = await fetch(apiUrl(`/invites/${encodeURIComponent(route.slug!)}/unlock`), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        unlocked?: boolean;
        unlockToken?: string;
        config?: unknown;
        error?: string;
      };
      if (!res.ok || !body.unlocked || !body.config) {
        return { ok: false, error: body.error || "Incorrect invitation PIN." };
      }
      const parsed = inviteConfigSchema.safeParse(body.config);
      if (!parsed.success) {
        return { ok: false, error: "Could not load unlocked invitation." };
      }
      setUnlockToken(body.unlockToken || "");
      setGuestConfig(parsed.data);
      setLockedSummary(null);
      return { ok: true };
    };

    return (
      <>
        <InvitePinGate
          summary={lockedSummary}
          onUnlock={handleHostedUnlock}
          onForgotPin={() => setForgotModalOpen(true)}
        />
        <ForgotPinModal
          open={forgotModalOpen}
          initialSlug={route.slug}
          recoveryHint={lockedSummary.recoveryHint}
          onClose={() => setForgotModalOpen(false)}
          onPinsUpdated={({ invitePinEnabled }) => {
            if (!invitePinEnabled) {
              // Reload directly if host removed PIN lock
              window.location.reload();
            }
          }}
        />
      </>
    );
  }

  // Zero-Backend `#d=` Offline Hash PIN Gate
  if (
    route.mode === "guest-hash" &&
    guestConfig &&
    guestConfig.accessControl.invitePinEnabled &&
    guestConfig.accessControl.invitePinHash &&
    !offlineUnlocked
  ) {
    const offlineSummary = buildOfflineLockedSummary(guestConfig);
    return (
      <InvitePinGate
        summary={offlineSummary}
        onUnlock={async (pin) => {
          const ok = verifyPinOffline(pin, guestConfig.accessControl.invitePinHash);
          if (!ok) {
            return { ok: false, error: "Incorrect invitation PIN." };
          }
          setOfflineUnlocked(true);
          return { ok: true };
        }}
      />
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

  const handleUnlockHostedEvent =
    route.mode === "guest-hosted" && route.slug
      ? async (
          eventId: string,
          pin: string
        ): Promise<{ ok: boolean; event?: EventItem; error?: string }> => {
          const headers: Record<string, string> = { "Content-Type": "application/json" };
          if (unlockToken) {
            headers["X-Unlock-Token"] = unlockToken;
          }
          const res = await fetch(
            apiUrl(
              `/invites/${encodeURIComponent(route.slug!)}/events/${encodeURIComponent(eventId)}/unlock`
            ),
            {
              method: "POST",
              headers,
              body: JSON.stringify({ pin }),
            }
          );
          const body = (await res.json().catch(() => ({}))) as {
            unlocked?: boolean;
            event?: EventItem;
            error?: string;
          };
          if (!res.ok || !body.unlocked || !body.event) {
            return { ok: false, error: body.error || "Incorrect event PIN." };
          }
          setGuestConfig((prev) =>
            prev
              ? {
                  ...prev,
                  events: prev.events.map((ev) =>
                    ev.id === eventId ? { ...body.event!, isLocked: false } : ev
                  ),
                }
              : prev
          );
          return { ok: true, event: body.event };
        }
      : undefined;

  const handleHostedRsvp =
    route.mode === "guest-hosted" && route.slug
      ? async (payload: RsvpSubmission) => {
          const headers: Record<string, string> = { "Content-Type": "application/json" };
          if (unlockToken) {
            headers["X-Unlock-Token"] = unlockToken;
          }
          const res = await fetch(apiUrl(`/invites/${encodeURIComponent(route.slug!)}/rsvp`), {
            method: "POST",
            headers,
            body: JSON.stringify(payload),
          });
          const body = (await res.json().catch(() => ({}))) as {
            message?: string;
            error?: string;
            rsvpEditToken?: string;
            checkInCode?: string;
          };
          if (!res.ok) {
            return {
              ok: false,
              message: body.error || "Could not record your RSVP right now.",
            };
          }
          return {
            ok: true,
            rsvpEditToken: body.rsvpEditToken,
            checkInCode: body.checkInCode,
            message:
              body.message ||
              `Thank you, ${payload.guestName}! Your RSVP has been delivered to the hosts.`,
          };
        }
      : undefined;

  const handleLookupHostedRsvp =
    route.mode === "guest-hosted" && route.slug
      ? async (editToken: string) => {
          const headers: Record<string, string> = {};
          if (unlockToken) headers["X-Unlock-Token"] = unlockToken;
          const res = await fetch(
            apiUrl(
              `/invites/${encodeURIComponent(route.slug!)}/rsvp-lookup?token=${encodeURIComponent(editToken)}`
            ),
            { headers }
          );
          if (!res.ok) return { ok: false };
          const body = (await res.json().catch(() => ({}))) as {
            ok?: boolean;
            rsvp?: RsvpRecord;
            checkInCode?: string;
          };
          return {
            ok: Boolean(body.ok && body.rsvp),
            rsvp: body.rsvp,
            checkInCode: body.checkInCode,
          };
        }
      : undefined;

  const handleSubmitGuestPhoto =
    route.mode === "guest-hosted" && route.slug
      ? async (payload: { blob: Blob; authorName: string; caption: string }) => {
          const headers: Record<string, string> = {
            "Content-Type": "image/webp",
            "X-Author-Name": encodeURIComponent(payload.authorName),
            "X-Photo-Caption": encodeURIComponent(payload.caption),
          };
          if (unlockToken) headers["X-Unlock-Token"] = unlockToken;
          const res = await fetch(apiUrl(`/invites/${encodeURIComponent(route.slug!)}/photos`), {
            method: "POST",
            headers,
            body: payload.blob,
          });
          const body = (await res.json().catch(() => ({}))) as {
            ok?: boolean;
            photo?: GuestPhotoRecord;
            message?: string;
            error?: string;
          };
          if (!res.ok || !body.ok) {
            return { ok: false, error: body.error || "Could not upload photo right now." };
          }
          return { ok: true, photo: body.photo, message: body.message };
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

  const handleSubmitBlessing =
    route.mode === "guest-hosted" && route.slug
      ? async (payload: BlessingSubmission) => {
          const headers: Record<string, string> = { "Content-Type": "application/json" };
          if (unlockToken) {
            headers["X-Unlock-Token"] = unlockToken;
          }
          const res = await fetch(
            apiUrl(`/invites/${encodeURIComponent(route.slug!)}/blessings`),
            {
              method: "POST",
              headers,
              body: JSON.stringify(payload),
            }
          );
          const body = (await res.json().catch(() => ({}))) as {
            ok?: boolean;
            blessing?: BlessingRecord;
            error?: string;
          };
          if (!res.ok || !body.ok) {
            return { ok: false, error: body.error || "Could not post blessing right now." };
          }
          return { ok: true, blessing: body.blessing };
        }
      : undefined;

  return (
    <>
      <InviteRenderer
        config={guestConfig}
        slug={route.slug}
        shareUrl={typeof window !== "undefined" ? window.location.href : undefined}
        onUnlockEvent={handleUnlockHostedEvent}
        onSubmitRsvp={handleHostedRsvp}
        onLookupRsvp={handleLookupHostedRsvp}
        onReportAbuse={handleReportAbuse}
        blessings={blessings}
        onSubmitBlessing={handleSubmitBlessing}
        guestPhotos={guestPhotos}
        onSubmitGuestPhoto={handleSubmitGuestPhoto}
        onOpenForgotPin={route.mode === "guest-hosted" ? () => setForgotModalOpen(true) : undefined}
      />
      {route.mode === "guest-hosted" && route.slug && (
        <ForgotPinModal
          open={forgotModalOpen}
          initialSlug={route.slug}
          recoveryHint={guestConfig.accessControl.recoveryHint}
          onClose={() => setForgotModalOpen(false)}
        />
      )}

      {/* Non-blocking 4-Minute Soft Registration Prompt for Engaged Viewers */}
      {viewerRegPromptVisible && !viewerRegDismissed && !viewerRegModalOpen && (
        <aside
          className="ic-viewer-reg-banner"
          role="dialog"
          aria-label="Create your own interactive invitation"
        >
          <strong>Loved this interactive invitation?</strong>
          <p>
            Join NavigatorsLab free to craft your own luxury multi-faith or celebration invite with
            Google Lyria music &amp; interactive rituals.
          </p>
          <div className="ic-viewer-reg-actions">
            <button
              type="button"
              className="ic-viewer-reg-cta"
              onClick={() => {
                setViewerRegPromptVisible(false);
                setViewerRegModalOpen(true);
              }}
            >
              Register Free
            </button>
            <button
              type="button"
              className="ic-viewer-reg-dismiss"
              onClick={() => {
                setViewerRegPromptVisible(false);
                setViewerRegDismissed(true);
              }}
            >
              Maybe Later
            </button>
          </div>
        </aside>
      )}

      <NlRegistrationModal
        open={viewerRegModalOpen}
        mode="viewer"
        slug={route.slug}
        onClose={() => {
          setViewerRegModalOpen(false);
          setViewerRegDismissed(true);
        }}
        onRegistered={() => {
          setViewerRegModalOpen(false);
          setViewerRegPromptVisible(false);
          setViewerRegDismissed(true);
        }}
      />
    </>
  );
};
