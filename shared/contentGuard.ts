import type { BlessingSubmission, InviteConfig, RsvpSubmission } from "./schema";

export type AbuseCategory =
  | "phishing"
  | "impersonation"
  | "malicious_link"
  | "spam"
  | "unsafe_markup";

export interface ContentAuditResult {
  ok: boolean;
  riskScore: number;
  category?: AbuseCategory;
  reasons: string[];
}

const ALLOWED_MAP_HOSTS = new Set([
  "maps.google.com",
  "maps.app.goo.gl",
  "maps.apple.com",
  "openstreetmap.org",
  "www.openstreetmap.org",
  "waze.com",
  "www.waze.com",
  "ul.waze.com",
]);

/**
 * Strictly validates that a venue or event map URL points ONLY to a legitimate
 * navigation provider (Google Maps, Apple Maps, OpenStreetMap, or Waze) so
 * bad actors cannot hijack "Get Directions" as a phishing redirect.
 */
export function isAllowedMapUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return false;
    }
    const host = parsed.hostname.toLowerCase();
    if (ALLOWED_MAP_HOSTS.has(host)) {
      return true;
    }
    if ((host === "google.com" || host === "www.google.com") && parsed.pathname.startsWith("/maps")) {
      return true;
    }
    if (host === "goo.gl" && parsed.pathname.startsWith("/maps")) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

const ALLOWED_PHOTO_ALBUM_HOSTS = new Set([
  "photos.google.com",
  "photos.app.goo.gl",
  "www.icloud.com",
  "icloud.com",
  "share.icloud.com",
  "www.dropbox.com",
  "dropbox.com",
  "www.flickr.com",
  "flickr.com",
  "flic.kr",
]);

/**
 * Strictly allows verified consumer photo-sharing services for Post-Event Photo Albums
 * (Google Photos, iCloud Photos, Dropbox, Flickr, SmugMug) to prevent phishing redirects.
 */
export function isAllowedPhotoAlbumUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    if (ALLOWED_PHOTO_ALBUM_HOSTS.has(host)) return true;
    if (host.endsWith(".smugmug.com") && host.length > 13) return true;
    return false;
  } catch {
    return false;
  }
}

/**
 * Strictly allows audio URLs hosted ONLY on InviteCraft's own built-in Google Lyria
 * library or verified R2 audio uploads (blocks external tracking audio URLs).
 */
export function isAllowedAudioSource(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  if (/^\/(?:invite\/)?music\/[a-z0-9_-]+\.mp3$/i.test(trimmed)) {
    return true;
  }
  if (/^\/(?:invite\/)?api\/media\/audio\/[a-zA-Z0-9-]+\.(?:mp3|m4a)$/.test(trimmed)) {
    return true;
  }
  return false;
}

/**
 * Strictly validates that image URLs come ONLY from InviteCraft's curated local
 * showcase plates, EXIF-stripped R2 uploads, or compact inline WebP/JPEG/PNG data URIs.
 * Blocks third-party tracking pixels and SVG XSS data URIs.
 */
export function isAllowedImageSource(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  if (/^\/(?:invite\/)?showcase\/[a-z0-9_-]+\.webp$/i.test(trimmed)) {
    return true;
  }
  if (/^\/(?:invite\/)?api\/media\/(?:invites|guest-photos)\/[a-zA-Z0-9-]+\.webp$/.test(trimmed)) {
    return true;
  }
  if (/^\/(?:invite\/)?api\/media\/og\/[a-z0-9-]+\.webp$/.test(trimmed)) {
    return true;
  }
  if (trimmed.startsWith("data:image/")) {
    return (
      /^data:image\/(webp|jpeg|jpg|png);base64,[A-Za-z0-9+/=]+$/.test(trimmed) &&
      trimmed.length <= 420_000
    );
  }
  return false;
}

const IMPERSONATION_SLUG_PATTERNS: RegExp[] = [
  /(?:^|-)(?:paypal|coinbase|binance|metamask|ledger|trezor|kraken|uniswap)(?:-|$)/i,
  /(?:^|-)(?:apple-?id|icloud|microsoft|office365|google-?security|amazon-?support)(?:-|$)/i,
  /(?:^|-)(?:chase|wellsfargo|bankofamerica|citibank|hsbc|venmo|zelle|cashapp)(?:-|$)/i,
  /(?:^|-)(?:irs|usps|fedex|dhl|customs|gov-?notice|tax-?refund)(?:-|$)/i,
  /(?:^|-)(?:verify|login|signin|sign-in|password|reset|suspended|wallet|airdrop|claim|support-?desk|security-?alert)(?:-|$)/i,
];

const PHISHING_PATTERNS: Array<{ re: RegExp; reason: string; category: AbuseCategory }> = [
  {
    re: /\b(?:seed\s+phrase|recovery\s+phrase|12[-\s]?word\s+phrase|24[-\s]?word\s+phrase|private\s+key|connect\s+(?:your\s+)?wallet|claim\s+(?:your\s+)?airdrop|crypto\s+giveaway|double\s+your\s+(?:btc|eth|crypto))\b/i,
    reason: "Crypto wallet or airdrop phishing phrasing detected.",
    category: "phishing",
  },
  {
    re: /\b(?:verify\s+your\s+account|account\s+(?:has\s+been\s+)?suspended|urgent\s+action\s+required|confirm\s+your\s+identity|password\s+reset|enter\s+your\s+password|login\s+to\s+claim|click\s+here\s+to\s+verify)\b/i,
    reason: "Account-verification phishing phrasing detected.",
    category: "phishing",
  },
  {
    re: /\b(?:social\s+security\s+number|\bssn\b|credit\s+card\s+number|cvv\s+code|bank\s+routing|wire\s+transfer\s+immediately|gift\s+card\s+code|apple\s+gift\s+card|steam\s+card|western\s+union|irs\s+(?:notice|warrant)|warrant\s+for\s+your\s+arrest)\b/i,
    reason: "Financial or credential-harvesting scam phrasing detected.",
    category: "phishing",
  },
  {
    re: /\b(?:bit\.ly|tinyurl\.com|cutt\.ly|rb\.gy|is\.gd|tiny\.cc|rebrand\.ly|shorturl\.at)\b/i,
    reason: "Obfuscated URL shorteners are blocked to prevent phishing redirects.",
    category: "malicious_link",
  },
  {
    re: /<\s*(?:script|iframe|object|embed|svg|form)\b|javascript\s*:|vbscript\s*:|on(?:error|load|click|mouseover)\s*=/i,
    reason: "Active HTML/script markup is not permitted in invitation text.",
    category: "unsafe_markup",
  },
];

const FREE_TEXT_URL_RE = /\bhttps?:\/\/[^\s]+|\b\d{1,3}(?:\.\d{1,3}){3}\b/i;

function scanText(label: string, value: string, allowUrls: boolean, reasons: string[]): AbuseCategory | undefined {
  if (!value) return undefined;
  let firstCat: AbuseCategory | undefined;
  for (const rule of PHISHING_PATTERNS) {
    if (rule.re.test(value)) {
      reasons.push(`${label}: ${rule.reason}`);
      if (!firstCat) firstCat = rule.category;
    }
  }
  if (!allowUrls && FREE_TEXT_URL_RE.test(value)) {
    reasons.push(`${label}: Raw external links or IP addresses are not allowed in invitation copy (use the verified Google Maps link field for directions).`);
    if (!firstCat) firstCat = "malicious_link";
  }
  return firstCat;
}

/**
 * Audits an entire InviteConfig (+ optional custom slug) against phishing,
 * brand impersonation, malicious map redirects, tracking pixels, and XSS payloads.
 */
export function auditInviteContent(config: InviteConfig, requestedSlug?: string): ContentAuditResult {
  const reasons: string[] = [];
  let category: AbuseCategory | undefined;

  const setCat = (next?: AbuseCategory) => {
    if (next && !category) category = next;
  };

  // 1. Slug impersonation check
  if (requestedSlug) {
    for (const re of IMPERSONATION_SLUG_PATTERNS) {
      if (re.test(requestedSlug)) {
        reasons.push(`Custom link slug "${requestedSlug}" matches a restricted security/impersonation term.`);
        setCat("impersonation");
        break;
      }
    }
  }

  // 2. Strict Maps URL allowlist (primary venue + every event card)
  if (config.mapsUrl && !isAllowedMapUrl(config.mapsUrl)) {
    reasons.push("Primary Venue Maps Link must be a Google Maps, Apple Maps, OpenStreetMap, or Waze URL.");
    setCat("malicious_link");
  }

  for (const ev of config.events) {
    if (ev.mapsUrl && !isAllowedMapUrl(ev.mapsUrl)) {
      reasons.push(`Event "${ev.title}" Maps Link must be a verified Google Maps, Apple Maps, OpenStreetMap, or Waze URL.`);
      setCat("malicious_link");
    }
    if (ev.imageUrl && !isAllowedImageSource(ev.imageUrl)) {
      reasons.push(`Event "${ev.title}" image must be an uploaded WebP photo or built-in gallery plate.`);
      setCat("malicious_link");
    }
  }

  // 3. Strict image source allowlist (no third-party IP-tracking pixels)
  if (config.heroPhotoUrl && !isAllowedImageSource(config.heroPhotoUrl)) {
    reasons.push("Hero photo must be an uploaded WebP photo or built-in gallery plate.");
    setCat("malicious_link");
  }
  if (config.highlightImageUrl && !isAllowedImageSource(config.highlightImageUrl)) {
    reasons.push("Highlight banner image must be an uploaded WebP photo or built-in gallery plate.");
    setCat("malicious_link");
  }
  for (const photo of config.storyPhotos) {
    if (photo.imageUrl && !isAllowedImageSource(photo.imageUrl)) {
      reasons.push(`Story photo "${photo.caption || photo.id}" must be an uploaded WebP photo or built-in gallery plate.`);
      setCat("malicious_link");
    }
  }

  // 3b. Verified Post-Event Photo Album & Custom Audio allowlists
  if (config.postEventAlbumUrl && !isAllowedPhotoAlbumUrl(config.postEventAlbumUrl)) {
    reasons.push("Post-Event Photo Album link must be a Google Photos, iCloud, Dropbox, Flickr, or SmugMug HTTPS URL.");
    setCat("malicious_link");
  }
  if (config.customMusicUrl && !isAllowedAudioSource(config.customMusicUrl)) {
    reasons.push("Custom audio track must be uploaded directly through InviteCraft.");
    setCat("malicious_link");
  }

  // 4. Scan all text fields for phishing/scam/XSS/arbitrary external URLs
  const textFields: Array<[string, string]> = [
    ["Headline", config.headline],
    ["Eyebrow", config.eyebrow],
    ["Greeting Badge", config.greetingBadge ?? ""],
    ["Ritual Prompt", config.ritualPrompt ?? ""],
    ["Bilingual Header", config.bilingual?.secondaryHeader ?? ""],
    ["Bilingual Subtitle", config.bilingual?.secondarySubtitle ?? ""],
    ["Partner / Host 1", config.partnerOne],
    ["Partner 1 Subtitle", config.partnerOneParents],
    ["Partner / Host 2", config.partnerTwo],
    ["Partner 2 Subtitle", config.partnerTwoParents],
    ["Cover Subtitle", config.coverSubtitle],
    ["Cover CTA", config.coverCta],
    ["Invitation Message", config.invitationLine],
    ["Ceremony Note", config.ceremonyNote],
    ["Venue Name", config.venueName],
    ["Venue Address", config.venueAddress],
    ["Parking / Arrival Note", config.venueArrivalNote],
    ["Highlight Title", config.highlightTitle],
    ["Highlight Details", config.highlightDetails],
    ["Post-Event Album Label", config.postEventAlbumLabel ?? ""],
    ["RSVP Prompt", config.rsvpPrompt],
    ["Invitation PIN Hint", config.accessControl?.invitePinHint ?? ""],
    ["Recovery Hint", config.accessControl?.recoveryHint ?? ""],
  ];

  for (const [label, value] of textFields) {
    setCat(scanText(label, value, false, reasons));
  }

  for (const ev of config.events) {
    setCat(
      scanText(
        `Event "${ev.title}"`,
        `${ev.title} ${ev.venue} ${ev.dressCode} ${ev.pinHint ?? ""}`,
        false,
        reasons
      )
    );
  }
  for (const photo of config.storyPhotos) {
    setCat(scanText("Photo Caption", `${photo.caption} ${photo.subtitle}`, false, reasons));
  }

  const uniqueReasons = Array.from(new Set(reasons));
  return {
    ok: uniqueReasons.length === 0,
    riskScore: Math.min(100, uniqueReasons.length * 35),
    category,
    reasons: uniqueReasons,
  };
}

/**
 * Audits guest RSVP submissions to stop link-spam or phishing notes targeting hosts.
 */
export function auditRsvpContent(submission: RsvpSubmission): ContentAuditResult {
  const reasons: string[] = [];
  let category: AbuseCategory | undefined;
  const c1 = scanText("Guest Name", submission.guestName, false, reasons);
  if (c1) category = c1;
  const c2 = scanText("RSVP Note", submission.note, false, reasons);
  if (c2 && !category) category = c2;
  const c3 = scanText("Dietary / Allergies", `${submission.dietary ?? ""} ${submission.allergies ?? ""}`, false, reasons);
  if (c3 && !category) category = c3;
  return {
    ok: reasons.length === 0,
    riskScore: Math.min(100, reasons.length * 40),
    category,
    reasons,
  };
}

/**
 * Audits guestbook / blessings wall entries to stop spam, phishing links, or XSS.
 */
export function auditBlessingContent(submission: BlessingSubmission): ContentAuditResult {
  const reasons: string[] = [];
  let category: AbuseCategory | undefined;
  const c1 = scanText("Author Name", submission.authorName, false, reasons);
  if (c1) category = c1;
  const c2 = scanText("Blessing Message", submission.message, false, reasons);
  if (c2 && !category) category = c2;
  return {
    ok: reasons.length === 0,
    riskScore: Math.min(100, reasons.length * 40),
    category,
    reasons,
  };
}

/**
 * Audits guest-uploaded keepsake photo author names & captions against spam/phishing/XSS.
 */
export function auditGuestPhotoCaption(authorName: string, caption: string): ContentAuditResult {
  const reasons: string[] = [];
  let category: AbuseCategory | undefined;
  const c1 = scanText("Photo Author", authorName, false, reasons);
  if (c1) category = c1;
  if (caption.trim()) {
    const c2 = scanText("Photo Caption", caption, false, reasons);
    if (c2 && !category) category = c2;
  }
  return {
    ok: reasons.length === 0,
    riskScore: Math.min(100, reasons.length * 40),
    category,
    reasons,
  };
}
