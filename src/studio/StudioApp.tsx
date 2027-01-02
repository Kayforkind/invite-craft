import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Bot,
  Camera,
  Check,
  CheckCircle2,
  ClipboardList,
  Code2,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileJson,
  FolderOpen,
  Github,
  Globe,
  Heart,
  ImageDown,
  Images,
  KeyRound,
  Link2,
  Lock,
  MapPin,
  Monitor,
  Moon,
  Music2,
  Palette,
  Play,
  Plus,
  Printer,
  QrCode,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Smartphone,
  Sparkles,
  Square,
  Sun,
  Trash2,
  Unlock,
  Upload,
  UserPlus,
  Users,
  Wand2,
  X,
} from "lucide-react";
import {
  EVENT_ICONS,
  GUEST_LOCALES,
  inviteConfigSchema,
  sanitizeSlug,
  type BlessingRecord,
  type CardFormatId,
  type CoverStyle,
  type CreatorPreferences,
  type CreatorProfilePublic,
  type CreatorSavedItem,
  type EventItem,
  type GuestLocale,
  type GuestPhotoRecord,
  type InviteConfig,
  type InviteFeatures,
  type LayoutTarget,
  type MapDisplayMode,
  type MotionStyleId,
  type MusicPreset,
  type RitualTypeId,
  type RsvpAnalytics,
  type RsvpRecord,
  type ThemeId,
} from "../../shared/schema";
import { GUEST_UI_STRINGS } from "../../shared/i18n";
import {
  CARD_FORMAT_META,
  COVER_TRANSITION_META,
  MOTION_STYLE_META,
  RITUAL_META,
} from "../../shared/culturalConfig";
import { BILINGUAL_PRESETS, findBilingualPreset } from "../../shared/bilingualPresets";
import {
  auditInviteContent,
  isAllowedMapUrl,
  isAllowedPhotoAlbumUrl,
} from "../../shared/contentGuard";
import {
  LYRIA_GENRES,
  LYRIA_TRACKS,
  resolveMusicTrack,
  type LyriaGenre,
} from "../../shared/musicCatalog";
import { generateRandomPin, isValidPin } from "../../shared/pinCrypto";
import {
  resolveShowcaseUrl,
  SHOWCASE_ARTWORK,
  SHOWCASE_CATEGORIES,
  SHOWCASE_EXAMPLES,
  type ShowcaseCategory,
  type ShowcaseExample,
} from "../../shared/showcaseCatalog";
import { clonePreset, THEME_LIST, THEMES } from "../../shared/themes";
import { encodeConfigToHash } from "../../shared/urlCodec";
import { CreatorProfileModal } from "../components/CreatorProfileModal";
import { ForgotPinModal, saveToHostVault } from "../components/ForgotPinModal";
import {
  AgentMcpQuickModal,
  LoadPublishedInviteModal,
  PersonalizedGuestLinksModal,
} from "../components/HostToolsModals";
import { NlRegistrationModal } from "../components/NlRegistrationModal";
import { AmbientChimePlayer } from "../engine/audioEngine";
import { InviteRenderer, type InviteSectionId } from "../engine/InviteRenderer";
import { prepareArchivalStandaloneHtml } from "../engine/htmlExporter";
import { generateOgCardWebpBlob } from "../engine/ogCardExporter";
import { generateStoryCardBlob } from "../engine/storyCardExporter";
import { processImageToWebp } from "../engine/webpProcessor";
import { apiUrl } from "../lib/apiBase";
import {
  fetchMyProfileVault,
  getProfileSessionHeader,
  getStoredProfileSession,
  saveItemToProfileVault,
  toggleFavoriteTrackInProfile,
  toggleTemplateBookmarkInProfile,
} from "../lib/creatorProfileClient";
import {
  initNlTelemetrySession,
  isNlRegistered,
  trackNlEvent,
} from "../lib/nlTelemetry";
import "../styles/studio.css";

type StudioMode = "quick" | "custom";
type CustomPageId = "cover" | "hero" | "date" | "events" | "story" | "venue";
type MobileTab = "theme" | "details" | "events" | "preview";

interface HostedState {
  slug: string;
  shareUrl: string;
  manageToken: string;
  mode: "hosted" | "hash";
}

const STORAGE_DRAFT_KEY = "nl_invitecraft_draft_v5";
const STORAGE_HOSTED_KEY = "nl_invitecraft_hosted_v1";

const OCCASION_OPTIONS = [
  "Christian Cathedral Wedding",
  "Eastern Orthodox Crowning",
  "Infant Baptism & Christening",
  "First Holy Communion",
  "Christmas Eve Candlelight",
  "Easter Sunrise Cloister",
  "Jewish Chuppah Wedding",
  "Bar Mitzvah Celebration",
  "Bat Mitzvah Gala",
  "Passover Seder Feast",
  "Hanukkah Candlelight Salon",
  "Nikah & Walima",
  "Eid Mubarak Feast",
  "Mehndi & Qawwali Night",
  "Ramadan Grand Iftar",
  "Aqiqah & Naming Blessing",
  "Hindu Royal Palace Wedding",
  "South Indian Temple Muhurtham",
  "Royal Sangeet & Mehendi",
  "Diwali Festival of Lights",
  "Sikh Anand Karaj",
  "Buddhist Lotus Blessing",
  "Shinto Shrine Wedding",
  "Persian Sofreh Aghd",
  "Jain Marble Temple Blessing",
  "Parsi Navjote & Heritage Feast",
  "Lake Como Villa Wedding",
  "Chinese Imperial Tea Ceremony",
  "Korean Hanok Paebaek",
  "Santorini Cliffside Vows",
  "Nigerian Royal Owambe",
  "French Château Wedding",
  "Quinceañera Hacienda Gala",
  "Black-Tie Penthouse Gala",
  "Silver & Golden Anniversary",
  "Grand Estate Jubilee",
  "Conservatory Baby Shower",
  "Executive Leadership Summit",
  "Charity Art & Museum Gala",
  "Celebration of Life",
  "Anime Watch-Party",
  "Cosplay Meet-Up",
  "Arcade & LAN Night",
  "Manga Sketch Jam",
  "Product Launch Keynote",
  "Founder Fireside",
  "AI Hackathon",
  "Executive Board Meeting",
  "Design Workshop",
  "Company Town Hall",
  "Housewarming Party",
  "Book Club & Matcha",
  "Game-Day Watch Party",
  "Friendsgiving Potluck",
  "Supper Club Dinner",
  "Run Club & Social",
  "Rooftop Cinema",
  "New Home Announcement",
  "Birth Announcement",
  "Save-the-Date Announcement",
  "Startup Launch Announcement",
  "Academic Announcement",
  "Studio Opening Announcement",
  "Game Reveal Announcement",
];

const THEME_MONOGRAMS: Record<ThemeId, string> = {
  "cathedral-gold": "G&D",
  "sapphire-silver": "D&M",
  "emerald-arch": "Z&A",
  "crimson-folio": "A&A",
  "saffron-royal": "ॐ",
  "kyoto-cedar": "花",
  "ivory-wax": "C&J",
  "botanical-garden": "✿",
  "hacienda-terracotta": "XV",
  "midnight-deco": "VIP",
  "anime-sakura-cel": "桜",
  "shonen-cyber-neon": "NEO",
  "shoujo-starlight": "★",
  "manga-ink-vermilion": "印",
  "swiss-editorial": "01",
  "founder-obsidian": "v3",
  "boardroom-frost": "Q3",
  "hackathon-matrix": "</>",
  "academic-oxford": "PhD",
  "lofi-matcha-cafe": "茶",
  "amalfi-citrus": "🍋",
  "synthwave-arcade": "P1",
  "varsity-stadium": "🏆",
  "velvet-speakeasy": "✦",
  "autumn-harvest": "🍁",
  "pastel-cloud-nursery": "♡",
  "nordic-birch": "⌂",
  "watercolor-storybook": "E&O",
  "desert-terracotta": "☀",
  "tropical-sunset-cove": "5K",
};

type ThemeGroupFilter = "All" | "Heritage" | "Anime" | "Meetings" | "Social" | "Announcements";

const THEME_GROUP_BY_ID: Record<ThemeId, Exclude<ThemeGroupFilter, "All">> = {
  "cathedral-gold": "Heritage",
  "sapphire-silver": "Heritage",
  "emerald-arch": "Heritage",
  "crimson-folio": "Heritage",
  "saffron-royal": "Heritage",
  "kyoto-cedar": "Heritage",
  "ivory-wax": "Heritage",
  "botanical-garden": "Heritage",
  "hacienda-terracotta": "Heritage",
  "midnight-deco": "Heritage",
  "anime-sakura-cel": "Anime",
  "shonen-cyber-neon": "Anime",
  "shoujo-starlight": "Anime",
  "manga-ink-vermilion": "Anime",
  "swiss-editorial": "Meetings",
  "founder-obsidian": "Meetings",
  "boardroom-frost": "Meetings",
  "hackathon-matrix": "Meetings",
  "academic-oxford": "Meetings",
  "lofi-matcha-cafe": "Social",
  "amalfi-citrus": "Social",
  "synthwave-arcade": "Social",
  "varsity-stadium": "Social",
  "velvet-speakeasy": "Social",
  "autumn-harvest": "Social",
  "pastel-cloud-nursery": "Announcements",
  "nordic-birch": "Announcements",
  "watercolor-storybook": "Announcements",
  "desert-terracotta": "Announcements",
  "tropical-sunset-cove": "Announcements",
};

const CUSTOM_PAGES: Array<{ id: CustomPageId; step: number; label: string; section: InviteSectionId }> = [
  { id: "cover", step: 1, label: "1. Cover & Style", section: "cover" },
  { id: "hero", step: 2, label: "2. Hero & Art", section: "hero" },
  { id: "date", step: 3, label: "3. Date & Timer", section: "date" },
  { id: "events", step: 4, label: "4. Events & Maps", section: "events" },
  { id: "story", step: 5, label: "5. Story & Gala", section: "story" },
  { id: "venue", step: 6, label: "6. Maps & RSVP", section: "venue" },
];

const EXAMPLE_CATEGORY_TABS: Array<"All" | ShowcaseCategory> = [
  "All",
  ...SHOWCASE_CATEGORIES,
];

const StockArtPicker: React.FC<{
  selectedUrl: string;
  onPick: (url: string) => void;
  onUploadFile: (file: File | undefined) => void;
  onClear?: () => void;
}> = ({ selectedUrl, onPick, onUploadFile, onClear }) => {
  const [artCat, setArtCat] = useState<string>("All");
  const artItems =
    artCat === "All"
      ? SHOWCASE_ARTWORK
      : SHOWCASE_ARTWORK.filter((a) => a.category === artCat);
  return (
    <div style={{ marginTop: "4px" }}>
      <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", alignItems: "center" }}>
        <label className="st-small-btn" style={{ cursor: "pointer" }}>
          <Upload size={12} /> Upload WebP/Photo
          <input
            type="file"
            accept="image/*"
            style={{ display: "none" }}
            onChange={(e) => onUploadFile(e.target.files?.[0])}
          />
        </label>
        {selectedUrl && onClear && (
          <button type="button" className="st-small-btn" onClick={onClear}>
            Clear Image
          </button>
        )}
        <select
          className="st-select"
          aria-label="Filter gallery artwork category"
          style={{ width: "auto", padding: "4px 8px", fontSize: "0.72rem" }}
          value={artCat}
          onChange={(e) => setArtCat(e.target.value)}
        >
          <option value="All">All {SHOWCASE_ARTWORK.length} Artworks</option>
          <option value="Christian">Christian</option>
          <option value="Judaism">Judaism</option>
          <option value="Islam">Islam</option>
          <option value="Hindu & Dharmic">Hindu &amp; Dharmic</option>
          <option value="World Faiths">World Faiths</option>
          <option value="Global Weddings">Global Weddings</option>
          <option value="Milestones & Galas">Milestones &amp; Galas</option>
          <option value="Anime & Pop Culture">Anime &amp; Pop Culture</option>
          <option value="Modern Meetings & Tech">Modern Meetings &amp; Tech</option>
          <option value="Social & Get-Togethers">Social &amp; Get-Togethers</option>
          <option value="Announcements & Launches">Announcements &amp; Launches</option>
        </select>
      </div>
      <div className="st-art-strip">
        {artItems.map((art) => (
          <button
            key={art.id}
            type="button"
            title={`${art.label} (${art.category})`}
            className={`st-art-thumb ${selectedUrl === art.src ? "is-active" : ""}`}
            onClick={() => onPick(art.src)}
          >
            <img src={resolveShowcaseUrl(art.src)} alt={art.label} loading="lazy" />
          </button>
        ))}
      </div>
    </div>
  );
};

function findTemplateFromQueryParam(): ShowcaseExample | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = (new URLSearchParams(window.location.search).get("template") ?? "").trim().toLowerCase();
    if (!raw) return null;
    return SHOWCASE_EXAMPLES.find((ex) => ex.id.toLowerCase() === raw) ?? null;
  } catch {
    return null;
  }
}

export const StudioApp: React.FC = () => {
  const initialUrlTemplate = useMemo(() => findTemplateFromQueryParam(), []);
  const [config, setConfig] = useState<InviteConfig>(() => {
    if (initialUrlTemplate) {
      return initialUrlTemplate.buildConfig();
    }
    try {
      const saved = localStorage.getItem(STORAGE_DRAFT_KEY);
      if (saved) {
        const parsed = inviteConfigSchema.safeParse(JSON.parse(saved));
        if (parsed.success) return parsed.data;
      }
    } catch {
      // ignore corrupt local draft
    }
    return SHOWCASE_EXAMPLES[0]!.buildConfig();
  });

  const [studioMode, setStudioMode] = useState<StudioMode>("quick");
  const [customPage, setCustomPage] = useState<CustomPageId>("cover");
  const [mobileTab, setMobileTab] = useState<MobileTab>("theme");
  const [studioTheme, setStudioTheme] = useState<"bento" | "blueprint">("bento");
  const [coverResetKey, setCoverResetKey] = useState(0);
  const [previewPinLock, setPreviewPinLock] = useState(false);

  // Studio Google Lyria live soundtrack auditioning
  const studioAudioRef = useRef<AmbientChimePlayer | null>(null);
  const [studioAudioPlaying, setStudioAudioPlaying] = useState(false);
  const selectedLyriaTrack = useMemo(
    () => resolveMusicTrack(config.musicPreset),
    [config.musicPreset]
  );

  useEffect(() => {
    const player = new AmbientChimePlayer();
    studioAudioRef.current = player;
    return () => {
      player.dispose();
      studioAudioRef.current = null;
    };
  }, []);

  useEffect(() => {
    studioAudioRef.current?.setVolume(config.musicVolume ?? 0.68);
  }, [config.musicVolume]);

  useEffect(() => {
    studioAudioRef.current?.setPreset(config.musicPreset, config.customMusicUrl ?? "");
    if (!config.features.ambientMusic || (!config.customMusicUrl?.trim() && config.musicPreset === "none")) {
      studioAudioRef.current?.stop();
      setStudioAudioPlaying(false);
    }
  }, [config.musicPreset, config.customMusicUrl, config.features.ambientMusic]);

  const handleToggleStudioAudio = () => {
    if (!studioAudioRef.current || (!config.customMusicUrl?.trim() && config.musicPreset === "none")) return;
    if (!config.features.ambientMusic) {
      setConfig((prev) => ({
        ...prev,
        features: { ...prev.features, ambientMusic: true },
      }));
    }
    const playing = studioAudioRef.current.toggle(
      config.musicPreset,
      config.customMusicUrl ?? "",
      config.musicVolume ?? 0.68
    );
    setStudioAudioPlaying(playing);
  };

  const [audioUploading, setAudioUploading] = useState(false);
  const [storyCardBusy, setStoryCardBusy] = useState(false);
  const [loadInviteModalOpen, setLoadInviteModalOpen] = useState(false);
  const [guestLinksModalOpen, setGuestLinksModalOpen] = useState(false);
  const [agentMcpModalOpen, setAgentMcpModalOpen] = useState(false);
  const [hostDashTab, setHostDashTab] = useState<"rsvps" | "blessings" | "photos">("rsvps");
  const [rsvpSearch, setRsvpSearch] = useState("");
  const [rsvpFilter, setRsvpFilter] = useState<"all" | "accept" | "decline" | "shuttle" | "checked_in">("all");
  const [rsvpAnalytics, setRsvpAnalytics] = useState<RsvpAnalytics | null>(null);
  const [hostBlessings, setHostBlessings] = useState<BlessingRecord[]>([]);
  const [hostPhotos, setHostPhotos] = useState<GuestPhotoRecord[]>([]);
  const [checkInCodeInput, setCheckInCodeInput] = useState("");
  const [checkInBusy, setCheckInBusy] = useState(false);
  const [plannerLinkUrl, setPlannerLinkUrl] = useState("");
  const [plannerBusy, setPlannerBusy] = useState(false);
  const [tableDrafts, setTableDrafts] = useState<Record<string, string>>({});

  // Creator Profile, Saved Preferences & Cloud Items Vault (v2.4.0)
  const [creatorProfile, setCreatorProfile] = useState<CreatorProfilePublic | null>(
    () => getStoredProfileSession()?.profile ?? null
  );
  const [savedVaultItems, setSavedVaultItems] = useState<CreatorSavedItem[]>([]);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [savingDraftToProfile, setSavingDraftToProfile] = useState(false);
  const [dismissedProfileBanner, setDismissedProfileBanner] = useState(false);
  const [themeGroupFilter, setThemeGroupFilter] = useState<ThemeGroupFilter>("All");
  const [musicGenreFilter, setMusicGenreFilter] = useState<"All" | "Favorites" | LyriaGenre>("All");

  // Creator Registration / Profile Gate: browse & edit 100% freely; encourage free Creator Profile for saving & publishing
  const [creatorRegModalOpen, setCreatorRegModalOpen] = useState(false);
  const [creatorRegActionLabel, setCreatorRegActionLabel] = useState("publish & save your invitation");
  const pendingCreatorActionRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return initNlTelemetrySession("invite-studio");
  }, []);

  useEffect(() => {
    if (!getStoredProfileSession()) return;
    void fetchMyProfileVault().then((res) => {
      if (res.ok && res.profile) {
        setCreatorProfile(res.profile);
        setSavedVaultItems(res.items ?? []);
        if (res.profile.preferences.studioUiTheme) {
          setStudioTheme(res.profile.preferences.studioUiTheme);
        }
      }
    });
  }, []);

  const requireCreatorRegistration = (actionLabel: string, onAllowed: () => void) => {
    if (creatorProfile || isNlRegistered()) {
      onAllowed();
      return;
    }
    pendingCreatorActionRef.current = onAllowed;
    setCreatorRegActionLabel(actionLabel);
    setCreatorRegModalOpen(true);
  };

  const requireCreatorProfile = (actionLabel: string, onAuthed: () => void) => {
    if (creatorProfile) {
      onAuthed();
      return;
    }
    pendingCreatorActionRef.current = onAuthed;
    setCreatorRegActionLabel(actionLabel);
    setCreatorRegModalOpen(true);
  };

  const handleSaveDraftToProfile = () => {
    requireCreatorProfile("save your draft & preferences to your cloud Creator Profile", () => {
      void (async () => {
        setSavingDraftToProfile(true);
        try {
          const res = await saveItemToProfileVault({
            itemType: "draft",
            title: config.headline || "Untitled Draft",
            config,
          });
          if (!res.ok || !res.item) {
            showToast(res.error || "Could not save draft to profile.");
            return;
          }
          setSavedVaultItems((prev) => [res.item!, ...prev.filter((i) => i.id !== res.item!.id)]);
          showToast(`Saved "${res.item.title}" to your Creator Profile!`);
        } finally {
          setSavingDraftToProfile(false);
        }
      })();
    });
  };

  const handleApplyProfileDefaults = (prefs: CreatorPreferences) => {
    const def = THEMES[prefs.defaultThemeId];
    setConfig((prev) => ({
      ...prev,
      themeId: prefs.defaultThemeId,
      coverStyle: def.defaultCover,
      revealStyle: def.defaultReveal,
      particleStyle: def.defaultParticles,
      musicPreset: prefs.defaultMusicPreset,
      guestLocale: prefs.defaultGuestLocale,
      partnerOne: prefs.defaultHostSignature || prev.partnerOne,
      accessControl: {
        ...prev.accessControl,
        invitePinEnabled: prefs.defaultPinEnabled,
        invitePin:
          prefs.defaultPinEnabled && !prev.accessControl.invitePin
            ? generateRandomPin(4)
            : prev.accessControl.invitePin,
      },
    }));
    setStudioTheme(prefs.studioUiTheme);
    setCoverResetKey((k) => k + 1);
    showToast("Applied your saved Creator Profile defaults!");
  };

  const handleToggleFavoriteTrack = (trackId: MusicPreset) => {
    if (trackId === "none") return;
    requireCreatorProfile("favorite Google Lyria soundtracks for future events", () => {
      void toggleFavoriteTrackInProfile(trackId).then((res) => {
        if (res.ok && res.profile) {
          setCreatorProfile(res.profile);
          showToast(
            res.favorited
              ? "Added soundtrack to your Profile favorites!"
              : "Removed soundtrack from favorites."
          );
        }
      });
    });
  };

  const handleToggleBookmarkTemplate = (ex: ShowcaseExample, e: React.MouseEvent) => {
    e.stopPropagation();
    requireCreatorProfile(`bookmark "${ex.title}" for future events`, () => {
      void toggleTemplateBookmarkInProfile(ex.id).then((res) => {
        if (res.ok && res.profile) {
          setCreatorProfile(res.profile);
          showToast(
            res.bookmarked
              ? `Bookmarked "${ex.title}" in your Profile!`
              : `Removed "${ex.title}" from bookmarks.`
          );
        }
      });
    });
  };

  const visibleThemes = useMemo(
    () =>
      themeGroupFilter === "All"
        ? THEME_LIST
        : THEME_LIST.filter((t) => THEME_GROUP_BY_ID[t.id] === themeGroupFilter),
    [themeGroupFilter]
  );

  const visibleLyriaTracks = useMemo(() => {
    if (musicGenreFilter === "All") return LYRIA_TRACKS;
    if (musicGenreFilter === "Favorites") {
      const favs = new Set(creatorProfile?.preferences.favoriteTracks ?? []);
      return LYRIA_TRACKS.filter((t) => favs.has(t.id));
    }
    return LYRIA_TRACKS.filter((t) => t.genre === musicGenreFilter);
  }, [musicGenreFilter, creatorProfile?.preferences.favoriteTracks]);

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
  const [copiedPinSheet, setCopiedPinSheet] = useState(false);

  // Modals
  const [examplesModalOpen, setExamplesModalOpen] = useState(false);
  const [exampleCategory, setExampleCategory] = useState<"All" | ShowcaseCategory>("All");
  const [exampleQuery, setExampleQuery] = useState("");
  const [forgotPinModalOpen, setForgotPinModalOpen] = useState(false);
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
      // safe skip
    }
  }, [config]);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3600);
  };

  useEffect(() => {
    if (!initialUrlTemplate) return;
    showToast(`Loaded "${initialUrlTemplate.title}" — customize any page!`);
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete("template");
      window.history.replaceState({}, "", url.toString());
    } catch {
      // ignore
    }
  }, [initialUrlTemplate]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (agentMcpModalOpen) setAgentMcpModalOpen(false);
      else if (examplesModalOpen) setExamplesModalOpen(false);
      else if (publishModalOpen) setPublishModalOpen(false);
      else if (qrModalOpen) setQrModalOpen(false);
      else if (rsvpModalOpen) setRsvpModalOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [agentMcpModalOpen, examplesModalOpen, publishModalOpen, qrModalOpen, rsvpModalOpen]);

  const filteredRsvps = useMemo(() => {
    const q = rsvpSearch.trim().toLowerCase();
    return rsvps.filter((r) => {
      if (rsvpFilter === "accept" && r.status !== "accept") return false;
      if (rsvpFilter === "decline" && r.status !== "decline") return false;
      if (rsvpFilter === "shuttle" && !r.shuttleNeeded) return false;
      if (rsvpFilter === "checked_in" && !r.checkedIn) return false;
      if (!q) return true;
      return (
        r.guestName.toLowerCase().includes(q) ||
        (r.tableLabel || "").toLowerCase().includes(q) ||
        (r.dietary || "").toLowerCase().includes(q) ||
        (r.allergies || "").toLowerCase().includes(q) ||
        r.note.toLowerCase().includes(q) ||
        r.attendingEvents.some((ev) => ev.toLowerCase().includes(q))
      );
    });
  }, [rsvps, rsvpSearch, rsvpFilter]);

  // Real-time anti-phishing & map-allowlist safety check
  const safetyAudit = useMemo(
    () => auditInviteContent(config, sanitizeSlug(customSlugInput) || undefined),
    [config, customSlugInput]
  );

  const activePreviewSection: InviteSectionId | undefined = useMemo(() => {
    if (studioMode !== "custom") return undefined;
    return CUSTOM_PAGES.find((p) => p.id === customPage)?.section;
  }, [studioMode, customPage]);

  const filteredExamples = useMemo(() => {
    const q = exampleQuery.trim().toLowerCase();
    return SHOWCASE_EXAMPLES.filter((ex) => {
      if (exampleCategory !== "All" && ex.category !== exampleCategory) return false;
      if (!q) return true;
      return (
        ex.title.toLowerCase().includes(q) ||
        ex.occasion.toLowerCase().includes(q) ||
        ex.category.toLowerCase().includes(q) ||
        ex.badge.toLowerCase().includes(q)
      );
    });
  }, [exampleCategory, exampleQuery]);

  const lockedEventsCount = useMemo(
    () => config.events.filter((ev) => ev.pinEnabled).length,
    [config.events]
  );

  const updateAccessControl = (patch: Partial<InviteConfig["accessControl"]>) => {
    setConfig((prev) => ({
      ...prev,
      accessControl: { ...prev.accessControl, ...patch },
    }));
  };

  const handleGenerateAllEventPins = () => {
    setConfig((prev) => ({
      ...prev,
      events: prev.events.map((ev) => ({
        ...ev,
        pinEnabled: true,
        pin: generateRandomPin(4),
      })),
    }));
    showToast("Generated unique PINs for every event!");
  };

  const effectiveShareUrl = useMemo(() => {
    if (hosted?.shareUrl) return hosted.shareUrl;
    const origin =
      typeof window !== "undefined"
        ? `${window.location.origin}${window.location.pathname}`
        : "https://navigatorslab.com/invite/";
    const { hash } = encodeConfigToHash(config);
    return `${origin}${hash}`;
  }, [hosted, config]);

  const displayUrlShort = useMemo(() => {
    if (hosted?.mode === "hosted") {
      return hosted.shareUrl.replace(/^https?:\/\//, "");
    }
    const slugPreview = sanitizeSlug(customSlugInput || config.headline) || "your-invite";
    return `navigatorslab.com/invite/${slugPreview}`;
  }, [hosted, customSlugInput, config.headline]);

  useEffect(() => {
    if (!qrModalOpen) return;
    let cancelled = false;
    void import("qrcode")
      .then((mod) =>
        Promise.all([
          mod.default.toString(effectiveShareUrl, { type: "svg", width: 220, margin: 2 }),
          mod.default.toDataURL(effectiveShareUrl, { width: 512, margin: 2 }),
        ])
      )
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
      showToast(`Loaded "${THEMES[themeId].name}" sample template`);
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

  const handleLoadExample = (example: ShowcaseExample) => {
    setConfig(example.buildConfig());
    setExamplesModalOpen(false);
    setCoverResetKey((k) => k + 1);
    trackNlEvent("click", { section: "invite-studio", target: `example:${example.id}` });
    showToast(`Loaded "${example.title}" — customize any page!`);
  };

  const handleUploadPhoto = async (
    file: File | undefined,
    onDone: (url: string) => void
  ) => {
    if (!file) return;
    try {
      const processed = await processImageToWebp(file);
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
        // Offline / static mode
      }
      onDone(processed.dataUrl);
      showToast(`Optimized to EXIF-stripped WebP (${Math.round(processed.bytes / 1024)} KB)`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not process image.");
    }
  };

  const handlePublish = () => {
    requireCreatorRegistration("publish your live shareable invitation link", () => {
      void executePublish();
    });
  };

  const executePublish = async () => {
    if (!safetyAudit.ok) {
      showToast(`Blocked by Safety Filter: ${safetyAudit.reasons[0] ?? "Review flagged fields."}`);
      return;
    }

    if (
      config.accessControl.invitePinEnabled &&
      !(hosted?.mode === "hosted" && !config.accessControl.invitePin) &&
      !isValidPin(config.accessControl.invitePin)
    ) {
      showToast("Please enter a 4–12 character Invitation PIN (or disable PIN lock).");
      return;
    }
    for (const ev of config.events) {
      if (
        ev.pinEnabled &&
        !(hosted?.mode === "hosted" && !ev.pin) &&
        !isValidPin(ev.pin)
      ) {
        showToast(`Event "${ev.title}" needs a 4–12 character PIN.`);
        return;
      }
    }

    setPublishing(true);
    try {
      const desiredSlug = sanitizeSlug(customSlugInput || config.headline) || undefined;
      const isUpdate = Boolean(hosted?.mode === "hosted" && hosted.manageToken);

      const endpoint = isUpdate ? apiUrl(`/invites/${hosted!.slug}`) : apiUrl("/invites");
      const method = isUpdate ? "PUT" : "POST";
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
        ...getProfileSessionHeader(),
      };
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
        saveToHostVault({
          slug: nextHosted.slug,
          headline: config.headline,
          shareUrl: nextHosted.shareUrl,
          manageToken: nextHosted.manageToken,
          updatedAt: new Date().toISOString(),
        });
        if (creatorProfile) {
          void fetchMyProfileVault().then((v) => {
            if (v.ok && v.items) setSavedVaultItems(v.items);
          });
        }
        // Non-blocking personalized 1200x630 WebP OG card cache in R2 (PIN-redacted when locked)
        if (nextHosted.manageToken) {
          void generateOgCardWebpBlob(config)
            .then((ogBlob) =>
              fetch(apiUrl(`/invites/${encodeURIComponent(nextHosted.slug)}/og-card`), {
                method: "POST",
                headers: {
                  "Content-Type": "image/webp",
                  "X-Manage-Token": nextHosted.manageToken,
                },
                body: ogBlob,
              })
            )
            .catch(() => undefined);
        }
        setPublishModalOpen(true);
        showToast(isUpdate ? "Hosted link updated live!" : "Live invitation link published!");
        return;
      } else {
        const errBody = (await res.json().catch(() => ({}))) as { error?: string; reasons?: string[] };
        if (res.status === 400 || res.status === 429) {
          showToast(errBody.reasons?.[0] || errBody.error || "Publishing was blocked by safety checks.");
          return;
        }
      }
    } catch {
      // Static / offline mode fallback
    } finally {
      setPublishing(false);
    }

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
        ? "Created zero-backend link (use Export HTML or hosted mode for custom uploaded photos)."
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
      showToast("Select and copy the link from the Publish dialog.");
    }
  };

  const handleExportHtml = () => {
    requireCreatorRegistration("export your standalone HTML invitation", () => {
      if (!safetyAudit.ok) {
        showToast(`Safety Filter: ${safetyAudit.reasons[0] ?? "Resolve flagged items before exporting."}`);
        return;
      }
      void (async () => {
        const html = await prepareArchivalStandaloneHtml(config);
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
        trackNlEvent("share", { section: "invite-studio", target: "export_html" });
        showToast(`Exported archival offline ${slug}-invite.html`);
      })();
    });
  };

  const handleExportJsonBackup = () => {
    const slug = sanitizeSlug(config.headline) || "invitation";
    const payload = {
      service: "invite-craft",
      version: "2.4.0",
      exportedAt: new Date().toISOString(),
      config,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${slug}-invitecraft.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast(`Downloaded JSON project backup (${slug}-invitecraft.json)`);
  };

  const handleImportJsonBackup = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > 500_000) {
      showToast("JSON backup must be under 500 KB.");
      return;
    }
    try {
      const text = await file.text();
      const raw: unknown = JSON.parse(text);
      const candidate =
        raw && typeof raw === "object" && "config" in raw
          ? (raw as { config: unknown }).config
          : raw;
      const parsed = inviteConfigSchema.safeParse(candidate);
      if (!parsed.success) {
        showToast("Invalid InviteCraft JSON project file.");
        return;
      }
      setConfig(parsed.data);
      setCoverResetKey((k) => k + 1);
      showToast(`Imported "${parsed.data.headline}" from JSON backup!`);
    } catch {
      showToast("Could not parse JSON backup file.");
    }
  };

  const handleUploadCustomAudio = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > 2_000_000) {
      showToast("Audio clip must be under 2.0 MB (MP3 or M4A).");
      return;
    }
    setAudioUploading(true);
    try {
      const buf = await file.arrayBuffer();
      const res = await fetch(apiUrl("/upload-audio"), {
        method: "POST",
        headers: { "Content-Type": file.type || "audio/mpeg" },
        body: buf,
      });
      const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string; bytes?: number };
      if (!res.ok || !data.url) {
        showToast(data.error || "Could not upload custom audio (requires hosted mode).");
        return;
      }
      setConfig((prev) => ({
        ...prev,
        customMusicUrl: data.url!,
        features: { ...prev.features, ambientMusic: true },
      }));
      showToast(`Uploaded custom soundtrack (${Math.round((data.bytes ?? file.size) / 1024)} KB)`);
    } catch {
      showToast("Audio upload failed. Use built-in Google Lyria tracks in offline mode.");
    } finally {
      setAudioUploading(false);
    }
  };

  const handleExportStoryCard = () => {
    requireCreatorRegistration("generate a 9:16 Save-the-Date Story Card", () => {
      void executeExportStoryCard();
    });
  };

  const executeExportStoryCard = async () => {
    if (!safetyAudit.ok) {
      showToast(`Safety Filter: ${safetyAudit.reasons[0] ?? "Resolve flagged items first."}`);
      return;
    }
    setStoryCardBusy(true);
    try {
      const blob = await generateStoryCardBlob(config, effectiveShareUrl);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const slug = sanitizeSlug(config.headline) || "invitation";
      a.href = url;
      a.download = `${slug}-save-the-date-9x16.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast("Downloaded 1080×1920 9:16 Save-the-Date Story Card!");
    } catch {
      showToast("Could not render 9:16 Save-the-Date card.");
    } finally {
      setStoryCardBusy(false);
    }
  };

  const handleOpenRsvps = async () => {
    setRsvpModalOpen(true);
    if (!hosted || hosted.mode !== "hosted" || !hosted.manageToken) {
      setRsvps([]);
      setRsvpAnalytics(null);
      setHostBlessings([]);
      setHostPhotos([]);
      return;
    }
    setRsvpsLoading(true);
    try {
      const [rsvpRes, blessRes, photoRes] = await Promise.all([
        fetch(apiUrl(`/invites/${hosted.slug}/rsvps`), {
          headers: { "X-Manage-Token": hosted.manageToken },
        }),
        fetch(apiUrl(`/invites/${hosted.slug}/blessings`), {
          headers: { "X-Manage-Token": hosted.manageToken },
        }),
        fetch(apiUrl(`/invites/${hosted.slug}/photos`), {
          headers: { "X-Manage-Token": hosted.manageToken },
        }),
      ]);
      if (rsvpRes.ok) {
        const data = (await rsvpRes.json()) as {
          rsvps: RsvpRecord[];
          analytics?: RsvpAnalytics;
        };
        const list = data.rsvps ?? [];
        setRsvps(list);
        setRsvpAnalytics(data.analytics ?? null);
        const drafts: Record<string, string> = {};
        for (const r of list) drafts[r.id] = r.tableLabel || "";
        setTableDrafts(drafts);
      }
      if (blessRes.ok) {
        const bData = (await blessRes.json()) as { blessings?: BlessingRecord[] };
        setHostBlessings(bData.blessings ?? []);
      }
      if (photoRes.ok) {
        const pData = (await photoRes.json()) as { photos?: GuestPhotoRecord[] };
        setHostPhotos(pData.photos ?? []);
      }
    } catch {
      setRsvps([]);
      setRsvpAnalytics(null);
      setHostBlessings([]);
      setHostPhotos([]);
    } finally {
      setRsvpsLoading(false);
    }
  };

  const recomputeLocalCheckInTotals = (list: RsvpRecord[]) => {
    setRsvpAnalytics((prev) => {
      if (!prev) return prev;
      let checkedInGuests = 0;
      let checkedInParties = 0;
      const tableCounts: Record<string, number> = {};
      for (const r of list) {
        if (r.checkedIn) {
          checkedInParties += 1;
          checkedInGuests += r.status === "accept" ? r.guestCount : 1;
        }
        if (r.status === "accept" && r.tableLabel.trim()) {
          tableCounts[r.tableLabel.trim()] = (tableCounts[r.tableLabel.trim()] || 0) + r.guestCount;
        }
      }
      return { ...prev, checkedInGuests, checkedInParties, tableCounts };
    });
  };

  const handlePatchRsvp = async (
    rsvpId: string,
    patch: { checkedIn?: boolean; tableLabel?: string }
  ) => {
    if (!hosted || hosted.mode !== "hosted" || !hosted.manageToken) return;
    try {
      const res = await fetch(
        apiUrl(`/invites/${hosted.slug}/rsvps/${encodeURIComponent(rsvpId)}`),
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            "X-Manage-Token": hosted.manageToken,
          },
          body: JSON.stringify(patch),
        }
      );
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        checkedIn?: boolean;
        checkedInAt?: string;
        tableLabel?: string;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        showToast(data.error || "Could not update guest record.");
        return;
      }
      setRsvps((prev) => {
        const next = prev.map((r) =>
          r.id === rsvpId
            ? {
                ...r,
                checkedIn: data.checkedIn ?? r.checkedIn,
                checkedInAt: data.checkedInAt ?? r.checkedInAt,
                tableLabel: data.tableLabel ?? r.tableLabel,
              }
            : r
        );
        recomputeLocalCheckInTotals(next);
        return next;
      });
      if (patch.checkedIn !== undefined) {
        showToast(patch.checkedIn ? "Guest checked in!" : "Check-in status cleared.");
      } else if (patch.tableLabel !== undefined) {
        showToast(patch.tableLabel ? `Assigned to ${patch.tableLabel}` : "Cleared table assignment.");
      }
    } catch {
      showToast("Network error updating guest record.");
    }
  };

  const handleVerifyCheckInCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hosted || hosted.mode !== "hosted" || !hosted.manageToken) return;
    const raw = checkInCodeInput.trim();
    if (!raw) return;
    let code = raw;
    try {
      if (raw.startsWith("http://") || raw.startsWith("https://")) {
        const u = new URL(raw);
        code = (u.searchParams.get("checkin") || raw).trim();
      }
    } catch {
      code = raw;
    }
    setCheckInBusy(true);
    try {
      const res = await fetch(apiUrl(`/invites/${hosted.slug}/checkin-verify`), {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Manage-Token": hosted.manageToken,
        },
        body: JSON.stringify({ checkInCode: code }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        id?: string;
        guestName?: string;
        guestCount?: number;
        tableLabel?: string;
        checkedInAt?: string;
        alreadyCheckedIn?: boolean;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.id) {
        showToast(data.error || "Invalid QR Check-In Code.");
        return;
      }
      setCheckInCodeInput("");
      setRsvps((prev) => {
        const next = prev.map((r) =>
          r.id === data.id
            ? { ...r, checkedIn: true, checkedInAt: data.checkedInAt || new Date().toISOString() }
            : r
        );
        recomputeLocalCheckInTotals(next);
        return next;
      });
      showToast(
        `${data.alreadyCheckedIn ? "Already checked in" : "Checked in"}: ${data.guestName} (${data.guestCount} guests${data.tableLabel ? ` · ${data.tableLabel}` : ""})`
      );
    } catch {
      showToast("Could not verify QR code.");
    } finally {
      setCheckInBusy(false);
    }
  };

  const handleGeneratePlannerLink = async () => {
    if (!hosted || hosted.mode !== "hosted" || !hosted.manageToken) return;
    setPlannerBusy(true);
    try {
      const res = await fetch(apiUrl(`/invites/${hosted.slug}/planner-token`), {
        method: "POST",
        headers: { "X-Manage-Token": hosted.manageToken },
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        plannerUrl?: string;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.plannerUrl) {
        showToast(data.error || "Could not generate planner link.");
        return;
      }
      setPlannerLinkUrl(data.plannerUrl);
      try {
        await navigator.clipboard.writeText(data.plannerUrl);
        showToast("Copied Read-Only Caterer & Planner Link!");
      } catch {
        showToast("Generated Read-Only Planner Link!");
      }
    } catch {
      showToast("Could not generate planner link.");
    } finally {
      setPlannerBusy(false);
    }
  };

  const handleModeratePhoto = async (
    photoId: string,
    action: "visible" | "hidden" | "delete"
  ) => {
    if (!hosted || hosted.mode !== "hosted" || !hosted.manageToken) return;
    try {
      const res = await fetch(
        apiUrl(`/invites/${hosted.slug}/photos/${encodeURIComponent(photoId)}`),
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            "X-Manage-Token": hosted.manageToken,
          },
          body: JSON.stringify(action === "delete" ? { delete: true } : { status: action }),
        }
      );
      if (res.ok) {
        setHostPhotos((prev) =>
          action === "delete"
            ? prev.filter((p) => p.id !== photoId)
            : prev.map((p) => (p.id === photoId ? { ...p, status: action } : p))
        );
        showToast(
          action === "delete"
            ? "Deleted photo from keepsake wall & R2."
            : action === "visible"
            ? "Approved photo for guest keepsake wall!"
            : "Hid photo from guest wall."
        );
      }
    } catch {
      showToast("Could not update guest photo.");
    }
  };

  const handleModerateBlessing = async (
    blessingId: string,
    action: "hide" | "show" | "delete"
  ) => {
    if (!hosted || hosted.mode !== "hosted" || !hosted.manageToken) return;
    try {
      const res = await fetch(
        apiUrl(`/invites/${hosted.slug}/blessings/${encodeURIComponent(blessingId)}`),
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            "X-Manage-Token": hosted.manageToken,
          },
          body: JSON.stringify(
            action === "delete"
              ? { delete: true }
              : { status: action === "hide" ? "hidden" : "visible" }
          ),
        }
      );
      if (res.ok) {
        setHostBlessings((prev) =>
          action === "delete"
            ? prev.filter((b) => b.id !== blessingId)
            : prev.map((b) =>
                b.id === blessingId
                  ? { ...b, status: action === "hide" ? "hidden" : "visible" }
                  : b
              )
        );
        showToast(
          action === "delete"
            ? "Removed blessing."
            : action === "hide"
            ? "Hidden from guest wall."
            : "Restored to guest wall."
        );
      }
    } catch {
      showToast("Could not update blessing.");
    }
  };

  const handleExportRsvpCsv = () => {
    const header = [
      "Table",
      "Guest Name",
      "Status",
      "Guests",
      "Checked In",
      "Events",
      "Dietary",
      "Allergies",
      "Shuttle",
      "Note",
      "Submitted At",
    ];
    const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const rows = rsvps.map((r) =>
      [
        r.tableLabel || "",
        r.guestName,
        r.status === "accept" ? "Accepts" : "Declines",
        r.guestCount,
        r.checkedIn ? "Yes" : "No",
        r.attendingEvents.join("; "),
        r.dietary || "",
        r.allergies || "",
        r.shuttleNeeded ? "Yes" : "No",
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

  const handlePrintSeatingSummary = () => {
    const win = window.open("", "_blank", "width=880,height=740");
    if (!win) {
      showToast("Allow pop-ups to open the printable seating summary.");
      return;
    }
    const esc = (s: string) =>
      s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const eventRows = Object.entries(rsvpAnalytics?.eventHeadcounts ?? {})
      .map(([k, v]) => `<li><strong>${esc(k)}:</strong> ${v} guests</li>`)
      .join("");
    const dietRows = Object.entries(rsvpAnalytics?.dietaryCounts ?? {})
      .map(([k, v]) => `<li><strong>${esc(k)}:</strong> ${v} guests</li>`)
      .join("");

    const accepted = rsvps.filter((r) => r.status === "accept");
    const grouped = new Map<string, RsvpRecord[]>();
    for (const r of accepted) {
      const key = (r.tableLabel || "").trim() || "Unassigned";
      const list = grouped.get(key) ?? [];
      list.push(r);
      grouped.set(key, list);
    }

    const tableHtml = Array.from(grouped.entries())
      .map(([table, list]) => {
        const seats = list.reduce((sum, item) => sum + item.guestCount, 0);
        const rowsHtml = list
          .map(
            (r) =>
              `<tr><td>${esc(r.guestName)}</td><td>${r.guestCount}</td><td>${esc(r.attendingEvents.join(", "))}</td><td>${esc([r.dietary, r.allergies].filter(Boolean).join(" · ") || "—")}</td><td>${r.shuttleNeeded ? "Yes" : "No"}</td><td>${r.checkedIn ? "Checked In" : "Pending"}</td></tr>`
          )
          .join("");
        return `<h3>${esc(table)} (${seats} seats)</h3><table><thead><tr><th>Guest / Family</th><th>Seats</th><th>Events</th><th>Dietary &amp; Allergies</th><th>Shuttle</th><th>Arrival</th></tr></thead><tbody>${rowsHtml}</tbody></table>`;
      })
      .join("");

    win.document.write(
      `<!doctype html><html><head><title>${esc(config.headline)} — Seating & Catering Summary</title><style>body{font-family:system-ui,sans-serif;padding:28px;color:#0f172a}h1{margin:0 0 6px}h3{margin:18px 0 8px}table{width:100%;border-collapse:collapse;margin-top:8px;font-size:13px}th,td{border:1px solid #cbd5e1;padding:7px 9px;text-align:left}th{background:#f1f5f9}.grid{display:grid;grid-template-columns:1fr 1fr;gap:18px;margin:14px 0}</style></head><body><h1>${esc(config.headline)} — Seating &amp; Catering Summary</h1><p>${esc(config.occasion)} · Total Attending: <strong>${rsvpAnalytics?.totalAttendingGuests ?? 0}</strong> · Checked In: <strong>${rsvpAnalytics?.checkedInGuests ?? 0}</strong> · Shuttle Guests: <strong>${rsvpAnalytics?.shuttleGuests ?? 0}</strong></p><div class="grid"><div><h3>Per-Event Headcount</h3><ul>${eventRows || "<li>No event totals yet</li>"}</ul></div><div><h3>Dietary Breakdown</h3><ul>${dietRows || "<li>No dietary notes yet</li>"}</ul></div></div>${tableHtml || "<p>No accepted guests yet.</p>"}</body></html>`
    );
    win.document.close();
    win.print();
  };

  const handleAddEvent = () => {
    const newEv: EventItem = {
      id: `ev-${Date.now().toString(36)}`,
      title: "New Celebration",
      dateLabel: "Sat · 13 Feb",
      timeLabel: "6:00 PM",
      venue: config.venueName,
      mapsUrl: config.mapsUrl,
      imageUrl: "/showcase/festive-diyas-dinner.webp",
      dressCode: "Festive Formal",
      dressColor: "#059669",
      cardBg: "#ECFDF5",
      cardInk: "#064E3B",
      icon: "sparkles",
      pinEnabled: true,
      pin: generateRandomPin(4),
      pinHash: "",
      pinHint: "Ask host for event PIN",
    };
    updateConfig("events", [...config.events, newEv]);
  };

  const buildHostPinSheetText = (): string => {
    const lines = [
      `InviteCraft Host Access Sheet — ${config.headline} (${config.occasion})`,
      `Guest Link: ${effectiveShareUrl}`,
      `Main Invitation PIN: ${
        config.accessControl.invitePinEnabled
          ? config.accessControl.invitePin || "(Set on server)"
          : "Open (No PIN)"
      }`,
      "",
      "Per-Event PINs:",
      ...config.events.map(
        (ev) =>
          `- ${ev.title} (${ev.dateLabel}): ${
            ev.pinEnabled ? ev.pin || "(Set on server)" : "Open (No PIN)"
          }`
      ),
    ];
    if (hosted?.manageToken) {
      lines.push(
        "",
        "=== KEEP PRIVATE (FOR FORGOT-PIN RECOVERY & HOST EDITS) ===",
        `Host Management Key: ${hosted.manageToken}`
      );
    }
    return lines.join("\n");
  };

  const handleCopyHostPinSheet = async () => {
    try {
      await navigator.clipboard.writeText(buildHostPinSheetText());
      setCopiedPinSheet(true);
      showToast("Copied link & PIN sheet!");
      window.setTimeout(() => setCopiedPinSheet(false), 2200);
    } catch {
      showToast("Could not copy PIN sheet.");
    }
  };

  const handleDownloadRecoveryCard = () => {
    const blob = new Blob([buildHostPinSheetText()], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${hosted?.slug || sanitizeSlug(config.headline) || "invite"}-pins-recovery.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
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
        subtitle: "2027",
        imageUrl: "/showcase/coastal-engagement.webp",
      },
    ]);
  };

  const pageIdx = CUSTOM_PAGES.findIndex((p) => p.id === customPage);
  const goToNextPage = () => {
    if (pageIdx < CUSTOM_PAGES.length - 1) {
      const next = CUSTOM_PAGES[pageIdx + 1];
      if (next) setCustomPage(next.id);
    }
  };
  const goToPrevPage = () => {
    if (pageIdx > 0) {
      const prev = CUSTOM_PAGES[pageIdx - 1];
      if (prev) setCustomPage(prev.id);
    }
  };

  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(
    `You're invited to ${config.headline} (${config.occasion})! Open your interactive invite here: ${effectiveShareUrl}`
  )}`;

  return (
    <div className="st-shell">
      {/* Top Studio Header Bar */}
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
            href={
              typeof window !== "undefined" && window.location.pathname.startsWith("/invite")
                ? "/invite/gallery"
                : "/gallery"
            }
          >
            <Images size={13} />
            <span>Gallery</span>
          </a>
          <a
            className="st-gh-badge"
            href="https://github.com/Kayforkind/invite-craft"
            target="_blank"
            rel="noopener noreferrer"
          >
            <Github size={13} />
            <span>Open Source ★</span>
          </a>
          <button
            type="button"
            className="st-gh-badge"
            style={{ cursor: "pointer" }}
            onClick={() => setAgentMcpModalOpen(true)}
            title="Connect Claude, Antigravity, Cursor or Windsurf via Remote MCP"
          >
            <Bot size={13} />
            <span>AI / MCP</span>
          </button>
          {creatorProfile ? (
            <button
              type="button"
              className="st-gh-badge"
              style={{ cursor: "pointer", fontWeight: 700 }}
              onClick={() => setProfileModalOpen(true)}
              title="Open your saved items, preferences & favorite Lyria tracks"
            >
              <span
                style={{
                  width: "16px",
                  height: "16px",
                  borderRadius: "999px",
                  background: creatorProfile.avatarColor || "#2563EB",
                  color: "#fff",
                  display: "inline-grid",
                  placeItems: "center",
                  fontSize: "0.62rem",
                }}
              >
                {creatorProfile.name.slice(0, 1).toUpperCase()}
              </span>
              <span>
                {creatorProfile.name.split(" ")[0]} ({savedVaultItems.length})
              </span>
            </button>
          ) : (
            <button
              type="button"
              className="st-gh-badge"
              style={{ cursor: "pointer", fontWeight: 700 }}
              onClick={() => {
                pendingCreatorActionRef.current = null;
                setCreatorRegActionLabel("save your preferences, drafts & favorite templates");
                setCreatorRegModalOpen(true);
              }}
              title="Create a free Creator Profile to save templates & preferences across devices"
            >
              <UserPlus size={13} />
              <span>Create Profile</span>
            </button>
          )}
        </div>

        {/* Mode Switcher: Quick Auto vs Full Custom Multi-Page */}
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
            All Pages Custom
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
            disabled={publishing || !safetyAudit.ok}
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
          {/* Real-Time Safety & Anti-Phishing Shield Status */}
          {!safetyAudit.ok ? (
            <div className="st-safety-warn" role="alert">
              <div style={{ display: "flex", alignItems: "center", gap: "6px", fontWeight: 700, marginBottom: "4px" }}>
                <ShieldAlert size={15} />
                Safety Filter Blocked Flagged Content
              </div>
              <ul style={{ margin: "4px 0 0", paddingLeft: "18px" }}>
                {safetyAudit.reasons.slice(0, 3).map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            </div>
          ) : (
            <div className="st-safety-ok">
              <ShieldCheck size={15} />
              <span>Anti-Phishing &amp; Verified Maps Shield Active</span>
            </div>
          )}

          {!creatorProfile && !dismissedProfileBanner && (
            <div
              className="st-bento-card"
              style={{
                background: "var(--nl-accent-soft)",
                borderColor: "var(--nl-accent)",
                padding: "10px 12px",
              }}
            >
              <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: "8px" }}>
                <div style={{ fontSize: "0.76rem", lineHeight: 1.45 }}>
                  <strong>Save templates for future use:</strong> Create a free profile to keep your
                  brand defaults, 60 Lyria favorites &amp; saved drafts across phone and desktop.
                </div>
                <button
                  type="button"
                  className="st-icon-btn"
                  aria-label="Dismiss profile tip"
                  style={{ width: "22px", height: "22px" }}
                  onClick={() => setDismissedProfileBanner(true)}
                >
                  <X size={12} />
                </button>
              </div>
              <div style={{ marginTop: "8px", display: "flex", gap: "6px" }}>
                <button
                  type="button"
                  className="st-publish-btn"
                  style={{ padding: "5px 10px", fontSize: "0.72rem" }}
                  onClick={() => {
                    pendingCreatorActionRef.current = null;
                    setCreatorRegActionLabel("save your templates, drafts & preferences");
                    setCreatorRegModalOpen(true);
                  }}
                >
                  <UserPlus size={12} /> Create Free Profile
                </button>
              </div>
            </div>
          )}

          {studioMode === "quick" ? (
            <>
              {/* Bento Card 1: 64 Interactive Examples + 30 Signature Themes + 60 Google Lyria Soundtracks */}
              <section className="st-bento-card">
                <div className="st-card-head">
                  <h2 className="st-card-title">{THEME_LIST.length} Signature Themes &amp; {SHOWCASE_EXAMPLES.length} Examples</h2>
                  <button
                    type="button"
                    className="st-small-btn"
                    onClick={() => setExamplesModalOpen(true)}
                  >
                    <Images size={13} /> {SHOWCASE_EXAMPLES.length} Examples
                  </button>
                </div>
                <div className="st-subtabs" style={{ marginBottom: "8px", gap: "4px" }}>
                  {(["All", "Heritage", "Anime", "Meetings", "Social", "Announcements"] as const).map(
                    (grp) => (
                      <button
                        key={grp}
                        type="button"
                        className={`st-subtab ${themeGroupFilter === grp ? "is-active" : ""}`}
                        style={{ padding: "3px 7px", fontSize: "0.68rem" }}
                        onClick={() => setThemeGroupFilter(grp)}
                      >
                        {grp}
                      </button>
                    )
                  )}
                </div>
                <div className="st-theme-grid" style={{ maxHeight: "230px", overflowY: "auto", paddingRight: "2px" }}>
                  {visibleThemes.map((t) => {
                    const active = config.themeId === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        className={`st-theme-tile ${active ? "is-selected" : ""}`}
                        onClick={() => handleSelectTheme(t.id, false)}
                        onDoubleClick={() => handleSelectTheme(t.id, true)}
                        title={`${t.name} — ${t.bestFor} (double-click to load sample copy)`}
                      >
                        <div
                          className="st-theme-thumb"
                          style={{
                            background: `linear-gradient(155deg, ${t.palette.coverBg}, ${t.palette.coverBgAlt})`,
                            color: t.palette.coverInk,
                          }}
                        >
                          {THEME_MONOGRAMS[t.id]}
                        </div>
                        <span className="st-theme-name">{t.name}</span>
                      </button>
                    );
                  })}
                </div>
                <div style={{ marginTop: "10px", display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                  <span className="st-card-sub">{THEMES[config.themeId].bestFor}</span>
                  <div style={{ display: "flex", gap: "6px" }}>
                    {creatorProfile && (
                      <button
                        type="button"
                        className="st-small-btn"
                        title="Apply your saved Creator Profile theme, soundtrack & host defaults"
                        onClick={() => handleApplyProfileDefaults(creatorProfile.preferences)}
                      >
                        <Sparkles size={11} /> My Defaults
                      </button>
                    )}
                    <button
                      type="button"
                      className="st-small-btn"
                      onClick={() => handleSelectTheme(config.themeId, true)}
                    >
                      Load Sample
                    </button>
                  </div>
                </div>

                {/* 60-Track Google Lyria Soundtrack Selector + Genre Filter, Favorites, Volume & Custom Upload */}
                <div className="st-music-box">
                  <div className="st-music-head">
                    <span className="st-music-badge">
                      <Music2 size={12} />{" "}
                      {config.customMusicUrl
                        ? "Custom Host Audio"
                        : `Google Lyria (${LYRIA_TRACKS.length} Tracks)`}
                    </span>
                    <select
                      className="st-select"
                      aria-label="Filter soundtrack genre"
                      style={{ width: "auto", padding: "2px 6px", fontSize: "0.68rem" }}
                      value={musicGenreFilter}
                      onChange={(e) =>
                        setMusicGenreFilter(e.target.value as "All" | "Favorites" | LyriaGenre)
                      }
                    >
                      <option value="All">All Genres ({LYRIA_TRACKS.length})</option>
                      <option value="Favorites">
                        ♥ My Favorites ({creatorProfile?.preferences.favoriteTracks?.length ?? 0})
                      </option>
                      {LYRIA_GENRES.map((g) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))}
                    </select>
                  </div>
                  {!config.customMusicUrl && selectedLyriaTrack && (
                    <div className="st-card-sub" style={{ marginBottom: "6px" }}>
                      {selectedLyriaTrack.genre} · {selectedLyriaTrack.instruments}
                    </div>
                  )}
                  <div className="st-music-row">
                    <select
                      className="st-select"
                      aria-label="Google Lyria Soundtrack"
                      value={selectedLyriaTrack ? selectedLyriaTrack.id : "none"}
                      onChange={(e) => {
                        const val = e.target.value as MusicPreset;
                        setConfig((prev) => ({
                          ...prev,
                          musicPreset: val,
                          customMusicUrl: "",
                          features:
                            val !== "none"
                              ? { ...prev.features, ambientMusic: true }
                              : prev.features,
                        }));
                      }}
                    >
                      {musicGenreFilter === "All" ? (
                        LYRIA_GENRES.map((genre) => (
                          <optgroup key={genre} label={genre}>
                            {LYRIA_TRACKS.filter((t) => t.genre === genre).map((track) => (
                              <option key={track.id} value={track.id}>
                                ♪ {track.title}
                              </option>
                            ))}
                          </optgroup>
                        ))
                      ) : (
                        <>
                          {selectedLyriaTrack &&
                            !visibleLyriaTracks.some((t) => t.id === selectedLyriaTrack.id) && (
                              <option value={selectedLyriaTrack.id}>
                                ♪ {selectedLyriaTrack.title}
                              </option>
                            )}
                          {visibleLyriaTracks.map((track) => (
                            <option key={track.id} value={track.id}>
                              ♪ {track.title}
                            </option>
                          ))}
                        </>
                      )}
                      <option value="none">Silent (No Music)</option>
                    </select>
                    <button
                      type="button"
                      className="st-small-btn"
                      title="Save this Google Lyria soundtrack to your Creator Profile favorites"
                      disabled={!selectedLyriaTrack}
                      style={
                        selectedLyriaTrack &&
                        creatorProfile?.preferences.favoriteTracks?.includes(selectedLyriaTrack.id)
                          ? { color: "#e11d48", borderColor: "#e11d48" }
                          : undefined
                      }
                      onClick={() => {
                        if (selectedLyriaTrack) handleToggleFavoriteTrack(selectedLyriaTrack.id);
                      }}
                    >
                      <Heart
                        size={12}
                        fill={
                          selectedLyriaTrack &&
                          creatorProfile?.preferences.favoriteTracks?.includes(selectedLyriaTrack.id)
                            ? "currentColor"
                            : "none"
                        }
                      />
                    </button>
                    <button
                      type="button"
                      className={`st-music-preview-btn ${studioAudioPlaying ? "is-playing" : ""}`}
                      disabled={!selectedLyriaTrack && !config.customMusicUrl}
                      onClick={handleToggleStudioAudio}
                    >
                      {studioAudioPlaying ? <Square size={12} /> : <Play size={12} />}
                      {studioAudioPlaying ? "Stop" : "Listen"}
                    </button>
                  </div>
                  <div className="st-music-controls">
                    <label className="st-music-vol-label">
                      <span>Vol {Math.round((config.musicVolume ?? 0.68) * 100)}%</span>
                      <input
                        type="range"
                        min={0.15}
                        max={1}
                        step={0.05}
                        value={config.musicVolume ?? 0.68}
                        onChange={(e) => updateConfig("musicVolume", Number(e.target.value))}
                      />
                    </label>
                    <label className="st-music-check">
                      <input
                        type="checkbox"
                        checked={Boolean(config.musicStartMuted)}
                        onChange={(e) => updateConfig("musicStartMuted", e.target.checked)}
                      />
                      <span>Start muted</span>
                    </label>
                    <label className="st-small-btn" style={{ cursor: "pointer", padding: "3px 7px", fontSize: "0.68rem" }}>
                      <Upload size={11} /> {audioUploading ? "Uploading..." : "MP3/M4A"}
                      <input
                        type="file"
                        accept=".mp3,.m4a,audio/mpeg,audio/mp4"
                        style={{ display: "none" }}
                        onChange={(e) => void handleUploadCustomAudio(e.target.files?.[0])}
                      />
                    </label>
                    {config.customMusicUrl && (
                      <button
                        type="button"
                        className="st-small-btn"
                        style={{ padding: "3px 7px", fontSize: "0.68rem" }}
                        onClick={() => updateConfig("customMusicUrl", "")}
                      >
                        Reset
                      </button>
                    )}
                  </div>
                </div>
              </section>

              {/* Bento Card 2: Quick Details + Google Maps */}
              <section className="st-bento-card">
                <div className="st-card-head">
                  <h2 className="st-card-title">Quick Details &amp; Venue Map</h2>
                  <span className="st-card-sub">Live preview</span>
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
                        {!OCCASION_OPTIONS.includes(config.occasion) && (
                          <option value={config.occasion}>{config.occasion}</option>
                        )}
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
                      onChange={(e) => updateConfig("headline", e.target.value)}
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
                      />
                    </label>
                    <label className="st-label">
                      Partner 2 (optional)
                      <input
                        className="st-input"
                        value={config.partnerTwo}
                        maxLength={50}
                        onChange={(e) => updateConfig("partnerTwo", e.target.value)}
                      />
                    </label>
                  </div>

                  <label className="st-label">
                    Event Date &amp; Time (Powers Timer &amp; Calendar)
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
                    />
                  </label>

                  <label className="st-label">
                    Venue Address (Powers Live Google Map)
                    <input
                      className="st-input"
                      value={config.venueAddress}
                      maxLength={220}
                      onChange={(e) => updateConfig("venueAddress", e.target.value)}
                    />
                  </label>

                  <label className="st-label">
                    Google Maps Share Link (Verified Map Hosts Only)
                    <input
                      className="st-input"
                      value={config.mapsUrl}
                      onChange={(e) => updateConfig("mapsUrl", e.target.value)}
                      placeholder="https://maps.google.com/?q=..."
                    />
                  </label>
                </div>
              </section>

              {/* Bento Card 3: Invitation PIN, Per-Event PINs & Forgot-PIN Recovery */}
              <section className="st-bento-card">
                <div className="st-card-head">
                  <h2 className="st-card-title">PIN Access &amp; Privacy</h2>
                  <span className="st-pin-badge">
                    <Lock size={11} />
                    {config.accessControl.invitePinEnabled ? "Invite Locked" : "Open Link"} ·{" "}
                    {lockedEventsCount}/{config.events.length} Events
                  </span>
                </div>
                <div className="st-field-stack">
                  <div
                    className="st-toggle-row"
                    onClick={() => {
                      const nextOn = !config.accessControl.invitePinEnabled;
                      updateAccessControl({
                        invitePinEnabled: nextOn,
                        invitePin:
                          nextOn && !config.accessControl.invitePin
                            ? generateRandomPin(4)
                            : config.accessControl.invitePin,
                      });
                    }}
                  >
                    <span>Require PIN to Open Invitation</span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={config.accessControl.invitePinEnabled}
                      aria-label="Require PIN to Open Invitation"
                      className={`st-switch ${config.accessControl.invitePinEnabled ? "is-on" : ""}`}
                    />
                  </div>

                  {config.accessControl.invitePinEnabled && (
                    <div className="st-pin-box">
                      <label className="st-label">
                        Invitation Access PIN (4–12 letters or digits)
                        <div className="st-pin-row">
                          <input
                            className="st-input st-pin-mono"
                            value={config.accessControl.invitePin}
                            maxLength={12}
                            onChange={(e) =>
                              updateAccessControl({
                                invitePin: e.target.value.replace(/[^A-Za-z0-9]/g, ""),
                              })
                            }
                            placeholder="4829"
                          />
                          <button
                            type="button"
                            className="st-small-btn"
                            title="Generate random 4-digit PIN"
                            onClick={() => updateAccessControl({ invitePin: generateRandomPin(4) })}
                          >
                            <RefreshCw size={12} /> New
                          </button>
                        </div>
                      </label>
                      <label className="st-label">
                        Guest PIN Hint (shown on lock screen)
                        <input
                          className="st-input"
                          value={config.accessControl.invitePinHint}
                          maxLength={100}
                          onChange={(e) => updateAccessControl({ invitePinHint: e.target.value })}
                          placeholder="Ask the host family for your PIN"
                        />
                      </label>
                      <label className="st-label">
                        Creator Forgot-PIN Recovery Passphrase (optional, min 6 chars)
                        <input
                          type="password"
                          className="st-input"
                          value={config.accessControl.recoveryPassphrase}
                          maxLength={80}
                          onChange={(e) =>
                            updateAccessControl({ recoveryPassphrase: e.target.value })
                          }
                          placeholder="Lets you create a new PIN on any device"
                        />
                      </label>
                    </div>
                  )}

                  <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                    <button
                      type="button"
                      className="st-small-btn"
                      onClick={handleGenerateAllEventPins}
                    >
                      <RefreshCw size={12} /> New PINs for All Events
                    </button>
                    <button
                      type="button"
                      className="st-small-btn"
                      onClick={() => {
                        setStudioMode("custom");
                        setCustomPage("events");
                      }}
                    >
                      <Lock size={12} /> Per-Event PINs →
                    </button>
                    <button
                      type="button"
                      className="st-small-btn"
                      onClick={() => setForgotPinModalOpen(true)}
                    >
                      <KeyRound size={12} /> Forgot / Reset PIN
                    </button>
                  </div>
                </div>
              </section>

              {/* Bento Card 4: Cultural Motion, Rituals & Interactive Magic */}
              <section className="st-bento-card">
                <div className="st-card-head">
                  <h2 className="st-card-title">Cultural Rituals &amp; Motion</h2>
                  <button
                    type="button"
                    className="st-small-btn"
                    onClick={() => {
                      setStudioMode("custom");
                      setCustomPage("cover");
                    }}
                  >
                    Customize All 6 Pages →
                  </button>
                </div>
                <div className="st-field-stack" style={{ marginBottom: "10px" }}>
                  <label className="st-label">
                    Cover Opening Transition (12 Styles)
                    <select
                      className="st-select"
                      value={config.coverStyle}
                      onChange={(e) => {
                        updateConfig("coverStyle", e.target.value as CoverStyle);
                        setCoverResetKey((k) => k + 1);
                      }}
                    >
                      {COVER_TRANSITION_META.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="st-label">
                    Interactive Cultural Ritual (17 Traditions)
                    <select
                      className="st-select"
                      value={config.ritualType ?? "mediterranean-ribbon"}
                      onChange={(e) => {
                        updateConfig("ritualType", e.target.value as RitualTypeId);
                        setCoverResetKey((k) => k + 1);
                      }}
                    >
                      {RITUAL_META.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="st-field-row">
                    <label className="st-label">
                      Card Frame (8 Formats)
                      <select
                        className="st-select"
                        value={config.cardFormat ?? "royal-parchment"}
                        onChange={(e) => updateConfig("cardFormat", e.target.value as CardFormatId)}
                      >
                        {CARD_FORMAT_META.map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="st-label">
                      Motion Graphics (12)
                      <select
                        className="st-select"
                        value={config.motionStyle ?? "gold-dust"}
                        onChange={(e) => updateConfig("motionStyle", e.target.value as MotionStyleId)}
                      >
                        {MOTION_STYLE_META.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.label}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                </div>
                <div className="st-toggle-list">
                  {(
                    [
                      { key: "coverReveal", label: "Book / Wax Seal Cover" },
                      { key: "tasselPull", label: "Pull-to-Reveal Silk Tassel" },
                      { key: "eventsDeck", label: "Events Deck + Photos + Maps" },
                      { key: "photoStory", label: "Arched Photo Story Gallery" },
                      { key: "venueMap", label: "Live Google Maps & Calendar" },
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
                              features: { ...prev.features, venueMap: !on, addToCalendar: !on },
                            }));
                          } else if (key === "rsvpForm") {
                            setConfig((prev) => ({
                              ...prev,
                              features: { ...prev.features, rsvpForm: !on, ambientMusic: !on },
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
            </>
          ) : (
            /* GUIDED 6-PAGE FULL CUSTOMIZER (Live-syncs Preview to Every Page!) */
            <>
              <div className="st-page-stepper" role="tablist" aria-label="Invitation pages">
                {CUSTOM_PAGES.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    role="tab"
                    aria-selected={customPage === p.id}
                    className={`st-page-pill ${customPage === p.id ? "is-active" : ""}`}
                    onClick={() => setCustomPage(p.id)}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              {customPage === "cover" && (
                <section className="st-bento-card">
                  <div className="st-card-head">
                    <h2 className="st-card-title">Page 1 · Cover, Theme &amp; Colors</h2>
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
                      Opening Cover Transition (12 Cultural &amp; Future Styles)
                      <select
                        className="st-select"
                        value={config.coverStyle}
                        onChange={(e) => {
                          updateConfig("coverStyle", e.target.value as CoverStyle);
                          setCoverResetKey((k) => k + 1);
                        }}
                      >
                        {COVER_TRANSITION_META.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.label} — {c.cultureHint}
                          </option>
                        ))}
                      </select>
                    </label>
                    <div className="st-field-row">
                      <label className="st-label">
                        Architectural Card Format (8)
                        <select
                          className="st-select"
                          value={config.cardFormat ?? "royal-parchment"}
                          onChange={(e) => updateConfig("cardFormat", e.target.value as CardFormatId)}
                        >
                          {CARD_FORMAT_META.map((f) => (
                            <option key={f.id} value={f.id}>
                              {f.label}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="st-label">
                        Cultural Greeting Badge
                        <input
                          className="st-input"
                          value={config.greetingBadge ?? ""}
                          maxLength={60}
                          onChange={(e) => updateConfig("greetingBadge", e.target.value)}
                          placeholder="e.g. Ramadan Kareem · Mazel Tov!"
                        />
                      </label>
                    </div>
                    <label className="st-label">
                      Interactive Cultural Ritual (17 Traditions)
                      <select
                        className="st-select"
                        value={config.ritualType ?? "mediterranean-ribbon"}
                        onChange={(e) => {
                          updateConfig("ritualType", e.target.value as RitualTypeId);
                          setCoverResetKey((k) => k + 1);
                        }}
                      >
                        {RITUAL_META.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.label} — {r.cultureHint}
                          </option>
                        ))}
                      </select>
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
                        Cover Button CTA
                        <input
                          className="st-input"
                          value={config.coverCta}
                          onChange={(e) => updateConfig("coverCta", e.target.value)}
                        />
                      </label>
                    </div>
                    <div className="st-field-row">
                      <label className="st-label">
                        60fps Motion Graphics
                        <select
                          className="st-select"
                          value={config.motionStyle ?? "gold-dust"}
                          onChange={(e) => updateConfig("motionStyle", e.target.value as MotionStyleId)}
                        >
                          {MOTION_STYLE_META.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.label}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="st-label">
                        Google Lyria Soundtrack
                        <div className="st-music-row">
                          <select
                            className="st-select"
                            value={selectedLyriaTrack ? selectedLyriaTrack.id : "none"}
                            onChange={(e) => updateConfig("musicPreset", e.target.value as MusicPreset)}
                          >
                            {LYRIA_TRACKS.map((track) => (
                              <option key={track.id} value={track.id}>
                                ♪ {track.title}
                              </option>
                            ))}
                            <option value="none">Silent (No Music)</option>
                          </select>
                          <button
                            type="button"
                            className={`st-music-preview-btn ${studioAudioPlaying ? "is-playing" : ""}`}
                            disabled={!selectedLyriaTrack}
                            onClick={handleToggleStudioAudio}
                            title={studioAudioPlaying ? "Stop soundtrack preview" : "Preview Google Lyria soundtrack"}
                          >
                            {studioAudioPlaying ? <Square size={12} /> : <Play size={12} />}
                          </button>
                        </div>
                      </label>
                    </div>
                    <div className="st-field-row">
                      <label className="st-label">
                        Primary Color
                        <input
                          type="color"
                          className="st-input"
                          style={{ height: "36px", padding: "3px" }}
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
                          style={{ height: "36px", padding: "3px" }}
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

                    {/* Bilingual & RTL Script Header Controls */}
                    <div className="st-pin-box" style={{ background: "var(--nl-surface-alt)", borderColor: "var(--nl-border)" }}>
                      <label className="st-label">
                        <span style={{ display: "inline-flex", alignItems: "center", gap: "5px" }}>
                          <Globe size={12} /> Bilingual &amp; RTL Script Header
                        </span>
                        <select
                          className="st-select"
                          value={config.bilingual?.presetId ?? "none"}
                          onChange={(e) => {
                            const preset = findBilingualPreset(e.target.value);
                            if (!preset || preset.id === "none") {
                              updateConfig("bilingual", {
                                enabled: false,
                                presetId: "none",
                                dir: "ltr",
                                secondaryHeader: "",
                                secondarySubtitle: "",
                              });
                            } else {
                              updateConfig("bilingual", {
                                enabled: true,
                                presetId: preset.id,
                                dir: preset.dir,
                                secondaryHeader: preset.header,
                                secondarySubtitle: preset.subtitle,
                              });
                            }
                          }}
                        >
                          {BILINGUAL_PRESETS.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.label}
                            </option>
                          ))}
                        </select>
                      </label>
                      {config.bilingual?.enabled && (
                        <>
                          <input
                            className="st-input"
                            dir={config.bilingual.dir}
                            value={config.bilingual.secondaryHeader}
                            maxLength={120}
                            onChange={(e) =>
                              updateConfig("bilingual", {
                                ...config.bilingual,
                                secondaryHeader: e.target.value,
                              })
                            }
                            placeholder="Secondary script header"
                          />
                          <div className="st-field-row">
                            <input
                              className="st-input"
                              dir={config.bilingual.dir}
                              value={config.bilingual.secondarySubtitle}
                              maxLength={160}
                              onChange={(e) =>
                                updateConfig("bilingual", {
                                  ...config.bilingual,
                                  secondarySubtitle: e.target.value,
                                })
                              }
                              placeholder="Optional blessing subtitle"
                            />
                            <select
                              className="st-select"
                              aria-label="Text direction"
                              value={config.bilingual.dir}
                              onChange={(e) =>
                                updateConfig("bilingual", {
                                  ...config.bilingual,
                                  dir: e.target.value === "rtl" ? "rtl" : "ltr",
                                })
                              }
                            >
                              <option value="rtl">RTL (Arabic/Urdu/Hebrew)</option>
                              <option value="ltr">LTR (Hindi/Chinese/Latin)</option>
                            </select>
                          </div>
                        </>
                      )}

                      {/* 10-Language Full Guest UI Localization */}
                      <label className="st-label" style={{ marginTop: "8px" }}>
                        Guest UI Language (10 Languages + Auto RTL)
                        <select
                          className="st-select"
                          value={config.guestLocale ?? "en"}
                          onChange={(e) => updateConfig("guestLocale", e.target.value as GuestLocale)}
                        >
                          {GUEST_LOCALES.map((code) => (
                            <option key={code} value={code}>
                              {GUEST_UI_STRINGS[code].nativeLabel} ({code.toUpperCase()})
                            </option>
                          ))}
                        </select>
                      </label>
                      <div
                        className="st-toggle-row"
                        onClick={() => updateConfig("showLocaleSwitcher", !config.showLocaleSwitcher)}
                      >
                        <span style={{ fontSize: "0.74rem", fontWeight: 600 }}>
                          Show 10-Language Switcher Pill for Guests
                        </span>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={config.showLocaleSwitcher}
                          className={`st-switch ${config.showLocaleSwitcher ? "is-on" : ""}`}
                        />
                      </div>
                    </div>
                  </div>
                </section>
              )}

              {customPage === "hero" && (
                <section className="st-bento-card">
                  <div className="st-card-head">
                    <h2 className="st-card-title">Page 2 · Hero Arch &amp; Backdrop Art</h2>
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
                    <div className="st-label">
                      Hero Arch Background Photo (EXIF-Stripped WebP or Curated Art)
                      <StockArtPicker
                        selectedUrl={config.heroPhotoUrl}
                        onPick={(src) => updateConfig("heroPhotoUrl", src)}
                        onUploadFile={(f) => void handleUploadPhoto(f, (url) => updateConfig("heroPhotoUrl", url))}
                        onClear={() => updateConfig("heroPhotoUrl", "")}
                      />
                    </div>
                  </div>
                </section>
              )}

              {customPage === "date" && (
                <section className="st-bento-card">
                  <div className="st-card-head">
                    <h2 className="st-card-title">Page 3 · Save the Date, Timer &amp; Calendar</h2>
                  </div>
                  <div className="st-field-stack">
                    <label className="st-label">
                      Event Date &amp; Time (Drives Live Countdown Timer)
                      <input
                        type="datetime-local"
                        className="st-input"
                        value={config.eventDateIso}
                        onChange={(e) => {
                          if (e.target.value) updateConfig("eventDateIso", e.target.value);
                        }}
                      />
                    </label>
                    <div className="st-field-row">
                      <label className="st-label">
                        Duration (Hours)
                        <input
                          type="number"
                          min={1}
                          max={72}
                          className="st-input"
                          value={config.eventDurationHours}
                          onChange={(e) =>
                            updateConfig("eventDurationHours", Math.max(1, Math.min(72, Number(e.target.value) || 4)))
                          }
                        />
                      </label>
                      <label className="st-label">
                        Scroll Heading
                        <input
                          className="st-input"
                          value={config.revealTitle}
                          onChange={(e) => updateConfig("revealTitle", e.target.value)}
                        />
                      </label>
                    </div>
                    <label className="st-label">
                      Tassel Drag Hint
                      <input
                        className="st-input"
                        value={config.revealSubtitle}
                        onChange={(e) => updateConfig("revealSubtitle", e.target.value)}
                      />
                    </label>
                    <label className="st-label">
                      Ceremony Time &amp; Venue Note (Inside Unrolled Scroll)
                      <input
                        className="st-input"
                        value={config.ceremonyNote}
                        onChange={(e) => updateConfig("ceremonyNote", e.target.value)}
                      />
                    </label>
                    <div className="st-card-sub" style={{ lineHeight: 1.5 }}>
                      Guests get <strong>Google Calendar</strong>, <strong>Outlook Web</strong>, and an{" "}
                      <strong>Apple / Outlook `.ics`</strong> download with built-in 24-hour &amp; 2-hour phone alerts.
                    </div>
                  </div>
                </section>
              )}

              {customPage === "events" && (
                <section className="st-bento-card">
                  <div className="st-card-head">
                    <h2 className="st-card-title">Page 4 · Events, PINs, Photos &amp; Maps</h2>
                    <div style={{ display: "flex", gap: "5px" }}>
                      <button
                        type="button"
                        className="st-small-btn"
                        title="Generate a fresh unique PIN for every event"
                        onClick={handleGenerateAllEventPins}
                      >
                        <RefreshCw size={12} /> All PINs
                      </button>
                      <button type="button" className="st-small-btn" onClick={handleAddEvent}>
                        <Plus size={13} /> Add
                      </button>
                    </div>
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
                            Event {idx + 1}: {ev.title}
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
                          placeholder="Event venue room or address"
                        />
                        <label className="st-label">
                          <span style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
                            <MapPin size={12} /> Per-Event Google Maps Link (optional)
                          </span>
                          <input
                            className="st-input"
                            value={ev.mapsUrl}
                            onChange={(e) => handleUpdateEvent(idx, { mapsUrl: e.target.value })}
                            placeholder="https://maps.google.com/?q=..."
                          />
                        </label>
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
                              style={{ width: "32px", height: "32px", border: "none", background: "transparent" }}
                            />
                            <input
                              type="color"
                              title="Card background"
                              value={ev.cardBg}
                              onChange={(e) => handleUpdateEvent(idx, { cardBg: e.target.value })}
                              style={{ width: "32px", height: "32px", border: "none", background: "transparent" }}
                            />
                          </div>
                        </div>
                        <div className="st-pin-box">
                          <div
                            className="st-toggle-row"
                            onClick={() => {
                              const nextOn = !ev.pinEnabled;
                              handleUpdateEvent(idx, {
                                pinEnabled: nextOn,
                                pin: nextOn && !ev.pin ? generateRandomPin(4) : ev.pin,
                              });
                            }}
                          >
                            <span style={{ display: "inline-flex", alignItems: "center", gap: "5px", fontSize: "0.74rem", fontWeight: 700 }}>
                              <Lock size={12} /> Event PIN Lock
                            </span>
                            <button
                              type="button"
                              role="switch"
                              aria-checked={ev.pinEnabled}
                              aria-label={`Require PIN for ${ev.title}`}
                              className={`st-switch ${ev.pinEnabled ? "is-on" : ""}`}
                            />
                          </div>
                          {ev.pinEnabled && (
                            <>
                              <div className="st-pin-row">
                                <input
                                  className="st-input st-pin-mono"
                                  value={ev.pin}
                                  maxLength={12}
                                  onChange={(e) =>
                                    handleUpdateEvent(idx, {
                                      pin: e.target.value.replace(/[^A-Za-z0-9]/g, ""),
                                    })
                                  }
                                  placeholder="Event PIN (4–12 chars)"
                                />
                                <button
                                  type="button"
                                  className="st-small-btn"
                                  onClick={() =>
                                    handleUpdateEvent(idx, { pin: generateRandomPin(4) })
                                  }
                                >
                                  <RefreshCw size={12} /> New
                                </button>
                              </div>
                              <input
                                className="st-input"
                                value={ev.pinHint}
                                maxLength={80}
                                onChange={(e) => handleUpdateEvent(idx, { pinHint: e.target.value })}
                                placeholder="Event PIN hint (e.g. Close family & bridal party)"
                              />
                            </>
                          )}
                        </div>
                        <div className="st-label">
                          Event Card Photo
                          <StockArtPicker
                            selectedUrl={ev.imageUrl}
                            onPick={(src) => handleUpdateEvent(idx, { imageUrl: src })}
                            onUploadFile={(f) =>
                              void handleUploadPhoto(f, (url) => handleUpdateEvent(idx, { imageUrl: url }))
                            }
                            onClear={() => handleUpdateEvent(idx, { imageUrl: "" })}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {customPage === "story" && (
                <section className="st-bento-card">
                  <div className="st-card-head">
                    <h2 className="st-card-title">Page 5 · Photo Story &amp; Reception Card</h2>
                    <button type="button" className="st-small-btn" onClick={handleAddStoryPhoto}>
                      <Plus size={13} /> Add Photo
                    </button>
                  </div>
                  <div className="st-field-stack">
                    <label className="st-label">
                      Photo Story Heading
                      <input
                        className="st-input"
                        value={config.storyHeading}
                        onChange={(e) => updateConfig("storyHeading", e.target.value)}
                      />
                    </label>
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
                        <StockArtPicker
                          selectedUrl={photo.imageUrl}
                          onPick={(src) => {
                            const next = config.storyPhotos.map((p, i) =>
                              i === idx ? { ...p, imageUrl: src } : p
                            );
                            updateConfig("storyPhotos", next);
                          }}
                          onUploadFile={(f) =>
                            void handleUploadPhoto(f, (url) => {
                              const next = config.storyPhotos.map((p, i) =>
                                i === idx ? { ...p, imageUrl: url } : p
                              );
                              updateConfig("storyPhotos", next);
                            })
                          }
                          onClear={() =>
                            updateConfig(
                              "storyPhotos",
                              config.storyPhotos.filter((_, i) => i !== idx)
                            )
                          }
                        />
                      </div>
                    ))}

                    <label className="st-label">
                      Highlight Reception / Gala Title
                      <input
                        className="st-input"
                        value={config.highlightTitle}
                        onChange={(e) => updateConfig("highlightTitle", e.target.value)}
                      />
                    </label>
                    <label className="st-label">
                      Highlight Date &amp; Time
                      <input
                        className="st-input"
                        value={config.highlightDate}
                        onChange={(e) => updateConfig("highlightDate", e.target.value)}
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
                    <div className="st-label">
                      Highlight Card Backdrop Image
                      <StockArtPicker
                        selectedUrl={config.highlightImageUrl}
                        onPick={(src) => updateConfig("highlightImageUrl", src)}
                        onUploadFile={(f) =>
                          void handleUploadPhoto(f, (url) => updateConfig("highlightImageUrl", url))
                        }
                        onClear={() => updateConfig("highlightImageUrl", "")}
                      />
                    </div>
                  </div>
                </section>
              )}

              {customPage === "venue" && (
                <section className="st-bento-card">
                  <div className="st-card-head">
                    <h2 className="st-card-title">Page 6 · Google Maps, RSVP &amp; Share Slug</h2>
                  </div>
                  <div className="st-field-stack">
                    <label className="st-label">
                      Map Visual Style
                      <select
                        className="st-select"
                        value={config.mapDisplayMode}
                        onChange={(e) => updateConfig("mapDisplayMode", e.target.value as MapDisplayMode)}
                      >
                        <option value="embed">Live Interactive Google Maps Embed (Recommended)</option>
                        <option value="illustrated">Minimalist Illustrated Route Card</option>
                      </select>
                    </label>
                    <label className="st-label">
                      Venue Name
                      <input
                        className="st-input"
                        value={config.venueName}
                        onChange={(e) => updateConfig("venueName", e.target.value)}
                      />
                    </label>
                    <label className="st-label">
                      Full Street Address
                      <input
                        className="st-input"
                        value={config.venueAddress}
                        onChange={(e) => updateConfig("venueAddress", e.target.value)}
                      />
                    </label>
                    <label className="st-label">
                      Google Maps / Apple Maps Link
                      <input
                        className="st-input"
                        value={config.mapsUrl}
                        onChange={(e) => updateConfig("mapsUrl", e.target.value)}
                        placeholder="https://maps.google.com/?q=..."
                      />
                      {config.mapsUrl && (
                        <span
                          style={{
                            fontSize: "0.7rem",
                            color: isAllowedMapUrl(config.mapsUrl) ? "#059669" : "#b91c1c",
                          }}
                        >
                          {isAllowedMapUrl(config.mapsUrl)
                            ? "✓ Verified navigation link (Google/Apple/OSM/Waze)"
                            : "✗ Blocked: Only verified map provider domains are allowed"}
                        </span>
                      )}
                    </label>
                    <label className="st-label">
                      Parking / Arrival Note (optional)
                      <input
                        className="st-input"
                        value={config.venueArrivalNote}
                        onChange={(e) => updateConfig("venueArrivalNote", e.target.value)}
                        placeholder="Valet parking at Main Gate..."
                      />
                    </label>
                    <label className="st-label">
                      RSVP Prompt
                      <input
                        className="st-input"
                        value={config.rsvpPrompt}
                        onChange={(e) => updateConfig("rsvpPrompt", e.target.value)}
                      />
                    </label>
                    <div className="st-field-row">
                      <label className="st-label">
                        Accept / Congrats Button Label (optional)
                        <input
                          className="st-input"
                          value={config.rsvpAcceptLabel ?? ""}
                          maxLength={48}
                          placeholder="e.g. Confirm Seat · or · Send Congrats!"
                          onChange={(e) => updateConfig("rsvpAcceptLabel", e.target.value)}
                        />
                      </label>
                      <label className="st-label">
                        Decline / Remote Button Label (optional)
                        <input
                          className="st-input"
                          value={config.rsvpDeclineLabel ?? ""}
                          maxLength={48}
                          placeholder="e.g. Livestream Only · or · Send Wishes"
                          onChange={(e) => updateConfig("rsvpDeclineLabel", e.target.value)}
                        />
                      </label>
                    </div>
                    <label className="st-label">
                      RSVP Deadline Note
                      <input
                        className="st-input"
                        value={config.rsvpDeadline}
                        onChange={(e) => updateConfig("rsvpDeadline", e.target.value)}
                      />
                    </label>
                    <label className="st-label">
                      Custom Shareable URL Slug
                      <input
                        className="st-input"
                        value={customSlugInput}
                        onChange={(e) => setCustomSlugInput(e.target.value)}
                        placeholder={sanitizeSlug(config.headline) || "aarav-ananya"}
                      />
                    </label>

                    {/* Dietary, Shuttle, Blessings Wall, Post-Event Photo Keepsake & Auto-Archive */}
                    <div className="st-pin-box" style={{ background: "var(--nl-surface-alt)", borderColor: "var(--nl-border)" }}>
                      <div
                        className="st-toggle-row"
                        onClick={() => updateConfig("rsvpCollectDietary", !config.rsvpCollectDietary)}
                      >
                        <span style={{ fontSize: "0.75rem", fontWeight: 600 }}>
                          Collect Dietary Preference (Halal/Kosher/Veg) &amp; Allergies
                        </span>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={config.rsvpCollectDietary}
                          className={`st-switch ${config.rsvpCollectDietary ? "is-on" : ""}`}
                        />
                      </div>
                      <div
                        className="st-toggle-row"
                        onClick={() => updateConfig("rsvpCollectShuttle", !config.rsvpCollectShuttle)}
                      >
                        <span style={{ fontSize: "0.75rem", fontWeight: 600 }}>
                          Ask Guests if Hotel Shuttle Needed
                        </span>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={config.rsvpCollectShuttle}
                          className={`st-switch ${config.rsvpCollectShuttle ? "is-on" : ""}`}
                        />
                      </div>
                      <div
                        className="st-toggle-row"
                        onClick={() => updateConfig("blessingsEnabled", !config.blessingsEnabled)}
                      >
                        <span style={{ fontSize: "0.75rem", fontWeight: 600 }}>
                          Enable Moderated Blessings &amp; Wishes Wall
                        </span>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={config.blessingsEnabled}
                          className={`st-switch ${config.blessingsEnabled ? "is-on" : ""}`}
                        />
                      </div>
                      <div
                        className="st-toggle-row"
                        onClick={() => updateConfig("guestPhotosEnabled", !config.guestPhotosEnabled)}
                      >
                        <span style={{ fontSize: "0.75rem", fontWeight: 600 }}>
                          Enable Moderated Guest Photo Drop (EXIF-Free WebP)
                        </span>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={config.guestPhotosEnabled}
                          className={`st-switch ${config.guestPhotosEnabled ? "is-on" : ""}`}
                        />
                      </div>
                      <label className="st-label">
                        <span style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
                          <Camera size={12} /> Post-Event Photo Album Link (Google Photos / iCloud / Dropbox)
                        </span>
                        <input
                          className="st-input"
                          value={config.postEventAlbumUrl}
                          onChange={(e) => updateConfig("postEventAlbumUrl", e.target.value)}
                          placeholder="https://photos.app.goo.gl/..."
                        />
                        {config.postEventAlbumUrl && (
                          <span
                            style={{
                              fontSize: "0.7rem",
                              color: isAllowedPhotoAlbumUrl(config.postEventAlbumUrl) ? "#059669" : "#b91c1c",
                            }}
                          >
                            {isAllowedPhotoAlbumUrl(config.postEventAlbumUrl)
                              ? "✓ Verified photo album host"
                              : "✗ Only Google Photos, iCloud, Dropbox, Flickr, or SmugMug HTTPS URLs allowed"}
                          </span>
                        )}
                      </label>
                      <label className="st-label">
                        Privacy Auto-Archive After Event Date
                        <select
                          className="st-select"
                          value={config.autoArchiveDays}
                          onChange={(e) =>
                            updateConfig(
                              "autoArchiveDays",
                              Number(e.target.value) as 0 | 30 | 90
                            )
                          }
                        >
                          <option value={0}>Keep Online Indefinitely (Default)</option>
                          <option value={30}>Auto-Archive 30 Days After Event</option>
                          <option value={90}>Auto-Archive 90 Days After Event</option>
                        </select>
                      </label>
                    </div>
                    <div className="st-pin-box">
                      <div
                        className="st-toggle-row"
                        onClick={() => {
                          const nextOn = !config.accessControl.invitePinEnabled;
                          updateAccessControl({
                            invitePinEnabled: nextOn,
                            invitePin:
                              nextOn && !config.accessControl.invitePin
                                ? generateRandomPin(4)
                                : config.accessControl.invitePin,
                          });
                        }}
                      >
                        <span style={{ fontWeight: 700, fontSize: "0.76rem" }}>
                          Master Invitation PIN Lock
                        </span>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={config.accessControl.invitePinEnabled}
                          className={`st-switch ${config.accessControl.invitePinEnabled ? "is-on" : ""}`}
                        />
                      </div>
                      {config.accessControl.invitePinEnabled && (
                        <>
                          <div className="st-pin-row">
                            <input
                              className="st-input st-pin-mono"
                              value={config.accessControl.invitePin}
                              maxLength={12}
                              onChange={(e) =>
                                updateAccessControl({
                                  invitePin: e.target.value.replace(/[^A-Za-z0-9]/g, ""),
                                })
                              }
                              placeholder="Invitation PIN"
                            />
                            <button
                              type="button"
                              className="st-small-btn"
                              onClick={() => updateAccessControl({ invitePin: generateRandomPin(4) })}
                            >
                              <RefreshCw size={12} /> New
                            </button>
                          </div>
                          <input
                            className="st-input"
                            value={config.accessControl.invitePinHint}
                            maxLength={100}
                            onChange={(e) => updateAccessControl({ invitePinHint: e.target.value })}
                            placeholder="Guest hint shown on PIN gate"
                          />
                          <input
                            type="password"
                            className="st-input"
                            value={config.accessControl.recoveryPassphrase}
                            maxLength={80}
                            onChange={(e) =>
                              updateAccessControl({ recoveryPassphrase: e.target.value })
                            }
                            placeholder="Creator forgot-PIN recovery passphrase (min 6 chars)"
                          />
                          <input
                            className="st-input"
                            value={config.accessControl.recoveryHint}
                            maxLength={80}
                            onChange={(e) => updateAccessControl({ recoveryHint: e.target.value })}
                            placeholder="Reminder hint for your recovery passphrase"
                          />
                        </>
                      )}
                    </div>
                  </div>
                </section>
              )}

              {/* Guided Next Page / Previous Page Footer */}
              <div className="st-page-footer">
                <button
                  type="button"
                  className="st-small-btn"
                  disabled={pageIdx <= 0}
                  onClick={goToPrevPage}
                >
                  <ArrowLeft size={13} /> Prev Page
                </button>
                <span className="st-card-sub">
                  Page {pageIdx + 1} of {CUSTOM_PAGES.length}
                </span>
                {pageIdx < CUSTOM_PAGES.length - 1 ? (
                  <button type="button" className="st-publish-btn" onClick={goToNextPage}>
                    Next Page <ArrowRight size={13} />
                  </button>
                ) : (
                  <button
                    type="button"
                    className="st-publish-btn"
                    disabled={publishing || !safetyAudit.ok}
                    onClick={() => void handlePublish()}
                  >
                    <Send size={13} /> Publish Link
                  </button>
                )}
              </div>
            </>
          )}
        </aside>

        {/* CENTER-RIGHT: Dotted Interactive Live Preview Stage */}
        <section className="st-preview-stage" aria-label="Interactive Live Preview">
          <div className="st-preview-toolbar">
            <span className="st-preview-hint">
              <Sparkles size={14} />
              Live preview — tap cover, drag tassel, swipe events &amp; test Google Maps
            </span>
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
              <button
                type="button"
                className="st-small-btn"
                onClick={() => setExamplesModalOpen(true)}
              >
                <Images size={13} /> {SHOWCASE_EXAMPLES.length} Examples
              </button>
              <button
                type="button"
                className="st-small-btn"
                style={
                  previewPinLock
                    ? { background: "var(--nl-accent)", color: "#ffffff", borderColor: "var(--nl-accent)" }
                    : undefined
                }
                onClick={() => setPreviewPinLock((v) => !v)}
              >
                {previewPinLock ? <Unlock size={13} /> : <Lock size={13} />}
                {previewPinLock ? "Exit PIN Test" : "Test PIN Lock"}
              </button>
              <button
                type="button"
                className="st-small-btn"
                onClick={() => setLoadInviteModalOpen(true)}
              >
                <FolderOpen size={13} /> Load Invite
              </button>
              <button
                type="button"
                className="st-small-btn"
                onClick={() => setForgotPinModalOpen(true)}
              >
                <KeyRound size={13} /> Reset PINs
              </button>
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
                <Users size={13} /> Host Dashboard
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
                    activeSection={activePreviewSection}
                    previewPinLock={previewPinLock}
                    onExitPinPreview={() => setPreviewPinLock(false)}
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
                      activeSection={activePreviewSection}
                      previewPinLock={previewPinLock}
                      onExitPinPreview={() => setPreviewPinLock(false)}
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

          {/* Bottom Floating Share Bar */}
          <div className="st-share-bar">
            <span className="st-share-url" title={effectiveShareUrl}>
              <Link2 size={13} />
              {displayUrlShort}
            </span>
            <button
              type="button"
              className="st-share-btn"
              disabled={savingDraftToProfile}
              onClick={handleSaveDraftToProfile}
              title="Save this work-in-progress draft to your cloud Creator Profile"
            >
              <Save size={14} />
              {savingDraftToProfile ? "Saving..." : "Save Draft"}
            </button>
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
            <button
              type="button"
              className="st-share-btn"
              onClick={() =>
                requireCreatorRegistration("generate personalized guest magic links", () =>
                  setGuestLinksModalOpen(true)
                )
              }
            >
              <Users size={14} />
              Guest Links
            </button>
            <button
              type="button"
              className="st-share-btn"
              disabled={storyCardBusy}
              onClick={() => void handleExportStoryCard()}
            >
              <ImageDown size={14} />
              {storyCardBusy ? "Rendering..." : "9:16 Card"}
            </button>
            <button type="button" className="st-share-btn" onClick={() => setQrModalOpen(true)}>
              <QrCode size={14} />
              QR Code
            </button>
            <button type="button" className="st-share-btn" onClick={handleExportHtml}>
              <Code2 size={14} />
              Export HTML
            </button>
            <button type="button" className="st-share-btn" onClick={handleExportJsonBackup} title="Download reusable JSON config backup">
              <FileJson size={14} />
              Export JSON
            </button>
            <label className="st-share-btn" style={{ cursor: "pointer" }} title="Load a saved InviteCraft JSON backup">
              <Upload size={14} />
              Import JSON
              <input
                type="file"
                accept="application/json,.json"
                style={{ display: "none" }}
                onChange={(e) => {
                  void handleImportJsonBackup(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
            </label>
          </div>
        </section>
      </div>

      {/* Mobile Bottom Creator Navigation */}
      <nav className="st-mobile-nav" aria-label="Mobile studio controls">
        <button
          type="button"
          className={`st-mnav-btn ${mobileTab === "theme" ? "is-active" : ""}`}
          onClick={() => {
            setMobileTab("theme");
            setExamplesModalOpen(true);
          }}
        >
          <Images size={17} />
          Examples
        </button>
        <button
          type="button"
          className={`st-mnav-btn ${mobileTab === "details" ? "is-active" : ""}`}
          onClick={() => {
            setMobileTab("details");
            setStudioMode("custom");
            setCustomPage("hero");
          }}
        >
          <Palette size={17} />
          Pages
        </button>
        <button
          type="button"
          className={`st-mnav-btn ${mobileTab === "events" ? "is-active" : ""}`}
          onClick={() => {
            setMobileTab("events");
            setStudioMode("custom");
            setCustomPage("events");
          }}
        >
          <MapPin size={17} />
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
        <button type="button" className="st-mnav-btn" onClick={() => void handlePublish()}>
          <Share2 size={17} />
          Publish
        </button>
      </nav>

      {/* 40-Example Luxury Multi-Faith & Global Showcase Gallery Modal */}
      {examplesModalOpen && (
        <div
          className="st-modal-bg"
          role="dialog"
          aria-modal="true"
          aria-label={`Browse ${SHOWCASE_EXAMPLES.length} Luxury Invitation Examples`}
        >
          <div className="st-modal is-wide">
            <div className="st-modal-head">
              <div>
                <h2>
                  Explore {SHOWCASE_EXAMPLES.length} Interactive Templates ({THEME_LIST.length} Themes · {LYRIA_TRACKS.length} Lyria Tracks)
                </h2>
                <span className="st-card-sub">
                  World Faiths, Global Weddings, Anime &amp; Pop Culture, Modern Meetings, Casual Get-Togethers &amp; Announcements — each with 1-of-1 WebP art &amp; matched Google Lyria audio.
                </span>
              </div>
              <button type="button" className="st-icon-btn" onClick={() => setExamplesModalOpen(false)}>
                <X size={16} />
              </button>
            </div>

            <input
              type="search"
              className="st-examples-search"
              value={exampleQuery}
              onChange={(e) => setExampleQuery(e.target.value)}
              placeholder="Search Anime, Keynote, Hackathon, Housewarming, Book Club, Announcement, Christian, Judaism, Islam, Hindu, Sikh..."
            />

            <div className="st-subtabs" style={{ marginTop: "2px" }}>
              {EXAMPLE_CATEGORY_TABS.map((cat) => {
                const count =
                  cat === "All"
                    ? SHOWCASE_EXAMPLES.length
                    : SHOWCASE_EXAMPLES.filter((e) => e.category === cat).length;
                return (
                  <button
                    key={cat}
                    type="button"
                    className={`st-subtab ${exampleCategory === cat ? "is-active" : ""}`}
                    onClick={() => setExampleCategory(cat)}
                  >
                    {cat} ({count})
                  </button>
                );
              })}
            </div>

            <div className="st-examples-grid">
              {filteredExamples.map((ex) => {
                const track = resolveMusicTrack(ex.musicPreset);
                const isSaved = Boolean(
                  creatorProfile?.preferences.bookmarkedTemplates?.includes(ex.id)
                );
                return (
                  <div
                    key={ex.id}
                    className="st-example-card"
                    role="button"
                    tabIndex={0}
                    onClick={() => handleLoadExample(ex)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        handleLoadExample(ex);
                      }
                    }}
                  >
                    <div className="st-example-img-wrap">
                      <img src={resolveShowcaseUrl(ex.previewImage)} alt={ex.title} loading="lazy" />
                      <span className="st-example-badge">{ex.badge}</span>
                      <button
                        type="button"
                        aria-label={isSaved ? `Remove ${ex.title} bookmark` : `Save ${ex.title} to Profile`}
                        onClick={(e) => handleToggleBookmarkTemplate(ex, e)}
                        style={{
                          position: "absolute",
                          top: "8px",
                          right: "8px",
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "4px",
                          padding: "4px 8px",
                          borderRadius: "999px",
                          border: "none",
                          background: isSaved ? "#059669" : "rgba(15,23,42,0.72)",
                          color: "#fff",
                          fontSize: "0.66rem",
                          fontWeight: 700,
                          cursor: "pointer",
                        }}
                      >
                        <Bookmark size={10} fill={isSaved ? "currentColor" : "none"} />
                        {isSaved ? "Saved" : "Save"}
                      </button>
                    </div>
                    <div className="st-example-meta">
                      <strong>{ex.title}</strong>
                      <span>
                        {ex.category} · {THEMES[ex.themeId].name}
                      </span>
                      {track && (
                        <span className="st-example-music">
                          ♪ {track.title}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Publish Success Modal (with Guest PIN Sheet + Host Forgot-PIN Recovery Key) */}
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
            <div className="st-item-card" style={{ marginBottom: "12px" }}>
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
                <button
                  type="button"
                  className="st-share-btn"
                  onClick={() => {
                    setPublishModalOpen(false);
                    setGuestLinksModalOpen(true);
                  }}
                >
                  <Users size={14} /> Personalized Guest Links
                </button>
                <button
                  type="button"
                  className="st-share-btn"
                  disabled={storyCardBusy}
                  onClick={() => void handleExportStoryCard()}
                >
                  <ImageDown size={14} /> 9:16 Story Card
                </button>
              </div>
            </div>

            {(config.accessControl.invitePinEnabled || lockedEventsCount > 0) && (
              <div className="st-item-card" style={{ marginBottom: "12px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px" }}>
                  <strong style={{ fontSize: "0.74rem", color: "var(--nl-accent)" }}>
                    GUEST ACCESS PINS (SHARE ONLY WITH INVITED GUESTS)
                  </strong>
                  <button type="button" className="st-small-btn" onClick={() => void handleCopyHostPinSheet()}>
                    {copiedPinSheet ? <Check size={12} /> : <Copy size={12} />}
                    {copiedPinSheet ? "Copied" : "Copy PINs"}
                  </button>
                </div>
                <div className="ic-pin-sheet">
                  <div className="ic-pin-sheet-row is-main">
                    <span>Main Invitation PIN</span>
                    <code>
                      {config.accessControl.invitePinEnabled
                        ? config.accessControl.invitePin || "(Active)"
                        : "Open"}
                    </code>
                  </div>
                  {config.events.map((ev) => (
                    <div key={ev.id} className="ic-pin-sheet-row">
                      <span>{ev.title}</span>
                      <code>{ev.pinEnabled ? ev.pin || "(Active)" : "Open"}</code>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {hosted.mode === "hosted" && hosted.manageToken && (
              <div className="st-item-card">
                <strong style={{ fontSize: "0.74rem", color: "var(--nl-accent)" }}>
                  PRIVATE HOST KEY (EDIT, VIEW RSVPS &amp; RESET FORGOTTEN PINS)
                </strong>
                <p style={{ fontSize: "0.76rem", color: "var(--nl-muted)", margin: 0 }}>
                  Saved in this browser. Download your recovery card so you can create new PINs anytime if you ever forget them.
                </p>
                <input className="st-input" readOnly value={hosted.manageToken} />
                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                  <button type="button" className="st-small-btn" onClick={handleDownloadRecoveryCard}>
                    <Download size={13} /> Download Recovery &amp; PIN Card (.txt)
                  </button>
                  <button
                    type="button"
                    className="st-small-btn"
                    onClick={() => {
                      setPublishModalOpen(false);
                      setForgotPinModalOpen(true);
                    }}
                  >
                    <KeyRound size={13} /> Reset / Create New PINs
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Creator Forgot-PIN Recovery & New PIN Modal */}
      <ForgotPinModal
        open={forgotPinModalOpen}
        initialSlug={hosted?.mode === "hosted" ? hosted.slug : ""}
        initialManageToken={hosted?.mode === "hosted" ? hosted.manageToken : ""}
        recoveryHint={config.accessControl.recoveryHint}
        onClose={() => setForgotPinModalOpen(false)}
        onPinsUpdated={({ newInvitePin, invitePinEnabled, rotatedManageToken }) => {
          if (hosted && rotatedManageToken) {
            const updatedHosted: HostedState = { ...hosted, manageToken: rotatedManageToken };
            setHosted(updatedHosted);
            localStorage.setItem(STORAGE_HOSTED_KEY, JSON.stringify(updatedHosted));
          }
          if (newInvitePin !== undefined) {
            updateAccessControl({
              invitePinEnabled,
              invitePin: newInvitePin,
            });
          }
          showToast("New PINs saved! Old PINs have been revoked.");
        }}
      />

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

      {/* Load Published Invite Modal (Edit from Any Device) */}
      <LoadPublishedInviteModal
        open={loadInviteModalOpen}
        onClose={() => setLoadInviteModalOpen(false)}
        onLoaded={({ slug, shareUrl, manageToken, config: loadedCfg }) => {
          setConfig(loadedCfg);
          setCustomSlugInput(slug);
          const nextHosted: HostedState = {
            slug,
            shareUrl,
            manageToken,
            mode: "hosted",
          };
          setHosted(nextHosted);
          localStorage.setItem(STORAGE_HOSTED_KEY, JSON.stringify(nextHosted));
          setCoverResetKey((k) => k + 1);
          showToast(`Loaded "${loadedCfg.headline}" — make edits and click Update Link!`);
        }}
      />

      {/* Creator Profile Signup / Sign-In Gate */}
      <NlRegistrationModal
        open={creatorRegModalOpen}
        mode="creator"
        actionLabel={creatorRegActionLabel}
        slug={hosted?.slug}
        onClose={() => {
          setCreatorRegModalOpen(false);
          pendingCreatorActionRef.current = null;
        }}
        onProfileAuthenticated={(prof, items) => {
          setCreatorProfile(prof);
          setSavedVaultItems(items);
          if (prof.preferences.studioUiTheme) {
            setStudioTheme(prof.preferences.studioUiTheme);
          }
        }}
        onRegistered={(user) => {
          setCreatorRegModalOpen(false);
          showToast(`Welcome, ${user.name}! Your Creator Profile is active.`);
          const next = pendingCreatorActionRef.current;
          pendingCreatorActionRef.current = null;
          if (next) next();
        }}
      />

      {/* Creator Profile & Saved Items Vault Modal */}
      <CreatorProfileModal
        open={profileModalOpen}
        profile={creatorProfile}
        items={savedVaultItems}
        currentConfig={config}
        onClose={() => setProfileModalOpen(false)}
        onProfileUpdated={setCreatorProfile}
        onItemsUpdated={setSavedVaultItems}
        onLoadSavedItem={(item, asDuplicate) => {
          setConfig(item.config);
          setCoverResetKey((k) => k + 1);
          if (!asDuplicate && item.itemType === "published" && item.slug && item.manageToken) {
            const nextHosted: HostedState = {
              slug: item.slug,
              shareUrl: item.shareUrl,
              manageToken: item.manageToken,
              mode: "hosted",
            };
            setHosted(nextHosted);
            setCustomSlugInput(item.slug);
            localStorage.setItem(STORAGE_HOSTED_KEY, JSON.stringify(nextHosted));
            saveToHostVault({
              slug: item.slug,
              headline: item.title,
              shareUrl: item.shareUrl,
              manageToken: item.manageToken,
              updatedAt: item.updatedAt,
            });
            showToast(`Loaded published invite "${item.title}" — ready to edit or manage RSVPs!`);
          } else {
            setHosted(null);
            setCustomSlugInput("");
            localStorage.removeItem(STORAGE_HOSTED_KEY);
            showToast(
              asDuplicate
                ? `Duplicated "${item.title}" as a fresh draft!`
                : `Loaded saved draft "${item.title}"!`
            );
          }
        }}
        onLoadBookmarkedTemplate={(ex) => handleLoadExample(ex)}
        onApplyMusicTrack={(trackId) => {
          setConfig((prev) => ({
            ...prev,
            musicPreset: trackId,
            customMusicUrl: "",
            features: { ...prev.features, ambientMusic: true },
          }));
        }}
        onApplyDefaultsToStudio={handleApplyProfileDefaults}
        onSignedOut={() => {
          setCreatorProfile(null);
          setSavedVaultItems([]);
          showToast("Signed out of your Creator Profile.");
        }}
        onToast={showToast}
      />

      {/* AI Agents & Remote MCP Quick-Connect Modal */}
      <AgentMcpQuickModal
        open={agentMcpModalOpen}
        config={config}
        onClose={() => setAgentMcpModalOpen(false)}
        onToast={showToast}
      />

      {/* Personalized Guest Magic Links & Bulk CSV Generator Modal */}
      <PersonalizedGuestLinksModal
        open={guestLinksModalOpen}
        baseUrl={effectiveShareUrl}
        config={config}
        onClose={() => setGuestLinksModalOpen(false)}
        onToast={showToast}
      />

      {/* Host Dashboard Modal (RSVPs + Door Check-In + Tables + Planner Link + Blessings + Guest Photos) */}
      {rsvpModalOpen && (
        <div className="st-modal-bg" role="dialog" aria-modal="true" aria-label="Host Dashboard">
          <div className="st-modal is-wide" style={{ maxWidth: "860px" }}>
            <div className="st-modal-head">
              <h2>Host Dashboard · Check-In, Seating, Blessings &amp; Photos</h2>
              <button type="button" className="st-icon-btn" onClick={() => setRsvpModalOpen(false)}>
                <X size={16} />
              </button>
            </div>
            {!hosted || hosted.mode !== "hosted" ? (
              <p style={{ fontSize: "0.84rem", color: "var(--nl-muted)" }}>
                Publish a hosted NavigatorsLab link first (or click <strong>Load Invite</strong> with your Host Key)
                to track real-time RSVPs, door QR check-ins, table assignments, read-only caterer links, blessings, and guest photos.
              </p>
            ) : rsvpsLoading ? (
              <p style={{ fontSize: "0.84rem", color: "var(--nl-muted)" }}>Loading host ledger…</p>
            ) : (
              <>
                <div className="st-subtabs" style={{ marginBottom: "12px" }}>
                  <button
                    type="button"
                    className={`st-subtab ${hostDashTab === "rsvps" ? "is-active" : ""}`}
                    onClick={() => setHostDashTab("rsvps")}
                  >
                    <Users size={12} style={{ display: "inline", marginRight: "4px" }} />
                    RSVPs &amp; Check-In ({rsvps.length})
                  </button>
                  <button
                    type="button"
                    className={`st-subtab ${hostDashTab === "blessings" ? "is-active" : ""}`}
                    onClick={() => setHostDashTab("blessings")}
                  >
                    <Heart size={12} style={{ display: "inline", marginRight: "4px" }} />
                    Blessings ({hostBlessings.length})
                  </button>
                  <button
                    type="button"
                    className={`st-subtab ${hostDashTab === "photos" ? "is-active" : ""}`}
                    onClick={() => setHostDashTab("photos")}
                  >
                    <Camera size={12} style={{ display: "inline", marginRight: "4px" }} />
                    Photos Moderation ({hostPhotos.length})
                  </button>
                </div>

                {hostDashTab === "rsvps" ? (
                  <>
                    <div className="st-analytics-strip">
                      <div className="st-stat-card">
                        <strong>{rsvpAnalytics?.totalAttendingGuests ?? 0}</strong>
                        <span>Attending Guests</span>
                      </div>
                      <div className="st-stat-card">
                        <strong>{rsvpAnalytics?.acceptedResponses ?? 0}</strong>
                        <span>Accepted Parties</span>
                      </div>
                      <div className="st-stat-card">
                        <strong>{rsvpAnalytics?.checkedInGuests ?? 0}</strong>
                        <span>Checked In ({rsvpAnalytics?.checkedInParties ?? 0})</span>
                      </div>
                      <div className="st-stat-card">
                        <strong>{rsvpAnalytics?.declinedResponses ?? 0}</strong>
                        <span>Declined</span>
                      </div>
                      <div className="st-stat-card">
                        <strong>{rsvpAnalytics?.shuttleGuests ?? 0}</strong>
                        <span>Shuttle Seats</span>
                      </div>
                    </div>

                    {/* Door QR Check-In Verifier + Scoped Read-Only Caterer / Planner Link */}
                    <div className="st-item-card" style={{ margin: "10px 0", display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between" }}>
                      <form
                        onSubmit={(e) => void handleVerifyCheckInCode(e)}
                        style={{ display: "flex", gap: "6px", flex: "1 1 280px", alignItems: "center" }}
                      >
                        <input
                          type="text"
                          className="st-input"
                          style={{ padding: "6px 10px", fontSize: "0.78rem" }}
                          value={checkInCodeInput}
                          onChange={(e) => setCheckInCodeInput(e.target.value)}
                          placeholder="Paste Guest QR Check-In Code or URL..."
                          aria-label="Verify Guest QR Check-In Code"
                        />
                        <button type="submit" className="st-small-btn" disabled={checkInBusy}>
                          <CheckCircle2 size={13} /> {checkInBusy ? "Verifying..." : "Verify QR"}
                        </button>
                      </form>
                      <div style={{ display: "flex", gap: "6px", alignItems: "center", flexWrap: "wrap" }}>
                        <button
                          type="button"
                          className="st-small-btn"
                          disabled={plannerBusy}
                          onClick={() => void handleGeneratePlannerLink()}
                        >
                          <ClipboardList size={13} />
                          {plannerBusy ? "Generating..." : "Copy Caterer / Planner Read-Only Link"}
                        </button>
                        {plannerLinkUrl && (
                          <a
                            className="st-small-btn"
                            style={{ textDecoration: "none" }}
                            href={plannerLinkUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            Open Board ↗
                          </a>
                        )}
                      </div>
                    </div>

                    {rsvpAnalytics &&
                      (Object.keys(rsvpAnalytics.eventHeadcounts).length > 0 ||
                        Object.keys(rsvpAnalytics.dietaryCounts).length > 0) && (
                        <div className="st-analytics-grid">
                          <div className="st-item-card">
                            <strong style={{ fontSize: "0.74rem", color: "var(--nl-muted)" }}>
                              PER-EVENT HEADCOUNT
                            </strong>
                            <div style={{ display: "flex", flexWrap: "wrap", gap: "6px", marginTop: "4px" }}>
                              {Object.entries(rsvpAnalytics.eventHeadcounts).map(([evTitle, count]) => (
                                <span key={evTitle} className="st-pin-badge">
                                  {evTitle}: {count}
                                </span>
                              ))}
                            </div>
                          </div>
                          <div className="st-item-card">
                            <strong style={{ fontSize: "0.74rem", color: "var(--nl-muted)" }}>
                              DIETARY BREAKDOWN
                            </strong>
                            <div style={{ display: "flex", flexWrap: "wrap", gap: "6px", marginTop: "4px" }}>
                              {Object.entries(rsvpAnalytics.dietaryCounts).map(([diet, count]) => (
                                <span key={diet} className="st-pin-badge">
                                  {diet}: {count}
                                </span>
                              ))}
                            </div>
                          </div>
                        </div>
                      )}

                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", flexWrap: "wrap", margin: "10px 0" }}>
                      {rsvps.length > 0 && (
                        <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", alignItems: "center", flex: "1 1 280px" }}>
                          <input
                            type="search"
                            className="st-input"
                            style={{ maxWidth: "210px", padding: "6px 10px", fontSize: "0.78rem" }}
                            value={rsvpSearch}
                            onChange={(e) => setRsvpSearch(e.target.value)}
                            placeholder="Filter guest, table, dietary..."
                            aria-label="Search guest RSVPs"
                          />
                          {(["all", "accept", "checked_in", "decline", "shuttle"] as const).map((f) => (
                            <button
                              key={f}
                              type="button"
                              className={`st-subtab ${rsvpFilter === f ? "is-active" : ""}`}
                              style={{ padding: "4px 9px", fontSize: "0.72rem" }}
                              onClick={() => setRsvpFilter(f)}
                            >
                              {f === "all"
                                ? "All"
                                : f === "accept"
                                ? "Accepts"
                                : f === "checked_in"
                                ? "Checked In"
                                : f === "decline"
                                ? "Declines"
                                : "Shuttle"}
                            </button>
                          ))}
                        </div>
                      )}
                      {rsvps.length > 0 && (
                        <div style={{ display: "flex", gap: "8px" }}>
                          <button type="button" className="st-small-btn" onClick={handlePrintSeatingSummary}>
                            <Printer size={13} /> Print Seating Summary
                          </button>
                          <button type="button" className="st-small-btn" onClick={handleExportRsvpCsv}>
                            <Download size={13} /> Export Full CSV
                          </button>
                        </div>
                      )}
                    </div>

                    {rsvps.length === 0 ? (
                      <p style={{ fontSize: "0.82rem", color: "var(--nl-muted)", marginTop: "14px" }}>
                        No guest responses yet. Share your link to start collecting RSVPs!
                      </p>
                    ) : filteredRsvps.length === 0 ? (
                      <p style={{ fontSize: "0.82rem", color: "var(--nl-muted)", marginTop: "14px" }}>
                        No RSVPs match your current filter.
                      </p>
                    ) : (
                      <div style={{ overflowX: "auto" }}>
                        <table className="st-rsvp-table">
                          <thead>
                            <tr>
                              <th>Guest</th>
                              <th>Status</th>
                              <th>Seats</th>
                              <th>Table</th>
                              <th>Door Check-In</th>
                              <th>Dietary / Allergies</th>
                              <th>Note</th>
                            </tr>
                          </thead>
                          <tbody>
                            {filteredRsvps.map((r) => (
                              <tr key={r.id}>
                                <td>
                                  <strong>{r.guestName}</strong>
                                  {r.shuttleNeeded && (
                                    <div style={{ fontSize: "0.68rem", color: "var(--nl-accent)" }}>
                                      Shuttle needed
                                    </div>
                                  )}
                                </td>
                                <td>{r.status === "accept" ? "Accepts" : "Declines"}</td>
                                <td>{r.status === "accept" ? r.guestCount : "—"}</td>
                                <td>
                                  {r.status === "accept" ? (
                                    <input
                                      type="text"
                                      className="st-input"
                                      style={{ width: "96px", padding: "4px 7px", fontSize: "0.74rem" }}
                                      placeholder="Table 1"
                                      maxLength={40}
                                      value={tableDrafts[r.id] ?? r.tableLabel ?? ""}
                                      onChange={(e) =>
                                        setTableDrafts((prev) => ({ ...prev, [r.id]: e.target.value }))
                                      }
                                      onBlur={() => {
                                        const val = (tableDrafts[r.id] ?? "").trim();
                                        if (val !== (r.tableLabel || "")) {
                                          void handlePatchRsvp(r.id, { tableLabel: val });
                                        }
                                      }}
                                    />
                                  ) : (
                                    "—"
                                  )}
                                </td>
                                <td>
                                  {r.status === "accept" ? (
                                    <button
                                      type="button"
                                      className="st-small-btn"
                                      style={
                                        r.checkedIn
                                          ? { background: "#ecfdf5", borderColor: "#10b981", color: "#047857" }
                                          : undefined
                                      }
                                      onClick={() => void handlePatchRsvp(r.id, { checkedIn: !r.checkedIn })}
                                    >
                                      <CheckCircle2 size={12} />
                                      {r.checkedIn ? "Checked In" : "Check In"}
                                    </button>
                                  ) : (
                                    "—"
                                  )}
                                </td>
                                <td>{[r.dietary, r.allergies].filter(Boolean).join(" · ") || "—"}</td>
                                <td>{r.note || "—"}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </>
                ) : hostDashTab === "blessings" ? (
                  hostBlessings.length === 0 ? (
                    <p style={{ fontSize: "0.82rem", color: "var(--nl-muted)" }}>
                      No guestbook blessings yet. Guests can leave wishes directly below the RSVP card.
                    </p>
                  ) : (
                    <div style={{ display: "flex", flexDirection: "column", gap: "8px", maxHeight: "360px", overflowY: "auto" }}>
                      {hostBlessings.map((b) => (
                        <div key={b.id} className="st-item-card" style={{ opacity: b.status === "hidden" ? 0.6 : 1 }}>
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "10px" }}>
                            <div>
                              <strong style={{ fontSize: "0.82rem" }}>{b.authorName}</strong>{" "}
                              <span className="st-pin-badge">{b.status}</span>
                              <p style={{ margin: "4px 0 0", fontSize: "0.82rem", color: "var(--nl-ink)" }}>
                                “{b.message}”
                              </p>
                            </div>
                            <div style={{ display: "flex", gap: "6px", flexShrink: 0 }}>
                              <button
                                type="button"
                                className="st-small-btn"
                                onClick={() =>
                                  void handleModerateBlessing(
                                    b.id,
                                    b.status === "hidden" ? "show" : "hide"
                                  )
                                }
                              >
                                {b.status === "hidden" ? <Eye size={12} /> : <EyeOff size={12} />}
                                {b.status === "hidden" ? "Show" : "Hide"}
                              </button>
                              <button
                                type="button"
                                className="st-small-btn"
                                onClick={() => void handleModerateBlessing(b.id, "delete")}
                              >
                                <Trash2 size={12} />
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )
                ) : hostPhotos.length === 0 ? (
                  <p style={{ fontSize: "0.82rem", color: "var(--nl-muted)" }}>
                    No guest photos uploaded yet. Enable <strong>Guest Photo Drop</strong> on Page 6 so guests can share EXIF-stripped WebP memories for your approval.
                  </p>
                ) : (
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(210px, 1fr))", gap: "10px", maxHeight: "390px", overflowY: "auto" }}>
                    {hostPhotos.map((p) => (
                      <div key={p.id} className="st-item-card" style={{ padding: "8px", opacity: p.status === "hidden" ? 0.6 : 1 }}>
                        <img
                          src={p.mediaUrl}
                          alt={p.caption || `Photo by ${p.authorName}`}
                          style={{ width: "100%", aspectRatio: "4/3", objectFit: "cover", borderRadius: "10px", display: "block", marginBottom: "6px" }}
                        />
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "6px" }}>
                          <strong style={{ fontSize: "0.78rem" }}>{p.authorName}</strong>
                          <span className="st-pin-badge">{p.status}</span>
                        </div>
                        {p.caption && (
                          <p style={{ margin: "4px 0 6px", fontSize: "0.74rem", color: "var(--nl-muted)" }}>
                            {p.caption}
                          </p>
                        )}
                        <div style={{ display: "flex", gap: "6px", marginTop: "6px", flexWrap: "wrap" }}>
                          {p.status !== "visible" && (
                            <button
                              type="button"
                              className="st-small-btn"
                              style={{ background: "#ecfdf5", borderColor: "#10b981", color: "#047857" }}
                              onClick={() => void handleModeratePhoto(p.id, "visible")}
                            >
                              <Check size={12} /> Approve
                            </button>
                          )}
                          {p.status === "visible" && (
                            <button
                              type="button"
                              className="st-small-btn"
                              onClick={() => void handleModeratePhoto(p.id, "hidden")}
                            >
                              <EyeOff size={12} /> Hide
                            </button>
                          )}
                          <button
                            type="button"
                            className="st-small-btn"
                            onClick={() => void handleModeratePhoto(p.id, "delete")}
                          >
                            <Trash2 size={12} /> Delete
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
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
