export interface GuestPersonalization {
  guestLabel: string;
  maxSeats: number | null;
}

const UNSAFE_PARAM_RE = /<|>|javascript:|https?:\/\//i;

/**
 * Parses safe personalization query params (`?to=Dr.+%26+Mrs.+Khan&seats=4`)
 * so hosts can issue personalized family magic links with a seat limit on RSVP.
 */
export function parseGuestPersonalization(search: string): GuestPersonalization {
  if (!search) return { guestLabel: "", maxSeats: null };
  try {
    const params = new URLSearchParams(search);
    const rawTo = (params.get("to") ?? "").trim().replace(/\s+/g, " ").slice(0, 60);
    const guestLabel = rawTo && !UNSAFE_PARAM_RE.test(rawTo) ? rawTo : "";

    const rawSeats = params.get("seats");
    let maxSeats: number | null = null;
    if (rawSeats && /^\d{1,2}$/.test(rawSeats.trim())) {
      const n = Number.parseInt(rawSeats.trim(), 10);
      if (n >= 1 && n <= 12) {
        maxSeats = n;
      }
    }
    return { guestLabel, maxSeats };
  } catch {
    return { guestLabel: "", maxSeats: null };
  }
}

/**
 * Builds a clean personalized guest magic link while preserving any `#d=` hash.
 */
export function buildPersonalizedInviteUrl(
  baseUrl: string,
  guestName: string,
  maxSeats?: number | null
): string {
  const cleanName = guestName.trim().replace(/\s+/g, " ").slice(0, 60);
  if (!cleanName || UNSAFE_PARAM_RE.test(cleanName)) return baseUrl;
  try {
    const parsed = new URL(baseUrl);
    parsed.searchParams.set("to", cleanName);
    if (maxSeats && Number.isInteger(maxSeats) && maxSeats >= 1 && maxSeats <= 12) {
      parsed.searchParams.set("seats", String(maxSeats));
    } else {
      parsed.searchParams.delete("seats");
    }
    return parsed.toString();
  } catch {
    return baseUrl;
  }
}

export interface BulkGuestRow {
  guestName: string;
  seats: number;
  url: string;
  whatsappUrl: string;
}

/**
 * Parses lines like:
 *   Dr. & Mrs. Khan, 4
 *   Uncle Tariq & Family, 5
 *   Sarah Cohen
 * into personalized invite links + ready-to-send WhatsApp share links.
 */
export function parseBulkGuestList(
  rawText: string,
  baseUrl: string,
  headline: string,
  occasion: string,
  invitePin?: string
): BulkGuestRow[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 100);

  const out: BulkGuestRow[] = [];
  for (const line of lines) {
    const match = /^(.*?)(?:[,\t|]\s*(\d{1,2}))?$/.exec(line);
    const name = (match?.[1] ?? line).trim().slice(0, 60);
    if (!name || UNSAFE_PARAM_RE.test(name)) continue;
    const rawSeats = match?.[2] ? Number.parseInt(match[2], 10) : 2;
    const seats = Math.max(1, Math.min(12, Number.isFinite(rawSeats) ? rawSeats : 2));
    const url = buildPersonalizedInviteUrl(baseUrl, name, seats);
    const pinNote = invitePin ? ` (Invitation PIN: ${invitePin})` : "";
    const msg = `Dear ${name}, you are warmly invited to ${headline} (${occasion})! We have reserved up to ${seats} ${seats === 1 ? "seat" : "seats"} for you. Open your personal invitation here: ${url}${pinNote}`;
    out.push({
      guestName: name,
      seats,
      url,
      whatsappUrl: `https://wa.me/?text=${encodeURIComponent(msg)}`,
    });
  }
  return out;
}
