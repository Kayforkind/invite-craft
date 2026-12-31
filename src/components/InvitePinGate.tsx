import React, { useState } from "react";
import { KeyRound, Lock, ShieldCheck, Unlock } from "lucide-react";
import type { LockedInviteSummary } from "../../shared/schema";
import { THEMES } from "../../shared/themes";

export interface InvitePinGateProps {
  summary: LockedInviteSummary;
  embedded?: boolean;
  studioDemoPin?: string;
  onUnlock: (pin: string) => Promise<{ ok: boolean; error?: string }>;
  onForgotPin?: () => void;
  onExitStudioPreview?: () => void;
}

export const InvitePinGate: React.FC<InvitePinGateProps> = ({
  summary,
  embedded = false,
  studioDemoPin,
  onUnlock,
  onForgotPin,
  onExitStudioPreview,
}) => {
  const theme = THEMES[summary.themeId];
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shaking, setShaking] = useState(false);

  const cssVars = {
    "--ic-cover-bg": theme.palette.coverBg,
    "--ic-cover-bg-alt": theme.palette.coverBgAlt,
    "--ic-cover-ink": theme.palette.coverInk,
    "--ic-primary": theme.palette.primary,
    "--ic-accent": theme.palette.accent,
    "--ic-font-display": theme.fontDisplay,
    "--ic-font-body": theme.fontBody,
  } as React.CSSProperties;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = pin.trim();
    if (cleaned.length < 4) {
      setError("Please enter your 4–12 character invitation PIN.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await onUnlock(cleaned);
      if (!res.ok) {
        setError(res.error || "Incorrect PIN. Please check with the host.");
        setShaking(true);
        window.setTimeout(() => setShaking(false), 460);
      }
    } catch {
      setError("Could not verify PIN right now. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className={`ic-pin-gate-wrap ${embedded ? "is-embedded" : ""}`}
      style={cssVars}
      role="dialog"
      aria-modal={!embedded}
      aria-label={`PIN required for ${summary.headline}`}
    >
      <div className={`ic-pin-gate-card ${shaking ? "is-shaking" : ""}`}>
        <div className="ic-pin-crest">
          <Lock size={16} />
          <span>{summary.monogram || "✦"}</span>
        </div>

        <div className="ic-cover-sub">{summary.occasion}</div>
        <h1 className="ic-pin-headline">{summary.headline}</h1>
        {summary.coverSubtitle && <div className="ic-pin-sub">{summary.coverSubtitle}</div>}

        <div className="ic-pin-shield-pill">
          <ShieldCheck size={13} />
          <span>Private PIN-Protected Invitation</span>
        </div>

        {summary.pinHint && <p className="ic-pin-hint-box">Hint: {summary.pinHint}</p>}

        {embedded && studioDemoPin && (
          <div className="ic-studio-pin-helper">
            <span>
              Studio Preview PIN: <strong>{studioDemoPin}</strong>
            </span>
            {onExitStudioPreview && (
              <button type="button" onClick={onExitStudioPreview}>
                Exit Lock Test
              </button>
            )}
          </div>
        )}

        <form className="ic-pin-form" onSubmit={(e) => void handleSubmit(e)}>
          <label className="sr-only" htmlFor={`invite-pin-input-${summary.slug}`}>
            Invitation Access PIN
          </label>
          <input
            id={`invite-pin-input-${summary.slug}`}
            type="password"
            inputMode="text"
            autoComplete="one-time-code"
            className="ic-pin-input"
            placeholder="ENTER PIN"
            maxLength={12}
            value={pin}
            onChange={(e) => {
              setPin(e.target.value.replace(/[^A-Za-z0-9]/g, ""));
              if (error) setError(null);
            }}
            autoFocus={!embedded}
          />
          {error && (
            <div className="ic-pin-error" role="alert">
              {error}
            </div>
          )}
          <button type="submit" className="ic-pin-submit" disabled={busy}>
            <Unlock size={15} />
            {busy ? "Verifying PIN..." : "Unlock Invitation"}
          </button>
        </form>

        {summary.eventPinCount > 0 && (
          <div className="ic-pin-meta-note">
            Includes {summary.eventPinCount} private PIN-protected event
            {summary.eventPinCount === 1 ? "" : "s"} inside
          </div>
        )}

        {onForgotPin && !embedded && (
          <button type="button" className="ic-pin-forgot-btn" onClick={onForgotPin}>
            <KeyRound size={12} />
            Creator forgot PIN? Create a new PIN →
          </button>
        )}
      </div>
    </div>
  );
};
