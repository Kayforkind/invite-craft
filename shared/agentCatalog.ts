import { z } from "zod";
import { BILINGUAL_PRESETS, findBilingualPreset } from "./bilingualPresets";
import { auditInviteContent } from "./contentGuard";
import {
  CARD_FORMAT_IDS,
  CARD_FORMAT_META,
  COVER_TRANSITION_IDS,
  COVER_TRANSITION_META,
  MOTION_STYLE_IDS,
  MOTION_STYLE_META,
  RITUAL_META,
  RITUAL_TYPE_IDS,
} from "./culturalConfig";
import { LYRIA_TRACKS } from "./musicCatalog";
import {
  GUEST_LOCALES,
  inviteConfigSchema,
  LAYOUT_TARGETS,
  MUSIC_PRESETS,
  PIN_CODE_RE,
  THEME_IDS,
  type InviteConfig,
} from "./schema";
import { SHOWCASE_EXAMPLES } from "./showcaseCatalog";
import { clonePreset, THEMES } from "./themes";
import { encodeConfigToHash } from "./urlCodec";

export const AGENT_API_VERSION = "2.4.0";

export function inferTemplateForConfig(config: InviteConfig): {
  id: string;
  title: string;
  occasion: string;
} {
  const summaries = getAllTemplateSummaries();
  const exact =
    summaries.find(
      (t) =>
        t.ritualType === config.ritualType &&
        t.themeId === config.themeId &&
        t.coverStyle === config.coverStyle
    ) ??
    summaries.find(
      (t) => t.ritualType === config.ritualType && t.themeId === config.themeId
    ) ??
    summaries.find((t) => t.themeId === config.themeId) ??
    summaries[0]!;
  return { id: exact.id, title: exact.title, occasion: exact.occasion };
}

export interface AgentTemplateSummary {
  id: string;
  title: string;
  occasion: string;
  category: string;
  badge: string;
  themeId: string;
  coverStyle: string;
  cardFormat: string;
  ritualType: string;
  motionStyle: string;
  musicPreset: string;
  bilingualPresetId: string;
  previewImage: string;
  studioDeepLinkPath: string;
  galleryDeepLinkPath: string;
}

export interface AgentCatalogResponse {
  service: "invite-craft";
  version: string;
  baseUrl: string;
  endpoints: {
    studio: string;
    gallery: string;
    mcp: string;
    llmsTxt: string;
    openapi: string;
    catalog: string;
    publish: string;
  };
  counts: {
    templates: number;
    themes: number;
    coverTransitions: number;
    cardFormats: number;
    rituals: number;
    motionStyles: number;
    bilingualPresets: number;
    musicTracks: number;
  };
  templates: AgentTemplateSummary[];
  themes: Array<{
    id: string;
    name: string;
    tagline: string;
    bestFor: string;
    defaultCover: string;
    defaultMusic: string;
  }>;
  coverTransitions: typeof COVER_TRANSITION_META;
  cardFormats: typeof CARD_FORMAT_META;
  rituals: typeof RITUAL_META;
  motionStyles: typeof MOTION_STYLE_META;
  bilingualPresets: Array<{
    id: string;
    label: string;
    scriptName: string;
    dir: "ltr" | "rtl";
    header: string;
  }>;
  musicTracks: typeof LYRIA_TRACKS;
}

let cachedTemplateSummaries: AgentTemplateSummary[] | null = null;

function getAllTemplateSummaries(): AgentTemplateSummary[] {
  if (cachedTemplateSummaries) return cachedTemplateSummaries;
  cachedTemplateSummaries = SHOWCASE_EXAMPLES.map((ex) => {
    const cfg = ex.buildConfig();
    return {
      id: ex.id,
      title: ex.title,
      occasion: ex.occasion,
      category: ex.category,
      badge: ex.badge,
      themeId: ex.themeId,
      coverStyle: cfg.coverStyle,
      cardFormat: cfg.cardFormat,
      ritualType: cfg.ritualType,
      motionStyle: cfg.motionStyle,
      musicPreset: cfg.musicPreset,
      bilingualPresetId: cfg.bilingual?.presetId ?? "none",
      previewImage: ex.previewImage,
      studioDeepLinkPath: `/?template=${ex.id}`,
      galleryDeepLinkPath: `/gallery?template=${ex.id}`,
    };
  });
  return cachedTemplateSummaries;
}

export function getAgentTemplateSummaries(options?: {
  category?: string;
  query?: string;
  limit?: number;
}): AgentTemplateSummary[] {
  const catFilter = (options?.category ?? "").trim().toLowerCase();
  const qFilter = (options?.query ?? "").trim().toLowerCase();
  const maxTemplates = SHOWCASE_EXAMPLES.length;
  const limit = Math.max(1, Math.min(maxTemplates, options?.limit ?? maxTemplates));

  const mapped = getAllTemplateSummaries();

  const filtered = mapped.filter((item) => {
    if (catFilter && catFilter !== "all" && !item.category.toLowerCase().includes(catFilter)) {
      return false;
    }
    if (qFilter) {
      const hay = `${item.id} ${item.title} ${item.occasion} ${item.category} ${item.badge} ${item.coverStyle} ${item.ritualType} ${item.motionStyle} ${item.bilingualPresetId}`.toLowerCase();
      const tokens = qFilter.split(/\s+/).filter(Boolean);
      if (!tokens.every((t) => hay.includes(t))) {
        return false;
      }
    }
    return true;
  });

  return filtered.slice(0, limit);
}

export function buildAgentCatalogPayload(
  baseUrl: string,
  options?: { category?: string; query?: string; limit?: number }
): AgentCatalogResponse {
  const cleanBase = baseUrl.replace(/\/+$/, "");
  const templates = getAgentTemplateSummaries(options);

  const themeList = Object.values(THEMES);
  return {
    service: "invite-craft",
    version: AGENT_API_VERSION,
    baseUrl: cleanBase,
    endpoints: {
      studio: `${cleanBase}/`,
      gallery: `${cleanBase}/gallery`,
      mcp: `${cleanBase}/mcp`,
      llmsTxt: `${cleanBase}/llms.txt`,
      openapi: `${cleanBase}/api/openapi.json`,
      catalog: `${cleanBase}/api/catalog`,
      publish: `${cleanBase}/api/invites`,
    },
    counts: {
      templates: SHOWCASE_EXAMPLES.length,
      themes: themeList.length,
      coverTransitions: COVER_TRANSITION_META.length,
      cardFormats: CARD_FORMAT_META.length,
      rituals: RITUAL_META.length,
      motionStyles: MOTION_STYLE_META.length,
      bilingualPresets: BILINGUAL_PRESETS.length,
      musicTracks: LYRIA_TRACKS.length,
    },
    templates,
    themes: themeList.map((t) => ({
      id: t.id,
      name: t.name,
      tagline: t.tagline,
      bestFor: t.bestFor,
      defaultCover: t.defaultCover,
      defaultMusic: t.defaultMusic,
    })),
    coverTransitions: COVER_TRANSITION_META,
    cardFormats: CARD_FORMAT_META,
    rituals: RITUAL_META,
    motionStyles: MOTION_STYLE_META,
    bilingualPresets: BILINGUAL_PRESETS.map((b) => ({
      id: b.id,
      label: b.label,
      scriptName: b.scriptName,
      dir: b.dir,
      header: b.header,
    })),
    musicTracks: LYRIA_TRACKS,
  };
}

export const agentEventDraftSchema = z.object({
  title: z.string().trim().min(1).max(60),
  date_label: z.string().trim().min(1).max(60),
  time_label: z.string().trim().max(40).optional(),
  venue: z.string().trim().max(100).optional(),
  maps_url: z.string().trim().max(500).optional(),
  dress_code: z.string().trim().max(70).optional(),
  pin: z
    .string()
    .trim()
    .max(12)
    .refine((v) => v === "" || PIN_CODE_RE.test(v), "Event PIN must be 4-12 alphanumeric characters")
    .optional(),
  pin_hint: z.string().trim().max(80).optional(),
});

export const agentInviteBriefSchema = z.object({
  template_id: z.string().trim().max(64).optional(),
  headline: z.string().trim().min(2).max(80),
  occasion: z.string().trim().min(2).max(40).optional(),
  event_date_iso: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/, "Use YYYY-MM-DD or YYYY-MM-DDTHH:MM")
    .optional(),
  venue_name: z.string().trim().min(2).max(100).optional(),
  venue_address: z.string().trim().max(220).optional(),
  maps_url: z.string().trim().max(600).optional(),
  invitation_line: z.string().trim().max(220).optional(),
  monogram: z.string().trim().max(10).optional(),
  ceremony_note: z.string().trim().max(120).optional(),
  theme_id: z.enum(THEME_IDS).optional(),
  cover_style: z.enum(COVER_TRANSITION_IDS).optional(),
  card_format: z.enum(CARD_FORMAT_IDS).optional(),
  ritual_type: z.enum(RITUAL_TYPE_IDS).optional(),
  motion_style: z.enum(MOTION_STYLE_IDS).optional(),
  music_preset: z.enum(MUSIC_PRESETS).optional(),
  bilingual_preset_id: z.string().trim().max(40).optional(),
  guest_locale: z.enum(GUEST_LOCALES).optional(),
  guest_photos_enabled: z.boolean().optional(),
  layout_target: z.enum(LAYOUT_TARGETS).optional(),
  invite_pin: z
    .string()
    .trim()
    .max(12)
    .refine((v) => v === "" || PIN_CODE_RE.test(v), "Invitation PIN must be 4-12 alphanumeric characters")
    .optional(),
  invite_pin_hint: z.string().trim().max(100).optional(),
  recovery_passphrase: z.string().trim().max(80).optional(),
  recovery_hint: z.string().trim().max(80).optional(),
  auto_archive_days: z.union([z.literal(0), z.literal(30), z.literal(90)]).optional(),
  events: z.array(agentEventDraftSchema).max(6).optional(),
});

export type AgentInviteBrief = z.infer<typeof agentInviteBriefSchema>;

function matchTemplateFromBrief(brief: AgentInviteBrief): (typeof SHOWCASE_EXAMPLES)[number] | null {
  if (brief.template_id) {
    const exact = SHOWCASE_EXAMPLES.find((e) => e.id === brief.template_id);
    if (exact) return exact;
  }

  const queryText = `${brief.template_id ?? ""} ${brief.occasion ?? ""} ${brief.headline}`.toLowerCase();
  const keywordMap: Array<[RegExp, string]> = [
    [/ramadan|iftar|suhoor/, "ramadan-iftar-majlis"],
    [/\beid\b/, "eid-mubarak-feast"],
    [/nikah|walima/, "emerald-nikah-walima"],
    [/mehndi|qawwali/, "mehndi-qawwali-night"],
    [/aqiqah/, "islamic-aqiqah-bismillah"],
    [/hanukkah|chanukah|menorah/, "hanukkah-festival-lights"],
    [/passover|seder/, "passover-grand-seder"],
    [/bar\s*mitzvah/, "bar-mitzvah-gala"],
    [/bat\s*mitzvah/, "bat-mitzvah-starlight"],
    [/chuppah|jewish/, "jewish-chuppah-wedding"],
    [/orthodox|stefana|greek/, "orthodox-crowning-wedding"],
    [/baptism|christening/, "christian-baptism-christening"],
    [/communion/, "first-holy-communion"],
    [/christmas/, "christmas-candlelight-eve"],
    [/easter/, "easter-sunrise-celebration"],
    [/diwali/, "diwali-lakshmi-puja"],
    [/sikh|anand\s*karaj|gurdwara/, "sikh-anand-karaj"],
    [/sangeet/, "udaipur-sangeet-weekend"],
    [/south\s*indian|muhurtham/, "south-indian-muhurtham"],
    [/hindu|vivah|mandap|jaipur/, "royal-jaipur-wedding"],
    [/shinto|kyoto/, "shinto-shrine-wedding"],
    [/buddhist|vesak|lotus/, "buddhist-vesak-blessing"],
    [/persian|sofreh|nowruz/, "persian-sofreh-aghd"],
    [/jain/, "jain-sacred-blessing"],
    [/parsi|zoroastrian|lagna|navjote/, "zoroastrian-parsi-lagna"],
    [/chinese|tea\s*ceremony/, "chinese-tea-ceremony-wedding"],
    [/korean|hanok|paebaek/, "korean-paebaek-wedding"],
    [/santorini|caldera/, "santorini-caldera-wedding"],
    [/lake\s*como|villa/, "lake-como-villa-wedding"],
    [/chateau|french/, "french-chateau-wedding"],
    [/owambe|nigerian/, "nigerian-royal-owambe"],
    [/quince/, "quinceanera-hacienda-gala"],
    [/baby\s*shower/, "conservatory-baby-shower"],
    [/graduat|honors/, "graduation-honors-dinner"],
    [/anniversary|tuscan/, "tuscan-silver-anniversary"],
    [/jubilee/, "golden-estate-jubilee"],
    [/memorial|celebration\s*of\s*life/, "celebration-of-life-memorial"],
    [/summit|conference|charity|museum|2030|future|futuristic|hologram/, "charity-summit-gala"],
    [/gala|black[- ]tie|manhattan|30th|birthday/, "manhattan-30th-gala"],
  ];

  for (const [pattern, id] of keywordMap) {
    if (pattern.test(queryText)) {
      const hit = SHOWCASE_EXAMPLES.find((e) => e.id === id);
      if (hit) return hit;
    }
  }

  return SHOWCASE_EXAMPLES[0] ?? null;
}

export type BuildDraftResult =
  | {
      ok: true;
      templateUsed: string;
      config: InviteConfig;
      previewUrl: string;
      hashBytes: number;
    }
  | {
      ok: false;
      error: string;
      reasons?: string[];
    };

export function buildInviteDraftFromBrief(
  rawBrief: unknown,
  baseUrl: string
): BuildDraftResult {
  const parsedBrief = agentInviteBriefSchema.safeParse(rawBrief);
  if (!parsedBrief.success) {
    return {
      ok: false,
      error: "Invalid invitation brief parameters.",
      reasons: parsedBrief.error.issues.map((i) => `${i.path.join(".") || "input"}: ${i.message}`),
    };
  }

  const brief = parsedBrief.data;
  const matched = matchTemplateFromBrief(brief);
  const baseConfig: InviteConfig = matched
    ? matched.buildConfig()
    : clonePreset(brief.theme_id ?? "cathedral-gold");

  const next: InviteConfig = {
    ...baseConfig,
    headline: brief.headline,
    occasion: brief.occasion ?? baseConfig.occasion,
    eventDateIso: brief.event_date_iso
      ? brief.event_date_iso.includes("T")
        ? brief.event_date_iso
        : `${brief.event_date_iso}T18:00`
      : baseConfig.eventDateIso,
    venueName: brief.venue_name ?? baseConfig.venueName,
    venueAddress: brief.venue_address ?? baseConfig.venueAddress,
    mapsUrl: brief.maps_url ?? baseConfig.mapsUrl,
    invitationLine: brief.invitation_line ?? baseConfig.invitationLine,
    monogram: brief.monogram ?? baseConfig.monogram,
    ceremonyNote: brief.ceremony_note ?? baseConfig.ceremonyNote,
    themeId: brief.theme_id ?? baseConfig.themeId,
    coverStyle: brief.cover_style ?? baseConfig.coverStyle,
    cardFormat: brief.card_format ?? baseConfig.cardFormat,
    ritualType: brief.ritual_type ?? baseConfig.ritualType,
    motionStyle: brief.motion_style ?? baseConfig.motionStyle,
    musicPreset: brief.music_preset ?? baseConfig.musicPreset,
    guestLocale: brief.guest_locale ?? baseConfig.guestLocale,
    guestPhotosEnabled: brief.guest_photos_enabled ?? baseConfig.guestPhotosEnabled,
    layoutTarget: brief.layout_target ?? baseConfig.layoutTarget,
    autoArchiveDays: brief.auto_archive_days ?? baseConfig.autoArchiveDays,
  };

  if (brief.bilingual_preset_id) {
    if (brief.bilingual_preset_id === "none") {
      next.bilingual = {
        enabled: false,
        presetId: "none",
        dir: "ltr",
        secondaryHeader: "",
        secondarySubtitle: "",
      };
    } else {
      const preset = findBilingualPreset(brief.bilingual_preset_id);
      if (preset && preset.id !== "none") {
        next.bilingual = {
          enabled: true,
          presetId: preset.id,
          dir: preset.dir,
          secondaryHeader: preset.header,
          secondarySubtitle: preset.subtitle,
        };
      }
    }
  }

  if (typeof brief.invite_pin === "string") {
    const cleanPin = brief.invite_pin.trim();
    next.accessControl = {
      ...next.accessControl,
      invitePinEnabled: cleanPin.length >= 4,
      invitePin: cleanPin,
      invitePinHash: "",
      invitePinHint:
        brief.invite_pin_hint ??
        (cleanPin ? next.accessControl.invitePinHint || "Ask the host for the invitation PIN" : ""),
      recoveryPassphrase: brief.recovery_passphrase ?? next.accessControl.recoveryPassphrase,
      recoveryHint: brief.recovery_hint ?? next.accessControl.recoveryHint,
    };
  } else if (brief.recovery_passphrase) {
    next.accessControl = {
      ...next.accessControl,
      recoveryPassphrase: brief.recovery_passphrase,
      recoveryHint: brief.recovery_hint ?? next.accessControl.recoveryHint,
    };
  }

  if (brief.events && brief.events.length > 0) {
    const fallbackEvent = baseConfig.events[0];
    next.events = brief.events.map((ev, idx) => {
      const templateEv = baseConfig.events[idx] ?? fallbackEvent;
      const cleanPin = (ev.pin ?? "").trim();
      return {
        id: `event-${idx + 1}`,
        title: ev.title,
        dateLabel: ev.date_label,
        timeLabel: ev.time_label ?? templateEv?.timeLabel ?? "",
        venue: ev.venue ?? next.venueName,
        mapsUrl: ev.maps_url ?? next.mapsUrl,
        imageUrl: templateEv?.imageUrl ?? baseConfig.heroPhotoUrl,
        dressCode: ev.dress_code ?? templateEv?.dressCode ?? "Festive Formal",
        dressColor: templateEv?.dressColor ?? "#D4AF37",
        cardBg: templateEv?.cardBg ?? "#FAF6EE",
        cardInk: templateEv?.cardInk ?? "#1E293B",
        icon: templateEv?.icon ?? "sparkles",
        pinEnabled: cleanPin.length >= 4,
        pin: cleanPin,
        pinHash: "",
        pinHint: ev.pin_hint ?? (cleanPin ? "Ask the host for this event's PIN" : ""),
      };
    });
  } else if (brief.venue_name || brief.maps_url) {
    // Keep template events aligned with the newly supplied venue/map if caller didn't override events
    next.events = next.events.map((ev) => ({
      ...ev,
      venue: brief.venue_name ? `${brief.venue_name}` : ev.venue,
      mapsUrl: brief.maps_url ?? ev.mapsUrl,
    }));
  }

  const schemaCheck = inviteConfigSchema.safeParse(next);
  if (!schemaCheck.success) {
    return {
      ok: false,
      error: "Constructed invitation failed schema validation.",
      reasons: schemaCheck.error.issues.map((i) => `${i.path.join(".") || "config"}: ${i.message}`),
    };
  }

  const safetyAudit = auditInviteContent(schemaCheck.data, schemaCheck.data.headline);
  if (!safetyAudit.ok) {
    return {
      ok: false,
      error: "Blocked by InviteCraft Anti-Phishing & Safety Filter.",
      reasons: safetyAudit.reasons,
    };
  }

  const cleanBase = baseUrl.replace(/\/+$/, "");
  const encoded = encodeConfigToHash(schemaCheck.data);
  const previewUrl = `${cleanBase}/${encoded.hash}`;

  return {
    ok: true,
    templateUsed: matched?.id ?? brief.theme_id ?? "cathedral-gold",
    config: schemaCheck.data,
    previewUrl,
    hashBytes: encoded.byteLength,
  };
}

export const agentInvitePatchSchema = z.object({
  headline: z.string().trim().min(2).max(80).optional(),
  occasion: z.string().trim().min(2).max(40).optional(),
  event_date_iso: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/, "Use YYYY-MM-DD or YYYY-MM-DDTHH:MM")
    .optional(),
  venue_name: z.string().trim().min(2).max(100).optional(),
  venue_address: z.string().trim().max(220).optional(),
  maps_url: z.string().trim().max(600).optional(),
  invitation_line: z.string().trim().max(220).optional(),
  monogram: z.string().trim().max(10).optional(),
  ceremony_note: z.string().trim().max(120).optional(),
  theme_id: z.enum(THEME_IDS).optional(),
  cover_style: z.enum(COVER_TRANSITION_IDS).optional(),
  card_format: z.enum(CARD_FORMAT_IDS).optional(),
  ritual_type: z.enum(RITUAL_TYPE_IDS).optional(),
  motion_style: z.enum(MOTION_STYLE_IDS).optional(),
  music_preset: z.enum(MUSIC_PRESETS).optional(),
  bilingual_preset_id: z.string().trim().max(40).optional(),
  guest_locale: z.enum(GUEST_LOCALES).optional(),
  guest_photos_enabled: z.boolean().optional(),
  layout_target: z.enum(LAYOUT_TARGETS).optional(),
  auto_archive_days: z.union([z.literal(0), z.literal(30), z.literal(90)]).optional(),
  events: z.array(agentEventDraftSchema).max(6).optional(),
});

export type ApplyPatchResult =
  | {
      ok: true;
      config: InviteConfig;
      changedFields: string[];
    }
  | {
      ok: false;
      error: string;
      reasons?: string[];
    };

export function applyBriefPatchToConfig(
  existing: InviteConfig,
  rawPatch: unknown
): ApplyPatchResult {
  const parsedPatch = agentInvitePatchSchema.safeParse(rawPatch);
  if (!parsedPatch.success) {
    return {
      ok: false,
      error: "Invalid invitation update parameters.",
      reasons: parsedPatch.error.issues.map((i) => `${i.path.join(".") || "input"}: ${i.message}`),
    };
  }

  const patch = parsedPatch.data;
  const changedFields: string[] = [];
  const next: InviteConfig = {
    ...existing,
    events: existing.events.map((ev) => ({ ...ev })),
    storyPhotos: existing.storyPhotos.map((p) => ({ ...p })),
    accessControl: { ...existing.accessControl },
    bilingual: { ...existing.bilingual },
  };

  if (patch.headline !== undefined) {
    next.headline = patch.headline;
    changedFields.push("headline");
  }
  if (patch.occasion !== undefined) {
    next.occasion = patch.occasion;
    changedFields.push("occasion");
  }
  if (patch.event_date_iso !== undefined) {
    next.eventDateIso = patch.event_date_iso.includes("T")
      ? patch.event_date_iso
      : `${patch.event_date_iso}T18:00`;
    changedFields.push("event_date_iso");
  }
  if (patch.venue_name !== undefined) {
    next.venueName = patch.venue_name;
    changedFields.push("venue_name");
  }
  if (patch.venue_address !== undefined) {
    next.venueAddress = patch.venue_address;
    changedFields.push("venue_address");
  }
  if (patch.maps_url !== undefined) {
    next.mapsUrl = patch.maps_url;
    changedFields.push("maps_url");
  }
  if (patch.invitation_line !== undefined) {
    next.invitationLine = patch.invitation_line;
    changedFields.push("invitation_line");
  }
  if (patch.monogram !== undefined) {
    next.monogram = patch.monogram;
    changedFields.push("monogram");
  }
  if (patch.ceremony_note !== undefined) {
    next.ceremonyNote = patch.ceremony_note;
    changedFields.push("ceremony_note");
  }
  if (patch.theme_id !== undefined) {
    next.themeId = patch.theme_id;
    changedFields.push("theme_id");
  }
  if (patch.cover_style !== undefined) {
    next.coverStyle = patch.cover_style;
    changedFields.push("cover_style");
  }
  if (patch.card_format !== undefined) {
    next.cardFormat = patch.card_format;
    changedFields.push("card_format");
  }
  if (patch.ritual_type !== undefined) {
    next.ritualType = patch.ritual_type;
    changedFields.push("ritual_type");
  }
  if (patch.motion_style !== undefined) {
    next.motionStyle = patch.motion_style;
    changedFields.push("motion_style");
  }
  if (patch.music_preset !== undefined) {
    next.musicPreset = patch.music_preset;
    changedFields.push("music_preset");
  }
  if (patch.guest_locale !== undefined) {
    next.guestLocale = patch.guest_locale;
    changedFields.push("guest_locale");
  }
  if (patch.guest_photos_enabled !== undefined) {
    next.guestPhotosEnabled = patch.guest_photos_enabled;
    changedFields.push("guest_photos_enabled");
  }
  if (patch.layout_target !== undefined) {
    next.layoutTarget = patch.layout_target;
    changedFields.push("layout_target");
  }
  if (patch.auto_archive_days !== undefined) {
    next.autoArchiveDays = patch.auto_archive_days;
    changedFields.push("auto_archive_days");
  }

  if (patch.bilingual_preset_id !== undefined) {
    changedFields.push("bilingual_preset_id");
    if (patch.bilingual_preset_id === "none") {
      next.bilingual = {
        enabled: false,
        presetId: "none",
        dir: "ltr",
        secondaryHeader: "",
        secondarySubtitle: "",
      };
    } else {
      const preset = findBilingualPreset(patch.bilingual_preset_id);
      if (preset && preset.id !== "none") {
        next.bilingual = {
          enabled: true,
          presetId: preset.id,
          dir: preset.dir,
          secondaryHeader: preset.header,
          secondarySubtitle: preset.subtitle,
        };
      }
    }
  }

  if (patch.events !== undefined) {
    changedFields.push("events");
    const fallbackEvent = existing.events[0];
    next.events = patch.events.map((ev, idx) => {
      const prevEv = existing.events[idx] ?? fallbackEvent;
      const cleanPin = (ev.pin ?? "").trim();
      return {
        id: prevEv?.id ?? `event-${idx + 1}`,
        title: ev.title,
        dateLabel: ev.date_label,
        timeLabel: ev.time_label ?? prevEv?.timeLabel ?? "",
        venue: ev.venue ?? next.venueName,
        mapsUrl: ev.maps_url ?? next.mapsUrl,
        imageUrl: prevEv?.imageUrl ?? existing.heroPhotoUrl,
        dressCode: ev.dress_code ?? prevEv?.dressCode ?? "Festive Formal",
        dressColor: prevEv?.dressColor ?? "#D4AF37",
        cardBg: prevEv?.cardBg ?? "#FAF6EE",
        cardInk: prevEv?.cardInk ?? "#1E293B",
        icon: prevEv?.icon ?? "sparkles",
        pinEnabled: cleanPin.length >= 4 ? true : Boolean(prevEv?.pinEnabled && ev.pin === undefined),
        pin: cleanPin,
        pinHash: "",
        pinHint: ev.pin_hint ?? prevEv?.pinHint ?? (cleanPin ? "Ask the host for this event's PIN" : ""),
      };
    });
  }

  if (changedFields.length === 0) {
    return {
      ok: false,
      error: "Provide at least one field to update (e.g. headline, event_date_iso, venue_name, venue_address, maps_url, music_preset, or events).",
    };
  }

  const schemaCheck = inviteConfigSchema.safeParse(next);
  if (!schemaCheck.success) {
    return {
      ok: false,
      error: "Updated invitation failed schema validation.",
      reasons: schemaCheck.error.issues.map((i) => `${i.path.join(".") || "config"}: ${i.message}`),
    };
  }

  const safetyAudit = auditInviteContent(schemaCheck.data, schemaCheck.data.headline);
  if (!safetyAudit.ok) {
    return {
      ok: false,
      error: "Update blocked by InviteCraft Anti-Phishing & Safety Filter.",
      reasons: safetyAudit.reasons,
    };
  }

  return {
    ok: true,
    config: schemaCheck.data,
    changedFields,
  };
}
