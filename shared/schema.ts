import { z } from "zod";
import {
  isAllowedAudioSource,
  isAllowedImageSource,
  isAllowedMapUrl,
  isAllowedPhotoAlbumUrl,
} from "./contentGuard";
import {
  CARD_FORMAT_IDS,
  COVER_TRANSITION_IDS,
  MOTION_STYLE_IDS,
  RITUAL_TYPE_IDS,
  type CardFormatId,
  type MotionStyleId,
  type RitualTypeId,
} from "./culturalConfig";
import { GUEST_LOCALES, type GuestLocale } from "./i18n";

export type { CardFormatId, GuestLocale, MotionStyleId, RitualTypeId };
export { CARD_FORMAT_IDS, GUEST_LOCALES, MOTION_STYLE_IDS, RITUAL_TYPE_IDS };

export const THEME_IDS = [
  "crimson-folio",
  "ivory-wax",
  "emerald-arch",
  "botanical-garden",
  "midnight-deco",
  "cathedral-gold",
  "sapphire-silver",
  "saffron-royal",
  "kyoto-cedar",
  "hacienda-terracotta",
  // +20 Signature Themes (v2.4.0): Anime, Modern Meetings, Social Get-Togethers & Announcements
  "anime-sakura-cel",
  "shonen-cyber-neon",
  "shoujo-starlight",
  "manga-ink-vermilion",
  "swiss-editorial",
  "founder-obsidian",
  "boardroom-frost",
  "hackathon-matrix",
  "academic-oxford",
  "lofi-matcha-cafe",
  "amalfi-citrus",
  "synthwave-arcade",
  "varsity-stadium",
  "velvet-speakeasy",
  "autumn-harvest",
  "pastel-cloud-nursery",
  "nordic-birch",
  "watercolor-storybook",
  "desert-terracotta",
  "tropical-sunset-cove",
] as const;

export type ThemeId = (typeof THEME_IDS)[number];

export const COVER_STYLES = COVER_TRANSITION_IDS;

export type CoverStyle = (typeof COVER_STYLES)[number];

export const REVEAL_STYLES = [
  "tassel-scroll",
  "foil-reveal",
  "ribbon-card",
] as const;

export type RevealStyle = (typeof REVEAL_STYLES)[number];

export const LAYOUT_TARGETS = ["auto", "mobile", "desktop"] as const;
export type LayoutTarget = (typeof LAYOUT_TARGETS)[number];

export const MAP_DISPLAY_MODES = ["embed", "illustrated"] as const;
export type MapDisplayMode = (typeof MAP_DISPLAY_MODES)[number];

export const PARTICLE_STYLES = [
  "petals",
  "gold-dust",
  "leaves",
  "confetti",
  "none",
] as const;
export type ParticleStyle = (typeof PARTICLE_STYLES)[number];

export const MUSIC_PRESETS = [
  // Original 10 Google Lyria tracks
  "cathedral-strings",
  "jerusalem-klezmer-harp",
  "andalusian-oud-nay",
  "royal-sitar-shehnai",
  "kyoto-zen-koto",
  "italian-villa-harp",
  "hacienda-classical-guitar",
  "botanical-piano-celesta",
  "midnight-jazz-lounge",
  "sanctuary-peace-strings",
  // +50 Google Lyria 4 studio tracks (v2.4.0 -> 60 total)
  "abbey-bell-harp",
  "klezmer-clarinet-joy",
  "desert-qanun-lute",
  "temple-bansuri-tanpura",
  "zen-shakuhachi-rain",
  "anime-sakura-orchestra",
  "shinkai-sky-piano",
  "shonen-battle-strings",
  "cyber-tokyo-synth",
  "lofi-anime-rain",
  "shamisen-matsuri-beat",
  "shoujo-starlight-celesta",
  "arcade-chiptune-guild",
  "mecha-horizon-brass",
  "slice-of-life-ukulele",
  "keynote-minimal-pulse",
  "founder-glass-ambient",
  "hackathon-deep-focus",
  "swiss-marimba-grid",
  "product-reveal-swell",
  "ai-horizon-arp",
  "boardroom-felt-rhodes",
  "startup-launch-uplift",
  "design-studio-plucks",
  "townhall-warm-groove",
  "matcha-lofi-vinyl",
  "rooftop-sunset-house",
  "amalfi-mandolin-breeze",
  "friendsgiving-folk-guitar",
  "speakeasy-velvet-sax",
  "stadium-brass-fanfare",
  "run-club-morning-funk",
  "backyard-indie-strum",
  "book-club-cello-tea",
  "patio-bossa-nova",
  "nursery-lullaby-musicbox",
  "new-home-morning-acoustic",
  "champagne-toast-sparkle",
  "oxford-baroque-strings",
  "save-the-date-waltz",
  "studio-opening-fanfare",
  "indie-trailer-epic",
  "pastel-flute-harp",
  "persian-santur-garden",
  "afrobeats-highlife-gold",
  "korean-gayageum-silk",
  "celtic-highland-harp",
  "parisian-musette-strings",
  "caribbean-steelpan-cove",
  "viennese-ballroom-waltz",
  "none",
  // Legacy preset IDs retained for backward compatibility with previously published D1 invites
  "royal-harp",
  "sitar-glow",
  "piano-box",
  "gala-chimes",
] as const;
export type MusicPreset = (typeof MUSIC_PRESETS)[number];

export const EVENT_ICONS = [
  "sun",
  "leaf",
  "music",
  "rings",
  "sparkles",
  "champagne",
  "lantern",
  "cake",
  "baby",
  "crown",
] as const;
export type EventIcon = (typeof EVENT_ICONS)[number];

export const PIN_CODE_RE = /^[A-Za-z0-9]{4,12}$/;

export const ABUSE_REASONS = [
  "phishing",
  "impersonation",
  "malicious_link",
  "spam",
  "inappropriate",
] as const;
export type AbuseReason = (typeof ABUSE_REASONS)[number];

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

export function isSafeHttpUrl(raw: string): boolean {
  if (!raw) return true;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function isSafeImageUrl(raw: string): boolean {
  return isAllowedImageSource(raw);
}

const safeMapUrlSchema = z
  .string()
  .max(600)
  .refine(
    isAllowedMapUrl,
    "Only verified Google Maps, Apple Maps, OpenStreetMap, or Waze links are allowed"
  );

const safeImageUrlSchema = z
  .string()
  .max(420_000)
  .refine(
    isAllowedImageSource,
    "Only built-in gallery artwork, hosted EXIF-stripped WebP uploads, or compact WebP/JPEG/PNG data URIs are allowed"
  );

const safePhotoAlbumUrlSchema = z
  .string()
  .max(600)
  .refine(
    isAllowedPhotoAlbumUrl,
    "Only verified Google Photos, iCloud Photos, Dropbox, Flickr, or SmugMug HTTPS album links are allowed"
  );

const safeAudioUrlSchema = z
  .string()
  .max(300)
  .refine(
    isAllowedAudioSource,
    "Only built-in Google Lyria tracks or InviteCraft-uploaded audio files are allowed"
  );

export const DIETARY_OPTIONS = [
  "Standard",
  "Halal",
  "Kosher",
  "Vegetarian",
  "Vegan",
  "Gluten-Free",
] as const;

export const bilingualConfigSchema = z.object({
  enabled: z.boolean().default(false),
  presetId: z.string().max(40).default("none"),
  dir: z.enum(["ltr", "rtl"]).default("ltr"),
  secondaryHeader: z.string().max(120).default(""),
  secondarySubtitle: z.string().max(160).default(""),
});

export type BilingualConfig = z.infer<typeof bilingualConfigSchema>;

const optionalPinSchema = z
  .string()
  .max(12)
  .refine(
    (v) => v === "" || PIN_CODE_RE.test(v.trim()),
    "PIN must be 4–12 letters or numbers"
  );

export const eventItemSchema = z.object({
  id: z.string().min(1).max(40),
  title: z.string().min(1).max(60),
  dateLabel: z.string().min(1).max(60),
  timeLabel: z.string().max(40).default(""),
  venue: z.string().max(100).default(""),
  mapsUrl: safeMapUrlSchema.default(""),
  imageUrl: safeImageUrlSchema.default(""),
  dressCode: z.string().max(70).default(""),
  dressColor: z.string().regex(HEX_COLOR_RE).default("#EAB308"),
  cardBg: z.string().regex(HEX_COLOR_RE).default("#FEF3C7"),
  cardInk: z.string().regex(HEX_COLOR_RE).default("#422006"),
  icon: z.enum(EVENT_ICONS).default("sparkles"),
  pinEnabled: z.boolean().default(true),
  pin: optionalPinSchema.default(""),
  pinHash: z.string().max(140).default(""),
  pinHint: z.string().max(80).default(""),
  isLocked: z.boolean().optional(),
});

export type EventItem = z.infer<typeof eventItemSchema>;

export const DEFAULT_ACCESS_CONTROL = {
  invitePinEnabled: true,
  invitePin: "4829",
  invitePinHash: "",
  invitePinHint: "Ask the host for your invitation PIN",
  recoveryPassphrase: "",
  recoveryHint: "",
} as const;

export const accessControlSchema = z.object({
  invitePinEnabled: z.boolean().default(false),
  invitePin: optionalPinSchema.default(""),
  invitePinHash: z.string().max(140).default(""),
  invitePinHint: z.string().max(100).default(""),
  recoveryPassphrase: z.string().max(80).default(""),
  recoveryHint: z.string().max(80).default(""),
});

export type AccessControlConfig = z.infer<typeof accessControlSchema>;

export const storyPhotoSchema = z.object({
  id: z.string().min(1).max(40),
  caption: z.string().max(80).default(""),
  subtitle: z.string().max(80).default(""),
  imageUrl: safeImageUrlSchema.default(""),
});

export type StoryPhoto = z.infer<typeof storyPhotoSchema>;

export const DEFAULT_FEATURES = {
  coverReveal: true,
  tasselPull: true,
  countdown: true,
  addToCalendar: true,
  eventsDeck: true,
  photoStory: true,
  highlightCard: true,
  venueMap: true,
  rsvpForm: true,
  ambientMusic: true,
  particles: true,
  showBrandingFooter: true,
} as const;

export const inviteFeaturesSchema = z.object({
  coverReveal: z.boolean().default(true),
  tasselPull: z.boolean().default(true),
  countdown: z.boolean().default(true),
  addToCalendar: z.boolean().default(true),
  eventsDeck: z.boolean().default(true),
  photoStory: z.boolean().default(true),
  highlightCard: z.boolean().default(true),
  venueMap: z.boolean().default(true),
  rsvpForm: z.boolean().default(true),
  ambientMusic: z.boolean().default(true),
  particles: z.boolean().default(true),
  showBrandingFooter: z.boolean().default(true),
});

export type InviteFeatures = z.infer<typeof inviteFeaturesSchema>;

export const customPaletteSchema = z.object({
  primary: z.string().regex(HEX_COLOR_RE).optional(),
  accent: z.string().regex(HEX_COLOR_RE).optional(),
  surface: z.string().regex(HEX_COLOR_RE).optional(),
  ink: z.string().regex(HEX_COLOR_RE).optional(),
});

export type CustomPalette = z.infer<typeof customPaletteSchema>;

export const inviteConfigSchema = z.object({
  version: z.literal(1).default(1),
  occasion: z.string().min(1).max(40).default("Wedding"),
  themeId: z.enum(THEME_IDS).default("crimson-folio"),
  coverStyle: z.enum(COVER_STYLES).default("book"),
  cardFormat: z.enum(CARD_FORMAT_IDS).default("royal-parchment"),
  ritualType: z.enum(RITUAL_TYPE_IDS).default("mediterranean-ribbon"),
  motionStyle: z.enum(MOTION_STYLE_IDS).default("gold-dust"),
  greetingBadge: z.string().max(60).default(""),
  ritualPrompt: z.string().max(120).default(""),
  revealStyle: z.enum(REVEAL_STYLES).default("tassel-scroll"),
  layoutTarget: z.enum(LAYOUT_TARGETS).default("auto"),
  mapDisplayMode: z.enum(MAP_DISPLAY_MODES).default("embed"),
  particleStyle: z.enum(PARTICLE_STYLES).default("petals"),
  musicPreset: z.enum(MUSIC_PRESETS).default("cathedral-strings"),
  musicVolume: z.number().min(0.1).max(1).default(0.68),
  musicStartMuted: z.boolean().default(false),
  customMusicUrl: safeAudioUrlSchema.default(""),
  bilingual: bilingualConfigSchema.default(() => ({
    enabled: false,
    presetId: "none",
    dir: "ltr" as const,
    secondaryHeader: "",
    secondarySubtitle: "",
  })),
  customPalette: customPaletteSchema.default({}),

  // Cover & Hero copy
  monogram: z.string().max(10).default("A & A"),
  eyebrow: z.string().max(80).default("TOGETHER WITH THEIR FAMILIES"),
  headline: z.string().min(1).max(80),
  partnerOne: z.string().max(50).default(""),
  partnerOneParents: z.string().max(110).default(""),
  partnerTwo: z.string().max(50).default(""),
  partnerTwoParents: z.string().max(110).default(""),
  coverSubtitle: z.string().max(80).default("A WEDDING INVITATION"),
  coverCta: z.string().max(40).default("TAP TO OPEN"),
  invitationLine: z.string().max(220).default("request the pleasure of your company as we celebrate"),
  heroPhotoUrl: safeImageUrlSchema.default(""),

  // Primary Date & Reveal
  eventDateIso: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Use YYYY-MM-DDTHH:MM format"),
  eventDurationHours: z.number().int().min(1).max(72).default(4),
  revealTitle: z.string().max(60).default("Pull to Reveal"),
  revealSubtitle: z.string().max(100).default("Drag the silk tassel down"),
  ceremonyNote: z.string().max(120).default(""),

  // Venue & Google Maps
  venueName: z.string().min(1).max(100),
  venueAddress: z.string().max(220).default(""),
  venueArrivalNote: z.string().max(180).default(""),
  mapsUrl: safeMapUrlSchema.default(""),

  // Multi-event schedule
  eventsHeading: z.string().max(60).default("Wedding Festivities"),
  events: z.array(eventItemSchema).max(10).default([]),

  // Story Photo Gallery
  storyHeading: z.string().max(60).default("Our Story"),
  storyPhotos: z.array(storyPhotoSchema).max(6).default([]),

  // Highlight Callout (e.g., Grand Reception / Afterparty)
  highlightEyebrow: z.string().max(60).default("YOU ARE INVITED TO THE"),
  highlightTitle: z.string().max(70).default("Grand Reception"),
  highlightDate: z.string().max(80).default(""),
  highlightDetails: z.string().max(140).default(""),
  highlightDressCode: z.string().max(80).default(""),
  highlightImageUrl: safeImageUrlSchema.default(""),

  // RSVP configuration
  rsvpHeading: z.string().max(60).default("Kindly Respond"),
  rsvpPrompt: z.string().max(140).default("Will you be celebrating with us?"),
  rsvpAcceptLabel: z.string().max(48).default(""),
  rsvpDeclineLabel: z.string().max(48).default(""),
  rsvpDeadline: z.string().max(60).default(""),
  rsvpEmailFallback: z.string().max(120).default(""),
  rsvpCollectDietary: z.boolean().default(true),
  rsvpCollectShuttle: z.boolean().default(false),

  // Moderated Blessings Wall, Guest Photo Keepsake Drop, Localization & Privacy Auto-Archive
  blessingsEnabled: z.boolean().default(true),
  guestPhotosEnabled: z.boolean().default(false),
  guestLocale: z.enum(GUEST_LOCALES).default("en"),
  showLocaleSwitcher: z.boolean().default(true),
  postEventAlbumUrl: safePhotoAlbumUrlSchema.default(""),
  postEventAlbumLabel: z.string().max(70).default("Share & View Event Photos"),
  autoArchiveDays: z.union([z.literal(0), z.literal(30), z.literal(90)]).default(0),

  // Access Control (Master Invitation PIN + Creator Forgot-PIN Recovery)
  accessControl: accessControlSchema.default(() => ({
    invitePinEnabled: false,
    invitePin: "",
    invitePinHash: "",
    invitePinHint: "",
    recoveryPassphrase: "",
    recoveryHint: "",
  })),

  features: inviteFeaturesSchema.default(() => ({ ...DEFAULT_FEATURES })),
});

export type InviteConfig = z.infer<typeof inviteConfigSchema>;

export const unlockPinSchema = z.object({
  pin: z.string().trim().min(4, "Enter at least 4 characters").max(12),
});

export type UnlockPinInput = z.infer<typeof unlockPinSchema>;

export const hostVerifySchema = z.object({
  recoveryPassphrase: z.string().trim().max(80).optional(),
});

export const resetEventPinItemSchema = z.object({
  eventId: z.string().min(1).max(40),
  pinEnabled: z.boolean(),
  newPin: optionalPinSchema.optional(),
  pinHint: z.string().max(80).optional(),
});

export const resetPinsSchema = z.object({
  recoveryPassphrase: z.string().trim().max(80).optional(),
  invitePinEnabled: z.boolean().optional(),
  newInvitePin: optionalPinSchema.optional(),
  newInvitePinHint: z.string().max(100).optional(),
  newRecoveryPassphrase: z.string().trim().max(80).optional(),
  newRecoveryHint: z.string().max(80).optional(),
  eventPins: z.array(resetEventPinItemSchema).max(12).optional(),
  rotateManageToken: z.boolean().optional(),
});

export type ResetPinsInput = z.infer<typeof resetPinsSchema>;

export interface LockedInviteSummary {
  locked: true;
  slug: string;
  themeId: ThemeId;
  coverStyle: CoverStyle;
  layoutTarget: LayoutTarget;
  monogram: string;
  occasion: string;
  headline: string;
  coverSubtitle: string;
  pinHint: string;
  hasRecoveryPassphrase: boolean;
  recoveryHint: string;
  eventPinCount: number;
}

export interface HostPinOverview {
  slug: string;
  headline: string;
  occasion: string;
  invitePinEnabled: boolean;
  invitePinHint: string;
  hasRecoveryPassphrase: boolean;
  recoveryHint: string;
  pinVersion: number;
  events: Array<{
    id: string;
    title: string;
    dateLabel: string;
    pinEnabled: boolean;
    pinHint: string;
  }>;
}

export const rsvpSubmissionSchema = z.object({
  guestName: z.string().trim().min(1, "Please enter your name").max(80),
  status: z.enum(["accept", "decline"]),
  guestCount: z.number().int().min(1).max(12).default(1),
  attendingEvents: z.array(z.string().max(60)).max(10).default([]),
  dietary: z.string().trim().max(40).default(""),
  allergies: z.string().trim().max(140).default(""),
  shuttleNeeded: z.boolean().default(false),
  note: z.string().trim().max(280).default(""),
  rsvpEditToken: z.string().trim().max(120).optional(),
  website: z.string().max(100).optional(), // Honeypot field
  turnstileToken: z.string().max(2048).optional(),
});

export type RsvpSubmission = z.infer<typeof rsvpSubmissionSchema>;

export const rsvpHostPatchSchema = z.object({
  checkedIn: z.boolean().optional(),
  tableLabel: z.string().trim().max(40).optional(),
});

export type RsvpHostPatch = z.infer<typeof rsvpHostPatchSchema>;

export interface GuestPhotoRecord {
  id: string;
  slug: string;
  authorName: string;
  caption: string;
  mediaUrl: string;
  status: "pending" | "visible" | "hidden";
  createdAt: string;
}

export const blessingSubmissionSchema = z.object({
  authorName: z.string().trim().min(1, "Please enter your name").max(60),
  message: z.string().trim().min(2, "Please write a short blessing or note").max(260),
  website: z.string().max(100).optional(), // Honeypot field
});

export type BlessingSubmission = z.infer<typeof blessingSubmissionSchema>;

export interface BlessingRecord {
  id: string;
  slug: string;
  authorName: string;
  message: string;
  status: "visible" | "hidden";
  createdAt: string;
}

export interface RsvpAnalytics {
  totalResponses: number;
  acceptedResponses: number;
  declinedResponses: number;
  totalAttendingGuests: number;
  shuttleGuests: number;
  checkedInGuests: number;
  checkedInParties: number;
  tableCounts: Record<string, number>;
  eventHeadcounts: Record<string, number>;
  dietaryCounts: Record<string, number>;
}

export const abuseReportSchema = z.object({
  reason: z.enum(ABUSE_REASONS),
  details: z.string().trim().max(300).default(""),
});

export type AbuseReportInput = z.infer<typeof abuseReportSchema>;

export interface RsvpRecord {
  id: string;
  slug: string;
  guestName: string;
  status: "accept" | "decline";
  guestCount: number;
  attendingEvents: string[];
  dietary: string;
  allergies: string;
  shuttleNeeded: boolean;
  note: string;
  checkedIn: boolean;
  checkedInAt: string;
  tableLabel: string;
  createdAt: string;
  updatedAt?: string;
}

export interface PlannerViewPayload {
  slug: string;
  headline: string;
  occasion: string;
  eventDateIso: string;
  venueName: string;
  analytics: RsvpAnalytics;
  guests: Array<{
    id: string;
    guestName: string;
    guestCount: number;
    dietary: string;
    allergies: string;
    shuttleNeeded: boolean;
    tableLabel: string;
    attendingEvents: string[];
    checkedIn: boolean;
  }>;
}

export const publishInviteSchema = z.object({
  slug: z.string().max(48).optional(),
  config: inviteConfigSchema,
});

export interface PublishedInviteMeta {
  slug: string;
  shareUrl: string;
  manageToken: string;
  createdAt: string;
  updatedAt: string;
}

// =========================================================================
// Creator Profiles, Saved Preferences & Cloud Items Vault (v2.4.0)
// =========================================================================

export const creatorPreferencesSchema = z.object({
  defaultThemeId: z.enum(THEME_IDS).default("cathedral-gold"),
  defaultMusicPreset: z.enum(MUSIC_PRESETS).default("cathedral-strings"),
  defaultGuestLocale: z.enum(GUEST_LOCALES).default("en"),
  defaultHostSignature: z.string().max(110).default(""),
  defaultLocation: z.string().max(80).default(""),
  defaultPinEnabled: z.boolean().default(true),
  studioUiTheme: z.enum(["bento", "blueprint"]).default("bento"),
  favoriteTracks: z.array(z.enum(MUSIC_PRESETS)).max(60).default([]),
  bookmarkedTemplates: z.array(z.string().max(64)).max(80).default([]),
});

export type CreatorPreferences = z.infer<typeof creatorPreferencesSchema>;

export const DEFAULT_CREATOR_PREFERENCES: CreatorPreferences = {
  defaultThemeId: "cathedral-gold",
  defaultMusicPreset: "cathedral-strings",
  defaultGuestLocale: "en",
  defaultHostSignature: "",
  defaultLocation: "",
  defaultPinEnabled: true,
  studioUiTheme: "bento",
  favoriteTracks: [],
  bookmarkedTemplates: [],
};

export const profileSignupSchema = z.object({
  name: z.string().trim().min(2, "Enter your name (at least 2 characters)").max(80),
  email: z.string().trim().email("Enter a valid email address").max(140),
  password: z.string().min(8, "Password must be at least 8 characters").max(128),
  location: z.string().trim().max(80).default(""),
  avatarColor: z.string().regex(HEX_COLOR_RE).default("#2563EB"),
  preferences: creatorPreferencesSchema.partial().optional(),
  vid: z.string().max(48).optional(),
  source: z.string().max(48).optional(),
});

export const profileLoginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address").max(140),
  password: z.string().min(1, "Enter your password").max(128),
});

export const profilePreferencesPatchSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  location: z.string().trim().max(80).optional(),
  avatarColor: z.string().regex(HEX_COLOR_RE).optional(),
  preferences: creatorPreferencesSchema.partial().optional(),
});

export const profilePasswordChangeSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: z.string().min(8, "New password must be at least 8 characters").max(128),
});

export const profileSaveItemSchema = z.object({
  id: z.string().max(64).optional(),
  itemType: z.enum(["draft", "published"]).default("draft"),
  title: z.string().trim().min(1).max(90).optional(),
  slug: z.string().trim().max(48).default(""),
  shareUrl: z.string().trim().max(260).default(""),
  manageToken: z.string().trim().max(120).default(""),
  config: inviteConfigSchema,
});

export interface CreatorProfilePublic {
  email: string;
  name: string;
  location: string;
  avatarColor: string;
  preferences: CreatorPreferences;
  createdAt: string;
  updatedAt: string;
}

export interface CreatorSavedItem {
  id: string;
  itemType: "draft" | "published";
  title: string;
  occasion: string;
  themeId: ThemeId;
  slug: string;
  shareUrl: string;
  manageToken: string;
  config: InviteConfig;
  createdAt: string;
  updatedAt: string;
}

const RESERVED_SLUGS = new Set([
  "api",
  "admin",
  "studio",
  "create",
  "new",
  "edit",
  "manage",
  "health",
  "assets",
  "static",
  "media",
  "showcase",
  "rsvp",
  "rsvps",
  "report",
  "invite",
  "invites",
  "login",
  "auth",
  "verify",
  "security",
  "support",
  "gallery",
  "profile",
  "account",
]);

export function sanitizeSlug(input: string): string {
  const cleaned = input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);

  if (cleaned.length < 3 || RESERVED_SLUGS.has(cleaned)) {
    return "";
  }
  return cleaned;
}

export function escapeHtml(input: string): string {
  return input
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function escapeJsonForHtmlScript(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}
