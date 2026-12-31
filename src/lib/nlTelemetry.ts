import { apiUrl } from "./apiBase";

const INSIGHTS_TELEMETRY_URL = "https://insights.navigatorslab.com/api/telemetry";
const VID_STORAGE_KEY = "nl_invite_vid_v1";
const REG_USER_STORAGE_KEY = "nl_registered_user_v1";

export type NlTelemetryEventType =
  | "pageview"
  | "dwell"
  | "click"
  | "audio"
  | "share"
  | "reaction"
  | "signup"
  | "gate_voluntary"
  | "gate_required"
  | "gate_converted";

export interface RegisteredUserInfo {
  email: string;
  name: string;
  location?: string;
  role: "creator" | "viewer";
  registeredAt: string;
}

function readCookie(name: string): string {
  if (typeof document === "undefined") return "";
  const prefix = `${name}=`;
  for (const part of document.cookie.split(";")) {
    const trimmed = part.trim();
    if (trimmed.startsWith(prefix)) {
      return decodeURIComponent(trimmed.slice(prefix.length));
    }
  }
  return "";
}

export function getOrCreateVisitorId(): string {
  if (typeof window === "undefined") return "";
  const cookieVid = readCookie("ni_vid");
  if (cookieVid && /^[a-zA-Z0-9_-]{8,48}$/.test(cookieVid)) {
    return cookieVid;
  }
  try {
    const existing = localStorage.getItem(VID_STORAGE_KEY);
    if (existing && /^[a-zA-Z0-9_-]{8,48}$/.test(existing)) {
      return existing;
    }
    const fresh = `inv_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(VID_STORAGE_KEY, fresh);
    return fresh;
  } catch {
    return "";
  }
}

/**
 * Checks NavigatorsLab's cross-subdomain unlock cookie (`ni_reader=1`) OR
 * locally cached registration so users already signed into any NavigatorsLab
 * hub unlock InviteCraft generation immediately with zero repeat prompts.
 */
export function isNlRegistered(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get("qa_unregistered") === "1") return false;
  } catch {
    // ignore
  }
  if (readCookie("ni_reader") === "1") return true;
  try {
    const raw = localStorage.getItem(REG_USER_STORAGE_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as Partial<RegisteredUserInfo>;
    return Boolean(parsed?.email && parsed.email.includes("@"));
  } catch {
    return false;
  }
}

export function getRegisteredUser(): RegisteredUserInfo | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(REG_USER_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as RegisteredUserInfo;
      if (parsed?.email) return parsed;
    }
  } catch {
    // ignore
  }
  if (readCookie("ni_reader") === "1") {
    const hint = readCookie("ni_user_hint");
    return {
      email: "member@navigatorslab.com",
      name: hint || "NavigatorsLab Member",
      role: "creator",
      registeredAt: new Date().toISOString(),
    };
  }
  return null;
}

export function saveLocalRegistration(info: RegisteredUserInfo): void {
  try {
    localStorage.setItem(REG_USER_STORAGE_KEY, JSON.stringify(info));
  } catch {
    // ignore quota errors
  }
}

function detectDevice(): "mobile" | "tablet" | "desktop" {
  if (typeof window === "undefined") return "desktop";
  const w = window.innerWidth;
  if (w < 640) return "mobile";
  if (w < 1024) return "tablet";
  return "desktop";
}

function isProdNavigatorsHost(): boolean {
  if (typeof window === "undefined") return false;
  const h = window.location.hostname.toLowerCase();
  return h === "navigatorslab.com" || h.endsWith(".navigatorslab.com");
}

interface PendingEvent {
  type: NlTelemetryEventType;
  path: string;
  title: string;
  section?: string;
  target?: string;
  dwellSec?: number;
  scrollPct?: number;
  slug?: string;
}

let queue: PendingEvent[] = [];
let flushTimer: number | null = null;
let heartbeatTimer: number | null = null;
let maxScrollPct = 0;

function flushTelemetry(): void {
  if (flushTimer !== null) {
    window.clearTimeout(flushTimer);
    flushTimer = null;
  }
  if (queue.length === 0 || typeof window === "undefined") return;
  const batch = queue.splice(0, 15);
  const vid = getOrCreateVisitorId();
  const device = detectDevice();
  const referrer = typeof document !== "undefined" ? document.referrer.slice(0, 260) : "";

  // 1. Send to central NavigatorsLab Admin Telemetry (navigatorslab.com/admin Live Users & Activity!)
  if (isProdNavigatorsHost()) {
    const centralPayload = JSON.stringify({
      type: "batch",
      vid,
      device,
      referrer,
      events: batch.map((ev) => ({
        type: ev.type,
        path: ev.path,
        title: ev.title,
        section: ev.section || "invite-craft",
        target: ev.target,
        dwellSec: ev.dwellSec,
        scrollPct: ev.scrollPct,
      })),
    });
    fetch(INSIGHTS_TELEMETRY_URL, {
      method: "POST",
      mode: "cors",
      credentials: "include",
      keepalive: true,
      headers: { "Content-Type": "application/json" },
      body: centralPayload,
    }).catch(() => undefined);
  }

  // 2. Also record granular InviteCraft funnel telemetry in InviteCraft's own D1 ledger
  const regUser = getRegisteredUser();
  const localPayload = JSON.stringify({
    vid,
    device,
    userEmail: regUser?.email ?? "",
    events: batch,
  });
  fetch(apiUrl("/telemetry"), {
    method: "POST",
    keepalive: true,
    headers: { "Content-Type": "application/json" },
    body: localPayload,
  }).catch(() => undefined);
}

export function trackNlEvent(
  type: NlTelemetryEventType,
  opts: {
    slug?: string;
    section?: string;
    target?: string;
    dwellSec?: number;
    title?: string;
  } = {}
): void {
  if (typeof window === "undefined") return;
  const docH = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
  const pct = Math.min(100, Math.round((window.scrollY / docH) * 100));
  if (pct > maxScrollPct) maxScrollPct = pct;

  queue.push({
    type,
    path: window.location.pathname,
    title: (opts.title || document.title || "InviteCraft Studio").slice(0, 140),
    section: opts.section || "invite-craft",
    target: opts.target?.slice(0, 120),
    dwellSec: opts.dwellSec,
    scrollPct: maxScrollPct,
    slug: opts.slug,
  });

  if (type === "gate_converted" || type === "signup" || queue.length >= 6) {
    flushTelemetry();
    return;
  }
  if (flushTimer === null) {
    flushTimer = window.setTimeout(flushTelemetry, 2400);
  }
}

export function initNlTelemetrySession(section: string, slug?: string): () => void {
  if (typeof window === "undefined") return () => undefined;

  trackNlEvent("pageview", { section, slug });

  const onVisibilityChange = () => {
    if (document.visibilityState === "hidden") {
      flushTelemetry();
    }
  };
  const onPageHide = () => flushTelemetry();

  document.addEventListener("visibilitychange", onVisibilityChange);
  window.addEventListener("pagehide", onPageHide);

  if (heartbeatTimer !== null) window.clearInterval(heartbeatTimer);
  heartbeatTimer = window.setInterval(() => {
    if (document.visibilityState === "visible") {
      trackNlEvent("dwell", { section, slug, dwellSec: 30 });
    }
  }, 30_000);

  return () => {
    document.removeEventListener("visibilitychange", onVisibilityChange);
    window.removeEventListener("pagehide", onPageHide);
    if (heartbeatTimer !== null) {
      window.clearInterval(heartbeatTimer);
      heartbeatTimer = null;
    }
    flushTelemetry();
  };
}
