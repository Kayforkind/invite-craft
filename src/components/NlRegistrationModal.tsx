import React, { useEffect, useRef, useState } from "react";
import {
  Check,
  Eye,
  EyeOff,
  LogIn,
  ShieldCheck,
  Sparkles,
  UserPlus,
  X,
} from "lucide-react";
import type { CreatorProfilePublic, CreatorSavedItem } from "../../shared/schema";
import {
  loginCreatorProfile,
  signupCreatorProfile,
} from "../lib/creatorProfileClient";
import {
  getOrCreateVisitorId,
  saveLocalRegistration,
  trackNlEvent,
  type RegisteredUserInfo,
} from "../lib/nlTelemetry";
import { apiUrl } from "../lib/apiBase";

const NL_TURNSTILE_SITEKEY = "0x4AAAAAAGdpu9fJiCRqYF5K";
const NL_SUBSCRIBE_URL = "https://insights.navigatorslab.com/api/subscribe";

declare global {
  interface Window {
    turnstile?: {
      render: (
        el: HTMLElement,
        opts: Record<string, unknown>
      ) => string;
      reset: (id?: string) => void;
      remove?: (id: string) => void;
    };
  }
}

export interface NlRegistrationModalProps {
  open: boolean;
  mode: "creator" | "viewer";
  initialTab?: "signup" | "login";
  actionLabel?: string;
  slug?: string;
  onClose: () => void;
  onRegistered: (user: RegisteredUserInfo) => void;
  onProfileAuthenticated?: (
    profile: CreatorProfilePublic,
    items: CreatorSavedItem[]
  ) => void;
}

function isNavigatorsProdDomain(): boolean {
  if (typeof window === "undefined") return false;
  const h = window.location.hostname.toLowerCase();
  return h === "navigatorslab.com" || h.endsWith(".navigatorslab.com");
}

export const NlRegistrationModal: React.FC<NlRegistrationModalProps> = ({
  open,
  mode,
  initialTab = "signup",
  actionLabel = "publish & save your invitation",
  slug,
  onClose,
  onRegistered,
  onProfileAuthenticated,
}) => {
  const [authTab, setAuthTab] = useState<"signup" | "login">(initialTab);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [location, setLocation] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tsToken, setTsToken] = useState("");
  const tsSlotRef = useRef<HTMLDivElement | null>(null);
  const tsWidgetIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (open) {
      setAuthTab(mode === "viewer" ? "signup" : initialTab);
      setError(null);
    }
  }, [open, initialTab, mode]);

  useEffect(() => {
    if (!open) return;
    trackNlEvent(mode === "creator" ? "gate_required" : "gate_voluntary", {
      section: `invite-${mode}-gate`,
      target: actionLabel,
      slug,
    });

    if (!isNavigatorsProdDomain()) return;

    let cancelled = false;
    const mountWidget = () => {
      if (cancelled || !tsSlotRef.current || !window.turnstile || tsWidgetIdRef.current) return;
      tsWidgetIdRef.current = window.turnstile.render(tsSlotRef.current, {
        sitekey: NL_TURNSTILE_SITEKEY,
        action: "subscribe",
        appearance: "interaction-only",
        execution: "render",
        "refresh-expired": "auto",
        callback: (tok: string) => setTsToken(tok),
        "expired-callback": () => setTsToken(""),
        "error-callback": () => setTsToken(""),
      });
    };

    if (window.turnstile) {
      mountWidget();
    } else {
      const existingScript = document.querySelector<HTMLScriptElement>(
        'script[src*="challenges.cloudflare.com/turnstile"]'
      );
      if (existingScript) {
        existingScript.addEventListener("load", mountWidget, { once: true });
      } else {
        const s = document.createElement("script");
        s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
        s.async = true;
        s.defer = true;
        s.onload = mountWidget;
        document.head.appendChild(s);
      }
    }

    return () => {
      cancelled = true;
      if (tsWidgetIdRef.current && window.turnstile?.remove) {
        try {
          window.turnstile.remove(tsWidgetIdRef.current);
        } catch {
          // ignore
        }
      }
      tsWidgetIdRef.current = null;
    };
  }, [open, mode, actionLabel, slug]);

  if (!open) return null;

  const isCreatorMode = mode === "creator";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();
    const cleanLoc = location.trim();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
      setError("Please enter a valid email address.");
      return;
    }

    // 1. Creator Sign-In Flow
    if (isCreatorMode && authTab === "login") {
      if (!password) {
        setError("Please enter your password.");
        return;
      }
      setBusy(true);
      setError(null);
      try {
        const res = await loginCreatorProfile({ email: cleanEmail, password });
        if (!res.ok || !res.profile) {
          setError(res.error || "Invalid email or password.");
          setBusy(false);
          return;
        }
        onProfileAuthenticated?.(res.profile, res.items ?? []);
        onRegistered({
          email: res.profile.email,
          name: res.profile.name,
          location: res.profile.location || undefined,
          role: "creator",
          registeredAt: res.profile.createdAt,
        });
      } finally {
        setBusy(false);
      }
      return;
    }

    if (cleanName.length < 2) {
      setError("Please enter your name (at least 2 characters).");
      return;
    }

    // 2. Creator Free Profile Signup Flow (PBKDF2 password + cloud vault + NavigatorsLab ecosystem)
    if (isCreatorMode) {
      if (password.length < 8) {
        setError("Choose a password of at least 8 characters to protect your saved items.");
        return;
      }
      setBusy(true);
      setError(null);
      try {
        const signupRes = await signupCreatorProfile({
          name: cleanName,
          email: cleanEmail,
          password,
          location: cleanLoc,
          source: "invite-craft-profile",
        });

        if (!signupRes.ok || !signupRes.profile) {
          setError(signupRes.error || "Could not create your profile right now.");
          setBusy(false);
          return;
        }

        // Fire central NavigatorsLab ecosystem subscription non-blocking on prod domain
        if (isNavigatorsProdDomain()) {
          void fetch(NL_SUBSCRIBE_URL, {
            method: "POST",
            mode: "cors",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              email: cleanEmail,
              name: cleanName,
              location: cleanLoc || undefined,
              source: "invite-craft-creator",
              tags: ["invite-craft", "creator", "profile"],
              turnstileToken: tsToken || undefined,
              marketingConsent: true,
            }),
          }).catch(() => undefined);
        }

        trackNlEvent("gate_converted", {
          section: "invite-creator-gate",
          target: "creator-profile",
          slug,
        });
        onProfileAuthenticated?.(signupRes.profile, signupRes.items ?? []);
        onRegistered({
          email: signupRes.profile.email,
          name: signupRes.profile.name,
          location: signupRes.profile.location || undefined,
          role: "creator",
          registeredAt: signupRes.profile.createdAt,
        });
      } finally {
        setBusy(false);
      }
      return;
    }

    // 3. Lightweight Viewer Soft Prompt (4.5-min guest prompt — no password needed)
    setBusy(true);
    setError(null);
    const vid = getOrCreateVisitorId();
    const source = "invite-craft-viewer";

    try {
      if (isNavigatorsProdDomain()) {
        const subRes = await fetch(NL_SUBSCRIBE_URL, {
          method: "POST",
          mode: "cors",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: cleanEmail,
            name: cleanName,
            location: cleanLoc || undefined,
            source,
            tags: ["invite-craft", "viewer"],
            turnstileToken: tsToken || undefined,
            marketingConsent: true,
          }),
        });
        const subData = (await subRes.json().catch(() => ({}))) as {
          ok?: boolean;
          error?: string;
        };
        if (!subRes.ok || !subData.ok) {
          if (window.turnstile && tsWidgetIdRef.current) {
            window.turnstile.reset(tsWidgetIdRef.current);
          }
          setError(
            subData.error ||
              "Could not verify registration right now. Please complete the quick check and retry."
          );
          setBusy(false);
          return;
        }
      }

      await fetch(apiUrl("/register"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: cleanEmail,
          name: cleanName,
          location: cleanLoc,
          role: "viewer",
          source,
          vid,
        }),
      }).catch(() => undefined);

      const user: RegisteredUserInfo = {
        email: cleanEmail,
        name: cleanName,
        location: cleanLoc || undefined,
        role: "viewer",
        registeredAt: new Date().toISOString(),
      };
      saveLocalRegistration(user);
      trackNlEvent("gate_converted", {
        section: "invite-viewer-gate",
        target: source,
        slug,
      });
      trackNlEvent("signup", {
        section: "invite-craft",
        target: source,
        slug,
      });
      onRegistered(user);
    } catch {
      setError("Network error while registering. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="st-modal-bg"
      style={{ zIndex: 120 }}
      role="dialog"
      aria-modal="true"
      aria-label="Free InviteCraft Creator Profile"
    >
      <div className="st-modal" style={{ maxWidth: "480px" }}>
        <div className="st-modal-head">
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            {authTab === "login" && isCreatorMode ? (
              <LogIn size={18} style={{ color: "var(--nl-accent, #059669)" }} />
            ) : (
              <UserPlus size={18} style={{ color: "var(--nl-accent, #059669)" }} />
            )}
            <h2 style={{ margin: 0, fontSize: "1.05rem" }}>
              {isCreatorMode
                ? authTab === "login"
                  ? "Sign In to Your Creator Profile"
                  : "Create Your Free Creator Profile"
                : "Create Your Own Interactive Invite"}
            </h2>
          </div>
          <button type="button" className="st-icon-btn" aria-label="Close" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        {isCreatorMode && (
          <div className="st-segmented" role="tablist" style={{ width: "100%", marginBottom: "12px" }}>
            <button
              type="button"
              role="tab"
              aria-selected={authTab === "signup"}
              className={`st-seg-btn ${authTab === "signup" ? "is-active is-active-mint" : ""}`}
              style={{ flex: 1, justifyContent: "center" }}
              onClick={() => {
                setAuthTab("signup");
                setError(null);
              }}
            >
              <UserPlus size={13} /> Create Free Profile
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={authTab === "login"}
              className={`st-seg-btn ${authTab === "login" ? "is-active" : ""}`}
              style={{ flex: 1, justifyContent: "center" }}
              onClick={() => {
                setAuthTab("login");
                setError(null);
              }}
            >
              <LogIn size={13} /> Sign In
            </button>
          </div>
        )}

        <p style={{ margin: "0 0 12px", fontSize: "0.84rem", color: "var(--nl-muted, #475569)", lineHeight: 1.5 }}>
          {isCreatorMode ? (
            authTab === "login" ? (
              <>
                Sign in to access your saved drafts, published invitations, bookmarked templates,
                and favorite Google Lyria soundtracks on any phone or desktop.
              </>
            ) : (
              <>
                Browsing &amp; customizing all 64 templates is completely free. Create your free{" "}
                <strong>InviteCraft Creator Profile</strong> to <strong>{actionLabel}</strong> and
                keep your preferences &amp; templates ready for future events.
              </>
            )
          ) : (
            <>
              Enjoying this interactive invitation? Register free with <strong>NavigatorsLab</strong>{" "}
              to craft your own wedding, anime, modern meeting, or announcement card in under 2 minutes.
            </>
          )}
        </p>

        {authTab === "signup" && (
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: "6px",
              marginBottom: "12px",
              fontSize: "0.72rem",
              color: "#059669",
              fontWeight: 600,
            }}
          >
            <span><Check size={12} style={{ display: "inline" }} /> Save Drafts &amp; Published Links</span>
            <span>· <Check size={12} style={{ display: "inline" }} /> 30 Themes &amp; 64 Templates</span>
            <span>· <Check size={12} style={{ display: "inline" }} /> 60 Google Lyria Tracks</span>
          </div>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} className="st-field-stack">
          {authTab === "signup" && (
            <label className="st-label">
              Your Name
              <input
                type="text"
                className="st-input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Sarah Khan"
                maxLength={80}
                required
              />
            </label>
          )}

          <label className="st-label">
            Email Address
            <input
              type="email"
              className="st-input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              maxLength={140}
              required
            />
          </label>

          {isCreatorMode && (
            <label className="st-label">
              {authTab === "login" ? "Password" : "Create Password (min 8 characters)"}
              <div style={{ display: "flex", gap: "6px" }}>
                <input
                  type={showPassword ? "text" : "password"}
                  className="st-input"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={authTab === "login" ? "Enter your password" : "At least 8 characters"}
                  minLength={authTab === "login" ? 1 : 8}
                  maxLength={128}
                  required
                />
                <button
                  type="button"
                  className="st-small-btn"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  onClick={() => setShowPassword((v) => !v)}
                >
                  {showPassword ? <EyeOff size={13} /> : <Eye size={13} />}
                </button>
              </div>
            </label>
          )}

          {authTab === "signup" && (
            <label className="st-label">
              City / Country (optional)
              <input
                type="text"
                className="st-input"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="e.g. Chicago, USA"
                maxLength={80}
              />
            </label>
          )}

          {/* Cloudflare Turnstile inline human check (renders only on navigatorslab.com) */}
          <div ref={tsSlotRef} style={{ minHeight: "6px" }} />

          {error && (
            <div className="st-safety-warn" role="alert">
              {error}
            </div>
          )}

          <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", marginTop: "4px" }}>
            <button type="button" className="st-small-btn" onClick={onClose}>
              {mode === "viewer" ? "Maybe Later" : "Back to Preview"}
            </button>
            <button type="submit" className="st-publish-btn" disabled={busy}>
              <Sparkles size={14} />
              {busy
                ? authTab === "login"
                  ? "Signing in..."
                  : "Creating profile..."
                : isCreatorMode
                ? authTab === "login"
                  ? "Sign In & Continue"
                  : "Create Free Profile"
                : "Join NavigatorsLab Free"}
            </button>
          </div>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "5px",
              fontSize: "0.7rem",
              color: "var(--nl-muted, #64748b)",
            }}
          >
            <ShieldCheck size={12} />
            <span>
              PBKDF2-protected profile · Reuse your saved templates &amp; preferences across devices.
            </span>
          </div>
        </form>
      </div>
    </div>
  );
};
