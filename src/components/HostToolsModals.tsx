import React, { useMemo, useState } from "react";
import {
  Bot,
  Check,
  Copy,
  Download,
  ExternalLink,
  FolderOpen,
  ImageDown,
  Share2,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { inviteConfigSchema, sanitizeSlug, type InviteConfig } from "../../shared/schema";
import { parseBulkGuestList } from "../../shared/guestLink";
import { generateStoryCardBlob } from "../engine/storyCardExporter";
import { loadHostVault, saveToHostVault, type SavedHostInvite } from "./ForgotPinModal";
import { apiUrl } from "../lib/apiBase";

export interface LoadPublishedInviteModalProps {
  open: boolean;
  onClose: () => void;
  onLoaded: (payload: {
    slug: string;
    shareUrl: string;
    manageToken: string;
    config: InviteConfig;
  }) => void;
}

export const LoadPublishedInviteModal: React.FC<LoadPublishedInviteModalProps> = ({
  open,
  onClose,
  onLoaded,
}) => {
  const [slug, setSlug] = useState("");
  const [manageToken, setManageToken] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const vault: SavedHostInvite[] = useMemo(() => (open ? loadHostVault() : []), [open]);

  if (!open) return null;

  const handleLoad = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanSlug = sanitizeSlug(slug) || slug.trim().toLowerCase();
    if (!cleanSlug || !manageToken.trim()) {
      setError("Enter both your invitation slug and Host Management Key.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        apiUrl(`/invites/${encodeURIComponent(cleanSlug)}/host-edit`),
        {
          headers: { "X-Manage-Token": manageToken.trim() },
        }
      );
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        slug?: string;
        shareUrl?: string;
        config?: unknown;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.config) {
        setError(data.error || "Could not authenticate host key for this link.");
        return;
      }
      const parsed = inviteConfigSchema.safeParse(data.config);
      if (!parsed.success) {
        setError("Saved invitation configuration could not be loaded.");
        return;
      }
      const finalSlug = data.slug || cleanSlug;
      const finalShare = data.shareUrl || `${window.location.origin}/invite/${finalSlug}`;
      saveToHostVault({
        slug: finalSlug,
        headline: parsed.data.headline,
        shareUrl: finalShare,
        manageToken: manageToken.trim(),
        updatedAt: new Date().toISOString(),
      });
      onLoaded({
        slug: finalSlug,
        shareUrl: finalShare,
        manageToken: manageToken.trim(),
        config: parsed.data,
      });
      onClose();
    } catch {
      setError("Network error while loading invitation.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="st-modal-bg"
      role="dialog"
      aria-modal="true"
      aria-label="Load Published Invitation to Edit"
    >
      <div className="st-modal">
        <div className="st-modal-head">
          <h2>
            <FolderOpen size={17} style={{ display: "inline", verticalAlign: "-3px", marginRight: "6px" }} />
            Load &amp; Edit Published Invite
          </h2>
          <button type="button" className="st-icon-btn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>
        <p style={{ fontSize: "0.82rem", color: "var(--nl-muted)", marginTop: 0 }}>
          Open your live NavigatorsLab invitation on any phone or computer using your link slug and private Host Management Key.
        </p>

        {vault.length > 0 && (
          <div style={{ marginBottom: "12px" }}>
            <div style={{ fontSize: "0.72rem", fontWeight: 700, color: "var(--nl-muted)", marginBottom: "6px" }}>
              SAVED ON THIS DEVICE
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
              {vault.slice(0, 6).map((item) => (
                <button
                  key={item.slug}
                  type="button"
                  className="st-small-btn"
                  onClick={() => {
                    setSlug(item.slug);
                    setManageToken(item.manageToken);
                    setError(null);
                  }}
                >
                  {item.headline} ({item.slug})
                </button>
              ))}
            </div>
          </div>
        )}

        <form onSubmit={(e) => void handleLoad(e)} className="st-field-stack">
          <label className="st-label">
            Invitation Link Slug
            <input
              className="st-input"
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              placeholder="e.g. grace-daniel or zain-amina"
              required
            />
          </label>
          <label className="st-label">
            Private Host Management Key
            <input
              type="password"
              className="st-input"
              value={manageToken}
              onChange={(e) => setManageToken(e.target.value)}
              placeholder="Paste your Host Key from your recovery card"
              required
            />
          </label>
          {error && (
            <div className="st-safety-warn" role="alert">
              {error}
            </div>
          )}
          <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px" }}>
            <button type="button" className="st-small-btn" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="st-publish-btn" disabled={loading}>
              {loading ? "Loading..." : "Load Into Studio"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export interface PersonalizedGuestLinksModalProps {
  open: boolean;
  baseUrl: string;
  config: InviteConfig;
  onClose: () => void;
  onToast: (msg: string) => void;
}

export const PersonalizedGuestLinksModal: React.FC<PersonalizedGuestLinksModalProps> = ({
  open,
  baseUrl,
  config,
  onClose,
  onToast,
}) => {
  const [rawGuests, setRawGuests] = useState(
    "Dr. & Mrs. Khan, 4\nUncle David & Aunt Miriam, 2\nPriya & Rohan Patel, 3"
  );
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const [cardBusyIdx, setCardBusyIdx] = useState<number | null>(null);

  const rows = useMemo(
    () =>
      parseBulkGuestList(
        rawGuests,
        baseUrl,
        config.headline,
        config.occasion,
        config.accessControl.invitePinEnabled ? config.accessControl.invitePin || undefined : undefined
      ),
    [rawGuests, baseUrl, config.headline, config.occasion, config.accessControl.invitePinEnabled, config.accessControl.invitePin]
  );

  if (!open) return null;

  const handleCopy = async (url: string, idx: number) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedIdx(idx);
      onToast("Personalized guest link copied!");
      window.setTimeout(() => setCopiedIdx((curr) => (curr === idx ? null : curr)), 2000);
    } catch {
      onToast("Could not copy link.");
    }
  };

  const handleDownloadGuestCard = async (guestName: string, url: string, idx: number) => {
    setCardBusyIdx(idx);
    try {
      const blob = await generateStoryCardBlob(config, url, guestName);
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const safeGuest = sanitizeSlug(guestName) || "guest";
      a.href = objUrl;
      a.download = `${sanitizeSlug(config.headline) || "invite"}-${safeGuest}-story.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(objUrl);
      onToast(`Downloaded 9:16 Save-the-Date card for ${guestName}!`);
    } catch {
      onToast("Could not render personalized story card.");
    } finally {
      setCardBusyIdx(null);
    }
  };

  const handleExportGuestCsv = () => {
    const header = ["Guest / Family", "Reserved Seats", "Personalized Invite Link"];
    const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const csv = [
      header.join(","),
      ...rows.map((r) => [r.guestName, r.seats, r.url].map(esc).join(",")),
    ].join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${sanitizeSlug(config.headline) || "invite"}-guest-links.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="st-modal-bg"
      role="dialog"
      aria-modal="true"
      aria-label="Personalized Guest Magic Links"
    >
      <div className="st-modal is-wide" style={{ maxWidth: "780px" }}>
        <div className="st-modal-head">
          <div>
            <h2>
              <Users size={17} style={{ display: "inline", verticalAlign: "-3px", marginRight: "6px" }} />
              Personalized Guest Magic Links &amp; Seat Caps
            </h2>
            <span className="st-card-sub">
              Each link greets guests by name on the wax-seal/book cover and caps their RSVP party size.
            </span>
          </div>
          <button type="button" className="st-icon-btn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <label className="st-label" style={{ marginBottom: "12px" }}>
          Paste Guest List (One per line: Name, Seats Reserved)
          <textarea
            className="st-textarea"
            rows={4}
            value={rawGuests}
            onChange={(e) => setRawGuests(e.target.value)}
            placeholder={"Dr. & Mrs. Khan, 4\nUncle Tariq & Family, 5\nSarah Cohen, 2"}
          />
        </label>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px" }}>
          <span className="st-card-sub">
            <Sparkles size={12} style={{ display: "inline", verticalAlign: "-2px" }} /> Generated{" "}
            <strong>{rows.length}</strong> personalized guest links
          </span>
          {rows.length > 0 && (
            <button type="button" className="st-small-btn" onClick={handleExportGuestCsv}>
              <Download size={12} /> Export Links CSV
            </button>
          )}
        </div>

        <div style={{ maxHeight: "300px", overflowY: "auto", display: "flex", flexDirection: "column", gap: "8px" }}>
          {rows.map((r, idx) => (
            <div key={`${r.guestName}-${idx}`} className="st-item-card" style={{ padding: "10px 12px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                <div>
                  <strong style={{ fontSize: "0.84rem" }}>{r.guestName}</strong>{" "}
                  <span className="st-pin-badge">{r.seats} {r.seats === 1 ? "Seat" : "Seats"}</span>
                </div>
                <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                  <button
                    type="button"
                    className="st-small-btn"
                    onClick={() => void handleCopy(r.url, idx)}
                  >
                    {copiedIdx === idx ? <Check size={12} /> : <Copy size={12} />}
                    {copiedIdx === idx ? "Copied" : "Copy Link"}
                  </button>
                  <a
                    className="st-small-btn"
                    style={{ textDecoration: "none" }}
                    href={r.whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <Share2 size={12} /> WhatsApp
                  </a>
                  <button
                    type="button"
                    className="st-small-btn"
                    disabled={cardBusyIdx === idx}
                    onClick={() => void handleDownloadGuestCard(r.guestName, r.url, idx)}
                  >
                    <ImageDown size={12} /> {cardBusyIdx === idx ? "Rendering..." : "9:16 Card"}
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export interface AgentMcpQuickModalProps {
  open: boolean;
  config: InviteConfig;
  onClose: () => void;
  onToast: (msg: string) => void;
}

export const AgentMcpQuickModal: React.FC<AgentMcpQuickModalProps> = ({
  open,
  config,
  onClose,
  onToast,
}) => {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  if (!open) return null;

  const mcpEndpoint = "https://navigatorslab.com/invite/mcp";
  const claudeCliCmd = `claude mcp add --transport http invite-craft ${mcpEndpoint}`;
  const mcpJsonSnippet = JSON.stringify(
    {
      mcpServers: {
        "invite-craft": {
          serverUrl: mcpEndpoint,
        },
      },
    },
    null,
    2
  );
  const starterPrompt = `Use InviteCraft MCP to draft an interactive "${config.occasion}" invitation for "${config.headline}" using the ${config.themeId} palette (${config.ritualType} ritual, ${config.coverStyle} cover). Generate a preview link first, then ask for my name & email before publishing.`;

  const copySnippet = async (key: string, text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      onToast(`Copied ${label}!`);
      window.setTimeout(() => setCopiedKey((curr) => (curr === key ? null : curr)), 2000);
    } catch {
      onToast("Could not copy to clipboard.");
    }
  };

  return (
    <div
      className="st-modal-bg"
      role="dialog"
      aria-modal="true"
      aria-label="Connect AI Agents via Remote MCP Server"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="st-modal is-wide" style={{ maxWidth: "720px" }}>
        <div className="st-modal-head">
          <div>
            <h2>
              <Bot size={17} style={{ display: "inline", verticalAlign: "-3px", marginRight: "6px" }} />
              Connect AI Agents · Remote MCP Server (10 Tools)
            </h2>
            <span className="st-card-sub">
              Zero local install — connect Claude, Antigravity, Cursor, or Windsurf directly to{" "}
              <code>{mcpEndpoint}</code> (templates, previews, publishing, door check-in &amp; photo moderation).
            </span>
          </div>
          <button type="button" className="st-icon-btn" aria-label="Close AI MCP modal" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", marginBottom: "14px" }}>
          <a
            className="st-publish-btn"
            style={{ textDecoration: "none" }}
            href="https://claude.ai/customize/connectors?modal=add-custom-connector&connectorName=InviteCraft%20Studio&connectorUrl=https%3A%2F%2Fnavigatorslab.com%2Finvite%2Fmcp"
            target="_blank"
            rel="noopener noreferrer"
          >
            Add to Claude (1-Click) <ExternalLink size={12} />
          </a>
          <a
            className="st-share-btn"
            href="https://registry.modelcontextprotocol.io/v0/servers?search=io.github.Kayforkind/invite-craft"
            target="_blank"
            rel="noopener noreferrer"
          >
            Official MCP Registry <ExternalLink size={12} />
          </a>
          <a
            className="st-share-btn"
            href="https://glama.ai/mcp/connectors/com.navigatorslab/invite-craft-studio"
            target="_blank"
            rel="noopener noreferrer"
          >
            Glama Connector <ExternalLink size={12} />
          </a>
          <a
            className="st-share-btn"
            href="https://mcpservers.org/servers/kayforkind/invite-craft"
            target="_blank"
            rel="noopener noreferrer"
          >
            mcpservers.org <ExternalLink size={12} />
          </a>
          <a
            className="st-share-btn"
            href="https://navigatorslab.com/invite/llms.txt"
            target="_blank"
            rel="noopener noreferrer"
          >
            llms.txt <ExternalLink size={12} />
          </a>
        </div>

        <div className="st-field-stack">
          <div className="st-item-card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px" }}>
              <strong style={{ fontSize: "0.74rem", color: "var(--nl-muted)" }}>CLAUDE CODE CLI</strong>
              <button
                type="button"
                className="st-small-btn"
                onClick={() => void copySnippet("cli", claudeCliCmd, "Claude Code command")}
              >
                {copiedKey === "cli" ? <Check size={12} /> : <Copy size={12} />}
                {copiedKey === "cli" ? "Copied" : "Copy"}
              </button>
            </div>
            <pre style={{ margin: "6px 0 0", padding: "8px 10px", borderRadius: "8px", background: "var(--nl-bg)", fontSize: "0.75rem", overflowX: "auto" }}>
              <code>{claudeCliCmd}</code>
            </pre>
          </div>

          <div className="st-item-card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px" }}>
              <strong style={{ fontSize: "0.74rem", color: "var(--nl-muted)" }}>ANTIGRAVITY / CURSOR / WINDSURF MCP JSON</strong>
              <button
                type="button"
                className="st-small-btn"
                onClick={() => void copySnippet("json", mcpJsonSnippet, "MCP JSON config")}
              >
                {copiedKey === "json" ? <Check size={12} /> : <Copy size={12} />}
                {copiedKey === "json" ? "Copied" : "Copy"}
              </button>
            </div>
            <pre style={{ margin: "6px 0 0", padding: "8px 10px", borderRadius: "8px", background: "var(--nl-bg)", fontSize: "0.75rem", overflowX: "auto" }}>
              <code>{mcpJsonSnippet}</code>
            </pre>
          </div>

          <div className="st-item-card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px" }}>
              <strong style={{ fontSize: "0.74rem", color: "var(--nl-accent)" }}>
                READY-TO-PASTE PROMPT (PRE-FILLED WITH YOUR CURRENT DRAFT)
              </strong>
              <button
                type="button"
                className="st-small-btn"
                onClick={() => void copySnippet("prompt", starterPrompt, "agent prompt")}
              >
                {copiedKey === "prompt" ? <Check size={12} /> : <Copy size={12} />}
                {copiedKey === "prompt" ? "Copied" : "Copy Prompt"}
              </button>
            </div>
            <p style={{ margin: "6px 0 0", fontSize: "0.78rem", color: "var(--nl-ink)", lineHeight: 1.45 }}>
              {starterPrompt}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
