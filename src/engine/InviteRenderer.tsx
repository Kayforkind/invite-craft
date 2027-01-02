import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  BellRing,
  CalendarPlus,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Edit3,
  ExternalLink,
  Flag,
  Globe,
  Heart,
  KeyRound,
  Lock,
  MapPin,
  QrCode,
  ShieldCheck,
  Unlock,
  Upload,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  ABUSE_REASONS,
  DIETARY_OPTIONS,
  GUEST_LOCALES,
  type AbuseReason,
  type AbuseReportInput,
  type BlessingRecord,
  type BlessingSubmission,
  type EventItem,
  type GuestLocale,
  type GuestPhotoRecord,
  type InviteConfig,
  type LockedInviteSummary,
  type RsvpRecord,
  type RsvpSubmission,
} from "../../shared/schema";
import { inferTemplateForConfig } from "../../shared/agentCatalog";
import { resolveShowcaseUrl } from "../../shared/assetUrls";
import { findBilingualPreset } from "../../shared/bilingualPresets";
import { parseGuestPersonalization } from "../../shared/guestLink";
import {
  GUEST_UI_STRINGS,
  getGuestStrings,
  inferDefaultLocaleFromBilingual,
} from "../../shared/i18n";
import { normalizePin, verifyPinOffline } from "../../shared/pinCrypto";
import { resolveMusicTrack } from "../../shared/musicCatalog";
import { THEMES } from "../../shared/themes";
import { InvitePinGate } from "../components/InvitePinGate";
import {
  buildAppleMapsUrl,
  buildEventMapsUrl,
  buildGoogleCalendarUrl,
  buildGoogleMapsEmbedUrl,
  buildIcsContent,
  buildMapsDirectionsUrl,
  buildOutlookCalendarUrl,
  formatReadableDateParts,
  parseLocalIsoDate,
} from "../../shared/calendar";
import { AmbientChimePlayer } from "./audioEngine";
import { CoverTransitions } from "./CoverTransitions";
import { CulturalRitualStage } from "./CulturalRitualStage";
import {
  DefaultStoryBackdrop,
  EventIconGlyph,
  RouteMapIllustration,
} from "./InviteArt";
import { MotionCanvas } from "./MotionCanvas";
import { generateGuestCheckInPassBlob } from "./qrCheckInPassExporter";
import { processImageToWebp } from "./webpProcessor";
import { trackNlEvent } from "../lib/nlTelemetry";
import "../styles/invite.css";

export type InviteSectionId = "cover" | "hero" | "date" | "events" | "story" | "venue" | "rsvp";

export interface InviteRendererProps {
  config: InviteConfig;
  slug?: string;
  embedded?: boolean;
  forcedLayout?: "mobile" | "desktop";
  shareUrl?: string;
  coverResetKey?: number;
  activeSection?: InviteSectionId;
  previewPinLock?: boolean;
  onExitPinPreview?: () => void;
  onUnlockEvent?: (
    eventId: string,
    pin: string
  ) => Promise<{ ok: boolean; event?: EventItem; error?: string }>;
  onOpenForgotPin?: () => void;
  onSubmitRsvp?: (
    payload: RsvpSubmission
  ) => Promise<{ ok: boolean; message: string; rsvpEditToken?: string; checkInCode?: string }>;
  onLookupRsvp?: (
    editToken: string
  ) => Promise<{ ok: boolean; rsvp?: RsvpRecord; checkInCode?: string }>;
  onReportAbuse?: (payload: AbuseReportInput) => Promise<{ ok: boolean; message: string }>;
  blessings?: BlessingRecord[];
  onSubmitBlessing?: (
    payload: BlessingSubmission
  ) => Promise<{ ok: boolean; blessing?: BlessingRecord; error?: string }>;
  guestPhotos?: GuestPhotoRecord[];
  onSubmitGuestPhoto?: (payload: {
    blob: Blob;
    authorName: string;
    caption: string;
  }) => Promise<{ ok: boolean; photo?: GuestPhotoRecord; message?: string; error?: string }>;
}

const ABUSE_LABELS: Record<AbuseReason, string> = {
  phishing: "Phishing / Fake login or financial scam",
  impersonation: "Brand or identity impersonation",
  malicious_link: "Suspicious or deceptive link",
  spam: "Unsolicited mass spam",
  inappropriate: "Abusive or inappropriate content",
};

export const InviteRenderer: React.FC<InviteRendererProps> = ({
  config,
  slug,
  embedded = false,
  forcedLayout,
  shareUrl,
  coverResetKey = 0,
  activeSection,
  previewPinLock = false,
  onExitPinPreview,
  onUnlockEvent,
  onOpenForgotPin,
  onSubmitRsvp,
  onLookupRsvp,
  onReportAbuse,
  blessings = [],
  onSubmitBlessing,
  guestPhotos = [],
  onSubmitGuestPhoto,
}) => {
  const theme = THEMES[config.themeId];
  const [viewportWidth, setViewportWidth] = useState<number>(() =>
    typeof window !== "undefined" ? window.innerWidth : 1024
  );

  // 10-Language Guest UI Localization (URL ?lang= -> config.guestLocale -> bilingual preset -> en)
  const [activeLocale, setActiveLocale] = useState<GuestLocale>(() => {
    if (!embedded && typeof window !== "undefined") {
      const qLang = (new URLSearchParams(window.location.search).get("lang") || "").trim().toLowerCase();
      if ((GUEST_LOCALES as readonly string[]).includes(qLang)) {
        return qLang as GuestLocale;
      }
    }
    if (config.guestLocale && config.guestLocale !== "en") {
      return config.guestLocale;
    }
    if (config.bilingual?.enabled) {
      return inferDefaultLocaleFromBilingual(config.bilingual.presetId);
    }
    return "en";
  });

  useEffect(() => {
    if (config.guestLocale && config.guestLocale !== "en") {
      setActiveLocale(config.guestLocale);
    } else if (embedded) {
      setActiveLocale(
        config.bilingual?.enabled
          ? inferDefaultLocaleFromBilingual(config.bilingual.presetId)
          : "en"
      );
    }
  }, [config.guestLocale, config.bilingual?.enabled, config.bilingual?.presetId, embedded]);

  const ui = useMemo(() => getGuestStrings(activeLocale), [activeLocale]);
  const matchedTemplate = useMemo(() => inferTemplateForConfig(config), [config]);
  const matchedTemplateUrl = `https://navigatorslab.com/invite/?template=${encodeURIComponent(matchedTemplate.id)}`;

  // Personalized Guest Magic Link (?to=Dr.+%26+Mrs.+Khan&seats=4)
  const guestPersonalization = useMemo(
    () =>
      !embedded && typeof window !== "undefined"
        ? parseGuestPersonalization(window.location.search)
        : { guestLabel: "", maxSeats: null },
    [embedded]
  );

  const bilingualPreset = useMemo(
    () => findBilingualPreset(config.bilingual?.presetId ?? "none"),
    [config.bilingual?.presetId]
  );
  const bilingualFont = bilingualPreset?.fontFamily ?? "var(--ic-font-display)";

  // Section refs for smooth multi-page preview syncing inside the Studio
  const sectionRefs = useRef<Partial<Record<InviteSectionId, HTMLElement | null>>>({});

  // Cover reveal & interactive cultural ritual state
  const [coverState, setCoverState] = useState<"closed" | "opening" | "open">(() =>
    config.features.coverReveal ? "closed" : "open"
  );
  const [tasselRevealed, setTasselRevealed] = useState(() => !config.features.tasselPull);

  // Festivities 3D deck & Per-Event PIN lock states
  const [activeEventIdx, setActiveEventIdx] = useState(0);
  const deckDragStartX = useRef<number | null>(null);
  const [studioInviteUnlocked, setStudioInviteUnlocked] = useState(false);
  const [localUnlockedEventIds, setLocalUnlockedEventIds] = useState<Record<string, boolean>>({});
  const [eventPinInputs, setEventPinInputs] = useState<Record<string, string>>({});
  const [eventPinErrors, setEventPinErrors] = useState<Record<string, string>>({});
  const [eventUnlockBusy, setEventUnlockBusy] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setStudioInviteUnlocked(false);
    setLocalUnlockedEventIds({});
    setEventPinInputs({});
    setEventPinErrors({});
  }, [previewPinLock, coverResetKey]);

  // Countdown tick
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Address copy & calendar toast
  const [copiedAddr, setCopiedAddr] = useState(false);
  const [calSaved, setCalSaved] = useState(false);

  // Audio player (Google Lyria 4 + optional custom host track)
  const audioRef = useRef<AmbientChimePlayer | null>(null);
  const [audioPlaying, setAudioPlaying] = useState(false);
  const activeLyriaTrack = useMemo(
    () => resolveMusicTrack(config.musicPreset),
    [config.musicPreset]
  );
  const hasAnyMusic = Boolean(config.customMusicUrl?.trim() || activeLyriaTrack);
  const activeTrackTitle = config.customMusicUrl?.trim()
    ? "Custom Soundtrack"
    : activeLyriaTrack?.title ?? "";

  // Desktop companion QR SVG (lazy loaded only on desktop non-embedded)
  const [qrSvg, setQrSvg] = useState("");

  // RSVP form state (respects ?to= and ?seats= personalization)
  const [rsvpStatus, setRsvpStatus] = useState<"accept" | "decline">("accept");
  const [guestName, setGuestName] = useState(() => guestPersonalization.guestLabel);
  const [guestCount, setGuestCount] = useState(() =>
    guestPersonalization.maxSeats ? Math.min(2, guestPersonalization.maxSeats) : 2
  );
  const [selectedEvents, setSelectedEvents] = useState<string[]>(() =>
    config.events.map((e) => e.title)
  );
  const [rsvpDietary, setRsvpDietary] = useState("Standard");
  const [rsvpAllergies, setRsvpAllergies] = useState("");
  const [rsvpShuttle, setRsvpShuttle] = useState(false);
  const [rsvpNote, setRsvpNote] = useState("");
  const [honeypot, setHoneypot] = useState("");
  const [rsvpBusy, setRsvpBusy] = useState(false);
  const [rsvpResult, setRsvpResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [rsvpEditToken, setRsvpEditToken] = useState<string>(() => {
    if (embedded || typeof window === "undefined") return "";
    const qTok = (new URLSearchParams(window.location.search).get("rsvp") || "").trim();
    if (qTok) return qTok;
    if (slug) {
      try {
        return localStorage.getItem(`ic_rsvp_tok_${slug}`) || "";
      } catch {
        return "";
      }
    }
    return "";
  });
  const [rsvpCheckInCode, setRsvpCheckInCode] = useState<string>("");
  const [assignedTableLabel, setAssignedTableLabel] = useState<string>("");
  const [isEditingExistingRsvp, setIsEditingExistingRsvp] = useState<boolean>(false);
  const [passBusy, setPassBusy] = useState<boolean>(false);

  // Reload guest's existing RSVP automatically if they returned with a saved edit token (?rsvp= or localStorage)
  useEffect(() => {
    if (embedded || !onLookupRsvp || !rsvpEditToken) return;
    let cancelled = false;
    void onLookupRsvp(rsvpEditToken)
      .then((res) => {
        if (cancelled || !res.ok || !res.rsvp) return;
        const r = res.rsvp;
        setGuestName(r.guestName);
        setRsvpStatus(r.status);
        setGuestCount(r.guestCount);
        setSelectedEvents(r.attendingEvents);
        setRsvpDietary(r.dietary || "Standard");
        setRsvpAllergies(r.allergies || "");
        setRsvpShuttle(r.shuttleNeeded);
        setRsvpNote(r.note || "");
        setAssignedTableLabel(r.tableLabel || "");
        if (res.checkInCode) setRsvpCheckInCode(res.checkInCode);
        setIsEditingExistingRsvp(true);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [embedded, onLookupRsvp, rsvpEditToken]);

  // Moderated Guestbook / Blessings Wall state
  const [localBlessings, setLocalBlessings] = useState<BlessingRecord[]>(blessings);
  const [blessingAuthor, setBlessingAuthor] = useState(() => guestPersonalization.guestLabel);
  const [blessingMsg, setBlessingMsg] = useState("");
  const [blessingBusy, setBlessingBusy] = useState(false);
  const [blessingStatus, setBlessingStatus] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    setLocalBlessings(blessings);
  }, [blessings]);

  // Moderated Guest Photo Keepsake Drop state
  const [localPhotos, setLocalPhotos] = useState<GuestPhotoRecord[]>(guestPhotos);
  const [photoAuthor, setPhotoAuthor] = useState(() => guestPersonalization.guestLabel);
  const [photoCaption, setPhotoCaption] = useState("");
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoStatus, setPhotoStatus] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    setLocalPhotos(guestPhotos);
  }, [guestPhotos]);

  // Abuse report modal state
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState<AbuseReason>("phishing");
  const [reportDetails, setReportDetails] = useState("");
  const [reportBusy, setReportBusy] = useState(false);
  const [reportStatusMsg, setReportStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    const onResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  // Reset cover when toggled or replayed
  useEffect(() => {
    setCoverState(config.features.coverReveal ? "closed" : "open");
  }, [config.features.coverReveal, config.coverStyle, coverResetKey]);

  // Multi-page studio navigation sync: automatically open cover and scroll preview to the page being edited
  useEffect(() => {
    if (!embedded || !activeSection) return;
    if (activeSection === "cover") {
      if (config.features.coverReveal) {
        setCoverState("closed");
      }
      return;
    }
    setCoverState("open");
    if (activeSection === "date") {
      setTasselRevealed(true);
    }
    window.setTimeout(() => {
      const target = sectionRefs.current[activeSection];
      if (target) {
        target.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }, 60);
  }, [embedded, activeSection, config.features.coverReveal]);

  // Reset cultural ritual if toggled or replayed
  useEffect(() => {
    if (!config.features.tasselPull) {
      setTasselRevealed(true);
    } else if (coverResetKey > 0) {
      setTasselRevealed(false);
    }
  }, [config.features.tasselPull, config.ritualType, coverResetKey]);

  // Keep event deck index valid when events change
  useEffect(() => {
    if (activeEventIdx >= config.events.length) {
      setActiveEventIdx(0);
    }
    setSelectedEvents(config.events.map((e) => e.title));
  }, [config.events, activeEventIdx]);

  // Countdown timer
  useEffect(() => {
    if (!config.features.countdown) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [config.features.countdown]);

  // Audio player lifecycle
  useEffect(() => {
    const player = new AmbientChimePlayer();
    audioRef.current = player;
    return () => {
      player.dispose();
      audioRef.current = null;
    };
  }, []);

  useEffect(() => {
    audioRef.current?.setVolume(config.musicVolume ?? 0.68);
  }, [config.musicVolume]);

  useEffect(() => {
    audioRef.current?.setPreset(config.musicPreset, config.customMusicUrl ?? "");
    if (!config.features.ambientMusic || (!config.customMusicUrl?.trim() && config.musicPreset === "none")) {
      audioRef.current?.stop();
      setAudioPlaying(false);
    }
  }, [config.musicPreset, config.customMusicUrl, config.features.ambientMusic]);

  const isDesktopWide = useMemo(() => {
    if (forcedLayout === "mobile") return false;
    if (forcedLayout === "desktop") return true;
    if (config.layoutTarget === "mobile") return false;
    if (config.layoutTarget === "desktop") return viewportWidth >= 780;
    return viewportWidth >= 900;
  }, [forcedLayout, config.layoutTarget, viewportWidth]);

  // Desktop companion QR code (dynamically imported so mobile guests never download QR bundle!)
  useEffect(() => {
    if (!isDesktopWide || embedded) return;
    const targetUrl =
      shareUrl || (typeof window !== "undefined" ? window.location.href : "https://navigatorslab.com/invite/");
    let cancelled = false;
    void import("qrcode")
      .then((mod) =>
        mod.default.toString(targetUrl, {
          type: "svg",
          margin: 1,
          width: 96,
          color: { dark: "#111827", light: "#FFFFFF" },
        })
      )
      .then((svg) => {
        if (!cancelled) setQrSvg(svg);
      })
      .catch(() => {
        if (!cancelled) setQrSvg("");
      });
    return () => {
      cancelled = true;
    };
  }, [shareUrl, isDesktopWide, embedded]);

  const dateParts = useMemo(
    () => formatReadableDateParts(config.eventDateIso),
    [config.eventDateIso]
  );

  const countdown = useMemo(() => {
    const target = parseLocalIsoDate(config.eventDateIso).getTime();
    const rawDiff = target - nowMs;
    const isPast = rawDiff <= 0;
    const diff = Math.max(0, rawDiff);
    const days = Math.floor(diff / 86_400_000);
    const hours = Math.floor((diff % 86_400_000) / 3_600_000);
    const mins = Math.floor((diff % 3_600_000) / 60_000);
    const secs = Math.floor((diff % 60_000) / 1000);
    return { days, hours, mins, secs, isPast };
  }, [config.eventDateIso, nowMs]);

  const cssVars = useMemo(() => {
    const p = theme.palette;
    const custom = config.customPalette;
    return {
      "--ic-cover-bg": custom.primary ?? p.coverBg,
      "--ic-cover-bg-alt": p.coverBgAlt,
      "--ic-cover-ink": p.coverInk,
      "--ic-primary": custom.primary ?? p.primary,
      "--ic-accent": custom.accent ?? p.accent,
      "--ic-accent-soft": p.accentSoft,
      "--ic-surface": custom.surface ?? p.surface,
      "--ic-card": p.surfaceCard,
      "--ic-ink": custom.ink ?? p.ink,
      "--ic-ink-muted": p.inkMuted,
      "--ic-border": p.border,
      "--ic-font-display": theme.fontDisplay,
      "--ic-font-body": theme.fontBody,
    } as React.CSSProperties;
  }, [theme, config.customPalette]);

  const handleOpenCover = () => {
    if (coverState !== "closed") return;
    setCoverState("opening");
    if (!embedded) {
      trackNlEvent("click", { section: "invite-cover", target: `open:${config.coverStyle}` });
    }
    if (
      config.features.ambientMusic &&
      hasAnyMusic &&
      !config.musicStartMuted &&
      !embedded
    ) {
      const started =
        audioRef.current?.start(
          config.musicPreset,
          config.customMusicUrl ?? "",
          config.musicVolume ?? 0.68
        ) ?? false;
      setAudioPlaying(started);
      if (started) {
        trackNlEvent("audio", { section: "invite-music", target: activeTrackTitle });
      }
    }
    window.setTimeout(() => {
      setCoverState("open");
    }, 760);
  };

  const handleRitualComplete = () => {
    setTasselRevealed(true);
    if (!embedded) {
      trackNlEvent("reaction", {
        section: "invite-ritual",
        target: `ritual_complete:${config.ritualType}`,
      });
    }
  };

  const handleDownloadIcs = () => {
    const ics = buildIcsContent(config);
    const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${config.headline.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "invitation"}.ics`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setCalSaved(true);
    window.setTimeout(() => setCalSaved(false), 2600);
  };

  const handleCopyAddress = async () => {
    const text = [config.venueName, config.venueAddress].filter(Boolean).join(", ");
    try {
      await navigator.clipboard.writeText(text);
      setCopiedAddr(true);
      window.setTimeout(() => setCopiedAddr(false), 2200);
    } catch {
      setCopiedAddr(false);
    }
  };

  const handleDeckPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    deckDragStartX.current = e.clientX;
  };

  const handleDeckPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (deckDragStartX.current === null || config.events.length <= 1) return;
    const dx = e.clientX - deckDragStartX.current;
    deckDragStartX.current = null;
    if (Math.abs(dx) > 36) {
      setActiveEventIdx((prev) =>
        dx < 0
          ? (prev + 1) % config.events.length
          : (prev - 1 + config.events.length) % config.events.length
      );
    }
  };

  const handleToggleAudio = () => {
    if (!audioRef.current || !hasAnyMusic) return;
    const nowPlaying = audioRef.current.toggle(
      config.musicPreset,
      config.customMusicUrl ?? "",
      config.musicVolume ?? 0.68
    );
    setAudioPlaying(nowPlaying);
  };

  const handleToggleEventChoice = (title: string) => {
    setSelectedEvents((prev) =>
      prev.includes(title) ? prev.filter((item) => item !== title) : [...prev, title]
    );
  };

  const handleRsvpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!guestName.trim()) {
      setRsvpResult({ ok: false, message: "Please enter your name before responding." });
      return;
    }
    setRsvpBusy(true);
    setRsvpResult(null);
    const cappedCount = guestPersonalization.maxSeats
      ? Math.min(guestCount, guestPersonalization.maxSeats)
      : guestCount;
    const payload: RsvpSubmission = {
      guestName: guestName.trim(),
      status: rsvpStatus,
      guestCount: rsvpStatus === "accept" ? cappedCount : 1,
      attendingEvents: rsvpStatus === "accept" ? selectedEvents : [],
      dietary: rsvpStatus === "accept" && config.rsvpCollectDietary ? rsvpDietary : "",
      allergies: rsvpStatus === "accept" && config.rsvpCollectDietary ? rsvpAllergies.trim() : "",
      shuttleNeeded: rsvpStatus === "accept" && config.rsvpCollectShuttle ? rsvpShuttle : false,
      note: rsvpNote.trim(),
      rsvpEditToken: rsvpEditToken || undefined,
      website: honeypot,
    };

    try {
      if (onSubmitRsvp) {
        const res = await onSubmitRsvp(payload);
        setRsvpResult({ ok: res.ok, message: res.message });
        if (res.ok) {
          if (res.rsvpEditToken) {
            setRsvpEditToken(res.rsvpEditToken);
            if (slug && typeof window !== "undefined") {
              try {
                localStorage.setItem(`ic_rsvp_tok_${slug}`, res.rsvpEditToken);
              } catch {
                // ignore storage quota errors
              }
            }
          }
          if (res.checkInCode) {
            setRsvpCheckInCode(res.checkInCode);
          }
          setIsEditingExistingRsvp(true);
        }
      } else {
        setRsvpCheckInCode("PREVIEW-DOOR-PASS");
        setRsvpResult({
          ok: true,
          message:
            rsvpStatus === "accept"
              ? `Thank you, ${payload.guestName}! Your RSVP for ${payload.guestCount} guest(s) is previewed cleanly.`
              : `Thank you for letting us know, ${payload.guestName}. You'll be missed!`,
        });
      }
    } catch {
      setRsvpResult({ ok: false, message: "Could not send RSVP right now. Please try again." });
    } finally {
      setRsvpBusy(false);
    }
  };

  const handleDownloadEntryPass = async () => {
    setPassBusy(true);
    try {
      const code = rsvpCheckInCode || "INVITECRAFT-PASS";
      const base = shareUrl || (typeof window !== "undefined" ? window.location.href : "https://navigatorslab.com/invite/");
      let checkInUrl = code;
      try {
        const u = new URL(base);
        u.searchParams.set("checkin", code);
        checkInUrl = u.toString();
      } catch {
        checkInUrl = code;
      }
      const blob = await generateGuestCheckInPassBlob(config, {
        guestName: guestName.trim() || "Honored Guest",
        guestCount,
        dietary: config.rsvpCollectDietary ? rsvpDietary : undefined,
        tableLabel: assignedTableLabel || undefined,
        checkInUrl,
        checkInCode: code,
      });
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = objUrl;
      const safeName = (guestName.trim() || "guest").toLowerCase().replace(/[^a-z0-9]+/g, "-");
      a.download = `${safeName}-entry-pass.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(objUrl);
    } finally {
      setPassBusy(false);
    }
  };

  const handleGuestPhotoFile = async (file: File | undefined) => {
    if (!file) return;
    setPhotoBusy(true);
    setPhotoStatus(null);
    try {
      const processed = await processImageToWebp(file);
      const author = photoAuthor.trim() || guestName.trim() || "Celebration Guest";
      const cap = photoCaption.trim();
      if (onSubmitGuestPhoto) {
        const res = await onSubmitGuestPhoto({
          blob: processed.blob,
          authorName: author,
          caption: cap,
        });
        if (res.ok) {
          setPhotoCaption("");
          setPhotoStatus({ ok: true, text: res.message || ui.photoPendingMsg });
        } else {
          setPhotoStatus({ ok: false, text: res.error || "Could not upload photo right now." });
        }
      } else {
        const previewRec: GuestPhotoRecord = {
          id: `preview-photo-${Date.now()}`,
          slug: slug || "preview",
          authorName: author,
          caption: cap,
          mediaUrl: processed.dataUrl,
          status: "visible",
          createdAt: new Date().toISOString(),
        };
        setLocalPhotos((prev) => [previewRec, ...prev]);
        setPhotoCaption("");
        setPhotoStatus({ ok: true, text: ui.photoPendingMsg });
      }
    } catch (err: unknown) {
      setPhotoStatus({
        ok: false,
        text: err instanceof Error ? err.message : "Could not process photo.",
      });
    } finally {
      setPhotoBusy(false);
    }
  };

  const handleBlessingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!blessingAuthor.trim() || !blessingMsg.trim()) return;
    setBlessingBusy(true);
    setBlessingStatus(null);
    const payload: BlessingSubmission = {
      authorName: blessingAuthor.trim(),
      message: blessingMsg.trim(),
      website: honeypot,
    };
    try {
      if (onSubmitBlessing) {
        const res = await onSubmitBlessing(payload);
        if (res.ok && res.blessing) {
          setLocalBlessings((prev) => [res.blessing!, ...prev]);
          setBlessingMsg("");
          setBlessingStatus({ ok: true, text: "Your blessing has been added to the wall!" });
        } else {
          setBlessingStatus({ ok: false, text: res.error || "Could not post blessing." });
        }
      } else {
        const localRec: BlessingRecord = {
          id: `preview-${Date.now()}`,
          slug: "preview",
          authorName: payload.authorName,
          message: payload.message,
          status: "visible",
          createdAt: new Date().toISOString(),
        };
        setLocalBlessings((prev) => [localRec, ...prev]);
        setBlessingMsg("");
        setBlessingStatus({ ok: true, text: "Previewed your blessing on the wall!" });
      }
    } catch {
      setBlessingStatus({ ok: false, text: "Unable to post right now." });
    } finally {
      setBlessingBusy(false);
    }
  };

  const handleAbuseReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onReportAbuse) return;
    setReportBusy(true);
    setReportStatusMsg(null);
    try {
      const res = await onReportAbuse({ reason: reportReason, details: reportDetails.trim() });
      setReportStatusMsg(res.message);
    } catch {
      setReportStatusMsg("Unable to submit report right now.");
    } finally {
      setReportBusy(false);
    }
  };

  const mapsUrl = buildMapsDirectionsUrl(config);
  const appleMapsUrl = buildAppleMapsUrl(config.venueName, config.venueAddress);
  const mapsEmbedUrl = buildGoogleMapsEmbedUrl(config.venueName, config.venueAddress);
  const googleCalUrl = buildGoogleCalendarUrl(config);
  const outlookCalUrl = buildOutlookCalendarUrl(config);
  const activeAccent = config.customPalette.accent ?? theme.palette.accent;
  const heroBgResolved = resolveShowcaseUrl(config.heroPhotoUrl);
  const highlightBgResolved = resolveShowcaseUrl(config.highlightImageUrl);

  const showStudioPinGate =
    embedded &&
    previewPinLock &&
    config.accessControl.invitePinEnabled &&
    !studioInviteUnlocked;

  const studioLockedSummary: LockedInviteSummary = {
    locked: true,
    slug: "studio-preview",
    themeId: config.themeId,
    coverStyle: config.coverStyle,
    layoutTarget: config.layoutTarget,
    monogram: config.monogram || "✦",
    occasion: config.occasion,
    headline: config.headline,
    coverSubtitle: config.coverSubtitle,
    pinHint: config.accessControl.invitePinHint || "",
    hasRecoveryPassphrase: Boolean(config.accessControl.recoveryPassphrase),
    recoveryHint: config.accessControl.recoveryHint || "",
    eventPinCount: config.events.filter((e) => e.pinEnabled).length,
  };

  const handleEventUnlockAttempt = async (ev: EventItem, e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const entered = (eventPinInputs[ev.id] || "").trim();
    if (entered.length < 4) {
      setEventPinErrors((prev) => ({ ...prev, [ev.id]: "Enter 4–12 char PIN" }));
      return;
    }

    // 1. Hosted server-side per-event PIN verification
    if (onUnlockEvent && ev.isLocked) {
      setEventUnlockBusy((prev) => ({ ...prev, [ev.id]: true }));
      setEventPinErrors((prev) => ({ ...prev, [ev.id]: "" }));
      try {
        const res = await onUnlockEvent(ev.id, entered);
        if (!res.ok) {
          setEventPinErrors((prev) => ({
            ...prev,
            [ev.id]: res.error || "Incorrect event PIN",
          }));
        } else {
          setLocalUnlockedEventIds((prev) => ({ ...prev, [ev.id]: true }));
        }
      } catch {
        setEventPinErrors((prev) => ({ ...prev, [ev.id]: "Verification failed" }));
      } finally {
        setEventUnlockBusy((prev) => ({ ...prev, [ev.id]: false }));
      }
      return;
    }

    // 2. Offline #d= hash or Studio preview PIN verification
    const matched = ev.pinHash
      ? verifyPinOffline(entered, ev.pinHash)
      : normalizePin(entered) === normalizePin(ev.pin);

    if (!matched) {
      setEventPinErrors((prev) => ({ ...prev, [ev.id]: "Incorrect event PIN" }));
      return;
    }
    setEventPinErrors((prev) => ({ ...prev, [ev.id]: "" }));
    setLocalUnlockedEventIds((prev) => ({ ...prev, [ev.id]: true }));
  };

  return (
    <div
      className={[
        "ic-stage",
        embedded ? "is-embedded" : "",
        embedded &&
        (showStudioPinGate || (config.features.coverReveal && coverState !== "open"))
          ? "is-cover-locked"
          : "",
        isDesktopWide ? "is-desktop-wide" : "",
        theme.isDarkBody ? "is-dark-body" : "",
      ]
        .filter(Boolean)
        .join(" ")}
      style={cssVars}
      dir={ui.dir}
      lang={ui.code}
      data-theme={config.themeId}
      data-format={config.cardFormat ?? "royal-parchment"}
    >
      {/* 10-Language Guest Switcher Pill */}
      {config.showLocaleSwitcher && (
        <div className="ic-lang-switcher">
          <Globe size={13} aria-hidden="true" />
          <select
            aria-label="Choose invitation language"
            value={activeLocale}
            onChange={(e) => setActiveLocale(e.target.value as GuestLocale)}
          >
            {GUEST_LOCALES.map((code) => (
              <option key={code} value={code}>
                {GUEST_UI_STRINGS[code].nativeLabel}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Studio Interactive PIN Gate Preview */}
      {showStudioPinGate && (
        <InvitePinGate
          summary={studioLockedSummary}
          embedded
          studioDemoPin={config.accessControl.invitePin || "4829"}
          onExitStudioPreview={onExitPinPreview}
          onUnlock={async (entered) => {
            const expected = normalizePin(config.accessControl.invitePin || "");
            if (expected && normalizePin(entered) !== expected) {
              return { ok: false, error: "Incorrect PIN — check the Studio Preview PIN above." };
            }
            setStudioInviteUnlocked(true);
            return { ok: true };
          }}
        />
      )}

      {/* 60fps Cultural Motion-Graphics Canvas Layer */}
      {config.features.particles && (config.motionStyle ?? "gold-dust") !== "none" && (
        <MotionCanvas
          styleId={config.motionStyle ?? "gold-dust"}
          accentColor={activeAccent}
          primaryColor={config.customPalette.primary ?? theme.palette.primary}
          isDark={theme.isDarkBody}
        />
      )}

      {/* 12 Tactile Cultural & Futuristic Cover Transitions */}
      <CoverTransitions
        config={config}
        coverState={coverState}
        embedded={embedded}
        guestLabel={guestPersonalization.guestLabel}
        bilingualFont={bilingualFont}
        ctaLabel={ui.code !== "en" ? ui.tapToOpen : undefined}
        onOpen={handleOpenCover}
      />

      {/* Main Content Shell */}
      <main className="ic-content-shell">
        {/* LEFT COLUMN (Sticky on Desktop) — Arched Hero & Companion Phone QR */}
        <div className="ic-hero-col">
          <section
            ref={(el) => {
              sectionRefs.current.hero = el;
            }}
            className="ic-arch-hero"
            aria-label="Invitation Header"
          >
            {heroBgResolved && (
              <div
                className="ic-arch-photo-bg"
                style={{ backgroundImage: `url("${heroBgResolved}")` }}
              />
            )}
            <div className="ic-arch-inner">
              <div className="ic-monogram-badge">{config.monogram || "✦"}</div>
              {config.greetingBadge && (
                <div className="ic-guest-pill" style={{ fontWeight: 700 }}>
                  {config.greetingBadge}
                </div>
              )}
              {guestPersonalization.guestLabel && (
                <div className="ic-guest-pill">
                  Warmly Prepared for <strong>{guestPersonalization.guestLabel}</strong>
                  {guestPersonalization.maxSeats
                    ? ` · ${guestPersonalization.maxSeats} ${guestPersonalization.maxSeats === 1 ? "Seat" : "Seats"} Reserved`
                    : ""}
                </div>
              )}
              {config.bilingual?.enabled && config.bilingual.secondaryHeader && (
                <div
                  className="ic-bilingual-block"
                  dir={config.bilingual.dir}
                  style={{ fontFamily: bilingualFont }}
                >
                  <div className="ic-bilingual-head">{config.bilingual.secondaryHeader}</div>
                  {config.bilingual.secondarySubtitle && (
                    <div className="ic-bilingual-sub">{config.bilingual.secondarySubtitle}</div>
                  )}
                </div>
              )}
              <div className="ic-eyebrow">{config.eyebrow}</div>
              {config.partnerOne && config.partnerTwo ? (
                <>
                  <h2 className="ic-hero-names">{config.partnerOne}</h2>
                  {config.partnerOneParents && (
                    <p className="ic-parent-line">{config.partnerOneParents}</p>
                  )}
                  <span className="ic-amp">&amp;</span>
                  <h2 className="ic-hero-names">{config.partnerTwo}</h2>
                  {config.partnerTwoParents && (
                    <p className="ic-parent-line">{config.partnerTwoParents}</p>
                  )}
                </>
              ) : (
                <>
                  <h2 className="ic-hero-names">{config.headline}</h2>
                  {config.partnerOne && <p className="ic-parent-line">{config.partnerOne}</p>}
                </>
              )}
              <p className="ic-invite-copy">{config.invitationLine}</p>
            </div>
            <div className="ic-eyebrow" style={{ marginTop: "18px", opacity: 0.72 }}>
              {dateParts.fullLine} · {config.venueName}
            </div>
          </section>

          {isDesktopWide && qrSvg && !embedded && (
            <aside className="ic-desktop-qr-card" aria-label="Open on phone QR code">
              <div dangerouslySetInnerHTML={{ __html: qrSvg }} />
              <div className="ic-desktop-qr-copy">
                <strong>Open on Cell Phone</strong>
                <span>Scan for the thumb-friendly mobile experience with 1-tap Maps &amp; Calendar.</span>
              </div>
            </aside>
          )}
        </div>

        {/* RIGHT COLUMN — Interactive Sections */}
        <div className="ic-sections-col">
          {/* 1. Pull-to-Reveal Date Scroll + Live Countdown + Calendar Reminders */}
          <section
            ref={(el) => {
              sectionRefs.current.date = el;
            }}
            className="ic-card"
            aria-label="Save the Date"
          >
            <div className="ic-section-kicker">INTERACTIVE CELEBRATION RITUAL</div>
            <h3 className="ic-section-title">{config.revealTitle || "Unveil the Date"}</h3>

            <CulturalRitualStage
              ritualType={config.ritualType ?? "mediterranean-ribbon"}
              ritualPrompt={config.ritualPrompt || config.revealSubtitle}
              revealed={tasselRevealed || !config.features.tasselPull}
              onComplete={handleRitualComplete}
              resetKey={coverResetKey}
              dateParts={dateParts}
              ceremonyNote={config.ceremonyNote}
              venueName={config.venueName}
            />

            {config.features.countdown &&
              (countdown.isPast ? (
                <div className="ic-keepsake-card" aria-label="Post-event keepsake">
                  <div className="ic-section-kicker">CELEBRATION MEMORIES</div>
                  <p style={{ margin: "4px 0 10px", fontSize: "0.86rem", color: "var(--ic-ink)" }}>
                    Thank you for celebrating with us! Revisit moments or share your favorite photos below.
                  </p>
                  {config.postEventAlbumUrl && (
                    <a
                      className="ic-btn-primary"
                      href={config.postEventAlbumUrl}
                      target="_blank"
                      rel="nofollow noopener noreferrer"
                    >
                      <Camera size={15} />
                      {config.postEventAlbumLabel || "Share & View Event Photos"}
                    </a>
                  )}
                </div>
              ) : (
                <div className="ic-countdown-row" aria-label="Countdown to event">
                  <div className="ic-cd-cell">
                    <div className="ic-cd-val">{countdown.days}</div>
                    <div className="ic-cd-lbl">{ui.days}</div>
                  </div>
                  <div className="ic-cd-cell">
                    <div className="ic-cd-val">{String(countdown.hours).padStart(2, "0")}</div>
                    <div className="ic-cd-lbl">{ui.hrs}</div>
                  </div>
                  <div className="ic-cd-cell">
                    <div className="ic-cd-val">{String(countdown.mins).padStart(2, "0")}</div>
                    <div className="ic-cd-lbl">{ui.min}</div>
                  </div>
                  <div className="ic-cd-cell">
                    <div className="ic-cd-val">{String(countdown.secs).padStart(2, "0")}</div>
                    <div className="ic-cd-lbl">{ui.sec}</div>
                  </div>
                </div>
              ))}
            {!countdown.isPast && config.postEventAlbumUrl && (
              <div style={{ marginTop: "8px" }}>
                <a
                  className="ic-btn-outline"
                  href={config.postEventAlbumUrl}
                  target="_blank"
                  rel="nofollow noopener noreferrer"
                >
                  <Camera size={14} />
                  {config.postEventAlbumLabel || "Shared Photo Album"}
                </a>
              </div>
            )}

            {config.features.addToCalendar && (
              <>
                <div className="ic-btn-row">
                  <a
                    className="ic-btn-primary"
                    href={googleCalUrl}
                    target="_blank"
                    rel="nofollow noopener noreferrer"
                  >
                    <CalendarPlus size={15} />
                    {ui.googleCalendar}
                  </a>
                  <button type="button" className="ic-btn-outline" onClick={handleDownloadIcs}>
                    {calSaved ? <Check size={15} /> : <BellRing size={14} />}
                    {calSaved ? "Saved with Reminders" : ui.addToCalendar}
                  </button>
                  <a
                    className="ic-btn-outline"
                    href={outlookCalUrl}
                    target="_blank"
                    rel="nofollow noopener noreferrer"
                  >
                    {ui.outlookCalendar}
                    <ExternalLink size={12} />
                  </a>
                </div>
                <div className="ic-reminder-note">
                  Calendar export includes built-in 24-hour &amp; 2-hour phone alerts.
                </div>
              </>
            )}
          </section>

          {/* 2. 3D Swipeable Festivities Deck with Per-Event Photos & Per-Event Google Maps */}
          {config.features.eventsDeck && config.events.length > 0 && (
            <section
              ref={(el) => {
                sectionRefs.current.events = el;
              }}
              className="ic-card"
              aria-label={config.eventsHeading}
            >
              <div className="ic-section-kicker">{ui.celebrationsKicker}</div>
              <h3 className="ic-section-title">{config.eventsHeading}</h3>

              <div
                className="ic-deck-wrap"
                onPointerDown={handleDeckPointerDown}
                onPointerUp={handleDeckPointerUp}
              >
                {config.events.map((ev, idx) => {
                  const total = config.events.length;
                  let offset = idx - activeEventIdx;
                  if (offset > total / 2) offset -= total;
                  if (offset < -total / 2) offset += total;
                  const visible = Math.abs(offset) <= 1;
                  const tx = offset * 124;
                  const rot = offset * 5.5;
                  const scale = offset === 0 ? 1 : 0.86;
                  const zIndex = offset === 0 ? 10 : 5;
                  const evImg = resolveShowcaseUrl(ev.imageUrl);
                  const evMapLink = buildEventMapsUrl(ev.venue || config.venueName, config.venueAddress, ev.mapsUrl);
                  const isCardLocked =
                    !localUnlockedEventIds[ev.id] &&
                    (Boolean(ev.isLocked) ||
                      (embedded && previewPinLock && ev.pinEnabled && Boolean(ev.pin)) ||
                      (!embedded &&
                        !onUnlockEvent &&
                        ev.pinEnabled &&
                        Boolean(ev.pinHash || ev.pin)));

                  if (isCardLocked) {
                    return (
                      <article
                        key={ev.id}
                        className="ic-deck-card is-event-locked"
                        onClick={() => setActiveEventIdx(idx)}
                        style={{
                          background: ev.cardBg,
                          color: ev.cardInk,
                          transform: `translateX(calc(-50% + ${tx}px)) scale(${scale}) rotate(${rot}deg)`,
                          opacity: visible ? (offset === 0 ? 1 : 0.78) : 0,
                          zIndex,
                          pointerEvents: visible ? "auto" : "none",
                        }}
                      >
                        <div className="ic-event-lock-badge" aria-hidden="true">
                          <Lock size={19} />
                        </div>
                        <div>
                          <div
                            className="ic-deck-meta"
                            style={{ fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em" }}
                          >
                            {ev.dateLabel} · PIN REQUIRED
                          </div>
                          <h4 className="ic-deck-title">{ev.title}</h4>
                          <div className="ic-deck-meta">
                            {ev.pinHint || "Enter this event's private PIN to reveal venue, time & map"}
                          </div>
                          {embedded && ev.pin && (
                            <div
                              className="ic-deck-meta"
                              style={{ marginTop: "4px", fontWeight: 700 }}
                            >
                              Studio Test PIN: {ev.pin}
                            </div>
                          )}
                        </div>
                        <form
                          className="ic-event-pin-form"
                          onSubmit={(e) => void handleEventUnlockAttempt(ev, e)}
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="ic-event-pin-row">
                            <input
                              type="password"
                              inputMode="text"
                              className="ic-event-pin-input"
                              placeholder="EVENT PIN"
                              maxLength={12}
                              aria-label={`PIN for ${ev.title}`}
                              value={eventPinInputs[ev.id] || ""}
                              onChange={(e) => {
                                const val = e.target.value.replace(/[^A-Za-z0-9]/g, "");
                                setEventPinInputs((prev) => ({ ...prev, [ev.id]: val }));
                                if (eventPinErrors[ev.id]) {
                                  setEventPinErrors((prev) => ({ ...prev, [ev.id]: "" }));
                                }
                              }}
                            />
                            <button
                              type="submit"
                              className="ic-event-pin-btn"
                              disabled={Boolean(eventUnlockBusy[ev.id])}
                            >
                              <Unlock size={12} style={{ display: "inline", verticalAlign: "-1px", marginRight: "3px" }} />
                              {eventUnlockBusy[ev.id] ? "..." : "Unlock"}
                            </button>
                          </div>
                          {eventPinErrors[ev.id] && (
                            <div className="ic-event-pin-err" role="alert">
                              {eventPinErrors[ev.id]}
                            </div>
                          )}
                        </form>
                      </article>
                    );
                  }

                  return (
                    <article
                      key={ev.id}
                      className="ic-deck-card"
                      onClick={() => setActiveEventIdx(idx)}
                      style={{
                        background: ev.cardBg,
                        color: ev.cardInk,
                        transform: `translateX(calc(-50% + ${tx}px)) scale(${scale}) rotate(${rot}deg)`,
                        opacity: visible ? (offset === 0 ? 1 : 0.78) : 0,
                        zIndex,
                        pointerEvents: visible ? "auto" : "none",
                      }}
                    >
                      {embedded && ev.pinEnabled && (
                        <span className="ic-event-pin-chip" title="Guests must enter this PIN to view this event">
                          <Lock size={10} />
                          PIN: {ev.pin || "ON"}
                        </span>
                      )}
                      {evImg ? (
                        <div className="ic-deck-photo-wrap">
                          <img src={evImg} alt={ev.title} loading="lazy" />
                          <span className="ic-deck-photo-badge">
                            <EventIconGlyph icon={ev.icon} />
                          </span>
                        </div>
                      ) : (
                        <div className="ic-deck-icon">
                          <EventIconGlyph icon={ev.icon} />
                        </div>
                      )}
                      <div>
                        <div
                          className="ic-deck-meta"
                          style={{ fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.08em" }}
                        >
                          {ev.dateLabel} {ev.timeLabel ? `· ${ev.timeLabel}` : ""}
                        </div>
                        <h4 className="ic-deck-title">{ev.title}</h4>
                        {ev.venue && <div className="ic-deck-meta">{ev.venue}</div>}
                      </div>
                      <div className="ic-deck-actions">
                        {ev.dressCode && (
                          <div className="ic-dress-pill" style={{ marginTop: 0 }}>
                            <span
                              className="ic-dress-dot"
                              style={{ backgroundColor: ev.dressColor }}
                            />
                            <span>{ev.dressCode}</span>
                          </div>
                        )}
                        <a
                          className="ic-event-map-pill"
                          href={evMapLink}
                          target="_blank"
                          rel="nofollow noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <MapPin size={12} />
                          Map ↗
                        </a>
                      </div>
                    </article>
                  );
                })}
              </div>

              {config.events.length > 1 && (
                <div className="ic-deck-controls">
                  <button
                    type="button"
                    className="ic-deck-nav-btn"
                    aria-label="Previous event"
                    onClick={() =>
                      setActiveEventIdx(
                        (prev) => (prev - 1 + config.events.length) % config.events.length
                      )
                    }
                  >
                    <ChevronLeft size={16} />
                  </button>
                  <div className="ic-deck-dots">
                    {config.events.map((ev, idx) => (
                      <button
                        key={ev.id}
                        type="button"
                        aria-label={`View ${ev.title}`}
                        className={`ic-deck-dot ${idx === activeEventIdx ? "is-active" : ""}`}
                        onClick={() => setActiveEventIdx(idx)}
                      />
                    ))}
                  </div>
                  <button
                    type="button"
                    className="ic-deck-nav-btn"
                    aria-label="Next event"
                    onClick={() => setActiveEventIdx((prev) => (prev + 1) % config.events.length)}
                  >
                    <ChevronRight size={16} />
                  </button>
                </div>
              )}
            </section>
          )}

          {/* 3. Arched Photo Story Gallery */}
          {config.features.photoStory && config.storyPhotos.length > 0 && (
            <section
              ref={(el) => {
                sectionRefs.current.story = el;
              }}
              className="ic-card"
              aria-label={config.storyHeading}
            >
              <div className="ic-section-kicker">{ui.momentsKicker}</div>
              <h3 className="ic-section-title">{config.storyHeading}</h3>
              <div className="ic-story-grid">
                {config.storyPhotos.map((photo, idx) => {
                  const src = resolveShowcaseUrl(photo.imageUrl);
                  return (
                    <figure key={photo.id} className="ic-story-arch" style={{ margin: 0 }}>
                      {src ? (
                        <img src={src} alt={photo.caption || `Story photo ${idx + 1}`} loading="lazy" />
                      ) : (
                        <DefaultStoryBackdrop themeId={config.themeId} index={idx} />
                      )}
                      {(photo.caption || photo.subtitle) && (
                        <figcaption className="ic-story-caption">
                          {photo.caption && <strong>{photo.caption}</strong>}
                          {photo.subtitle && <span>{photo.subtitle}</span>}
                        </figcaption>
                      )}
                    </figure>
                  );
                })}
              </div>
            </section>
          )}

          {/* 4. Featured Highlight Card (Grand Reception / Walima / Afterparty) */}
          {config.features.highlightCard && config.highlightTitle && (
            <section className="ic-highlight-card" aria-label={config.highlightTitle}>
              {highlightBgResolved && (
                <div
                  className="ic-highlight-bg"
                  style={{ backgroundImage: `url("${highlightBgResolved}")` }}
                />
              )}
              <div className="ic-highlight-inner">
                <div className="ic-cover-sub">{config.highlightEyebrow}</div>
                <h3>{config.highlightTitle}</h3>
                {config.highlightDate && (
                  <div style={{ fontWeight: 600, fontSize: "0.95rem", marginBottom: "6px" }}>
                    {config.highlightDate}
                  </div>
                )}
                {config.highlightDetails && (
                  <div style={{ fontSize: "0.84rem", opacity: 0.9, lineHeight: 1.5 }}>
                    {config.highlightDetails}
                  </div>
                )}
                {config.highlightDressCode && (
                  <div className="ic-highlight-dress">Dress Code: {config.highlightDressCode}</div>
                )}
              </div>
            </section>
          )}

          {/* 5. Venue & Interactive Google Maps Section */}
          {config.features.venueMap && (
            <section
              ref={(el) => {
                sectionRefs.current.venue = el;
              }}
              className="ic-card"
              aria-label="Venue location"
            >
              <div className="ic-section-kicker">{ui.locationKicker}</div>
              <h3 className="ic-section-title">{ui.howToReach}</h3>

              {config.mapDisplayMode === "embed" ? (
                <div className="ic-gmap-embed-wrap">
                  <iframe
                    className="ic-gmap-embed"
                    title={`Google Maps location for ${config.venueName}`}
                    src={mapsEmbedUrl}
                    loading="lazy"
                    referrerPolicy="no-referrer-when-downgrade"
                  />
                </div>
              ) : (
                <RouteMapIllustration
                  venueName={config.venueName}
                  accent={activeAccent}
                  isDark={theme.isDarkBody}
                />
              )}

              <div className="ic-venue-name">{config.venueName}</div>
              {config.venueAddress && <div className="ic-venue-addr">{config.venueAddress}</div>}
              {config.venueArrivalNote && (
                <div className="ic-arrival-pill">{config.venueArrivalNote}</div>
              )}

              <div className="ic-btn-row">
                <a
                  className="ic-btn-primary"
                  href={mapsUrl}
                  target="_blank"
                  rel="nofollow noopener noreferrer"
                >
                  <MapPin size={15} />
                  {ui.googleMaps}
                </a>
                <a
                  className="ic-btn-outline"
                  href={appleMapsUrl}
                  target="_blank"
                  rel="nofollow noopener noreferrer"
                >
                  {ui.appleMaps}
                  <ExternalLink size={12} />
                </a>
                <button type="button" className="ic-btn-outline" onClick={() => void handleCopyAddress()}>
                  {copiedAddr ? <Check size={15} /> : <Copy size={15} />}
                  {copiedAddr ? ui.addressCopied : ui.copyAddress}
                </button>
              </div>
            </section>
          )}

          {/* 6. Live Interactive RSVP Card */}
          {config.features.rsvpForm && (
            <section
              ref={(el) => {
                sectionRefs.current.rsvp = el;
              }}
              className="ic-card"
              aria-label="RSVP"
            >
              <div className="ic-section-kicker">{ui.rsvpKicker}</div>
              <h3 className="ic-section-title">{config.rsvpHeading}</h3>
              <p style={{ fontSize: "0.84rem", color: "var(--ic-ink-muted)", margin: "0 0 10px" }}>
                {config.rsvpPrompt}
              </p>

              {rsvpResult?.ok ? (
                <div className="ic-rsvp-done" role="status">
                  <strong>{rsvpResult.message}</strong>
                  <div className="ic-rsvp-pass-actions">
                    {rsvpStatus === "accept" && (
                      <button
                        type="button"
                        className="ic-btn-primary"
                        disabled={passBusy}
                        onClick={() => void handleDownloadEntryPass()}
                      >
                        <QrCode size={15} />
                        {passBusy ? "Rendering Pass..." : ui.downloadEntryPass}
                      </button>
                    )}
                    <button
                      type="button"
                      className="ic-btn-outline"
                      onClick={() => {
                        setRsvpResult(null);
                        setIsEditingExistingRsvp(true);
                      }}
                    >
                      <Edit3 size={14} />
                      {ui.editMyRsvp}
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={(e) => void handleRsvpSubmit(e)}>
                  {isEditingExistingRsvp && (
                    <div className="ic-rsvp-edit-banner">{ui.editingRsvpBadge}</div>
                  )}
                  <input
                    type="text"
                    name="website"
                    value={honeypot}
                    onChange={(e) => setHoneypot(e.target.value)}
                    tabIndex={-1}
                    autoComplete="off"
                    style={{ position: "absolute", left: "-9999px", width: "1px", height: "1px" }}
                    aria-hidden="true"
                  />

                  <div className="ic-rsvp-toggle" role="group" aria-label="Attendance response">
                    <button
                      type="button"
                      className={`ic-rsvp-pill ${rsvpStatus === "accept" ? "is-selected" : ""}`}
                      onClick={() => setRsvpStatus("accept")}
                    >
                      {config.rsvpAcceptLabel?.trim() || ui.joyfullyAccepts}
                    </button>
                    <button
                      type="button"
                      className={`ic-rsvp-pill ${rsvpStatus === "decline" ? "is-selected" : ""}`}
                      onClick={() => setRsvpStatus("decline")}
                    >
                      {config.rsvpDeclineLabel?.trim() || ui.regretfullyDeclines}
                    </button>
                  </div>

                  <div className="ic-rsvp-fields">
                    <input
                      type="text"
                      className="ic-rsvp-input"
                      placeholder={ui.yourFullName}
                      value={guestName}
                      onChange={(e) => setGuestName(e.target.value)}
                      maxLength={80}
                      required
                    />
                    {rsvpStatus === "accept" && (
                      <>
                        <label style={{ fontSize: "0.78rem", color: "var(--ic-ink-muted)" }}>
                          {ui.numberOfGuests}
                          {guestPersonalization.maxSeats
                            ? ` (up to ${guestPersonalization.maxSeats} reserved)`
                            : ""}
                          <select
                            className="ic-rsvp-input"
                            style={{ marginTop: "4px" }}
                            value={guestCount}
                            onChange={(e) => setGuestCount(Number(e.target.value))}
                          >
                            {(guestPersonalization.maxSeats
                              ? Array.from({ length: guestPersonalization.maxSeats }, (_, i) => i + 1)
                              : [1, 2, 3, 4, 5, 6, 8, 10]
                            ).map((n) => (
                              <option key={n} value={n}>
                                {n} {n === 1 ? "Guest" : "Guests"}
                              </option>
                            ))}
                          </select>
                        </label>
                        {config.rsvpCollectDietary && (
                          <div>
                            <div style={{ fontSize: "0.76rem", color: "var(--ic-ink-muted)", marginBottom: "6px" }}>
                              {ui.dietaryPreference}
                            </div>
                            <div className="ic-rsvp-events">
                              {DIETARY_OPTIONS.map((opt) => (
                                <button
                                  key={opt}
                                  type="button"
                                  className={`ic-rsvp-event-chip ${rsvpDietary === opt ? "is-checked" : ""}`}
                                  onClick={() => setRsvpDietary(opt)}
                                >
                                  {rsvpDietary === opt ? "✓ " : ""}
                                  {opt}
                                </button>
                              ))}
                            </div>
                            <input
                              type="text"
                              className="ic-rsvp-input"
                              style={{ marginTop: "8px" }}
                              placeholder={ui.allergiesPlaceholder}
                              value={rsvpAllergies}
                              onChange={(e) => setRsvpAllergies(e.target.value)}
                              maxLength={140}
                            />
                          </div>
                        )}
                        {config.rsvpCollectShuttle && (
                          <label className="ic-shuttle-check">
                            <input
                              type="checkbox"
                              checked={rsvpShuttle}
                              onChange={(e) => setRsvpShuttle(e.target.checked)}
                            />
                            <span>{ui.shuttleLabel}</span>
                          </label>
                        )}
                        {config.events.length > 0 && (
                          <div>
                            <div style={{ fontSize: "0.76rem", color: "var(--ic-ink-muted)", marginBottom: "6px" }}>
                              {ui.eventsAttending}
                            </div>
                            <div className="ic-rsvp-events">
                              {config.events.map((ev) => {
                                const checked = selectedEvents.includes(ev.title);
                                return (
                                  <button
                                    key={ev.id}
                                    type="button"
                                    className={`ic-rsvp-event-chip ${checked ? "is-checked" : ""}`}
                                    onClick={() => handleToggleEventChoice(ev.title)}
                                  >
                                    {checked ? "✓ " : ""}
                                    {ev.title}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </>
                    )}
                    <textarea
                      className="ic-rsvp-textarea"
                      rows={2}
                      placeholder={ui.notePlaceholder}
                      value={rsvpNote}
                      onChange={(e) => setRsvpNote(e.target.value)}
                      maxLength={280}
                    />
                    {rsvpResult && !rsvpResult.ok && (
                      <div style={{ color: "#b91c1c", fontSize: "0.8rem" }}>{rsvpResult.message}</div>
                    )}
                    <button type="submit" className="ic-btn-primary" disabled={rsvpBusy}>
                      {rsvpBusy
                        ? "Sending RSVP..."
                        : isEditingExistingRsvp
                        ? ui.updateRsvp
                        : ui.sendRsvp}
                    </button>
                    {config.rsvpDeadline && (
                      <div style={{ textAlign: "center", fontSize: "0.74rem", color: "var(--ic-ink-muted)" }}>
                        {config.rsvpDeadline}
                      </div>
                    )}
                  </div>
                </form>
              )}
            </section>
          )}

          {/* 7. Moderated Guestbook / Blessings & Wishes Wall */}
          {config.blessingsEnabled && (
            <section className="ic-card" aria-label="Blessings and Wishes Wall">
              <div className="ic-section-kicker">{ui.guestbookKicker}</div>
              <h3 className="ic-section-title">{ui.blessingsTitle}</h3>
              <p style={{ fontSize: "0.82rem", color: "var(--ic-ink-muted)", margin: "0 0 12px" }}>
                {ui.blessingsPrompt}
              </p>

              <form onSubmit={(e) => void handleBlessingSubmit(e)} className="ic-rsvp-fields">
                <input
                  type="text"
                  className="ic-rsvp-input"
                  placeholder={ui.yourFullName}
                  value={blessingAuthor}
                  onChange={(e) => setBlessingAuthor(e.target.value)}
                  maxLength={60}
                  required
                />
                <textarea
                  className="ic-rsvp-textarea"
                  rows={2}
                  placeholder={ui.blessingsPrompt}
                  value={blessingMsg}
                  onChange={(e) => setBlessingMsg(e.target.value)}
                  maxLength={260}
                  required
                />
                {blessingStatus && (
                  <div
                    style={{
                      fontSize: "0.78rem",
                      color: blessingStatus.ok ? "#047857" : "#b91c1c",
                      fontWeight: 600,
                    }}
                  >
                    {blessingStatus.text}
                  </div>
                )}
                <button type="submit" className="ic-btn-outline" disabled={blessingBusy}>
                  <Heart size={14} />
                  {blessingBusy ? "Posting..." : ui.postBlessing}
                </button>
              </form>

              {localBlessings.length > 0 && (
                <div className="ic-blessings-list">
                  {localBlessings.slice(0, 12).map((b) => (
                    <article key={b.id} className="ic-blessing-item">
                      <p>“{b.message}”</p>
                      <span>— {b.authorName}</span>
                    </article>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* 8. Moderated Guest Photo Keepsake Drop Wall (EXIF-Stripped WebP) */}
          {config.guestPhotosEnabled && (
            <section className="ic-card" aria-label="Celebration Photo Keepsake Wall">
              <div className="ic-section-kicker">{ui.photoDropKicker}</div>
              <h3 className="ic-section-title">{ui.photoDropTitle}</h3>
              <p style={{ fontSize: "0.82rem", color: "var(--ic-ink-muted)", margin: "0 0 12px" }}>
                {ui.photoDropPrompt}
              </p>

              <div className="ic-rsvp-fields">
                <input
                  type="text"
                  className="ic-rsvp-input"
                  placeholder={ui.yourFullName}
                  value={photoAuthor}
                  onChange={(e) => setPhotoAuthor(e.target.value)}
                  maxLength={60}
                />
                <input
                  type="text"
                  className="ic-rsvp-input"
                  placeholder="Caption or moment (optional)"
                  value={photoCaption}
                  onChange={(e) => setPhotoCaption(e.target.value)}
                  maxLength={140}
                />
                <label className="ic-btn-outline" style={{ cursor: photoBusy ? "wait" : "pointer" }}>
                  <Upload size={14} />
                  {photoBusy ? "Stripping EXIF & Uploading..." : ui.uploadPhotoBtn}
                  <input
                    type="file"
                    accept="image/*"
                    style={{ display: "none" }}
                    disabled={photoBusy}
                    onChange={(e) => {
                      void handleGuestPhotoFile(e.target.files?.[0]);
                      e.target.value = "";
                    }}
                  />
                </label>
                {photoStatus && (
                  <div
                    style={{
                      fontSize: "0.78rem",
                      color: photoStatus.ok ? "#047857" : "#b91c1c",
                      fontWeight: 600,
                    }}
                  >
                    {photoStatus.text}
                  </div>
                )}
              </div>

              {localPhotos.length > 0 && (
                <div className="ic-photo-drop-grid">
                  {localPhotos.slice(0, 24).map((p) => (
                    <figure key={p.id} className="ic-photo-drop-card">
                      <img src={p.mediaUrl} alt={p.caption || `Photo by ${p.authorName}`} loading="lazy" />
                      <figcaption>
                        <strong>{p.authorName}</strong>
                        {p.caption && <span>{p.caption}</span>}
                      </figcaption>
                    </figure>
                  ))}
                </div>
              )}
            </section>
          )}

          {config.features.showBrandingFooter && (
            <footer className="ic-viral-footer">
              <div>
                <a href={matchedTemplateUrl} target="_blank" rel="noopener noreferrer">
                  {ui.createLikeThis} ({matchedTemplate.title})
                </a>{" "}
                ·{" "}
                <a href="https://navigatorslab.com/invite/" target="_blank" rel="noopener noreferrer">
                  InviteCraft · NavigatorsLab
                </a>{" "}
                ·{" "}
                <a
                  href="https://github.com/Kayforkind/invite-craft"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Open Source on GitHub
                </a>
              </div>
              {!embedded && (
                <div className="ic-trust-row">
                  <ShieldCheck size={13} />
                  <span>User-created invitation · Verified map links only</span>
                  {onOpenForgotPin && (
                    <>
                      <span>·</span>
                      <button
                        type="button"
                        className="ic-report-link"
                        onClick={onOpenForgotPin}
                      >
                        <KeyRound size={11} style={{ display: "inline", verticalAlign: "-1px", marginRight: "3px" }} />
                        Host? Reset PINs
                      </button>
                    </>
                  )}
                  {onReportAbuse && (
                    <>
                      <span>·</span>
                      <button
                        type="button"
                        className="ic-report-link"
                        onClick={() => {
                          setReportStatusMsg(null);
                          setReportOpen(true);
                        }}
                      >
                        <Flag size={11} style={{ display: "inline", verticalAlign: "-1px", marginRight: "3px" }} />
                        Report suspicious invite
                      </button>
                    </>
                  )}
                </div>
              )}
            </footer>
          )}
        </div>
      </main>

      {/* Report Suspicious Invite Modal */}
      {reportOpen && onReportAbuse && (
        <div className="ic-report-modal-bg" role="dialog" aria-modal="true" aria-label="Report suspicious invitation">
          <div className="ic-report-modal">
            <h3 style={{ margin: "0 0 6px", fontSize: "1.05rem" }}>Report Suspicious Invitation</h3>
            <p style={{ margin: "0 0 12px", fontSize: "0.82rem", color: "#475569" }}>
              InviteCraft blocks phishing, brand impersonation, and deceptive links. Links receiving multiple
              reports are automatically quarantined.
            </p>
            {reportStatusMsg ? (
              <div style={{ padding: "12px", borderRadius: "10px", background: "#ecfdf5", color: "#065f46", fontSize: "0.84rem" }}>
                <strong>{reportStatusMsg}</strong>
                <div style={{ marginTop: "10px" }}>
                  <button type="button" className="ic-btn-outline" onClick={() => setReportOpen(false)}>
                    Close
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={(e) => void handleAbuseReportSubmit(e)} style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                <label style={{ fontSize: "0.78rem", fontWeight: 600 }}>
                  Reason
                  <select
                    className="ic-rsvp-input"
                    style={{ marginTop: "4px", background: "#f8fafc", color: "#0f172a" }}
                    value={reportReason}
                    onChange={(e) => setReportReason(e.target.value as AbuseReason)}
                  >
                    {ABUSE_REASONS.map((r) => (
                      <option key={r} value={r}>
                        {ABUSE_LABELS[r]}
                      </option>
                    ))}
                  </select>
                </label>
                <label style={{ fontSize: "0.78rem", fontWeight: 600 }}>
                  Details (optional)
                  <textarea
                    className="ic-rsvp-textarea"
                    style={{ marginTop: "4px", background: "#f8fafc", color: "#0f172a" }}
                    rows={2}
                    maxLength={300}
                    placeholder="Briefly describe what looks suspicious..."
                    value={reportDetails}
                    onChange={(e) => setReportDetails(e.target.value)}
                  />
                </label>
                <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", marginTop: "4px" }}>
                  <button type="button" className="ic-btn-outline" onClick={() => setReportOpen(false)}>
                    Cancel
                  </button>
                  <button type="submit" className="ic-btn-primary" disabled={reportBusy}>
                    {reportBusy ? "Submitting..." : "Submit Safety Report"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Floating Google Lyria / Custom Soundtrack Visualizer Pill */}
      {config.features.ambientMusic && hasAnyMusic && (
        <button
          type="button"
          className={`ic-audio-fab ${audioPlaying ? "is-playing" : ""}`}
          aria-label={
            audioPlaying
              ? `Pause ${activeTrackTitle} soundtrack`
              : `Play ${activeTrackTitle} soundtrack`
          }
          title={
            config.customMusicUrl?.trim()
              ? "Custom Host Soundtrack"
              : `${activeTrackTitle} — ${activeLyriaTrack?.instruments ?? ""} (Google Lyria)`
          }
          onClick={handleToggleAudio}
        >
          {audioPlaying ? (
            <span className="ic-eq-group" aria-hidden="true">
              <span className="ic-eq-bar" />
              <span className="ic-eq-bar" />
              <span className="ic-eq-bar" />
            </span>
          ) : (
            <Volume2 size={15} />
          )}
          <span className="ic-audio-label">
            {audioPlaying ? activeTrackTitle : `Play · ${activeTrackTitle}`}
          </span>
          {audioPlaying && <VolumeX size={0} aria-hidden="true" />}
        </button>
      )}
    </div>
  );
};
