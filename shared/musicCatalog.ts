import type { MusicPreset } from "./schema";

export interface LyriaTrackMeta {
  id: Exclude<MusicPreset, "none" | "royal-harp" | "sitar-glow" | "piano-box" | "gala-chimes">;
  title: string;
  mood: string;
  instruments: string;
  src: string;
}

export const LYRIA_TRACKS: LyriaTrackMeta[] = [
  {
    id: "cathedral-strings",
    title: "Cathedral Organ & Strings",
    mood: "Christian Weddings · Baptisms · Christmas",
    instruments: "Chamber Strings, Harp & Cathedral Organ",
    src: "/music/cathedral-strings.mp3",
  },
  {
    id: "jerusalem-klezmer-harp",
    title: "Jerusalem Harp & Strings",
    mood: "Jewish Chuppah · Mitzvah · Seder & Hanukkah",
    instruments: "Solo Violin, Concert Harp & Warm Cello",
    src: "/music/jerusalem-klezmer-harp.mp3",
  },
  {
    id: "andalusian-oud-nay",
    title: "Andalusian Oud & Ney Flute",
    mood: "Islamic Nikah · Walima · Eid & Ramadan",
    instruments: "Acoustic Oud, Ney Flute & Qanun",
    src: "/music/andalusian-oud-nay.mp3",
  },
  {
    id: "royal-sitar-shehnai",
    title: "Royal Palace Sitar & Santoor",
    mood: "Hindu Weddings · Diwali · Sikh Anand Karaj",
    instruments: "Raag Yaman Sitar, Santoor & Soft Tabla",
    src: "/music/royal-sitar-shehnai.mp3",
  },
  {
    id: "kyoto-zen-koto",
    title: "Kyoto Lotus Koto & Bamboo",
    mood: "Buddhist · Shinto · Chinese Tea · Korean Paebaek",
    instruments: "Silk Koto, Guzheng & Shakuhachi Flute",
    src: "/music/kyoto-zen-koto.mp3",
  },
  {
    id: "italian-villa-harp",
    title: "Mediterranean Villa Harp",
    mood: "Lake Como · Santorini · French Château · Anniversaries",
    instruments: "Concert Harp, Nylon Guitar & Romantic Cello",
    src: "/music/italian-villa-harp.mp3",
  },
  {
    id: "hacienda-classical-guitar",
    title: "Hacienda Classical Guitar",
    mood: "Quinceañera · Royal Owambe · Fiesta Galas",
    instruments: "Virtuoso Nylon Guitar, Violin & Acoustic Bass",
    src: "/music/hacienda-classical-guitar.mp3",
  },
  {
    id: "botanical-piano-celesta",
    title: "Conservatory Felt Piano",
    mood: "Baby Showers · Christenings · Spring Brunches",
    instruments: "Felt Grand Piano, Celesta & Soft Strings",
    src: "/music/botanical-piano-celesta.mp3",
  },
  {
    id: "midnight-jazz-lounge",
    title: "Manhattan Midnight Jazz",
    mood: "Black-Tie Galas · Summits · Honors Graduations",
    instruments: "Upright Bass, Fender Rhodes & Muted Trumpet",
    src: "/music/midnight-jazz-lounge.mp3",
  },
  {
    id: "sanctuary-peace-strings",
    title: "Sanctuary Peace Strings",
    mood: "Celebration of Life · Memorial Tributes",
    instruments: "Solo Cello, Reverent Piano & Warm Strings",
    src: "/music/sanctuary-peace-strings.mp3",
  },
];

const LEGACY_TO_LYRIA: Record<string, LyriaTrackMeta["id"]> = {
  "royal-harp": "italian-villa-harp",
  "sitar-glow": "royal-sitar-shehnai",
  "piano-box": "botanical-piano-celesta",
  "gala-chimes": "midnight-jazz-lounge",
};

export function resolveMusicTrack(preset: MusicPreset): LyriaTrackMeta | null {
  if (preset === "none") return null;
  const canonicalId = LEGACY_TO_LYRIA[preset] ?? preset;
  return LYRIA_TRACKS.find((t) => t.id === canonicalId) ?? LYRIA_TRACKS[0] ?? null;
}

export function resolveMusicUrl(src: string): string {
  if (!src) return "";
  const pathname = (globalThis as { location?: { pathname?: string } }).location?.pathname ?? "";
  const isSubpath = pathname === "/invite" || pathname.startsWith("/invite/");
  if (isSubpath && src.startsWith("/music/")) {
    return `/invite${src}`;
  }
  return src;
}
