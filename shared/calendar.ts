import type { InviteConfig } from "./schema";

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}

export function parseLocalIsoDate(iso: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(iso);
  if (!match) {
    return new Date(Date.now() + 30 * 86400_000);
  }
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  return new Date(year, month, day, hour, minute, 0, 0);
}

function formatIcsLocalDateTime(d: Date): string {
  return (
    `${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}` +
    `T${pad2(d.getHours())}${pad2(d.getMinutes())}00`
  );
}

export function buildIcsContent(config: InviteConfig): string {
  const start = parseLocalIsoDate(config.eventDateIso);
  const end = new Date(start.getTime() + config.eventDurationHours * 3600_000);
  const now = new Date();
  const stamp =
    `${now.getUTCFullYear()}${pad2(now.getUTCMonth() + 1)}${pad2(now.getUTCDate())}` +
    `T${pad2(now.getUTCHours())}${pad2(now.getUTCMinutes())}${pad2(now.getUTCSeconds())}Z`;

  const location = [config.venueName, config.venueAddress].filter(Boolean).join(", ");
  const descriptionParts = [
    config.invitationLine,
    config.ceremonyNote,
    config.mapsUrl ? `Directions: ${config.mapsUrl}` : "",
  ].filter(Boolean);

  const summary = `${config.headline} — ${config.occasion}`;
  const uid = `invitecraft-${start.getTime()}@navigatorslab.com`;

  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//NavigatorsLab//InviteCraft//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${uid}`,
    `DTSTAMP:${stamp}`,
    `DTSTART:${formatIcsLocalDateTime(start)}`,
    `DTEND:${formatIcsLocalDateTime(end)}`,
    `SUMMARY:${escapeIcsText(summary)}`,
    `LOCATION:${escapeIcsText(location)}`,
    `DESCRIPTION:${escapeIcsText(descriptionParts.join("\n"))}`,
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}

export function buildGoogleCalendarUrl(config: InviteConfig): string {
  const start = parseLocalIsoDate(config.eventDateIso);
  const end = new Date(start.getTime() + config.eventDurationHours * 3600_000);
  const dates = `${formatIcsLocalDateTime(start)}/${formatIcsLocalDateTime(end)}`;
  const location = [config.venueName, config.venueAddress].filter(Boolean).join(", ");
  const details = [config.invitationLine, config.ceremonyNote].filter(Boolean).join(" — ");

  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: `${config.headline} (${config.occasion})`,
    dates,
    location,
    details,
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

export function buildMapsDirectionsUrl(config: InviteConfig): string {
  if (config.mapsUrl && (config.mapsUrl.startsWith("https://") || config.mapsUrl.startsWith("http://"))) {
    return config.mapsUrl;
  }
  const query = [config.venueName, config.venueAddress].filter(Boolean).join(", ");
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

export function formatReadableDateParts(iso: string): {
  weekday: string;
  day: string;
  month: string;
  year: string;
  time: string;
  fullLine: string;
} {
  const d = parseLocalIsoDate(iso);
  const weekday = d.toLocaleDateString("en-US", { weekday: "long" });
  const day = String(d.getDate());
  const month = d.toLocaleDateString("en-US", { month: "long" });
  const year = String(d.getFullYear());
  const time = d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  return {
    weekday,
    day,
    month,
    year,
    time,
    fullLine: `${weekday}, ${day} ${month} ${year}`,
  };
}
