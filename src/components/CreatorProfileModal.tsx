import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Bookmark,
  Check,
  Copy,
  FolderHeart,
  Heart,
  LogOut,
  Music2,
  Play,
  Plus,
  RefreshCw,
  Save,
  Settings2,
  Sparkles,
  Square,
  Trash2,
  X,
} from "lucide-react";
import {
  GUEST_LOCALES,
  type CreatorPreferences,
  type CreatorProfilePublic,
  type CreatorSavedItem,
  type GuestLocale,
  type InviteConfig,
  type MusicPreset,
  type ThemeId,
} from "../../shared/schema";
import { GUEST_UI_STRINGS } from "../../shared/i18n";
import { LYRIA_GENRES, LYRIA_TRACKS, resolveMusicTrack } from "../../shared/musicCatalog";
import {
  resolveShowcaseUrl,
  SHOWCASE_EXAMPLES,
  type ShowcaseExample,
} from "../../shared/showcaseCatalog";
import { THEME_LIST, THEMES } from "../../shared/themes";
import { AmbientChimePlayer } from "../engine/audioEngine";
import {
  clearProfileSession,
  deleteProfileVaultItem,
  fetchMyProfileVault,
  saveItemToProfileVault,
  toggleFavoriteTrackInProfile,
  toggleTemplateBookmarkInProfile,
  updateCreatorPreferences,
} from "../lib/creatorProfileClient";

const AVATAR_SWATCHES = [
  "#2563EB",
  "#059669",
  "#DB2777",
  "#7C3AED",
  "#EA580C",
  "#0F766E",
  "#B45309",
  "#1E293B",
];

export interface CreatorProfileModalProps {
  open: boolean;
  profile: CreatorProfilePublic | null;
  items: CreatorSavedItem[];
  currentConfig?: InviteConfig;
  onClose: () => void;
  onProfileUpdated: (profile: CreatorProfilePublic) => void;
  onItemsUpdated: (items: CreatorSavedItem[]) => void;
  onLoadSavedItem?: (item: CreatorSavedItem, asDuplicate: boolean) => void;
  onLoadBookmarkedTemplate?: (ex: ShowcaseExample) => void;
  onApplyMusicTrack?: (trackId: MusicPreset) => void;
  onApplyDefaultsToStudio?: (prefs: CreatorPreferences) => void;
  onSignedOut: () => void;
  onToast?: (msg: string) => void;
}

export const CreatorProfileModal: React.FC<CreatorProfileModalProps> = ({
  open,
  profile,
  items,
  currentConfig,
  onClose,
  onProfileUpdated,
  onItemsUpdated,
  onLoadSavedItem,
  onLoadBookmarkedTemplate,
  onApplyMusicTrack,
  onApplyDefaultsToStudio,
  onSignedOut,
  onToast,
}) => {
  const [tab, setTab] = useState<"items" | "bookmarks" | "preferences">("items");
  const [itemFilter, setItemFilter] = useState<"all" | "published" | "draft">("all");
  const [syncing, setSyncing] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [playingTrackId, setPlayingTrackId] = useState<string | null>(null);
  const audioRef = useRef<AmbientChimePlayer | null>(null);

  // Local editable preference draft
  const [nameInput, setNameInput] = useState(profile?.name ?? "");
  const [locationInput, setLocationInput] = useState(profile?.location ?? "");
  const [avatarColor, setAvatarColor] = useState(profile?.avatarColor ?? "#2563EB");
  const [prefThemeId, setPrefThemeId] = useState<ThemeId>(
    profile?.preferences.defaultThemeId ?? "cathedral-gold"
  );
  const [prefMusic, setPrefMusic] = useState<MusicPreset>(
    profile?.preferences.defaultMusicPreset ?? "cathedral-strings"
  );
  const [prefLocale, setPrefLocale] = useState<GuestLocale>(
    profile?.preferences.defaultGuestLocale ?? "en"
  );
  const [prefSignature, setPrefSignature] = useState(
    profile?.preferences.defaultHostSignature ?? ""
  );
  const [prefPinOn, setPrefPinOn] = useState(
    profile?.preferences.defaultPinEnabled ?? true
  );
  const [prefStudioTheme, setPrefStudioTheme] = useState<"bento" | "blueprint">(
    profile?.preferences.studioUiTheme ?? "bento"
  );

  useEffect(() => {
    if (!profile) return;
    setNameInput(profile.name);
    setLocationInput(profile.location);
    setAvatarColor(profile.avatarColor || "#2563EB");
    setPrefThemeId(profile.preferences.defaultThemeId);
    setPrefMusic(profile.preferences.defaultMusicPreset);
    setPrefLocale(profile.preferences.defaultGuestLocale);
    setPrefSignature(profile.preferences.defaultHostSignature);
    setPrefPinOn(profile.preferences.defaultPinEnabled);
    setPrefStudioTheme(profile.preferences.studioUiTheme);
  }, [profile]);

  useEffect(() => {
    const player = new AmbientChimePlayer();
    audioRef.current = player;
    return () => {
      player.dispose();
      audioRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!open) {
      audioRef.current?.stop();
      setPlayingTrackId(null);
      return;
    }
    setSyncing(true);
    void fetchMyProfileVault()
      .then((res) => {
        if (res.ok && res.profile) {
          onProfileUpdated(res.profile);
          if (res.items) onItemsUpdated(res.items);
        }
      })
      .finally(() => setSyncing(false));
  }, [open]);

  const filteredItems = useMemo(() => {
    if (itemFilter === "all") return items;
    return items.filter((it) => it.itemType === itemFilter);
  }, [items, itemFilter]);

  const bookmarkedExamples = useMemo(() => {
    const ids = new Set(profile?.preferences.bookmarkedTemplates ?? []);
    return SHOWCASE_EXAMPLES.filter((ex) => ids.has(ex.id));
  }, [profile?.preferences.bookmarkedTemplates]);

  const favoriteTrackMetas = useMemo(() => {
    const ids = new Set(profile?.preferences.favoriteTracks ?? []);
    return LYRIA_TRACKS.filter((t) => ids.has(t.id));
  }, [profile?.preferences.favoriteTracks]);

  if (!open || !profile) return null;

  const initials = profile.name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("") || "IC";

  const handleSaveCurrentDraft = async () => {
    if (!currentConfig) return;
    setSavingDraft(true);
    try {
      const res = await saveItemToProfileVault({
        itemType: "draft",
        title: currentConfig.headline || "Untitled Draft",
        config: currentConfig,
      });
      if (!res.ok || !res.item) {
        onToast?.(res.error || "Could not save draft.");
        return;
      }
      onItemsUpdated([res.item, ...items.filter((i) => i.id !== res.item!.id)]);
      onToast?.(`Saved "${res.item.title}" to your Creator Profile!`);
    } finally {
      setSavingDraft(false);
    }
  };

  const handleDeleteItem = async (itemId: string) => {
    const res = await deleteProfileVaultItem(itemId);
    if (!res.ok) {
      onToast?.(res.error || "Could not remove saved item.");
      return;
    }
    onItemsUpdated(items.filter((i) => i.id !== itemId));
    onToast?.("Removed item from your saved vault.");
  };

  const handleCopyUrl = async (item: CreatorSavedItem) => {
    if (!item.shareUrl) return;
    try {
      await navigator.clipboard.writeText(item.shareUrl);
      setCopiedId(item.id);
      onToast?.("Copied live share link!");
      window.setTimeout(() => setCopiedId((curr) => (curr === item.id ? null : curr)), 2000);
    } catch {
      onToast?.("Could not copy share link.");
    }
  };

  const handleTogglePlay = (trackId: MusicPreset) => {
    const player = audioRef.current;
    if (!player) return;
    if (playingTrackId === trackId) {
      player.stop();
      setPlayingTrackId(null);
      return;
    }
    const ok = player.start(trackId);
    setPlayingTrackId(ok ? trackId : null);
  };

  const handleRemoveBookmark = async (templateId: string) => {
    const res = await toggleTemplateBookmarkInProfile(templateId);
    if (res.ok && res.profile) {
      onProfileUpdated(res.profile);
      onToast?.("Removed template bookmark.");
    }
  };

  const handleRemoveFavoriteTrack = async (trackId: MusicPreset) => {
    const res = await toggleFavoriteTrackInProfile(trackId);
    if (res.ok && res.profile) {
      onProfileUpdated(res.profile);
      onToast?.("Removed track from favorites.");
    }
  };

  const handleSavePreferences = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPrefs(true);
    try {
      const res = await updateCreatorPreferences({
        name: nameInput.trim() || profile.name,
        location: locationInput.trim(),
        avatarColor,
        preferences: {
          defaultThemeId: prefThemeId,
          defaultMusicPreset: prefMusic,
          defaultGuestLocale: prefLocale,
          defaultHostSignature: prefSignature.trim(),
          defaultPinEnabled: prefPinOn,
          studioUiTheme: prefStudioTheme,
        },
      });
      if (!res.ok || !res.profile) {
        onToast?.(res.error || "Could not save preferences.");
        return;
      }
      onProfileUpdated(res.profile);
      onToast?.("Creator preferences saved to cloud profile!");
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleSignOut = () => {
    audioRef.current?.stop();
    clearProfileSession();
    onSignedOut();
    onClose();
  };

  return (
    <div
      className="st-modal-bg"
      style={{ zIndex: 115 }}
      role="dialog"
      aria-modal="true"
      aria-label="Creator Profile & Saved Vault"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="st-modal" style={{ maxWidth: "780px", width: "min(96vw, 780px)" }}>
        <div className="st-modal-head" style={{ alignItems: "center" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <div
              style={{
                width: "38px",
                height: "38px",
                borderRadius: "12px",
                background: profile.avatarColor || "#2563EB",
                color: "#fff",
                display: "grid",
                placeItems: "center",
                fontWeight: 800,
                fontSize: "0.86rem",
                flexShrink: 0,
              }}
            >
              {initials}
            </div>
            <div>
              <h2 style={{ margin: 0, fontSize: "1.02rem" }}>{profile.name}</h2>
              <div className="st-card-sub">
                {profile.email}
                {profile.location ? ` · ${profile.location}` : ""}
                {syncing ? " · Syncing..." : ""}
              </div>
            </div>
          </div>
          <div style={{ display: "flex", gap: "6px", alignItems: "center" }}>
            <button
              type="button"
              className="st-small-btn"
              title="Refresh saved items from cloud"
              onClick={() => {
                setSyncing(true);
                void fetchMyProfileVault()
                  .then((res) => {
                    if (res.ok && res.profile) {
                      onProfileUpdated(res.profile);
                      if (res.items) onItemsUpdated(res.items);
                      onToast?.("Synced cloud profile vault.");
                    }
                  })
                  .finally(() => setSyncing(false));
              }}
            >
              <RefreshCw size={12} /> Sync
            </button>
            <button type="button" className="st-icon-btn" aria-label="Close" onClick={onClose}>
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="st-segmented" role="tablist" style={{ width: "100%", marginBottom: "14px" }}>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "items"}
            className={`st-seg-btn ${tab === "items" ? "is-active is-active-mint" : ""}`}
            style={{ flex: 1, justifyContent: "center" }}
            onClick={() => setTab("items")}
          >
            <FolderHeart size={13} /> Saved Items ({items.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "bookmarks"}
            className={`st-seg-btn ${tab === "bookmarks" ? "is-active" : ""}`}
            style={{ flex: 1, justifyContent: "center" }}
            onClick={() => setTab("bookmarks")}
          >
            <Bookmark size={13} /> Bookmarks &amp; Music (
            {bookmarkedExamples.length + favoriteTrackMetas.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "preferences"}
            className={`st-seg-btn ${tab === "preferences" ? "is-active" : ""}`}
            style={{ flex: 1, justifyContent: "center" }}
            onClick={() => setTab("preferences")}
          >
            <Settings2 size={13} /> My Preferences
          </button>
        </div>

        {/* TAB 1: SAVED DRAFTS & PUBLISHED INVITATIONS */}
        {tab === "items" && (
          <div className="st-field-stack">
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                gap: "8px",
                justifyContent: "space-between",
                alignItems: "center",
              }}
            >
              <div style={{ display: "flex", gap: "6px" }}>
                {(["all", "published", "draft"] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    className={`st-subtab ${itemFilter === f ? "is-active" : ""}`}
                    onClick={() => setItemFilter(f)}
                  >
                    {f === "all"
                      ? `All (${items.length})`
                      : f === "published"
                      ? `Published (${items.filter((i) => i.itemType === "published").length})`
                      : `Drafts (${items.filter((i) => i.itemType === "draft").length})`}
                  </button>
                ))}
              </div>
              {currentConfig && (
                <button
                  type="button"
                  className="st-publish-btn"
                  style={{ padding: "7px 12px", fontSize: "0.76rem" }}
                  disabled={savingDraft}
                  onClick={() => void handleSaveCurrentDraft()}
                >
                  <Plus size={13} />
                  {savingDraft ? "Saving..." : "Save Current Studio Draft"}
                </button>
              )}
            </div>

            {filteredItems.length === 0 ? (
              <div
                style={{
                  padding: "24px 16px",
                  textAlign: "center",
                  borderRadius: "14px",
                  border: "1px dashed var(--nl-border)",
                  color: "var(--nl-muted)",
                  fontSize: "0.84rem",
                }}
              >
                No saved {itemFilter === "all" ? "items" : `${itemFilter}s`} yet. Save your current
                work-in-progress draft or publish an invitation to store it safely across devices!
              </div>
            ) : (
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fill, minmax(310px, 1fr))",
                  gap: "10px",
                  maxHeight: "48vh",
                  overflowY: "auto",
                  paddingRight: "2px",
                }}
              >
                {filteredItems.map((item) => {
                  const th = THEMES[item.themeId];
                  return (
                    <article
                      key={item.id}
                      style={{
                        border: "1px solid var(--nl-border)",
                        borderRadius: "14px",
                        padding: "12px",
                        background: "var(--nl-card)",
                        display: "flex",
                        flexDirection: "column",
                        gap: "8px",
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                        <span
                          style={{
                            width: "32px",
                            height: "32px",
                            borderRadius: "9px",
                            background: `linear-gradient(145deg, ${th?.palette.coverBg ?? "#1e293b"}, ${th?.palette.accent ?? "#38bdf8"})`,
                            flexShrink: 0,
                          }}
                        />
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div
                            style={{
                              fontWeight: 700,
                              fontSize: "0.88rem",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              whiteSpace: "nowrap",
                            }}
                          >
                            {item.title}
                          </div>
                          <div className="st-card-sub">
                            {item.itemType === "published" ? "● Published" : "○ Draft"} ·{" "}
                            {item.occasion} · {th?.name ?? item.themeId}
                          </div>
                        </div>
                      </div>
                      <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                        {onLoadSavedItem && (
                          <>
                            <button
                              type="button"
                              className="st-small-btn"
                              style={{
                                background: "var(--nl-cta-bg)",
                                color: "var(--nl-cta-ink)",
                                borderColor: "var(--nl-cta-bg)",
                              }}
                              onClick={() => {
                                onLoadSavedItem(item, false);
                                onClose();
                              }}
                            >
                              Open in Studio
                            </button>
                            <button
                              type="button"
                              className="st-small-btn"
                              title="Reuse this template as a fresh draft for a new event"
                              onClick={() => {
                                onLoadSavedItem(item, true);
                                onClose();
                              }}
                            >
                              Duplicate
                            </button>
                          </>
                        )}
                        {item.shareUrl && (
                          <button
                            type="button"
                            className="st-small-btn"
                            onClick={() => void handleCopyUrl(item)}
                          >
                            {copiedId === item.id ? <Check size={11} /> : <Copy size={11} />}
                            {copiedId === item.id ? "Copied" : "Link"}
                          </button>
                        )}
                        <button
                          type="button"
                          className="st-small-btn"
                          style={{ marginLeft: "auto", color: "#dc2626" }}
                          aria-label={`Delete ${item.title}`}
                          onClick={() => void handleDeleteItem(item.id)}
                        >
                          <Trash2 size={11} />
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: BOOKMARKED TEMPLATES & FAVORITE GOOGLE LYRIA TRACKS */}
        {tab === "bookmarks" && (
          <div className="st-field-stack" style={{ maxHeight: "54vh", overflowY: "auto" }}>
            <div>
              <h3 style={{ margin: "0 0 8px", fontSize: "0.86rem" }}>
                Bookmarked Templates ({bookmarkedExamples.length})
              </h3>
              {bookmarkedExamples.length === 0 ? (
                <p className="st-card-sub" style={{ margin: 0 }}>
                  Click the <strong>☆ Save</strong> button on any of the 64 templates in the Gallery
                  or Examples modal to keep your go-to templates here.
                </p>
              ) : (
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fill, minmax(210px, 1fr))",
                    gap: "10px",
                  }}
                >
                  {bookmarkedExamples.map((ex) => (
                    <div
                      key={ex.id}
                      style={{
                        border: "1px solid var(--nl-border)",
                        borderRadius: "12px",
                        overflow: "hidden",
                        background: "var(--nl-card)",
                      }}
                    >
                      <img
                        src={resolveShowcaseUrl(ex.previewImage)}
                        alt={ex.title}
                        style={{ width: "100%", height: "96px", objectFit: "cover", display: "block" }}
                      />
                      <div style={{ padding: "8px" }}>
                        <div style={{ fontWeight: 700, fontSize: "0.78rem" }}>{ex.title}</div>
                        <div className="st-card-sub" style={{ marginBottom: "6px" }}>
                          {ex.category}
                        </div>
                        <div style={{ display: "flex", gap: "6px" }}>
                          {onLoadBookmarkedTemplate && (
                            <button
                              type="button"
                              className="st-small-btn"
                              onClick={() => {
                                onLoadBookmarkedTemplate(ex);
                                onClose();
                              }}
                            >
                              Use Template
                            </button>
                          )}
                          <button
                            type="button"
                            className="st-small-btn"
                            style={{ marginLeft: "auto" }}
                            onClick={() => void handleRemoveBookmark(ex.id)}
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div style={{ paddingTop: "10px", borderTop: "1px solid var(--nl-border)" }}>
              <h3 style={{ margin: "0 0 8px", fontSize: "0.86rem" }}>
                Favorite Google Lyria Soundtracks ({favoriteTrackMetas.length})
              </h3>
              {favoriteTrackMetas.length === 0 ? (
                <p className="st-card-sub" style={{ margin: 0 }}>
                  Click the <strong>♥</strong> button beside any of the 60 Google Lyria soundtracks
                  in Studio to build your personal soundtrack crate.
                </p>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                  {favoriteTrackMetas.map((track) => {
                    const playing = playingTrackId === track.id;
                    return (
                      <div
                        key={track.id}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "8px",
                          padding: "8px 10px",
                          borderRadius: "10px",
                          border: "1px solid var(--nl-border)",
                          background: "var(--nl-card)",
                        }}
                      >
                        <Music2 size={14} style={{ color: "var(--nl-accent)", flexShrink: 0 }} />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontWeight: 700, fontSize: "0.8rem" }}>{track.title}</div>
                          <div className="st-card-sub">
                            {track.genre} · {track.instruments}
                          </div>
                        </div>
                        <button
                          type="button"
                          className="st-small-btn"
                          onClick={() => handleTogglePlay(track.id)}
                        >
                          {playing ? <Square size={11} /> : <Play size={11} />}
                          {playing ? "Stop" : "Play"}
                        </button>
                        {onApplyMusicTrack && (
                          <button
                            type="button"
                            className="st-small-btn"
                            onClick={() => {
                              onApplyMusicTrack(track.id);
                              onToast?.(`Applied "${track.title}"`);
                              onClose();
                            }}
                          >
                            Use
                          </button>
                        )}
                        <button
                          type="button"
                          className="st-small-btn"
                          title="Remove from favorites"
                          onClick={() => void handleRemoveFavoriteTrack(track.id)}
                        >
                          <Heart size={11} fill="currentColor" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 3: SAVED PREFERENCES & BRAND DEFAULTS */}
        {tab === "preferences" && (
          <form onSubmit={(e) => void handleSavePreferences(e)} className="st-field-stack">
            <div className="st-field-row">
              <label className="st-label">
                Display Name
                <input
                  className="st-input"
                  value={nameInput}
                  maxLength={80}
                  onChange={(e) => setNameInput(e.target.value)}
                  required
                />
              </label>
              <label className="st-label">
                City / Location
                <input
                  className="st-input"
                  value={locationInput}
                  maxLength={80}
                  onChange={(e) => setLocationInput(e.target.value)}
                  placeholder="Chicago, USA"
                />
              </label>
            </div>

            <div>
              <div className="st-label" style={{ marginBottom: "6px" }}>Profile Avatar Color</div>
              <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                {AVATAR_SWATCHES.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    aria-label={`Avatar color ${hex}`}
                    onClick={() => setAvatarColor(hex)}
                    style={{
                      width: "26px",
                      height: "26px",
                      borderRadius: "999px",
                      background: hex,
                      border: avatarColor === hex ? "3px solid var(--nl-ink)" : "2px solid transparent",
                      cursor: "pointer",
                    }}
                  />
                ))}
              </div>
            </div>

            <div className="st-field-row">
              <label className="st-label">
                Default Signature Theme (30 Themes)
                <select
                  className="st-select"
                  value={prefThemeId}
                  onChange={(e) => setPrefThemeId(e.target.value as ThemeId)}
                >
                  {THEME_LIST.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="st-label">
                Default Google Lyria Soundtrack (60 Tracks)
                <select
                  className="st-select"
                  value={resolveMusicTrack(prefMusic)?.id ?? "none"}
                  onChange={(e) => setPrefMusic(e.target.value as MusicPreset)}
                >
                  {LYRIA_GENRES.map((genre) => (
                    <optgroup key={genre} label={genre}>
                      {LYRIA_TRACKS.filter((t) => t.genre === genre).map((t) => (
                        <option key={t.id} value={t.id}>
                          ♪ {t.title}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                  <option value="none">Silent (No Music)</option>
                </select>
              </label>
            </div>

            <div className="st-field-row">
              <label className="st-label">
                Default Guest Language (10 Languages)
                <select
                  className="st-select"
                  value={prefLocale}
                  onChange={(e) => setPrefLocale(e.target.value as GuestLocale)}
                >
                  {GUEST_LOCALES.map((code) => (
                    <option key={code} value={code}>
                      {GUEST_UI_STRINGS[code].nativeLabel} ({code.toUpperCase()})
                    </option>
                  ))}
                </select>
              </label>
              <label className="st-label">
                Studio Workspace Theme
                <select
                  className="st-select"
                  value={prefStudioTheme}
                  onChange={(e) => setPrefStudioTheme(e.target.value as "bento" | "blueprint")}
                >
                  <option value="bento">Light Bento</option>
                  <option value="blueprint">Dark Blueprint</option>
                </select>
              </label>
            </div>

            <label className="st-label">
              Default Host / Brand Signature (applied to future invites)
              <input
                className="st-input"
                value={prefSignature}
                maxLength={110}
                onChange={(e) => setPrefSignature(e.target.value)}
                placeholder="e.g. Hosted by The Merchant Family · or · Navigators Circle"
              />
            </label>

            <label className="st-music-check" style={{ fontSize: "0.8rem" }}>
              <input
                type="checkbox"
                checked={prefPinOn}
                onChange={(e) => setPrefPinOn(e.target.checked)}
              />
              <span>Enable Master Invitation PIN Lock by default on new invitations</span>
            </label>

            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                gap: "8px",
                justifyContent: "space-between",
                alignItems: "center",
                paddingTop: "8px",
                borderTop: "1px solid var(--nl-border)",
              }}
            >
              <button
                type="button"
                className="st-small-btn"
                style={{ color: "#dc2626" }}
                onClick={handleSignOut}
              >
                <LogOut size={12} /> Sign Out
              </button>
              <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                {onApplyDefaultsToStudio && (
                  <button
                    type="button"
                    className="st-small-btn"
                    onClick={() => {
                      onApplyDefaultsToStudio({
                        ...profile.preferences,
                        defaultThemeId: prefThemeId,
                        defaultMusicPreset: prefMusic,
                        defaultGuestLocale: prefLocale,
                        defaultHostSignature: prefSignature.trim(),
                        defaultPinEnabled: prefPinOn,
                        studioUiTheme: prefStudioTheme,
                      });
                      onClose();
                    }}
                  >
                    <Sparkles size={12} /> Apply My Defaults Now
                  </button>
                )}
                <button type="submit" className="st-publish-btn" disabled={savingPrefs}>
                  <Save size={13} />
                  {savingPrefs ? "Saving..." : "Save Preferences"}
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
