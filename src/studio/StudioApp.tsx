import React, { useEffect, useMemo, useState } from "react";
import QRCode from "qrcode";
import {
  Check,
  Code2,
  Copy,
  Download,
  Eye,
  Github,
  Link2,
  Monitor,
  Moon,
  Palette,
  Plus,
  QrCode,
  RotateCcw,
  Send,
  Share2,
  Sliders,
  Smartphone,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  Users,
  Wand2,
  X,
} from "lucide-react";
import {
  COVER_STYLES,
  EVENT_ICONS,
  MUSIC_PRESETS,
  PARTICLE_STYLES,
  sanitizeSlug,
  type CoverStyle,
  type EventItem,
  type InviteConfig,
  type InviteFeatures,
  type LayoutTarget,
  type MusicPreset,
  type ParticleStyle,
  type RsvpRecord,
  type ThemeId,
} from "../../shared/schema";
import { clonePreset, THEME_LIST, THEMES } from "../../shared/themes";
import { encodeConfigToHash } from "../../shared/urlCodec";
import { InviteRenderer } from "../engine/InviteRenderer";
import { generateStandaloneHtml } from "../engine/htmlExporter";
import { processImageToWebp } from "../engine/webpProcessor";
import { apiUrl } from "../lib/apiBase";
import "../styles/studio.css";

type StudioMode = "quick" | "custom";
type CustomTab = "design" | "copy" | "events" | "media";
type MobileTab = "theme" | "details" | "events" | "motion" | "preview";

interface HostedState {
  slug: string;
  shareUrl: string;
  manageToken: string;
  mode: "hosted" | "hash";
}

const STORAGE_DRAFT_KEY = "nl_invitecraft_draft_v1";
const STORAGE_HOSTED_KEY = "nl_invitecraft_hosted_v1";

const OCCASION_OPTIONS = [
  "Wedding",
  "Nikah & Walima",
  "Engagement",
  "Baby Shower",
  "Birthday Gala",
  "Anniversary",
  "Graduation",
  "Dinner Party",
];

const COVER_LABELS: Record<CoverStyle, string> = {
  book: "Hardbound Book (3D Open)",
  "wax-seal": "Sculpted Wax Seal Envelope",
  "arch-slide": "Emerald Arch (Slide to Unseal)",
  "botanical-fold": "Botanical Floral Gate",
  "deco-pass": "Art Deco Gold VIP Pass",
};

const MUSIC_LABELS: Record<MusicPreset, string> = {
  "sitar-glow": "Warm Raga Glow",
  "royal-harp": "Royal Harp Arpeggio",
  "piano-box": "Soft Music Box",
  "gala-chimes": "Champagne Gala Chimes",
  none: "Silent (No Music)",
};

const PARTICLE_LABELS: Record<ParticleStyle, string> = {
  petals: "Rose Petals",
  "gold-dust": "Golden Shimmer Dust",
  leaves: "Eucalyptus Leaves",
  confetti: "Celebration Confetti",
  none: "None",
};

export const StudioApp: React.FC = () => {
  const [config, setConfig] = useState<InviteConfig>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_DRAFT_KEY);
      if (saved) {
        return JSON.parse(saved) as InviteConfig;
      }
    } catch {
      // ignore corrupt local draft
    }
    return clonePreset("crimson-folio");
  });

  const [studioMode, setStudioMode] = useState<StudioMode>("quick");
  const [customTab, setCustomTab] = useState<CustomTab>("design");
  const [mobileTab, setMobileTab] = useState<MobileTab>("theme");
  const [studioTheme, setStudioTheme] = useState<"bento" | "blueprint">("bento");
  const [coverResetKey, setCoverResetKey] = useState(0);

  // Publishing & sharing state
  const [hosted, setHosted] = useState<HostedState | null>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_HOSTED_KEY);
      return raw ? (JSON.parse(raw) as HostedState) : null;
    } catch {
      return null;
    }
  });
  const [customSlugInput, setCustomSlugInput] = useState("");
  const [publishing, setPublishing] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  // Modals
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [qrSvg, setQrSvg] = useState("");
  const [qrPngUrl, setQrPngUrl] = useState("");
  const [publishModalOpen, setPublishModalOpen] = useState(false);
  const [rsvpModalOpen, setRsvpModalOpen] = useState(false);
  const [rsvps, setRsvps] = useState<RsvpRecord[]>([]);
  const [rsvpsLoading, setRsvpsLoading] = useState(false);

  useEffect(() => {
    document.documentElement.setAttribute("data-studio-theme", studioTheme);
  }, [studioTheme]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_DRAFT_KEY, JSON.stringify(config));
    } catch {
      // localStorage quota exceeded (e.g., big base64 photos) — safe to skip
    }
  }, [config]);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3400);
  };

  // Current live share URL (hosted short URL if published, else instant zero-backend hash preview)
  const effectiveShareUrl = useMemo(() => {
    if (hosted?.shareUrl) return hosted.shareUrl;
    const origin =
      typeof window !== "undefined" ? `${window.location.origin}${window.location.pathname}` : "https://navigatorslab.com/invite/";
    const { hash } = encodeConfigToHash(config);
    return `${origin}${hash}`;
  }, [hosted, config]);

  const displayUrlShort = useMemo(() => {
    if (hosted?.mode === "hosted") {
      return hosted.shareUrl.replace(/^https?:\/\//, "");
    }
    const slugPreview = sanitizeSlug(config.headline) || "your-invite";
    return `navigatorslab.com/invite/${slugPreview}`;
  }, [hosted, config.headline]);

  useEffect(() => {
    if (!qrModalOpen) return;
    let cancelled = false;
    void Promise.all([
      QRCode.toString(effectiveShareUrl, { type: "svg", width: 220, margin: 2 }),
      QRCode.toDataURL(effectiveShareUrl, { width: 512, margin: 2 }),
    ])
      .then(([svg, png]) => {
        if (!cancelled) {
          setQrSvg(svg);
          setQrPngUrl(png);
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [qrModalOpen, effectiveShareUrl]);

  const updateConfig = <K extends keyof InviteConfig>(key: K, value: InviteConfig[K]) => {
    setConfig((prev) => ({ ...prev, [key]: value }));
  };

  const toggleFeature = (key: keyof InviteFeatures) => {
    setConfig((prev) => ({
      ...prev,
      features: { ...prev.features, [key]: !prev.features[key] },
    }));
  };

  const handleSelectTheme = (themeId: ThemeId, loadFullPreset: boolean) => {
    if (loadFullPreset) {
      setConfig(clonePreset(themeId));
      setCoverResetKey((k) => k + 1);
      showToast(`Loaded "${THEMES[themeId].name}" preset`);
      return;
    }
    const def = THEMES[themeId];
    setConfig((prev) => ({
      ...prev,
      themeId,
      coverStyle: def.defaultCover,
      revealStyle: def.defaultReveal,
      particleStyle: def.defaultParticles,
      musicPreset: def.defaultMusic,
      customPalette: {},
    }));
    setCoverResetKey((k) => k + 1);
  };

  const handleUploadPhoto = async (
    file: File | undefined,
    onDone: (url: string) => void
  ) => {
    if (!file) return;
    try {
      const processed = await processImageToWebp(file);
      // Try uploading to Worker R2 media endpoint first if running hosted; fallback cleanly to WebP data URI
      try {
        const res = await fetch(apiUrl("/upload"), {
          method: "POST",
          headers: { "Content-Type": "image/webp" },
          body: processed.blob,
        });
        if (res.ok) {
          const data = (await res.json()) as { url?: string };
          if (data.url) {
            onDone(data.url);
            showToast(`Uploaded EXIF-stripped WebP (${Math.round(processed.bytes / 1024)} KB)`);
            return;
          }
        }
      } catch {
        // Static / offline mode — embed compact WebP data URI directly
      }
      onDone(processed.dataUrl);
      showToast(`Optimized to EXIF-stripped WebP (${Math.round(processed.bytes / 1024)} KB)`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not process image.");
    }
  };

  const handlePublish = async () => {
    setPublishing(true);
    try {
      const desiredSlug = sanitizeSlug(customSlugInput || config.headline) || undefined;
      const isUpdate = Boolean(hosted?.mode === "hosted" && hosted.manageToken);

      const endpoint = isUpdate ? apiUrl(`/invites/${hosted!.slug}`) : apiUrl("/invites");
      const method = isUpdate ? "PUT" : "POST";
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (isUpdate && hosted?.manageToken) {
        headers["X-Manage-Token"] = hosted.manageToken;
      }

      const res = await fetch(endpoint, {
        method,
        headers,
        body: JSON.stringify({ slug: desiredSlug, config }),
      });

      if (res.ok) {
        const data = (await res.json()) as {
          slug: string;
          shareUrl: string;
          manageToken?: string;
        };
        const nextHosted: HostedState = {
          slug: data.slug,
          shareUrl: data.shareUrl,
          manageToken: data.manageToken ?? hosted?.manageToken ?? "",
          mode: "hosted",
        };
        setHosted(nextHosted);
        localStorage.setItem(STORAGE_HOSTED_KEY, JSON.stringify(nextHosted));
        setPublishModalOpen(true);
        showToast(isUpdate ? "Hosted link updated live!" : "Live invitation link published!");
        return;
      }
    } catch {
      // Static / local Vite dev without Worker — graceful zero-backend hash link
    } finally {
      setPublishing(false);
    }

    // Zero-backend static fallback
    const encoded = encodeConfigToHash(config);
    const origin = `${window.location.origin}${window.location.pathname}`;
    const hashUrl = `${origin}${encoded.hash}`;
    const nextHosted: HostedState = {
      slug: sanitizeSlug(config.headline) || "invite",
      shareUrl: hashUrl,
      manageToken: "",
      mode: "hash",
    };
    setHosted(nextHosted);
    setPublishModalOpen(true);
    showToast(
      encoded.strippedInlinePhotos
        ? "Created zero-backend link (use Export HTML or hosted mode to keep uploaded photos)."
        : "Created instant zero-backend shareable link!"
    );
  };

  const handleCopyShareLink = async () => {
    try {
      await navigator.clipboard.writeText(effectiveShareUrl);
      setCopiedLink(true);
      showToast("Invitation link copied!");
      window.setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      showToast("Could not copy automatically — select the link in the Publish panel.");
    }
  };

  const handleExportHtml = () => {
    const html = generateStandaloneHtml(config);
    const blob = new Blob([html], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const slug = sanitizeSlug(config.headline) || "invitation";
    a.href = url;
    a.download = `${slug}-invite.html`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast(`Exported standalone ${slug}-invite.html`);
  };

  const handleOpenRsvps = async () => {
    setRsvpModalOpen(true);
    if (!hosted || hosted.mode !== "hosted" || !hosted.manageToken) {
      setRsvps([]);
      return;
    }
    setRsvpsLoading(true);
    try {
      const res = await fetch(apiUrl(`/invites/${hosted.slug}/rsvps`), {
        headers: { "X-Manage-Token": hosted.manageToken },
      });
      if (res.ok) {
        const data = (await res.json()) as { rsvps: RsvpRecord[] };
        setRsvps(data.rsvps ?? []);
      }
    } catch {
      setRsvps([]);
    } finally {
      setRsvpsLoading(false);
    }
  };

  const handleExportRsvpCsv = () => {
    const header = ["Guest Name", "Status", "Guests", "Events", "Note", "Submitted At"];
    const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const rows = rsvps.map((r) =>
      [
        r.guestName,
        r.status === "accept" ? "Accepts" : "Declines",
        r.guestCount,
        r.attendingEvents.join("; "),
        r.note,
        r.createdAt,
      ]
        .map(esc)
        .join(",")
    );
    const csv = [header.join(","), ...rows].join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${hosted?.slug || "invite"}-rsvps.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleAddEvent = () => {
    const newEv: EventItem = {
      id: `ev-${Date.now().toString(36)}`,
      title: "New Celebration",
      dateLabel: "Sat · 13 Feb",
      timeLabel: "6:00 PM",
      venue: config.venueName,
      dressCode: "Festive Formal",
      dressColor: "#059669",
      cardBg: "#ECFDF5",
      cardInk: "#064E3B",
      icon: "sparkles",
    };
    updateConfig("events", [...config.events, newEv]);
  };

  const handleUpdateEvent = (idx: number, patch: Partial<EventItem>) => {
    const next = config.events.map((ev, i) => (i === idx ? { ...ev, ...patch } : ev));
    updateConfig("events", next);
  };

  const handleRemoveEvent = (idx: number) => {
    updateConfig(
      "events",
      config.events.filter((_, i) => i !== idx)
    );
  };

  const handleAddStoryPhoto = () => {
    if (config.storyPhotos.length >= 6) return;
    updateConfig("storyPhotos", [
      ...config.storyPhotos,
      {
        id: `p-${Date.now().toString(36)}`,
        caption: "Favorite Moment",
        subtitle: "2026",
        imageUrl: "",
      },
    ]);
  };

  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(
    `You're invited to ${config.headline} (${config.occasion})! Open your interactive invite here: ${effectiveShareUrl}`
  )}`;

  const showQuickThemeCard = studioMode === "quick" && (mobileTab === "theme" || typeof window === "undefined" || window.innerWidth > 900);
  const showQuickDetailsCard = studioMode === "quick";
  const showQuickMagicCard = studioMode === "quick";

  return (
    <div className="st-shell">
      {/* Top Studio Header Bar (Matches Plate 3) */}
      <header className="st-topbar">
        <div className="st-brand-group">
          <a className="st-brand-link" href="https://navigatorslab.com/">
            <svg width="26" height="26" viewBox="0 0 32 32" aria-hidden="true">
              <rect width="32" height="32" rx="8" fill="#0a1a32" />
              <path
                d="M8 23 16 9l8 14"
                fill="none"
                stroke="#38bdf8"
                strokeWidth="2.6"
                strokeLinejoin="round"
              />
              <circle cx="16" cy="9" r="2.4" fill="#2dd4bf" />
            </svg>
            <span>NavigatorsLab</span>
          </a>
          <span className="st-pill-badge">Invite Studio</span>
          <a
            className="st-gh-badge"
            href="https://github.com/Kayforkind/invite-craft"
            target="_blank"
            rel="noopener noreferrer"
          >
            <Github size={13} />
            <span>Open Source ★</span>
          </a>
        </div>

        {/* Mode Switcher: Quick Auto vs Full Custom */}
        <div className="st-segmented" role="group" aria-label="Creation Mode">
          <button
            type="button"
            className={`st-seg-btn ${studioMode === "quick" ? "is-active is-active-mint" : ""}`}
            onClick={() => setStudioMode("quick")}
          >
            <Wand2 size={14} />
            Quick Auto
          </button>
          <button
            type="button"
            className={`st-seg-btn ${studioMode === "custom" ? "is-active" : ""}`}
            onClick={() => setStudioMode("custom")}
          >
            <Sliders size={14} />
            Full Custom
          </button>
        </div>

        {/* Format Target & Publish */}
        <div className="st-right-actions">
          <div className="st-segmented st-device-group" role="group" aria-label="Format Target">
            {(
              [
                { id: "mobile", label: "Mobile", icon: Smartphone },
                { id: "desktop", label: "Desktop", icon: Monitor },
                { id: "auto", label: "Auto", icon: Sparkles },
              ] as const
            ).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                className={`st-seg-btn ${config.layoutTarget === id ? "is-active" : ""}`}
                onClick={() => updateConfig("layoutTarget", id as LayoutTarget)}
                title={
                  id === "auto"
                    ? "Auto-adjusts to Phone on mobile and 2-column Editorial on Desktop"
                    : id === "mobile"
                    ? "Mobile-first card on all devices"
                    : "Desktop widescreen editorial (still auto-adapts on small phones)"
                }
              >
                <Icon size={13} />
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            className="st-icon-btn"
            aria-label="Switch studio light or dark blueprint theme"
            title="Switch Light Bento / Dark Blueprint"
            onClick={() => setStudioTheme((t) => (t === "bento" ? "blueprint" : "bento"))}
          >
            {studioTheme === "bento" ? <Moon size={15} /> : <Sun size={15} />}
          </button>

          <button
            type="button"
            className="st-publish-btn"
            disabled={publishing}
            onClick={() => void handlePublish()}
          >
            <Send size={14} />
            {publishing ? "Publishing..." : hosted?.mode === "hosted" ? "Update Link" : "Publish Link"}
          </button>
        </div>
      </header>

      {/* Main Split Studio Workspace */}
      <div
        className={`st-workspace ${mobileTab === "preview" ? "is-mobile-full-preview" : ""}`}
      >
        {/* LEFT SIDEBAR: Modular Bento Controls */}
        <aside className="st-sidebar" aria-label="Invitation editor controls">
          {studioMode === "quick" ? (
            <>
              {/* Bento Card 1: Choose Theme */}
              {showQuickThemeCard && (
                <section className="st-bento-card">
                  <div className="st-card-head">
                    <h2 className="st-card-title">Choose Theme</h2>
                    <span className="st-card-sub">Click to style · 2× to load sample</span>
                  </div>
                  <div className="st-theme-grid">
                    {THEME_LIST.map((t) => {
                      const active = config.themeId === t.id;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          className={`st-theme-tile ${active ? "is-selected" : ""}`}
                          onClick={() => handleSelectTheme(t.id, false)}
                          onDoubleClick={() => handleSelectTheme(t.id, true)}
                          title={`${t.name} — ${t.bestFor} (double-click to load sample event copy)`}
                        >
                          <div
                            className="st-theme-thumb"
                            style={{
                              background: `linear-gradient(155deg, ${t.palette.coverBg}, ${t.palette.coverBgAlt})`,
                              color: t.palette.coverInk,
                            }}
                          >
                            {t.id === "crimson-folio"
                              ? "A&A"
                              : t.id === "ivory-wax"
                              ? "C&J"
                              : t.id === "emerald-arch"
                              ? "Z&A"
                              : t.id === "botanical-garden"
                              ? "✿"
                              : "XXX"}
                          </div>
                          <span className="st-theme-name">{t.name}</span>
                        </button>
                      );
                    })}
                  </div>
                  <div style={{ marginTop: "10px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span className="st-card-sub">{THEMES[config.themeId].bestFor}</span>
                    <button
                      type="button"
                      className="st-small-btn"
                      onClick={() => handleSelectTheme(config.themeId, true)}
                    >
                      Load Sample Copy
                    </button>
                  </div>
                </section>
              )}

              {/* Bento Card 2: Quick Details */}
              {showQuickDetailsCard && (
                <section className="st-bento-card">
                  <div className="st-card-head">
                    <h2 className="st-card-title">Quick Details</h2>
                    <span className="st-card-sub">Live updates instantly</span>
                  </div>
                  <div className="st-field-stack">
                    <div className="st-field-row">
                      <label className="st-label">
                        Occasion
                        <select
                          className="st-select"
                          value={config.occasion}
                          onChange={(e) => updateConfig("occasion", e.target.value)}
                        >
                          {OCCASION_OPTIONS.map((opt) => (
                            <option key={opt} value={opt}>
                              {opt}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="st-label">
                        Crest Monogram
                        <input
                          className="st-input"
                          value={config.monogram}
                          maxLength={10}
                          onChange={(e) => updateConfig("monogram", e.target.value)}
                          placeholder="A & A"
                        />
                      </label>
                    </div>

                    <label className="st-label">
                      Couple / Host Headline
                      <input
                        className="st-input"
                        value={config.headline}
                        maxLength={80}
                        onChange={(e) => {
                          const val = e.target.value;
                          updateConfig("headline", val);
                        }}
                        placeholder="Aarav & Ananya"
                      />
                    </label>

                    <div className="st-field-row">
                      <label className="st-label">
                        Partner / Host 1
                        <input
                          className="st-input"
                          value={config.partnerOne}
                          maxLength={50}
                          onChange={(e) => updateConfig("partnerOne", e.target.value)}
                          placeholder="Aarav"
                        />
                      </label>
                      <label className="st-label">
                        Partner 2 (optional)
                        <input
                          className="st-input"
                          value={config.partnerTwo}
                          maxLength={50}
                          onChange={(e) => updateConfig("partnerTwo", e.target.value)}
                          placeholder="Ananya"
                        />
                      </label>
                    </div>

                    <label className="st-label">
                      Event Date &amp; Time
                      <input
                        type="datetime-local"
                        className="st-input"
                        value={config.eventDateIso}
                        onChange={(e) => {
                          if (e.target.value) updateConfig("eventDateIso", e.target.value);
                        }}
                      />
                    </label>

                    <label className="st-label">
                      Venue Name
                      <input
                        className="st-input"
                        value={config.venueName}
                        maxLength={100}
                        onChange={(e) => updateConfig("venueName", e.target.value)}
                        placeholder="Raj Vilas Palace"
                      />
                    </label>

                    <label className="st-label">
                      Venue Address
                      <input
                        className="st-input"
                        value={config.venueAddress}
                        maxLength={220}
                        onChange={(e) => updateConfig("venueAddress", e.target.value)}
                        placeholder="Amer Road, Jaipur"
                      />
                    </label>
                  </div>
                </section>
              )}

              {/* Bento Card 3: Interactive Magic Toggles (Matches Plate 3) */}
              {showQuickMagicCard && (
                <section className="st-bento-card">
                  <div className="st-card-head">
                    <h2 className="st-card-title">Interactive Magic</h2>
                    <button
                      type="button"
                      className="st-small-btn"
                      onClick={() => setStudioMode("custom")}
                    >
                      Customize All →
                    </button>
                  </div>
                  <div className="st-toggle-list">
                    {(
                      [
                        { key: "coverReveal", label: "Book / Wax Seal Cover" },
                        { key: "tasselPull", label: "Pull-to-Reveal Silk Tassel" },
                        { key: "eventsDeck", label: "Swipeable Events & Dress Code" },
                        { key: "photoStory", label: "Arched Photo Story Gallery" },
                        { key: "venueMap", label: "1-Tap Maps & Calendar" },
                        { key: "rsvpForm", label: "Live RSVP & Ambient Music" },
                        { key: "particles", label: "Floating Petals / Gold Dust" },
                      ] as const
                    ).map(({ key, label }) => {
                      const on = config.features[key];
                      return (
                        <div
                          key={key}
                          className="st-toggle-row"
                          onClick={() => {
                            if (key === "venueMap") {
                              setConfig((prev) => ({
                                ...prev,
                                features: {
                                  ...prev.features,
                                  venueMap: !on,
                                  addToCalendar: !on,
                                },
                              }));
                            } else if (key === "rsvpForm") {
                              setConfig((prev) => ({
                                ...prev,
                                features: {
                                  ...prev.features,
                                  rsvpForm: !on,
                                  ambientMusic: !on,
                                },
                              }));
                            } else {
                              toggleFeature(key);
                            }
                          }}
                        >
                          <span>{label}</span>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={on}
                            aria-label={label}
                            className={`st-switch ${on ? "is-on" : ""}`}
                          />
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}
            </>
          ) : (
            /* FULL CUSTOM STUDIO MODE */
            <>
              <div className="st-subtabs" role="tablist" aria-label="Full customization tabs">
                {(
                  [
                    { id: "design", label: "Design & Motion" },
                    { id: "copy", label: "Copy & Hero" },
                    { id: "events", label: `Events (${config.events.length})` },
                    { id: "media", label: "Photos & RSVP" },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={customTab === tab.id}
                    className={`st-subtab ${customTab === tab.id ? "is-active" : ""}`}
                    onClick={() => setCustomTab(tab.id)}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {customTab === "design" && (
                <section className="st-bento-card">
                  <div className="st-card-head">
                    <h2 className="st-card-title">Visual Style &amp; Animations</h2>
                    <button
                      type="button"
                      className="st-small-btn"
                      onClick={() => updateConfig("customPalette", {})}
                    >
                      Reset Colors
                    </button>
                  </div>
                  <div className="st-field-stack">
                    <label className="st-label">
                      Opening Cover Interaction
                      <select
                        className="st-select"
                        value={config.coverStyle}
                        onChange={(e) => {
                          updateConfig("coverStyle", e.target.value as CoverStyle);
                          setCoverResetKey((k) => k + 1);
                        }}
                      >
                        {COVER_STYLES.map((c) => (
                          <option key={c} value={c}>
                            {COVER_LABELS[c]}
                          </option>
                        ))}
                      </select>
                    </label>

                    <div className="st-field-row">
                      <label className="st-label">
                        Floating Particles
                        <select
                          className="st-select"
                          value={config.particleStyle}
                          onChange={(e) => updateConfig("particleStyle", e.target.value as ParticleStyle)}
                        >
                          {PARTICLE_STYLES.map((p) => (
                            <option key={p} value={p}>
                              {PARTICLE_LABELS[p]}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="st-label">
                        Ambient Soundscape
                        <select
                          className="st-select"
                          value={config.musicPreset}
                          onChange={(e) => updateConfig("musicPreset", e.target.value as MusicPreset)}
                        >
                          {MUSIC_PRESETS.map((m) => (
                            <option key={m} value={m}>
                              {MUSIC_LABELS[m]}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>

                    <label className="st-label">
                      Viewer Responsive Format
                      <select
                        className="st-select"
                        value={config.layoutTarget}
                        onChange={(e) => updateConfig("layoutTarget", e.target.value as LayoutTarget)}
                      >
                        <option value="auto">Auto-Responsive (Phone + Desktop Editorial)</option>
                        <option value="mobile">Cell-Phone Card Centered on All Devices</option>
                        <option value="desktop">Desktop Editorial Priority (Auto-Adapts on Phones)</option>
                      </select>
                    </label>

                    <div className="st-field-row">
                      <label className="st-label">
                        Primary Color
                        <input
                          type="color"
                          className="st-input"
                          style={{ height: "38px", padding: "3px" }}
                          value={config.customPalette.primary ?? THEMES[config.themeId].palette.primary}
                          onChange={(e) =>
                            updateConfig("customPalette", {
                              ...config.customPalette,
                              primary: e.target.value,
                            })
                          }
                        />
                      </label>
                      <label className="st-label">
                        Gold / Accent
                        <input
                          type="color"
                          className="st-input"
                          style={{ height: "38px", padding: "3px" }}
                          value={config.customPalette.accent ?? THEMES[config.themeId].palette.accent}
                          onChange={(e) =>
                            updateConfig("customPalette", {
                              ...config.customPalette,
                              accent: e.target.value,
                            })
                          }
                        />
                      </label>
                    </div>

                    <div className="st-field-row">
                      <label className="st-label">
                        Paper Surface
                        <input
                          type="color"
                          className="st-input"
                          style={{ height: "38px", padding: "3px" }}
                          value={config.customPalette.surface ?? THEMES[config.themeId].palette.surface}
                          onChange={(e) =>
                            updateConfig("customPalette", {
                              ...config.customPalette,
                              surface: e.target.value,
                            })
                          }
                        />
                      </label>
                      <label className="st-label">
                        Body Ink
                        <input
                          type="color"
                          className="st-input"
                          style={{ height: "38px", padding: "3px" }}
                          value={config.customPalette.ink ?? THEMES[config.themeId].palette.ink}
                          onChange={(e) =>
                            updateConfig("customPalette", {
                              ...config.customPalette,
                              ink: e.target.value,
                            })
                          }
                        />
                      </label>
                    </div>
                  </div>
                </section>
              )}

              {customTab === "copy" && (
                <section className="st-bento-card">
                  <div className="st-card-head">
                    <h2 className="st-card-title">Invitation Copy &amp; Hero</h2>
                  </div>
                  <div className="st-field-stack">
                    <label className="st-label">
                      Top Eyebrow Line
                      <input
                        className="st-input"
                        value={config.eyebrow}
                        onChange={(e) => updateConfig("eyebrow", e.target.value)}
                      />
                    </label>
                    <label className="st-label">
                      Partner 1 Parents / Subtitle
                      <input
                        className="st-input"
                        value={config.partnerOneParents}
                        onChange={(e) => updateConfig("partnerOneParents", e.target.value)}
                      />
                    </label>
                    <label className="st-label">
                      Partner 2 Parents / Subtitle
                      <input
                        className="st-input"
                        value={config.partnerTwoParents}
                        onChange={(e) => updateConfig("partnerTwoParents", e.target.value)}
                      />
                    </label>
                    <label className="st-label">
                      Invitation Message
                      <textarea
                        className="st-textarea"
                        rows={2}
                        value={config.invitationLine}
                        onChange={(e) => updateConfig("invitationLine", e.target.value)}
                      />
                    </label>
                    <div className="st-field-row">
                      <label className="st-label">
                        Cover Subtitle
                        <input
                          className="st-input"
                          value={config.coverSubtitle}
                          onChange={(e) => updateConfig("coverSubtitle", e.target.value)}
                        />
                      </label>
                      <label className="st-label">
                        Cover Button Label
                        <input
                          className="st-input"
                          value={config.coverCta}
                          onChange={(e) => updateConfig("coverCta", e.target.value)}
                        />
                      </label>
                    </div>
                    <label className="st-label">
                      Ceremony Time &amp; Note (inside Tassel Scroll)
                      <input
                        className="st-input"
                        value={config.ceremonyNote}
                        onChange={(e) => updateConfig("ceremonyNote", e.target.value)}
                      />
                    </label>
                    <label className="st-label">
                      Hero Arch Background Photo (EXIF-Stripped WebP)
                      <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                        <label className="st-small-btn" style={{ cursor: "pointer" }}>
                          <Upload size={13} /> Upload Photo
                          <input
                            type="file"
                            accept="image/*"
                            style={{ display: "none" }}
                            onChange={(e) =>
                              void handleUploadPhoto(e.target.files?.[0], (url) =>
                                updateConfig("heroPhotoUrl", url)
                              )
                            }
                          />
                        </label>
                        {config.heroPhotoUrl && (
                          <button
                            type="button"
                            className="st-small-btn"
                            onClick={() => updateConfig("heroPhotoUrl", "")}
                          >
                            Remove
                          </button>
                        )}
                      </div>
                    </label>
                  </div>
                </section>
              )}

              {customTab === "events" && (
                <section className="st-bento-card">
                  <div className="st-card-head">
                    <h2 className="st-card-title">Swipeable Festivities &amp; Dress Codes</h2>
                    <button type="button" className="st-small-btn" onClick={handleAddEvent}>
                      <Plus size={13} /> Add Event
                    </button>
                  </div>
                  <div className="st-field-stack">
                    <label className="st-label">
                      Section Heading
                      <input
                        className="st-input"
                        value={config.eventsHeading}
                        onChange={(e) => updateConfig("eventsHeading", e.target.value)}
                      />
                    </label>
                    {config.events.map((ev, idx) => (
                      <div key={ev.id} className="st-item-card">
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                          <strong style={{ fontSize: "0.78rem" }}>
                            Card {idx + 1}: {ev.title}
                          </strong>
                          <button
                            type="button"
                            className="st-icon-btn"
                            style={{ width: "26px", height: "26px" }}
                            aria-label={`Remove ${ev.title}`}
                            onClick={() => handleRemoveEvent(idx)}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                        <div className="st-field-row">
                          <input
                            className="st-input"
                            value={ev.title}
                            onChange={(e) => handleUpdateEvent(idx, { title: e.target.value })}
                            placeholder="Event title"
                          />
                          <select
                            className="st-select"
                            value={ev.icon}
                            onChange={(e) =>
                              handleUpdateEvent(idx, { icon: e.target.value as EventItem["icon"] })
                            }
                          >
                            {EVENT_ICONS.map((ic) => (
                              <option key={ic} value={ic}>
                                Icon: {ic}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="st-field-row">
                          <input
                            className="st-input"
                            value={ev.dateLabel}
                            onChange={(e) => handleUpdateEvent(idx, { dateLabel: e.target.value })}
                            placeholder="Wed · 10 Feb"
                          />
                          <input
                            className="st-input"
                            value={ev.timeLabel}
                            onChange={(e) => handleUpdateEvent(idx, { timeLabel: e.target.value })}
                            placeholder="3:00 PM"
                          />
                        </div>
                        <input
                          className="st-input"
                          value={ev.venue}
                          onChange={(e) => handleUpdateEvent(idx, { venue: e.target.value })}
                          placeholder="Venue room / garden"
                        />
                        <div className="st-field-row">
                          <input
                            className="st-input"
                            value={ev.dressCode}
                            onChange={(e) => handleUpdateEvent(idx, { dressCode: e.target.value })}
                            placeholder="Dress code"
                          />
                          <div style={{ display: "flex", gap: "6px", alignItems: "center" }}>
                            <input
                              type="color"
                              title="Dress swatch color"
                              value={ev.dressColor}
                              onChange={(e) => handleUpdateEvent(idx, { dressColor: e.target.value })}
                              style={{ width: "34px", height: "34px", border: "none", background: "transparent" }}
                            />
                            <input
                              type="color"
                              title="Card background color"
                              value={ev.cardBg}
                              onChange={(e) => handleUpdateEvent(idx, { cardBg: e.target.value })}
                              style={{ width: "34px", height: "34px", border: "none", background: "transparent" }}
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {customTab === "media" && (
                <section className="st-bento-card">
                  <div className="st-card-head">
                    <h2 className="st-card-title">Photos, Highlight &amp; Map / RSVP</h2>
                    <button type="button" className="st-small-btn" onClick={handleAddStoryPhoto}>
                      <Plus size={13} /> Add Photo
                    </button>
                  </div>
                  <div className="st-field-stack">
                    {config.storyPhotos.map((photo, idx) => (
                      <div key={photo.id} className="st-item-card">
                        <div className="st-field-row">
                          <input
                            className="st-input"
                            value={photo.caption}
                            placeholder="Caption"
                            onChange={(e) => {
                              const next = config.storyPhotos.map((p, i) =>
                                i === idx ? { ...p, caption: e.target.value } : p
                              );
                              updateConfig("storyPhotos", next);
                            }}
                          />
                          <input
                            className="st-input"
                            value={photo.subtitle}
                            placeholder="Location / year"
                            onChange={(e) => {
                              const next = config.storyPhotos.map((p, i) =>
                                i === idx ? { ...p, subtitle: e.target.value } : p
                              );
                              updateConfig("storyPhotos", next);
                            }}
                          />
                        </div>
                        <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                          <label className="st-small-btn" style={{ cursor: "pointer" }}>
                            <Upload size={13} /> {photo.imageUrl ? "Replace WebP" : "Upload Photo"}
                            <input
                              type="file"
                              accept="image/*"
                              style={{ display: "none" }}
                              onChange={(e) =>
                                void handleUploadPhoto(e.target.files?.[0], (url) => {
                                  const next = config.storyPhotos.map((p, i) =>
                                    i === idx ? { ...p, imageUrl: url } : p
                                  );
                                  updateConfig("storyPhotos", next);
                                })
                              }
                            />
                          </label>
                          <button
                            type="button"
                            className="st-small-btn"
                            onClick={() =>
                              updateConfig(
                                "storyPhotos",
                                config.storyPhotos.filter((_, i) => i !== idx)
                              )
                            }
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    ))}

                    <label className="st-label">
                      Highlight Card Title (e.g., Grand Reception)
                      <input
                        className="st-input"
                        value={config.highlightTitle}
                        onChange={(e) => updateConfig("highlightTitle", e.target.value)}
                      />
                    </label>
                    <label className="st-label">
                      Highlight Details
                      <input
                        className="st-input"
                        value={config.highlightDetails}
                        onChange={(e) => updateConfig("highlightDetails", e.target.value)}
                      />
                    </label>
                    <label className="st-label">
                      Google Maps Direct Link (optional — auto-generated from address if blank)
                      <input
                        className="st-input"
                        value={config.mapsUrl}
                        onChange={(e) => updateConfig("mapsUrl", e.target.value)}
                        placeholder="https://maps.google.com/?q=..."
                      />
                    </label>
                    <label className="st-label">
                      RSVP Deadline Note
                      <input
                        className="st-input"
                        value={config.rsvpDeadline}
                        onChange={(e) => updateConfig("rsvpDeadline", e.target.value)}
                      />
                    </label>
                    <label className="st-label">
                      Custom URL Slug (for Hosted Link)
                      <input
                        className="st-input"
                        value={customSlugInput}
                        onChange={(e) => setCustomSlugInput(e.target.value)}
                        placeholder={sanitizeSlug(config.headline) || "aarav-ananya"}
                      />
                    </label>
                  </div>
                </section>
              )}
            </>
          )}
        </aside>

        {/* CENTER-RIGHT: Dotted Interactive Live Preview Stage (Matches Plate 3) */}
        <section className="st-preview-stage" aria-label="Interactive Live Preview">
          <div className="st-preview-toolbar">
            <span className="st-preview-hint">
              <Sparkles size={14} />
              Live interactive preview — tap cover, drag tassel &amp; swipe cards directly below
            </span>
            <div style={{ display: "flex", gap: "8px" }}>
              <button
                type="button"
                className="st-small-btn"
                onClick={() => setCoverResetKey((k) => k + 1)}
              >
                <RotateCcw size={13} /> Replay Cover
              </button>
              <button
                type="button"
                className="st-small-btn"
                onClick={() => void handleOpenRsvps()}
              >
                <Users size={13} /> Host RSVPs
              </button>
            </div>
          </div>

          <div className="st-canvas-pair">
            {config.layoutTarget === "desktop" ? (
              <div className="st-desktop-frame">
                <div className="st-browser-bar">
                  <span className="st-dot" style={{ background: "#f87171" }} />
                  <span className="st-dot" style={{ background: "#fbbf24" }} />
                  <span className="st-dot" style={{ background: "#34d399" }} />
                  <span className="st-browser-url">https://{displayUrlShort}</span>
                </div>
                <div className="st-desktop-screen">
                  <InviteRenderer
                    config={config}
                    embedded
                    forcedLayout="desktop"
                    shareUrl={effectiveShareUrl}
                    coverResetKey={coverResetKey}
                  />
                </div>
              </div>
            ) : (
              <>
                <div className="st-phone-frame">
                  <div className="st-phone-notch" aria-hidden="true" />
                  <div className="st-phone-screen">
                    <InviteRenderer
                      config={config}
                      embedded
                      forcedLayout="mobile"
                      shareUrl={effectiveShareUrl}
                      coverResetKey={coverResetKey}
                    />
                  </div>
                </div>

                {config.layoutTarget === "auto" && (
                  <div
                    className="st-desktop-mini"
                    role="button"
                    tabIndex={0}
                    title="Click to inspect full Desktop Widescreen layout"
                    onClick={() => updateConfig("layoutTarget", "desktop")}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        updateConfig("layoutTarget", "desktop");
                      }
                    }}
                  >
                    <div className="st-browser-bar">
                      <span className="st-dot" style={{ background: "#f87171" }} />
                      <span className="st-dot" style={{ background: "#fbbf24" }} />
                      <span className="st-dot" style={{ background: "#34d399" }} />
                    </div>
                    <div className="st-desktop-mini-preview">
                      <div className="st-desktop-mini-scale">
                        <InviteRenderer
                          config={{ ...config, features: { ...config.features, coverReveal: false } }}
                          embedded
                          forcedLayout="desktop"
                        />
                      </div>
                    </div>
                    <div className="st-auto-pill">Auto-Responsive · Click for Desktop</div>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Bottom Floating Share Bar (Matches Plate 3) */}
          <div className="st-share-bar">
            <span className="st-share-url" title={effectiveShareUrl}>
              <Link2 size={13} />
              {displayUrlShort}
            </span>
            <button type="button" className="st-share-btn" onClick={() => void handleCopyShareLink()}>
              {copiedLink ? <Check size={14} /> : <Copy size={14} />}
              {copiedLink ? "Copied" : "Copy Link"}
            </button>
            <a
              className="st-share-btn"
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              <Share2 size={14} />
              WhatsApp
            </a>
            <button type="button" className="st-share-btn" onClick={() => setQrModalOpen(true)}>
              <QrCode size={14} />
              QR Code
            </button>
            <button type="button" className="st-share-btn" onClick={handleExportHtml}>
              <Code2 size={14} />
              Export HTML
            </button>
          </div>
        </section>
      </div>

      {/* Mobile Bottom Creator Navigation (Plate 4 Right Phone) */}
      <nav className="st-mobile-nav" aria-label="Mobile studio controls">
        <button
          type="button"
          className={`st-mnav-btn ${mobileTab === "theme" ? "is-active" : ""}`}
          onClick={() => {
            setMobileTab("theme");
            setStudioMode("quick");
          }}
        >
          <Palette size={17} />
          Theme
        </button>
        <button
          type="button"
          className={`st-mnav-btn ${mobileTab === "details" ? "is-active" : ""}`}
          onClick={() => {
            setMobileTab("details");
            setStudioMode("custom");
            setCustomTab("copy");
          }}
        >
          <Sliders size={17} />
          Edit
        </button>
        <button
          type="button"
          className={`st-mnav-btn ${mobileTab === "events" ? "is-active" : ""}`}
          onClick={() => {
            setMobileTab("events");
            setStudioMode("custom");
            setCustomTab("events");
          }}
        >
          <Sparkles size={17} />
          Events
        </button>
        <button
          type="button"
          className={`st-mnav-btn ${mobileTab === "preview" ? "is-active" : ""}`}
          onClick={() => setMobileTab((m) => (m === "preview" ? "theme" : "preview"))}
        >
          <Eye size={17} />
          Preview
        </button>
        <button
          type="button"
          className="st-mnav-btn"
          onClick={() => void handlePublish()}
        >
          <Share2 size={17} />
          Share
        </button>
      </nav>

      {/* Publish Success Modal */}
      {publishModalOpen && hosted && (
        <div className="st-modal-bg" role="dialog" aria-modal="true" aria-label="Published Invitation Link">
          <div className="st-modal">
            <div className="st-modal-head">
              <h2>
                {hosted.mode === "hosted"
                  ? "Your NavigatorsLab Invite Is Live!"
                  : "Zero-Backend Share Link Ready"}
              </h2>
              <button type="button" className="st-icon-btn" onClick={() => setPublishModalOpen(false)}>
                <X size={16} />
              </button>
            </div>
            <p style={{ fontSize: "0.84rem", color: "var(--nl-muted)", marginTop: 0 }}>
              Share this single link on WhatsApp, iMessage, Instagram, or email. It automatically adapts to
              cell phones, tablets, and desktop browsers.
            </p>
            <div className="st-item-card" style={{ marginBottom: "14px" }}>
              <strong style={{ fontSize: "0.74rem", color: "var(--nl-muted)" }}>GUEST INVITATION LINK</strong>
              <input className="st-input" readOnly value={hosted.shareUrl} onFocus={(e) => e.currentTarget.select()} />
              <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                <button type="button" className="st-publish-btn" onClick={() => void handleCopyShareLink()}>
                  <Copy size={14} /> Copy Guest Link
                </button>
                <a className="st-share-btn" href={hosted.shareUrl} target="_blank" rel="noopener noreferrer">
                  Open Live Invite ↗
                </a>
                <a className="st-share-btn" href={whatsappUrl} target="_blank" rel="noopener noreferrer">
                  Share on WhatsApp
                </a>
              </div>
            </div>
            {hosted.mode === "hosted" && hosted.manageToken && (
              <div className="st-item-card">
                <strong style={{ fontSize: "0.74rem", color: "var(--nl-accent)" }}>
                  PRIVATE HOST MANAGEMENT KEY (SAVED IN THIS BROWSER)
                </strong>
                <p style={{ fontSize: "0.76rem", color: "var(--nl-muted)", margin: 0 }}>
                  Only someone with this key can edit your invitation or view guest RSVPs.
                </p>
                <input className="st-input" readOnly value={hosted.manageToken} />
              </div>
            )}
          </div>
        </div>
      )}

      {/* QR Code Modal */}
      {qrModalOpen && (
        <div className="st-modal-bg" role="dialog" aria-modal="true" aria-label="Invitation QR Code">
          <div className="st-modal" style={{ textAlign: "center" }}>
            <div className="st-modal-head">
              <h2>Scan to Open on Any Phone</h2>
              <button type="button" className="st-icon-btn" onClick={() => setQrModalOpen(false)}>
                <X size={16} />
              </button>
            </div>
            <p style={{ fontSize: "0.82rem", color: "var(--nl-muted)" }}>
              Print this QR code on physical save-the-dates, table cards, or share it digitally.
            </p>
            {qrSvg && (
              <div
                style={{
                  display: "inline-block",
                  padding: "14px",
                  borderRadius: "16px",
                  background: "#FFFFFF",
                  border: "1px solid var(--nl-border)",
                  margin: "8px 0 14px",
                }}
                dangerouslySetInnerHTML={{ __html: qrSvg }}
              />
            )}
            <div style={{ display: "flex", justifyContent: "center", gap: "10px" }}>
              {qrPngUrl && (
                <a
                  className="st-publish-btn"
                  href={qrPngUrl}
                  download={`${sanitizeSlug(config.headline) || "invite"}-qr.png`}
                >
                  <Download size={14} /> Download QR PNG
                </a>
              )}
              <button type="button" className="st-share-btn" onClick={handleExportHtml}>
                <Code2 size={14} /> Export Standalone HTML
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Host RSVP Dashboard Modal */}
      {rsvpModalOpen && (
        <div className="st-modal-bg" role="dialog" aria-modal="true" aria-label="Host RSVP Dashboard">
          <div className="st-modal">
            <div className="st-modal-head">
              <h2>Live Guest RSVPs</h2>
              <button type="button" className="st-icon-btn" onClick={() => setRsvpModalOpen(false)}>
                <X size={16} />
              </button>
            </div>
            {!hosted || hosted.mode !== "hosted" ? (
              <p style={{ fontSize: "0.84rem", color: "var(--nl-muted)" }}>
                Publish a hosted NavigatorsLab link first using <strong>Publish Link</strong> to collect and
                track real-time guest RSVPs right here.
              </p>
            ) : rsvpsLoading ? (
              <p style={{ fontSize: "0.84rem", color: "var(--nl-muted)" }}>Loading RSVPs…</p>
            ) : (
              <>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "10px" }}>
                  <div style={{ fontSize: "0.82rem" }}>
                    <strong>
                      {rsvps
                        .filter((r) => r.status === "accept")
                        .reduce((sum, r) => sum + r.guestCount, 0)}
                    </strong>{" "}
                    Attending ·{" "}
                    <strong>{rsvps.filter((r) => r.status === "decline").length}</strong> Declined
                  </div>
                  {rsvps.length > 0 && (
                    <button type="button" className="st-small-btn" onClick={handleExportRsvpCsv}>
                      <Download size={13} /> Export CSV
                    </button>
                  )}
                </div>
                {rsvps.length === 0 ? (
                  <p style={{ fontSize: "0.82rem", color: "var(--nl-muted)", marginTop: "14px" }}>
                    No guest responses yet. Share your link to start collecting RSVPs!
                  </p>
                ) : (
                  <table className="st-rsvp-table">
                    <thead>
                      <tr>
                        <th>Guest</th>
                        <th>Status</th>
                        <th>Count</th>
                        <th>Note</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rsvps.map((r) => (
                        <tr key={r.id}>
                          <td>{r.guestName}</td>
                          <td>{r.status === "accept" ? "Accepts" : "Declines"}</td>
                          <td>{r.status === "accept" ? r.guestCount : "—"}</td>
                          <td>{r.note || "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* Subtle Toast Notification */}
      {toast && (
        <div
          role="status"
          style={{
            position: "fixed",
            bottom: "24px",
            left: "50%",
            transform: "translateX(-50%)",
            zIndex: 100,
            padding: "10px 16px",
            borderRadius: "12px",
            background: "#0f172a",
            color: "#ffffff",
            fontSize: "0.8rem",
            fontWeight: 600,
            boxShadow: "0 12px 30px rgba(0,0,0,0.28)",
          }}
        >
          {toast}
        </div>
      )}
    </div>
  );
};
