import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  BellRing,
  CalendarPlus,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  Flag,
  Heart,
  KeyRound,
  Lock,
  MapPin,
  ShieldCheck,
  Unlock,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  ABUSE_REASONS,
  DIETARY_OPTIONS,
  type AbuseReason,
  type AbuseReportInput,
  type BlessingRecord,
  type BlessingSubmission,
  type EventItem,
  type InviteConfig,
  type LockedInviteSummary,
  type RsvpSubmission,
} from "../../shared/schema";
import { resolveShowcaseUrl } from "../../shared/assetUrls";
import { findBilingualPreset } from "../../shared/bilingualPresets";
import { parseGuestPersonalization } from "../../shared/guestLink";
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
import {
  ArtDecoFrameSvg,
  BotanicalCornerSvg,
  DefaultStoryBackdrop,
  EventIconGlyph,
  FiligreeCorner,
  IslamicArchSvg,
  LaurelCrest,
  RouteMapIllustration,
} from "./InviteArt";
import "../styles/invite.css";

export type InviteSectionId = "cover" | "hero" | "date" | "events" | "story" | "venue" | "rsvp";

export interface InviteRendererProps {
  config: InviteConfig;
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
  onSubmitRsvp?: (payload: RsvpSubmission) => Promise<{ ok: boolean; message: string }>;
  onReportAbuse?: (payload: AbuseReportInput) => Promise<{ ok: boolean; message: string }>;
  blessings?: BlessingRecord[];
  onSubmitBlessing?: (
    payload: BlessingSubmission
  ) => Promise<{ ok: boolean; blessing?: BlessingRecord; error?: string }>;
}

const PARTICLE_SEEDS = Array.from({ length: 14 }, (_, idx) => ({
  id: idx,
  left: `${(idx * 7.3 + 4) % 94}%`,
  delay: `${(idx * 0.9) % 7}s`,
  dur: `${9 + (idx % 5) * 1.8}s`,
  drift: `${idx % 2 === 0 ? 28 : -28}px`,
}));

const BURST_DOTS = Array.from({ length: 18 }, (_, i) => {
  const angle = (i / 18) * Math.PI * 2;
  const radius = 58 + (i % 3) * 32;
  const colors = ["#E11D48", "#D9B061", "#F59E0B", "#EC4899", "#10B981", "#FDE68A"];
  return {
    id: i,
    bx: `${Math.round(Math.cos(angle) * radius)}px`,
    by: `${Math.round(Math.sin(angle) * radius - 22)}px`,
    bg: colors[i % colors.length] ?? "#D9B061",
  };
});

const ABUSE_LABELS: Record<AbuseReason, string> = {
  phishing: "Phishing / Fake login or financial scam",
  impersonation: "Brand or identity impersonation",
  malicious_link: "Suspicious or deceptive link",
  spam: "Unsolicited mass spam",
  inappropriate: "Abusive or inappropriate content",
};

export const InviteRenderer: React.FC<InviteRendererProps> = ({
  config,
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
  onReportAbuse,
  blessings = [],
  onSubmitBlessing,
}) => {
  const theme = THEMES[config.themeId];
  const [viewportWidth, setViewportWidth] = useState<number>(() =>
    typeof window !== "undefined" ? window.innerWidth : 1024
  );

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

  // Cover reveal state
  const [coverState, setCoverState] = useState<"closed" | "opening" | "open">(() =>
    config.features.coverReveal ? "closed" : "open"
  );
  const [slidePct, setSlidePct] = useState(0);
  const slideTrackRef = useRef<HTMLDivElement | null>(null);
  const isSlidingRef = useRef(false);

  // Tassel pull-to-reveal state
  const [tasselProgress, setTasselProgress] = useState(() => (config.features.tasselPull ? 0 : 1));
  const [tasselRevealed, setTasselRevealed] = useState(() => !config.features.tasselPull);
  const [showBurst, setShowBurst] = useState(false);
  const tasselStartY = useRef<number | null>(null);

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

  // Moderated Guestbook / Blessings Wall state
  const [localBlessings, setLocalBlessings] = useState<BlessingRecord[]>(blessings);
  const [blessingAuthor, setBlessingAuthor] = useState(() => guestPersonalization.guestLabel);
  const [blessingMsg, setBlessingMsg] = useState("");
  const [blessingBusy, setBlessingBusy] = useState(false);
  const [blessingStatus, setBlessingStatus] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    setLocalBlessings(blessings);
  }, [blessings]);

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
    setSlidePct(0);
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
      setTasselProgress(1);
      setTasselRevealed(true);
    }
    window.setTimeout(() => {
      const target = sectionRefs.current[activeSection];
      if (target) {
        target.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    }, 60);
  }, [embedded, activeSection, config.features.coverReveal]);

  // Reset tassel if toggled
  useEffect(() => {
    if (!config.features.tasselPull) {
      setTasselProgress(1);
      setTasselRevealed(true);
    } else if (coverResetKey > 0) {
      setTasselProgress(0);
      setTasselRevealed(false);
    }
  }, [config.features.tasselPull, coverResetKey]);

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
    }
    window.setTimeout(() => {
      setCoverState("open");
    }, 680);
  };

  const handleSlidePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    isSlidingRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    updateSlideFromClientX(e.clientX);
  };

  const handleSlidePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isSlidingRef.current) return;
    updateSlideFromClientX(e.clientX);
  };

  const handleSlidePointerUp = () => {
    isSlidingRef.current = false;
    if (slidePct >= 0.72) {
      setSlidePct(1);
      handleOpenCover();
    } else {
      setSlidePct(0);
    }
  };

  const updateSlideFromClientX = (clientX: number) => {
    const track = slideTrackRef.current;
    if (!track) return;
    const rect = track.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left - 22) / (rect.width - 46)));
    setSlidePct(ratio);
    if (ratio >= 0.88) {
      isSlidingRef.current = false;
      handleOpenCover();
    }
  };

  const triggerTasselReveal = () => {
    setTasselProgress(1);
    if (!tasselRevealed) {
      setTasselRevealed(true);
      setShowBurst(true);
      window.setTimeout(() => setShowBurst(false), 1300);
    }
  };

  const handleTasselPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (tasselRevealed) return;
    tasselStartY.current = e.clientY;
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleTasselPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (tasselStartY.current === null || tasselRevealed) return;
    const dy = Math.max(0, e.clientY - tasselStartY.current);
    const pct = Math.min(1, dy / 95);
    setTasselProgress(pct);
    if (pct >= 0.72) {
      tasselStartY.current = null;
      triggerTasselReveal();
    }
  };

  const handleTasselPointerUp = () => {
    if (tasselStartY.current === null) return;
    tasselStartY.current = null;
    if (tasselProgress >= 0.45) {
      triggerTasselReveal();
    } else {
      setTasselProgress(0);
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
      website: honeypot,
    };

    try {
      if (onSubmitRsvp) {
        const res = await onSubmitRsvp(payload);
        setRsvpResult(res);
      } else {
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
      data-theme={config.themeId}
    >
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
      {/* Floating ambient particles */}
      {config.features.particles && config.particleStyle !== "none" && (
        <div className="ic-particles" aria-hidden="true">
          {PARTICLE_SEEDS.map((p) => (
            <span
              key={p.id}
              className={`ic-particle is-${config.particleStyle}`}
              style={
                {
                  left: p.left,
                  "--delay": p.delay,
                  "--dur": p.dur,
                  "--drift": p.drift,
                } as React.CSSProperties
              }
            />
          ))}
        </div>
      )}

      {/* Tactile Cover Gate */}
      {config.features.coverReveal && coverState !== "open" && (
        <div
          className={`ic-cover-gate ${coverState === "opening" ? "is-opening" : ""}`}
          role="dialog"
          aria-modal={!embedded}
          aria-label={`${config.headline} invitation cover`}
        >
          {config.coverStyle === "book" && (
            <div
              className="ic-cover-book"
              role="button"
              tabIndex={0}
              onClick={handleOpenCover}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  handleOpenCover();
                }
              }}
            >
              <div className="ic-cover-spine" aria-hidden="true" />
              <FiligreeCorner className="ic-corner tl" />
              <FiligreeCorner className="ic-corner tr" />
              <FiligreeCorner className="ic-corner bl" />
              <FiligreeCorner className="ic-corner br" />
              <LaurelCrest monogram={config.monogram || "A & A"} />
              <div>
                {guestPersonalization.guestLabel && (
                  <div className="ic-guest-banner">
                    Prepared for {guestPersonalization.guestLabel}
                  </div>
                )}
                {config.bilingual?.enabled && config.bilingual.secondaryHeader && (
                  <div
                    className="ic-bilingual-cover"
                    dir={config.bilingual.dir}
                    style={{ fontFamily: bilingualFont }}
                  >
                    {config.bilingual.secondaryHeader}
                  </div>
                )}
                <h1 className="ic-cover-title">{config.headline}</h1>
                <div className="ic-cover-sub">{config.coverSubtitle}</div>
              </div>
              <span className="ic-tap-cta">{config.coverCta || "TAP TO OPEN"}</span>
            </div>
          )}

          {config.coverStyle === "wax-seal" && (
            <div
              className="ic-cover-envelope"
              role="button"
              tabIndex={0}
              onClick={handleOpenCover}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  handleOpenCover();
                }
              }}
            >
              <div className="ic-envelope-pocket">
                <div className="ic-envelope-flap" />
                <div className="ic-satin-ribbon" />
                <div style={{ position: "relative", zIndex: 4, marginTop: "6px" }}>
                  {guestPersonalization.guestLabel && (
                    <div className="ic-guest-banner is-light">
                      Prepared for {guestPersonalization.guestLabel}
                    </div>
                  )}
                  <h1 className="ic-cover-title" style={{ color: "#3C342D" }}>
                    {config.headline}
                  </h1>
                  <div className="ic-cover-sub" style={{ color: "#766A60" }}>
                    {config.occasion}
                  </div>
                </div>
                <div className="ic-wax-seal" aria-hidden="true">
                  {config.monogram || "C & J"}
                </div>
                <span
                  className="ic-tap-cta"
                  style={{ color: "#4A4038", borderColor: "rgba(90,77,67,0.45)", zIndex: 4 }}
                >
                  {config.coverCta || "TAP SEAL TO OPEN"}
                </span>
              </div>
            </div>
          )}

          {config.coverStyle === "arch-slide" && (
            <div className="ic-cover-arch">
              <IslamicArchSvg />
              <div style={{ position: "relative", zIndex: 3, marginTop: "42px" }}>
                {guestPersonalization.guestLabel && (
                  <div className="ic-guest-banner">
                    Prepared for {guestPersonalization.guestLabel}
                  </div>
                )}
                {config.bilingual?.enabled && config.bilingual.secondaryHeader && (
                  <div
                    className="ic-bilingual-cover"
                    dir={config.bilingual.dir}
                    style={{ fontFamily: bilingualFont }}
                  >
                    {config.bilingual.secondaryHeader}
                  </div>
                )}
                <div className="ic-cover-sub" style={{ marginBottom: "10px" }}>
                  {config.occasion}
                </div>
                <h1 className="ic-cover-title">{config.headline}</h1>
                <div className="ic-cover-sub" style={{ marginTop: "10px" }}>
                  {config.coverSubtitle}
                </div>
              </div>
              <div
                ref={slideTrackRef}
                className="ic-slide-track"
                role="button"
                tabIndex={0}
                aria-label={config.coverCta || "Slide to unseal"}
                onClick={handleOpenCover}
                onPointerDown={handleSlidePointerDown}
                onPointerMove={handleSlidePointerMove}
                onPointerUp={handleSlidePointerUp}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    handleOpenCover();
                  }
                }}
              >
                <div
                  className="ic-slide-thumb"
                  style={{ transform: `translateX(${Math.round(slidePct * 182)}px)` }}
                >
                  →
                </div>
                <span className="ic-slide-label">{config.coverCta || "SLIDE TO UNSEAL"}</span>
              </div>
            </div>
          )}

          {config.coverStyle === "botanical-fold" && (
            <div
              className="ic-cover-botanical"
              role="button"
              tabIndex={0}
              onClick={handleOpenCover}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  handleOpenCover();
                }
              }}
            >
              <BotanicalCornerSvg />
              <BotanicalCornerSvg flip />
              <div className="ic-cover-sub" style={{ color: "#6B8E76", zIndex: 2 }}>
                {config.monogram || config.occasion}
              </div>
              <h1 className="ic-cover-title" style={{ color: "#9E5840", zIndex: 2 }}>
                {config.headline}
              </h1>
              <div className="ic-cover-sub" style={{ color: "#6F6861", zIndex: 2 }}>
                {config.coverSubtitle}
              </div>
              <span
                className="ic-tap-cta"
                style={{ color: "#9E5840", borderColor: "rgba(158,88,64,0.45)", zIndex: 2, marginTop: "14px" }}
              >
                {config.coverCta || "OPEN INVITE"}
              </span>
            </div>
          )}

          {config.coverStyle === "deco-pass" && (
            <div
              className="ic-cover-deco"
              role="button"
              tabIndex={0}
              onClick={handleOpenCover}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  handleOpenCover();
                }
              }}
            >
              <ArtDecoFrameSvg />
              <div className="ic-cover-sub" style={{ zIndex: 2 }}>
                {config.eyebrow}
              </div>
              <h1 className="ic-cover-title" style={{ zIndex: 2 }}>
                {config.headline}
              </h1>
              <div className="ic-cover-sub" style={{ zIndex: 2 }}>
                {config.coverSubtitle}
              </div>
              <button type="button" className="ic-deco-pass-btn" onClick={handleOpenCover}>
                {config.coverCta || "REVEAL PASS"}
              </button>
            </div>
          )}
        </div>
      )}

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
            <div className="ic-section-kicker">SAVE THE DATE</div>
            <h3 className="ic-section-title">{config.revealTitle || "Pull to Reveal"}</h3>

            <div className="ic-tassel-stage">
              <div className="ic-scroll-rod" aria-hidden="true" />
              <div
                className="ic-scroll-parchment"
                style={{
                  maxHeight: tasselRevealed ? "260px" : `${Math.round(28 + tasselProgress * 170)}px`,
                  padding: tasselRevealed || tasselProgress > 0.2 ? "20px 14px" : "8px 14px",
                }}
              >
                <div className="ic-section-kicker">{dateParts.weekday}</div>
                <div className="ic-scroll-date-day">{dateParts.day}</div>
                <div className="ic-scroll-date-month">
                  {dateParts.month} {dateParts.year}
                </div>
                <div className="ic-scroll-ceremony">
                  {config.ceremonyNote || `${dateParts.time} · ${config.venueName}`}
                </div>
              </div>

              {config.features.tasselPull && (
                <div>
                  <button
                    type="button"
                    className="ic-tassel-handle"
                    aria-label={tasselRevealed ? "Date revealed" : "Pull or click tassel to reveal date"}
                    onClick={triggerTasselReveal}
                    onPointerDown={handleTasselPointerDown}
                    onPointerMove={handleTasselPointerMove}
                    onPointerUp={handleTasselPointerUp}
                  >
                    <span className="ic-tassel-cord" />
                    <span className="ic-tassel-knot" />
                    <span className="ic-tassel-skirt" />
                  </button>
                  {!tasselRevealed && (
                    <div className="ic-tassel-hint">
                      {config.revealSubtitle || "Drag the silk tassel down (or tap)"}
                    </div>
                  )}
                </div>
              )}

              {showBurst && (
                <div className="ic-burst-layer" aria-hidden="true">
                  {BURST_DOTS.map((d) => (
                    <span
                      key={d.id}
                      className="ic-burst-dot"
                      style={
                        {
                          background: d.bg,
                          "--bx": d.bx,
                          "--by": d.by,
                        } as React.CSSProperties
                      }
                    />
                  ))}
                </div>
              )}
            </div>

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
                    <div className="ic-cd-lbl">Days</div>
                  </div>
                  <div className="ic-cd-cell">
                    <div className="ic-cd-val">{String(countdown.hours).padStart(2, "0")}</div>
                    <div className="ic-cd-lbl">Hrs</div>
                  </div>
                  <div className="ic-cd-cell">
                    <div className="ic-cd-val">{String(countdown.mins).padStart(2, "0")}</div>
                    <div className="ic-cd-lbl">Min</div>
                  </div>
                  <div className="ic-cd-cell">
                    <div className="ic-cd-val">{String(countdown.secs).padStart(2, "0")}</div>
                    <div className="ic-cd-lbl">Sec</div>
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
                    Google Calendar
                  </a>
                  <button type="button" className="ic-btn-outline" onClick={handleDownloadIcs}>
                    {calSaved ? <Check size={15} /> : <BellRing size={14} />}
                    {calSaved ? "Saved with Reminders" : "Apple / Outlook (.ics)"}
                  </button>
                  <a
                    className="ic-btn-outline"
                    href={outlookCalUrl}
                    target="_blank"
                    rel="nofollow noopener noreferrer"
                  >
                    Outlook Web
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
              <div className="ic-section-kicker">SWIPE THROUGH THE CELEBRATIONS</div>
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
              <div className="ic-section-kicker">MOMENTS</div>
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
              <div className="ic-section-kicker">LOCATION &amp; DIRECTIONS</div>
              <h3 className="ic-section-title">How to Reach</h3>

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
                  Google Maps
                </a>
                <a
                  className="ic-btn-outline"
                  href={appleMapsUrl}
                  target="_blank"
                  rel="nofollow noopener noreferrer"
                >
                  Apple Maps
                  <ExternalLink size={12} />
                </a>
                <button type="button" className="ic-btn-outline" onClick={() => void handleCopyAddress()}>
                  {copiedAddr ? <Check size={15} /> : <Copy size={15} />}
                  {copiedAddr ? "Copied" : "Copy Address"}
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
              <div className="ic-section-kicker">RSVP</div>
              <h3 className="ic-section-title">{config.rsvpHeading}</h3>
              <p style={{ fontSize: "0.84rem", color: "var(--ic-ink-muted)", margin: "0 0 10px" }}>
                {config.rsvpPrompt}
              </p>

              {rsvpResult?.ok ? (
                <div className="ic-rsvp-done" role="status">
                  <strong>{rsvpResult.message}</strong>
                </div>
              ) : (
                <form onSubmit={(e) => void handleRsvpSubmit(e)}>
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
                      Joyfully Accepts
                    </button>
                    <button
                      type="button"
                      className={`ic-rsvp-pill ${rsvpStatus === "decline" ? "is-selected" : ""}`}
                      onClick={() => setRsvpStatus("decline")}
                    >
                      Declines
                    </button>
                  </div>

                  <div className="ic-rsvp-fields">
                    <input
                      type="text"
                      className="ic-rsvp-input"
                      placeholder="Your full name"
                      value={guestName}
                      onChange={(e) => setGuestName(e.target.value)}
                      maxLength={80}
                      required
                    />
                    {rsvpStatus === "accept" && (
                      <>
                        <label style={{ fontSize: "0.78rem", color: "var(--ic-ink-muted)" }}>
                          Number of Guests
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
                              Meal / Dietary Preference:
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
                              placeholder="Food allergies or special requests (optional)"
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
                            <span>We need hotel-to-venue shuttle transportation</span>
                          </label>
                        )}
                        {config.events.length > 0 && (
                          <div>
                            <div style={{ fontSize: "0.76rem", color: "var(--ic-ink-muted)", marginBottom: "6px" }}>
                              Events you plan to attend:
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
                      placeholder="Dietary notes or a sweet message for the hosts (optional)"
                      value={rsvpNote}
                      onChange={(e) => setRsvpNote(e.target.value)}
                      maxLength={280}
                    />
                    {rsvpResult && !rsvpResult.ok && (
                      <div style={{ color: "#b91c1c", fontSize: "0.8rem" }}>{rsvpResult.message}</div>
                    )}
                    <button type="submit" className="ic-btn-primary" disabled={rsvpBusy}>
                      {rsvpBusy ? "Sending RSVP..." : "Send RSVP"}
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
              <div className="ic-section-kicker">GUESTBOOK</div>
              <h3 className="ic-section-title">Blessings &amp; Wishes</h3>
              <p style={{ fontSize: "0.82rem", color: "var(--ic-ink-muted)", margin: "0 0 12px" }}>
                Leave a prayer, toast, or warm wish for the celebration keepsake wall.
              </p>

              <form onSubmit={(e) => void handleBlessingSubmit(e)} className="ic-rsvp-fields">
                <input
                  type="text"
                  className="ic-rsvp-input"
                  placeholder="Your name or family"
                  value={blessingAuthor}
                  onChange={(e) => setBlessingAuthor(e.target.value)}
                  maxLength={60}
                  required
                />
                <textarea
                  className="ic-rsvp-textarea"
                  rows={2}
                  placeholder="Write a heartfelt blessing or wish..."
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
                  {blessingBusy ? "Posting..." : "Post Blessing"}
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

          {config.features.showBrandingFooter && (
            <footer className="ic-viral-footer">
              <div>
                Crafted with{" "}
                <a href="https://navigatorslab.com/invite/" target="_blank" rel="noopener noreferrer">
                  InviteCraft · NavigatorsLab
                </a>{" "}
                — Create your free interactive invite ·{" "}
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
