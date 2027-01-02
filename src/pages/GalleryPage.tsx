import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  Check,
  Eye,
  Github,
  Link2,
  Monitor,
  Music2,
  Play,
  Search,
  Smartphone,
  Sparkles,
  Square,
  X,
} from "lucide-react";
import {
  resolveShowcaseUrl,
  SHOWCASE_CATEGORIES,
  SHOWCASE_EXAMPLES,
  type ShowcaseCategory,
  type ShowcaseExample,
} from "../../shared/showcaseCatalog";
import { resolveMusicTrack } from "../../shared/musicCatalog";
import { RITUAL_META } from "../../shared/culturalConfig";
import { THEMES } from "../../shared/themes";
import { AmbientChimePlayer } from "../engine/audioEngine";
import { InviteRenderer } from "../engine/InviteRenderer";
import "../styles/studio.css";

const DRAFT_KEY = "nl_invitecraft_draft_v5";

function getInitialGalleryFilter(): {
  category: "All" | ShowcaseCategory;
  query: string;
  template: ShowcaseExample | null;
} {
  if (typeof window === "undefined") return { category: "All", query: "", template: null };
  try {
    const params = new URLSearchParams(window.location.search);
    const rawCat = (params.get("category") ?? "").trim().toLowerCase();
    const matchedCat = SHOWCASE_CATEGORIES.find(
      (c) => c.toLowerCase() === rawCat || c.toLowerCase().replace(/[^a-z0-9]+/g, "-") === rawCat
    );
    const rawQ = (params.get("q") ?? "").trim().slice(0, 80);
    const rawTpl = (params.get("template") ?? "").trim().toLowerCase();
    const matchedTpl = rawTpl
      ? (SHOWCASE_EXAMPLES.find((ex) => ex.id.toLowerCase() === rawTpl) ?? null)
      : null;
    return { category: matchedCat ?? "All", query: rawQ, template: matchedTpl };
  } catch {
    return { category: "All", query: "", template: null };
  }
}

export const GalleryPage: React.FC = () => {
  const initial = useMemo(() => getInitialGalleryFilter(), []);
  const [category, setCategory] = useState<"All" | ShowcaseCategory>(initial.category);
  const [query, setQuery] = useState(initial.query);
  const [previewExample, setPreviewExample] = useState<ShowcaseExample | null>(initial.template);
  const [previewLayout, setPreviewLayout] = useState<"mobile" | "desktop">("mobile");
  const [copiedTplId, setCopiedTplId] = useState<string | null>(null);
  const [playingTrackId, setPlayingTrackId] = useState<string | null>(null);
  const audioRef = useRef<AmbientChimePlayer | null>(null);

  const syncTemplateQueryParam = (nextTpl: ShowcaseExample | null) => {
    if (typeof window === "undefined") return;
    try {
      const url = new URL(window.location.href);
      if (nextTpl) {
        url.searchParams.set("template", nextTpl.id);
      } else {
        url.searchParams.delete("template");
      }
      window.history.replaceState({}, "", url.toString());
    } catch {
      // ignore URL update issues
    }
  };

  const openPreview = (ex: ShowcaseExample) => {
    setPreviewExample(ex);
    syncTemplateQueryParam(ex);
  };

  const closePreview = () => {
    setPreviewExample(null);
    syncTemplateQueryParam(null);
  };

  useEffect(() => {
    if (!previewExample) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closePreview();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [previewExample]);

  const handleSelectCategory = (nextCat: "All" | ShowcaseCategory) => {
    setCategory(nextCat);
    if (typeof window !== "undefined") {
      try {
        const url = new URL(window.location.href);
        if (nextCat === "All") {
          url.searchParams.delete("category");
        } else {
          url.searchParams.set("category", nextCat);
        }
        window.history.replaceState({}, "", url.toString());
      } catch {
        // ignore URL update issues
      }
    }
  };

  useEffect(() => {
    const player = new AmbientChimePlayer();
    audioRef.current = player;
    return () => {
      player.dispose();
      audioRef.current = null;
    };
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return SHOWCASE_EXAMPLES.filter((ex) => {
      if (category !== "All" && ex.category !== category) return false;
      if (!q) return true;
      const track = resolveMusicTrack(ex.musicPreset);
      const sampleCfg = ex.buildConfig();
      const ritualLabel = RITUAL_META.find((r) => r.id === sampleCfg.ritualType)?.label ?? "";
      const themeName = THEMES[ex.themeId]?.name ?? "";
      return (
        ex.id.toLowerCase().includes(q) ||
        ex.title.toLowerCase().includes(q) ||
        ex.occasion.toLowerCase().includes(q) ||
        ex.category.toLowerCase().includes(q) ||
        ex.badge.toLowerCase().includes(q) ||
        ritualLabel.toLowerCase().includes(q) ||
        themeName.toLowerCase().includes(q) ||
        (track?.title.toLowerCase().includes(q) ?? false)
      );
    });
  }, [category, query]);

  const handleCopyTemplateLink = async (ex: ShowcaseExample) => {
    try {
      const isSubpath = window.location.pathname.startsWith("/invite");
      const url = `${window.location.origin}${isSubpath ? "/invite/gallery" : "/gallery"}?template=${encodeURIComponent(ex.id)}`;
      await navigator.clipboard.writeText(url);
      setCopiedTplId(ex.id);
      window.setTimeout(() => setCopiedTplId((curr) => (curr === ex.id ? null : curr)), 2000);
    } catch {
      // clipboard unavailable
    }
  };

  const handleToggleTrack = (ex: ShowcaseExample, e: React.MouseEvent) => {
    e.stopPropagation();
    const player = audioRef.current;
    if (!player) return;
    if (playingTrackId === ex.id) {
      player.stop();
      setPlayingTrackId(null);
      return;
    }
    const ok = player.start(ex.musicPreset);
    setPlayingTrackId(ok ? ex.id : null);
  };

  const handleCustomizeInStudio = (ex: ShowcaseExample) => {
    audioRef.current?.stop();
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(ex.buildConfig()));
    } catch {
      // safe fallback
    }
    const isSubpath = window.location.pathname.startsWith("/invite");
    window.location.href = `${isSubpath ? "/invite/" : "/"}?template=${encodeURIComponent(ex.id)}`;
  };

  const studioHref =
    typeof window !== "undefined" && window.location.pathname.startsWith("/invite")
      ? "/invite/"
      : "/";

  return (
    <div className="st-shell" style={{ minHeight: "100vh", background: "var(--nl-bg)" }}>
      <header className="st-topbar">
        <div className="st-brand-group">
          <a className="st-brand-link" href={studioHref}>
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
          <span className="st-pill-badge">40 Luxury Examples</span>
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
        <div className="st-right-actions">
          <a
            className="st-gh-badge"
            href="https://glama.ai/mcp/connectors/com.navigatorslab/invite-craft-studio"
            target="_blank"
            rel="noopener noreferrer"
            title="Verified Remote MCP Connector on Glama"
          >
            <span>Glama MCP</span>
          </a>
          <a className="st-publish-btn" style={{ textDecoration: "none" }} href={studioHref}>
            <Sparkles size={14} /> Open Invite Studio
          </a>
        </div>
      </header>

      <main style={{ width: "min(1260px, 100%)", margin: "0 auto", padding: "32px 20px 64px" }}>
        <div style={{ textAlign: "center", maxWidth: "780px", margin: "0 auto 28px" }}>
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              padding: "5px 12px",
              borderRadius: "999px",
              background: "var(--nl-accent-soft)",
              color: "var(--nl-accent)",
              fontSize: "0.75rem",
              fontWeight: 700,
              marginBottom: "10px",
            }}
          >
            <Music2 size={13} /> 10 Google Lyria Soundtracks · 10 Signature Themes · 40 Unique Editorial Covers
          </div>
          <h1 style={{ margin: "0 0 10px", fontSize: "clamp(1.7rem, 4vw, 2.5rem)", letterSpacing: "-0.02em" }}>
            Luxury Multi-Faith &amp; Global Digital Invitations
          </h1>
          <p style={{ margin: 0, color: "var(--nl-muted)", fontSize: "0.95rem", lineHeight: 1.55 }}>
            Preview all 40 interactive templates — Christian, Judaism, Islam, Hindu &amp; Dharmic, World Faiths,
            Global Weddings, Milestones &amp; Galas. Audition each matched Google Lyria soundtrack, inspect live
            mobile previews, and customize every page free in InviteCraft Studio.
          </p>
        </div>

        <div style={{ maxWidth: "680px", margin: "0 auto 14px", position: "relative" }}>
          <Search
            size={16}
            style={{
              position: "absolute",
              left: "14px",
              top: "50%",
              transform: "translateY(-50%)",
              color: "var(--nl-muted)",
              pointerEvents: "none",
            }}
          />
          <input
            type="search"
            className="st-examples-search"
            style={{ paddingLeft: "40px", marginBottom: 0 }}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search Christian, Orthodox, Judaism, Islam, Qawwali, Hindu, Sikh, Shinto, Sofreh, Santorini, Owambe..."
          />
        </div>

        <div className="st-subtabs" style={{ justifyContent: "center", marginBottom: "22px" }}>
          {(["All", ...SHOWCASE_CATEGORIES] as const).map((cat) => {
            const count =
              cat === "All"
                ? SHOWCASE_EXAMPLES.length
                : SHOWCASE_EXAMPLES.filter((e) => e.category === cat).length;
            return (
              <button
                key={cat}
                type="button"
                className={`st-subtab ${category === cat ? "is-active" : ""}`}
                onClick={() => handleSelectCategory(cat)}
              >
                {cat} ({count})
              </button>
            );
          })}
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(265px, 1fr))",
            gap: "16px",
          }}
        >
          {filtered.map((ex) => {
            const track = resolveMusicTrack(ex.musicPreset);
            const isPlaying = playingTrackId === ex.id;
            const sampleCfg = ex.buildConfig();
            const ritualLabel =
              RITUAL_META.find((r) => r.id === sampleCfg.ritualType)?.label ?? "";
            return (
              <article
                key={ex.id}
                className="st-example-card"
                style={{ cursor: "default", display: "flex", flexDirection: "column" }}
              >
                <div
                  className="st-example-img-wrap"
                  role="button"
                  tabIndex={0}
                  aria-label={`Preview ${ex.title}`}
                  style={{ cursor: "pointer" }}
                  onClick={() => openPreview(ex)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      openPreview(ex);
                    }
                  }}
                >
                  <img src={resolveShowcaseUrl(ex.previewImage)} alt={ex.title} loading="lazy" />
                  <span className="st-example-badge">{ex.badge}</span>
                </div>
                <div
                  className="st-example-meta"
                  style={{ flex: 1, display: "flex", flexDirection: "column", gap: "4px" }}
                >
                  <strong>{ex.title}</strong>
                  <span>
                    {ex.category} · {THEMES[ex.themeId].name}
                  </span>
                  {ritualLabel && (
                    <span style={{ fontSize: "0.68rem", color: "var(--nl-sky)", fontWeight: 600 }}>
                      ✦ {ritualLabel}
                    </span>
                  )}
                  {track && <span className="st-example-music">♪ {track.title}</span>}
                  <div style={{ display: "flex", gap: "6px", marginTop: "10px", paddingTop: "8px", borderTop: "1px solid var(--nl-border)" }}>
                    <button
                      type="button"
                      className={`st-small-btn ${isPlaying ? "is-playing-chip" : ""}`}
                      style={
                        isPlaying
                          ? { background: "var(--nl-accent)", color: "#fff", borderColor: "var(--nl-accent)" }
                          : undefined
                      }
                      onClick={(e) => handleToggleTrack(ex, e)}
                      title={isPlaying ? "Stop soundtrack" : "Audition Google Lyria soundtrack"}
                    >
                      {isPlaying ? <Square size={11} /> : <Play size={11} />}
                      {isPlaying ? "Stop" : "Music"}
                    </button>
                    <button
                      type="button"
                      className="st-small-btn"
                      onClick={() => openPreview(ex)}
                    >
                      <Eye size={12} /> Preview
                    </button>
                    <button
                      type="button"
                      className="st-small-btn"
                      style={{ marginLeft: "auto", background: "var(--nl-cta-bg)", color: "var(--nl-cta-ink)", borderColor: "var(--nl-cta-bg)" }}
                      onClick={() => handleCustomizeInStudio(ex)}
                    >
                      Customize <ArrowRight size={11} />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </main>

      {previewExample && (
        <div
          className="st-modal-bg"
          role="dialog"
          aria-modal="true"
          aria-label={`Live preview of ${previewExample.title}`}
          onClick={(e) => {
            if (e.target === e.currentTarget) closePreview();
          }}
        >
          <div
            className="st-modal"
            style={{
              maxWidth: previewLayout === "desktop" ? "940px" : "460px",
              width: "min(96vw, 940px)",
              padding: "14px",
              transition: "max-width 0.2s ease",
            }}
          >
            <div className="st-modal-head" style={{ marginBottom: "10px", flexWrap: "wrap", gap: "8px" }}>
              <div>
                <h2 style={{ fontSize: "0.95rem" }}>{previewExample.title}</h2>
                <span className="st-card-sub">
                  {previewExample.category} · {THEMES[previewExample.themeId].name}
                </span>
              </div>
              <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", alignItems: "center" }}>
                <div className="st-segmented" role="group" aria-label="Preview layout">
                  <button
                    type="button"
                    className={`st-seg-btn ${previewLayout === "mobile" ? "is-active" : ""}`}
                    onClick={() => setPreviewLayout("mobile")}
                  >
                    <Smartphone size={12} /> Mobile
                  </button>
                  <button
                    type="button"
                    className={`st-seg-btn ${previewLayout === "desktop" ? "is-active" : ""}`}
                    onClick={() => setPreviewLayout("desktop")}
                  >
                    <Monitor size={12} /> Desktop
                  </button>
                </div>
                <button
                  type="button"
                  className="st-small-btn"
                  onClick={() => void handleCopyTemplateLink(previewExample)}
                  title="Copy direct shareable link to this template"
                >
                  {copiedTplId === previewExample.id ? <Check size={12} /> : <Link2 size={12} />}
                  {copiedTplId === previewExample.id ? "Copied" : "Copy Link"}
                </button>
                <button
                  type="button"
                  className="st-publish-btn"
                  style={{ padding: "6px 12px", fontSize: "0.74rem" }}
                  onClick={() => handleCustomizeInStudio(previewExample)}
                >
                  Use Template <ArrowRight size={12} />
                </button>
                <button
                  type="button"
                  className="st-icon-btn"
                  aria-label="Close preview"
                  onClick={closePreview}
                >
                  <X size={16} />
                </button>
              </div>
            </div>
            <div
              style={{
                height: "640px",
                maxHeight: "75vh",
                overflowY: "auto",
                borderRadius: "18px",
                border: "1px solid var(--nl-border)",
              }}
            >
              <InviteRenderer
                config={previewExample.buildConfig()}
                embedded
                forcedLayout={previewLayout}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
