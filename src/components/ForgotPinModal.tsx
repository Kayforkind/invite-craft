import React, { useEffect, useState } from "react";
import {
  Check,
  Copy,
  Download,
  KeyRound,
  Lock,
  RefreshCw,
  ShieldCheck,
  Unlock,
  X,
} from "lucide-react";
import type { HostPinOverview } from "../../shared/schema";
import { generateRandomPin, isValidPin } from "../../shared/pinCrypto";
import { apiUrl } from "../lib/apiBase";

export interface SavedHostInvite {
  slug: string;
  headline: string;
  shareUrl: string;
  manageToken: string;
  updatedAt: string;
}

export const HOST_VAULT_KEY = "nl_invitecraft_vault_v1";

export function loadHostVault(): SavedHostInvite[] {
  try {
    const raw = localStorage.getItem(HOST_VAULT_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as SavedHostInvite[]) : [];
  } catch {
    return [];
  }
}

export function saveToHostVault(entry: SavedHostInvite): void {
  try {
    const existing = loadHostVault().filter((item) => item.slug !== entry.slug);
    const next = [entry, ...existing].slice(0, 20);
    localStorage.setItem(HOST_VAULT_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
}

interface EditableEventPin {
  eventId: string;
  title: string;
  dateLabel: string;
  pinEnabled: boolean;
  newPin: string;
  pinHint: string;
  hadPin: boolean;
}

export interface ForgotPinModalProps {
  open: boolean;
  initialSlug?: string;
  initialManageToken?: string;
  recoveryHint?: string;
  onClose: () => void;
  onPinsUpdated?: (result: {
    slug: string;
    invitePinEnabled: boolean;
    newInvitePin?: string;
    rotatedManageToken?: string;
  }) => void;
}

export const ForgotPinModal: React.FC<ForgotPinModalProps> = ({
  open,
  initialSlug = "",
  initialManageToken = "",
  recoveryHint = "",
  onClose,
  onPinsUpdated,
}) => {
  const [vault, setVault] = useState<SavedHostInvite[]>([]);
  const [slug, setSlug] = useState(initialSlug);
  const [authMethod, setAuthMethod] = useState<"token" | "recovery">("token");
  const [manageToken, setManageToken] = useState(initialManageToken);
  const [recoveryPassphrase, setRecoveryPassphrase] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Step 2: Loaded host overview & new PIN draft
  const [overview, setOverview] = useState<HostPinOverview | null>(null);
  const [invitePinEnabled, setInvitePinEnabled] = useState(true);
  const [newInvitePin, setNewInvitePin] = useState("");
  const [newInvitePinHint, setNewInvitePinHint] = useState("");
  const [eventDrafts, setEventDrafts] = useState<EditableEventPin[]>([]);
  const [newRecoveryPassphrase, setNewRecoveryPassphrase] = useState("");
  const [newRecoveryHint, setNewRecoveryHint] = useState("");
  const [rotateManageToken, setRotateManageToken] = useState(false);

  // Step 3: Success summary
  const [doneSummary, setDoneSummary] = useState<{
    message: string;
    invitePinEnabled: boolean;
    invitePin: string;
    events: Array<{ title: string; pinEnabled: boolean; pin: string }>;
    rotatedToken?: string;
  } | null>(null);
  const [copiedSheet, setCopiedSheet] = useState(false);

  useEffect(() => {
    if (!open) return;
    const saved = loadHostVault();
    setVault(saved);
    setError(null);
    setOverview(null);
    setDoneSummary(null);

    const targetSlug = initialSlug || saved[0]?.slug || "";
    setSlug(targetSlug);

    const matched = saved.find((item) => item.slug === targetSlug);
    if (initialManageToken) {
      setManageToken(initialManageToken);
      setAuthMethod("token");
    } else if (matched?.manageToken) {
      setManageToken(matched.manageToken);
      setAuthMethod("token");
    } else {
      setManageToken("");
    }
    setRecoveryPassphrase("");
  }, [open, initialSlug, initialManageToken]);

  if (!open) return null;

  const handleSelectVaultItem = (selectedSlug: string) => {
    setSlug(selectedSlug);
    const matched = vault.find((v) => v.slug === selectedSlug);
    if (matched) {
      setManageToken(matched.manageToken);
      setAuthMethod("token");
    }
  };

  const handleVerifyHost = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedSlug = slug.trim().toLowerCase();
    if (!cleanedSlug) {
      setError("Please enter your invitation link slug (e.g., grace-daniel).");
      return;
    }
    if (authMethod === "token" && !manageToken.trim()) {
      setError("Enter your Host Management Key, or switch to Recovery Passphrase.");
      return;
    }
    if (authMethod === "recovery" && !recoveryPassphrase.trim()) {
      setError("Enter your Creator Recovery Passphrase.");
      return;
    }

    setVerifying(true);
    setError(null);
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (authMethod === "token") {
        headers["X-Manage-Token"] = manageToken.trim();
      }
      const res = await fetch(apiUrl(`/invites/${encodeURIComponent(cleanedSlug)}/host-verify`), {
        method: "POST",
        headers,
        body: JSON.stringify(
          authMethod === "recovery" ? { recoveryPassphrase: recoveryPassphrase.trim() } : {}
        ),
      });
      const body = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        overview?: HostPinOverview;
        error?: string;
      };
      if (!res.ok || !body.overview) {
        setError(body.error || "Could not verify host identity.");
        return;
      }

      const ov = body.overview;
      setOverview(ov);
      setInvitePinEnabled(ov.invitePinEnabled);
      setNewInvitePin(ov.invitePinEnabled ? generateRandomPin(4) : "");
      setNewInvitePinHint(ov.invitePinHint);
      setNewRecoveryHint(ov.recoveryHint);
      setRotateManageToken(authMethod === "recovery");
      setEventDrafts(
        ov.events.map((ev) => ({
          eventId: ev.id,
          title: ev.title,
          dateLabel: ev.dateLabel,
          pinEnabled: ev.pinEnabled,
          newPin: ev.pinEnabled ? generateRandomPin(4) : "",
          pinHint: ev.pinHint,
          hadPin: ev.pinEnabled,
        }))
      );
    } catch {
      setError("Network error while verifying host credentials.");
    } finally {
      setVerifying(false);
    }
  };

  const handleGenerateAllEventPins = () => {
    setEventDrafts((prev) =>
      prev.map((ev) => ({
        ...ev,
        pinEnabled: true,
        newPin: generateRandomPin(4),
      }))
    );
  };

  const handleSaveNewPins = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!overview) return;

    if (invitePinEnabled && newInvitePin.trim() && !isValidPin(newInvitePin)) {
      setError("Invitation PIN must be 4–12 letters or numbers.");
      return;
    }
    if (invitePinEnabled && !overview.invitePinEnabled && !isValidPin(newInvitePin)) {
      setError("Please enter or generate a 4–12 character Invitation PIN.");
      return;
    }
    for (const ev of eventDrafts) {
      if (ev.pinEnabled && ev.newPin.trim() && !isValidPin(ev.newPin)) {
        setError(`Event "${ev.title}" PIN must be 4–12 letters or numbers.`);
        return;
      }
      if (ev.pinEnabled && !ev.hadPin && !isValidPin(ev.newPin)) {
        setError(`Please enter or generate a 4–12 character PIN for "${ev.title}".`);
        return;
      }
    }

    setSaving(true);
    setError(null);
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (authMethod === "token") {
        headers["X-Manage-Token"] = manageToken.trim();
      }

      const payload = {
        ...(authMethod === "recovery" ? { recoveryPassphrase: recoveryPassphrase.trim() } : {}),
        invitePinEnabled,
        ...(invitePinEnabled && newInvitePin.trim() ? { newInvitePin: newInvitePin.trim() } : {}),
        newInvitePinHint: newInvitePinHint.trim(),
        ...(newRecoveryPassphrase.trim()
          ? { newRecoveryPassphrase: newRecoveryPassphrase.trim() }
          : {}),
        newRecoveryHint: newRecoveryHint.trim(),
        rotateManageToken,
        eventPins: eventDrafts.map((ev) => ({
          eventId: ev.eventId,
          pinEnabled: ev.pinEnabled,
          ...(ev.pinEnabled && ev.newPin.trim() ? { newPin: ev.newPin.trim() } : {}),
          pinHint: ev.pinHint.trim(),
        })),
      };

      const res = await fetch(apiUrl(`/invites/${encodeURIComponent(overview.slug)}/reset-pins`), {
        method: "POST",
        headers,
        body: JSON.stringify(payload),
      });

      const body = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        message?: string;
        error?: string;
        manageToken?: string;
        invitePinEnabled?: boolean;
      };

      if (!res.ok || !body.ok) {
        setError(body.error || "Could not save new PINs.");
        return;
      }

      if (body.manageToken) {
        saveToHostVault({
          slug: overview.slug,
          headline: overview.headline,
          shareUrl: `${window.location.origin}${
            window.location.pathname.startsWith("/invite") ? "/invite" : ""
          }/${overview.slug}`,
          manageToken: body.manageToken,
          updatedAt: new Date().toISOString(),
        });
      }

      setDoneSummary({
        message: body.message || "New PINs saved successfully!",
        invitePinEnabled: Boolean(body.invitePinEnabled),
        invitePin: invitePinEnabled ? newInvitePin.trim().toUpperCase() || "(Unchanged)" : "Disabled (Open)",
        events: eventDrafts.map((ev) => ({
          title: ev.title,
          pinEnabled: ev.pinEnabled,
          pin: ev.pinEnabled ? ev.newPin.trim().toUpperCase() || "(Unchanged)" : "Open",
        })),
        rotatedToken: body.manageToken,
      });

      onPinsUpdated?.({
        slug: overview.slug,
        invitePinEnabled: Boolean(body.invitePinEnabled),
        newInvitePin: invitePinEnabled ? newInvitePin.trim().toUpperCase() : undefined,
        rotatedManageToken: body.manageToken,
      });
    } catch {
      setError("Network error while updating PINs.");
    } finally {
      setSaving(false);
    }
  };

  const buildPinSheetText = (): string => {
    if (!overview || !doneSummary) return "";
    const lines = [
      `InviteCraft Host PIN Sheet — ${overview.headline}`,
      `Link Slug: /invite/${overview.slug}`,
      `Main Invitation PIN: ${doneSummary.invitePin}`,
      "",
      "Per-Event PINs:",
      ...doneSummary.events.map((ev) => `- ${ev.title}: ${ev.pin}`),
    ];
    if (doneSummary.rotatedToken) {
      lines.push("", `New Host Manage Key (Keep Private!): ${doneSummary.rotatedToken}`);
    }
    return lines.join("\n");
  };

  const handleCopySheet = async () => {
    try {
      await navigator.clipboard.writeText(buildPinSheetText());
      setCopiedSheet(true);
      window.setTimeout(() => setCopiedSheet(false), 2200);
    } catch {
      // ignore
    }
  };

  const handleDownloadSheet = () => {
    if (!overview) return;
    const blob = new Blob([buildPinSheetText()], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${overview.slug}-host-pins.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="ic-recovery-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Creator PIN Reset & Recovery"
    >
      <div className="ic-recovery-modal">
        <div className="ic-recovery-head">
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <KeyRound size={18} />
            <div>
              <h2>Creator Forgot PIN · Create New PINs</h2>
              <p>Reset your main invitation PIN or any individual event PIN securely.</p>
            </div>
          </div>
          <button type="button" className="ic-recovery-close" aria-label="Close" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        {error && (
          <div className="ic-recovery-error" role="alert">
            {error}
          </div>
        )}

        {doneSummary ? (
          <div className="ic-recovery-body">
            <div className="ic-recovery-success">
              <ShieldCheck size={18} />
              <div>
                <strong>{doneSummary.message}</strong>
                <span>Save or copy your new PIN sheet below — we never store plaintext PINs on our server.</span>
              </div>
            </div>

            <div className="ic-pin-sheet">
              <div className="ic-pin-sheet-row is-main">
                <span>Main Invitation PIN</span>
                <code>{doneSummary.invitePin}</code>
              </div>
              {doneSummary.events.map((ev) => (
                <div key={ev.title} className="ic-pin-sheet-row">
                  <span>{ev.title}</span>
                  <code>{ev.pin}</code>
                </div>
              ))}
              {doneSummary.rotatedToken && (
                <div className="ic-pin-sheet-row is-secret">
                  <span>New Host Manage Key</span>
                  <code>{doneSummary.rotatedToken}</code>
                </div>
              )}
            </div>

            <div className="ic-recovery-actions">
              <button type="button" className="ic-rec-btn-primary" onClick={() => void handleCopySheet()}>
                {copiedSheet ? <Check size={14} /> : <Copy size={14} />}
                {copiedSheet ? "Copied PIN Sheet" : "Copy All New PINs"}
              </button>
              <button type="button" className="ic-rec-btn-secondary" onClick={handleDownloadSheet}>
                <Download size={14} /> Download .txt Card
              </button>
              <button type="button" className="ic-rec-btn-secondary" onClick={onClose}>
                Done
              </button>
            </div>
          </div>
        ) : !overview ? (
          <form className="ic-recovery-body" onSubmit={(e) => void handleVerifyHost(e)}>
            {vault.length > 0 && !initialSlug && (
              <label className="ic-rec-label">
                Saved Invitations on This Browser
                <select
                  className="ic-rec-input"
                  value={slug}
                  onChange={(e) => handleSelectVaultItem(e.target.value)}
                >
                  {vault.map((v) => (
                    <option key={v.slug} value={v.slug}>
                      {v.headline} (/invite/{v.slug})
                    </option>
                  ))}
                </select>
              </label>
            )}

            <label className="ic-rec-label">
              Invitation Slug
              <input
                className="ic-rec-input"
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                placeholder="e.g. grace-daniel"
                required
              />
            </label>

            <div className="ic-rec-tabs" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={authMethod === "token"}
                className={`ic-rec-tab ${authMethod === "token" ? "is-active" : ""}`}
                onClick={() => setAuthMethod("token")}
              >
                Use Host Manage Key
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={authMethod === "recovery"}
                className={`ic-rec-tab ${authMethod === "recovery" ? "is-active" : ""}`}
                onClick={() => setAuthMethod("recovery")}
              >
                Use Recovery Passphrase
              </button>
            </div>

            {authMethod === "token" ? (
              <label className="ic-rec-label">
                Private Host Management Key (auto-filled if published on this device)
                <input
                  type="password"
                  className="ic-rec-input"
                  value={manageToken}
                  onChange={(e) => setManageToken(e.target.value)}
                  placeholder="Paste your Host Manage Key"
                />
              </label>
            ) : (
              <label className="ic-rec-label">
                Creator Recovery Passphrase
                {recoveryHint && (
                  <span className="ic-rec-hint">Your hint: {recoveryHint}</span>
                )}
                <input
                  type="password"
                  className="ic-rec-input"
                  value={recoveryPassphrase}
                  onChange={(e) => setRecoveryPassphrase(e.target.value)}
                  placeholder="Enter the recovery passphrase you set at publish"
                />
              </label>
            )}

            <div className="ic-recovery-actions">
              <button type="button" className="ic-rec-btn-secondary" onClick={onClose}>
                Cancel
              </button>
              <button type="submit" className="ic-rec-btn-primary" disabled={verifying}>
                {verifying ? "Verifying Host..." : "Verify & Create New PINs →"}
              </button>
            </div>
          </form>
        ) : (
          <form className="ic-recovery-body" onSubmit={(e) => void handleSaveNewPins(e)}>
            <div className="ic-rec-verified-bar">
              <ShieldCheck size={15} />
              <span>
                Verified host for <strong>{overview.headline}</strong> (PIN Revision #{overview.pinVersion})
              </span>
            </div>

            {/* Main Invitation PIN */}
            <div className="ic-rec-card">
              <div className="ic-rec-card-head">
                <strong>
                  {invitePinEnabled ? <Lock size={14} /> : <Unlock size={14} />} Main Invitation PIN
                </strong>
                <label className="ic-rec-check">
                  <input
                    type="checkbox"
                    checked={invitePinEnabled}
                    onChange={(e) => {
                      const on = e.target.checked;
                      setInvitePinEnabled(on);
                      if (on && !newInvitePin) setNewInvitePin(generateRandomPin(4));
                    }}
                  />
                  Require PIN to open
                </label>
              </div>
              {invitePinEnabled && (
                <>
                  <div className="ic-rec-pin-row">
                    <input
                      className="ic-rec-input"
                      value={newInvitePin}
                      maxLength={12}
                      onChange={(e) => setNewInvitePin(e.target.value.replace(/[^A-Za-z0-9]/g, ""))}
                      placeholder="New 4–12 char PIN"
                    />
                    <button
                      type="button"
                      className="ic-rec-btn-secondary"
                      onClick={() => setNewInvitePin(generateRandomPin(4))}
                    >
                      <RefreshCw size={13} /> New 4-Digit
                    </button>
                    <button
                      type="button"
                      className="ic-rec-btn-secondary"
                      onClick={() => setNewInvitePin(generateRandomPin(6))}
                    >
                      6-Digit
                    </button>
                  </div>
                  <input
                    className="ic-rec-input"
                    value={newInvitePinHint}
                    maxLength={100}
                    onChange={(e) => setNewInvitePinHint(e.target.value)}
                    placeholder="Optional guest hint (never put the actual PIN here)"
                  />
                </>
              )}
            </div>

            {/* Per-Event PINs */}
            {eventDrafts.length > 0 && (
              <div className="ic-rec-card">
                <div className="ic-rec-card-head">
                  <strong>Per-Event PINs ({eventDrafts.length} Events)</strong>
                  <button
                    type="button"
                    className="ic-rec-btn-secondary"
                    onClick={handleGenerateAllEventPins}
                  >
                    <RefreshCw size={12} /> Generate All New
                  </button>
                </div>
                <div className="ic-rec-events-list">
                  {eventDrafts.map((ev, idx) => (
                    <div key={ev.eventId} className="ic-rec-event-row">
                      <div className="ic-rec-card-head">
                        <span style={{ fontWeight: 600, fontSize: "0.8rem" }}>
                          {ev.title} <small style={{ opacity: 0.7 }}>({ev.dateLabel})</small>
                        </span>
                        <label className="ic-rec-check">
                          <input
                            type="checkbox"
                            checked={ev.pinEnabled}
                            onChange={(e) => {
                              const on = e.target.checked;
                              setEventDrafts((prev) =>
                                prev.map((item, i) =>
                                  i === idx
                                    ? {
                                        ...item,
                                        pinEnabled: on,
                                        newPin: on && !item.newPin ? generateRandomPin(4) : item.newPin,
                                      }
                                    : item
                                )
                              );
                            }}
                          />
                          PIN Lock
                        </label>
                      </div>
                      {ev.pinEnabled && (
                        <div className="ic-rec-pin-row">
                          <input
                            className="ic-rec-input"
                            value={ev.newPin}
                            maxLength={12}
                            onChange={(e) => {
                              const clean = e.target.value.replace(/[^A-Za-z0-9]/g, "");
                              setEventDrafts((prev) =>
                                prev.map((item, i) => (i === idx ? { ...item, newPin: clean } : item))
                              );
                            }}
                            placeholder="New Event PIN"
                          />
                          <button
                            type="button"
                            className="ic-rec-btn-secondary"
                            onClick={() =>
                              setEventDrafts((prev) =>
                                prev.map((item, i) =>
                                  i === idx ? { ...item, newPin: generateRandomPin(4) } : item
                                )
                              )
                            }
                          >
                            <RefreshCw size={12} /> New
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Optional recovery passphrase update */}
            <div className="ic-rec-card">
              <strong style={{ fontSize: "0.78rem" }}>Creator Recovery Backup (Optional)</strong>
              <input
                type="password"
                className="ic-rec-input"
                value={newRecoveryPassphrase}
                maxLength={80}
                onChange={(e) => setNewRecoveryPassphrase(e.target.value)}
                placeholder="Set or update recovery passphrase (min 6 chars)"
              />
              <input
                className="ic-rec-input"
                value={newRecoveryHint}
                maxLength={80}
                onChange={(e) => setNewRecoveryHint(e.target.value)}
                placeholder="Recovery reminder hint for yourself"
              />
              <label className="ic-rec-check" style={{ marginTop: "4px" }}>
                <input
                  type="checkbox"
                  checked={rotateManageToken}
                  onChange={(e) => setRotateManageToken(e.target.checked)}
                />
                Also generate a fresh Host Management Key (recommended if you lost the old one)
              </label>
            </div>

            <div className="ic-recovery-actions">
              <button type="button" className="ic-rec-btn-secondary" onClick={onClose}>
                Cancel
              </button>
              <button type="submit" className="ic-rec-btn-primary" disabled={saving}>
                {saving ? "Saving New PINs..." : "Save New PINs & Revoke Old"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
