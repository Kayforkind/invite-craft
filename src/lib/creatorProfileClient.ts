import {
  DEFAULT_CREATOR_PREFERENCES,
  type CreatorPreferences,
  type CreatorProfilePublic,
  type CreatorSavedItem,
  type InviteConfig,
  type MusicPreset,
} from "../../shared/schema";
import { apiUrl } from "./apiBase";
import {
  getOrCreateVisitorId,
  saveLocalRegistration,
  trackNlEvent,
} from "./nlTelemetry";

const PROFILE_SESSION_KEY = "nl_creator_profile_session_v1";

export interface StoredProfileSession {
  sessionToken: string;
  profile: CreatorProfilePublic;
}

export interface ProfileVaultResponse {
  ok: boolean;
  sessionToken?: string;
  profile?: CreatorProfilePublic;
  items?: CreatorSavedItem[];
  error?: string;
}

export function getStoredProfileSession(): StoredProfileSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(PROFILE_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredProfileSession>;
    if (
      typeof parsed?.sessionToken === "string" &&
      parsed.sessionToken.startsWith("prof1.") &&
      parsed.profile?.email
    ) {
      return {
        sessionToken: parsed.sessionToken,
        profile: {
          ...parsed.profile,
          preferences: {
            ...DEFAULT_CREATOR_PREFERENCES,
            ...(parsed.profile.preferences ?? {}),
          },
        },
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveProfileSession(session: StoredProfileSession): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(PROFILE_SESSION_KEY, JSON.stringify(session));
  } catch {
    // ignore storage quota
  }
  saveLocalRegistration({
    email: session.profile.email,
    name: session.profile.name,
    location: session.profile.location || undefined,
    role: "creator",
    registeredAt: session.profile.createdAt || new Date().toISOString(),
  });
}

export function clearProfileSession(): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(PROFILE_SESSION_KEY);
  } catch {
    // ignore
  }
}

export function getProfileSessionHeader(): Record<string, string> {
  const sess = getStoredProfileSession();
  return sess?.sessionToken ? { "X-Profile-Session": sess.sessionToken } : {};
}

export async function signupCreatorProfile(input: {
  name: string;
  email: string;
  password: string;
  location?: string;
  avatarColor?: string;
  preferences?: Partial<CreatorPreferences>;
  source?: string;
}): Promise<ProfileVaultResponse> {
  try {
    const res = await fetch(apiUrl("/profile/signup"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: input.name.trim(),
        email: input.email.trim().toLowerCase(),
        password: input.password,
        location: (input.location ?? "").trim(),
        avatarColor: input.avatarColor ?? "#2563EB",
        preferences: input.preferences,
        vid: getOrCreateVisitorId(),
        source: input.source ?? "invite-craft-profile",
      }),
    });
    const data = (await res.json().catch(() => ({}))) as ProfileVaultResponse;
    if (!res.ok || !data.ok || !data.sessionToken || !data.profile) {
      return { ok: false, error: data.error || "Could not create profile right now." };
    }
    saveProfileSession({ sessionToken: data.sessionToken, profile: data.profile });
    trackNlEvent("signup", { section: "invite-profile", target: "profile_signup" });
    return {
      ok: true,
      sessionToken: data.sessionToken,
      profile: data.profile,
      items: data.items ?? [],
    };
  } catch {
    return { ok: false, error: "Network error while creating your profile." };
  }
}

export async function loginCreatorProfile(input: {
  email: string;
  password: string;
}): Promise<ProfileVaultResponse> {
  try {
    const res = await fetch(apiUrl("/profile/login"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: input.email.trim().toLowerCase(),
        password: input.password,
      }),
    });
    const data = (await res.json().catch(() => ({}))) as ProfileVaultResponse;
    if (!res.ok || !data.ok || !data.sessionToken || !data.profile) {
      return { ok: false, error: data.error || "Invalid email or password." };
    }
    saveProfileSession({ sessionToken: data.sessionToken, profile: data.profile });
    trackNlEvent("click", { section: "invite-profile", target: "profile_login" });
    return {
      ok: true,
      sessionToken: data.sessionToken,
      profile: data.profile,
      items: data.items ?? [],
    };
  } catch {
    return { ok: false, error: "Network error while signing in." };
  }
}

export async function fetchMyProfileVault(): Promise<ProfileVaultResponse> {
  const sess = getStoredProfileSession();
  if (!sess) return { ok: false, error: "Not signed in." };
  try {
    const res = await fetch(apiUrl("/profile/me"), {
      headers: { "X-Profile-Session": sess.sessionToken },
    });
    if (res.status === 401) {
      clearProfileSession();
      return { ok: false, error: "Session expired — please sign in again." };
    }
    const data = (await res.json().catch(() => ({}))) as ProfileVaultResponse;
    if (!res.ok || !data.ok || !data.profile) {
      return { ok: false, error: data.error || "Could not load your profile." };
    }
    saveProfileSession({ sessionToken: sess.sessionToken, profile: data.profile });
    return { ok: true, profile: data.profile, items: data.items ?? [] };
  } catch {
    return { ok: false, error: "Offline — showing cached profile." };
  }
}

export async function updateCreatorPreferences(patch: {
  name?: string;
  location?: string;
  avatarColor?: string;
  preferences?: Partial<CreatorPreferences>;
}): Promise<{ ok: boolean; profile?: CreatorProfilePublic; error?: string }> {
  const sess = getStoredProfileSession();
  if (!sess) return { ok: false, error: "Please sign in first." };
  try {
    const res = await fetch(apiUrl("/profile/preferences"), {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        "X-Profile-Session": sess.sessionToken,
      },
      body: JSON.stringify(patch),
    });
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      profile?: CreatorProfilePublic;
      error?: string;
    };
    if (!res.ok || !data.ok || !data.profile) {
      return { ok: false, error: data.error || "Could not save preferences." };
    }
    saveProfileSession({ sessionToken: sess.sessionToken, profile: data.profile });
    return { ok: true, profile: data.profile };
  } catch {
    return { ok: false, error: "Network error while saving preferences." };
  }
}

export async function saveItemToProfileVault(input: {
  id?: string;
  itemType: "draft" | "published";
  title?: string;
  slug?: string;
  shareUrl?: string;
  manageToken?: string;
  config: InviteConfig;
}): Promise<{ ok: boolean; item?: CreatorSavedItem; error?: string }> {
  const sess = getStoredProfileSession();
  if (!sess) return { ok: false, error: "Sign in to save items to your profile." };
  try {
    const res = await fetch(apiUrl("/profile/items"), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Profile-Session": sess.sessionToken,
      },
      body: JSON.stringify({
        id: input.id,
        itemType: input.itemType,
        title: input.title || input.config.headline,
        slug: input.slug ?? "",
        shareUrl: input.shareUrl ?? "",
        manageToken: input.manageToken ?? "",
        config: input.config,
      }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      item?: CreatorSavedItem;
      error?: string;
    };
    if (!res.ok || !data.ok || !data.item) {
      return { ok: false, error: data.error || "Could not save item to profile." };
    }
    return { ok: true, item: data.item };
  } catch {
    return { ok: false, error: "Network error saving item." };
  }
}

export async function deleteProfileVaultItem(
  itemId: string
): Promise<{ ok: boolean; error?: string }> {
  const sess = getStoredProfileSession();
  if (!sess) return { ok: false, error: "Sign in required." };
  try {
    const res = await fetch(apiUrl(`/profile/items/${encodeURIComponent(itemId)}`), {
      method: "DELETE",
      headers: { "X-Profile-Session": sess.sessionToken },
    });
    const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
    if (!res.ok || !data.ok) {
      return { ok: false, error: data.error || "Could not delete item." };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: "Network error deleting item." };
  }
}

export async function toggleTemplateBookmarkInProfile(
  templateId: string
): Promise<{ ok: boolean; bookmarked: boolean; profile?: CreatorProfilePublic; error?: string }> {
  const sess = getStoredProfileSession();
  if (!sess) return { ok: false, bookmarked: false, error: "Sign in required." };
  const current = sess.profile.preferences.bookmarkedTemplates ?? [];
  const exists = current.includes(templateId);
  const next = exists ? current.filter((id) => id !== templateId) : [templateId, ...current].slice(0, 80);
  const res = await updateCreatorPreferences({ preferences: { bookmarkedTemplates: next } });
  return { ok: res.ok, bookmarked: !exists, profile: res.profile, error: res.error };
}

export async function toggleFavoriteTrackInProfile(
  trackId: MusicPreset
): Promise<{ ok: boolean; favorited: boolean; profile?: CreatorProfilePublic; error?: string }> {
  const sess = getStoredProfileSession();
  if (!sess) return { ok: false, favorited: false, error: "Sign in required." };
  const current = sess.profile.preferences.favoriteTracks ?? [];
  const exists = current.includes(trackId);
  const next = exists ? current.filter((id) => id !== trackId) : [trackId, ...current].slice(0, 60);
  const res = await updateCreatorPreferences({ preferences: { favoriteTracks: next } });
  return { ok: res.ok, favorited: !exists, profile: res.profile, error: res.error };
}
